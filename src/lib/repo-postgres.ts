import postgres from "postgres";
import type {
  Activity,
  AnalyticsSummary,
  AuditLogEntry,
  Brief,
  BriefEvent,
  BriefFilter,
  BriefMessage,
  BriefVersion,
  Company,
  CompanySummary,
  Contact,
  DashboardStats,
  DeskQueueRow,
  KbSource,
  Notification,
  Paginated,
  PipelineRow,
  Priority,
  StaffUser,
  Task,
  TaskStatus,
} from "@/lib/types";
import type {
  IdempotencyRecord,
  KbMatch,
  NewActivity,
  NewBriefInput,
  NewTask,
  OutboxEvent,
  Repository,
  SessionRecord,
  TransitionExtras,
} from "@/lib/repo";
import { scoreBrief, type Requirements } from "@/domain/brief";
import {
  canTransition,
  SLA_BUSINESS_HOURS,
  SUBMIT_COMPLETENESS_THRESHOLD,
  TERMINAL_STAGES,
  type ActorType,
  type BriefContext,
  type Stage,
} from "@/domain/stages";
import { STAGE_TO_COMMERCIAL } from "@/domain/commercial";
import type { StaffRole } from "@/domain/permissions";
import { addBusinessHours, hoursRemaining, slaState } from "@/lib/sla";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type Tx = any;

const iso = (value: unknown): string | null => (value == null ? null : new Date(value as string).toISOString());
const isoRequired = (value: unknown): string => iso(value) ?? new Date().toISOString();
const num = (value: unknown): number | null => (value == null ? null : Number(value));
const numRequired = (value: unknown): number => (value == null ? 0 : Number(value));

function domainOf(website: string | undefined): string | null {
  if (!website) return null;
  try {
    const url = new URL(website.startsWith("http") ? website : `https://${website}`);
    return url.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

function mapStaff(row: Row): StaffUser {
  return {
    id: row.id,
    email: String(row.email),
    fullName: row.full_name,
    role: row.role as StaffRole,
    isActive: Boolean(row.is_active),
    mfaEnabled: Boolean(row.mfa_enabled),
  };
}

function mapBrief(row: Row): Brief {
  return {
    id: row.id,
    reference: row.reference,
    stage: row.stage as Stage,
    commercialStage: row.commercial_stage,
    companyId: row.company_id ?? null,
    contactId: row.contact_id ?? null,
    ownerId: row.owner_id ?? null,
    campaignId: row.campaign_id ?? null,
    companyName: row.company_name ?? null,
    contactName: row.contact_name ?? null,
    contactEmail: row.contact_email ?? null,
    countryCode: row.country_code ?? null,
    ownerName: row.owner_name ?? null,
    completenessScore: numRequired(row.completeness_score),
    requirements: (row.current_requirements ?? {}) as Requirements,
    version: numRequired(row.version),
    source: row.source ?? null,
    priority: row.priority as Priority,
    estimatedValue: num(row.estimated_value),
    currency: row.currency ?? "USD",
    declineReason: row.decline_reason ?? null,
    lostNote: row.lost_note ?? null,
    firstResponseAt: iso(row.first_response_at),
    lastContactedAt: iso(row.last_contacted_at),
    nextActionAt: iso(row.next_action_at),
    submittedAt: iso(row.submitted_at),
    slaDueAt: iso(row.sla_due_at),
    closedAt: iso(row.closed_at),
    stageEnteredAt: isoRequired(row.stage_entered_at),
    lastActivityAt: isoRequired(row.last_activity_at),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapCompanyBase(row: Row): Company {
  return {
    id: row.id,
    name: row.name,
    legalName: row.legal_name ?? null,
    countryCode: row.country_code,
    website: row.website ?? null,
    domain: row.domain ?? null,
    industry: row.industry ?? null,
    sizeBand: row.size_band ?? null,
    source: row.source ?? null,
    ownerId: row.owner_id ?? null,
    ownerName: row.owner_name ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

function mapCompany(row: Row): CompanySummary {
  const a = iso(row.last_activity_at);
  const b = iso(row.last_brief_activity_at);
  const lastActivityAt = [a, b].filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
  return {
    id: row.company_id,
    name: row.name,
    legalName: row.legal_name ?? null,
    countryCode: row.country_code,
    website: row.website ?? null,
    domain: row.domain ?? null,
    industry: row.industry ?? null,
    sizeBand: row.size_band ?? null,
    source: row.source ?? null,
    ownerId: row.owner_id ?? null,
    ownerName: row.owner_name ?? null,
    createdAt: isoRequired(row.created_at),
    contactCount: numRequired(row.contact_count),
    briefCount: numRequired(row.brief_count),
    qualifiedCount: numRequired(row.qualified_count),
    openPipelineValue: numRequired(row.open_pipeline_value),
    lastActivityAt,
  };
}

function mapContact(row: Row): Contact {
  return {
    id: row.id,
    companyId: row.company_id ?? null,
    companyName: row.company_name ?? null,
    fullName: row.full_name,
    email: String(row.email),
    phone: row.phone ?? null,
    roleTitle: row.role_title ?? null,
    isPrimary: Boolean(row.is_primary),
    ownerId: row.owner_id ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

export class PostgresRepository implements Repository {
  readonly kind = "postgres" as const;
  private sql: ReturnType<typeof postgres>;

  constructor(url: string) {
    this.sql = postgres(url, {
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
      // Works behind pgBouncer/Neon pooled connections; no session state.
      prepare: false,
      onnotice: () => {},
    });
  }

  async init(): Promise<void> {
    const rows = await this.sql`select to_regclass('public.briefs') is not null as ok`;
    if (!rows[0]?.ok) {
      throw new Error("Database schema is missing. Run `npm run db:migrate` before starting the app.");
    }
  }

  /* --------------------------------------------------------------- fragments */

  private get briefColumns() {
    return this.sql`
      b.id, b.reference, b.stage, b.commercial_stage, b.company_id, b.contact_id, b.owner_id, b.campaign_id,
      b.completeness_score, b.current_requirements, b.version, b.source, b.priority, b.estimated_value,
      b.currency, b.decline_reason, b.lost_note, b.first_response_at, b.last_contacted_at, b.next_action_at,
      b.submitted_at, b.sla_due_at, b.closed_at, b.stage_entered_at, b.last_activity_at, b.created_at, b.updated_at,
      co.name as company_name, co.country_code as country_code,
      ct.full_name as contact_name, ct.email as contact_email,
      su.full_name as owner_name
    `;
  }

  private get briefFrom() {
    return this.sql`
      from briefs b
      left join companies co on co.id = b.company_id
      left join contacts ct on ct.id = b.contact_id
      left join staff_users su on su.id = b.owner_id
    `;
  }

  /* ---------------------------------------------------------------- staff */

  async findStaffByEmail(email: string): Promise<StaffUser | null> {
    const rows = await this.sql`
      select * from staff_users
      where email = ${email} and deleted_at is null and is_active
      limit 1
    `;
    return rows[0] ? mapStaff(rows[0]) : null;
  }

  async getStaffCredentials(email: string): Promise<{ staff: StaffUser; passwordHash: string } | null> {
    const rows = await this.sql`
      select * from staff_users
      where email = ${email.trim().toLowerCase()} and deleted_at is null and is_active
      limit 1
    `;
    const row = rows[0];
    return row ? { staff: mapStaff(row), passwordHash: String(row.password_hash) } : null;
  }

  async getStaffPasswordHash(email: string): Promise<string | null> {
    const rows = await this.sql`
      select password_hash from staff_users
      where email = ${email} and deleted_at is null and is_active
      limit 1
    `;
    return (rows[0]?.password_hash as string | null) ?? null;
  }

  async getStaff(id: string): Promise<StaffUser | null> {
    const rows = await this.sql`
      select * from staff_users where id = ${id} and deleted_at is null and is_active limit 1
    `;
    return rows[0] ? mapStaff(rows[0]) : null;
  }

  async listStaff(): Promise<StaffUser[]> {
    const rows = await this.sql`
      select * from staff_users where deleted_at is null and is_active order by full_name
    `;
    return rows.map(mapStaff);
  }

  async listAllStaff(): Promise<StaffUser[]> {
    const rows = await this.sql`
      select * from staff_users where deleted_at is null order by full_name
    `;
    return rows.map(mapStaff);
  }

  async createStaff(input: { email: string; fullName: string; role: StaffRole; passwordHash: string }): Promise<StaffUser> {
    const rows = await this.sql`
      insert into staff_users (email, full_name, role, password_hash, password_updated_at)
      values (${input.email.trim().toLowerCase()}, ${input.fullName.trim()}, ${input.role}, ${input.passwordHash}, now())
      on conflict do nothing
      returning *
    `;
    if (rows[0]) return mapStaff(rows[0]);
    throw new Error("A staff account with that email already exists.");
  }

  async setStaffPasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.sql.begin(async (tx: Tx) => {
      const rows = await tx`
        update staff_users
        set password_hash = ${passwordHash}, password_updated_at = now()
        where id = ${id} and deleted_at is null
        returning id
      `;
      if (!rows[0]) throw new Error("Staff user not found.");
      await tx`update staff_sessions set revoked_at = now() where staff_user_id = ${id} and revoked_at is null`;
    });
  }

  async updateStaffUser(input: { id: string; actorId: string; role?: StaffRole; isActive?: boolean }): Promise<StaffUser> {
    if (input.id === input.actorId && input.isActive === false) {
      throw new Error("You cannot deactivate your own active session.");
    }
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from staff_users where id = ${input.id} and deleted_at is null limit 1`;
      if (!current[0]) throw new Error("Staff user not found.");
      const rows = await tx`
        update staff_users set
          role = coalesce(${input.role ?? null}, role),
          is_active = ${input.isActive === undefined ? tx`is_active` : input.isActive}
        where id = ${input.id}
        returning *
      `;
      if (input.isActive === false) {
        await tx`update staff_sessions set revoked_at = now() where staff_user_id = ${input.id} and revoked_at is null`;
      }
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('STAFF', ${input.actorId}, 'staff.updated', 'CAMPAIGN', ${input.id},
                ${tx.json({ role: current[0].role, isActive: current[0].is_active })},
                ${tx.json({ role: rows[0]!.role, isActive: rows[0]!.is_active })})
      `;
      return mapStaff(rows[0]!);
    });
  }

  async setStaffLogin(id: string): Promise<void> {
    await this.sql`update staff_users set last_login_at = now() where id = ${id}`;
  }

  async recordStaffLogin(input: { tokenHash: string; staffUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void> {
    const rows = await this.sql`
      with active_staff as (
        update staff_users
        set last_login_at = now()
        where id = ${input.staffUserId} and deleted_at is null and is_active
        returning id
      )
      insert into staff_sessions (staff_user_id, token_hash, expires_at, ip_hash, user_agent)
      select id, ${input.tokenHash}, ${input.expiresAt}, ${input.ipHash ?? null}, ${input.userAgent ?? null}
      from active_staff
      returning staff_user_id
    `;
    if (!rows[0]) throw new Error("Staff user is no longer active.");
  }

  async createSession(input: { tokenHash: string; staffUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void> {
    await this.sql`
      insert into staff_sessions (staff_user_id, token_hash, expires_at, ip_hash, user_agent)
      values (${input.staffUserId}, ${input.tokenHash}, ${input.expiresAt}, ${input.ipHash ?? null}, ${input.userAgent ?? null})
    `;
  }

  async getSession(tokenHash: string): Promise<{ session: SessionRecord; staff: StaffUser } | null> {
    const rows = await this.sql`
      select s.token_hash, s.staff_user_id, s.expires_at, s.revoked_at, u.*
      from staff_sessions s
      join staff_users u on u.id = s.staff_user_id
      where s.token_hash = ${tokenHash}
        and s.revoked_at is null
        and s.expires_at > now()
        and u.is_active
        and u.deleted_at is null
      limit 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      session: {
        tokenHash: row.token_hash,
        staffUserId: row.staff_user_id,
        expiresAt: isoRequired(row.expires_at),
        revokedAt: iso(row.revoked_at),
      },
      staff: mapStaff(row),
    };
  }

  async revokeSession(tokenHash: string): Promise<void> {
    await this.sql`update staff_sessions set revoked_at = now() where token_hash = ${tokenHash} and revoked_at is null`;
  }

  async revokeAllSessions(staffUserId: string): Promise<void> {
    await this.sql`update staff_sessions set revoked_at = now() where staff_user_id = ${staffUserId} and revoked_at is null`;
  }

  /* --------------------------------------------------------------- briefs */

  async createDraft(input: NewBriefInput): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const domain = domainOf(input.company.website);
      let company: Row | undefined;
      if (domain) {
        const found = await tx`
          select * from companies
          where domain = ${domain} and deleted_at is null and merged_into_id is null
          limit 1
        `;
        company = found[0];
      }
      if (!company) {
        const inserted = await tx`
          insert into companies (name, country_code, website, domain, source)
          values (${input.company.name.trim()}, ${(input.company.countryCode ?? "US").toUpperCase()},
                  ${input.company.website ?? null}, ${domain}, ${input.source ?? null})
          returning *
        `;
        company = inserted[0];
      }
      if (!company) throw new Error("Could not create the company record.");

      let contact: Row | undefined;
      const existingContact = await tx`
        select * from contacts
        where company_id = ${company.id} and email = ${input.contact.email}
          and deleted_at is null and merged_into_id is null
        limit 1
      `;
      contact = existingContact[0];
      if (!contact) {
        const hasPrimary = await tx`
          select 1 from contacts where company_id = ${company.id} and is_primary and deleted_at is null limit 1
        `;
        const inserted = await tx`
          insert into contacts (company_id, full_name, email, phone, role_title, is_primary, source)
          values (${company.id}, ${input.contact.fullName.trim()}, ${input.contact.email.trim()},
                  ${input.contact.phone ?? null}, ${input.contact.roleTitle ?? null},
                  ${hasPrimary.length === 0}, ${input.source ?? null})
          returning *
        `;
        contact = inserted[0];
      }
      if (!contact) throw new Error("Could not create the contact record.");

      const score = scoreBrief({
        requirements: input.requirements,
        company: { name: company.name, countryCode: company.country_code },
        contact: { fullName: contact.full_name, email: contact.email },
      });

      const inserted = await tx`
        insert into briefs (company_id, contact_id, stage, completeness_score, current_requirements, source, version)
        values (${company.id}, ${contact.id}, 'DRAFT', ${score}, ${tx.json(input.requirements)}, ${input.source ?? null}, 1)
        returning id
      `;
      const briefId = inserted[0]?.id as string;
      if (!briefId) throw new Error("Could not create the brief.");

      await tx`
        insert into brief_versions (brief_id, version, payload, completeness, created_by_type, change_reason)
        values (${briefId}, 1, ${tx.json(input.requirements)}, ${score}, 'BUYER', 'Draft created')
      `;
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${briefId}`;
      return mapBrief(rows[0]);
    });
  }

  async getBrief(id: string): Promise<Brief | null> {
    const rows = await this.sql`select ${this.briefColumns} ${this.briefFrom} where b.id = ${id} and b.deleted_at is null`;
    return rows[0] ? mapBrief(rows[0]) : null;
  }

  async getBriefByReference(reference: string): Promise<Brief | null> {
    const rows = await this.sql`select ${this.briefColumns} ${this.briefFrom} where lower(b.reference) = lower(${reference}) and b.deleted_at is null`;
    return rows[0] ? mapBrief(rows[0]) : null;
  }

  async updateDraft(id: string, patch: { requirements?: Requirements; company?: Partial<NewBriefInput["company"]>; contact?: Partial<NewBriefInput["contact"]>; completeness?: number }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from briefs where id = ${id} and deleted_at is null for update`;
      const brief = current[0];
      if (!brief) throw new Error("Brief not found.");
      if (brief.stage !== "DRAFT") throw new Error("Only a draft can be edited.");

      if (patch.company && brief.company_id) {
        const website = patch.company.website;
        await tx`
          update companies set
            name = coalesce(${patch.company.name ?? null}, name),
            website = ${website === undefined ? tx`website` : website},
            domain = ${website === undefined ? tx`domain` : domainOf(website)},
            country_code = coalesce(${patch.company.countryCode?.toUpperCase() ?? null}, country_code)
          where id = ${brief.company_id}
        `;
      }
      if (patch.contact && brief.contact_id) {
        await tx`
          update contacts set
            full_name = coalesce(${patch.contact.fullName ?? null}, full_name),
            email = coalesce(${patch.contact.email ?? null}, email),
            phone = ${patch.contact.phone === undefined ? tx`phone` : patch.contact.phone},
            role_title = ${patch.contact.roleTitle === undefined ? tx`role_title` : patch.contact.roleTitle}
          where id = ${brief.contact_id}
        `;
      }

      const requirements = patch.requirements ?? (brief.current_requirements as Requirements);
      const companyRow = (await tx`select * from companies where id = ${brief.company_id}`)[0];
      const contactRow = (await tx`select * from contacts where id = ${brief.contact_id}`)[0];
      const score = patch.completeness ?? scoreBrief({
        requirements,
        company: { name: companyRow?.name ?? null, countryCode: companyRow?.country_code ?? null },
        contact: { fullName: contactRow?.full_name ?? null, email: contactRow?.email ?? null },
      });
      const version = Number(brief.version) + 1;
      await tx`
        update briefs set
          current_requirements = ${tx.json(requirements)},
          completeness_score = ${score},
          version = ${version}
        where id = ${id}
      `;
      await tx`
        insert into brief_versions (brief_id, version, payload, completeness, created_by_type, change_reason)
        values (${id}, ${version}, ${tx.json(requirements)}, ${score}, 'BUYER', 'Draft saved')
      `;
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${id}`;
      return mapBrief(rows[0]);
    });
  }

  async updateBriefRequirements(input: {
    id: string;
    actorId: string;
    requirements: Requirements;
    changeReason: string;
  }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from briefs where id = ${input.id} and deleted_at is null for update`;
      const brief = current[0];
      if (!brief) throw new Error("Brief not found.");
      const companyRow = (await tx`select * from companies where id = ${brief.company_id}`)[0];
      const contactRow = (await tx`select * from contacts where id = ${brief.contact_id}`)[0];
      const score = scoreBrief({
        requirements: input.requirements,
        company: { name: companyRow?.name ?? null, countryCode: companyRow?.country_code ?? null },
        contact: { fullName: contactRow?.full_name ?? null, email: contactRow?.email ?? null },
      });
      const version = Number(brief.version) + 1;
      await tx`
        update briefs set
          current_requirements = ${tx.json(input.requirements)},
          completeness_score = ${score},
          version = ${version},
          last_activity_at = now()
        where id = ${input.id}
      `;
      await tx`
        insert into brief_versions (brief_id, version, payload, completeness, created_by_type, change_reason)
        values (${input.id}, ${version}, ${tx.json(input.requirements)}, ${score}, 'STAFF', ${input.changeReason})
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('STAFF', ${input.actorId}, 'brief.requirements_updated', 'BRIEF', ${input.id},
                ${tx.json(brief.current_requirements ?? {})},
                ${tx.json({ version, completeness: score, reason: input.changeReason })})
      `;
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${input.id}`;
      return mapBrief(rows[0]);
    });
  }

  async listBriefVersions(briefId: string): Promise<BriefVersion[]> {
    const rows = await this.sql`
      select brief_id, version, payload, completeness, created_by_type, change_reason, created_at
      from brief_versions
      where brief_id = ${briefId}
      order by version desc
    `;
    return rows.map((r) => ({
      briefId: r.brief_id,
      version: Number(r.version),
      payload: (r.payload ?? {}) as Requirements,
      completeness: numRequired(r.completeness),
      createdByType: r.created_by_type,
      changeReason: r.change_reason ?? null,
      createdAt: isoRequired(r.created_at),
    }));
  }

  async recordConsent(input: { briefId: string; type: "PRIVACY" | "MARKETING" | "DATA_TRANSFER"; textVersion: string; granted: boolean; ipHash?: string; userAgent?: string }): Promise<void> {
    await this.sql`
      insert into consents (brief_id, consent_type, text_version, granted, ip_hash, user_agent)
      values (${input.briefId}, ${input.type}, ${input.textVersion}, ${input.granted}, ${input.ipHash ?? null}, ${input.userAgent ?? null})
      on conflict (brief_id, consent_type, text_version) do nothing
    `;
  }

  async submitBrief(id: string, ctx: { ipHash?: string; userAgent?: string; token?: string }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from briefs where id = ${id} and deleted_at is null for update`;
      const brief = current[0];
      if (!brief) throw new Error("Brief not found.");
      if (brief.stage !== "DRAFT") throw new Error("This brief has already been submitted.");

      const consent = await tx`
        select 1 from consents where brief_id = ${id} and consent_type = 'PRIVACY' and granted limit 1
      `;
      if (consent.length === 0) throw new Error("Privacy consent is required before submitting.");

      const company = (await tx`select * from companies where id = ${brief.company_id}`)[0];
      const contact = (await tx`select * from contacts where id = ${brief.contact_id}`)[0];
      const requirements = brief.current_requirements as Requirements;
      const score = scoreBrief({
        requirements,
        company: { name: company?.name ?? null, countryCode: company?.country_code ?? null },
        contact: { fullName: contact?.full_name ?? null, email: contact?.email ?? null },
      });
      if (score < SUBMIT_COMPLETENESS_THRESHOLD) {
        throw new Error("Complete the core requirement fields before submitting.");
      }

      const submittedAt = new Date();
      const slaDueAt = addBusinessHours(submittedAt, SLA_BUSINESS_HOURS.SUBMITTED);
      await tx`
        update briefs set
          stage = 'SUBMITTED',
          completeness_score = ${score},
          submitted_at = ${submittedAt.toISOString()},
          sla_due_at = ${slaDueAt.toISOString()}
        where id = ${id}
      `;
      await tx`
        insert into stage_events (brief_id, from_stage, to_stage, actor_type, reason)
        values (${id}, 'DRAFT', 'SUBMITTED', 'BUYER', 'Buyer submitted the brief.')
      `;
      await tx`
        insert into audit_log (actor_type, action, entity_type, entity_id, after, ip_hash)
        values ('BUYER', 'brief.submitted', 'BRIEF', ${id}, ${tx.json({ stage: "SUBMITTED" })}, ${ctx.ipHash ?? null})
      `;

      const coordinator = (await tx`
        select id from staff_users
        where is_active and deleted_at is null
        order by case role when 'COORDINATOR' then 0 when 'LEAD' then 1 else 2 end, created_at
        limit 1
      `)[0];
      if (coordinator) {
        await tx`
          insert into notifications (staff_user_id, type, title, body, entity_type, entity_id, action_url, dedupe_key)
          values (${coordinator.id}, 'BRIEF_NEW', ${`New brief ${brief.reference}`},
                  ${`${contact?.full_name ?? "A buyer"} at ${company?.name ?? "a company"} submitted a requirement.`},
                  'BRIEF', ${id}, ${`/desk/briefs/${id}`}, ${`brief-new:${id}`})
          on conflict (staff_user_id, dedupe_key) do nothing
        `;
      }
      await tx`
        insert into outbox (event_type, aggregate_type, aggregate_id, payload, dedupe_key)
        values ('email.brief_acknowledgment', 'BRIEF', ${id},
                ${tx.json({ briefId: id, to: contact?.email ?? null, reference: brief.reference, token: ctx.token ?? null })},
                ${`ack:${id}`})
        on conflict (dedupe_key) do nothing
      `;

      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${id}`;
      return mapBrief(rows[0]);
    });
  }

  async listBriefs(filter: BriefFilter): Promise<Paginated<Brief>> {
    const conds = [this.sql`b.deleted_at is null`];
    if (filter.stage) conds.push(this.sql`b.stage = ${filter.stage}`);
    if (filter.commercialStage) conds.push(this.sql`b.commercial_stage = ${filter.commercialStage}`);
    if (filter.ownerId) conds.push(this.sql`b.owner_id = ${filter.ownerId}`);
    if (filter.unassigned) conds.push(this.sql`b.owner_id is null`);
    if (filter.search) {
      const q = `%${filter.search}%`;
      conds.push(this.sql`(b.reference ilike ${q} or co.name ilike ${q} or ct.full_name ilike ${q} or ct.email ilike ${q})`);
    }
    const where = conds.slice(1).reduce((acc, cond) => this.sql`${acc} and ${cond}`, conds[0]!);
    const limit = filter.limit ?? 50;
    const offset = filter.offset ?? 0;
    const rows = await this.sql`
      select ${this.briefColumns} ${this.briefFrom}
      where ${where}
      order by b.last_activity_at desc
      limit ${limit}
      offset ${offset}
    `;
    const countRows = await this.sql`
      select count(*)::int as total ${this.briefFrom} where ${where}
    `;
    return { items: rows.map(mapBrief), total: numRequired(countRows[0]?.total), offset, limit };
  }

  async deskQueue(limit = 60): Promise<DeskQueueRow[]> {
    const rows = await this.sql`
      select ${this.briefColumns} ${this.briefFrom}
      where b.deleted_at is null
        and b.stage not in ('COMPLETED', 'DECLINED', 'WITHDRAWN', 'ABANDONED', 'SPAM_REJECTED', 'ARCHIVED')
      order by b.last_activity_at desc
      limit ${limit}
    `;
    const queue: DeskQueueRow[] = rows.map((row) => {
      const brief = mapBrief(row);
      return { ...brief, slaState: slaState(brief.slaDueAt, brief.submittedAt), hoursRemaining: hoursRemaining(brief.slaDueAt) };
    });
    const order: Record<string, number> = { BREACHED: 0, AT_RISK: 1, ON_TRACK: 2, NONE: 3 };
    return queue.sort((a, b) => (order[a.slaState] ?? 9) - (order[b.slaState] ?? 9) || b.lastActivityAt.localeCompare(a.lastActivityAt));
  }

  async transitionBrief(input: { id: string; to: Stage; actorType: ActorType; actorId?: string; reason: string; extras?: TransitionExtras }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from briefs where id = ${input.id} and deleted_at is null for update`;
      const brief = current[0];
      if (!brief) throw new Error("Brief not found.");
      const consent = await tx`select 1 from consents where brief_id = ${input.id} and consent_type = 'PRIVACY' and granted limit 1`;
      const ctx: BriefContext = {
        completenessScore: Number(brief.completeness_score),
        ownerAssigned: Boolean(brief.owner_id),
        decisionRecorded: Boolean(input.extras?.decision),
        declineReason: input.extras?.declineReason,
        consentGranted: consent.length > 0,
        attachmentsClean: true,
        sampleApproved: Boolean(input.extras?.sampleApproved),
        termsAccepted: Boolean(input.extras?.termsAccepted),
        productionStarted: Boolean(input.extras?.productionStarted),
        reason: input.reason,
      };
      const result = canTransition(brief.stage as Stage, input.to, input.actorType, ctx);
      if (!result.allowed) throw new Error(result.message);

      const from = brief.stage as Stage;
      const nowIso = new Date().toISOString();
      const closed = TERMINAL_STAGES.includes(input.to);
      const slaDueAt =
        input.to === "NEEDS_INFO" ? addBusinessHours(nowIso, SLA_BUSINESS_HOURS.NEEDS_INFO).toISOString()
        : input.to === "UNDER_REVIEW" ? addBusinessHours(nowIso, SLA_BUSINESS_HOURS.UNDER_REVIEW).toISOString()
        : closed ? null
        : brief.sla_due_at;

      await tx`
        update briefs set
          stage = ${input.to},
          first_response_at = case when ${input.actorType === "staff"} and first_response_at is null then now() else first_response_at end,
          decline_reason = coalesce(${input.extras?.declineReason ?? null}, decline_reason),
          lost_note = coalesce(${input.extras?.declineReason ? input.reason : null}, lost_note),
          estimated_value = ${input.extras?.estimatedValue === undefined ? tx`estimated_value` : input.extras.estimatedValue},
          closed_at = ${closed ? nowIso : tx`closed_at`},
          sla_due_at = ${slaDueAt}
        where id = ${input.id}
      `;
      await tx`
        insert into stage_events (brief_id, from_stage, to_stage, actor_type, actor_id, reason)
        values (${input.id}, ${from}, ${input.to}, ${input.actorType.toUpperCase()}, ${input.actorId ?? null}, ${input.reason})
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values (${input.actorType.toUpperCase()}, ${input.actorId ?? null}, 'brief.transitioned', 'BRIEF', ${input.id},
                ${tx.json({ stage: from })}, ${tx.json({ stage: input.to, reason: input.reason })})
      `;
      if (input.to === "NEEDS_INFO") {
        await tx`
          insert into outbox (event_type, aggregate_type, aggregate_id, payload, dedupe_key)
          values ('email.brief_needs_info', 'BRIEF', ${input.id},
                  ${tx.json({
                    briefId: input.id,
                    to: (await tx`select email from contacts where id = ${brief.contact_id ?? null} limit 1`)[0]?.email ?? null,
                    reason: input.reason,
                  })},
                  ${`needs-info:${input.id}:${nowIso}`})
          on conflict (dedupe_key) do nothing
        `;
      }
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${input.id}`;
      return mapBrief(rows[0]);
    });
  }

  async assignBrief(input: { id: string; ownerId: string; actorId: string; reason: string }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select owner_id from briefs where id = ${input.id} and deleted_at is null for update`;
      if (!current[0]) throw new Error("Brief not found.");
      const from = current[0].owner_id as string | null;
      await tx`update briefs set owner_id = ${input.ownerId} where id = ${input.id}`;
      await tx`
        insert into ownership_events (brief_id, from_owner_id, to_owner_id, actor_id, reason)
        values (${input.id}, ${from}, ${input.ownerId}, ${input.actorId}, ${input.reason})
      `;
      await tx`
        insert into notifications (staff_user_id, type, title, body, entity_type, entity_id, action_url, dedupe_key)
        select ${input.ownerId}, 'BRIEF_ASSIGNED', 'Brief ' || b.reference || ' assigned to you', ${input.reason},
               'BRIEF', b.id, ${`/desk/briefs/${input.id}`}, ${`assigned:${input.id}:${input.ownerId}`}
        from briefs b where b.id = ${input.id}
        on conflict (staff_user_id, dedupe_key) do nothing
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('STAFF', ${input.actorId}, 'brief.assigned', 'BRIEF', ${input.id},
                ${tx.json({ ownerId: from })}, ${tx.json({ ownerId: input.ownerId, reason: input.reason })})
      `;
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${input.id}`;
      return mapBrief(rows[0]);
    });
  }

  async setNextAction(id: string, nextActionAt: string | null): Promise<void> {
    await this.sql`update briefs set next_action_at = ${nextActionAt} where id = ${id}`;
  }

  async listStageEvents(briefId: string): Promise<BriefEvent[]> {
    const rows = await this.sql`
      select e.*, u.full_name as actor_name
      from stage_events e
      left join staff_users u on u.id = e.actor_id
      where e.brief_id = ${briefId}
      order by e.created_at desc
    `;
    return rows.map((r) => ({
      id: r.id,
      fromStage: r.from_stage ?? null,
      toStage: r.to_stage,
      actorType: r.actor_type,
      actorId: r.actor_id ?? null,
      actorName: r.actor_name ?? null,
      reason: r.reason ?? null,
      createdAt: isoRequired(r.created_at),
    }));
  }

  async listMessages(briefId: string): Promise<BriefMessage[]> {
    const rows = await this.sql`
      select * from messages where brief_id = ${briefId} order by created_at asc
    `;
    return rows.map((r) => ({
      id: r.id,
      direction: r.direction,
      channel: r.channel,
      authorType: r.author_type,
      authorId: r.author_id ?? null,
      subject: r.subject ?? null,
      bodyText: r.body_text,
      deliveryStatus: r.delivery_status,
      sentAt: iso(r.sent_at),
      createdAt: isoRequired(r.created_at),
    }));
  }

  async addMessage(input: { briefId: string; direction: BriefMessage["direction"]; channel?: BriefMessage["channel"]; authorType: BriefMessage["authorType"]; authorId?: string; subject?: string; bodyText: string; deliveryStatus?: string }): Promise<BriefMessage> {
    return this.sql.begin(async (tx: Tx) => {
      const rows = await tx`
        insert into messages (brief_id, direction, channel, author_type, author_id, subject, body_text, delivery_status, sent_at)
        values (${input.briefId}, ${input.direction}, ${input.channel ?? "EMAIL"}, ${input.authorType},
                ${input.authorId ?? null}, ${input.subject ?? null}, ${input.bodyText},
                ${input.deliveryStatus ?? "QUEUED"}, ${input.deliveryStatus === "SENT" || input.deliveryStatus === "DELIVERED" ? new Date().toISOString() : null})
        returning *
      `;
      await tx`update briefs set last_contacted_at = now(), last_activity_at = now() where id = ${input.briefId}`;
      const r = rows[0]!;
      return {
        id: r.id,
        direction: r.direction,
        channel: r.channel,
        authorType: r.author_type,
        authorId: r.author_id ?? null,
        subject: r.subject ?? null,
        bodyText: r.body_text,
        deliveryStatus: r.delivery_status,
        sentAt: iso(r.sent_at),
        createdAt: isoRequired(r.created_at),
      };
    });
  }

  async markMessageStatus(id: string, status: "QUEUED" | "SENT" | "DELIVERED" | "FAILED"): Promise<void> {
    await this.sql`
      update messages set
        delivery_status = ${status},
        sent_at = case when ${status} in ('SENT', 'DELIVERED') then coalesce(sent_at, now()) else sent_at end
      where id = ${id}
    `;
  }

  async pipeline(): Promise<PipelineRow[]> {
    const rows = await this.sql`select * from v_pipeline_summary order by sort_order`;
    return rows.map((r) => ({
      code: r.code,
      label: r.label,
      sortOrder: numRequired(r.sort_order),
      probability: numRequired(r.probability),
      isWon: Boolean(r.is_won),
      isLost: Boolean(r.is_lost),
      isPipelineActive: Boolean(r.is_pipeline_active),
      briefCount: numRequired(r.brief_count),
      totalValue: numRequired(r.total_value),
      weightedValue: numRequired(r.weighted_value),
    }));
  }

  async dashboard(): Promise<DashboardStats> {
    const [open, week, sla, month, won, unassigned, tasks, weighted] = await Promise.all([
      this.sql`select count(*)::int as n from briefs where deleted_at is null and stage not in ('COMPLETED','DECLINED','WITHDRAWN','ABANDONED','SPAM_REJECTED','ARCHIVED')`,
      this.sql`select count(*)::int as n from briefs where deleted_at is null and submitted_at >= now() - interval '7 days'`,
      this.sql`select
        count(*) filter (where sla_state = 'AT_RISK')::int as at_risk,
        count(*) filter (where sla_state = 'BREACHED')::int as breached
        from v_brief_sla`,
      this.sql`select count(*)::int as n from briefs where deleted_at is null and stage in ('QUALIFIED','SAMPLING','COSTING','COMMITTED','IN_PRODUCTION') and stage_entered_at >= now() - interval '30 days'`,
      this.sql`select count(*)::int as n from briefs where deleted_at is null and stage = 'COMPLETED' and closed_at >= now() - interval '30 days'`,
      this.sql`select count(*)::int as n from briefs where deleted_at is null and owner_id is null and stage not in ('COMPLETED','DECLINED','WITHDRAWN','ABANDONED','SPAM_REJECTED','ARCHIVED')`,
      this.sql`select
        count(*) filter (where status in ('OPEN','IN_PROGRESS'))::int as open,
        count(*) filter (where status in ('OPEN','IN_PROGRESS') and due_at is not null and due_at < now())::int as overdue
        from tasks`,
      this.sql`select coalesce(sum(weighted_value), 0) as v from v_pipeline_summary`,
    ]);
    const openValue = await this.sql`
      select coalesce(sum(estimated_value), 0) as v from briefs
      where deleted_at is null and commercial_stage not in ('WON','LOST','DORMANT','ARCHIVED')
    `;
    return {
      openBriefs: numRequired(open[0]?.n),
      newThisWeek: numRequired(week[0]?.n),
      slaAtRisk: numRequired(sla[0]?.at_risk),
      slaBreached: numRequired(sla[0]?.breached),
      qualifiedThisMonth: numRequired(month[0]?.n),
      wonThisMonth: numRequired(won[0]?.n),
      openPipelineValue: numRequired(openValue[0]?.v),
      weightedPipelineValue: numRequired(weighted[0]?.v),
      unassigned: numRequired(unassigned[0]?.n),
      openTasks: numRequired(tasks[0]?.open),
      overdueTasks: numRequired(tasks[0]?.overdue),
    };
  }

  /* ------------------------------------------------------------ companies */

  async listCompanies(search?: string): Promise<CompanySummary[]> {
    const q = search ? `%${search}%` : null;
    const rows = q
      ? await this.sql`select * from v_company_360 where name ilike ${q} or domain ilike ${q} order by name`
      : await this.sql`select * from v_company_360 order by name`;
    return rows.map(mapCompany);
  }

  async getCompany(id: string): Promise<CompanySummary | null> {
    const rows = await this.sql`select * from v_company_360 where company_id = ${id}`;
    return rows[0] ? mapCompany(rows[0]) : null;
  }

  async createCompany(input: { name: string; countryCode: string; website?: string; industry?: string; ownerId?: string }): Promise<Company> {
    const domain = domainOf(input.website);
    if (domain) {
      const existing = await this.sql`
        select * from companies where domain = ${domain} and deleted_at is null and merged_into_id is null limit 1
      `;
      if (existing[0]) return mapCompanyBase(existing[0]);
    }
    const rows = await this.sql`
      insert into companies (name, country_code, website, domain, industry, source, owner_id)
      values (${input.name.trim()}, ${input.countryCode.toUpperCase()}, ${input.website ?? null},
              ${domain}, ${input.industry ?? null}, 'Manual', ${input.ownerId ?? null})
      returning *
    `;
    const row = rows[0];
    if (!row) throw new Error("Could not create the company record.");
    return mapCompanyBase(row);
  }

  async updateCompany(id: string, patch: Partial<{ name: string; website: string; industry: string; countryCode: string; ownerId: string | null }>): Promise<Company> {
    const rows = await this.sql`
      update companies set
        name = coalesce(${patch.name ?? null}, name),
        website = ${patch.website === undefined ? this.sql`website` : patch.website},
        domain = ${patch.website === undefined ? this.sql`domain` : domainOf(patch.website)},
        industry = ${patch.industry === undefined ? this.sql`industry` : patch.industry},
        country_code = coalesce(${patch.countryCode?.toUpperCase() ?? null}, country_code),
        owner_id = ${patch.ownerId === undefined ? this.sql`owner_id` : patch.ownerId}
      where id = ${id}
      returning *
    `;
    const row = rows[0];
    if (!row) throw new Error("Company not found.");
    return mapCompanyBase(row);
  }

  /* -------------------------------------------------------------- contacts */

  async listContacts(search?: string): Promise<Contact[]> {
    const q = search ? `%${search}%` : null;
    const rows = q
      ? await this.sql`
          select ct.*, co.name as company_name from contacts ct
          left join companies co on co.id = ct.company_id
          where ct.deleted_at is null and ct.merged_into_id is null
            and (ct.full_name ilike ${q} or ct.email ilike ${q} or co.name ilike ${q})
          order by ct.full_name
        `
      : await this.sql`
          select ct.*, co.name as company_name from contacts ct
          left join companies co on co.id = ct.company_id
          where ct.deleted_at is null and ct.merged_into_id is null
          order by ct.full_name
        `;
    return rows.map(mapContact);
  }

  async createContact(input: { companyId?: string; fullName: string; email: string; phone?: string; roleTitle?: string }): Promise<Contact> {
    const existing = await this.sql`
      select * from contacts
      where email = ${input.email} and company_id is not distinct from ${input.companyId ?? null}
        and deleted_at is null and merged_into_id is null
      limit 1
    `;
    if (existing[0]) return mapContact(existing[0]);
    const primary = input.companyId
      ? (await this.sql`select 1 from contacts where company_id = ${input.companyId} and is_primary and deleted_at is null limit 1`).length === 0
      : true;
    const rows = await this.sql`
      insert into contacts (company_id, full_name, email, phone, role_title, is_primary)
      values (${input.companyId ?? null}, ${input.fullName.trim()}, ${input.email.trim()},
              ${input.phone ?? null}, ${input.roleTitle ?? null}, ${primary})
      returning *
    `;
    if (!rows[0]) throw new Error("Could not create the contact record.");
    return mapContact(rows[0]);
  }

  async updateContact(
    id: string,
    patch: Partial<{ fullName: string; email: string; phone: string | null; roleTitle: string | null; isPrimary: boolean }>,
  ): Promise<Contact> {
    return this.sql.begin(async (tx: Tx) => {
      const existing = await tx`select * from contacts where id = ${id} and deleted_at is null limit 1`;
      const current = existing[0];
      if (!current) throw new Error("Contact not found.");
      if (patch.isPrimary && current.company_id) {
        await tx`update contacts set is_primary = false where company_id = ${current.company_id} and id <> ${id}`;
      }
      const rows = await tx`
        update contacts set
          full_name = coalesce(${patch.fullName ?? null}, full_name),
          email = coalesce(${patch.email ?? null}, email),
          phone = ${patch.phone === undefined ? tx`phone` : patch.phone},
          role_title = ${patch.roleTitle === undefined ? tx`role_title` : patch.roleTitle},
          is_primary = ${patch.isPrimary === undefined ? tx`is_primary` : patch.isPrimary}
        where id = ${id}
        returning *
      `;
      return mapContact(rows[0]!);
    });
  }

  /* ------------------------------------------------- activities and tasks */

  async listActivities(filter: { briefId?: string; companyId?: string; contactId?: string; limit?: number }): Promise<Activity[]> {
    const conds = [this.sql`true`];
    if (filter.briefId) conds.push(this.sql`a.brief_id = ${filter.briefId}`);
    if (filter.companyId) conds.push(this.sql`a.company_id = ${filter.companyId}`);
    if (filter.contactId) conds.push(this.sql`a.contact_id = ${filter.contactId}`);
    const where = conds.slice(1).reduce((acc, c) => this.sql`${acc} and ${c}`, conds[0]!);
    const rows = await this.sql`
      select a.*, u.full_name as owner_name
      from activities a left join staff_users u on u.id = a.owner_id
      where ${where}
      order by a.occurred_at desc
      limit ${filter.limit ?? 50}
    `;
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      direction: r.direction,
      visibility: r.visibility,
      subject: r.subject ?? null,
      body: r.body ?? null,
      briefId: r.brief_id ?? null,
      companyId: r.company_id ?? null,
      contactId: r.contact_id ?? null,
      occurredAt: isoRequired(r.occurred_at),
      durationMinutes: num(r.duration_minutes),
      ownerId: r.owner_id ?? null,
      ownerName: r.owner_name ?? null,
      createdAt: isoRequired(r.created_at),
    }));
  }

  async createActivity(input: NewActivity & { ownerId: string }): Promise<Activity> {
    const rows = await this.sql`
      insert into activities (type, direction, visibility, subject, body, brief_id, company_id, contact_id, occurred_at, duration_minutes, owner_id, created_by)
      values (${input.type}, ${input.direction ?? "INTERNAL"}, ${input.visibility ?? "TEAM"},
              ${input.subject ?? null}, ${input.body ?? null}, ${input.briefId ?? null}, ${input.companyId ?? null},
              ${input.contactId ?? null}, ${input.occurredAt ?? new Date().toISOString()},
              ${input.durationMinutes ?? null}, ${input.ownerId}, ${input.ownerId})
      returning *
    `;
    const r = rows[0]!;
    return {
      id: r.id, type: r.type, direction: r.direction, visibility: r.visibility,
      subject: r.subject ?? null, body: r.body ?? null, briefId: r.brief_id ?? null,
      companyId: r.company_id ?? null, contactId: r.contact_id ?? null,
      occurredAt: isoRequired(r.occurred_at), durationMinutes: num(r.duration_minutes),
      ownerId: r.owner_id ?? null, createdAt: isoRequired(r.created_at),
    };
  }

  async listTasks(filter: { assigneeId?: string; status?: TaskStatus; briefId?: string; companyId?: string; limit?: number }): Promise<Task[]> {
    const conds = [this.sql`true`];
    if (filter.assigneeId) conds.push(this.sql`t.assignee_id = ${filter.assigneeId}`);
    if (filter.status) conds.push(this.sql`t.status = ${filter.status}`);
    if (filter.briefId) conds.push(this.sql`t.brief_id = ${filter.briefId}`);
    if (filter.companyId) conds.push(this.sql`t.company_id = ${filter.companyId}`);
    const where = conds.slice(1).reduce((acc, c) => this.sql`${acc} and ${c}`, conds[0]!);
    const rows = await this.sql`
      select t.*, u.full_name as assignee_name, b.reference as brief_reference
      from tasks t
      left join staff_users u on u.id = t.assignee_id
      left join briefs b on b.id = t.brief_id
      where ${where}
      order by t.due_at asc nulls last
      limit ${filter.limit ?? 100}
    `;
    return rows.map((r) => ({
      id: r.id, title: r.title, description: r.description ?? null, status: r.status,
      priority: r.priority, briefId: r.brief_id ?? null, companyId: r.company_id ?? null,
      contactId: r.contact_id ?? null, assigneeId: r.assignee_id ?? null,
      assigneeName: r.assignee_name ?? null, briefReference: r.brief_reference ?? null,
      dueAt: iso(r.due_at), completedAt: iso(r.completed_at), createdAt: isoRequired(r.created_at),
    }));
  }

  async countOverdueTasks(assigneeId: string): Promise<number> {
    const rows = await this.sql`
      select count(*)::int as count
      from tasks
      where assignee_id = ${assigneeId}
        and status in ('OPEN', 'IN_PROGRESS')
        and due_at < now()
    `;
    return Number(rows[0]?.count ?? 0);
  }

  async createTask(input: NewTask & { createdBy: string }): Promise<Task> {
    const rows = await this.sql`
      insert into tasks (title, description, priority, brief_id, company_id, contact_id, assignee_id, created_by, due_at)
      values (${input.title}, ${input.description ?? null}, ${input.priority ?? "NORMAL"},
              ${input.briefId ?? null}, ${input.companyId ?? null}, ${input.contactId ?? null},
              ${input.assigneeId ?? input.createdBy}, ${input.createdBy}, ${input.dueAt ?? null})
      returning *
    `;
    const r = rows[0]!;
    return {
      id: r.id, title: r.title, description: r.description ?? null, status: r.status,
      priority: r.priority, briefId: r.brief_id ?? null, companyId: r.company_id ?? null,
      contactId: r.contact_id ?? null, assigneeId: r.assignee_id ?? null,
      dueAt: iso(r.due_at), completedAt: iso(r.completed_at), createdAt: isoRequired(r.created_at),
    };
  }

  async updateTask(id: string, patch: { status?: TaskStatus; assigneeId?: string | null; dueAt?: string | null; priority?: Priority }): Promise<Task> {
    const rows = await this.sql`
      update tasks set
        status = coalesce(${patch.status ?? null}, status),
        completed_at = case
          when ${patch.status ?? null} = 'DONE' then coalesce(completed_at, now())
          when ${patch.status ?? null} is null then completed_at
          else null
        end,
        assignee_id = ${patch.assigneeId === undefined ? this.sql`assignee_id` : patch.assigneeId},
        due_at = ${patch.dueAt === undefined ? this.sql`due_at` : patch.dueAt},
        priority = coalesce(${patch.priority ?? null}, priority)
      where id = ${id}
      returning *
    `;
    const r = rows[0];
    if (!r) throw new Error("Task not found.");
    return {
      id: r.id, title: r.title, description: r.description ?? null, status: r.status,
      priority: r.priority, briefId: r.brief_id ?? null, companyId: r.company_id ?? null,
      contactId: r.contact_id ?? null, assigneeId: r.assignee_id ?? null,
      dueAt: iso(r.due_at), completedAt: iso(r.completed_at), createdAt: isoRequired(r.created_at),
    };
  }

  /* ------------------------------------------------------------- knowledge */

  async listApprovedSources(): Promise<KbSource[]> {
    const rows = await this.sql`
      select * from kb_sources where status = 'APPROVED' order by category, title
    `;
    return rows.map((r) => ({
      id: r.id, slug: r.slug, title: r.title, category: r.category, body: r.body,
      version: Number(r.version), status: r.status, approvedOn: r.approved_on ? String(r.approved_on) : null, locale: r.locale,
    }));
  }

  async listAllKbSources(): Promise<KbSource[]> {
    const rows = await this.sql`
      select * from kb_sources order by category, slug, version desc
    `;
    return rows.map((r) => ({
      id: r.id, slug: r.slug, title: r.title, category: r.category, body: r.body,
      version: Number(r.version), status: r.status, approvedOn: r.approved_on ? String(r.approved_on) : null, locale: r.locale,
    }));
  }

  async saveKbSource(input: { id?: string; slug: string; title: string; category: string; body: string; status: KbSource["status"]; actorId: string }): Promise<KbSource> {
    const slug = input.slug.trim().toLowerCase();
    const approvedOn = input.status === "APPROVED" ? new Date().toISOString().slice(0, 10) : null;
    return this.sql.begin(async (tx: Tx) => {
      if (input.status === "APPROVED") {
        await tx`update kb_sources set status = 'RETIRED' where slug = ${slug} and status = 'APPROVED'`;
      }
      const verRows = await tx`select coalesce(max(version), 0)::int as mv from kb_sources where slug = ${slug}`;
      const nextVersion = numRequired(verRows[0]?.mv) + 1;
      const inserted = await tx`
        insert into kb_sources (slug, title, category, body, version, status, approved_by, approved_on, supersedes_id)
        values (
          ${slug},
          ${input.title.trim()},
          ${input.category},
          ${input.body.trim()},
          ${nextVersion},
          ${input.status},
          ${input.status === "APPROVED" ? input.actorId : null},
          ${approvedOn},
          ${input.id ?? null}
        )
        returning *
      `;
      const r = inserted[0]!;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, after)
        values ('STAFF', ${input.actorId}, 'kb.saved', 'KB_SOURCE', ${r.id},
                ${tx.json({ slug, status: input.status, version: nextVersion })})
      `;
      return {
        id: r.id, slug: r.slug, title: r.title, category: r.category, body: r.body,
        version: Number(r.version), status: r.status, approvedOn: r.approved_on ? String(r.approved_on) : null, locale: r.locale,
      };
    });
  }

  async searchKnowledge(query: string, limit: number): Promise<KbMatch[]> {
    const rows = await this.sql`
      with q as (select websearch_to_tsquery('english', ${query}) as query)
      select s.*,
             ts_rank(to_tsvector('english', s.title || ' ' || s.body), q.query) as rank,
             ts_headline('english', s.body, q.query, 'MaxWords=70, MinWords=25') as excerpt
      from kb_sources s, q
      where s.status = 'APPROVED'
        and to_tsvector('english', s.title || ' ' || s.body) @@ q.query
      order by rank desc
      limit ${limit}
    `;
    return rows.map((r) => ({
      source: {
        id: r.id, slug: r.slug, title: r.title, category: r.category, body: r.body,
        version: Number(r.version), status: r.status, approvedOn: r.approved_on ? String(r.approved_on) : null, locale: r.locale,
      },
      score: Math.min(1, Number(r.rank) * 2),
      excerpt: String(r.excerpt ?? "").replace(/<\/?b>/g, ""),
    }));
  }

  /* ------------------------------------------------------------- assistant */

  async createAssistantSession(input: { source: string; ipHash?: string }): Promise<{ id: string }> {
    const rows = await this.sql`
      insert into assistant_sessions (source, ip_hash) values (${input.source}, ${input.ipHash ?? null}) returning id
    `;
    return { id: rows[0]!.id as string };
  }

  async assistantSessionExists(id: string): Promise<boolean> {
    const rows = await this.sql`select 1 from assistant_sessions where id = ${id} limit 1`;
    return rows.length > 0;
  }

  async appendAssistantMessage(input: { sessionId: string; role: "USER" | "ASSISTANT" | "SYSTEM"; content: string; citations?: string[]; fallbackReason?: string | null; latencyMs?: number }): Promise<void> {
    const ids = input.citations ?? [];
    await this.sql`
      insert into assistant_messages (session_id, role, content, retrieved_chunk_ids, fallback_reason, latency_ms, prompt_version)
      values (${input.sessionId}, ${input.role}, ${input.content}, ${ids.length ? ids : null},
              ${input.fallbackReason ?? null}, ${input.latencyMs ?? null}, '2026-12-15.1')
    `;
  }

  async assistantMessages(sessionId: string): Promise<Array<{ role: string; content: string; createdAt: string }>> {
    const rows = await this.sql`
      select role, content, created_at from assistant_messages where session_id = ${sessionId} order by created_at
    `;
    return rows.map((r) => ({ role: r.role, content: r.content, createdAt: isoRequired(r.created_at) }));
  }

  async assistantFallbackRate(): Promise<number> {
    const rows = await this.sql`
      select
        count(*) filter (where role = 'ASSISTANT')::int as answers,
        count(*) filter (where role = 'ASSISTANT' and fallback_reason is not null)::int as fallbacks
      from assistant_messages
    `;
    const answers = numRequired(rows[0]?.answers);
    return answers === 0 ? 0 : numRequired(rows[0]?.fallbacks) / answers;
  }

  /* --------------------------------------------------------- notifications */

  async listNotifications(staffUserId: string, limit = 20): Promise<Notification[]> {
    const rows = await this.sql`
      select * from notifications where staff_user_id = ${staffUserId} order by created_at desc limit ${limit}
    `;
    return rows.map((r) => ({
      id: r.id, type: r.type, title: r.title, body: r.body ?? null,
      actionUrl: r.action_url ?? null, readAt: iso(r.read_at), createdAt: isoRequired(r.created_at),
    }));
  }

  async markNotificationRead(id: string, staffUserId: string): Promise<void> {
    await this.sql`update notifications set read_at = now() where id = ${id} and staff_user_id = ${staffUserId} and read_at is null`;
  }

  async createNotification(input: { staffUserId: string; type: string; title: string; body?: string; entityType?: string; entityId?: string; actionUrl?: string; dedupeKey: string }): Promise<void> {
    await this.sql`
      insert into notifications (staff_user_id, type, title, body, entity_type, entity_id, action_url, dedupe_key)
      values (${input.staffUserId}, ${input.type}, ${input.title}, ${input.body ?? null},
              ${input.entityType ?? null}, ${input.entityId ?? null}, ${input.actionUrl ?? null}, ${input.dedupeKey})
      on conflict (staff_user_id, dedupe_key) do nothing
    `;
  }

  /* --------------------------------------------------------------- outbox */

  async enqueue(input: { eventType: string; aggregateType?: string; aggregateId?: string; payload: Record<string, unknown>; dedupeKey: string }): Promise<void> {
    await this.sql`
      insert into outbox (event_type, aggregate_type, aggregate_id, payload, dedupe_key)
      values (${input.eventType}, ${input.aggregateType ?? null}, ${input.aggregateId ?? null},
              ${this.sql.json(input.payload as never)}, ${input.dedupeKey})
      on conflict (dedupe_key) do nothing
    `;
  }

  async claimOutbox(limit: number, workerId: string): Promise<OutboxEvent[]> {
    const rows = await this.sql`
      update outbox set
        status = 'PROCESSING',
        attempts = attempts + 1,
        locked_at = now(),
        locked_by = ${workerId}
      where id in (
        select id from outbox
        where status in ('PENDING', 'FAILED') and run_at <= now()
        order by run_at
        limit ${limit}
        for update skip locked
      )
      returning *
    `;
    return rows.map((r) => ({
      id: r.id, eventType: r.event_type, aggregateType: r.aggregate_type ?? null,
      aggregateId: r.aggregate_id ?? null, payload: r.payload ?? {},
      dedupeKey: r.dedupe_key, attempts: Number(r.attempts), maxAttempts: Number(r.max_attempts),
    }));
  }

  async completeOutbox(id: string): Promise<void> {
    await this.sql`update outbox set status = 'DONE', processed_at = now(), locked_at = null, locked_by = null where id = ${id}`;
  }

  async failOutbox(id: string, error: string): Promise<void> {
    await this.sql`
      update outbox set
        status = case when attempts >= max_attempts then 'DEAD'::outbox_status else 'FAILED'::outbox_status end,
        last_error = ${error.slice(0, 2000)},
        run_at = case when attempts >= max_attempts then run_at else now() + (least(300, power(2, attempts)::int) || ' seconds')::interval end,
        locked_at = null,
        locked_by = null
      where id = ${id}
    `;
  }

  /* ------------------------------------------------------- idempotency/audit */

  async getIdempotency(scope: string, key: string): Promise<IdempotencyRecord | null> {
    const rows = await this.sql`
      select * from idempotency_keys
      where scope = ${scope} and key = ${key} and expires_at > now()
      limit 1
    `;
    const r = rows[0];
    if (!r) return null;
    return {
      scope: r.scope, key: r.key, requestHash: r.request_hash,
      responseStatus: num(r.response_status), responseBody: r.response_body,
      expiresAt: isoRequired(r.expires_at),
    };
  }

  async putIdempotency(input: IdempotencyRecord): Promise<void> {
    await this.sql`
      insert into idempotency_keys (scope, key, request_hash, response_status, response_body, expires_at)
      values (${input.scope}, ${input.key}, ${input.requestHash}, ${input.responseStatus},
              ${input.responseBody == null ? null : this.sql.json(input.responseBody as never)}, ${input.expiresAt})
      on conflict (scope, key) do update set
        request_hash = excluded.request_hash,
        response_status = excluded.response_status,
        response_body = excluded.response_body,
        expires_at = excluded.expires_at
    `;
  }

  async audit(input: { actorType: ActorType; actorId?: string; action: string; entityType: string; entityId?: string; before?: unknown; after?: unknown; requestId?: string; ipHash?: string }): Promise<void> {
    const VALID_RECORD_TYPES = new Set(["COMPANY", "CONTACT", "BRIEF", "ACTIVITY", "TASK", "CAMPAIGN", "KB_SOURCE"]);
    const safeType = VALID_RECORD_TYPES.has(input.entityType) ? input.entityType : "CAMPAIGN";
    await this.sql`
      insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after, request_id, ip_hash)
      values (${input.actorType.toUpperCase()}, ${input.actorId ?? null}, ${input.action},
              ${safeType}, ${input.entityId ?? null},
              ${input.before == null ? null : this.sql.json(input.before as never)},
              ${input.after == null ? null : this.sql.json(input.after as never)},
              ${input.requestId ?? null}, ${input.ipHash ?? null})
    `;
  }

  async listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    const rows = await this.sql`
      select a.*, u.full_name as actor_name
      from audit_log a
      left join staff_users u on u.id = a.actor_id
      order by a.created_at desc
      limit ${limit}
    `;
    return rows.map((r) => ({
      id: String(r.id),
      actorType: String(r.actor_type),
      actorId: r.actor_id ?? null,
      actorName: r.actor_name ?? null,
      action: String(r.action),
      entityType: String(r.entity_type),
      entityId: r.entity_id ?? null,
      before: r.before ?? null,
      after: r.after ?? null,
      createdAt: isoRequired(r.created_at),
    }));
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    const [events, sessions, messages, submits] = await Promise.all([
      this.sql`
        select action, count(*)::int as n
        from audit_log
        where action like 'analytics.%'
        group by action
      `,
      this.sql`select count(*)::int as n from assistant_sessions`,
      this.sql`
        select
          count(*) filter (where role = 'USER')::int as questions,
          count(*) filter (where role = 'ASSISTANT')::int as answers,
          count(*) filter (where role = 'ASSISTANT' and fallback_reason is not null)::int as fallbacks
        from assistant_messages
      `,
      this.sql`select count(*)::int as n from briefs where deleted_at is null and submitted_at is not null`,
    ]);
    const counts = new Map<string, number>(events.map((row) => [String(row.action), numRequired(row.n)]));
    const answers = numRequired(messages[0]?.answers);
    const fallbacks = numRequired(messages[0]?.fallbacks);
    return {
      pageViews: counts.get("analytics.page_view") ?? 0,
      categoryViews: counts.get("analytics.product_category_view") ?? 0,
      formStarts: counts.get("analytics.inquiry_form_start") ?? 0,
      formSubmits: (counts.get("analytics.inquiry_form_submit") ?? 0) + numRequired(submits[0]?.n),
      assistantOpens: counts.get("analytics.ai_assistant_open") ?? 0,
      assistantSessions: numRequired(sessions[0]?.n),
      assistantQuestions: numRequired(messages[0]?.questions),
      assistantFallbackRate: answers === 0 ? 0 : fallbacks / answers,
    };
  }
}
