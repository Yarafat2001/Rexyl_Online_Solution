export const digitalProductPassport = {
  category: "Digital product passports",
  eyebrow: "BUYER INSIGHT · BANGLADESH RMG",
  title: "Digital Product Passport: What Apparel Buyers Sourcing from Bangladesh Should Know",
  cardSummary: "A buyer guide to batch-level DPP readiness for Bangladesh’s RMG export market.",
  summary:
    "The EU is developing product-specific Ecodesign rules for textiles under ESPR. Where a delegated act requires a Digital Product Passport, it will set the required data for that product group. Here is how Rexyl’s six-area readiness framework maps batch-level information to what our current module can record.",
  image: "/images/cat-woven.jpg",
  imageAlt: "Folded shirts and trousers in a sourcing studio",
  frameworkEyebrow: "REXYL READINESS FRAMEWORK",
  frameworkTitle: "Six practical readiness areas",
  moduleIntro:
    "These six areas are Rexyl’s own framework for organizing batch-level product information, not an official EU-mandated data schema. Buyers often request structured, auditable data alongside shipments; Rexyl’s current module records supported fields when supplied and keeps verification statuses explicit.",
  areas: [
    {
      title: "Material",
      description: "What the product is made of",
      moduleCoverage: "Fiber percentages and fabric weight (GSM) can be recorded against a product batch. Yarn counts, trim specifications, and direct tech-pack or mill-BOM capture are not currently structured fields.",
    },
    {
      title: "Manufacturing",
      description: "How and where it is made",
      moduleCoverage: "Batch records support facility references and append-only DYED, SEWN, QC_PASSED, SHIPPED, REPAIRED, and RECYCLED events. Dedicated CMT and washing event types are not currently modeled.",
    },
    {
      title: "Traceability",
      description: "Where materials come from",
      moduleCoverage: "Tier 1–3 party and facility references can represent material-origin, manufacturing, and assembly stages. Detailed supplier information is restricted to staff with the corresponding access role.",
    },
    {
      title: "Sustainability",
      description: "Environmental and social impact",
      moduleCoverage: "Supplied certificate records can include type, issuer, scope, reference, validity dates, and evidence references with an explicit verification status. A record is not a compliance score or certification claim.",
    },
    {
      title: "Circularity",
      description: "Repair, reuse and recycling",
      moduleCoverage: "Supplied repairability and end-of-life guidance can be recorded. Fiber-blend details are held with material records; disassembly notes do not currently have a dedicated field.",
    },
    {
      title: "Product care",
      description: "Washing and care instructions",
      moduleCoverage: "Care instructions can be recorded per batch; when none are supplied, the public view shows unknown. Standardized care-symbol and durability fields are not currently structured.",
    },
  ],
  publicationNote:
    "A public GS1 Digital Link view (/01/{GTIN}/10/{Lot}) is generated only after an authorized staff member publishes a batch record. It is a Rexyl product-data view, not an EU registry entry or a declaration of conformity. Confidential supplier tiers and private compliance files are excluded from the public view; the public projection contains no pricing fields. Fields without supplied values display as unknown, and section statuses distinguish unknown or pending_verification from reviewed states.",
  advisoryEyebrow: "REXYL ADVISORY",
  advisoryTitle: "Collect product information early",
  advice:
    "To support planning as EU rules develop, share GTINs where assigned, fibre-composition targets, and compliance requirements at the sourcing brief stage—before bulk fabric booking and dyeing begin in Bangladesh.",
  status:
    "Regulation (EU) 2024/1781 (ESPR) is in force, but textile-specific Digital Product Passport requirements depend on a delegated act that has not yet been adopted. Commission planning has indicatively pointed to adoption around 2027; no textile-specific DPP deadline is fixed until the delegated act is adopted and published. Under ESPR Article 4(4), a delegated act generally applies no earlier than 18 months after it enters into force, subject to limited exceptions, and the adopted act will set the actual compliance date. Other ESPR rules apply now: for example, the Article 25 ban on destroying unsold apparel and clothing accessories has applied since 19 July 2026, does not apply to micro and small enterprises, and applies to medium-sized enterprises from 19 July 2030.",
  disclaimer:
    "General information only: this page is not legal advice and is not a declaration of conformity or certification. Verify obligations against the adopted delegated act, official EU sources and qualified counsel before placing products on the EU market.",
  mediaEyebrow: "INTERACTIVE VISUAL BRIEFING",
  mediaTitle: "See how a batch passport is assembled — area by area.",
  mediaBody:
    "Play the six-chapter briefing or select any readiness area to inspect what Rexyl’s current module can record, what is supplied only when provided, and which fields are not yet structured. Every screen is illustrative and clearly labelled.",
} as const;
