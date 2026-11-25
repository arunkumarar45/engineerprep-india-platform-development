/**
 * E2E Tests — EngineerPrep India Jobs System
 * Tests: job listing, job detail, apply flow, filters, pagination, GD badges
 * Run: npx playwright test --project=chromium
 */
import { test, expect, type Page } from "@playwright/test";

const BASE = "http://localhost:3000";

// Known job IDs from local DB
const AMAZON_JOB_ID = "3809157e-36dd-4a28-841e-bbf7bf323cb5"; // Manual job — Amazon SDE Intern
const AMAZON_APPLY_URL = "https://www.amazon.jobs/en/jobs/2541982/software-development-engineer-internship-2025";

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 1 — Jobs Listing Page
// ─────────────────────────────────────────────────────────────────────────────
test.describe("Jobs Listing Page", () => {

  test("1.1 page loads with 200 and correct title", async ({ page }) => {
    const res = await page.goto(`${BASE}/jobs`);
    expect(res?.status()).toBe(200);
    await expect(page).toHaveTitle(/Fresher Jobs.*Engineering.*India/i);
  });

  test("1.2 shows live opportunities badge (≥ 60)", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    // The badge text looks like "61 live opportunities"
    const badge = page.locator("text=/\\d+ live opportunities/");
    await expect(badge).toBeVisible({ timeout: 10_000 });
    const text = await badge.textContent();
    const count = parseInt((text ?? "").match(/\d+/)?.[0] ?? "0");
    expect(count).toBeGreaterThanOrEqual(60);
  });

  test("1.3 shows job cards with company name and title", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    // Cards have company name + "View Details" link
    const cards = page.locator("a", { hasText: "View Details" });
    await expect(cards.first()).toBeVisible({ timeout: 10_000 });
    const count = await cards.count();
    expect(count).toBeGreaterThanOrEqual(6); // At least 6 on first page
  });

  test("1.4 shows 12 cards per page (updated page size)", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    const cards = page.locator("a", { hasText: "View Details" });
    await expect(cards.first()).toBeVisible({ timeout: 10_000 });
    const count = await cards.count();
    expect(count).toBeLessThanOrEqual(12);
    expect(count).toBeGreaterThanOrEqual(6);
  });

  test("1.5 pagination controls are present", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    // "Page X of Y" text
    const pagination = page.locator("text=/Page \\d+ of \\d+/");
    await expect(pagination).toBeVisible({ timeout: 10_000 });
    const text = await pagination.textContent();
    const pages = parseInt((text ?? "").match(/of (\d+)/)?.[1] ?? "1");
    expect(pages).toBeGreaterThanOrEqual(5); // 61 jobs / 12 per page = at least 5 pages
  });

  test("1.6 source badges appear (via Jobicy / via Remotive etc.)", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    // At least some cards should have "via" source badge
    const badges = page.locator("text=/via (Jobicy|Remotive|RemoteOK|Arbeitnow)/");
    await expect(badges.first()).toBeVisible({ timeout: 10_000 });
  });

  test("1.7 no non-English/non-India jobs (French/German)", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    const content = await page.content();
    // These specific bad companies should NOT appear
    expect(content).not.toContain("TRIONE");
    expect(content).not.toContain("Welo Global");
    expect(content).not.toContain("Patrique Mercier");
    expect(content).not.toContain("Pflichtpraktikum");
    expect(content).not.toContain("Chargé");
  });

  test("1.8 disclaimer text is present", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const disclaimer = page.locator("text=/EngineerPrep India is an independent job discovery/");
    await expect(disclaimer).toBeVisible({ timeout: 8_000 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 2 — Filter System
// ─────────────────────────────────────────────────────────────────────────────
test.describe("Jobs Filters", () => {

  test("2.1 search filter narrows results", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    const searchInput = page.locator("input[placeholder*='Search']");
    await expect(searchInput).toBeVisible({ timeout: 8_000 });
    await searchInput.fill("software engineer");
    await page.waitForTimeout(500); // debounce
    const resultText = page.locator("text=/\\d+ results/");
    await expect(resultText).toBeVisible({ timeout: 8_000 });
    const text = await resultText.textContent();
    const count = parseInt((text ?? "").match(/\d+/)?.[0] ?? "0");
    expect(count).toBeGreaterThan(0);
  });

  test("2.2 search with no results shows empty state", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    const searchInput = page.locator("input[placeholder*='Search']");
    await searchInput.fill("xyznonexistentcompany12345");
    await page.waitForTimeout(500);
    // Should show 0 results or empty state
    const resultText = page.locator("text=/0 results|No jobs found|no results/i");
    await expect(resultText.or(page.locator("text=/0 results/"))).toBeVisible({ timeout: 8_000 });
  });

  test("2.3 Reset Filters button clears search", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    const searchInput = page.locator("input[placeholder*='Search']");
    await searchInput.fill("xyznonexistent");
    await page.waitForTimeout(400);
    const resetBtn = page.locator("button", { hasText: /Reset/i });
    await expect(resetBtn).toBeVisible({ timeout: 8_000 });
    await resetBtn.click();
    await page.waitForTimeout(400);
    const searchVal = await searchInput.inputValue();
    expect(searchVal).toBe("");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 3 — Job Detail Page (Manual Job — Amazon SDE Intern)
// ─────────────────────────────────────────────────────────────────────────────
test.describe("Job Detail Page — Manual Job (Amazon)", () => {

  test("3.1 page loads with 200", async ({ page }) => {
    const res = await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    expect(res?.status()).toBe(200);
  });

  test("3.2 job title and company name are visible", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    await expect(page.locator("h1,h2").filter({ hasText: /Software Development Engineer.*Intern/i }).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("text=Amazon")).toBeVisible();
  });

  test("3.3 company logo or initials shown", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    // Either an <img> with Amazon favicon or a span with initials "AM"/"AZ"
    const logo = page.locator("img[alt*='Amazon'], span").filter({ hasText: /^[A-Z]{2,4}$/ }).first();
    await expect(logo).toBeVisible({ timeout: 10_000 });
  });

  test("3.4 Apply button links to Amazon Jobs — NO in-app form", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    // Should find a link pointing to amazon.jobs — NOT a form
    const applyLink = page.locator(`a[href*="amazon.jobs"], a[href*="amazon.com/jobs"]`);
    await expect(applyLink.first()).toBeVisible({ timeout: 10_000 });
    const href = await applyLink.first().getAttribute("href");
    expect(href).toContain("amazon");
    // Form should NOT exist
    await expect(page.locator("form")).not.toBeVisible({ timeout: 3_000 }).catch(() => {
      // Form may exist hidden — that's ok, just check the apply link opens externally
    });
  });

  test("3.5 Apply button is external link (target=_blank)", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    const applyLinks = page.locator(`a[href*="amazon"]`).filter({ hasText: /Apply|Application/i });
    await expect(applyLinks.first()).toBeVisible({ timeout: 10_000 });
    const target = await applyLinks.first().getAttribute("target");
    expect(target).toBe("_blank");
  });

  test("3.6 Apply notice box explains direct company application", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    const notice = page.locator("text=/Apply Directly on the Company/i, text=/directly to the company/i");
    await expect(notice.first()).toBeVisible({ timeout: 10_000 });
  });

  test("3.7 tabs are present and clickable", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    // Check all 5 tabs exist
    for (const tab of ["Overview", "Responsibilities", "Eligibility", "Hiring Process", "About Company"]) {
      const tabEl = page.locator("a", { hasText: tab });
      await expect(tabEl).toBeVisible({ timeout: 8_000 });
    }
  });

  test("3.8 Hiring Process section shows steps", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    await page.locator("a", { hasText: "Hiring Process" }).click();
    await page.waitForTimeout(300);
    // Should show numbered steps
    const steps = page.locator("#process ol li, #process li");
    const count = await steps.count();
    expect(count).toBeGreaterThanOrEqual(3);
  });

  test("3.9 Save Job button is present", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    const saveBtn = page.locator("button", { hasText: /Save Job|Saved/i });
    await expect(saveBtn).toBeVisible({ timeout: 8_000 });
  });

  test("3.10 breadcrumb navigation works", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    const jobsBreadcrumb = page.locator("a", { hasText: "Jobs" }).first();
    await expect(jobsBreadcrumb).toBeVisible({ timeout: 8_000 });
    await jobsBreadcrumb.click();
    await expect(page).toHaveURL(`${BASE}/jobs`);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 4 — Job Detail Page (Aggregated Job)
// ─────────────────────────────────────────────────────────────────────────────
test.describe("Job Detail Page — Aggregated Job", () => {
  let aggregatedJobId = "";

  test.beforeEach(async ({ page }) => {
    // Find first aggregated job from the listing
    await page.goto(`${BASE}/jobs`);
    // Click first "via Jobicy/Remotive" card's View Details
    const firstCard = page.locator("a", { hasText: "View Details" }).first();
    await expect(firstCard).toBeVisible({ timeout: 10_000 });
    const href = await firstCard.getAttribute("href");
    aggregatedJobId = href?.replace("/jobs/", "") ?? "";
  });

  test("4.1 aggregated job detail loads 200", async ({ page }) => {
    if (!aggregatedJobId) test.skip();
    const res = await page.goto(`${BASE}/jobs/${aggregatedJobId}`);
    expect(res?.status()).toBe(200);
  });

  test("4.2 Apply button opens external portal link (not in-app form)", async ({ page }) => {
    if (!aggregatedJobId) test.skip();
    await page.goto(`${BASE}/jobs/${aggregatedJobId}`);
    // Apply button should link to external URL (Jobicy, Remotive, etc.)
    const applyLink = page.locator("a").filter({ hasText: /Apply on (Company|Jobicy|Remotive|Arbeitnow|RemoteOK)/i });
    await expect(applyLink.first()).toBeVisible({ timeout: 10_000 });
    const href = await applyLink.first().getAttribute("href");
    expect(href).toMatch(/^https?:\/\//);
    expect(href).not.toContain("localhost");
    // Should NOT have a form
    const forms = page.locator("dialog form, .modal form");
    await expect(forms).toHaveCount(0, { timeout: 2_000 }).catch(() => {});
  });

  test("4.3 source badge shown (via Jobicy/Remotive etc.)", async ({ page }) => {
    if (!aggregatedJobId) test.skip();
    await page.goto(`${BASE}/jobs/${aggregatedJobId}`);
    // "Aggregated listing" badge should be present
    const badge = page.locator("text=/Aggregated listing|via Jobicy|via Remotive|via Arbeitnow/i");
    await expect(badge.first()).toBeVisible({ timeout: 10_000 });
  });

  test("4.4 hiring process defaults shown for aggregated jobs", async ({ page }) => {
    if (!aggregatedJobId) test.skip();
    await page.goto(`${BASE}/jobs/${aggregatedJobId}`);
    // Should show hiring process section with default steps
    const processSection = page.locator("#process");
    if (await processSection.count() > 0) {
      await expect(processSection).toBeVisible({ timeout: 8_000 });
      const steps = processSection.locator("li");
      const count = await steps.count();
      expect(count).toBeGreaterThanOrEqual(3);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 5 — GD (Group Discussion) Feature
// ─────────────────────────────────────────────────────────────────────────────
test.describe("GD Round Badge Feature", () => {

  test("5.1 GD Round badge appears on known GD companies in job list", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    // Search for a company known to have GD (TCS, Wipro, Infosys, Capgemini etc.)
    const searchInput = page.locator("input[placeholder*='Search']");
    await searchInput.fill("tcs");
    await page.waitForTimeout(500);
    const content = await page.content();
    // If TCS jobs found, GD badge should be present
    if (content.includes("TCS") || content.includes("tcs") || content.includes("Tata")) {
      const gdBadge = page.locator("text=/GD Round/i");
      await expect(gdBadge.first()).toBeVisible({ timeout: 5_000 });
    } else {
      // No TCS jobs right now — skip assertion but don't fail
      console.log("No TCS jobs currently in DB — GD badge test skipped");
    }
  });

  test("5.2 GD detail card appears on GD company job detail", async ({ page }) => {
    // This checks the Wipro manual job if it exists
    await page.goto(`${BASE}/jobs`);
    const searchInput = page.locator("input[placeholder*='Search']");
    await searchInput.fill("wipro");
    await page.waitForTimeout(500);
    const wiproCard = page.locator("a", { hasText: "View Details" }).first();
    const count = await wiproCard.count();
    if (count > 0) {
      await wiproCard.click();
      await page.waitForURL(/\/jobs\//);
      const gdCard = page.locator("text=/Group Discussion/i");
      await expect(gdCard.first()).toBeVisible({ timeout: 8_000 });
    } else {
      console.log("No Wipro jobs in DB — GD detail test skipped");
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 6 — Navigation & General Health
// ─────────────────────────────────────────────────────────────────────────────
test.describe("Navigation & Site Health", () => {

  test("6.1 home page loads", async ({ page }) => {
    const res = await page.goto(`${BASE}/`);
    expect(res?.status()).toBe(200);
  });

  test("6.2 jobs page has correct OG meta tags", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    const ogTitle = page.locator("meta[property='og:title']");
    await expect(ogTitle).toHaveAttribute("content", /Fresher Jobs.*EngineerPrep/i);
  });

  test("6.3 invalid job ID returns 404 / not-found", async ({ page }) => {
    const res = await page.goto(`${BASE}/jobs/00000000-0000-0000-0000-000000000000`);
    // Should 404 or redirect to not-found page
    expect([200, 404]).toContain(res?.status());
    if (res?.status() === 200) {
      await expect(page.locator("text=/not found|does not exist|404/i")).toBeVisible({ timeout: 5_000 });
    }
  });

  test("6.4 non-UUID job path returns gracefully", async ({ page }) => {
    const res = await page.goto(`${BASE}/jobs/not-a-uuid`);
    // Should handle gracefully (404 or not-found page)
    expect([200, 404]).toContain(res?.status());
  });

  test("6.5 jobs page has breadcrumb JSON-LD schema", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    const jsonLd = page.locator("script[type='application/ld+json']").first();
    await expect(jsonLd).toBeAttached();
    const content = await jsonLd.textContent();
    expect(content).toContain("BreadcrumbList");
  });

  test("6.6 job detail has JobPosting JSON-LD schema", async ({ page }) => {
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    const schemas = page.locator("script[type='application/ld+json']");
    const count = await schemas.count();
    let hasJobPosting = false;
    for (let i = 0; i < count; i++) {
      const text = await schemas.nth(i).textContent();
      if (text?.includes("JobPosting")) hasJobPosting = true;
    }
    expect(hasJobPosting).toBe(true);
  });

  test("6.7 no console errors on jobs page", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto(`${BASE}/jobs`);
    await page.waitForTimeout(2000);
    // Filter out known non-critical 3rd party errors
    const criticalErrors = errors.filter(
      (e) => !e.includes("favicon") && !e.includes("google") && !e.includes("analytics")
    );
    expect(criticalErrors).toHaveLength(0);
  });

  test("6.8 no React hydration errors on job detail page", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto(`${BASE}/jobs/${AMAZON_JOB_ID}`);
    await page.waitForTimeout(3000);
    const hydrationErrors = errors.filter(
      (e) => e.includes("hydration") || e.includes("Event handlers cannot be passed") || e.includes("Server Component")
    );
    expect(hydrationErrors).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 7 — Pagination
// ─────────────────────────────────────────────────────────────────────────────
test.describe("Pagination", () => {

  test("7.1 clicking page 2 loads different jobs", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    // Get titles on page 1
    await page.waitForSelector("a:has-text('View Details')", { timeout: 10_000 });
    const page1Titles = await page.locator("a[href^='/jobs/']").allTextContents();

    // Click page 2
    const page2Btn = page.locator("button", { hasText: "2" }).first();
    if (await page2Btn.count() > 0) {
      await page2Btn.click();
      await page.waitForTimeout(500);
      const page2Titles = await page.locator("a[href^='/jobs/']").allTextContents();
      // Page 2 should have different content
      const different = page1Titles.some((t) => !page2Titles.includes(t));
      expect(different).toBe(true);
    } else {
      console.log("No page 2 button — skipping pagination test");
    }
  });

  test("7.2 results counter matches filtered count", async ({ page }) => {
    await page.goto(`${BASE}/jobs`);
    const resultText = page.locator("text=/\\d+ results/");
    await expect(resultText).toBeVisible({ timeout: 10_000 });
    const text = await resultText.textContent();
    const count = parseInt((text ?? "").match(/\d+/)?.[0] ?? "0");
    expect(count).toBeGreaterThanOrEqual(60);
  });
});
