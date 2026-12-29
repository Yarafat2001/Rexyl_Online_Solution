import { expect, test } from "@playwright/test";

interface FakeRecognitionHandle {
  onresult:
    | ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void)
    | null;
  onend: (() => void) | null;
}

declare global {
  interface Window {
    __recognition?: FakeRecognitionHandle;
    __spoken?: string;
    __lastUtterance?: { onend?: (() => void) | null; text?: string };
  }
}

/**
 * Desk smoke test.
 *
 * Covers the parts that unit tests cannot: the server actions behind the desk
 * forms, the flash-redirect pattern, role checks and the fact that a buyer's
 * submission is visible to staff. It creates its own brief through the public
 * API so it does not depend on the demo seed being untouched.
 */

const experimentEnabled = process.env.NEXT_PUBLIC_EXPERIMENT === "1";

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

test("a buyer brief reaches the desk and an admin can work it", async ({ page, request }) => {
  const created = await request.post("/api/briefs", { data: { ...buyer, source: "Playwright" } });
  expect(created.status()).toBe(201);
  const { token } = (await created.json()) as { token: string };

  const submitted = await request.post(`/api/briefs/${token}/submit`, {
    data: { confirm: true, privacyConsent: true },
  });
  expect(submitted.status()).toBe(200);
  const briefId = ((await (await request.get(`/api/briefs/${token}`)).json()) as { brief: { id: string } }).brief.id;

  await page.goto("/admin/login");
  await page.fill("#email", "admin@rexyl.net");
  await page.fill("#password", "ChangeMe!2026");
  await page.getByRole("button", { name: /sign in to admin/i }).click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/queue");
  await expect(page.getByText("Browser Test AB", { exact: false }).first()).toBeVisible();

  await page.goto(`/admin/briefs/${briefId}`);
  await expect(page.getByRole("heading", { name: /Browser Test AB/i })).toBeVisible();

  const coordinatorId = await page.locator("#ownerId option", { hasText: "Desk Admin" }).getAttribute("value");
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

test("admin sign-in shows a simple access panel and password visibility toggle", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin/login");
  await expect(page.getByRole("heading", { name: "Two roles. One secure desk." })).toBeVisible();
  await expect(page.locator(".login-role-card")).toHaveCount(2);
  await expect(page.locator(".admin-access")).toContainText("Super Admin");
  await expect(page.locator(".admin-access")).toContainText("Desk operations");

  // Test credentials and buyer help links are not exposed in the UI.
  const main = page.locator("main");
  await expect(main).not.toContainText(/Demo Quick Fill|Demo mode/i);
  await expect(main).not.toContainText(/Test accounts|Local testing/i);
  await expect(main).not.toContainText("ChangeMe!2026");
  await expect(main).not.toContainText("BuyerDemo!2026");
  await expect(main).not.toContainText("ngicain20@gmail.com");
  await expect(main).not.toContainText("New buyer?");
  await expect(main).not.toContainText("Already approved?");

  // The simple access panel sits on the left; the sign-in form is on the right.
  const accessX = (await page.locator(".admin-access").boundingBox())?.x ?? 0;
  const authX = (await page.locator(".admin-auth").boundingBox())?.x ?? 0;
  expect(accessX).toBeLessThan(authX);

  // Password visibility toggle.
  const password = page.locator("#password");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password).toHaveAttribute("type", "password");

  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `admin login horizontal overflow at ${width}px`).toBe(0);
  }
});

test("staff credentials sign into the Admin console", async ({ page }) => {
  await page.goto("/admin/login");
  await page.fill("#email", "admin@rexyl.net");
  await page.fill("#password", "ChangeMe!2026");
  await expect(page.locator("#email")).toHaveValue("admin@rexyl.net");
  await expect(page.locator("#password")).toHaveValue("ChangeMe!2026");
  await page.getByRole("button", { name: /sign in to admin/i }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: /Good (morning|afternoon|evening),/ })).toBeVisible();
  await expect(page.locator(".desk-grid")).not.toContainText(/\d+\.\d+%/);
});

test("buyer sign-in is clean and the ABC test buyer can open the portal with a password", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/customer/login");
  await expect(page.getByRole("heading", { name: "Buyer portal sign in" })).toBeVisible();
  await expect(page.locator(".buyer-login-aside")).toContainText("Your sourcing workspace, in one place.");
  await expect(page.locator("main")).not.toContainText(/Demo mode|Demo operator/i);
  await expect(page.getByRole("button", { name: "Email sign-in link" })).toHaveAttribute("aria-pressed", "true");

  // Magic link request: local preview appears as a normal single-use link, never as demo mode.
  await page.fill("#customer-email", "ngicain20@gmail.com");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("Your sign-in link is ready")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue to buyer portal →" })).toHaveAttribute(
    "href",
    /\/customer\/auth\/verify\?token=/,
  );
  await expect(page.locator("main")).not.toContainText(/Demo mode|Demo operator/i);

  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `buyer login horizontal overflow at ${width}px`).toBe(0);
  }

  // Password path for the ABC Company test buyer.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/customer/login?mode=password");
  await expect(page.getByRole("button", { name: "Password", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#customer-password")).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.locator("#customer-password")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(page.locator("#customer-password")).toHaveAttribute("type", "password");
  await page.fill("#customer-email", "ngicain20@gmail.com");
  await page.fill("#customer-password", "BuyerDemo!2026");
  await page.getByRole("button", { name: "Sign in to portal" }).click();
  await expect(page).toHaveURL(/\/customer\/dashboard$/);
  await expect(page.getByRole("heading", { name: /Welcome, Alex/ })).toBeVisible();
  await expect(page.locator(".desk-head")).toContainText("ABC Company");
});

test("buyer portal keeps navigation, hierarchy and empty states polished on desktop and mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/customer/login?mode=password");
  await page.fill("#customer-email", "ngicain20@gmail.com");
  await page.fill("#customer-password", "BuyerDemo!2026");
  await page.getByRole("button", { name: "Sign in to portal" }).click();
  await expect(page).toHaveURL(/\/customer\/dashboard$/);
  await expect(page.getByRole("heading", { name: /Welcome, Alex/ })).toBeVisible();

  // First-time buyer onboarding and actionable empty states.
  await expect(page.getByRole("heading", { name: "Start your first sourcing brief" })).toBeVisible();
  // The onboarding panel owns the primary CTA; the page header does not repeat it.
  await expect(page.getByRole("link", { name: "Start a sourcing brief" })).toHaveCount(1);

  const pages = [
    ["/customer/dashboard", /Welcome, Alex/],
    ["/customer/briefs", /^My briefs$/],
    ["/customer/messages", /^Messages$/],
    ["/customer/orders", /^(Orders, invoices & documents|Shared documents)$/],
    ["/customer/quotations", /^Quotations$/],
    ["/customer/profile", /^Profile & account access$/],
  ] as const;
  for (const [path, heading] of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    // Quotations only appears in the portal navigation when the finance module is active.
    if ((await page.locator(`.customer-nav a[href='${path}']`).count()) > 0) {
      await expect(page.locator(".customer-nav a[aria-current='page']")).toHaveCount(1);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `desktop horizontal overflow on ${path}`).toBe(0);
  }

  // Messages stay writable for a buyer without briefs: the composer creates a draft brief with the first message.
  await page.goto("/customer/messages");
  await expect(page.getByText("No conversations yet")).toBeVisible();
  await expect(page.getByText("New draft brief — created with this message")).toBeVisible();
  await expect(page.locator("#msg-brief")).toHaveCount(0);
  await expect(page.locator("#msg-subject")).toBeEnabled();
  await expect(page.locator("#msg-body")).toBeVisible();
  await expect(page.locator("#msg-body")).toBeEnabled();
  await expect(page.getByRole("button", { name: "Send message" })).toBeEnabled();

  // Profile password UX: eye toggle, live requirements and confirm-match status.
  await page.goto("/customer/profile");
  await expect(page.locator("#cp-current-pw")).toBeVisible();
  const newPassword = page.locator("#cp-new-pw");
  const toggler = newPassword.locator("xpath=..").getByRole("button");
  await expect(newPassword).toHaveAttribute("type", "password");
  await toggler.click();
  await expect(newPassword).toHaveAttribute("type", "text");
  await toggler.click();
  await expect(newPassword).toHaveAttribute("type", "password");

  await expect(page.getByRole("button", { name: "Update password" })).toBeDisabled();
  await newPassword.fill("Rexyl2026!");
  await page.locator("#cp-confirm-pw").fill("Rexyl2026!");
  await expect(page.locator(".cp-match.is-match")).toContainText("Passwords match");
  await expect(page.locator(".cp-req.is-met")).toHaveCount(3);

  // Wider desktop: match the public site's wide container, footer and filled red Sign out.
  await page.setViewportSize({ width: 1864, height: 1000 });
  await page.goto("/customer/dashboard");
  const wide = await page.evaluate(() => {
    const container = document.querySelector<HTMLElement>(".cp-main .container");
    const signOut = document.querySelector<HTMLElement>(".cp-header-actions button[type='submit']");
    const signOutBg = signOut ? getComputedStyle(signOut).backgroundColor : "";
    const rgb = signOutBg.match(/\d+/g)?.map(Number) ?? [];
    return {
      containerWidth: container ? container.getBoundingClientRect().width : 0,
      expectedWidth: Math.min(1760, window.innerWidth * 0.96),
      signOutClasses: signOut?.className ?? "",
      signOutBg,
      signOutIsRed: rgb.length >= 3 && rgb[0] > rgb[1] && rgb[0] > rgb[2],
      headerHeight: document.querySelector<HTMLElement>(".cp-header")?.getBoundingClientRect().height ?? 0,
    };
  });
  expect(wide.containerWidth).toBeGreaterThan(wide.expectedWidth - 4);
  expect(wide.headerHeight).toBeGreaterThanOrEqual(80);
  expect(wide.signOutClasses).toContain("btn-primary");
  expect(wide.signOutIsRed, `Sign out background ${wide.signOutBg} should be red`).toBe(true);
  const footer = page.locator("footer.footer");
  await expect(footer).toBeVisible();
  await expect(footer.getByRole("link", { name: /buyer dashboard/i })).toBeVisible();
  await expect(footer.getByRole("link", { name: /my briefs/i })).toBeVisible();
  await expect(footer.getByRole("link", { name: /^messages$/i })).toBeVisible();
  await expect(footer.getByRole("link", { name: /profile (&|and) security/i })).toBeVisible();

  // Mobile: portal nav stays visible and scrollable, no horizontal overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/customer/dashboard", "/customer/messages", "/customer/profile"]) {
    await page.goto(path);
    const nav = page.locator(".customer-nav");
    await expect(nav).toBeVisible();
    await expect(page.locator(".cp-avatar")).toBeVisible();
    for (const label of ["Dashboard", "My briefs", "Messages", "Profile"]) {
      await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    const metrics = await page.evaluate(() => {
      const navEl = document.querySelector<HTMLElement>(".customer-nav");
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        navScrollable: navEl ? navEl.scrollWidth >= navEl.clientWidth : false,
        navDisplay: navEl ? getComputedStyle(navEl).display : "",
      };
    });
    expect(metrics.navDisplay).toBe("flex");
    expect(metrics.navScrollable).toBe(true);
    expect(metrics.overflow, `mobile horizontal overflow on ${path}`).toBe(0);
  }
  await expect(page.locator(".cp-account-strip")).toContainText("ABC Company");
});

test("passwordless magic-link buyer sees optional password setup without a current-password field", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/customer/login");
  await page.fill("#customer-email", "michael@hudson-co.example");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await page.getByRole("link", { name: /Continue to buyer portal/ }).click();
  await page.getByRole("button", { name: /Continue to buyer portal/i }).waitFor({ timeout: 15_000 });
  await page.getByRole("button", { name: /Continue to buyer portal/i }).click();
  await expect(page).toHaveURL(/\/customer\/dashboard$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /Welcome, Michael/ })).toBeVisible();

  await page.goto("/customer/profile");
  await expect(page.locator("#cp-current-pw")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Create a password" })).toBeVisible();
  await expect(page.getByText(/This step is optional/)).toBeVisible();
  await expect(page.getByText(/no current password to enter/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Create password" })).toBeDisabled();

  const newPassword = page.locator("#cp-new-pw");
  await newPassword.fill("Rexyl2026!");
  await page.locator("#cp-confirm-pw").fill("Rexyl2026!");
  await expect(page.locator(".cp-req.is-met")).toHaveCount(3);
  await expect(page.locator(".cp-match.is-match")).toContainText("Passwords match");
  await expect(page.getByRole("button", { name: "Create password" })).toBeEnabled();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/customer/profile");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "mobile horizontal overflow on passwordless profile").toBe(0);
  await expect(page.locator(".customer-nav")).toBeVisible();
});

test("the homepage uses distinct public routes and provides an accessible Ask Rexyl chat", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Products", exact: true })).toHaveAttribute("href", "/catalogue");
  await expect(page.getByLabel("Describe a garment or sourcing programme")).toHaveCount(0);

  // About follows Insights in the primary navigation; staff login stays out of the header.
  const navLinks = await page
    .locator(".site-header .nav > a:not(.mobile-nav-inquiry):not(.mobile-nav-buyer)")
    .allTextContents();
  await expect(navLinks).toEqual(
    experimentEnabled
      ? ["Home", "Products", "How We Work", "Materials", "Insights", "About"]
      : ["Home", "Products", "How We Work", "Materials", "About"],
  );
  await expect(page.locator(".site-header")).not.toContainText("CRM Login");

  // The hero gallery shows four categories at a time and moves between them.
  const visibleTiles = page.locator(".home-gallery-controls button:not([aria-hidden='true'])");
  await expect(visibleTiles).toHaveCount(4);
  for (const label of ["Knits", "Woven", "Denim", "Sweaters"]) {
    await expect(page.getByRole("button", { name: `Preview ${label}` })).toBeVisible();
  }
  await page.getByRole("button", { name: "Next featured category" }).click();
  await expect(page.locator("#home").getByRole("img", { name: "Tailored cotton poplin shirts and twill chinos in a textile studio" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Preview Woven" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Preview Workwear" })).toBeVisible();
  await page.getByRole("button", { name: "Previous featured category" }).click();
  await expect(page.locator("#home").getByRole("img", { name: "Folded cotton piqué polo collars and knitwear fabrics" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Preview Knits" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Preview Denim" }).click();
  await expect(page.locator("#home").getByRole("img", { name: "Indigo selvedge denim fabric bolts and washed denim jeans" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Discuss this category" })).toHaveAttribute("href", "/capabilities/denim");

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

test("the homepage process section presents a structured workflow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const process = page.locator(".home-process");
  await expect(process.getByRole("heading", { level: 2 })).toContainText("One clear process, from brief to");
  await expect(process.locator(".home-process-steps li")).toHaveCount(experimentEnabled ? 6 : 4);
  await expect(process.locator(".home-process-link")).toHaveAttribute("href", "/how-we-communicate");
  await expect(process.locator(".home-process-proof li")).toHaveCount(3);
  await expect(process.locator(".home-process-outcome")).toHaveCount(0);

  if (experimentEnabled) {
    await expect(process.locator(".home-process-steps")).toContainText("Introduce");
    await expect(process.locator(".home-process-steps")).toContainText(
      "Share your company, product and destination market.",
    );
    await expect(process.locator(".home-process-steps")).toContainText("Qualify");
  } else {
    await expect(process.locator(".home-process-steps")).toContainText("Understand");
  }
  await expect(process.locator(".home-process-step-top")).toHaveCount(experimentEnabled ? 6 : 4);
  await expect(process.locator(".home-process-copy").first()).toBeVisible();

  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `homepage process horizontal overflow at ${width}px`).toBe(0);
  }
});

test("the hero gallery steps through every category one at a time", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const categories = [
    "Knits",
    "Woven",
    "Denim",
    "Sweaters",
    "Workwear",
    "Terry towels",
    "Organic-fibre enquiries",
    "Fair-trade enquiries",
  ];
  const visibleTiles = page.locator(".home-gallery-controls button:not([aria-hidden='true'])");
  for (const category of categories) {
    await expect(visibleTiles).toHaveCount(4);
    await expect(visibleTiles.nth(0)).toHaveAccessibleName(`Preview ${category}`);
    await expect(visibleTiles.nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".home-gallery-label strong")).toHaveText(category);
    await page.getByRole("button", { name: "Next featured category" }).click();
  }
  await expect(page.locator(".home-gallery-label strong")).toHaveText("Knits");

  await visibleTiles.nth(2).click();
  await expect(page.locator(".home-gallery-label strong")).toHaveText("Denim");
  await page.getByRole("button", { name: "Previous featured category" }).click();
  await expect(page.locator(".home-gallery-label strong")).toHaveText("Woven");
});

test("header search suggests categories and opens full results", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const search = page.locator("#header-product-search");
  await expect(search).toBeVisible();
  await search.click();
  await expect(page.locator("#header-search-inline-panel")).toBeVisible();
  await expect(page.locator(".header-search-option")).toHaveCount(8);
  await search.fill("den");
  await expect(page.locator(".header-search-option")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/capabilities\/denim$/);

  await page.keyboard.press("Control+k");
  await expect(page.locator("#header-product-search")).toBeFocused();
  await page.locator("#header-product-search").fill("organic");
  await expect(page.locator(".header-search-option")).toHaveCount(1);
  await page.locator(".header-search-panel-foot button").click();
  await expect(page).toHaveURL(/\/capabilities\?q=organic$/);
});

test("mobile header search opens an accessible search dialog", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#header-product-search")).toBeHidden();
  await page.getByRole("button", { name: "Search products" }).click();
  const dialog = page.getByRole("dialog", { name: "Search Rexyl products" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("input")).toBeFocused();
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await dialog.locator("input").fill("work");
  await expect(dialog.locator(".header-search-option")).toHaveCount(1);
  await dialog.locator(".header-search-option").click();
  await expect(page).toHaveURL(/\/capabilities\/workwear$/);
  await expect(dialog).toHaveCount(0);
});

test("category chat dictates spoken questions and says answers aloud", async ({ page }) => {
  await page.addInitScript(() => {
    class FakeRecognition {
      continuous = false;
      interimResults = false;
      lang = "";
      onresult: FakeRecognitionHandle["onresult"] = null;
      onerror: ((event: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        window.__recognition = this;
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend = null;
      }
    }
    class FakeUtterance {
      lang = "";
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {
        window.__lastUtterance = this;
      }
    }
    const fakeSpeech = {
      speak(utterance: FakeUtterance) {
        window.__spoken = utterance.text;
      },
      cancel() {},
      getVoices() {
        return [{ lang: "en-US" }];
      },
    };
    Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition, configurable: true });
    Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition, configurable: true });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: FakeUtterance, configurable: true });
    Object.defineProperty(window, "speechSynthesis", { value: fakeSpeech, configurable: true });
  });

  await page.goto("/capabilities/knits");
  const mic = page.getByRole("button", { name: "Listen and dictate a question" });
  await expect(mic).toBeEnabled();
  await mic.click();
  await expect(page.getByRole("button", { name: "Stop listening" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".category-chat-foot")).toContainText("Listening… speak your question.");

  await page.evaluate(() => {
    window.__recognition?.onresult?.({
      resultIndex: 0,
      results: [[{ transcript: "What knit products do you source?" }]],
    });
    window.__recognition?.onend?.();
  });
  await expect(page.getByLabel("Ask about Knits")).toHaveValue("What knit products do you source?");
  await expect(mic).toHaveAttribute("aria-pressed", "false");

  const welcomeSay = page.locator(".category-chat-say").first();
  await expect(welcomeSay).toBeEnabled();
  await welcomeSay.click();
  await expect(welcomeSay).toHaveAttribute("aria-pressed", "true");
  await expect(welcomeSay).toContainText("Stop");
  await expect(page.locator(".category-chat-speaking")).toHaveText("Speaking…");
  expect(await page.evaluate(() => window.__spoken)).toContain("Ask me about knits sourcing");
  await page.evaluate(() => window.__lastUtterance?.onend?.());
  await expect(welcomeSay).toHaveAttribute("aria-pressed", "false");

  await page.getByRole("button", { name: "Send message" }).click();
  const assistant = page.locator(".category-chat-msg.is-assistant").last();
  await expect(assistant).toContainText(/Polos, tees, hoodies/i, { timeout: 20_000 });
  const answerSay = assistant.locator(".category-chat-say");
  await answerSay.click();
  await expect(answerSay).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => window.__spoken)).toContain("Polos, tees, hoodies");
  await answerSay.click();
  await expect(answerSay).toHaveAttribute("aria-pressed", "false");
});

test("how we communicate presents a concise visual workflow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/how-we-communicate");

  await expect(
    page.getByRole("heading", { name: "Six clear steps. One named contact. No guesswork." }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "See every step in motion." })).toBeVisible();

  const stepTitles = ["Introduce", "Define", "Qualify", "Sample & cost", "Commit", "Follow through"];
  const previewTabs = page.getByRole("tablist", { name: "Workflow stages" }).getByRole("tab");
  await expect(previewTabs).toHaveCount(6);
  for (const [index, title] of stepTitles.entries()) {
    await expect(previewTabs.nth(index)).toContainText(String(index + 1).padStart(2, "0"));
    await expect(previewTabs.nth(index)).toContainText(title);
  }
  await expect(previewTabs.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".comm-step-card")).toHaveCount(0);
  await expect(page.getByText("Animated example")).toHaveCount(0);
  await expect(page.locator(".comm-live-cta")).toHaveAttribute("href", "/brief");

  // The whole workflow panel fits within the first desktop screen.
  const workflowBox = await page.locator(".comm-live").boundingBox();
  expect(workflowBox).not.toBeNull();
  expect(workflowBox!.y + workflowBox!.height).toBeLessThanOrEqual(900);

  // Selecting a stage jumps to it immediately while autoplay stays active.
  await previewTabs.nth(2).click();
  await expect(previewTabs.nth(2)).toHaveAttribute("aria-selected", "true");
  const previewPanel = page.getByRole("tabpanel");
  await expect(previewPanel).toContainText("Capacity & compliance");
  await expect(previewPanel).toContainText("Capacity matched");
  await expect(previewPanel).toContainText("Proceed to sampling");
  await expect(previewPanel).toHaveClass(/is-playing/);
  await expect(page.locator(".comm-live-player-bar")).not.toHaveClass(/is-static/);
  await expect(page.locator(".comm-live-seg")).toHaveCount(6);
  await expect(page.locator(".comm-live-seg.is-active i")).toHaveCount(1);
  const caption = page.locator(".comm-live-caption");
  await expect(caption).toContainText("We review");
  await expect(caption).toContainText("We check capacity, compliance and fit for your requirement.");
  await expect(caption).toContainText("A written decision: proceed, ask for details or decline");

  // Keyboard navigation works on the integrated vertical stage rail.
  await previewTabs.nth(2).focus();
  await page.keyboard.press("ArrowDown");
  await expect(previewTabs.nth(3)).toHaveAttribute("aria-selected", "true");
  await expect(caption).toContainText("Review the sampling plan and approve the itemised quotation.");
  await page.keyboard.press("Home");
  await expect(previewTabs.nth(0)).toHaveAttribute("aria-selected", "true");

  // Autoplay resumes after user interaction and advances like a video.
  await expect(previewTabs.nth(1)).toHaveAttribute("aria-selected", "true", { timeout: 7000 });

  // The old simulation, interaction log and playback controls are gone.
  await expect(page.getByText("Live process simulation")).toHaveCount(0);
  await expect(page.getByText("Active customer interaction log")).toHaveCount(0);
  await expect(page.getByPlaceholder("Log customer question or update...")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /pause|replay/i })).toHaveCount(0);

  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBe(0);
  }

  // Reduced-motion visitors get the same result without automatic movement.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(previewTabs.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toHaveClass(/is-static/);
  await expect(page.locator(".comm-live-player-bar")).toHaveClass(/is-static/);
  await expect(page.locator(".comm-live-seg.is-active i")).toHaveCount(0);
});

test("capabilities presents a structured sourcing portfolio", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/capabilities");

  await expect(page.getByRole("heading", { level: 1, name: "What can we source for you?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What are you looking to make?" })).toBeVisible();
  await expect(page.locator(".cap-search-summary")).toContainText("8");
  await expect(page.locator("#header-product-search")).toBeVisible();

  const coreCards = page.locator(".cap-card");
  await expect(coreCards).toHaveCount(4);
  for (const title of ["Knits", "Woven", "Denim", "Sweaters"]) {
    await expect(page.locator("#core-categories").getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
  await expect(
    page.locator("#core-categories").getByRole("link", { name: "Explore knits" }),
  ).toHaveAttribute("href", "/capabilities/knits");
  await expect(coreCards.first().getByRole("link", { name: "Start a brief" })).toHaveAttribute(
    "href",
    "/brief?category=KNITS",
  );

  const extraCards = page.locator(".cap-extra-card");
  await expect(extraCards).toHaveCount(4);
  for (const title of ["Workwear", "Terry towels", "Organic-fibre enquiries", "Fair-trade enquiries"]) {
    await expect(
      page.locator("#additional-enquiries").getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  }
  await expect(extraCards.first().getByRole("link", { name: "Explore category" })).toHaveAttribute(
    "href",
    "/capabilities/workwear",
  );

  await expect(page.getByRole("heading", { name: "Clear answers, confirmed in writing." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Read about materials" })).toHaveAttribute("href", "/materials");
  await expect(page.locator(".cap-help-actions").getByRole("link", { name: "Ask about another product" })).toHaveAttribute(
    "href",
    "/brief?category=OTHER",
  );

  // Quick searches are plain links and use the same query route as the header search.
  await page.locator(".cap-search-chips").getByRole("link", { name: "Towels", exact: true }).click();
  await expect(page).toHaveURL(/\/capabilities\?q=towels$/);
  await expect(page.locator(".cap-query-status")).toContainText("Showing 1 result");
  await expect(page.locator(".cap-query-status")).toContainText("“towels”");
  await expect(page.locator(".cap-extra-card")).toHaveCount(1);
  await expect(page.locator(".cap-extra-card")).toContainText("Terry towels");
  await page.locator(".cap-query-status").getByRole("link", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/capabilities$/);

  // The on-page filter narrows the portfolio and reports the result count.
  await page.locator("#cap-filter-input").fill("organic");
  await page.locator(".cap-search-submit").click();
  await expect(page).toHaveURL(/\/capabilities\?q=organic$/);
  await expect(page.locator(".cap-query-status")).toContainText("Showing 1 result");
  await expect(page.locator(".cap-card")).toHaveCount(0);
  await expect(page.locator(".cap-extra-card")).toHaveCount(1);
  await expect(page.locator(".cap-extra-card")).toContainText("Organic-fibre enquiries");

  // No match keeps the next step obvious instead of showing empty sections.
  await page.locator("#cap-filter-input").fill("submarine");
  await page.locator(".cap-search-submit").click();
  await expect(page).toHaveURL(/\/capabilities\?q=submarine$/);
  await expect(page.locator(".cap-empty")).toContainText("No match for “submarine” yet.");
  await expect(page.locator(".cap-card")).toHaveCount(0);
  await expect(page.locator(".cap-extra-card")).toHaveCount(0);
  await expect(page.locator(".cap-empty").getByRole("link", { name: "Start an open brief" })).toHaveAttribute(
    "href",
    "/brief?category=OTHER",
  );

  await page.goto("/capabilities");
  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `capabilities horizontal overflow at ${width}px`).toBe(0);
  }
});

test("about presents a structured company profile and public routes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/about");

  await expect(page.getByRole("heading", { level: 1, name: "A sourcing company, clear about its role." })).toBeVisible();
  await expect(page.locator(".about-portrait img")).toBeVisible();
  await expect(page.locator(".about-role-card")).toHaveCount(2);
  await expect(page.locator("#about-do-title")).toHaveText("What we do");
  await expect(page.locator("#about-dont-title")).toHaveText("What we do not do");
  await expect(page.getByRole("heading", { name: "Clarity is part of the service." })).toHaveCount(0);
  await expect(page.locator(".about-principles")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Markets and Dhaka office" })).toBeVisible();
  await expect(page.locator(".about-quote")).toContainText("Khairul Alam");
  await expect(page.locator(".about-facts")).toContainText("USA");
  await expect(page.locator(".about-facts")).toContainText("Nordic Europe");
  await expect(page.locator(".about-facts")).toContainText("Middle East");
  await expect(page.locator(".about-facts")).toContainText("Road-12, House-39");
  await expect(page.locator(".about-facts")).toContainText("6 documented stages");
  await expect(page.locator(".about-contact-list")).toContainText("info@rexyl.net");
  await expect(page.locator(".about-contact-list")).toContainText("khairul@rexyl.net");
  await expect(page.locator(".about-contact-panel").getByRole("link", { name: "Start a sourcing brief" })).toHaveAttribute(
    "href",
    "/brief",
  );
  await expect(page.locator(".about-portrait-badge")).toHaveCount(0);
  await expect(page.locator(".about-assistant-panel")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Grounded information assistant" })).toHaveCount(0);
  await expect(page.locator('main a[href*="/desk"]')).toHaveCount(0);
  await expect(page.locator('main a[href*="/login"]')).toHaveCount(0);

  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `about horizontal overflow at ${width}px`).toBe(0);
  }
});

test("the DPP insight stays qualified and does not promote staff tools", async ({ page, request }) => {
  const response = await request.get("/insights/digital-product-passport");
  if (!experimentEnabled) {
    expect(response.status()).toBe(404);
    return;
  }
  expect(response.status()).toBe(200);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/insights/digital-product-passport");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Digital Product Passport");
  await expect(page.locator(".experiment-article")).toContainText("REXYL READINESS FRAMEWORK");
  await expect(page.locator(".experiment-article")).toContainText("not an official EU-mandated data schema");
  await expect(page.locator(".experiment-article")).toContainText("not an EU registry entry or a declaration of conformity");
  await expect(page.locator(".experiment-status")).toContainText("has not yet been adopted");
  await expect(page.locator(".experiment-status")).toContainText("Article 4(4)");
  await expect(page.locator(".experiment-status")).toContainText("19 July 2026");
  await expect(page.locator(".experiment-status-disclaimer")).toContainText("not legal advice");
  await expect(page.locator(".experiment-status-disclaimer")).toContainText("not a declaration of conformity");
  await expect(page.getByRole("link", { name: /Open staff DPP workspace/i })).toHaveCount(0);
  await expect(page.locator('main a[href*="/desk"]')).toHaveCount(0);
  await expect(page.locator(".experiment-publication-note").getByRole("link", { name: "Discuss a passport workflow" })).toHaveAttribute(
    "href",
    "/brief",
  );
  await expect(page.locator(".dpp-takeaways")).toContainText("European Commission");
  await expect(page.locator(".dpp-takeaways")).toContainText("Ecodesign for Sustainable Products Regulation (ESPR)");
  await expect(page.locator(".dpp-takeaways")).not.toContainText(/news report|seminar slide/i);

  const heroVideo = page.locator(".dpp-video video");
  await expect(page.locator("video")).toHaveCount(1);
  await expect(heroVideo).toBeVisible();
  await expect(heroVideo.locator("source")).toHaveAttribute("src", "/media/dpp-six-parts.mp4");
  await expect(heroVideo).toHaveAttribute("poster", "/media/dpp-six-parts-poster.jpg");
  await expect(heroVideo).toHaveJSProperty("muted", true);
  await expect(heroVideo).toHaveJSProperty("loop", true);
  await expect(page.locator(".dpp-video figcaption")).toHaveCount(0);
  await expect(page.locator(".dpp-video button")).toHaveCount(0);
  await expect(page.locator(".dpp-video-caption")).toHaveCount(0);
  await expect.poll(() => heroVideo.evaluate((element) => (element as HTMLVideoElement).readyState >= 2)).toBe(true);
  await expect.poll(() => heroVideo.evaluate((element) => !(element as HTMLVideoElement).paused)).toBe(true);
  await expect(page.locator(".dpp-analysis")).toHaveCount(0);

  const areaCards = page.locator(".experiment-area-grid .experiment-area-card");
  await expect(areaCards).toHaveCount(6);
  await expect(areaCards.nth(0)).toContainText("Material");
  await expect(areaCards.nth(0)).toContainText("What the product is made of");
  await expect(areaCards.nth(2)).toContainText("Traceability");
  await expect(areaCards.nth(2)).toContainText("Tier 1–3 party and facility references");
  await expect(areaCards.nth(5)).toContainText("Product care");
  await expect(areaCards.nth(5).locator(".experiment-module-note")).toContainText("Care instructions can be recorded per batch");
  await expect(page.locator(".dpp-explorer")).toHaveCount(0);

  for (const width of [1440, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `DPP insight horizontal overflow at ${width}px`).toBe(0);
  }
});

test("ASK Rexyl is available on public pages and cites approved sources", async ({ page }) => {
  await page.goto("/materials", { waitUntil: "networkidle" });
  const launcher = page.getByRole("button", { name: "Open Ask Rexyl chat" });
  await expect(launcher).toBeVisible();
  await launcher.click();
  const assistant = page.getByRole("region", { name: "Ask Rexyl message assistant" });
  await expect(assistant).toBeVisible();
  await page
    .getByRole("button", { name: "What should apparel buyers know about Digital Product Passports?" })
    .click();
  const answer = page.locator(".ask-msg.is-assistant").last();
  await expect(answer).toContainText(/delegated act|not legal advice/i, { timeout: 20_000 });
  await expect(answer.locator(".ask-sources")).toContainText("Digital Product Passports and Rexyl readiness");
  await expect(answer).toContainText("not legal advice");
  await expect(answer.getByRole("button", { name: "Copy answer" })).toBeVisible();
  await expect(page.locator(".ask-prompts-followup")).toBeVisible();
  await page.getByRole("button", { name: "Start a new conversation" }).click();
  await expect(page.locator(".ask-welcome")).toBeVisible();
  await expect(page.locator(".ask-prompts")).toBeVisible();
  await expect(page.locator(".ask-msg.is-user")).toHaveCount(0);

  const askWindow = page.locator(".ask-rexyl-window");
  const initialBox = (await askWindow.boundingBox())!;
  await page.getByRole("button", { name: "Expand chat" }).click();
  await expect.poll(async () => (await askWindow.boundingBox())!.width).toBeGreaterThan(initialBox.width);
  await page.getByRole("button", { name: "Restore chat window" }).click();
  await expect
    .poll(async () => Math.abs((await askWindow.boundingBox())!.width - initialBox.width))
    .toBeLessThan(3);

  const askResize = page.getByRole("separator", { name: /Resize chat height/i });
  await askResize.focus();
  await page.keyboard.press("ArrowUp");
  await expect
    .poll(async () => (await askWindow.boundingBox())!.height)
    .toBeGreaterThan(initialBox.height + 20);

  const askHeader = page.locator(".ask-panel-head");
  const headerBox = (await askHeader.boundingBox())!;
  await page.mouse.move(headerBox.x + 24, headerBox.y + headerBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(headerBox.x - 60, headerBox.y + headerBox.height / 2 - 40, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => (await askWindow.boundingBox())!.x)
    .toBeLessThan(initialBox.x - 20);

  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(assistant).not.toBeVisible();
  await expect(launcher).toBeFocused();
});

test("Ask Rexyl supports side-panel docking, fullscreen overlay, multiline composer and session restore", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/materials", { waitUntil: "networkidle" });
  const launcher = page.getByRole("button", { name: "Open Ask Rexyl chat" });
  await launcher.click();
  const askWindow = page.locator(".ask-rexyl-window");
  const initialBox = (await askWindow.boundingBox())!;

  // Typography is screen-oriented and comfortably readable.
  const composerFont = await page
    .getByLabel("Ask Rexyl a question")
    .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  expect(composerFont).toBeGreaterThanOrEqual(16);

  // Shift+Enter keeps a second line; the composer grows instead of submitting.
  const composer = page.getByLabel("Ask Rexyl a question");
  await composer.fill("What categories");
  await composer.press("Shift+Enter");
  await composer.type("do you source?");
  await expect(composer).toHaveValue("What categories\ndo you source?");
  await expect(page.locator(".ask-msg.is-user")).toHaveCount(0);
  await composer.fill("");

  // Dock to the right edge and return to the floating widget.
  await page.getByRole("button", { name: "Dock as side panel" }).click();
  await expect(askWindow).toHaveClass(/is-docked/);
  await expect
    .poll(async () => {
      const box = (await askWindow.boundingBox())!;
      return [Math.round(box.width), Math.round(box.height), Math.round(box.x + box.width)];
    })
    .toEqual([430, 900, 1440]);
  await page.getByRole("button", { name: "Switch to floating widget" }).click();
  await expect(askWindow).not.toHaveClass(/is-docked/);
  await expect
    .poll(async () => Math.abs((await askWindow.boundingBox())!.width - initialBox.width))
    .toBeLessThan(3);

  // Fullscreen shows a backdrop; Escape exits fullscreen before closing.
  await page.getByRole("button", { name: "Expand chat" }).click();
  await expect(page.locator(".ask-rexyl-backdrop")).toBeVisible();
  await expect.poll(async () => (await askWindow.boundingBox())!.width).toBeGreaterThan(1000);
  await page.keyboard.press("Escape");
  await expect(page.locator(".ask-rexyl-backdrop")).toHaveCount(0);
  await expect
    .poll(async () => Math.abs((await askWindow.boundingBox())!.width - initialBox.width))
    .toBeLessThan(3);
  await page.getByRole("button", { name: "Expand chat" }).click();
  await page.locator(".ask-rexyl-backdrop").click({ position: { x: 20, y: 20 } });
  await expect(page.locator(".ask-rexyl-backdrop")).toHaveCount(0);

  // Conversation renders formatted text, shows a reset notice, and survives reload.
  await page.getByRole("button", { name: "What categories do you source?" }).click();
  const answer = page.locator(".ask-msg.is-assistant").last();
  await expect(answer).toContainText(/knits|woven|denim/i, { timeout: 20_000 });
  const messageFont = await answer
    .locator(".ask-text")
    .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
  expect(messageFont).toBeGreaterThanOrEqual(16);
  await expect(answer.locator(".ask-msg-foot time")).toBeVisible();

  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Open Ask Rexyl chat" }).click();
  await expect(page.locator(".ask-msg.is-user")).toHaveCount(1);
  await expect(page.locator(".ask-msg.is-assistant").last()).toContainText(/knits|woven|denim/i);

  await page.getByRole("button", { name: "Start a new conversation" }).click();
  await expect(page.locator(".ask-panel-status")).toContainText("Conversation cleared.");
  await expect(page.locator(".ask-welcome")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("rexyl-assistant-session:v1"))).toBeNull();
  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(askWindow).not.toBeVisible();
});

test("Ask Rexyl opens full-screen on mobile and category chat keeps history", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/materials", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Open Ask Rexyl chat" }).click();
  const askWindow = page.locator(".ask-rexyl-window");
  await expect(askWindow).toBeVisible();
  await expect
    .poll(async () => {
      const box = await askWindow.boundingBox();
      return box ? [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)] : null;
    })
    .toEqual([0, 0, 390, 844]);
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
  await expect(page.locator(".ask-panel-brief")).toBeVisible();
  await page.getByRole("button", { name: "Close chat" }).click();
  await expect(askWindow).not.toBeVisible();
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");

  await page.goto("/capabilities/knits", { waitUntil: "networkidle" });
  const chat = page.locator(".category-chat");
  await chat.scrollIntoViewIfNeeded();
  await expect(page.locator(".category-chat-thread")).toHaveJSProperty("scrollTop", 0);
  await page.getByRole("button", { name: "Open full-screen chat" }).click();
  await expect(chat).toHaveClass(/is-fullscreen/);
  const fullBox = (await chat.boundingBox())!;
  expect(Math.round(fullBox.x)).toBe(0);
  expect(Math.round(fullBox.y)).toBe(0);
  expect(Math.round(fullBox.width)).toBe(390);
  expect(Math.round(fullBox.height)).toBe(844);
  await expect(page.locator("body")).toHaveCSS("overflow", "hidden");

  await page.getByRole("button", { name: "What knit products do you source?" }).click();
  const assistant = page.locator(".category-chat-msg.is-assistant").last();
  await expect(assistant).toContainText(/Polos, tees, hoodies/i, { timeout: 20_000 });
  await expect(page.locator(".category-chat-msg.is-user")).toHaveCount(1);
  await expect(page.locator(".category-chat-msg.is-assistant")).toHaveCount(2);

  await page.keyboard.press("Escape");
  await expect(chat).not.toHaveClass(/is-fullscreen/);
  await expect(page.getByRole("button", { name: "Open full-screen chat" })).toBeVisible();
  await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
  await expect(page.locator(".category-chat-msg.is-user")).toHaveCount(1);
  await expect(page.locator(".category-chat-msg.is-assistant")).toHaveCount(2);

  await page.setViewportSize({ width: 320, height: 700 });
  await expect(page.getByRole("button", { name: "Chat history" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start a new conversation" })).toBeVisible();
  await page.getByRole("button", { name: "Chat history" }).click();
  await expect(page.locator(".category-chat-history-list li")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Clear all chat history" })).toBeVisible();
  const narrowOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(narrowOverflow).toBe(0);
  await page.getByRole("button", { name: "Start a new conversation" }).click();
  await expect(page.locator(".category-chat-msg.is-user")).toHaveCount(0);
  await expect(page.locator(".category-chat-msg.is-assistant")).toHaveCount(1);
  await expect(page.locator(".category-chat-prompts")).toBeVisible();
});

test("public pages render", async ({ request }) => {
  for (const path of [
    "/",
    "/how-we-communicate",
    "/capabilities",
    "/capabilities/knits",
    "/capabilities/woven",
    "/capabilities/denim",
    "/capabilities/sweaters",
    "/capabilities/workwear",
    "/capabilities/terry-towels",
    "/capabilities/organic-cotton",
    "/capabilities/fair-trade",
    "/materials",
    "/about",
    "/privacy",
    "/terms",
    "/brief",
    "/admin/login",
    "/robots.txt",
    "/sitemap.xml",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
  }
  const missing = await request.get("/capabilities/not-a-category");
  expect(missing.status()).toBe(404);
});

test("a category page shows details above a grounded, resizable chat", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/capabilities/woven");

  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Woven");
  await expect(page.getByRole("heading", { level: 1, name: "Woven" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we confirm before sampling" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What to include in your brief" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Start a woven brief/i }).first()).toHaveAttribute(
    "href",
    /^\/brief\?category=WOVEN&notes=/,
  );

  const chat = page.locator(".category-chat");
  await chat.scrollIntoViewIfNeeded();
  const initialHeight = (await chat.boundingBox())!.height;
  expect(initialHeight).toBeGreaterThanOrEqual(380);

  // Expand and restore using the header control.
  await page.getByRole("button", { name: "Expand chat height" }).click();
  await expect.poll(async () => (await chat.boundingBox())!.height).toBeGreaterThan(initialHeight);
  await page.getByRole("button", { name: "Restore chat height" }).click();
  await expect.poll(async () => Math.round((await chat.boundingBox())!.height)).toBe(Math.round(initialHeight));

  // A suggestion chip sends a real question and renders a cited answer.
  await page.getByRole("button", { name: "What woven products do you source?" }).click();
  const assistant = page.locator(".category-chat-msg.is-assistant").last();
  await expect(assistant).toContainText(/Shirts, trousers and overshirts/i, { timeout: 20_000 });
  await expect(assistant.locator(".category-chat-meta")).toContainText("Sources");
  await expect(assistant.locator(".category-chat-meta")).toContainText("Woven sourcing at Rexyl");
  await expect(page.locator(".category-chat-prompts")).toHaveCount(0);
  await expect(page.locator(".category-chat-foot")).toContainText("7 turns left");

  // Keyboard resizing works on the handle.
  const handle = page.getByRole("separator", { name: /Resize chat height/i });
  await handle.focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => Math.round((await chat.boundingBox())!.height)).toBe(Math.round(initialHeight) + 48);
  await page.keyboard.press("Home");
  await expect.poll(async () => Math.round((await chat.boundingBox())!.height)).toBe(380);

  // Commercial terms fall back without a citation instead of guessing.
  await page.getByLabel("Ask about woven").fill("What is the MOQ and price for 2,000 shirts?");
  await page.getByRole("button", { name: "Send message" }).click();
  const fallback = page.locator(".category-chat-msg.is-assistant").last();
  await expect(fallback).toContainText(/can't confirm prices/i, { timeout: 20_000 });
  await expect(fallback.locator(".category-chat-meta")).not.toContainText("Sources");
  await expect(fallback.locator(".category-chat-fallback")).toBeVisible();
});

test("category chat keeps saved history and can reset or clear it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/capabilities/denim");
  const chat = page.locator(".category-chat");
  await chat.scrollIntoViewIfNeeded();

  await page.getByRole("button", { name: "Chat history" }).click();
  await expect(page.getByText("No saved chats yet")).toBeVisible();
  await page.getByRole("button", { name: "Chat history" }).click();
  await expect(page.locator(".category-chat-thread")).toBeVisible();

  await page.getByRole("button", { name: "What denim products do you source?" }).click();
  const assistant = page.locator(".category-chat-msg.is-assistant").last();
  await expect(assistant).toContainText(/Jeans, jackets and custom washes/i, { timeout: 20_000 });
  await expect(assistant.locator(".category-chat-meta")).toContainText("Sources");

  // Saved history survives a reload.
  await page.reload();
  await chat.scrollIntoViewIfNeeded();
  await expect(page.locator(".category-chat-msg.is-user")).toHaveCount(1);
  await expect(page.locator(".category-chat-msg.is-assistant")).toHaveCount(2);
  await expect(page.locator(".category-chat-msg.is-assistant").last()).toContainText(/Jeans, jackets and custom washes/i);
  await expect(page.locator(".category-chat-prompts")).toHaveCount(0);

  // History lists the current chat; reset starts a fresh chat without deleting it.
  await page.getByRole("button", { name: "Chat history" }).click();
  await expect(page.locator(".category-chat-history-list li")).toHaveCount(1);
  await expect(page.locator(".category-chat-history-current")).toHaveText("Current");
  await expect(page.getByRole("button", { name: /Open chat: What denim products do you source\?/ })).toBeVisible();
  await page.getByRole("button", { name: "Start a new conversation" }).click();
  await expect(page.locator(".category-chat-msg.is-user")).toHaveCount(0);
  await expect(page.locator(".category-chat-msg.is-assistant")).toHaveCount(1);
  await expect(page.locator(".category-chat-prompts")).toBeVisible();

  await page.getByRole("button", { name: "Chat history" }).click();
  await expect(page.locator(".category-chat-history-list li")).toHaveCount(1);
  await expect(page.locator(".category-chat-history-current")).toHaveCount(0);
  await page.getByRole("button", { name: /Open chat: What denim products do you source\?/ }).click();
  await expect(page.locator(".category-chat-msg.is-user")).toHaveCount(1);
  await expect(page.locator(".category-chat-msg.is-assistant")).toHaveCount(2);
  await expect(page.locator(".category-chat-msg.is-assistant").last()).toContainText(/Jeans, jackets and custom washes/i);

  // Clearing history resets the conversation and removes browser-persisted chats.
  await page.getByRole("button", { name: "Chat history" }).click();
  await page.getByRole("button", { name: "Clear all chat history" }).click();
  await expect(page.locator(".category-chat-msg.is-user")).toHaveCount(0);
  await expect(page.locator(".category-chat-msg.is-assistant")).toHaveCount(1);
  await expect(page.locator(".category-chat-prompts")).toBeVisible();
  await page.reload();
  await expect(page.locator(".category-chat-msg.is-user")).toHaveCount(0);
  await expect(page.locator(".category-chat-msg.is-assistant")).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem("rexyl-category-chat-history:v2:denim"))).toBeNull();
});

test("anonymous visitors are redirected away from admin routes", async ({ page }) => {
  await page.goto("/admin/queue");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin/);
});
