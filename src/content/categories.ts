/**
 * Public category detail content.
 *
 * Every category page reuses the approved category facts from `site.ts` and
 * adds only descriptive, non-commercial guidance. Prices, MOQs, lead times,
 * factory names and certification claims stay out of this content and are
 * confirmed in writing by a named coordinator.
 */

import { site } from "@/content/site";

export type CategoryCode = "KNITS" | "WOVEN" | "DENIM" | "SWEATERS" | "OTHER";

export type CategoryDetail = {
  slug: string;
  code: CategoryCode;
  name: string;
  index: string;
  isCore: boolean;
  image: string;
  imageAlt: string;
  examples: string;
  keywords: readonly string[];
  assessmentNotes: string;
  summary: string;
  intro: string;
  focus: ReadonlyArray<{ label: string; value: string }>;
  confirmations: readonly string[];
  checklist: readonly string[];
  chatPrompts: readonly string[];
  related: readonly string[];
  briefNotes: string;
};

const coreCards = site.capabilities.cards;
const additionalCards = site.capabilities.additionalCards;

function coreBase(code: (typeof coreCards)[number]["code"]) {
  const card = coreCards.find((item) => item.code === code);
  if (!card) throw new Error(`Missing core category ${code}`);
  return card;
}

function additionalBase(id: string) {
  const card = additionalCards.find((item) => item.id === id);
  if (!card) throw new Error(`Missing additional category ${id}`);
  return card;
}

const knits = coreBase("KNITS");
const woven = coreBase("WOVEN");
const denim = coreBase("DENIM");
const sweaters = coreBase("SWEATERS");
const workwear = additionalBase("workwear");
const terryTowels = additionalBase("terry-towels");
const organicCotton = additionalBase("organic-cotton");
const fairTrade = additionalBase("fair-trade");

export const categoryDetails: readonly CategoryDetail[] = [
  {
    slug: "knits",
    code: "KNITS",
    name: knits.name,
    index: "01",
    isCore: true,
    image: knits.image,
    imageAlt: knits.imageAlt,
    examples: knits.examples,
    keywords: knits.keywords,
    assessmentNotes: knits.assessmentNotes,
    summary: "Polos, tees, hoodies and knit tops — built from the stitch up.",
    intro:
      "Knits are a core Rexyl category. We coordinate the route from yarn and knit structure through dyeing, cutting, decoration and final inspection, with the important details confirmed in writing before sampling begins.",
    focus: [
      {
        label: "Product range",
        value: "Polos, T-shirts, sweatshirts, hoodies, fleece, knit tops and light activewear.",
      },
      {
        label: "Fabric direction",
        value: "Single jersey, piqué, interlock, fleece and rib — weight and composition agreed to your specification.",
      },
      {
        label: "Construction",
        value: "Neck rib, cuffs, hems, seams and panel details are reviewed before a sample is made.",
      },
      {
        label: "Decoration",
        value: "Screen print, embroidery, patches and wash effects are coordinated with the selected partner.",
      },
    ],
    confirmations: [
      "Knit structure, fabric weight and fibre blend",
      "Dyeing and finishing route for the selected fabric",
      "Sampling plan, approval points and revision rounds",
      "Decoration method, placement and artwork handling",
    ],
    checklist: [
      "Target fabric weight (GSM) or a reference sample",
      "Fibre composition and preferred blend",
      "Colours with Pantone or lab-dip references",
      "Decoration artwork, placement and size",
      "Size range, fit comments and measurement sheet",
      "Destination market and packing requirements",
    ],
    chatPrompts: [
      "What knit products do you source?",
      "What should I include in a polo brief?",
      "How is knit fabric weight confirmed?",
      "Can you coordinate imported fabric or raw materials?",
    ],
    related: ["woven", "sweaters", "denim"],
    briefNotes: "Knit programme. Please describe the product, fabric weight, colours and decoration.",
  },
  {
    slug: "woven",
    code: "WOVEN",
    name: woven.name,
    index: "02",
    isCore: true,
    image: woven.image,
    imageAlt: woven.imageAlt,
    examples: woven.examples,
    keywords: woven.keywords,
    assessmentNotes: woven.assessmentNotes,
    summary: "Shirts, trousers and overshirts with mill and construction aligned early.",
    intro:
      "Woven programmes depend on the fabric mill as much as the garment maker. Rexyl aligns weave, mill selection, pattern and finishing early so the sample reflects the fabric you actually intend to produce.",
    focus: [
      {
        label: "Product range",
        value: "Shirts, trousers, chinos, overshirts, jackets, blouses and lightweight outerwear.",
      },
      {
        label: "Fabric & mill",
        value: "Poplin, oxford, twill, linen blends and specialty weaves reviewed against your specification.",
      },
      {
        label: "Pattern & fit",
        value: "Fit block, measurement sheet and construction details reviewed before sampling.",
      },
      {
        label: "Finishing",
        value: "Interlinings, trims, washes and pressing requirements agreed with the selected partner.",
      },
    ],
    confirmations: [
      "Fabric composition, weight and weave construction",
      "Mill route and any imported fabric requirement",
      "Pattern, fit block and measurement tolerances",
      "Sampling plan, trims and finishing details",
    ],
    checklist: [
      "Fabric composition, weight and weave",
      "Tech pack, pattern or reference garment",
      "Size specs and fit comments",
      "Trims, buttons, interlining and labels",
      "Colour standards and any print or embroidery",
      "Destination market and packing requirements",
    ],
    chatPrompts: [
      "What woven products do you source?",
      "How do you align fabric mills?",
      "What should a shirt brief include?",
      "Can I include my tech pack in a brief?",
    ],
    related: ["denim", "knits", "sweaters"],
    briefNotes: "Woven programme. Please describe the garment, fabric, fit and trims.",
  },
  {
    slug: "denim",
    code: "DENIM",
    name: denim.name,
    index: "03",
    isCore: true,
    image: denim.image,
    imageAlt: denim.imageAlt,
    examples: denim.examples,
    keywords: denim.keywords,
    assessmentNotes: denim.assessmentNotes,
    summary: "Jeans, jackets and custom washes, sampled with shrinkage in mind.",
    intro:
      "Denim is judged on hand-feel, shade and wash as much as on construction. Rexyl treats the wash recipe and fabric finish as part of sampling so shrinkage, colour and character are reviewed together.",
    focus: [
      {
        label: "Product range",
        value: "Five-pocket jeans, trucker jackets, overshirts, skirts and denim tops.",
      },
      {
        label: "Fabric direction",
        value: "Rigid, stretch, selvedge and specialty denim reviewed by weight, shade and hand-feel.",
      },
      {
        label: "Wash & finish",
        value: "Stone, enzyme, laser and whiskering effects developed as part of the sample.",
      },
      {
        label: "Construction",
        value: "Stitching, hardware, rivets, pocketing and labelling reviewed before production.",
      },
    ],
    confirmations: [
      "Fabric weight, stretch and shade standard",
      "Wash recipe, finish and shrinkage behaviour",
      "Construction, hardware and stitching details",
      "Sampling plan and wash approval points",
    ],
    checklist: [
      "Fabric weight, stretch and selvedge preference",
      "Wash reference or inspiration image",
      "Fit block and measurement sheet",
      "Hardware, rivets, buttons and pocketing",
      "Stitching, labelling and branding placement",
      "Destination market and packing requirements",
    ],
    chatPrompts: [
      "What denim products do you source?",
      "How are washes developed and approved?",
      "What should a jeans brief include?",
      "What wash reference should I include?",
    ],
    related: ["woven", "knits", "sweaters"],
    briefNotes: "Denim programme. Please describe the fit, fabric, wash and hardware.",
  },
  {
    slug: "sweaters",
    code: "SWEATERS",
    name: sweaters.name,
    index: "04",
    isCore: true,
    image: sweaters.image,
    imageAlt: sweaters.imageAlt,
    examples: sweaters.examples,
    keywords: sweaters.keywords,
    assessmentNotes: sweaters.assessmentNotes,
    summary: "Flat knit, jacquard and blends reviewed by yarn, gauge and panel.",
    intro:
      "Sweaters are specified by yarn, machine gauge and panel construction. Rexyl reviews those three together before sampling so the hand-feel, weight and pattern behave as expected in production.",
    focus: [
      {
        label: "Product range",
        value: "Crew necks, cardigans, pullovers, jacquard knits and blended knitwear.",
      },
      {
        label: "Yarn direction",
        value: "Lambswool, merino, cotton and blended yarns reviewed against your brief.",
      },
      {
        label: "Gauge & panels",
        value: "7gg, 12gg and other machine gauges aligned with panel shape and finishing.",
      },
      {
        label: "Finishing",
        value: "Linking, hand-finishing, trims and pressing reviewed before approval.",
      },
    ],
    confirmations: [
      "Yarn composition, count and supplier route",
      "Machine gauge and panel construction",
      "Colour, jacquard artwork and stitch definition",
      "Sampling plan and finishing approval points",
    ],
    checklist: [
      "Yarn composition and preferred blend",
      "Machine gauge or reference sweater",
      "Jacquard artwork or stitch reference",
      "Size range and fit comments",
      "Trims, labels and branding placement",
      "Destination market and packing requirements",
    ],
    chatPrompts: [
      "What sweater constructions do you source?",
      "How are yarn and gauge reviewed?",
      "What should a knitwear brief include?",
      "What yarn and gauge should I include in a brief?",
    ],
    related: ["knits", "woven", "denim"],
    briefNotes: "Sweater programme. Please describe the yarn, gauge, panels and artwork.",
  },
  {
    slug: "workwear",
    code: "OTHER",
    name: workwear.name,
    index: "05",
    isCore: false,
    image: workwear.image,
    imageAlt: workwear.imageAlt,
    examples: workwear.examples,
    keywords: [],
    assessmentNotes: workwear.assessmentNotes,
    summary: "Uniforms and occupational apparel, assessed against each brief.",
    intro:
      "Workwear is reviewed as a specific requirement, not a blanket offer. Rexyl confirms whether the construction, fabric performance and any compliance evidence fit a partner's capability before quoting the programme.",
    focus: [
      {
        label: "Product range",
        value: "Uniforms, shirts, trousers, coveralls, aprons and occupational apparel.",
      },
      {
        label: "Fabric performance",
        value: "Durability, colour fastness and care requirements reviewed against the working environment.",
      },
      {
        label: "Construction",
        value: "Reinforcement, pocketing, reflective detail and branding reviewed before sampling.",
      },
      {
        label: "Evidence",
        value: "Any required compliance or testing documentation is reviewed against supplied records.",
      },
    ],
    confirmations: [
      "Whether the construction fits a partner's capability",
      "Fabric performance and care requirements",
      "Branding, pocketing and reinforcement details",
      "Any testing or compliance evidence required",
    ],
    checklist: [
      "Working environment and intended use",
      "Fabric performance or care requirements",
      "Garment construction and reinforcement needs",
      "Branding, logos and placement",
      "Size range and wearer fit comments",
      "Any required testing or compliance documents",
    ],
    chatPrompts: [
      "Do you source workwear and uniforms?",
      "How is workwear capability confirmed?",
      "What should a uniform brief include?",
      "How is compliance documentation reviewed?",
    ],
    related: ["woven", "knits", "terry-towels"],
    briefNotes: "Workwear / uniform enquiry. Please describe the use case, fabric and any compliance needs.",
  },
  {
    slug: "terry-towels",
    code: "OTHER",
    name: terryTowels.name,
    index: "06",
    isCore: false,
    image: terryTowels.image,
    imageAlt: terryTowels.imageAlt,
    examples: terryTowels.examples,
    keywords: [],
    assessmentNotes: terryTowels.assessmentNotes,
    summary: "Terry towels and bath linen, specified for each programme.",
    intro:
      "Terry towels are specified by pile, weight and finishing. Rexyl reviews the product details and partner capability against the brief before confirming the route.",
    focus: [
      {
        label: "Product range",
        value: "Bath towels, hand towels, face cloths, bath sheets and coordinated bath linen.",
      },
      {
        label: "Fabric direction",
        value: "Cotton and blended terry reviewed by pile height, weight and absorbency.",
      },
      {
        label: "Construction",
        value: "Border, dobby, jacquard and hem details reviewed before sampling.",
      },
      {
        label: "Finishing",
        value: "Colour, softness, shrinkage and packing requirements agreed with the partner.",
      },
    ],
    confirmations: [
      "Product dimensions, pile and fabric weight",
      "Fibre composition and colour standards",
      "Border, jacquard and hem construction",
      "Packing and destination requirements",
    ],
    checklist: [
      "Product dimensions and pile preference",
      "Fabric weight and fibre composition",
      "Colours and any jacquard artwork",
      "Border, hem and label details",
      "Packing and carton requirements",
      "Destination market",
    ],
    chatPrompts: [
      "Do you source terry towels?",
      "What towel details should I include in a brief?",
      "Can you coordinate jacquard borders?",
      "How is towel capability confirmed?",
    ],
    related: ["workwear", "knits", "woven"],
    briefNotes: "Terry towel enquiry. Please describe the dimensions, weight, colours and packing.",
  },
  {
    slug: "organic-cotton",
    code: "OTHER",
    name: organicCotton.name,
    index: "07",
    isCore: false,
    image: organicCotton.image,
    imageAlt: organicCotton.imageAlt,
    examples: organicCotton.examples,
    keywords: [],
    assessmentNotes: organicCotton.assessmentNotes,
    summary: "Organic-fibre enquiries with documentation reviewed, not assumed.",
    intro:
      "An organic-fibre requirement is a documentation question as much as a fabric question. Rexyl reviews the fibre content and any related claim against supporting records supplied for the programme — no certification is implied by this page.",
    focus: [
      {
        label: "Product range",
        value: "Garments and fabric programmes where organic fibre is a stated requirement.",
      },
      {
        label: "Fibre content",
        value: "Composition and blend reviewed against the specification and supporting records.",
      },
      {
        label: "Documentation",
        value: "Any related claim is checked against current records for the specific programme.",
      },
      {
        label: "Traceability",
        value: "The fabric route and record-keeping expectations are agreed before sampling.",
      },
    ],
    confirmations: [
      "Fibre composition and the exact claim requested",
      "Supporting documentation required for the programme",
      "Fabric route and traceability expectations",
      "How the claim will be described on labels",
    ],
    checklist: [
      "The exact fibre and percentage required",
      "The claim you intend to make",
      "Supporting records or certificates you hold",
      "Fabric weight and construction",
      "Label and hangtag wording",
      "Destination market requirements",
    ],
    chatPrompts: [
      "How do you handle organic fibre requirements?",
      "What supporting records are required?",
      "What fibre content should I include in a brief?",
      "Can you review a fibre claim?",
    ],
    related: ["knits", "woven", "fair-trade"],
    briefNotes: "Organic-fibre enquiry. Please describe the fibre, claim and supporting records.",
  },
  {
    slug: "fair-trade",
    code: "OTHER",
    name: fairTrade.name,
    index: "08",
    isCore: false,
    image: fairTrade.image,
    imageAlt: fairTrade.imageAlt,
    examples: fairTrade.examples,
    keywords: [],
    assessmentNotes: fairTrade.assessmentNotes,
    summary: "Programmes with fair-trade requirements, reviewed against supplied evidence.",
    intro:
      "Fair-trade requirements are reviewed against the scope and evidence supplied for the specific programme. Rexyl does not claim fair-trade status on this website; the relevant scope and supporting records must be verified before any statement is made.",
    focus: [
      {
        label: "Programme scope",
        value: "The requirement is defined for the product, partner and market involved.",
      },
      {
        label: "Evidence",
        value: "Any status or audit claim is checked against current records for that scope.",
      },
      {
        label: "Communication",
        value: "Buyer-facing wording is agreed only after the evidence is reviewed.",
      },
      {
        label: "Follow-through",
        value: "Record-keeping expectations are agreed before production commitments.",
      },
    ],
    confirmations: [
      "The exact fair-trade requirement and its scope",
      "Supporting evidence required for the programme",
      "How the requirement will be described publicly",
      "Record-keeping and review points",
    ],
    checklist: [
      "The exact requirement and scope",
      "The market and buyer-facing wording",
      "Supporting evidence you hold",
      "Product and partner details",
      "Review or audit timing",
      "Destination market requirements",
    ],
    chatPrompts: [
      "How do you handle fair trade requirements?",
      "What supporting evidence is needed?",
      "Do you claim fair trade status on this website?",
      "How is programme scope reviewed?",
    ],
    related: ["organic-cotton", "workwear", "knits"],
    briefNotes: "Fair-trade enquiry. Please describe the requirement, scope and supporting evidence.",
  },
];

export function getCategoryDetail(slug: string): CategoryDetail | undefined {
  return categoryDetails.find((category) => category.slug === slug);
}

export function categoryDetailByCode(code: string): CategoryDetail | undefined {
  return categoryDetails.find((category) => category.code === code);
}

export function categoryHref(category: Pick<CategoryDetail, "slug">): string {
  return `/capabilities/${category.slug}`;
}

export function categoryBriefHref(category: CategoryDetail): string {
  const params = new URLSearchParams({
    category: category.code,
    notes: category.briefNotes,
  });
  return `/brief?${params.toString()}`;
}
