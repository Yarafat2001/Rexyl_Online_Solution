export const digitalProductPassport = {
  category: "Digital product passports",
  eyebrow: "BUYER INSIGHT · BANGLADESH RMG",
  title: "Digital Product Passport: What Bangladesh Apparel Buyers Should Know",
  cardSummary: "A buyer guide to batch-level DPP readiness for Bangladesh’s RMG export market.",
  summary:
    "The EU is developing textile-specific Ecodesign rules under ESPR. Where a delegated act requires a Digital Product Passport, it sets the required data. See how Rexyl’s six-area framework maps batch-level information to what our module records.",
  image: "/images/cat-woven.webp",
  imageAlt: "Folded shirts and trousers in a sourcing studio",
  publishedAt: "2026-12-20",
  updatedAt: "2026-12-23",
  takeaways: [
    {
      title: "Why it matters",
      body: "The European Commission is developing textile-specific Ecodesign rules under the Ecodesign for Sustainable Products Regulation (ESPR). For Bangladesh’s RMG exporters, structured Digital Product Passport data will support continued access to EU markets.",
    },
    {
      title: "What the framework covers",
      body: "Rexyl’s readiness framework organises product information into six areas — material, manufacturing, traceability, sustainability, circularity and product care.",
    },
    {
      title: "What Rexyl records",
      body: "Our current module captures supported batch-level fields when supplied; missing values display as unknown.",
    },
  ],
  frameworkEyebrow: "REXYL READINESS FRAMEWORK",
  frameworkTitle: "Six practical readiness areas",
  moduleIntro:
    "Rexyl’s own framework for organizing batch-level product information — not an official EU-mandated data schema. Our current module records supported fields when supplied and keeps verification statuses explicit.",
  example: {
    name: "Organic cotton jersey tee",
    meta: "180 GSM · Example batch RX-EX-0148 · EU destination",
  },
  areas: [
    {
      title: "Material",
      description: "What the product is made of",
      moduleCoverage:
        "Fibre composition and fabric weight can be recorded per batch. Yarn counts and trim specifications are not structured yet.",
    },
    {
      title: "Manufacturing",
      description: "How and where it is made",
      moduleCoverage:
        "Facility references and production events can be recorded. Dedicated CMT and washing event types are not modelled yet.",
    },
    {
      title: "Traceability",
      description: "Where materials come from",
      moduleCoverage:
        "Tier 1–3 party and facility references can represent material-origin, manufacturing and assembly stages. Detailed supplier records stay restricted to authorised staff.",
    },
    {
      title: "Sustainability",
      description: "Environmental and social impact",
      moduleCoverage:
        "Supplied certificate records can include type, issuer, scope, validity dates and an explicit verification status. A record is not a compliance score or certification claim.",
    },
    {
      title: "Circularity",
      description: "Repair, reuse and recycling",
      moduleCoverage:
        "Repair and end-of-life guidance can be recorded when supplied. Disassembly notes do not have a dedicated field yet.",
    },
    {
      title: "Product care",
      description: "Washing and care instructions",
      moduleCoverage:
        "Care instructions can be recorded per batch; if none are supplied, the public view shows unknown. Care symbols and durability are not structured fields yet.",
    },
  ],
  publicationNote:
    "A public GS1 Digital Link view (/01/{GTIN}/10/{Lot}) is generated only after authorised staff publish a batch record — batch/lot identity only, not item-level serial numbers. It is a Rexyl product-data view, not an EU registry entry or a declaration of conformity. Supplier tiers, private compliance files and pricing are excluded; missing values show as unknown.",
  advisoryEyebrow: "REXYL ADVISORY",
  advisoryTitle: "Collect product information early",
  advice:
    "Share GTINs where assigned, fibre-composition targets and compliance requirements at brief stage—before bulk fabric booking and dyeing begin.",
  status:
    "Regulation (EU) 2024/1781 (ESPR) is in force, but textile-specific Digital Product Passport requirements depend on a delegated act that has not yet been adopted; Commission planning points indicatively to 2027, and no textile DPP deadline is fixed until it is adopted. Under Article 4(4), a delegated act generally applies no earlier than 18 months after entry into force, subject to limited exceptions. Other rules apply now: the Article 25 ban on destroying unsold apparel and clothing accessories has applied since 19 July 2026 (micro and small enterprises exempt; medium-sized from 19 July 2030).",
  disclaimer:
    "General information only — not legal advice, not a declaration of conformity or certification. Verify obligations against the adopted delegated act, official EU sources and qualified counsel before placing products on the EU market.",
} as const;
