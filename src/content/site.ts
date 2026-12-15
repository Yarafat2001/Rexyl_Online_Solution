/**
 * Approved site content.
 *
 * Every string that makes a factual or timing claim carries its approval state.
 * A section with `approved: false` renders its documented fallback instead of the
 * claim. This is the mechanism promised in docs/06 §4 — not a comment in a doc.
 */

export type Approved<T> = { value: T; approved: boolean; approvedBy: string | null; approvedOn: string | null };

function approved<T>(value: T, approvedBy = "MD", approvedOn = "2026-12-01"): Approved<T> {
  return { value, approved: true, approvedBy, approvedOn };
}

function pending<T>(value: T, fallback: T): { primary: Approved<T>; fallback: Approved<T> } {
  return { primary: { value, approved: false, approvedBy: null, approvedOn: null }, fallback: approved(fallback) };
}

export const responsePromise = pending(
  "First response within 1 business day",
  "We aim to respond within two business days",
);

/**
 * The qualification timing in the standard is part of the same unapproved
 * commitment (CR-04). Until the MD approves a window, the site says when the
 * buyer will be told — not a number the desk has not agreed to.
 */
export const qualifyTiming = pending(
  "Within 2 business days of a complete brief",
  "Advised in writing when we acknowledge your brief",
);

export const site = {
  name: "Rexyl Textile Limited",
  deskName: "Rexyl Sourcing Desk",
  email: "sourcing@rexyl.net",
  infoEmail: "info@rexyl.net",
  hours: "Sunday–Thursday · 09:00–18:00 Dhaka",
  markets: ["USA", "Nordic Europe", "Middle East"],
  hero: {
    eyebrow: approved("Apparel sourcing from Bangladesh"),
    title: "A clear way to start sourcing.",
    sub: "Tell us what you want to make. We'll confirm what we need from you, name the person handling your requirement, and tell you when you'll hear back — every step in writing.",
    primaryCta: "Start your sourcing brief",
    secondaryCta: "See how we communicate",
    trust: ["One accountable contact", "No price, MOQ or lead time promised online"],
    side: {
      title: "What you'll need",
      items: ["Product or reference", "Quantity band", "Target timeline", "Destination market", "Tech pack status (optional)"],
      note: "About 4 minutes. No account needed. You can save and resume.",
    },
  },
  standard: {
    kicker: "The Rexyl communication standard",
    title: "Six steps. Clear responsibilities. Defined timing.",
    intro:
      "Every sourcing conversation follows the same process, whether you are a first-time buyer or an existing customer. Here is exactly what you provide, what we return, and when.",
    steps: [
      { n: 1, name: "Introduce", you: "Name, company, country, market (2 minutes)", we: "A reference number and a named contact", timing: "Immediate acknowledgment" },
      { n: 2, name: "Define", you: "Complete the guided brief", we: "A completeness check and only the missing questions", timing: "As you go" },
      { n: 3, name: "Qualify", you: "Answer what we ask", we: "A written decision: proceed, needs information, or decline with a reason", timing: qualifyTiming.primary.approved ? qualifyTiming.primary.value : qualifyTiming.fallback.value },
      { n: 4, name: "Sample & cost", you: "Approve the plan", we: "Sampling plan and costing basis in writing", timing: "Agreed per brief" },
      { n: 5, name: "Commit", you: "Confirm the order and terms", we: "Confirmed order and production schedule", timing: "Agreed per brief" },
      { n: 6, name: "Follow through", you: "Give timely approvals and feedback", we: "Production updates, QC checkpoints, shipping documents", timing: "At agreed checkpoints" },
    ],
    calloutTitle: "What we will not do online",
    callout:
      "We do not quote prices, confirm minimum order quantities or lead times, or claim certifications on this website. Those are confirmed in writing by a named person, after we understand your requirement.",
  },
  capabilities: {
    kicker: "Capabilities",
    title: "What are you looking to make?",
    sub: "Choose a category. We'll open the brief with that choice already filled in. You can change it.",
    cards: [
      { code: "KNITS", name: "Knits", examples: "Polos, tees, sweats, knit tops" },
      { code: "WOVEN", name: "Woven", examples: "Shirts, trousers, jackets, chinos" },
      { code: "DENIM", name: "Denim", examples: "Jeans, jackets, washes" },
      { code: "SWEATERS", name: "Sweaters", examples: "Flat knit, jacquard, blends" },
    ],
    note: "Not sure which category fits? Describe the product in your own words and we'll confirm it during qualification.",
  },
  assistant: {
    kicker: "Before you start",
    title: "Questions about Rexyl, our categories or the process?",
    body: "Ask the Rexyl assistant. It answers only from information Rexyl has approved, and it tells you when it doesn't know. It cannot quote prices, minimum quantities, lead times or certifications.",
    suggestions: [
      "What categories do you work with?",
      "What happens after I submit a brief?",
      "Do you source imported fabrics?",
    ],
    footnote: "For a specific requirement, start a sourcing brief — that is the fastest route to a human answer.",
  },
  materials: {
    kicker: "Materials",
    title: "Imported fabrics and raw materials, coordinated with your order.",
    body: "If your requirement depends on fabric or raw material sourced outside Bangladesh, we coordinate that alongside your manufacturing partner. Availability, options and cost depend on your specification and are confirmed after the brief is reviewed.",
    cta: "Discuss materials in your brief",
    cards: [
      { title: "Imported clothing fabrics", body: "Woven and knit fabrics sourced to your specification and coordinated with production." },
      { title: "Imported raw materials", body: "Yarn, trims and components coordinated where the requirement depends on them." },
    ],
  },
  howWeWork: {
    title: "From requirement to production follow-through.",
    steps: [
      { title: "Understand", body: "Product, quantity band, specifications, destination and timeline." },
      { title: "Source", body: "Identify suitable manufacturing partners and, where required, imported fabrics or raw materials." },
      { title: "Coordinate", body: "Align costing basis, sampling, materials and production requirements." },
      { title: "Follow through", body: "Quality follow-up and production communication at agreed checkpoints." },
    ],
    roles: {
      rexyl: "One accountable contact for sourcing, costing, sampling and follow-up.",
      partners: "Partner factories manufacture the goods. Rexyl does not own them and does not share their names without authorisation.",
    },
  },
  why: {
    kicker: "Why Rexyl",
    title: "Three reasons buyers keep the conversation going.",
    reasons: [
      { title: "One accountable contact", body: "Your brief has a named owner from first review to follow-through." },
      { title: "A process you can see", body: "Every stage, question and response is recorded against your reference number." },
      { title: "Straight answers about roles", body: "We coordinate; partners manufacture. We do not quote what we have not confirmed." },
    ],
  },
  finalCta: {
    title: "Have a product in mind? Start with the brief.",
    sub: "About four minutes. You'll get a reference number, a named contact and a clear next step.",
    button: "Start your sourcing brief",
    secondary: "Questions first? Ask about Rexyl, or email",
  },
  footer: {
    explore: [
      { label: "How we communicate", href: "/how-we-communicate" },
      { label: "Capabilities", href: "/capabilities" },
      { label: "Materials", href: "/materials" },
      { label: "About", href: "/about" },
    ],
    legal: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Data requests", href: "/privacy#requests" },
    ],
    note: "Response times are in Dhaka business hours. No price, MOQ or lead time is promised on this website.",
  },
} as const;

export const responsePromiseText = responsePromise.primary.approved
  ? responsePromise.primary.value
  : responsePromise.fallback.value;
