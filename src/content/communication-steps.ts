export type CommunicationStepIcon =
  | "intake"
  | "brief"
  | "review"
  | "quote"
  | "order"
  | "delivery";

export type CommunicationStepPreview = {
  input: ReadonlyArray<{ label: string; value: string }>;
  system: ReadonlyArray<string>;
  response: {
    status: string;
    title: string;
    detail: string;
    progress?: number;
  };
};

export type CommunicationStep = {
  title: string;
  phase: string;
  summary: string;
  whatYouGet: string;
  icon: CommunicationStepIcon;
  preview: CommunicationStepPreview;
};

export const communicationSteps: readonly CommunicationStep[] = [
  {
    title: "Introduce",
    phase: "You start",
    summary: "Share your company, product and destination market.",
    whatYouGet: "A reference number and your named coordinator",
    icon: "intake",
    preview: {
      input: [
        { label: "Company", value: "Avalon Apparel" },
        { label: "Destination", value: "Sweden · Knits" },
      ],
      system: ["Details checked", "Coordinator matched"],
      response: {
        status: "Reference created",
        title: "RX-2026-1048",
        detail: "Tariq Rahman assigned",
      },
    },
  },
  {
    title: "Define",
    phase: "You complete",
    summary: "Complete a guided brief. We ask only for what is still missing.",
    whatYouGet: "A progress check and only the missing questions",
    icon: "brief",
    preview: {
      input: [
        { label: "Product", value: "Knits polo" },
        { label: "Volume", value: "3,000 pcs" },
      ],
      system: ["Saved details reused", "Missing gaps flagged"],
      response: {
        status: "2 items needed",
        title: "68% complete",
        detail: "Only missing details requested",
        progress: 68,
      },
    },
  },
  {
    title: "Qualify",
    phase: "We review",
    summary: "We check capacity, compliance and fit for your requirement.",
    whatYouGet: "A written decision: proceed, ask for details or decline",
    icon: "review",
    preview: {
      input: [
        { label: "Check", value: "Capacity & compliance" },
        { label: "Market", value: "Sweden · EU" },
      ],
      system: ["Capacity matched", "Compliance verified"],
      response: {
        status: "Decision recorded",
        title: "Proceed to sampling",
        detail: "Written notice sent",
      },
    },
  },
  {
    title: "Sample & cost",
    phase: "You approve",
    summary: "Review the sampling plan and approve the itemised quotation.",
    whatYouGet: "A sampling plan and itemised quotation in writing",
    icon: "quote",
    preview: {
      input: [
        { label: "Sampling", value: "Plan approved" },
        { label: "Pricing", value: "Itemised in USD" },
      ],
      system: ["Sampling steps scheduled", "Quotation prepared"],
      response: {
        status: "Quote ready",
        title: "Quotation Rev 1",
        detail: "Itemised costs · 30-day validity",
      },
    },
  },
  {
    title: "Commit",
    phase: "You confirm",
    summary: "Confirm the order and commercial terms in writing.",
    whatYouGet: "A confirmed order and production schedule",
    icon: "order",
    preview: {
      input: [
        { label: "Order", value: "Terms confirmed" },
        { label: "Schedule", value: "Production dates" },
      ],
      system: ["Quote converted to order", "Production schedule locked"],
      response: {
        status: "Order confirmed",
        title: "ORD-2026-042",
        detail: "Schedule shared in portal",
      },
    },
  },
  {
    title: "Follow through",
    phase: "We deliver",
    summary: "Follow quality checks, documents and delivery in one place.",
    whatYouGet: "Quality-check updates, shipping documents and a complete record",
    icon: "delivery",
    preview: {
      input: [
        { label: "Quality", value: "Final QC passed" },
        { label: "Documents", value: "Ready to publish" },
      ],
      system: ["Inspection logged", "Export pack verified"],
      response: {
        status: "Delivered",
        title: "3 documents ready",
        detail: "Packing list · Invoice · QC report",
      },
    },
  },
] as const;
