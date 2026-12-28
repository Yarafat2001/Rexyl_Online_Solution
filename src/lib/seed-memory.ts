import { randomUUID, scryptSync } from "node:crypto";
import type {
  Activity,
  Brief,
  BriefEvent,
  BriefMessage,
  Company,
  Contact,
  CustomerMembership,
  CustomerUser,
  KbSource,
  StaffUser,
  Task,
} from "@/lib/types";
import type { Requirements } from "@/domain/brief";
import type { Stage } from "@/domain/stages";
import { STAGE_TO_COMMERCIAL } from "@/domain/commercial";
import type { StaffRole } from "@/domain/permissions";
import { categoryDetails } from "@/content/categories";
import { DEMO_BUYER } from "@/lib/demo-accounts";

/**
 * Demo dataset for the in-memory adapter.
 *
 * This is what `npm run dev` shows when no DATABASE_URL is configured. It is
 * deliberately shaped like a real desk after two weeks of operation: mixed SLA
 * states, an unassigned new brief, a declined brief with a reason, and activity
 * history. Production never uses this file.
 */

const seedHashCache = new Map<string, string>();

function hash(password: string): string {
  const cached = seedHashCache.get(password);
  if (cached) return cached;
  const salt = Buffer.from("rexyl-demo-seed-salt");
  const derived = scryptSync(password, salt, 64);
  const encoded = `scrypt$16384$${salt.toString("base64")}$${derived.toString("base64")}`;
  seedHashCache.set(password, encoded);
  return encoded;
}

const now = Date.now();
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const hoursAgo = (h: number) => iso(h * 3600_000);
const daysAgo = (d: number) => iso(d * 86_400_000);
const inHours = (h: number) => new Date(now + h * 3600_000).toISOString();

const CO = {
  nordic: "11111111-1111-4111-8111-111111111101",
  hudson: "11111111-1111-4111-8111-111111111102",
  maison: "11111111-1111-4111-8111-111111111103",
  gulf: "11111111-1111-4111-8111-111111111104",
  kiyomi: "11111111-1111-4111-8111-111111111105",
  atlas: "11111111-1111-4111-8111-111111111106",
  abc: "11111111-1111-4111-8111-111111111107",
};

const STAFF = {
  md: "22222222-2222-4222-8222-222222222201",
  admin: "22222222-2222-4222-8222-222222222202",
};

const CT = {
  anna: "33333333-3333-4333-8333-333333333301",
  michael: "33333333-3333-4333-8333-333333333302",
  claire: "33333333-3333-4333-8333-333333333303",
  omar: "33333333-3333-4333-8333-333333333304",
  yuki: "33333333-3333-4333-8333-333333333305",
  ben: "33333333-3333-4333-8333-333333333306",
  abc: "33333333-3333-4333-8333-333333333307",
};

const DEMO_ACCOUNT = {
  customerId: "55555555-5555-4555-8555-555555555501",
  membershipId: "66666666-6666-4666-8666-666666666601",
};

export type SeedCustomer = CustomerUser & { passwordHash: string };

export type SeedDemoBuyer = {
  company: Company;
  contact: Contact;
  customer: SeedCustomer;
  membership: CustomerMembership;
};

/** The approved ABC Company buyer used for local and deployed testing. */
export function seedDemoBuyerRecords(): SeedDemoBuyer {
  const companyRecord = company(
    CO.abc,
    DEMO_BUYER.companyName,
    DEMO_BUYER.countryCode,
    DEMO_BUYER.domain,
    DEMO_BUYER.industry,
    STAFF.admin,
    "Referral",
  );
  const contactRecord = contact(
    CT.abc,
    CO.abc,
    DEMO_BUYER.fullName,
    DEMO_BUYER.email,
    DEMO_BUYER.phone,
    DEMO_BUYER.roleTitle,
    true,
  );
  const customer: SeedCustomer = {
    id: DEMO_ACCOUNT.customerId,
    email: DEMO_BUYER.email,
    fullName: DEMO_BUYER.fullName,
    phone: DEMO_BUYER.phone,
    status: "APPROVED",
    isActive: true,
    emailVerifiedAt: daysAgo(14),
    createdAt: daysAgo(30),
    passwordHash: hash(DEMO_BUYER.password),
  };
  const membership: CustomerMembership = {
    id: DEMO_ACCOUNT.membershipId,
    customerUserId: DEMO_ACCOUNT.customerId,
    companyId: CO.abc,
    companyName: DEMO_BUYER.companyName,
    role: "COMPANY_ADMIN",
    isActive: true,
    createdAt: daysAgo(30),
  };
  return {
    company: companyRecord,
    contact: contactRecord,
    customer,
    membership,
  };
}

export type MemorySeed = {
  staff: Array<StaffUser & { passwordHash: string }>;
  customers: SeedCustomer[];
  customerMemberships: CustomerMembership[];
  companies: Company[];
  contacts: Contact[];
  briefs: Brief[];
  stageEvents: BriefEvent[];
  messages: BriefMessage[];
  activities: Activity[];
  tasks: Task[];
  consents: Array<{ briefId: string; type: string; textVersion: string; granted: boolean; createdAt: string }>;
  briefVersions: Array<{ briefId: string; version: number; payload: Requirements; completeness: number; createdByType: string; changeReason: string | null; createdAt: string }>;
  kbSources: KbSource[];
  referenceSeq: number;
};

function staff(id: string, email: string, fullName: string, role: StaffRole, password: string): StaffUser & { passwordHash: string } {
  return { id, email, fullName, role, isActive: true, mfaEnabled: false, passwordHash: hash(password) };
}

function company(id: string, name: string, countryCode: string, domain: string, industry: string, ownerId: string | null, source: string): Company {
  return {
    id,
    name,
    legalName: null,
    countryCode,
    website: `https://${domain}`,
    domain,
    industry,
    sizeBand: null,
    source,
    ownerId,
    createdAt: daysAgo(90),
  };
}

function contact(id: string, companyId: string, fullName: string, email: string, phone: string | null, roleTitle: string, primary: boolean): Contact {
  return { id, companyId, fullName, email, phone, roleTitle, isPrimary: primary, ownerId: null, createdAt: daysAgo(90) };
}

type BriefSeed = {
  id: string;
  reference: string;
  companyId: string;
  contactId: string;
  ownerId: string | null;
  stage: Stage;
  requirements: Requirements;
  completeness: number;
  estimatedValue: number | null;
  priority: Brief["priority"];
  submittedAt: string | null;
  slaDueAt: string | null;
  nextActionAt: string | null;
  lastActivityAt: string;
  stageEnteredAt: string;
  declineReason?: string;
  lostNote?: string;
  closedAt?: string;
  source?: string;
};

function brief(seed: BriefSeed): Brief {
  const companyRec = Object.values(CO).includes(seed.companyId) ? seed.companyId : null;
  void companyRec;
  return {
    id: seed.id,
    reference: seed.reference,
    stage: seed.stage,
    commercialStage: STAGE_TO_COMMERCIAL[seed.stage],
    companyId: seed.companyId,
    contactId: seed.contactId,
    ownerId: seed.ownerId,
    campaignId: null,
    companyName: null,
    contactName: null,
    contactEmail: null,
    countryCode: null,
    ownerName: null,
    completenessScore: seed.completeness,
    requirements: seed.requirements,
    version: 1,
    source: seed.source ?? "Organic search",
    priority: seed.priority,
    estimatedValue: seed.estimatedValue,
    currency: "USD",
    declineReason: seed.declineReason ?? null,
    lostNote: seed.lostNote ?? null,
    firstResponseAt: seed.submittedAt,
    lastContactedAt: seed.lastActivityAt,
    nextActionAt: seed.nextActionAt,
    submittedAt: seed.submittedAt,
    slaDueAt: seed.slaDueAt,
    closedAt: seed.closedAt ?? null,
    stageEnteredAt: seed.stageEnteredAt,
    lastActivityAt: seed.lastActivityAt,
    createdAt: seed.submittedAt ?? seed.stageEnteredAt,
    updatedAt: seed.lastActivityAt,
  };
}

export function seedMemory(): MemorySeed {
  const demoBuyer = seedDemoBuyerRecords();
  const companies: Company[] = [
    company(CO.nordic, "Nordic Buyer AB", "SE", "nordic-buyer.example", "Apparel retail", STAFF.admin, "LinkedIn"),
    company(CO.hudson, "Hudson & Co", "US", "hudson-co.example", "Department store", STAFF.admin, "Referral"),
    company(CO.maison, "Maison Dubois", "FR", "maison-dubois.example", "Premium fashion", STAFF.admin, "Organic search"),
    company(CO.gulf, "Gulf Apparel LLC", "AE", "gulf-apparel.example", "Distributor", STAFF.admin, "Event"),
    company(CO.kiyomi, "Kiyomi Trading", "JP", "kiyomi-trading.example", "Trading house", STAFF.admin, "Referral"),
    company(CO.atlas, "Atlas Workwear", "GB", "atlas-workwear.example", "Workwear brand", STAFF.admin, "Outbound"),
    demoBuyer.company,
  ];

  const contacts: Contact[] = [
    contact(CT.anna, CO.nordic, "Anna Lind", "anna@nordic-buyer.example", "+46 8 555 0101", "Sourcing Manager", true),
    contact(CT.michael, CO.hudson, "Michael Reed", "michael@hudson-co.example", "+1 212 555 0144", "Buying Director", true),
    contact(CT.claire, CO.maison, "Claire Dubois", "claire@maison-dubois.example", "+33 1 55 55 0199", "Head of Product", true),
    contact(CT.omar, CO.gulf, "Omar Haddad", "omar@gulf-apparel.example", "+971 4 555 0122", "Category Manager", true),
    contact(CT.yuki, CO.kiyomi, "Yuki Tanaka", "yuki@kiyomi-trading.example", "+81 3 5555 0188", "Merchandiser", true),
    contact(CT.ben, CO.atlas, "Ben Carter", "ben@atlas-workwear.example", "+44 20 5555 0177", "Operations Lead", true),
    demoBuyer.contact,
  ];

  const briefs: Brief[] = [
    brief({
      id: "44444444-4444-4444-8444-444444444401",
      reference: "RX-2026-001001",
      companyId: CO.nordic,
      contactId: CT.anna,
      ownerId: null,
      stage: "SUBMITTED",
      requirements: {
        category: "KNITS",
        quantityBand: "1000_5000",
        destinationCountry: "SE",
        timeline: "URGENT",
        fabricSourcing: "REXYL",
        techPackReady: false,
        sampleRequired: true,
        notes: "Spring drop of heavyweight jersey polos. Needs a soft hand-feel and a 3-colour range.",
      },
      completeness: 66,
      estimatedValue: null,
      priority: "HIGH",
      submittedAt: hoursAgo(3),
      slaDueAt: inHours(5),
      nextActionAt: null,
      lastActivityAt: hoursAgo(3),
      stageEnteredAt: hoursAgo(3),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444402",
      reference: "RX-2026-001002",
      companyId: CO.hudson,
      contactId: CT.michael,
      ownerId: STAFF.admin,
      stage: "TRIAGE",
      requirements: {
        category: "WOVEN",
        quantityBand: "5000_10000",
        destinationCountry: "US",
        timeline: "STANDARD",
        fabricSourcing: "BUYER",
        techPackReady: true,
        sampleRequired: true,
        notes: "Cotton poplin shirts, two fits, existing tech pack from a previous factory.",
      },
      completeness: 91,
      estimatedValue: 88000,
      priority: "NORMAL",
      submittedAt: hoursAgo(7),
      slaDueAt: inHours(1),
      nextActionAt: inHours(1),
      lastActivityAt: hoursAgo(2),
      stageEnteredAt: hoursAgo(2),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444403",
      reference: "RX-2026-001003",
      companyId: CO.maison,
      contactId: CT.claire,
      ownerId: STAFF.admin,
      stage: "NEEDS_INFO",
      requirements: {
        category: "DENIM",
        quantityBand: "1000_5000",
        destinationCountry: "FR",
        timeline: "FLEXIBLE",
        fabricSourcing: "UNDECIDED",
        techPackReady: false,
        sampleRequired: true,
        notes: "Selvedge denim capsule. Wash standards and finish still being decided with their designer.",
      },
      completeness: 58,
      estimatedValue: 42000,
      priority: "HIGH",
      submittedAt: daysAgo(2),
      slaDueAt: hoursAgo(6),
      nextActionAt: hoursAgo(6),
      lastActivityAt: hoursAgo(20),
      stageEnteredAt: hoursAgo(20),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444404",
      reference: "RX-2026-001004",
      companyId: CO.gulf,
      contactId: CT.omar,
      ownerId: STAFF.admin,
      stage: "UNDER_REVIEW",
      requirements: {
        category: "SWEATERS",
        quantityBand: "10000_25000",
        destinationCountry: "AE",
        timeline: "STANDARD",
        fabricSourcing: "REXYL",
        techPackReady: true,
        sampleRequired: false,
        notes: "Winter sweater programme for a regional retail chain. 12 gauge, blend allowed.",
      },
      completeness: 92,
      estimatedValue: 156000,
      priority: "URGENT",
      submittedAt: daysAgo(1),
      slaDueAt: inHours(13),
      nextActionAt: inHours(13),
      lastActivityAt: hoursAgo(5),
      stageEnteredAt: hoursAgo(5),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444405",
      reference: "RX-2026-001005",
      companyId: CO.kiyomi,
      contactId: CT.yuki,
      ownerId: STAFF.admin,
      stage: "QUALIFIED",
      requirements: {
        category: "KNITS",
        quantityBand: "5000_10000",
        destinationCountry: "JP",
        timeline: "STANDARD",
        fabricSourcing: "BUYER",
        techPackReady: true,
        sampleRequired: true,
        notes: "Lightweight rib-knit tops. Sensitive to needle marks; previous supplier had rejection issues.",
      },
      completeness: 96,
      estimatedValue: 48000,
      priority: "NORMAL",
      submittedAt: daysAgo(6),
      slaDueAt: null,
      nextActionAt: inHours(20),
      lastActivityAt: hoursAgo(8),
      stageEnteredAt: daysAgo(2),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444406",
      reference: "RX-2026-001006",
      companyId: CO.atlas,
      contactId: CT.ben,
      ownerId: STAFF.admin,
      stage: "SAMPLING",
      requirements: {
        category: "WOVEN",
        quantityBand: "10000_25000",
        destinationCountry: "GB",
        timeline: "URGENT",
        fabricSourcing: "REXYL",
        techPackReady: true,
        sampleRequired: true,
        notes: "Durable work trousers with reinforced knees. Two fabric options requested.",
      },
      completeness: 100,
      estimatedValue: 72000,
      priority: "HIGH",
      submittedAt: daysAgo(12),
      slaDueAt: null,
      nextActionAt: inHours(30),
      lastActivityAt: hoursAgo(4),
      stageEnteredAt: daysAgo(3),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444407",
      reference: "RX-2026-001007",
      companyId: CO.nordic,
      contactId: CT.anna,
      ownerId: STAFF.admin,
      stage: "COSTING",
      requirements: {
        category: "SWEATERS",
        quantityBand: "1000_5000",
        destinationCountry: "SE",
        timeline: "FLEXIBLE",
        fabricSourcing: "REXYL",
        techPackReady: true,
        sampleRequired: true,
        notes: "Lambswool blend crew necks. Sample approved; waiting on final costing basis.",
      },
      completeness: 100,
      estimatedValue: 36000,
      priority: "NORMAL",
      submittedAt: daysAgo(20),
      slaDueAt: null,
      nextActionAt: inHours(48),
      lastActivityAt: hoursAgo(26),
      stageEnteredAt: daysAgo(4),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444408",
      reference: "RX-2026-001008",
      companyId: CO.hudson,
      contactId: CT.michael,
      ownerId: STAFF.admin,
      stage: "COMMITTED",
      requirements: {
        category: "DENIM",
        quantityBand: "10000_25000",
        destinationCountry: "US",
        timeline: "STANDARD",
        fabricSourcing: "BUYER",
        techPackReady: true,
        sampleRequired: false,
        notes: "Five-pocket denim programme. Terms accepted; production slot being confirmed.",
      },
      completeness: 100,
      estimatedValue: 120000,
      priority: "HIGH",
      submittedAt: daysAgo(30),
      slaDueAt: null,
      nextActionAt: inHours(16),
      lastActivityAt: daysAgo(1),
      stageEnteredAt: daysAgo(5),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444409",
      reference: "RX-2026-001009",
      companyId: CO.atlas,
      contactId: CT.ben,
      ownerId: STAFF.admin,
      stage: "IN_PRODUCTION",
      requirements: {
        category: "KNITS",
        quantityBand: "10000_25000",
        destinationCountry: "GB",
        timeline: "URGENT",
        fabricSourcing: "REXYL",
        techPackReady: true,
        sampleRequired: false,
        notes: "Heavyweight hoodies for a winter workwear range. Production started; QC checkpoint next week.",
      },
      completeness: 100,
      estimatedValue: 210000,
      priority: "URGENT",
      submittedAt: daysAgo(45),
      slaDueAt: null,
      nextActionAt: inHours(72),
      lastActivityAt: hoursAgo(12),
      stageEnteredAt: daysAgo(8),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444410",
      reference: "RX-2026-001010",
      companyId: CO.maison,
      contactId: CT.claire,
      ownerId: STAFF.admin,
      stage: "COMPLETED",
      requirements: {
        category: "WOVEN",
        quantityBand: "5000_10000",
        destinationCountry: "FR",
        timeline: "STANDARD",
        fabricSourcing: "BUYER",
        techPackReady: true,
        sampleRequired: false,
        notes: "Linen-blend overshirts. Shipped and documented; final QC passed.",
      },
      completeness: 100,
      estimatedValue: 64000,
      priority: "NORMAL",
      submittedAt: daysAgo(70),
      slaDueAt: null,
      nextActionAt: null,
      lastActivityAt: daysAgo(12),
      stageEnteredAt: daysAgo(12),
      closedAt: daysAgo(12),
    }),
    brief({
      id: "44444444-4444-4444-8444-444444444411",
      reference: "RX-2026-001011",
      companyId: CO.gulf,
      contactId: CT.omar,
      ownerId: STAFF.admin,
      stage: "DECLINED",
      requirements: {
        category: "DENIM",
        quantityBand: "UNDER_1000",
        destinationCountry: "AE",
        timeline: "URGENT",
        fabricSourcing: "REXYL",
        techPackReady: false,
        sampleRequired: true,
        notes: "Small trial run of 600 pairs with a two-week deadline.",
      },
      completeness: 80,
      estimatedValue: null,
      priority: "NORMAL",
      submittedAt: daysAgo(25),
      slaDueAt: null,
      nextActionAt: null,
      lastActivityAt: daysAgo(20),
      stageEnteredAt: daysAgo(20),
      declineReason: "QUANTITY_TOO_LOW",
      lostNote: "600 pairs is below a viable production run for this construction; invited them to revisit at 2,000+.",
      closedAt: daysAgo(20),
    }),
  ];

  /* ---------------------------------------------------------- stage events */

  const stageEvents: BriefEvent[] = [];
  const pushEvent = (briefId: string, from: Stage | null, to: Stage, at: string, actorType: BriefEvent["actorType"], reason: string, actorId: string | null = null) => {
    stageEvents.push({ id: randomUUID(), briefId, fromStage: from, toStage: to, actorType, actorId, actorName: actorId ? null : null, reason, createdAt: at });
  };

  for (const b of briefs) {
    if (b.stage === "DRAFT") continue;
    pushEvent(b.id, "DRAFT", "SUBMITTED", b.submittedAt ?? b.createdAt, "BUYER", "Buyer submitted the brief.");
    if (b.stage !== "SUBMITTED") {
      pushEvent(b.id, "SUBMITTED", "TRIAGE", b.submittedAt ?? b.createdAt, "SYSTEM", "Automatic completeness and spam assessment.");
    }
    if (!["SUBMITTED", "TRIAGE"].includes(b.stage)) {
      pushEvent(b.id, "TRIAGE", b.stage, b.stageEnteredAt, "STAFF", "Moved forward after review.", b.ownerId);
    }
  }

  /* -------------------------------------------------------------- messages */

  const messages: BriefMessage[] = [
    {
      id: randomUUID(),
      direction: "OUTBOUND",
      channel: "EMAIL",
      authorType: "SYSTEM",
      authorId: null,
      subject: "Brief received — RX-2026-001001",
      bodyText:
        "Hello Anna,\n\nThank you for your brief. Your reference is RX-2026-001001. A named coordinator will review it and reply in writing.\n\nRexyl Sourcing Desk",
      deliveryStatus: "DELIVERED",
      sentAt: hoursAgo(3),
      createdAt: hoursAgo(3),
    } as BriefMessage,
    {
      id: randomUUID(),
      direction: "INBOUND",
      channel: "PORTAL",
      authorType: "BUYER",
      authorId: null,
      subject: "Re: fabric options",
      bodyText: "We can share the tech pack by Thursday. The fabric needs to be GOTS-certified — can you confirm?",
      deliveryStatus: "DELIVERED",
      sentAt: hoursAgo(20),
      createdAt: hoursAgo(20),
    } as BriefMessage,
    {
      id: randomUUID(),
      direction: "OUTBOUND",
      channel: "EMAIL",
      authorType: "STAFF",
      authorId: STAFF.admin,
      subject: "Re: fabric options",
      bodyText:
        "Thanks Claire. We can only confirm certification once the fabric mill is selected and the brief is complete. I have added the wash standards to the open questions.",
      deliveryStatus: "DELIVERED",
      sentAt: hoursAgo(18),
      createdAt: hoursAgo(18),
    } as BriefMessage,
  ];
  // Attach messages to the right briefs (001001 and 001003).
  messages[0]!.briefId = "44444444-4444-4444-8444-444444444401" as never;
  messages[1]!.briefId = "44444444-4444-4444-8444-444444444403" as never;
  messages[2]!.briefId = "44444444-4444-4444-8444-444444444403" as never;

  /* ------------------------------------------------------------ activities */

  const activities: Activity[] = [
    { id: randomUUID(), type: "EMAIL", direction: "INBOUND", visibility: "TEAM", subject: "New brief", body: "Submitted the spring knitwear brief.", briefId: briefs[0]!.id, companyId: CO.nordic, contactId: CT.anna, occurredAt: hoursAgo(3), durationMinutes: null, ownerId: null, createdAt: hoursAgo(3) },
    { id: randomUUID(), type: "CALL", direction: "OUTBOUND", visibility: "TEAM", subject: "Tech pack walkthrough", body: "Confirmed the poplin weight and two-fit plan. Tech pack received.", briefId: briefs[1]!.id, companyId: CO.hudson, contactId: CT.michael, occurredAt: hoursAgo(5), durationMinutes: 25, ownerId: STAFF.admin, createdAt: hoursAgo(5) },
    { id: randomUUID(), type: "NOTE", direction: "INTERNAL", visibility: "TEAM", subject: "Wash standards pending", body: "Claire is waiting on their designer. Follow up Thursday if nothing arrives.", briefId: briefs[2]!.id, companyId: CO.maison, contactId: CT.claire, occurredAt: hoursAgo(18), durationMinutes: null, ownerId: STAFF.admin, createdAt: hoursAgo(18) },
    { id: randomUUID(), type: "MEETING", direction: "INTERNAL", visibility: "TEAM", subject: "Sweater capacity check", body: "Capacity exists for 18k units across the winter window; costing needs a revised BOM.", briefId: briefs[3]!.id, companyId: CO.gulf, contactId: CT.omar, occurredAt: hoursAgo(6), durationMinutes: 40, ownerId: STAFF.admin, createdAt: hoursAgo(6) },
    { id: randomUUID(), type: "SAMPLE", direction: "OUTBOUND", visibility: "TEAM", subject: "Sample set dispatched", body: "Two trouser samples sent by courier; tracking shared with Ben.", briefId: briefs[5]!.id, companyId: CO.atlas, contactId: CT.ben, occurredAt: hoursAgo(4), durationMinutes: null, ownerId: STAFF.admin, createdAt: hoursAgo(4) },
    { id: randomUUID(), type: "WHATSAPP", direction: "INBOUND", visibility: "TEAM", subject: "Production photo", body: "Factory sent a cutting-floor photo for the hoodie run.", briefId: briefs[8]!.id, companyId: CO.atlas, contactId: CT.ben, occurredAt: hoursAgo(12), durationMinutes: null, ownerId: STAFF.admin, createdAt: hoursAgo(12) },
    { id: randomUUID(), type: "EMAIL", direction: "OUTBOUND", visibility: "TEAM", subject: "Shipping documents", body: "Final QC report and shipping documents shared with Maison Dubois.", briefId: briefs[9]!.id, companyId: CO.maison, contactId: CT.claire, occurredAt: daysAgo(12), durationMinutes: null, ownerId: STAFF.admin, createdAt: daysAgo(12) },
  ];

  /* ----------------------------------------------------------------- tasks */

  const tasks: Task[] = [
    { id: randomUUID(), title: "Triage RX-2026-001001 and assign an owner", description: "New knitwear brief from Nordic Buyer AB.", status: "OPEN", priority: "HIGH", briefId: briefs[0]!.id, companyId: CO.nordic, contactId: CT.anna, assigneeId: STAFF.admin, dueAt: inHours(4), completedAt: null, createdAt: hoursAgo(3) },
    { id: randomUUID(), title: "Send revised costing basis", description: "Gulf Apparel needs the BOM revision before the capacity window closes.", status: "IN_PROGRESS", priority: "URGENT", briefId: briefs[3]!.id, companyId: CO.gulf, contactId: CT.omar, assigneeId: STAFF.admin, dueAt: hoursAgo(2), completedAt: null, createdAt: daysAgo(1) },
    { id: randomUUID(), title: "Chase wash standards from Maison Dubois", description: "Blocked on the buyer's designer.", status: "OPEN", priority: "HIGH", briefId: briefs[2]!.id, companyId: CO.maison, contactId: CT.claire, assigneeId: STAFF.admin, dueAt: inHours(20), completedAt: null, createdAt: hoursAgo(20) },
    { id: randomUUID(), title: "Confirm production slot for Hudson denim", description: "Terms accepted; slot confirmation is the next milestone.", status: "OPEN", priority: "NORMAL", briefId: briefs[7]!.id, companyId: CO.hudson, contactId: CT.michael, assigneeId: STAFF.admin, dueAt: inHours(16), completedAt: null, createdAt: daysAgo(2) },
    { id: randomUUID(), title: "Schedule QC checkpoint for Atlas hoodies", description: "Mid-production inspection next week.", status: "OPEN", priority: "HIGH", briefId: briefs[8]!.id, companyId: CO.atlas, contactId: CT.ben, assigneeId: STAFF.admin, dueAt: inHours(70), completedAt: null, createdAt: daysAgo(1) },
    { id: randomUUID(), title: "Review Q4 response-time report", description: "Monthly SLA review with the MD.", status: "OPEN", priority: "LOW", briefId: null, companyId: null, contactId: null, assigneeId: STAFF.admin, dueAt: daysAgo(1), completedAt: null, createdAt: daysAgo(7) },
  ];

  /* --------------------------------------------------------------- knowledge */

  const kbSources: KbSource[] = [
    {
      id: randomUUID(),
      slug: "about-rexyl",
      title: "About Rexyl Textile Limited",
      category: "company",
      body:
        "Rexyl Textile Limited is a Bangladesh-based apparel sourcing company working with international buyers, led by Managing Director Khairul Alam. Our office is at Road-12, House-39, Floor-4th, Block-K, Baridhara, Gulshan, Dhaka-1212, Bangladesh. Rexyl coordinates sourcing, costing, sampling and production follow-up; manufacturing partners produce the goods. Rexyl does not own the partner factories and does not share their names without authorisation. The team works Sunday to Thursday, 09:00 to 18:00 Bangladesh time.",
      version: 2,
      status: "APPROVED",
      approvedOn: "2026-12-01",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "categories",
      title: "Categories Rexyl sources",
      category: "categories",
      body:
        "Rexyl works across knits (polos, t-shirts, sweatshirts, hoodies, knit tops), woven (shirts, trousers, jackets, chinos, overshirts), denim (jeans, jackets and washes) and sweaters (flat knit, jacquard and blends). Workwear and uniforms are quoted only after Rexyl confirms capability for the specific construction; they are not a blanket offer. If a product does not fit a listed category, describe it in the sourcing brief and the team will confirm during qualification.",
      version: 2,
      status: "APPROVED",
      approvedOn: "2026-12-01",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "materials",
      title: "Imported fabrics and raw materials",
      category: "materials",
      body:
        "Where a requirement depends on fabric or raw material sourced from outside Bangladesh, Rexyl coordinates that alongside the manufacturing partner. Options, availability and cost depend on the buyer's specification and are confirmed after the brief is reviewed. Rexyl does not guarantee availability or a delivered price on the website.",
      version: 1,
      status: "APPROVED",
      approvedOn: "2026-12-01",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "markets",
      title: "Markets and time zones",
      category: "markets",
      body:
        "Rexyl regularly works with buyers in the United States, Nordic Europe and the Middle East. The Dhaka team overlaps with each region through scheduled calls and written updates, so a buyer always has a named contact and a response window. Response times are stated in Dhaka business hours, Sunday to Thursday.",
      version: 1,
      status: "APPROVED",
      approvedOn: "2026-12-01",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "after-submission",
      title: "What happens after you submit a brief",
      category: "process",
      body:
        "Every brief follows the same six-step standard. 1) Introduce: you share your details and receive a reference number and a named contact. 2) Define: you complete the guided brief and we ask only for what is missing. 3) Qualify: Rexyl records a written decision to proceed, request information, or decline with a reason; the timing is confirmed in the acknowledgment because response commitments are still being reviewed. 4) Sample and cost: the sampling plan and costing basis are agreed in writing. 5) Commit: order and terms are confirmed. 6) Follow through: production updates, QC checkpoints and shipping documents are shared at agreed points. The acknowledgment is sent as soon as the brief is submitted; a person then reviews the record.",
      version: 2,
      status: "APPROVED",
      approvedOn: "2026-12-10",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "contact",
      title: "Contacting the Rexyl team",
      category: "contact",
      body:
        "Email khairul@rexyl.net or info@rexyl.net, call +88 01713042328, or start a sourcing brief on this website. Our Dhaka office is at Road-12, House-39, Floor-4th, Block-K, Baridhara, Gulshan, Dhaka-1212, Bangladesh, staffed Sunday to Thursday, 09:00 to 18:00 Bangladesh time. For a specific requirement, the brief is the fastest route to a named human answer because it carries the details the team needs.",
      version: 2,
      status: "APPROVED",
      approvedOn: "2026-12-10",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "what-we-do-not-confirm-online",
      title: "What Rexyl does not confirm online",
      category: "faq",
      body:
        "Rexyl does not quote prices, confirm minimum order quantities, promise lead times, guarantee capacity, or claim certifications on this website. Those depend on the confirmed brief and the manufacturing partner, and are confirmed in writing by a named person after the requirement is understood. This is deliberate: an online number would be a guess, and a guess is worse than a clear next step.",
      version: 1,
      status: "APPROVED",
      approvedOn: "2026-12-01",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "dpp-readiness",
      title: "Digital Product Passports and Rexyl readiness",
      category: "insights",
      body:
        "Rexyl's Digital Product Passport readiness work is a six-area framework covering material, manufacturing, traceability, sustainability, circularity and product care. It is Rexyl's own framework for organizing batch-level product information, not an official EU-mandated data schema. Regulation (EU) 2024/1781 (ESPR) is in force, but textile-specific Digital Product Passport requirements depend on a delegated act that has not yet been adopted, so no textile-specific DPP deadline is fixed yet. Rexyl's current module can support batch records, product identifiers and a public batch view at /01/{GTIN}/10/{Lot} once an authorized staff member publishes it; missing fields are shown as unknown. This is general information, not legal advice, and not a declaration of conformity.",
      version: 1,
      status: "APPROVED",
      approvedOn: "2026-12-18",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "brief-and-next-steps",
      title: "Starting a sourcing brief and what follows",
      category: "process",
      body:
        "Start a sourcing brief on this website; it takes about four minutes. You receive an immediate reference number and a named Rexyl contact replies in writing. The six stages are Introduce, Define, Qualify, Sample and cost, Commit and Follow through. For pricing, MOQ, lead times, capacity or factory capability, the brief is the route to a written answer because those depend on the confirmed requirement and the manufacturing partner.",
      version: 1,
      status: "APPROVED",
      approvedOn: "2026-12-18",
      locale: "en",
    },
    {
      id: randomUUID(),
      slug: "why-rexyl",
      title: "Why buyers work with Rexyl",
      category: "company",
      body:
        "Rexyl gives every brief one named coordinator, keeps requirements, revisions, questions and written decisions traceable under the buyer's reference number, and separates verified sourcing facts from estimates. Rexyl does not publish MOQs, pricing or lead times as website guesses. Manufacturing partners produce the goods; Rexyl coordinates sourcing, sampling, costing and production follow-up without owning the partner factories or sharing their names without authorisation.",
      version: 1,
      status: "APPROVED",
      approvedOn: "2026-12-18",
      locale: "en",
    },
  ];

  for (const category of categoryDetails) {
    const safe = (text: string) =>
      text
        .replace(/\bcertification\b/gi, "documentation status")
        .replace(/\bcertified\b/gi, "documented")
        .replace(/\baudited\b/gi, "reviewed")
        .replace(/\bcompliant with\b/gi, "reviewed against");
    kbSources.push({
      id: randomUUID(),
      slug: `category-${category.slug}`,
      title: `${category.name} sourcing at Rexyl`,
      category: "categories",
      body: safe(
        [
          category.summary,
          category.intro,
          ...category.focus.map((item) => `${item.label}: ${item.value}`),
          `What Rexyl confirms in writing: ${category.confirmations.join("; ")}.`,
          `What to include in a ${category.name.toLowerCase()} brief: ${category.checklist.join("; ")}.`,
          `Sampling note: ${category.assessmentNotes}`,
          category.isCore
            ? `${category.name} is one of Rexyl's four core apparel categories.`
            : `${category.name} is an additional product enquiry reviewed against each brief.`,
        ].join(" "),
      ),
      version: 1,
      status: "APPROVED",
      approvedOn: "2026-12-18",
      locale: "en",
    });
  }

  const consents = briefs
    .filter((b) => b.submittedAt)
    .map((b) => ({ briefId: b.id, type: "PRIVACY", textVersion: "2026-01", granted: true, createdAt: b.submittedAt! }));

  const briefVersions = briefs
    .filter((b) => b.submittedAt)
    .map((b) => ({ briefId: b.id, version: 1, payload: b.requirements, completeness: b.completenessScore, createdByType: "BUYER", changeReason: "Submitted", createdAt: b.submittedAt! }));

  /* Fill display joins on the briefs we return. */
  for (const b of briefs) {
    const c = companies.find((x) => x.id === b.companyId);
    const p = contacts.find((x) => x.id === b.contactId);
    b.companyName = c?.name ?? null;
    b.contactName = p?.fullName ?? null;
    b.contactEmail = p?.email ?? null;
    b.countryCode = c?.countryCode ?? null;
  }

  return {
    staff: [
      staff(STAFF.md, "md@rexyl.net", "Khairul Alam", "MD", "ChangeMe!2026"),
      staff(STAFF.admin, "admin@rexyl.net", "Desk Admin", "ADMIN", "ChangeMe!2026"),
    ],
    customers: [demoBuyer.customer],
    customerMemberships: [demoBuyer.membership],
    companies,
    contacts,
    briefs,
    stageEvents,
    messages,
    activities,
    tasks,
    consents,
    briefVersions,
    kbSources,
    referenceSeq: 1011,
  };
}
