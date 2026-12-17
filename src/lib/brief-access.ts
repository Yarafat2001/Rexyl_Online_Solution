import { verifyBriefToken } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import type { Brief } from "@/lib/types";
import type { Repository } from "@/lib/repo";
import { STAGE_LABELS, WITHDRAWABLE_STAGES } from "@/domain/stages";

export type ResolvedBrief = { brief: Brief; repo: Repository };

/** Resolve a signed buyer token to a brief. Returns null for bad/expired tokens. */
export async function resolveBriefToken(token: string | undefined | null): Promise<ResolvedBrief | null> {
  if (!token) return null;
  const id = await verifyBriefToken(token);
  if (!id) return null;
  const repo = await getRepo();
  const brief = await repo.getBrief(id);
  return brief ? { brief, repo } : null;
}

/**
 * Buyer-safe projection of a brief.
 *
 * The status page is account-free and public to anyone holding the signed link,
 * so it must not leak internal notes, ownership, estimated value or decline
 * analysis. Everything here is either the buyer's own input or a status fact.
 */
export type BuyerBriefView = {
  reference: string;
  stage: Brief["stage"];
  stageLabel: string;
  submittedAt: string | null;
  slaDueAt: string | null;
  firstResponseAt: string | null;
  completenessScore: number;
  companyName: string | null;
  contactName: string | null;
  ownerName: string | null;
  requirements: Brief["requirements"];
  createdAt: string;
  closedAt: string | null;
  canWithdraw: boolean;
  canEdit: boolean;
};

/**
 * Explicit allow-list payload for the account-free brief wizard and status
 * endpoints. Never spread the internal Brief row into a buyer response.
 */
export type BuyerBriefPayload = BuyerBriefView & {
  id: string;
  contactEmail: string | null;
  countryCode: string | null;
};

export function buyerBriefPayload(brief: Brief): BuyerBriefPayload {
  return {
    ...buyerView(brief),
    id: brief.id,
    contactEmail: brief.contactEmail,
    countryCode: brief.countryCode,
  };
}

export function buyerView(brief: Brief): BuyerBriefView {
  return {
    reference: brief.reference,
    stage: brief.stage,
    stageLabel: STAGE_LABELS[brief.stage],
    submittedAt: brief.submittedAt,
    slaDueAt: brief.slaDueAt,
    firstResponseAt: brief.firstResponseAt,
    completenessScore: brief.completenessScore,
    companyName: brief.companyName,
    contactName: brief.contactName,
    ownerName: brief.ownerName,
    requirements: brief.requirements,
    createdAt: brief.createdAt,
    closedAt: brief.closedAt,
    canWithdraw: WITHDRAWABLE_STAGES.includes(brief.stage),
    canEdit: brief.stage === "DRAFT",
  };
}
