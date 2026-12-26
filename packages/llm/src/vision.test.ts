import { describe, expect, it, vi } from "vitest";
import {
  computeImageHash,
  extractOcrDraftFromImage,
  matchInternalTransferByStk,
  OcrDraftSchema,
  VisionUnconfiguredError,
} from "./vision";

describe("vision OCR draft helpers", () => {
  it("computes deterministic SHA-256 image hash", () => {
    const a = computeImageHash(new Uint8Array([1, 2, 3, 4]));
    const b = computeImageHash(new Uint8Array([1, 2, 3, 4]));
    const c = computeImageHash(new Uint8Array([1, 2, 3, 5]));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("validates integer VND OcrDraftSchema and rejects invalid amount", () => {
    const ok = OcrDraftSchema.parse({
      amount: 242064,
      direction: "expense",
      merchant: "Lazada",
      occurredAt: "2026-12-14",
      confidence: 0.94,
    });
    expect(ok.amount).toBe(242064);

    expect(() =>
      OcrDraftSchema.parse({
        amount: -500,
        direction: "expense",
        confidence: 0.9,
      }),
    ).toThrow();
  });

  it("matches internal transfer when both sourceStk and targetStk belong to active accounts", () => {
    const accounts = [
      {
        id: "acc-1",
        name: "VCB Digibank",
        type: "bank",
        accountNumber: "0071001234567",
      },
      {
        id: "acc-2",
        name: "VPBank Diamond",
        type: "bank",
        accountNumber: "1988776655",
      },
    ];
    const matched = matchInternalTransferByStk(
      {
        direction: "transfer",
        sourceStk: "0071 0012 34567",
        targetStk: "****6655",
      },
      accounts,
    );
    expect(matched.isInternalTransfer).toBe(true);
    expect(matched.matchedSourceAccount?.id).toBe("acc-1");
    expect(matched.matchedTargetAccount?.id).toBe("acc-2");

    const external = matchInternalTransferByStk(
      {
        direction: "transfer",
        sourceStk: "0071001234567",
        targetStk: "9999888877",
      },
      accounts,
    );
    expect(external.isInternalTransfer).toBe(false);
    expect(external.matchedSourceAccount?.id).toBe("acc-1");
    expect(external.matchedTargetAccount).toBeNull();
  });

  it("fails explicitly when vision provider env is missing", async () => {
    await expect(
      extractOcrDraftFromImage({
        imageBase64: "AAAA",
        mimeType: "image/png",
        apiUrl: "",
        apiKey: "",
      }),
    ).rejects.toBeInstanceOf(VisionUnconfiguredError);
  });

  it("parses valid multimodal response via injected fetchImpl", async () => {
    const mockFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    amount: 150000,
                    direction: "expense",
                    merchant: "Highlands Coffee",
                    occurredAt: "2026-12-26",
                    confidence: 0.91,
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );

    const draft = await extractOcrDraftFromImage({
      imageBase64: "AAAA",
      mimeType: "image/jpeg",
      apiUrl: "https://vision.example.invalid/v1/chat/completions",
      apiKey: "test-key",
      fetchImpl: mockFetch,
    });
    expect(draft.amount).toBe(150000);
    expect(draft.merchant).toBe("Highlands Coffee");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("uses unified AI_API_KEY with default NVIDIA NIM multimodal endpoint and model", async () => {
    process.env.AI_API_KEY = "nvapi-test-key";
    let calledUrl = "";
    let calledModel = "";
    const mockFetch = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        calledUrl = String(url);
        const parsed = JSON.parse(String(init?.body ?? "{}")) as {
          model?: string;
        };
        calledModel = parsed.model ?? "";
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    amount: 50000,
                    direction: "expense",
                    confidence: 0.9,
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    );

    try {
      await extractOcrDraftFromImage({
        imageBase64: "AAAA",
        mimeType: "image/png",
        fetchImpl: mockFetch,
      });
      expect(calledUrl).toBe(
        "https://integrate.api.nvidia.com/v1/chat/completions",
      );
      expect(calledModel).toBe("nvidia/nemotron-3.5-super-vl-120b-a12b");
    } finally {
      delete process.env.AI_API_KEY;
    }
  });

  it("uses unified AI_API_KEY with default NVIDIA NIM multimodal endpoint and model", async () => {
    process.env.AI_API_KEY = "nvapi-test-key";
    let calledUrl = "";
    let calledModel = "";
    const mockFetch = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        calledUrl = String(url);
        const parsed = JSON.parse(String(init?.body ?? "{}")) as {
          model?: string;
        };
        calledModel = parsed.model ?? "";
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    amount: 50000,
                    direction: "expense",
                    confidence: 0.9,
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    );

    try {
      await extractOcrDraftFromImage({
        imageBase64: "AAAA",
        mimeType: "image/png",
        fetchImpl: mockFetch,
      });
      expect(calledUrl).toBe(
        "https://integrate.api.nvidia.com/v1/chat/completions",
      );
      expect(calledModel).toBe("nvidia/nemotron-3.5-super-vl-120b-a12b");
    } finally {
      delete process.env.AI_API_KEY;
    }
  });

  it("falls back to GEMINI_API_KEY when primary provider fails with HTTP 429", async () => {
    process.env.AI_API_KEY = "nvapi-rate-limited";
    process.env.GEMINI_API_KEY = "gemini-backup-key";
    const urls: string[] = [];
    const mockFetch = vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      urls.push(target);
      if (target.includes("nvidia.com")) {
        return new Response("rate limited", { status: 429 });
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  amount: 120000,
                  direction: "expense",
                  merchant: "Shopee",
                  confidence: 0.92,
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    try {
      const draft = await extractOcrDraftFromImage({
        imageBase64: "AAAA",
        mimeType: "image/jpeg",
        fetchImpl: mockFetch,
      });
      expect(draft.amount).toBe(120000);
      expect(draft.merchant).toBe("Shopee");
      expect(urls).toHaveLength(2);
      expect(urls[0]).toContain("nvidia.com");
      expect(urls[1]).toContain("generativelanguage.googleapis.com");
    } finally {
      delete process.env.AI_API_KEY;
      delete process.env.GEMINI_API_KEY;
    }
  });
});
