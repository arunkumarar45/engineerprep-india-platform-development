import { test, expect } from "@playwright/test";

const EXPECTED_BRANCHES = {
  CSE: ["BCS701", "BCS702", "BCS703", "BCS714A", "BME755C"],
  ISE: ["BIS701", "BCS702", "BIS703", "BCS714A", "BTE755C"],
  "AI&DS": ["BAI701", "BAD702", "BAD703", "BAD714B", "BAD714C", "BAD714D", "BME755C"],
};

const PDF_FILES = [
  "VTU_7th_Sem_CSE_2022_BCS701_IoT_PYQs.pdf",
  "VTU_7th_Sem_CSE_2022_BCS702_Parallel_Computing_PYQs.pdf",
  "VTU_7th_Sem_CSE_2022_BCS703_Cryptography_Network_Security_PYQs.pdf",
  "VTU_7th_Sem_CSE_2022_BCS714A_Deep_Learning_PYQs.pdf",
  "VTU_7th_Sem_CSE_2022_BME755C_Operations_Research_PYQs.pdf",
  "VTU_7th_Sem_ISE_2022_BIS701_Big_Data_Analytics_PYQs.pdf",
  "VTU_7th_Sem_ISE_2022_BIS703_Information_Network_Security_PYQs.pdf",
  "VTU_7th_Sem_ISE_2022_BTE755C_Embedded_System_Application_PYQs.pdf",
  "VTU_7th_Sem_AIDS_2022_BAI701_Deep_Learning_RL_PYQs.pdf",
  "VTU_7th_Sem_AIDS_2022_BAD702_Statistical_ML_PYQs.pdf",
  "VTU_7th_Sem_AIDS_2022_BAD703_Data_Security_Privacy_PYQs.pdf",
  "VTU_7th_Sem_AIDS_2022_BAD714B_Business_Analytics_PYQs.pdf",
  "VTU_7th_Sem_AIDS_2022_BAD714C_Data_Engineering_MLO_PYQs.pdf",
  "VTU_7th_Sem_AIDS_2022_BAD714D_Social_Network_Analysis_PYQs.pdf",
];

test.describe("VTU 7th Sem 2022 Scheme PYQs Verification", () => {
  test("all 14 PDF files are served directly with application/pdf and %PDF header", async ({ request }) => {
    for (const file of PDF_FILES) {
      const res = await request.get(`/vtu-pyqs/${file}`);
      expect(res.status(), `${file} HTTP status`).toBe(200);
      expect(res.headers()["content-type"]).toContain("application/pdf");
      const buf = await res.body();
      expect(buf.subarray(0, 5).toString("ascii"), `${file} PDF magic bytes`).toBe("%PDF-");
      expect(buf.length).toBeGreaterThan(100_000);
    }
  });

  for (const [branchCode, expectedCodes] of Object.entries(EXPECTED_BRANCHES)) {
    test(`Question Papers filters cleanly for ${branchCode} -> Semester 7 -> 2022 Scheme`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });

      await page.goto("/vtu/question-papers");
      await expect(page.getByRole("heading", { name: /Question Papers/i })).toBeVisible();

      // Select Branch, Semester 7, Scheme 2022
      const branchSelect = page.getByLabel("Branch");
      await branchSelect.selectOption({ label: branchCode });

      const semSelect = page.getByLabel("Semester");
      await semSelect.selectOption({ label: "Semester 7" });

      const schemeSelect = page.getByLabel("Scheme");
      await schemeSelect.selectOption({ label: "2022" });

      for (const code of expectedCodes) {
        const cardTitle = page.locator("h3", { hasText: `[${code}]` }).first();
        await expect(cardTitle, `${branchCode} missing ${code}`).toBeVisible();
      }

      // Check zero console errors
      expect(consoleErrors, `Console errors on ${branchCode}`).toEqual([]);
    });
  }

  test("BAD714B, BAD714C, BAD714D electives appear separately under AI&DS and open valid PDF viewers", async ({ page }) => {
    await page.goto("/vtu/question-papers");
    await page.getByLabel("Branch").selectOption({ label: "AI&DS" });
    await page.getByLabel("Semester").selectOption({ label: "Semester 7" });
    await page.getByLabel("Scheme").selectOption({ label: "2022" });

    for (const code of ["BAD714B", "BAD714C", "BAD714D"]) {
      const heading = page.locator("h3", { hasText: `[${code}]` }).first();
      await expect(heading).toBeVisible();
    }

    // Open BAD714D viewer in same page via href
    const viewHref = await page
      .locator("h3", { hasText: "[BAD714D]" })
      .first()
      .locator("a")
      .getAttribute("href");
    expect(viewHref).toMatch(/^\/vtu\/view\//);
    await page.goto(viewHref!);
    await expect(page.locator("h1", { hasText: "BAD714D" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Download/i }).first()).toBeVisible();
    await expect(page.locator("iframe, embed, object").first()).toBeVisible();
  });

  test("mobile layout renders filters and cards cleanly without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/vtu/question-papers");
    const filterToggle = page.getByRole("button", { name: /Filter Resources/i });
    await expect(filterToggle).toBeVisible();
    await filterToggle.click();

    await page.getByLabel("Branch").selectOption({ label: "CSE" });
    await page.getByLabel("Semester").selectOption({ label: "Semester 7" });
    await page.getByLabel("Scheme").selectOption({ label: "2022" });

    await expect(page.locator("h3", { hasText: "[BCS701]" }).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow).toBe(false);
  });
});
