/**
 * Approved site content.
 *
 * Every string that makes a factual or timing claim carries its approval state.
 * A section with `approved: false` renders its documented fallback instead of the
 * claim.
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

export const qualifyTiming = pending(
  "Within 2 business days of a complete brief",
  "Advised in writing when we acknowledge your brief",
);

export const site = {
  name: "Rexyl Textile Limited",
  deskName: "Rexyl Sourcing Desk",
  email: "sourcing@rexyl.net",
  infoEmail: "info@rexyl.net",
  phone: "+88 01713042328",
  address: "Road-12, House-39, Floor-4th, Block-K, Baridhara, Gulshan, Dhaka-1212, Bangladesh",
  hours: "Sunday–Thursday · 09:00–18:00 Dhaka",
  markets: ["USA", "Nordic Europe", "Middle East"],
  director: {
    name: "Khairul Alam",
    role: "Managing Director · Rexyl Textile Limited",
    quote:
      "International sourcing succeeds when both sides say clearly what is confirmed and what still needs review. That is the standard every brief receives here.",
  },
  hero: {
    eyebrow: approved("Apparel sourcing · Bangladesh"),
    leadTitle: "A clear way to make sourcing",
    emphasisWord: "happen.",
    sub: "Before sharing specifications, know how we work. We turn your requirement into a named brief, clarify only what is missing, and confirm every decision in writing.",
    primaryCta: "Start your sourcing brief",
    secondaryCta: "See how we communicate",
    trust: [
      "One accountable contact",
      "Every step confirmed in writing",
      "No unverified claims online",
    ],
    stats: [
      { value: "4", label: "Core product categories" },
      { value: "6", label: "Documented brief stages" },
      { value: "1", label: "Named owner per requirement" },
    ],
  },
  standard: {
    kicker: "How we communicate",
    title: "Six steps. Clear responsibilities. Defined timing.",
    intro:
      "Every sourcing conversation follows the same communication standard — whether you are a first-time buyer or an established partner. You know what to share, what Rexyl returns, and when you will hear back.",
    steps: [
      { n: 1, name: "Introduce", you: "Name, company, market and requirement summary", we: "Reference number and a named Rexyl coordinator", timing: "Immediate acknowledgment" },
      { n: 2, name: "Define", you: "Complete the guided brief", we: "Completeness check and only the missing questions", timing: "As you complete the brief" },
      { n: 3, name: "Qualify", you: "Confirm open details if requested", we: "Written decision: proceed, request info, or decline with a reason", timing: qualifyTiming.primary.approved ? qualifyTiming.primary.value : qualifyTiming.fallback.value },
      { n: 4, name: "Sample & cost", you: "Review and approve the plan", we: "Sampling plan and costing basis in writing", timing: "Agreed per brief" },
      { n: 5, name: "Commit", you: "Confirm order and commercial terms", we: "Confirmed production slot and schedule", timing: "Agreed per brief" },
      { n: 6, name: "Follow through", you: "Approvals at agreed milestones", we: "Production updates, QC checkpoints and shipping docs", timing: "At agreed checkpoints" },
    ],
    calloutTitle: "What we will not claim online",
    callout:
      "We do not publish unit prices, minimum order quantities, factory names, lead times, or certification claims on this website. All commercial terms are confirmed in writing by a named person once your brief is reviewed.",
  },
  capabilities: {
    kicker: "Capabilities & capability search",
    title: "What are you looking to make?",
    sub: "Search by garment, fabric, or programme type to see our best-fit category recommendation, or open any category directly with your brief prefilled.",
    cards: [
      {
        code: "KNITS",
        name: "Knits",
        examples: "Polos, tees, hoodies, fleece, knit tops",
        image: "/images/cat-knits.jpg",
        imageAlt: "Folded cotton piqué polo collars and knitwear fabrics",
        keywords: ["knit", "knits", "polo", "polos", "tee", "t-shirt", "tshirt", "jersey", "pique", "piqué", "hoodie", "sweatshirt", "fleece", "loopback", "rib", "top", "tops", "activewear"],
        assessmentNotes: "We confirm GSM weight, knit structure, dyeing route and decoration details before costing.",
      },
      {
        code: "WOVEN",
        name: "Woven",
        examples: "Shirts, trousers, chinos, overshirts, jackets",
        image: "/images/cat-woven.jpg",
        imageAlt: "Tailored cotton poplin shirts and twill chinos in a textile studio",
        keywords: ["woven", "shirt", "shirts", "poplin", "oxford", "trouser", "trousers", "chino", "chinos", "twill", "jacket", "jackets", "overshirt", "blouse", "dress", "linen", "outerwear"],
        assessmentNotes: "Woven programmes depend on mill selection and weave construction, aligned early in qualification.",
      },
      {
        code: "DENIM",
        name: "Denim",
        examples: "Jeans, denim jackets, custom washes",
        image: "/images/cat-denim.jpg",
        imageAlt: "Indigo selvedge denim fabric bolts and washed denim jeans",
        keywords: ["denim", "jean", "jeans", "indigo", "selvedge", "wash", "stonewash", "enzyme", "whiskering", "laser", "trucker", "chambray"],
        assessmentNotes: "Wash recipe and fabric finish are treated as part of sampling so shrinkage and hand-feel match.",
      },
      {
        code: "SWEATERS",
        name: "Sweaters",
        examples: "Flat knit, jacquard, lambswool & cotton blends",
        image: "/images/cat-sweaters.jpg",
        imageAlt: "12-gauge lambswool and cotton-blend ribbed sweaters",
        keywords: ["sweater", "sweaters", "jumper", "cardigan", "pullover", "knitwear", "jacquard", "lambswool", "merino", "cashmere", "gauge", "12gg", "7gg", "flat knit"],
        assessmentNotes: "Yarn composition, machine gauge and panel construction are reviewed in writing prior to sampling.",
      },
    ],
    note: "Workwear, uniforms or multi-category capsules? Describe your programme below and we will route it to the right team.",
  },
  assistant: {
    kicker: "Ask Rexyl · Message desk",
    title: "Questions on process, categories or how we work?",
    body: "Use our single scoped message assistant below. It answers strictly from approved Rexyl documentation, cites its sources, and hands straight into a brief when you are ready.",
    suggestions: [
      "What categories do you source?",
      "What happens after I submit a brief?",
      "Do you coordinate imported fabrics?",
      "Where is your office and what are your hours?",
    ],
    footnote: "For pricing, MOQ, timelines or factory capability on a specific order, start a sourcing brief so a named coordinator replies in writing.",
  },
  materials: {
    kicker: "Materials & trims",
    title: "Imported fabrics and raw materials, coordinated with production.",
    body: "When your specification requires fabric or yarn sourced outside Bangladesh, Rexyl coordinates mill sourcing alongside our manufacturing partners — with fabric route agreed early in writing.",
    cta: "Discuss materials in your brief",
    cards: [
      {
        number: "01",
        title: "Imported clothing fabrics",
        body: "Woven and knit fabrics sourced to your weight, composition and finish specification and aligned with factory production.",
      },
      {
        number: "02",
        title: "Imported raw materials & trims",
        body: "Specialty yarns, interlinings, hardware and custom trims coordinated cleanly where the programme depends on them.",
      },
    ],
  },
  howWeWork: {
    kicker: "Operating model",
    title: "From first brief to production follow-through.",
    steps: [
      { n: "01", title: "Understand", body: "Product category, quantity band, fabric route, destination market and target window." },
      { n: "02", title: "Source", body: "Match suitable manufacturing partners and, where needed, imported fabrics or raw materials." },
      { n: "03", title: "Coordinate", body: "Align sampling plan, costing basis and approvals in writing with one accountable contact." },
      { n: "04", title: "Follow through", body: "Track production milestones, QC checkpoints and shipping documentation until dispatch." },
    ],
    roles: {
      rexylTitle: "Rexyl coordinates.",
      rexyl: "One accountable desk owner manages qualification, costing alignment, sampling and production communication.",
      partnersTitle: "Manufacturing partners produce.",
      partners: "Partner factories manufacture the goods. Rexyl does not own them and does not disclose partner names without authorisation.",
    },
  },
  why: {
    kicker: "Why Rexyl",
    title: "Three reasons international buyers stay with our desk.",
    reasons: [
      { n: "1", title: "One accountable owner", body: "Every brief gets a named coordinator from first review through production checkpoints." },
      { n: "2", title: "A process on record", body: "Requirements, revisions, questions and written decisions stay traceable under your reference number." },
      { n: "3", title: "Straight answers online", body: "We separate verified sourcing facts from estimates — we never guess MOQ, pricing or lead times on a webpage." },
    ],
  },
  finalCta: {
    title: "Have a garment programme in mind? Start with a structured brief.",
    sub: "Takes about four minutes. Receive an immediate reference number and a written reply from our Dhaka desk.",
    button: "Start your sourcing brief",
    secondary: "Email the desk",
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
      { label: "Staff sign-in", href: "/login" },
    ],
    note: "All timing is measured in Dhaka business hours (Sun–Thu). Commercial terms are confirmed in writing only.",
  },
} as const;

export const responsePromiseText = responsePromise.primary.approved
  ? responsePromise.primary.value
  : responsePromise.fallback.value;
