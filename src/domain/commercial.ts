/**
 * Commercial pipeline — a projection of the brief state machine.
 *
 * The database owns this projection (`brief_stage_map` + trigger). This module
 * mirrors it so the desk can render and forecast without a round trip, and so
 * tests can assert parity. Never write `commercial_stage` from application code.
 */

import type { Stage } from "./stages";

export const COMMERCIAL_STAGES = [
  "NEW",
  "QUALIFYING",
  "QUALIFIED",
  "SAMPLING",
  "COSTING",
  "COMMITTED",
  "PRODUCTION",
  "WON",
  "LOST",
  "DORMANT",
  "ARCHIVED",
] as const;

export type CommercialStage = (typeof COMMERCIAL_STAGES)[number];

export const STAGE_TO_COMMERCIAL: Readonly<Record<Stage, CommercialStage>> = {
  DRAFT: "NEW",
  SUBMITTED: "NEW",
  TRIAGE: "NEW",
  NEEDS_INFO: "QUALIFYING",
  UNDER_REVIEW: "QUALIFYING",
  QUALIFIED: "QUALIFIED",
  SAMPLING: "SAMPLING",
  COSTING: "COSTING",
  COMMITTED: "COMMITTED",
  IN_PRODUCTION: "PRODUCTION",
  COMPLETED: "WON",
  DECLINED: "LOST",
  WITHDRAWN: "LOST",
  SPAM_REJECTED: "LOST",
  ABANDONED: "DORMANT",
  ARCHIVED: "ARCHIVED",
};

export type PipelineMeta = {
  label: string;
  probability: number;
  isWon: boolean;
  isLost: boolean;
  active: boolean;
};

export const PIPELINE_META: Readonly<Record<CommercialStage, PipelineMeta>> = {
  NEW: { label: "New", probability: 10, isWon: false, isLost: false, active: true },
  QUALIFYING: { label: "Qualifying", probability: 30, isWon: false, isLost: false, active: true },
  QUALIFIED: { label: "Qualified", probability: 50, isWon: false, isLost: false, active: true },
  SAMPLING: { label: "Sampling", probability: 65, isWon: false, isLost: false, active: true },
  COSTING: { label: "Costing", probability: 80, isWon: false, isLost: false, active: true },
  COMMITTED: { label: "Committed", probability: 90, isWon: false, isLost: false, active: true },
  PRODUCTION: { label: "In production", probability: 95, isWon: false, isLost: false, active: true },
  WON: { label: "Won / completed", probability: 100, isWon: true, isLost: false, active: true },
  LOST: { label: "Lost", probability: 0, isWon: false, isLost: true, active: true },
  DORMANT: { label: "Dormant", probability: 0, isWon: false, isLost: false, active: false },
  ARCHIVED: { label: "Archived", probability: 0, isWon: false, isLost: false, active: false },
};

export function weightedValue(
  items: ReadonlyArray<{ estimatedValue: number | null; commercialStage: CommercialStage }>,
): number {
  return items.reduce((sum, item) => {
    const meta = PIPELINE_META[item.commercialStage];
    if (!meta.active || meta.isWon || meta.isLost || item.estimatedValue == null) return sum;
    return sum + item.estimatedValue * (meta.probability / 100);
  }, 0);
}

/** CI / boot assertion: the projection is total and consistent. */
export function assertPipelineIntegrity(stageToCommercial: Readonly<Record<Stage, CommercialStage>>): string[] {
  const errors: string[] = [];
  for (const [stage, target] of Object.entries(stageToCommercial)) {
    if (!target) errors.push(`Brief stage ${stage} has no commercial mapping.`);
    else if (!(target in PIPELINE_META)) errors.push(`Commercial stage ${target} is not defined.`);
  }
  for (const [code, meta] of Object.entries(PIPELINE_META)) {
    if (meta.isWon && meta.isLost) errors.push(`Stage ${code} cannot be both won and lost.`);
  }
  return errors;
}
