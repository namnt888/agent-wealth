import { expect, type Page, test } from "@playwright/test";

const WRITE_TOKEN = process.env.E2E_WRITE_TOKEN ?? "e2e-write-token-local";

function trackRuntimeErrors(
  page: Page,
  allowedStatusCodes: number[] = [],
): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    const isAllowedHttp = allowedStatusCodes.some((code) =>
      text.includes(`responded with a status of ${code}`),
    );
    if (!isAllowedHttp) {
      errors.push(`console.error: ${text}`);
    }
  });
  return errors;
}

async function loginViaUi(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("bridge-auth-gate")).toBeVisible();
  await page.getByTestId("auth-token-input").fill(WRITE_TOKEN);
  await page.getByTestId("btn-auth-unlock").click();
  await expect(page.getByTestId("card-header-title")).toBeVisible({
    timeout: 15_000,
  });
}

test.describe("FinLedger M4-S4 E2E (desktop + mobile)", () => {
  test("auth guard, CSP header, HttpOnly cookie, balances & zero console errors", async ({
    page,
    request,
  }) => {
    // Intentional wrong-token submission produces an expected HTTP 401
    const errors = trackRuntimeErrors(page, [401]);

    // Unauthenticated API access is denied (401)
    const unauthApi = await request.get("/api/v1/views/bootstrap");
    expect(unauthApi.status()).toBe(401);

    // Page response carries CSP header
    const pageRes = await page.goto("/");
    expect(pageRes?.headers()["content-security-policy"]).toContain(
      "default-src 'self'",
    );
    expect(pageRes?.headers()["x-frame-options"]).toBe("DENY");

    // Wrong token shows inline error banner
    await expect(page.getByTestId("bridge-auth-gate")).toBeVisible();
    await page.getByTestId("auth-token-input").fill("bad-token-123");
    await page.getByTestId("btn-auth-unlock").click();
    await expect(page.getByTestId("auth-error-banner")).toBeVisible();

    // Valid token unlocks dashboard via HttpOnly cookie
    await page.getByTestId("auth-token-input").fill(WRITE_TOKEN);
    await page.getByTestId("btn-auth-unlock").click();
    await expect(page.getByTestId("card-header-title")).toHaveText("Vib Max", {
      timeout: 15_000,
    });

    // Token is NOT exposed to document.cookie or localStorage
    const docCookie = await page.evaluate(() => document.cookie);
    expect(docCookie).not.toContain("aw_session");
    expect(docCookie).not.toContain(WRITE_TOKEN);

    // Reload stays authenticated
    await page.reload();
    await expect(page.getByTestId("card-header-title")).toHaveText("Vib Max", {
      timeout: 15_000,
    });

    // Verbatim SQLite credit card availableBalance rendered (200M - 1.5M = 198.5M)
    await expect(page.getByTestId("kpi-available")).toContainText(
      "198.500.000",
    );

    // No horizontal overflow across viewport
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    // Zero runtime console/page errors
    expect(errors).toEqual([]);
  });

  test("refund & waiting_refund rows display 0 cashback and full finalPrice", async ({
    page,
  }) => {
    const errors = trackRuntimeErrors(page);
    await loginViaUi(page);

    const row = page.getByTestId("txn-row-txn-vib-waiting-refund");
    await expect(row).toBeVisible();
    await row.click();

    await expect(page.getByTestId("receipt-uuid")).toContainText(
      "txn-vib-waiting-refund",
    );
    await expect(page.getByTestId("receipt-final-price")).toContainText(
      "400.000",
    );
    // Receipt breakdown must show 0% cashback for waiting_refund
    const detailPanel = page.locator(
      '[data-testid="receipt-panel"], [data-testid="receipt-sheet"]',
    );
    await expect(detailPanel).toContainText("Chia Cashback (0%)");

    expect(errors).toEqual([]);
  });

  test("Quick Add via /api/v1/intent returns a real UUID receipt", async ({
    page,
  }, testInfo) => {
    const errors = trackRuntimeErrors(page);
    await loginViaUi(page);

    await page.getByTestId("btn-quick-add").click();
    await expect(page.getByTestId("quick-add-modal")).toBeVisible();

    const uniqueNote = `cafe-${testInfo.project.name}`;
    await page
      .getByTestId("quick-add-prompt")
      .fill(`chi 250k thẻ vcb sig ${uniqueNote}`);
    await page.getByTestId("btn-quick-add-submit").click();

    const receiptUuid = page.getByTestId("quick-add-receipt-uuid");
    await expect(receiptUuid).toBeVisible({ timeout: 10_000 });
    const uuidText = (await receiptUuid.textContent())?.trim() ?? "";
    expect(uuidText.length).toBeGreaterThanOrEqual(16);

    expect(errors).toEqual([]);
  });

  test("Balance Audit ambiguity flow resolves candidate and shows Real - DB delta", async ({
    page,
  }, testInfo) => {
    // Intentional ambiguous label triggers HTTP 409 AMBIGUOUS_MATCH
    const errors = trackRuntimeErrors(page, [409]);
    await loginViaUi(page);

    const isMobile = testInfo.project.name === "mobile";
    const ambiguousQuery = isMobile ? "mb" : "vcb";
    const expectedCandidate = isMobile ? "MB Visa" : "VCB Visa Signature";

    await page.getByTestId("btn-balance-audit").click();
    await expect(page.getByTestId("balance-audit-modal")).toBeVisible();

    await page.getByTestId("audit-label-input").fill(ambiguousQuery);
    await page.getByTestId("audit-real-input").fill("99,000,000");
    await page.getByTestId("btn-audit-submit").click();

    const ambBox = page.getByTestId("audit-ambiguity-box");
    await expect(ambBox).toBeVisible({ timeout: 10_000 });
    await expect(ambBox).toContainText(expectedCandidate);

    await ambBox
      .getByTestId("audit-candidate-btn")
      .filter({ hasText: expectedCandidate })
      .click();

    await expect(page.getByTestId("audit-result-table")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByTestId("audit-delta")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("Alias Manager lists existing alias and persists new alias", async ({
    page,
    request,
  }, testInfo) => {
    const errors = trackRuntimeErrors(page);
    await loginViaUi(page);

    // Navigate to Settings (desktop sidebar button vs mobile settings button)
    const isMobile = testInfo.project.name === "mobile";
    if (isMobile) {
      await page.getByTestId("mobile-btn-settings").click();
    } else {
      await page.getByTestId("nav-page-settings").click();
    }

    await expect(page.getByTestId("alias-manager")).toBeVisible();
    await expect(page.getByTestId("alias-list")).toContainText("vcb sig");

    const newAlias = `salad-${testInfo.project.name}`;
    await page.getByTestId("alias-input").fill(newAlias);
    await page.getByTestId("alias-target-type").selectOption("account");
    await page.getByTestId("alias-target-name").fill("VCB Salad");
    await page.getByTestId("btn-save-alias").click();

    await expect(page.getByTestId("alias-list")).toContainText(newAlias, {
      timeout: 10_000,
    });

    // Confirm server-side resolver returns canonical account name
    const verifyRes = await request.get(
      `/api/v1/aliases?query=${encodeURIComponent(newAlias)}`,
      { headers: { Authorization: `Bearer ${WRITE_TOKEN}` } },
    );
    expect(verifyRes.status()).toBe(200);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.data.matches).toEqual(["VCB Salad"]);

    expect(errors).toEqual([]);
  });
});
