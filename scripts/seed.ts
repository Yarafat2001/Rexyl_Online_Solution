#!/usr/bin/env node
/**
 * Seed a PostgreSQL deployment with staff, accounts, briefs and approved
 * knowledge. Safe to re-run:
 *   • existing staff accounts are reused by email without changing credentials;
 *   • companies are upserted by their natural keys in the adapter;
 *   • demo briefs are only created when the database has no briefs at all;
 *   • knowledge sources are inserted per (slug, version) and never overwritten.
 *
 *   npm run db:seed
 *
 * Uses the same repository methods as the application, so it cannot drift from
 * the schema or the state machine. It is a development/demo seed, not a
 * production data migration.
 */

import path from "node:path";
import { loadEnvFile } from "node:process";
import type { Stage } from "../src/domain/stages";
import type { Requirements } from "../src/domain/brief";
import type { TransitionExtras } from "../src/lib/repo";
import type { StaffUser } from "../src/lib/types";
import { ensureSeedStaffAccount } from "../src/lib/seed-staff";
import { DEMO_BUYER } from "../src/lib/demo-accounts";

async function main(): Promise<void> {
for (const file of [".env.local", ".env"]) {
  try {
    loadEnvFile(path.resolve(process.cwd(), file));
  } catch {
    // Optional.
  }
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local or set it in the shell.");
  process.exit(1);
}

const { PostgresRepository } = await import("../src/lib/repo-postgres");
const { hashPassword } = await import("../src/lib/crypto");
const { seedMemory } = await import("../src/lib/seed-memory");
const postgres = (await import("postgres")).default;

const repo = new PostgresRepository(url);
await repo.init();

const password = process.env.SEED_STAFF_PASSWORD ?? "ChangeMe!2026";
const resetSeedStaffPasswords = process.env.RESET_SEED_STAFF_PASSWORDS === "true";
if (resetSeedStaffPasswords && (!process.env.SEED_STAFF_PASSWORD || password.length < 12)) {
  throw new Error("RESET_SEED_STAFF_PASSWORDS requires a SEED_STAFF_PASSWORD of at least 12 characters.");
}
const passwordHash = await hashPassword(password);

function log(message: string): void {
  console.log(`seed  ${message}`);
}

/* ------------------------------------------------------------------- staff */

const staffInput = [
  { email: "md@rexyl.net", fullName: "Rexyl Super Admin (MD/CEO)", role: "MD" as const },
  { email: "admin@rexyl.net", fullName: "Rexyl Admin", role: "ADMIN" as const },
];

const staff = new Map<string, StaffUser>();
for (const input of staffInput) {
  const user = await ensureSeedStaffAccount(
    repo,
    { ...input, passwordHash },
    { resetExistingPassword: resetSeedStaffPasswords },
  );
  staff.set(input.email, user);
  log(`staff ${user.email} (${user.role})`);
}
if (resetSeedStaffPasswords) log("passwords reset for seeded staff accounts; remove RESET_SEED_STAFF_PASSWORDS after this deployment");
const md = staff.get("md@rexyl.net");
const admin = staff.get("admin@rexyl.net");
if (!md || !admin) throw new Error("Staff bootstrap failed.");

/* --------------------------------------------------------------- companies */

type CompanySeed = {
  name: string;
  countryCode: string;
  website: string;
  industry: string;
  ownerId?: string;
};

const companySeeds: CompanySeed[] = [
  { name: "Nordic Buyer AB", countryCode: "SE", website: "nordic-buyer.example", industry: "Apparel retail", ownerId: admin.id },
  { name: "Hudson & Co", countryCode: "US", website: "hudson-co.example", industry: "Department store", ownerId: admin.id },
  { name: "Maison Dubois", countryCode: "FR", website: "maison-dubois.example", industry: "Premium fashion", ownerId: admin.id },
  { name: "Gulf Apparel LLC", countryCode: "AE", website: "gulf-apparel.example", industry: "Distributor", ownerId: admin.id },
  { name: "Kiyomi Trading", countryCode: "JP", website: "kiyomi-trading.example", industry: "Trading house", ownerId: admin.id },
  { name: "Atlas Workwear", countryCode: "GB", website: "atlas-workwear.example", industry: "Workwear brand", ownerId: admin.id },
  { name: DEMO_BUYER.companyName, countryCode: DEMO_BUYER.countryCode, website: DEMO_BUYER.domain, industry: DEMO_BUYER.industry, ownerId: admin.id },
];

const companies = new Map<string, { id: string; name: string; countryCode: string; website: string }>();
for (const seed of companySeeds) {
  const company = await repo.createCompany(seed);
  companies.set(seed.name, {
    id: company.id,
    name: company.name,
    countryCode: company.countryCode,
    website: company.website ?? seed.website,
  });
  log(`company ${company.name}`);
}

function company(name: string) {
  const record = companies.get(name);
  if (!record) throw new Error(`Unknown company ${name}.`);
  return record;
}

/* ----------------------------------------------------------------- contacts */

type ContactSeed = {
  companyName: string;
  fullName: string;
  email: string;
  phone: string;
  roleTitle: string;
};

const contactSeeds: ContactSeed[] = [
  { companyName: "Nordic Buyer AB", fullName: "Anna Lind", email: "anna@nordic-buyer.example", phone: "+46 8 555 0101", roleTitle: "Sourcing Manager" },
  { companyName: "Hudson & Co", fullName: "Michael Reed", email: "michael@hudson-co.example", phone: "+1 212 555 0144", roleTitle: "Buying Director" },
  { companyName: "Maison Dubois", fullName: "Claire Dubois", email: "claire@maison-dubois.example", phone: "+33 1 55 55 0199", roleTitle: "Head of Product" },
  { companyName: "Gulf Apparel LLC", fullName: "Omar Haddad", email: "omar@gulf-apparel.example", phone: "+971 4 555 0122", roleTitle: "Category Manager" },
  { companyName: "Kiyomi Trading", fullName: "Yuki Tanaka", email: "yuki@kiyomi-trading.example", phone: "+81 3 5555 0188", roleTitle: "Merchandiser" },
  { companyName: "Atlas Workwear", fullName: "Ben Carter", email: "ben@atlas-workwear.example", phone: "+44 20 5555 0177", roleTitle: "Operations Lead" },
  {
    companyName: DEMO_BUYER.companyName,
    fullName: DEMO_BUYER.fullName,
    email: DEMO_BUYER.email,
    phone: DEMO_BUYER.phone,
    roleTitle: DEMO_BUYER.roleTitle,
  },
];

for (const seed of contactSeeds) {
  const companyRecord = company(seed.companyName);
  await repo.createContact({
    companyId: companyRecord.id,
    fullName: seed.fullName,
    email: seed.email,
    phone: seed.phone,
    roleTitle: seed.roleTitle,
  });
}
log(`${contactSeeds.length} contacts`);

/* ------------------------------------------------------------- buyer account */

const demoBuyerCompany = company(DEMO_BUYER.companyName);
const demoBuyerEnrollment = await repo.ensureCustomerForInquiry({
  email: DEMO_BUYER.email,
  fullName: DEMO_BUYER.fullName,
  phone: DEMO_BUYER.phone,
  roleTitle: DEMO_BUYER.roleTitle,
  companyId: demoBuyerCompany.id,
  status: "APPROVED",
});
await repo.setCustomerStatus({
  customerUserId: demoBuyerEnrollment.customer.id,
  status: "APPROVED",
  approvedByStaffId: md.id,
});
await repo.addCustomerMembership({
  customerUserId: demoBuyerEnrollment.customer.id,
  companyId: demoBuyerCompany.id,
  role: "COMPANY_ADMIN",
});
await repo.setCustomerPasswordHash(
  demoBuyerEnrollment.customer.id,
  await hashPassword(DEMO_BUYER.password),
);
log(`buyer ${DEMO_BUYER.email} (${DEMO_BUYER.companyName})`);

/* -------------------------------------------------------------------- briefs */

const requirements = (patch: Requirements): Requirements => ({
  category: "KNITS",
  quantityBand: "1000_5000",
  destinationCountry: "SE",
  timeline: "STANDARD",
  fabricSourcing: "REXYL",
  techPackReady: false,
  sampleRequired: true,
  notes: "Demo requirement seeded for the Rexyl desk. Replace with a real buyer brief.",
  ...patch,
});

type Step = { to: Stage; reason: string; extras?: TransitionExtras };

type BriefSeed = {
  companyName: string;
  contactEmail: string;
  ownerId: string | null;
  requirements: Requirements;
  source: string;
  steps: Step[];
};

const briefSeeds: BriefSeed[] = [
  {
    companyName: "Nordic Buyer AB",
    contactEmail: "anna@nordic-buyer.example",
    ownerId: null,
    source: "Organic search",
    requirements: requirements({
      category: "KNITS",
      quantityBand: "1000_5000",
      destinationCountry: "SE",
      timeline: "URGENT",
      fabricSourcing: "REXYL",
      techPackReady: false,
      notes: "Spring drop of heavyweight jersey polos. Needs a soft hand-feel and a three-colour range.",
    }),
    steps: [],
  },
  {
    companyName: "Hudson & Co",
    contactEmail: "michael@hudson-co.example",
    ownerId: admin.id,
    source: "Referral",
    requirements: requirements({
      category: "WOVEN",
      quantityBand: "5000_10000",
      destinationCountry: "US",
      timeline: "STANDARD",
      fabricSourcing: "BUYER",
      techPackReady: true,
      notes: "Cotton poplin shirts, two fits, existing tech pack from a previous factory.",
    }),
    steps: [
      { to: "TRIAGE", reason: "Completeness check passed." },
      { to: "UNDER_REVIEW", reason: "Owner assigned; queued for qualification." },
    ],
  },
  {
    companyName: "Maison Dubois",
    contactEmail: "claire@maison-dubois.example",
    ownerId: admin.id,
    source: "Organic search",
    requirements: requirements({
      category: "DENIM",
      quantityBand: "1000_5000",
      destinationCountry: "FR",
      timeline: "FLEXIBLE",
      fabricSourcing: "UNDECIDED",
      techPackReady: false,
      notes: "Selvedge denim capsule. Wash standards and finish still being decided with their designer.",
    }),
    steps: [
      { to: "TRIAGE", reason: "Completeness check passed." },
      { to: "NEEDS_INFO", reason: "Wash standard, finish and fabric route are still open. Specific questions sent to the buyer." },
    ],
  },
  {
    companyName: "Gulf Apparel LLC",
    contactEmail: "omar@gulf-apparel.example",
    ownerId: admin.id,
    source: "Event",
    requirements: requirements({
      category: "SWEATERS",
      quantityBand: "10000_25000",
      destinationCountry: "AE",
      timeline: "STANDARD",
      fabricSourcing: "REXYL",
      techPackReady: true,
      sampleRequired: false,
      notes: "Winter sweater programme for a regional retail chain. 12 gauge, blend allowed.",
    }),
    steps: [
      { to: "TRIAGE", reason: "Completeness check passed." },
      { to: "UNDER_REVIEW", reason: "Owner assigned; queued for qualification." },
      { to: "QUALIFIED", reason: "Capability and capacity confirmed with a partner; proceeding to sampling plan.", extras: { decision: "PROCEED", estimatedValue: 156000 } },
    ],
  },
  {
    companyName: "Kiyomi Trading",
    contactEmail: "yuki@kiyomi-trading.example",
    ownerId: admin.id,
    source: "Referral",
    requirements: requirements({
      category: "KNITS",
      quantityBand: "5000_10000",
      destinationCountry: "JP",
      timeline: "STANDARD",
      fabricSourcing: "BUYER",
      techPackReady: true,
      notes: "Lightweight rib-knit tops. Sensitive to needle marks; previous supplier had rejection issues.",
    }),
    steps: [
      { to: "TRIAGE", reason: "Completeness check passed." },
      { to: "UNDER_REVIEW", reason: "Owner assigned; queued for qualification." },
      { to: "QUALIFIED", reason: "Proceeding with a sampling plan.", extras: { decision: "PROCEED", estimatedValue: 48000 } },
      { to: "SAMPLING", reason: "Sampling plan and two fabric options agreed in writing." },
      { to: "COSTING", reason: "Buyer approved the second sample.", extras: { sampleApproved: true } },
    ],
  },
  {
    companyName: "Atlas Workwear",
    contactEmail: "ben@atlas-workwear.example",
    ownerId: admin.id,
    source: "Outbound",
    requirements: requirements({
      category: "WOVEN",
      quantityBand: "10000_25000",
      destinationCountry: "GB",
      timeline: "URGENT",
      fabricSourcing: "REXYL",
      techPackReady: true,
      notes: "Durable work trousers with reinforced knees. Two fabric options requested.",
    }),
    steps: [
      { to: "TRIAGE", reason: "Completeness check passed." },
      { to: "UNDER_REVIEW", reason: "Owner assigned; queued for qualification." },
      { to: "QUALIFIED", reason: "Capability confirmed; buyer accepted the sampling plan.", extras: { decision: "PROCEED", estimatedValue: 72000 } },
      { to: "SAMPLING", reason: "Sampling plan agreed in writing." },
      { to: "COSTING", reason: "Sample approved by the buyer.", extras: { sampleApproved: true } },
      { to: "COMMITTED", reason: "Terms accepted and recorded.", extras: { termsAccepted: true } },
      { to: "IN_PRODUCTION", reason: "Production started at the partner factory.", extras: { productionStarted: true } },
    ],
  },
  {
    companyName: "Hudson & Co",
    contactEmail: "michael@hudson-co.example",
    ownerId: admin.id,
    source: "Referral",
    requirements: requirements({
      category: "DENIM",
      quantityBand: "UNDER_1000",
      destinationCountry: "US",
      timeline: "URGENT",
      fabricSourcing: "REXYL",
      techPackReady: false,
      notes: "Small trial run of 600 pairs with a two-week deadline.",
    }),
    steps: [
      { to: "TRIAGE", reason: "Completeness check passed." },
      { to: "UNDER_REVIEW", reason: "Owner assigned; queued for qualification." },
      {
        to: "DECLINED",
        reason: "600 pairs is below a viable production run for this construction. Buyer invited to revisit at 2,000+.",
        extras: { decision: "DECLINE", declineReason: "QUANTITY_TOO_LOW" },
      },
    ],
  },
];

const existing = await repo.listBriefs({ limit: 1 });
if (existing.total > 0) {
  log(`briefs already present (${existing.total}); skipping demo briefs and their activity`);
} else {
  for (const seed of briefSeeds) {
    const companyRecord = company(seed.companyName);
    const contactSeed = contactSeeds.find((candidate) => candidate.email === seed.contactEmail);
    if (!contactSeed) throw new Error(`Unknown contact ${seed.contactEmail}.`);

    const draft = await repo.createDraft({
      company: {
        name: companyRecord.name,
        countryCode: companyRecord.countryCode,
        website: companyRecord.website,
      },
      contact: {
        fullName: contactSeed.fullName,
        email: contactSeed.email,
        phone: contactSeed.phone,
        roleTitle: contactSeed.roleTitle,
      },
      requirements: seed.requirements,
      source: seed.source,
    });

    if (seed.ownerId) {
      await repo.assignBrief({
        id: draft.id,
        ownerId: seed.ownerId,
        actorId: md.id,
        reason: "Seed: named owner for the demo record.",
      });
    }

    await repo.recordConsent({
      briefId: draft.id,
      type: "PRIVACY",
      textVersion: "2026-01",
      granted: true,
    });

    let current = await repo.submitBrief(draft.id, {});
    for (const step of seed.steps) {
      current = await repo.transitionBrief({
        id: current.id,
        to: step.to,
        actorType: "staff",
        actorId: seed.ownerId ?? admin.id,
        reason: step.reason,
        extras: step.extras,
      });
    }

    await repo.createActivity({
      type: "NOTE",
      direction: "INTERNAL",
      visibility: "TEAM",
      subject: "Demo record seeded",
      body: `Seeded at stage ${current.stage}. Replace this note with a real interaction.`,
      briefId: current.id,
      companyId: current.companyId ?? undefined,
      contactId: current.contactId ?? undefined,
      ownerId: seed.ownerId ?? admin.id,
    });

    if (seed.ownerId && current.stage !== "DECLINED" && current.stage !== "COMPLETED") {
      await repo.createTask({
        title: `Follow up ${current.reference}`,
        description: "Demo task created by the seed script.",
        priority: "NORMAL",
        briefId: current.id,
        companyId: current.companyId ?? undefined,
        assigneeId: seed.ownerId,
        dueAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
        createdBy: md.id,
      });
    }

    log(`brief ${current.reference} → ${current.stage}`);
  }
}

/* ---------------------------------------------------------------- knowledge */

const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
try {
  const sources = seedMemory().kbSources;
  for (const source of sources) {
    await sql`
      insert into kb_sources (slug, title, category, body, version, status, locale, approved_by, approved_on, effective_from)
      values (${source.slug}, ${source.title}, ${source.category}, ${source.body}, ${source.version}, 'APPROVED',
              ${source.locale}, ${md.id}, ${source.approvedOn ?? new Date().toISOString().slice(0, 10)},
              ${source.approvedOn ?? new Date().toISOString().slice(0, 10)})
      on conflict (slug, version) do nothing
    `;
  }
  log(`${sources.length} approved knowledge sources`);

  const { seedSouthWestCataloguePg } = await import("./seed-southwest-catalog");
  const catSeed = await seedSouthWestCataloguePg(sql, { force: false });
  log(
    catSeed.skipped
      ? `catalogue up to date (${catSeed.groups} groups, ${catSeed.categories} categories, ${catSeed.products} products, ${catSeed.variants} variants)`
      : `catalogue reconciled (${catSeed.groups} groups, ${catSeed.categories} categories, ${catSeed.products} products, ${catSeed.variants} variants; added ${catSeed.addedProducts ?? 0} products, removed ${catSeed.removedDuplicates ?? 0} duplicate copies, merged ${catSeed.mergedCategoryMemberships ?? 0} category memberships, added ${catSeed.addedCategories ?? 0} categories, ${catSeed.updatedFilters ?? 0} filter updates)`,
  );
} finally {
  await sql.end({ timeout: 5 });
}

log(
  `complete. Staff: sign in with admin@rexyl.net using the configured SEED_STAFF_PASSWORD. Buyer portal test: ${DEMO_BUYER.email} / ${DEMO_BUYER.password} (${DEMO_BUYER.companyName}).`,
);
process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
