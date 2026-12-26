import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { XMLBuilder, XMLParser } from "fast-xml-parser";
import JSZip from "jszip";
import { buildBankLookupMap, resolveMappedBankName } from "./bankLookup";
import {
  type BatchBankType,
  BatchExportError,
  BatchExportItemSchema,
  BUILTIN_BATCH_SCHEMAS,
  type GenerateBatchXlsxInput,
  type GenerateBatchXlsxResult,
  type InspectBatchTemplateResult,
  type InspectedSheetPreview,
} from "./schemas";

type XmlNode = Record<string, unknown>;

const PARSER_OPTIONS = {
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  trimValues: false,
  processEntities: false,
  commentPropName: "#comment",
} as const;

const BUILDER_OPTIONS = {
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  suppressEmptyNode: true,
  format: false,
  processEntities: false,
  commentPropName: "#comment",
} as const;

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function sha256Hex(data: Uint8Array | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

function escapeXmlText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function unescapeXmlText(value: string): string {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function localTagName(key: string): string {
  const colonIdx = key.indexOf(":");
  return colonIdx >= 0 ? key.slice(colonIdx + 1) : key;
}

function getTagKey(node: XmlNode): string | null {
  for (const key of Object.keys(node)) {
    if (key !== ":@" && key !== "#text" && key !== "#comment") {
      return key;
    }
  }
  return null;
}

function getAttrs(node: XmlNode): Record<string, string> {
  const raw = node[":@"];
  if (typeof raw === "object" && raw !== null) {
    return raw as Record<string, string>;
  }
  return {};
}

function getChildren(node: XmlNode, tagKey: string): XmlNode[] {
  const raw = node[tagKey];
  return Array.isArray(raw) ? (raw as XmlNode[]) : [];
}

function findChildNode(
  children: XmlNode[],
  targetLocalName: string,
): { node: XmlNode; key: string; index: number } | null {
  for (let i = 0; i < children.length; i += 1) {
    const node = children[i];
    if (!node) continue;
    const key = getTagKey(node);
    if (key && localTagName(key) === targetLocalName) {
      return { node, key, index: i };
    }
  }
  return null;
}

function extractTextFromChildren(children: XmlNode[]): string {
  let out = "";
  for (const child of children) {
    if (typeof child["#text"] === "string") {
      out += child["#text"];
      continue;
    }
    const key = getTagKey(child);
    if (!key) continue;
    if (localTagName(key) === "t") {
      out += extractTextFromChildren(getChildren(child, key));
    } else if (localTagName(key) === "r") {
      out += extractTextFromChildren(getChildren(child, key));
    }
  }
  return out;
}

function splitColRow(cellRef: string): { col: string; row: number } {
  const colMatch = /^[A-Z]+/.exec(cellRef);
  const rowMatch = /\d+$/.exec(cellRef);
  return {
    col: colMatch?.[0] ?? "",
    row: rowMatch ? Number.parseInt(rowMatch[0], 10) : 0,
  };
}

function classifyHeaderField(headerText: string): {
  field: string;
  type: "string" | "number";
} {
  const h = headerText.toLowerCase();
  const trimmed = h.trim();
  if (
    trimmed === "#" ||
    trimmed === "stt" ||
    trimmed === "no" ||
    trimmed === "ord." ||
    h.includes("số thứ tự")
  ) {
    return { field: "index", type: "number" };
  }
  if (
    h.includes("số tài khoản") ||
    h.includes("account no") ||
    h.includes("stk") ||
    h.includes("tài khoản nhận")
  ) {
    return { field: "bank_number", type: "string" };
  }
  if (
    (h.includes("người nhận") ||
      h.includes("thụ hưởng") ||
      h.includes("beneficiary") ||
      h.includes("tên tài khoản") ||
      h.includes("account name")) &&
    !h.includes("ngân hàng") &&
    !h.includes("bank")
  ) {
    return { field: "receiver_name", type: "string" };
  }
  if (
    h.includes("bank id") ||
    h.includes("bankid") ||
    h.includes("bank_code")
  ) {
    return { field: "bank_id", type: "number" };
  }
  if (
    h.includes("ngân hàng") ||
    h.includes("bank") ||
    h.includes("chi nhánh")
  ) {
    return { field: "mapped_bank_name", type: "string" };
  }
  if (h.includes("số tiền") || h.includes("amount")) {
    return { field: "amount", type: "number" };
  }
  if (
    h.includes("nội dung") ||
    h.includes("diễn giải") ||
    h.includes("detail") ||
    h.includes("description") ||
    h.includes("remark")
  ) {
    return { field: "note", type: "string" };
  }
  return { field: "unknown", type: "string" };
}

function serializeXml(nodes: XmlNode[]): string {
  const withoutDecl = nodes.filter((node) => !("?xml" in node));
  const builder = new XMLBuilder(BUILDER_OPTIONS);
  const body = builder.build(withoutDecl) as string;
  return `${XML_DECL}${body}`;
}

function parseSharedStrings(xml: string): {
  nodes: XmlNode[];
  sstNode: XmlNode;
  sstKey: string;
  sstChildren: XmlNode[];
  strings: string[];
  stringToIdx: Map<string, number>;
} {
  const parser = new XMLParser(PARSER_OPTIONS);
  const nodes = parser.parse(xml) as XmlNode[];
  const sstEntry = findChildNode(nodes, "sst");
  if (!sstEntry) {
    throw new BatchExportError(
      "INVALID_TEMPLATE",
      "xl/sharedStrings.xml is missing <sst> root element",
    );
  }
  const sstChildren = getChildren(sstEntry.node, sstEntry.key);
  const strings: string[] = [];
  const stringToIdx = new Map<string, number>();

  for (const child of sstChildren) {
    const key = getTagKey(child);
    if (!key || localTagName(key) !== "si") continue;
    const rawText = extractTextFromChildren(getChildren(child, key));
    const idx = strings.length;
    strings.push(rawText);
    const decoded = unescapeXmlText(rawText);
    if (!stringToIdx.has(decoded)) {
      stringToIdx.set(decoded, idx);
    }
  }

  return {
    nodes,
    sstNode: sstEntry.node,
    sstKey: sstEntry.key,
    sstChildren,
    strings,
    stringToIdx,
  };
}

export async function loadBuiltinTemplateBuffer(
  bankType: BatchBankType,
): Promise<Buffer> {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const templatePath = path.resolve(
    currentDir,
    `../../templates/${bankType.toLowerCase()}.xlsx`,
  );
  return readFile(templatePath);
}

/**
 * Inspect any bank `.xlsx` template buffer, returning sheet names, previews,
 * style IDs, dropdown/hyperlink presence, and auto-detected column schema.
 */
export async function inspectBatchTemplate(
  buffer: Uint8Array | Buffer,
): Promise<InspectBatchTemplateResult> {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new XMLParser(PARSER_OPTIONS);

  const wbFile = zip.file("xl/workbook.xml");
  if (!wbFile) {
    throw new BatchExportError(
      "INVALID_TEMPLATE",
      "Template archive is missing xl/workbook.xml",
    );
  }
  const wbNodes = parser.parse(await wbFile.async("string")) as XmlNode[];
  const workbookEntry = findChildNode(wbNodes, "workbook");
  const sheetNames: string[] = [];
  if (workbookEntry) {
    const sheetsEntry = findChildNode(
      getChildren(workbookEntry.node, workbookEntry.key),
      "sheets",
    );
    if (sheetsEntry) {
      for (const sNode of getChildren(sheetsEntry.node, sheetsEntry.key)) {
        const sKey = getTagKey(sNode);
        if (sKey && localTagName(sKey) === "sheet") {
          const name = getAttrs(sNode)["@_name"];
          if (name) sheetNames.push(unescapeXmlText(name));
        }
      }
    }
  }

  let sharedStrings: string[] = [];
  const ssFile = zip.file("xl/sharedStrings.xml");
  if (ssFile) {
    sharedStrings = parseSharedStrings(
      await ssFile.async("string"),
    ).strings.map(unescapeXmlText);
  }

  const sheetFiles = Object.keys(zip.files)
    .filter((f) => f.startsWith("xl/worksheets/sheet") && f.endsWith(".xml"))
    .sort();

  const sheets: Record<string, InspectedSheetPreview> = {};
  let hasDataValidations = false;
  let hasHyperlinks = false;
  let detectedSchema: InspectBatchTemplateResult["detectedSchema"] = null;

  for (const sf of sheetFiles) {
    const file = zip.file(sf);
    if (!file) continue;
    const rawXml = await file.async("string");
    if (rawXml.includes("dataValidations")) {
      hasDataValidations = true;
    }
    if (rawXml.includes("<hyperlinks")) {
      hasHyperlinks = true;
    }

    const sNodes = parser.parse(rawXml) as XmlNode[];
    const wsEntry = findChildNode(sNodes, "worksheet");
    if (!wsEntry) continue;
    const sheetDataEntry = findChildNode(
      getChildren(wsEntry.node, wsEntry.key),
      "sheetData",
    );
    if (!sheetDataEntry) continue;

    const rowsSummary: InspectedSheetPreview["previewRows"] = [];
    for (const rowNode of getChildren(
      sheetDataEntry.node,
      sheetDataEntry.key,
    )) {
      const rKey = getTagKey(rowNode);
      if (!rKey || localTagName(rKey) !== "row") continue;
      const rNum = Number.parseInt(getAttrs(rowNode)["@_r"] ?? "0", 10);
      const cells: Record<string, string> = {};
      const styles: Record<string, string> = {};

      for (const cNode of getChildren(rowNode, rKey)) {
        const cKey = getTagKey(cNode);
        if (!cKey || localTagName(cKey) !== "c") continue;
        const cAttrs = getAttrs(cNode);
        const { col } = splitColRow(cAttrs["@_r"] ?? "");
        const t = cAttrs["@_t"];
        const s = cAttrs["@_s"];
        const cChildren = getChildren(cNode, cKey);
        const vEntry = findChildNode(cChildren, "v");
        const isEntry = findChildNode(cChildren, "is");
        let val: string | null = null;
        if (vEntry) {
          const vText = extractTextFromChildren(
            getChildren(vEntry.node, vEntry.key),
          );
          const idx = Number.parseInt(vText, 10);
          val =
            t === "s" && Number.isInteger(idx) && idx < sharedStrings.length
              ? (sharedStrings[idx] ?? "")
              : unescapeXmlText(vText);
        } else if (isEntry) {
          val = unescapeXmlText(
            extractTextFromChildren(getChildren(isEntry.node, isEntry.key)),
          );
        }
        if (val !== null && col) {
          cells[col] = val;
        }
        if (s !== undefined && col) {
          styles[col] = s;
        }
      }

      if (Object.keys(cells).length > 0) {
        rowsSummary.push({ row: rNum, cells, styles });
      }
    }

    sheets[sf] = {
      nonEmptyRows: rowsSummary.length,
      previewRows: rowsSummary.slice(0, 10),
    };

    if (sf === "xl/worksheets/sheet1.xml") {
      const headerRowInfo = rowsSummary.slice(0, 10).find((info) => {
        const joined = Object.values(info.cells).join(" | ").toLowerCase();
        return (
          (joined.includes("stt") || joined.includes("số tài khoản")) &&
          (joined.includes("số tiền") || joined.includes("amount"))
        );
      });
      if (headerRowInfo) {
        const headerRow = headerRowInfo.row;
        const startRow = headerRow + 1;
        const sampleRow =
          rowsSummary.find((r) => r.row === startRow) ?? headerRowInfo;
        const columns = Object.entries(headerRowInfo.cells)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([col, hText]) => {
            const classified = classifyHeaderField(hText);
            return {
              col,
              field: classified.field,
              type: classified.type,
              style: sampleRow.styles[col] ?? headerRowInfo.styles[col] ?? "0",
              header: hText.replaceAll("\n", " ").replaceAll("\r", " "),
            };
          });
        detectedSchema = {
          targetSheetXml: sf,
          headerRow,
          startRow,
          existingSampleRows: rowsSummary
            .filter((r) => r.row >= startRow)
            .map((r) => r.row),
          columns,
        };
      }
    }
  }

  return {
    sheetNames,
    sharedStringsCount: sharedStrings.length,
    sheets,
    hasDataValidations,
    hasHyperlinks,
    detectedSchema,
  };
}

/**
 * Clone an original bank `.xlsx` template byte-for-byte, clear sample rows >= startRow,
 * append real batch rows with integer VND amounts preserving exact cell styles (`s="..."`),
 * dropdown validations, hyperlinks, rich-text shared strings, and lookup sheets.
 */
export async function generateBatchXlsx(
  input: GenerateBatchXlsxInput,
): Promise<GenerateBatchXlsxResult> {
  const schema = input.schemaOverride ?? BUILTIN_BATCH_SCHEMAS[input.bankType];
  const validatedItems = input.items.map((item) =>
    BatchExportItemSchema.parse(item),
  );
  const positiveItems = validatedItems.filter(
    (item) => Math.round(item.amount) > 0,
  );

  if (positiveItems.length === 0) {
    throw new BatchExportError(
      "NO_POSITIVE_ITEMS",
      "No positive-amount batch items to export; zero/negative amounts were omitted",
    );
  }

  const bankLookup = buildBankLookupMap(
    input.bankMappings ?? [],
    schema.bankNameField,
  );

  const preparedRows = positiveItems.map((item, idx) => {
    const receiverName = item.receiverName?.trim() ?? "";
    const bankNumber = item.bankNumber?.trim() ?? "";
    const missing: string[] = [];
    if (!receiverName) missing.push("receiverName");
    if (!bankNumber) missing.push("bankNumber");
    if (missing.length > 0) {
      throw new BatchExportError(
        "INCOMPLETE_BENEFICIARY",
        `Incomplete beneficiary metadata for item ${idx + 1}: missing ${missing.join(", ")}`,
        { itemId: item.itemId ?? null, missing },
      );
    }

    const mappedBankName = resolveMappedBankName(
      item,
      bankLookup,
      input.bankType,
    );
    const amount = Math.round(item.amount);
    const note =
      item.note && item.note.trim().length > 0
        ? item.note
        : `Batch ${item.cycleMonth ?? ""} ${item.cardName ?? "Transfer"}`.trim();

    return {
      index: idx + 1,
      receiver_name: receiverName,
      bank_number: bankNumber,
      mapped_bank_name: mappedBankName,
      bank_id: item.bankId ?? 0,
      amount,
      note,
    };
  });

  const templateBuf =
    input.templateBuffer !== undefined
      ? Buffer.from(input.templateBuffer)
      : await loadBuiltinTemplateBuffer(input.bankType);
  const templateSha256 = sha256Hex(templateBuf);

  const zip = await JSZip.loadAsync(templateBuf);
  const ssFile = zip.file("xl/sharedStrings.xml");
  const sheetFile = zip.file(schema.targetSheetXml);
  if (!ssFile || !sheetFile) {
    throw new BatchExportError(
      "INVALID_TEMPLATE",
      `Template missing xl/sharedStrings.xml or ${schema.targetSheetXml}`,
    );
  }

  const ssState = parseSharedStrings(await ssFile.async("string"));
  const getOrAddSharedString = (rawValue: string): number => {
    const existing = ssState.stringToIdx.get(rawValue);
    if (existing !== undefined) return existing;

    const newIdx = ssState.strings.length;
    const escaped = escapeXmlText(rawValue);
    ssState.strings.push(escaped);
    ssState.stringToIdx.set(rawValue, newIdx);

    const needsPreserve =
      rawValue.startsWith(" ") ||
      rawValue.endsWith(" ") ||
      rawValue.includes("\n") ||
      rawValue.includes("\r") ||
      rawValue.includes("\t");

    const tNode: XmlNode = {
      t: [{ "#text": escaped }],
      ...(needsPreserve ? { ":@": { "@_xml:space": "preserve" } } : {}),
    };
    ssState.sstChildren.push({ si: [tNode] });
    return newIdx;
  };

  const parser = new XMLParser(PARSER_OPTIONS);
  const sheetNodes = parser.parse(await sheetFile.async("string")) as XmlNode[];
  const wsEntry = findChildNode(sheetNodes, "worksheet");
  if (!wsEntry) {
    throw new BatchExportError(
      "INVALID_TEMPLATE",
      `${schema.targetSheetXml} is missing <worksheet> root element`,
    );
  }
  const wsChildren = getChildren(wsEntry.node, wsEntry.key);
  const sheetDataEntry = findChildNode(wsChildren, "sheetData");
  if (!sheetDataEntry) {
    throw new BatchExportError(
      "INVALID_TEMPLATE",
      `${schema.targetSheetXml} is missing <sheetData> element`,
    );
  }
  const sheetDataChildren = getChildren(
    sheetDataEntry.node,
    sheetDataEntry.key,
  );

  // Preserve header/title rows strictly below startRow; clear all existing sample/data rows >= startRow.
  const keptRows = sheetDataChildren.filter((child) => {
    const key = getTagKey(child);
    if (!key || localTagName(key) !== "row") return true;
    const rNum = Number.parseInt(getAttrs(child)["@_r"] ?? "0", 10);
    return rNum < schema.startRow;
  });

  for (let i = 0; i < preparedRows.length; i += 1) {
    const rowValues = preparedRows[i];
    if (!rowValues) continue;
    const rNum = schema.startRow + i;
    const cells: XmlNode[] = [];

    for (const colCfg of schema.columns) {
      const cellRef = `${colCfg.col}${rNum}`;
      const attrs: Record<string, string> = { "@_r": cellRef };
      if (colCfg.style !== undefined) {
        attrs["@_s"] = colCfg.style;
      }

      const value = rowValues[colCfg.field];
      if (colCfg.type === "number") {
        cells.push({
          c: [{ v: [{ "#text": String(Math.round(Number(value))) }] }],
          ":@": attrs,
        });
      } else {
        const ssIdx = getOrAddSharedString(String(value));
        attrs["@_t"] = "s";
        cells.push({
          c: [{ v: [{ "#text": String(ssIdx) }] }],
          ":@": attrs,
        });
      }
    }

    keptRows.push({
      row: cells,
      ":@": {
        "@_r": String(rNum),
        "@_spans": schema.rowSpans,
        "@_x14ac:dyDescent": "0.25",
      },
    });
  }

  sheetDataEntry.node[sheetDataEntry.key] = keptRows;

  // Update <sst count="..." uniqueCount="...">
  const sstAttrs = getAttrs(ssState.sstNode);
  sstAttrs["@_count"] = String(ssState.strings.length);
  sstAttrs["@_uniqueCount"] = String(ssState.strings.length);
  ssState.sstNode[":@"] = sstAttrs;

  // Update <dimension ref="..."/> preserving original top-left cell reference (e.g. A1 or A2).
  const dimEntry = findChildNode(wsChildren, "dimension");
  if (dimEntry) {
    const dimAttrs = getAttrs(dimEntry.node);
    const currentRef = dimAttrs["@_ref"] ?? "A1";
    const startRef = currentRef.split(":")[0] || "A1";
    const lastCol = schema.columns[schema.columns.length - 1]?.col ?? "F";
    const lastRow = schema.startRow + preparedRows.length - 1;
    dimAttrs["@_ref"] = `${startRef}:${lastCol}${lastRow}`;
    dimEntry.node[":@"] = dimAttrs;
  }

  zip.file("xl/sharedStrings.xml", serializeXml(ssState.nodes));
  zip.file(schema.targetSheetXml, serializeXml(sheetNodes));

  const outputBuffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const totalAmount = preparedRows.reduce((sum, row) => sum + row.amount, 0);

  return {
    buffer: outputBuffer,
    bankType: input.bankType,
    rowsWritten: preparedRows.length,
    totalAmount,
    zeroAmountItemsSkipped: validatedItems.length - positiveItems.length,
    templateSha256,
    outputSha256: sha256Hex(outputBuffer),
  };
}
