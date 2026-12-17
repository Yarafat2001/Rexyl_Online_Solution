import { expect, test } from "@playwright/test";

/**
 * Desk smoke test.
 *
 * Covers the parts that unit tests cannot: the server actions behind the desk
 * forms, the flash-redirect pattern, role checks and the fact that a buyer's
 * submission is visible to staff. It creates its own brief through the public
 * API so it does not depend on the demo seed being untouched.
 */

const buyer = {
  company: { name: "Browser Test AB", website: "browser-test.example", countryCode: "SE" },
  contact: { fullName: "Britt Browser", email: "britt@browser-test.example", roleTitle: "Sourcing Manager" },
  requirements: {
    category: "KNITS",
    quantityBand: "1000_5000",
    destinationCountry: "SE",
    timeline: "STANDARD",
    fabricSourcing: "REXYL",
    techPackReady: true,
    sampleRequired: true,
    notes: "Browser test requirement: heavyweight jersey polos in three colours for a spring drop.",
  },
};

test("a buyer brief reaches the desk and a coordinator can work it", async ({ page, request }) => {
  const created = await request.post("/api/briefs", { data: { ...buyer, source: "Playwright" } });
  expect(created.status()).toBe(201);
  const { token } = (await created.json()) as { token: string };

  const submitted = await request.post(`/api/briefs/${token}/submit`, {
    data: { confirm: true, privacyConsent: true },
  });
  expect(submitted.status()).toBe(200);
  const briefId = ((await (await request.get(`/api/briefs/${token}`)).json()) as { brief: { id: string } }).brief.id;

  await page.goto("/login");
  await page.fill("#email", "coordinator@rexyl.net");
  await page.fill("#password", "ChangeMe!2026");
  await page.getByRole("button", { name: /sign in to the desk/i }).click();
  await expect(page).toHaveURL(/\/desk$/);

  await page.goto("/desk/queue");
  await expect(page.getByText("Browser Test AB", { exact: false }).first()).toBeVisible();

  await page.goto(`/desk/briefs/${briefId}`);
  await expect(page.getByRole("heading", { name: /Browser Test AB/i })).toBeVisible();

  const coordinatorId = await page.locator("#ownerId option", { hasText: "Rexyl Coordinator" }).getAttribute("value");
  expect(coordinatorId).toBeTruthy();
  await page.selectOption("#ownerId", coordinatorId!);
  await page.fill("#assign-reason", "Browser test: self-assigned for review.");
  await page.getByRole("button", { name: "Assign owner" }).click();
  await expect(page.locator(".callout-ok")).toContainText(/assigned/i);
  await expect(page.locator(".callout-danger")).toHaveCount(0);

  // SUBMITTED → TRIAGE → UNDER_REVIEW, with a written reason each time.
  await page.selectOption("#to", "TRIAGE");
  await page.fill("#reason", "Completeness and spam screened.");
  await page.getByRole("button", { name: "Record transition" }).click();
  await expect(page.locator(".callout-ok")).toContainText(/moved .* to triage/i);

  await page.selectOption("#to", "UNDER_REVIEW");
  await page.fill("#reason", "Owner assigned and the brief is complete.");
  await page.getByRole("button", { name: "Record transition" }).click();
  await expect(page.locator(".callout-ok")).toContainText(/moved .* to under review/i);

  // Internal note.
  await page.fill("#activity-subject", "Intro call completed");
  await page.fill("#activity-body", "Confirmed the buyer's spring drop and the three-colour range.");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.locator(".callout-ok")).toContainText(/note added/i);
  await expect(page.getByText("Intro call completed")).toBeVisible();

  // Written reply, queued for email.
  await page.fill("#reply-body", "Thank you for the brief. We are reviewing capability and will write again with next steps.");
  await page.getByRole("button", { name: "Queue reply" }).click();
  await expect(page.locator(".callout-ok")).toContainText(/reply queued/i);
  await expect(page.getByText(/Thank you for the brief/)).toBeVisible();

  // Task creation.
  await page.fill("#task-title", "Confirm fabric availability");
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(page.locator(".callout-ok")).toContainText(/task created/i);
  await expect(page.getByText("Confirm fabric availability")).toBeVisible();
});

test("a buyer can complete the four-step brief wizard", async ({ page }) => {
  await page.goto("/brief");

  await page.fill("#field-fullName", "Wanda Wizard");
  await page.fill("#field-email", "wanda@wizard-buyer.example");
  await page.fill("#field-companyName", "Wizard Buyer AB");
  await page.selectOption("#field-companyCountry", "SE");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.selectOption("#field-category", "KNITS");
  await page.fill("#field-notes", "Heavyweight jersey polos in three colours, soft hand-feel, spring delivery.");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.selectOption("#field-quantityBand", "1000_5000");
  await page.selectOption("#field-timeline", "STANDARD");
  await page.selectOption("#field-destinationCountry", "SE");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText("Wizard Buyer AB", { exact: false }).first()).toBeVisible();
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: "Submit sourcing brief" }).click();

  await expect(page.getByRole("heading", { name: /^RX-\d{4}-\d{6}$/ })).toBeVisible();
  const statusLink = page.getByRole("link", { name: "View brief status" });
  await expect(statusLink).toBeVisible();
  await statusLink.click();
  await expect(page).toHaveURL(/\/status\//, { timeout: 30_000 });
  await expect(page.locator(".timeline")).toContainText("Submitted");
});

test("demo role quick-fill (memory) or staff credentials (Postgres) signs into the CRM", async ({ page }) => {
  await page.goto("/login");
  const quickFill = page.getByRole("button", { name: /coordinator: business/i });
  if (await quickFill.count()) {
    // The quick-fill panel is shown only with the in-memory demo adapter.
    await quickFill.click();
  } else {
    await page.fill("#email", "coordinator@rexyl.net");
    await page.fill("#password", "ChangeMe!2026");
  }
  await expect(page.locator("#email")).toHaveValue("coordinator@rexyl.net");
  await expect(page.locator("#password")).toHaveValue("ChangeMe!2026");
  await page.getByRole("button", { name: /sign in to the desk/i }).click();
  await expect(page).toHaveURL(/\/desk$/);
  await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening),/ })).toBeVisible();
  await expect(page.locator(".desk-grid")).not.toContainText(/\d+\.\d+%/);
});

test("the homepage uses distinct public routes and provides an accessible Ask Rexyl chat", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Products", exact: true })).toHaveAttribute("href", "/capabilities");
  await expect(page.getByLabel("Describe a garment or sourcing programme")).toHaveCount(0);

  await page.getByRole("button", { name: "Preview Denim" }).click();
  await expect(page.locator("#home").getByRole("img", { name: "Indigo selvedge denim fabric bolts and washed denim jeans" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Discuss this category" })).toHaveAttribute("href", "/brief?category=DENIM");

  await page.getByRole("button", { name: "Open Ask Rexyl chat" }).click();
  const assistant = page.getByRole("region", { name: "Ask Rexyl message assistant" });
  await expect(assistant).toBeVisible();
  await expect(page.getByLabel("Ask Rexyl a question")).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(assistant).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Open Ask Rexyl chat" })).toBeFocused();

  await page.getByRole("button", { name: "Open Ask Rexyl chat" }).click();
  await expect(assistant).toBeVisible();
  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(assistant).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Open Ask Rexyl chat" })).toBeFocused();
});

test("public pages render", async ({ request }) => {
  for (const path of ["/", "/how-we-communicate", "/capabilities", "/materials", "/about", "/privacy", "/terms", "/brief", "/login", "/robots.txt", "/sitemap.xml"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
  }
});

test("anonymous visitors are redirected away from the desk", async ({ page }) => {
  await page.goto("/desk/queue");
  await expect(page).toHaveURL(/\/login\?next=%2Fdesk/);
});
