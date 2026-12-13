import { expect, test } from "@playwright/test";

test.describe("Kasa Live Multi-Node E2E Suite", () => {
  test("1. /agent displays live Jakarta & Lagos channel capacities cleanly", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/agent", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Jakarta Cash Desk/i })
    ).toBeVisible();
    await expect(page.getByText(/Outbound Capacity:/i)).toBeVisible();
    await expect(page.getByText(/Inbound Capacity:/i)).toBeVisible();

    await page.getByRole("button", { name: /Lagos Desk \(NGN\)/i }).click();
    await expect(
      page.getByRole("heading", { name: /Lagos Liquidity Desk/i })
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("2. /demo executes live CASH_OUT + scam probe + /receipts/[id] SHA-256 verification", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo", { waitUntil: "domcontentloaded" });
    await page.locator('input[type="number"]').fill("1");
    await page.getByRole("button", { name: /Lock 1 CKB & Generate Key/i }).click();

    await expect(page.getByText(/HTLC HELD/i)).toBeVisible();
    await expect(page.getByText(/Customer Preimage Custody/i)).toBeVisible();

    await page
      .getByRole("button", { name: /Simulate Agent Scam \(Unauthorized Settle\)/i })
      .click();
    await expect(page.getByText(/SCAM BLOCKED/i)).toBeVisible();
    await expect(page.getByText(/Hash mismatch/i)).toBeVisible();

    await page.getByRole("button", { name: /Mark Fiat Payout Sent/i }).click();
    await expect(page.getByText("FIAT_MARKED_SENT").first()).toBeVisible();

    await page
      .getByRole("button", { name: /Confirm Cash Arrived & Release Preimage/i })
      .click();
    await expect(page.getByText("Cryptographic Receipt")).toBeVisible();

    await page.getByRole("link", { name: /Open Receipt Page/i }).click();
    await expect(page).toHaveURL(/\/receipts\/.+/);

    await page.getByRole("button", { name: /Re-verify Hash Locally/i }).click();
    await expect(
      page.getByText(/MATCH — WebCrypto SHA-256\(preimage\) === paymentHash/i)
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("3. /demo executes live bidirectional CASH_IN flow on Lagos desk", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.goto("/demo", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Cash In → Crypto/i }).click();
    await page.getByRole("button", { name: /^NGN$/ }).click();
    await page.locator('input[type="number"]').fill("1");
    await page.getByRole("button", { name: /Create Cash-In Request/i }).click();

    await expect(
      page.getByRole("button", { name: /Accept Cash-In & Lock Agent Funds/i })
    ).toBeVisible();
    await page
      .getByRole("button", { name: /Accept Cash-In & Lock Agent Funds/i })
      .click();

    await expect(page.getByText(/HTLC HELD/i)).toBeVisible();
    await page.getByRole("button", { name: /Mark Fiat Cash Sent/i }).click();

    await expect(
      page.getByRole("button", { name: /Confirm Fiat Cleared & Release Preimage/i })
    ).toBeVisible();
    await page
      .getByRole("button", { name: /Confirm Fiat Cleared & Release Preimage/i })
      .click();

    await expect(page.getByText("Cryptographic Receipt")).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test("4. /api/metrics/proofs & /demo Economics Comparator serve live PROOF_REPORT.json", async ({
    page,
    request,
  }) => {
    const res = await request.get("/api/metrics/proofs");
    expect(res.ok()).toBeTruthy();
    const metrics = (await res.json()) as {
      source: string;
      totalCycles: number;
      adversarialPassed: number;
    };
    expect(metrics.source).toBe("proof_report_json");
    expect(metrics.totalCycles).toBe(25);
    expect(metrics.adversarialPassed).toBe(10);

    await page.goto("/demo", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByText(/PROOF_REPORT\.json \(25\/25 cycles · 10\/10 adversarial pass\)/i)
    ).toBeVisible();
  });
});
