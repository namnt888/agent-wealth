import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  generateBatchXlsx,
  inspectBatchTemplate,
  loadBuiltinTemplateBuffer,
} from "./cloner";
import { BatchExportError } from "./schemas";

const BANK_MAPPINGS = [
  {
    bankCode: "VCB",
    shortName: "Vietcombank",
    mbbName: "Ngoại thương Việt Nam (VCB)",
    vibName: "NH TMCP Ngoai thuong Viet Nam (VCB)",
    aliases: ["vietcom"],
  },
  {
    bankCode: "MBB",
    shortName: "MB Bank",
    mbbName: "Quân Đội (MB)",
    vibName: "NH TMCP Quan doi (MB)",
    aliases: ["mb"],
  },
];

describe("pure TS Excel XML template cloner", () => {
  it("inspects real mbb.xlsx and vib.xlsx templates", async () => {
    const mbbBuf = await loadBuiltinTemplateBuffer("MBB");
    const mbbInfo = await inspectBatchTemplate(mbbBuf);
    expect(mbbInfo.hasDataValidations).toBe(true);
    expect(mbbInfo.detectedSchema?.headerRow).toBe(2);
    expect(mbbInfo.detectedSchema?.startRow).toBe(3);
    expect(mbbInfo.sheetNames.length).toBeGreaterThanOrEqual(2);

    const vibBuf = await loadBuiltinTemplateBuffer("VIB");
    const vibInfo = await inspectBatchTemplate(vibBuf);
    expect(vibInfo.hasHyperlinks).toBe(true);
    expect(vibInfo.detectedSchema?.headerRow).toBe(4);
    expect(vibInfo.detectedSchema?.startRow).toBe(5);
    expect(vibInfo.detectedSchema?.existingSampleRows.length).toBe(10);
  });

  it("clones mbb.xlsx preserving styles, lookup sheets, and x14:dataValidations", async () => {
    const tplBuf = await loadBuiltinTemplateBuffer("MBB");
    const tplZip = await JSZip.loadAsync(tplBuf);

    const result = await generateBatchXlsx({
      bankType: "MBB",
      bankMappings: BANK_MAPPINGS,
      items: [
        {
          itemId: "item-1",
          receiverName: "NGUYEN THANH NAM",
          bankNumber: "0011001234567",
          bankCode: "vcb",
          amount: 1_234_567.4,
          note: "Batch R&D <Dec> Tuấn",
        },
        {
          itemId: "item-zero",
          receiverName: "SKIP ME",
          bankNumber: "000",
          bankCode: "VCB",
          amount: 0,
        },
        {
          itemId: "item-2",
          receiverName: "TRAN THI MY",
          bankNumber: "0987654321",
          bankCode: "mb",
          amount: 500_000.6,
          note: "  Padded note  ",
        },
      ],
    });

    expect(result.rowsWritten).toBe(2);
    expect(result.zeroAmountItemsSkipped).toBe(1);
    expect(result.totalAmount).toBe(1_734_568);
    expect(result.outputSha256).not.toBe(result.templateSha256);

    const outZip = await JSZip.loadAsync(result.buffer);

    // Byte-for-byte preservation of untouched entries
    for (const entry of [
      "xl/styles.xml",
      "xl/worksheets/sheet2.xml",
      "xl/worksheets/sheet3.xml",
      "xl/theme/theme1.xml",
    ]) {
      const orig = await tplZip.file(entry)?.async("nodebuffer");
      const out = await outZip.file(entry)?.async("nodebuffer");
      expect(out?.equals(orig ?? Buffer.alloc(0))).toBe(true);
    }

    const sheet1Xml = await outZip
      .file("xl/worksheets/sheet1.xml")
      ?.async("string");
    expect(sheet1Xml).toContain("x14:dataValidations");
    expect(sheet1Xml).toContain('ref="A1:F4"');
    expect(sheet1Xml).toContain('<c r="A3" s="3">');
    expect(sheet1Xml).toContain('<c r="E3" s="4"><v>1234567</v></c>');
    expect(sheet1Xml).toContain('<c r="E4" s="4"><v>500001</v></c>');
    expect(sheet1Xml).not.toContain('<row r="6"');

    const ssXml = await outZip.file("xl/sharedStrings.xml")?.async("string");
    expect(ssXml).toContain("Batch R&amp;D &lt;Dec&gt; Tuấn");
    expect(ssXml).toContain('xml:space="preserve">  Padded note  ');
    // Original 52 + 7 new unique strings (Ngoại thương Việt Nam (VCB) reused, "Quân Đội (MB)" differs in case from template "Quân đội (MB)")
    expect(ssXml).toContain('count="59"');
    expect(ssXml).toContain('uniqueCount="59"');
  });

  it("clones vib.xlsx clearing dummy rows 5..14 and preserving rich-text sharedStrings & hyperlinks", async () => {
    const tplBuf = await loadBuiltinTemplateBuffer("VIB");
    const tplZip = await JSZip.loadAsync(tplBuf);

    const result = await generateBatchXlsx({
      bankType: "VIB",
      bankMappings: BANK_MAPPINGS,
      items: [
        {
          receiverName: "NGUYEN THANH NAM",
          bankNumber: "1234567890",
          bankCode: "vietcom",
          amount: 2_500_000,
          note: "VIB Max T12",
        },
      ],
    });

    expect(result.rowsWritten).toBe(1);
    expect(result.totalAmount).toBe(2_500_000);

    const outZip = await JSZip.loadAsync(result.buffer);

    for (const entry of [
      "xl/styles.xml",
      "xl/worksheets/sheet2.xml",
      "xl/worksheets/sheet3.xml",
      "customXml/item1.xml",
    ]) {
      const orig = await tplZip.file(entry)?.async("nodebuffer");
      const out = await outZip.file(entry)?.async("nodebuffer");
      expect(out?.equals(orig ?? Buffer.alloc(0))).toBe(true);
    }

    const sheet1Xml = await outZip
      .file("xl/worksheets/sheet1.xml")
      ?.async("string");
    expect(sheet1Xml).toContain("<hyperlinks>");
    expect(sheet1Xml).toContain('ref="A2:F5"');
    expect(sheet1Xml).toContain('<c r="A5" s="30"><v>1</v></c>');
    expect(sheet1Xml).toContain('<c r="B5" s="32" t="s">');
    expect(sheet1Xml).toContain('<c r="D5" s="33"><v>2500000</v></c>');
    expect(sheet1Xml).toContain('<c r="F5" s="37" t="s">');
    // Original sample rows 6..14 removed
    expect(sheet1Xml).not.toContain('<row r="6"');
    expect(sheet1Xml).not.toContain('<row r="14"');

    // Rich-text <si><r> runs in vib.xlsx sharedStrings remain intact
    const ssXml = await outZip.file("xl/sharedStrings.xml")?.async("string");
    expect(ssXml).toContain("<r><rPr>");
    expect(ssXml).toContain("NH TMCP Ngoai thuong Viet Nam (VCB)");
    expect(ssXml).toContain("VIB Max T12");
  });

  it("throws typed errors for empty items, missing beneficiary metadata, and missing bank mapping", async () => {
    await expect(
      generateBatchXlsx({
        bankType: "MBB",
        items: [{ amount: 0, receiverName: "A", bankNumber: "1" }],
      }),
    ).rejects.toThrow(BatchExportError);

    await expect(
      generateBatchXlsx({
        bankType: "MBB",
        bankMappings: BANK_MAPPINGS,
        items: [{ amount: 100_000, receiverName: "", bankNumber: "1" }],
      }),
    ).rejects.toMatchObject({ code: "INCOMPLETE_BENEFICIARY" });

    await expect(
      generateBatchXlsx({
        bankType: "MBB",
        bankMappings: BANK_MAPPINGS,
        items: [
          {
            amount: 100_000,
            receiverName: "NAM",
            bankNumber: "123",
            bankCode: "UNKNOWN_BANK",
          },
        ],
      }),
    ).rejects.toMatchObject({ code: "MISSING_BANK_MAPPING" });
  });
});
