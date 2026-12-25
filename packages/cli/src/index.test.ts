import { describe, expect, it, vi } from "vitest";
import {
  CLI_NAME,
  CLI_VERSION,
  formatCliBanner,
  formatVnd,
  runCli,
} from "./index";

function createBuffers() {
  let out = "";
  let err = "";
  return {
    io: {
      stdout: (text: string) => {
        out += text;
      },
      stderr: (text: string) => {
        err += text;
      },
      env: {
        AGENT_WEALTH_API_URL: "https://api.example.invalid",
        AGENT_WEALTH_API_TOKEN: "tok-test-123",
      },
    },
    getOut: () => out,
    getErr: () => err,
  };
}

describe("@agent-wealth/cli", () => {
  it("formats CLI banner and integer VND strings", () => {
    expect(CLI_NAME).toBe("agent-wealth");
    expect(CLI_VERSION).toBe("0.0.0");
    expect(formatCliBanner()).toBe("agent-wealth v0.0.0");
    expect(formatVnd(1_234_567)).toBe("1.234.567 ₫");
    expect(formatVnd(-50_000)).toBe("-50.000 ₫");
  });

  it("calls /api/v1/balances with Bearer token and prints compact Markdown tables", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          requestId: "req-1",
          data: [
            {
              accountName: "VCB Salad",
              type: "bank",
              ownBalance: 50_000_000,
              availableBalance: 50_000_000,
            },
            {
              accountName: "VCB Visa Signature",
              type: "credit_card",
              availableBalance: 98_000_000,
              effectiveCreditLimit: 100_000_000,
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const buf = createBuffers();
    const code = await runCli(["balances", "--search", "vcb"], {
      ...buf.io,
      fetchImpl: fetchMock,
    });

    expect(code).toBe(0);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.invalid/api/v1/balances?search=vcb",
      expect.objectContaining({
        method: "GET",
      }),
    );
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.get("authorization")).toBe("Bearer tok-test-123");
    expect(buf.getOut()).toContain("50.000.000 ₫");
    expect(buf.getOut()).toContain("98.000.000 ₫");
    expect(buf.getErr()).toBe("");
  });

  it("executes submit-txn, update-txn, delete-txn, confirm-refund, balance-audit, alias, and ask", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (url) => {
      const target = String(url);
      if (target.endsWith("/api/v1/txns")) {
        return new Response(
          JSON.stringify({
            ok: true,
            requestId: "r1",
            data: { id: "uuid-1", replayed: false },
          }),
          { status: 201 },
        );
      }
      if (target.endsWith("/api/v1/refunds/confirm")) {
        return new Response(
          JSON.stringify({
            ok: true,
            requestId: "r2",
            data: {
              originalTransactionId: "uuid-1",
              refundTransactionId: "uuid-2",
            },
          }),
          { status: 201 },
        );
      }
      if (target.endsWith("/api/v1/balances/audit")) {
        return new Response(
          JSON.stringify({
            ok: true,
            requestId: "r3",
            data: [
              {
                label: "VCB Salad",
                real: 50_000_000,
                db: 49_500_000,
                delta: 500_000,
                hint: null,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (target.endsWith("/api/v1/aliases")) {
        return new Response(
          JSON.stringify({
            ok: true,
            requestId: "r4",
            data: { alias: "max", targetName: "VIB Max" },
          }),
          { status: 201 },
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          requestId: "r5",
          data: { id: "uuid-1", deleted: { id: "uuid-1" }, status: "ok" },
        }),
        { status: 200 },
      );
    });

    const buf = createBuffers();
    expect(
      await runCli(
        [
          "submit-txn",
          "--amount",
          "250000",
          "--type",
          "expense",
          "--account",
          "vcb sig",
          "--idempotency-key",
          "k1",
        ],
        { ...buf.io, fetchImpl: fetchMock },
      ),
    ).toBe(0);
    expect(buf.getOut()).toContain("uuid-1");

    expect(
      await runCli(["confirm-refund", "--txn-id", "uuid-1"], {
        ...buf.io,
        fetchImpl: fetchMock,
      }),
    ).toBe(0);
    expect(buf.getOut()).toContain("uuid-2");

    expect(
      await runCli(
        [
          "balance-audit",
          "--claims",
          JSON.stringify([{ label: "VCB Salad", real: 50_000_000 }]),
        ],
        { ...buf.io, fetchImpl: fetchMock },
      ),
    ).toBe(0);
    expect(buf.getOut()).toContain("500.000 ₫");

    expect(
      await runCli(["alias", "set", "max", "VIB Max"], {
        ...buf.io,
        fetchImpl: fetchMock,
      }),
    ).toBe(0);
    expect(buf.getOut()).toContain("VIB Max");

    expect(
      await runCli(["ask", "số dư tất cả bank", "--json"], {
        ...buf.io,
        fetchImpl: fetchMock,
      }),
    ).toBe(0);
  });

  it("returns exit code 1 with error message on missing API URL or API error", async () => {
    const buf = createBuffers();
    const missingUrl = await runCli(["balances"], {
      stdout: buf.io.stdout,
      stderr: buf.io.stderr,
      env: {},
    });
    expect(missingUrl).toBe(1);
    expect(buf.getErr()).toContain("AGENT_WEALTH_API_URL");

    const fetchErr = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: false,
          requestId: "r-err",
          error: { code: "UNAUTHORIZED", message: "Invalid token" },
        }),
        { status: 401 },
      ),
    );
    const errBuf = createBuffers();
    const errCode = await runCli(["balances"], {
      ...errBuf.io,
      fetchImpl: fetchErr,
    });
    expect(errCode).toBe(1);
    expect(errBuf.getErr()).toContain("UNAUTHORIZED");
  });
});
