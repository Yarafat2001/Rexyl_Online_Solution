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

  // About follows Insights in the primary navigation.
  const navLinks = await page.locator(".site-header .nav > a:not(.mobile-nav-inquiry):not(.mobile-nav-login)").allTextContents();
  await expect(navLinks).toEqual(
    experimentEnabled
      ? ["Home", "Products", "How We Work", "Materials", "Insights", "About"]
      : ["Home", "Products", "How We Work", "Materials", "About", "CRM Login"],
  );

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
  test.skip(!experimentEnabled, "Header search is enabled with NEXT_PUBLIC_EXPERIMENT=1.");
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
  test.skip(!experimentEnabled, "Header search is enabled with NEXT_PUBLIC_EXPERIMENT=1.");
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
    "/login",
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

test("anonymous visitors are redirected away from the desk", async ({ page }) => {
  await page.goto("/desk/queue");
  await expect(page).toHaveURL(/\/login\?next=%2Fdesk/);
});
