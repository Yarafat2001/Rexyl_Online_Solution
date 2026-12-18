export type StepVideoSceneVisual =
  | "intake-submit"
  | "intake-reference"
  | "intake-owner"
  | "define-scan"
  | "define-gaps"
  | "define-locked"
  | "qualify-review"
  | "qualify-options"
  | "qualify-notice"
  | "sample-plan"
  | "sample-quote"
  | "sample-approved"
  | "commit-order"
  | "commit-schedule"
  | "commit-invoice"
  | "follow-qc"
  | "follow-docs"
  | "follow-delivered";

export type StepVideoScene = {
  id: string;
  chapterLabel: string;
  actor: "Your team" | "Rexyl system" | "Your coordinator";
  headline: string;
  caption: string;
  statusLabel: string;
  statusTone: "brand" | "info" | "ok" | "warn";
  visual: StepVideoSceneVisual;
  highlights: ReadonlyArray<{ label: string; value: string }>;
  progressPercent?: number;
};

export type StepTimelineMilestone = {
  window: string;
  title: string;
  actor: "Your team" | "Rexyl system" | "Your coordinator";
  detail: string;
};

export type StepInteractionLogEntry = {
  id: string;
  timestamp: string;
  actor: string;
  channel: string;
  message: string;
};

export type StepInteractiveConfig =
  | {
      type: "intake";
      presets: ReadonlyArray<{ market: string; company: string; response: string }>;
    }
  | {
      type: "completeness";
      basePercent: number;
      completedFields: readonly string[];
      toggleItems: ReadonlyArray<{ id: string; label: string; points: number }>;
    }
  | {
      type: "decisions";
      options: ReadonlyArray<{
        id: "proceed" | "needs_info" | "decline";
        label: string;
        badge: string;
        tone: "ok" | "warn" | "neutral";
        headline: string;
        reply: string;
        nextAction: string;
      }>;
    }
  | {
      type: "quotation";
      quoteRef: string;
      milestones: readonly string[];
      terms: ReadonlyArray<{ label: string; value: string }>;
    }
  | {
      type: "schedule";
      orderRef: string;
      invoiceRef: string;
      phases: ReadonlyArray<{ phase: string; gate: string; detail: string }>;
    }
  | {
      type: "delivery";
      checks: ReadonlyArray<{ label: string; status: string }>;
      docs: ReadonlyArray<{ id: string; name: string; format: string; summary: string }>;
    };

export type CommunicationStep = {
  title: string;
  yourPart: string;
  whatYouGet: string;
  timing: string;
  previewTitle: string;
  videoDurationSec: number;
  videoScenes: readonly [StepVideoScene, StepVideoScene, StepVideoScene];
  timelineBreakdown: readonly StepTimelineMilestone[];
  initialInteractionLog: readonly StepInteractionLogEntry[];
  interactive: StepInteractiveConfig;
};

export const communicationSteps: readonly CommunicationStep[] = [
  {
    title: "Introduce",
    yourPart: "Name, company, country, market (2 minutes)",
    whatYouGet: "A reference number and a named contact",
    timing: "Immediate acknowledgment",
    previewTitle: "How your inquiry turns into a tracked reference",
    videoDurationSec: 12,
    timelineBreakdown: [
      {
        window: "00:00",
        title: "Inquiry submitted",
        actor: "Your team",
        detail: "Name, company, country, and destination market submitted without account registration.",
      },
      {
        window: "Instant",
        title: "Reference & link issued",
        actor: "Rexyl system",
        detail: "Tracking ID RX-2026-001048 and 30-day private status link created immediately.",
      },
      {
        window: "Same shift",
        title: "Named coordinator assigned",
        actor: "Your coordinator",
        detail: "Dhaka sourcing lead reviews the market profile and confirms contact details by email.",
      },
    ],
    initialInteractionLog: [
      {
        id: "intro-log-1",
        timestamp: "09:02 BST",
        actor: "Nordic Apparel AB",
        channel: "Web intake",
        message: "Submitted company profile for Sweden destination market.",
      },
      {
        id: "intro-log-2",
        timestamp: "09:02 BST",
        actor: "Rexyl system",
        channel: "Auto-receipt",
        message: "Issued reference RX-2026-001048 and activated private status link.",
      },
      {
        id: "intro-log-3",
        timestamp: "09:14 BST",
        actor: "Tariq Rahman",
        channel: "Email notice",
        message: "Assigned as Knits & Outerwear Lead and confirmed next steps.",
      },
    ],
    videoScenes: [
      {
        id: "intro-submit",
        chapterLabel: "1. Submit inquiry",
        actor: "Your team",
        headline: "Basic buyer & destination details captured",
        caption: "No account setup or portal login required to start a sourcing inquiry.",
        statusLabel: "Inquiry received",
        statusTone: "info",
        visual: "intake-submit",
        highlights: [
          { label: "Buyer form", value: "2 minutes" },
          { label: "Submission", value: "Validated" },
        ],
      },
      {
        id: "intro-ref",
        chapterLabel: "2. Issue reference",
        actor: "Rexyl system",
        headline: "Unique tracking reference & private link created",
        caption: "The system logs a timestamped record and issues an active status link.",
        statusLabel: "RX-2026-001048",
        statusTone: "brand",
        visual: "intake-reference",
        highlights: [
          { label: "Reference ID", value: "RX-2026-001048" },
          { label: "Status link", value: "Active 30 days" },
        ],
      },
      {
        id: "intro-owner",
        chapterLabel: "3. Assign contact",
        actor: "Your coordinator",
        headline: "Named Dhaka sourcing lead assigned & notified",
        caption: "One dedicated owner picks up your thread and confirms receipt by email.",
        statusLabel: "Owner assigned",
        statusTone: "ok",
        visual: "intake-owner",
        highlights: [
          { label: "Confirmation", value: "Email sent" },
          { label: "Desk hours", value: "Sun–Thu · Dhaka" },
        ],
      },
    ],
    interactive: {
      type: "intake",
      presets: [
        { market: "Sweden · EU", company: "Nordic Apparel AB", response: "Tariq Rahman · Knits & Outerwear Lead" },
        { market: "United Kingdom", company: "Camden Clothiers Ltd", response: "Nadia Karim · Woven & Denim Lead" },
        { market: "United States", company: "Harborline Goods", response: "Tariq Rahman · Knitwear & Workwear Lead" },
      ],
    },
  },
  {
    title: "Define",
    yourPart: "Complete the guided brief",
    whatYouGet: "A completeness check and only the missing questions",
    timing: "As you go",
    previewTitle: "How brief readiness updates without repeating questions",
    videoDurationSec: 12,
    timelineBreakdown: [
      {
        window: "Live",
        title: "Completed sections retained",
        actor: "Your team",
        detail: "Product category, quantity range, and destination persist without duplicate entry.",
      },
      {
        window: "As typed",
        title: "Missing gaps surfaced",
        actor: "Rexyl system",
        detail: "Readiness gauge flags only open questions such as tech pack or target delivery window.",
      },
      {
        window: "On save",
        title: "Versioned brief shared",
        actor: "Your coordinator",
        detail: "Version 2 specification locks cleanly with timestamped change history for qualification.",
      },
    ],
    initialInteractionLog: [
      {
        id: "define-log-1",
        timestamp: "09:20 BST",
        actor: "Nordic Apparel AB",
        channel: "Guided brief",
        message: "Saved product category (Knits) and volume band (1,000–5,000 pcs).",
      },
      {
        id: "define-log-2",
        timestamp: "09:21 BST",
        actor: "Rexyl system",
        channel: "Check",
        message: "Readiness at 68%; prompted 2 remaining questions (tech pack & delivery).",
      },
      {
        id: "define-log-3",
        timestamp: "09:29 BST",
        actor: "Tariq Rahman",
        channel: "Desk review",
        message: "Brief Version 2 queued for mill capacity & compliance matching.",
      },
    ],
    videoScenes: [
      {
        id: "define-scan",
        chapterLabel: "1. Read saved details",
        actor: "Rexyl system",
        headline: "Completed product details locked in automatically",
        caption: "Category, volume band, and destination remain saved as you work.",
        statusLabel: "68% complete",
        statusTone: "info",
        visual: "define-scan",
        progressPercent: 68,
        highlights: [
          { label: "Category", value: "Knits · Polo" },
          { label: "Volume", value: "1,000–5,000 pcs" },
        ],
      },
      {
        id: "define-gaps",
        chapterLabel: "2. Flag open gaps",
        actor: "Rexyl system",
        headline: "Only missing specifications are prompted",
        caption: "You never re-enter information already shared in step one.",
        statusLabel: "2 items needed",
        statusTone: "warn",
        visual: "define-gaps",
        progressPercent: 82,
        highlights: [
          { label: "Open item 1", value: "Tech pack status" },
          { label: "Open item 2", value: "Delivery window" },
        ],
      },
      {
        id: "define-locked",
        chapterLabel: "3. Save version 2",
        actor: "Your coordinator",
        headline: "Brief versioned cleanly for coordinator review",
        caption: "Every update saves with clear history so dates never shift silently.",
        statusLabel: "94% ready · V2",
        statusTone: "ok",
        visual: "define-locked",
        progressPercent: 94,
        highlights: [
          { label: "Revision", value: "Version 2 locked" },
          { label: "Terms", value: "FOB Chattogram" },
        ],
      },
    ],
    interactive: {
      type: "completeness",
      basePercent: 68,
      completedFields: ["Category: Knits", "Quantity: 1,000–5,000 pcs", "Destination: Sweden"],
      toggleItems: [
        { id: "techpack", label: "Add tech pack readiness", points: 14 },
        { id: "delivery", label: "Set target delivery window", points: 12 },
      ],
    },
  },
  {
    title: "Qualify",
    yourPart: "Answer what we ask",
    whatYouGet: "A written decision: proceed, needs information, or decline with a reason",
    timing: "Advised in writing when we acknowledge your brief",
    previewTitle: "How partner fit is verified and communicated",
    videoDurationSec: 12,
    timelineBreakdown: [
      {
        window: "Hour 1–4",
        title: "Capacity & compliance review",
        actor: "Your coordinator",
        detail: "Brief matched against verified partner mill lines and market regulations without exposing factory identity.",
      },
      {
        window: "Written SLA",
        title: "Formal ruling recorded",
        actor: "Your coordinator",
        detail: "Outcome set explicitly to Proceed, Needs information, or Decline with a clear written reason.",
      },
      {
        window: "Immediate",
        title: "Portal & email notice",
        actor: "Rexyl system",
        detail: "Status link updates live and buyer receives signed email guidance on next step.",
      },
    ],
    initialInteractionLog: [
      {
        id: "qualify-log-1",
        timestamp: "11:05 BST",
        actor: "Tariq Rahman",
        channel: "Desk check",
        message: "Verified partner knit line capacity for 3,000-piece EU destination order.",
      },
      {
        id: "qualify-log-2",
        timestamp: "11:40 BST",
        actor: "Tariq Rahman",
        channel: "Ruling",
        message: "Logged qualification decision: Proceed to sampling & costing.",
      },
      {
        id: "qualify-log-3",
        timestamp: "11:41 BST",
        actor: "Rexyl system",
        channel: "Portal + email",
        message: "Dispatched written qualification notice to buyer contact.",
      },
    ],
    videoScenes: [
      {
        id: "qualify-review",
        chapterLabel: "1. Check capacity",
        actor: "Your coordinator",
        headline: "Matched against partner mill capacity & compliance",
        caption: "Volume, fabric construction, and destination rules are checked before quoting.",
        statusLabel: "Under review",
        statusTone: "info",
        visual: "qualify-review",
        highlights: [
          { label: "Line capacity", value: "Verified" },
          { label: "Factory identity", value: "Protected" },
        ],
      },
      {
        id: "qualify-options",
        chapterLabel: "2. Written ruling",
        actor: "Your coordinator",
        headline: "One of three clear outcomes recorded in writing",
        caption: "Every inquiry receives a documented response — never silent waiting.",
        statusLabel: "Decision logged",
        statusTone: "brand",
        visual: "qualify-options",
        highlights: [
          { label: "Paths", value: "Proceed · Info · Decline" },
          { label: "Accountability", value: "Signed by lead" },
        ],
      },
      {
        id: "qualify-notice",
        chapterLabel: "3. Buyer notice",
        actor: "Rexyl system",
        headline: "Decision published to email and buyer portal",
        caption: "Your status link updates immediately alongside a formal email summary.",
        statusLabel: "Qualified",
        statusTone: "ok",
        visual: "qualify-notice",
        highlights: [
          { label: "Email dispatch", value: "Sent to buyer" },
          { label: "Next step", value: "Sampling opens" },
        ],
      },
    ],
    interactive: {
      type: "decisions",
      options: [
        {
          id: "proceed",
          label: "Proceed",
          badge: "Qualified",
          tone: "ok",
          headline: "Approved to move into sampling & costing",
          reply: "Your coordinator confirms partner capacity fits your quantity and delivery market, and opens sampling.",
          nextAction: "Sampling plan & written costing issued next",
        },
        {
          id: "needs_info",
          label: "Needs information",
          badge: "Clarification sent",
          tone: "warn",
          headline: "Specific missing details requested in writing",
          reply: "Instead of delaying silently, we list the exact fabric weight or measurement details needed and pause the clock.",
          nextAction: "Review resumes as soon as you reply",
        },
        {
          id: "decline",
          label: "Decline with reason",
          badge: "Closed with reason",
          tone: "neutral",
          headline: "Clear written explanation — never silence",
          reply: "If order volume or technical capability falls outside our partner network, we state the reason category clearly.",
          nextAction: "Full written record kept on your reference",
        },
      ],
    },
  },
  {
    title: "Sample & cost",
    yourPart: "Approve the plan",
    whatYouGet: "Sampling plan and costing basis in writing",
    timing: "Agreed per brief",
    previewTitle: "How sampling gates and written quotations are approved",
    videoDurationSec: 12,
    timelineBreakdown: [
      {
        window: "Stage 1–3",
        title: "Sampling plan scheduled",
        actor: "Your coordinator",
        detail: "Proto, fit, and pre-production checkpoints arranged with clear feedback dates.",
      },
      {
        window: "Written rev.",
        title: "Quote Rev. 1 published",
        actor: "Rexyl system",
        detail: "Itemised USD pricing, FOB Chattogram terms, and 30-day validity published to portal.",
      },
      {
        window: "Buyer action",
        title: "Formal sign-off recorded",
        actor: "Your team",
        detail: "Buyer confirms Quotation Revision 1 online so unit pricing locks prior to order creation.",
      },
    ],
    initialInteractionLog: [
      {
        id: "sample-log-1",
        timestamp: "Day 3 · 14:15",
        actor: "Tariq Rahman",
        channel: "Sampling",
        message: "Scheduled Proto, Fit, and Pre-production sample checkpoints.",
      },
      {
        id: "sample-log-2",
        timestamp: "Day 7 · 16:00",
        actor: "Rexyl system",
        channel: "Portal quote",
        message: "Published QUO-2026-019 · Rev 1 (FOB Chattogram, 30-day validity).",
      },
      {
        id: "sample-log-3",
        timestamp: "Day 8 · 10:12",
        actor: "Nordic Apparel AB",
        channel: "Buyer sign-off",
        message: "Reviewed line-item costing and sampling timeline.",
      },
    ],
    videoScenes: [
      {
        id: "sample-plan",
        chapterLabel: "1. Sample gates",
        actor: "Your coordinator",
        headline: "Proto, fit, and pre-production stages scheduled",
        caption: "Physical sample checkpoints are mapped out clearly before pricing locks.",
        statusLabel: "Sampling active",
        statusTone: "info",
        visual: "sample-plan",
        highlights: [
          { label: "Gate 1", value: "Proto sample" },
          { label: "Gate 2–3", value: "Fit & Pre-prod" },
        ],
      },
      {
        id: "sample-quote",
        chapterLabel: "2. Written quote",
        actor: "Rexyl system",
        headline: "Line-item quotation published in Customer Portal",
        caption: "Unit cost, minimum volume, and shipping terms are issued as Revision 1.",
        statusLabel: "QUO-2026-019 · Rev 1",
        statusTone: "brand",
        visual: "sample-quote",
        highlights: [
          { label: "Pricing", value: "Itemised in USD" },
          { label: "Validity", value: "30 calendar days" },
        ],
      },
      {
        id: "sample-approved",
        chapterLabel: "3. Buyer sign-off",
        actor: "Your team",
        headline: "Written approval timestamps Revision 1",
        caption: "Once you approve online, unit price and terms lock ready for order commit.",
        statusLabel: "Approved & locked",
        statusTone: "ok",
        visual: "sample-approved",
        highlights: [
          { label: "Sign-off", value: "Buyer confirmed" },
          { label: "Terms", value: "FOB Chattogram" },
        ],
      },
    ],
    interactive: {
      type: "quotation",
      quoteRef: "QUO-2026-019 · Rev 1",
      milestones: ["Proto sample", "Fit sample", "Pre-production sample"],
      terms: [
        { label: "Unit pricing", value: "Itemised in USD" },
        { label: "Incoterms", value: "FOB Chattogram" },
        { label: "Quote validity", value: "30 calendar days" },
      ],
    },
  },
  {
    title: "Commit",
    yourPart: "Confirm the order and terms",
    whatYouGet: "Confirmed order and production schedule",
    timing: "Agreed per brief",
    previewTitle: "How an approved quote becomes a scheduled factory order",
    videoDurationSec: 12,
    timelineBreakdown: [
      {
        window: "On confirm",
        title: "Order record generated",
        actor: "Rexyl system",
        detail: "Approved Quote Rev 1 converts cleanly into Order ORD-2026-042 without re-entry.",
      },
      {
        window: "Week 1",
        title: "Production gates locked",
        actor: "Your coordinator",
        detail: "Yarn booking, PP sample sign-off, bulk sewing, and AQL dates committed to schedule.",
      },
      {
        window: "Finance",
        title: "Commercial invoice published",
        actor: "Rexyl system",
        detail: "INV-2026-042 audited by Rexyl Finance and visible in company portal.",
      },
    ],
    initialInteractionLog: [
      {
        id: "commit-log-1",
        timestamp: "Day 9 · 09:30",
        actor: "Rexyl system",
        channel: "Order sync",
        message: "Converted QUO-2026-019 Rev 1 into confirmed order ORD-2026-042.",
      },
      {
        id: "commit-log-2",
        timestamp: "Day 9 · 11:45",
        actor: "Tariq Rahman",
        channel: "Schedule",
        message: "Locked mill fabric booking and target ex-factory shipping date.",
      },
      {
        id: "commit-log-3",
        timestamp: "Day 9 · 15:20",
        actor: "Rexyl Finance",
        channel: "Invoice",
        message: "Published audited invoice INV-2026-042 (Net 14 days).",
      },
    ],
    videoScenes: [
      {
        id: "commit-order",
        chapterLabel: "1. Create order",
        actor: "Rexyl system",
        headline: "Approved quotation converts into confirmed order",
        caption: "No re-keying errors — line items and specs carry straight from Rev 1.",
        statusLabel: "ORD-2026-042",
        statusTone: "brand",
        visual: "commit-order",
        highlights: [
          { label: "Order ref", value: "ORD-2026-042" },
          { label: "Linked quote", value: "QUO-2026-019" },
        ],
      },
      {
        id: "commit-schedule",
        chapterLabel: "2. Lock schedule",
        actor: "Your coordinator",
        headline: "Mill allocation and factory checkpoints locked",
        caption: "Yarn booking, PP sample sign-off, bulk sewing, and AQL dates sit on one timeline.",
        statusLabel: "Schedule live",
        statusTone: "info",
        visual: "commit-schedule",
        highlights: [
          { label: "Phase 1–2", value: "Fabric & PP sign-off" },
          { label: "Phase 3", value: "Final AQL check" },
        ],
      },
      {
        id: "commit-invoice",
        chapterLabel: "3. Issue invoice",
        actor: "Rexyl system",
        headline: "Audited invoice shared in portal for Finance tracking",
        caption: "Commercial invoice terms and payment records remain visible to both teams.",
        statusLabel: "INV-2026-042",
        statusTone: "ok",
        visual: "commit-invoice",
        highlights: [
          { label: "Invoice", value: "Net 14 days" },
          { label: "Verification", value: "Finance audited" },
        ],
      },
    ],
    interactive: {
      type: "schedule",
      orderRef: "ORD-2026-042",
      invoiceRef: "INV-2026-042 · Net 14 days",
      phases: [
        { phase: "1. Fabric & trims", gate: "Mill booking confirmed", detail: "Yarn & fabric allocation locked to your approved colourways." },
        { phase: "2. Bulk production", gate: "PP sample sign-off", detail: "Sewing starts after pre-production sample approval in portal." },
        { phase: "3. Final QC", gate: "AQL inspection gate", detail: "Final quality audit completed before export booking." },
      ],
    },
  },
  {
    title: "Follow through",
    yourPart: "Give timely approvals and feedback",
    whatYouGet: "Production updates, QC checkpoints, shipping documents",
    timing: "At agreed checkpoints",
    previewTitle: "How quality checkpoints and shipping files reach your desk",
    videoDurationSec: 12,
    timelineBreakdown: [
      {
        window: "In-line QC",
        title: "Checkpoints logged live",
        actor: "Your coordinator",
        detail: "PP approval, bulk sewing milestones, and Final AQL report published on schedule.",
      },
      {
        window: "Ex-factory",
        title: "Export documents unlocked",
        actor: "Rexyl system",
        detail: "Packing List, Commercial Invoice, and QC Report scoped exclusively to your company.",
      },
      {
        window: "Delivered",
        title: "Complete record archived",
        actor: "Your team",
        detail: "Full communication audit trail and optional product passport preserved for reorders.",
      },
    ],
    initialInteractionLog: [
      {
        id: "follow-log-1",
        timestamp: "Week 5 · 13:00",
        actor: "Tariq Rahman",
        channel: "QC update",
        message: "Logged Final AQL 2.5 inspection pass on bulk packed cartons.",
      },
      {
        id: "follow-log-2",
        timestamp: "Week 6 · 10:10",
        actor: "Rexyl system",
        channel: "Document vault",
        message: "Unlocked Packing List, Commercial Invoice, and Final QC Report PDFs.",
      },
      {
        id: "follow-log-3",
        timestamp: "Week 6 · 16:40",
        actor: "Nordic Apparel AB",
        channel: "Portal",
        message: "Downloaded verified shipping pack and archived order history.",
      },
    ],
    videoScenes: [
      {
        id: "follow-qc",
        chapterLabel: "1. Log QC gates",
        actor: "Your coordinator",
        headline: "Pre-production, sewing, and AQL results recorded live",
        caption: "Inspection outcomes update directly on your active order timeline.",
        statusLabel: "Final QC Passed",
        statusTone: "ok",
        visual: "follow-qc",
        highlights: [
          { label: "PP & Bulk", value: "Approved & packed" },
          { label: "AQL inspection", value: "Passed" },
        ],
      },
      {
        id: "follow-docs",
        chapterLabel: "2. Unlock export files",
        actor: "Rexyl system",
        headline: "Verified shipping & compliance documents published",
        caption: "Packing list, audited invoice, and signed QC report unlock in your portal.",
        statusLabel: "Docs ready · PDF",
        statusTone: "brand",
        visual: "follow-docs",
        highlights: [
          { label: "Export pack", value: "3 verified PDFs" },
          { label: "Access", value: "Company-scoped" },
        ],
      },
      {
        id: "follow-delivered",
        chapterLabel: "3. Complete order",
        actor: "Your team",
        headline: "Full sourcing trail archived with optional passport link",
        caption: "Every revision, approval, and inspection remains archived for reorders.",
        statusLabel: "Delivered",
        statusTone: "ok",
        visual: "follow-delivered",
        highlights: [
          { label: "History", value: "Full audit trail" },
          { label: "Traceability", value: "Optional batch DPP" },
        ],
      },
    ],
    interactive: {
      type: "delivery",
      checks: [
        { label: "Pre-production sample", status: "Approved" },
        { label: "Bulk sewing & packing", status: "Completed" },
        { label: "Final AQL inspection", status: "Passed" },
      ],
      docs: [
        { id: "packing", name: "Packing List", format: "PDF · Verified", summary: "Carton breakdown, net/gross weights, and lot counts scoped to your company." },
        { id: "invoice", name: "Commercial Invoice", format: "PDF · Audited", summary: "Matches approved quotation revision and Finance payment confirmation." },
        { id: "qc", name: "Final QC Report", format: "PDF · Signed", summary: "In-line and final AQL inspection measurements recorded before dispatch." },
      ],
    },
  },
] as const;
