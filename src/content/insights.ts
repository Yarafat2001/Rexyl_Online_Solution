export const digitalProductPassport = {
  category: "Digital product passports",
  eyebrow: "BUYER INSIGHT · BANGLADESH RMG",
  title: "Digital Product Passport: What Apparel Buyers Sourcing from Bangladesh Should Know",
  cardSummary: "A buyer guide to batch-level DPP readiness for Bangladesh’s RMG export market.",
  summary:
    "As the EU prepares mandatory Ecodesign rules for textiles, Bangladesh’s apparel sector is accelerating its shift toward standardized traceability. Here is how the six core product information areas translate into practical, batch-level readiness at Rexyl.",
  image: "/images/cat-woven.jpg",
  imageAlt: "Folded shirts and trousers in a sourcing studio",
  frameworkEyebrow: "EU ESPR READINESS FRAMEWORK",
  frameworkTitle: "Six product information areas",
  moduleIntro:
    "International buyers increasingly require structured, auditable data alongside shipments. In Bangladesh’s RMG export workflows, these areas can be organized per production lot; Rexyl’s current module records supported fields when supplied and keeps verification statuses explicit.",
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
    "A public GS1 Digital Link view (/01/{GTIN}/10/{Lot}) is generated only after an authorized staff member publishes a batch record. Confidential supplier tiers and private compliance files are excluded from the public view; the public projection contains no pricing fields. Fields without supplied values display as unknown, and section statuses distinguish unknown or pending_verification from reviewed states.",
  advisoryEyebrow: "REXYL ADVISORY",
  advisoryTitle: "Collect product information early",
  advice:
    "To support planning as EU mandates develop, share GTINs, fiber composition targets, and compliance requirements at the sourcing brief stage—before bulk fabric booking and dyeing begin in Bangladesh.",
  status:
    "EU textile Digital Product Passport requirements are being finalized under the Ecodesign for Sustainable Products Regulation (ESPR). Adoption of the binding delegated act is targeted for Q4 2027, with mandatory application beginning at least 18 months after entry into force. Bangladesh’s RMG exporters and their buyers can use this lead time to identify data gaps and prepare product records ahead of enforcement.",
  mediaEyebrow: "MEDIA BRIEFING",
  mediaTitle: "Video briefing unavailable",
  mediaBody:
    "No external news broadcast is hosted on this page. For a walkthrough of Rexyl’s batch-level DPP workflow, request a live demo through our sourcing desk.",
} as const;
