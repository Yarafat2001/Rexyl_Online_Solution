import { STAGE_LABELS, type Stage } from "@/domain/stages";
import { PIPELINE_META, type CommercialStage } from "@/domain/commercial";
import {
  BUYER_TYPE_LABELS,
  CATEGORY_LABELS,
  QUANTITY_LABELS,
  TIMELINE_LABELS,
  FABRIC_LABELS,
  type Requirements,
} from "@/domain/brief";

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}

export function relativeTime(value: string | null | undefined): string {
  if (!value) return "—";
  const diff = Date.now() - new Date(value).getTime();
  const future = diff < 0;
  const abs = Math.abs(diff);
  const minutes = Math.round(abs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return future ? `in ${minutes} min` : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return future ? `in ${hours} h` : `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return future ? `in ${days} d` : `${days} d ago`;
  return formatDate(value);
}

export function formatMoney(amount: number | null | undefined, currency = "USD"): string {
  if (amount == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function stageLabel(stage: Stage): string {
  return STAGE_LABELS[stage];
}

export function commercialLabel(stage: CommercialStage): string {
  return PIPELINE_META[stage]?.label ?? stage;
}

export function categoryLabel(code: string | undefined): string {
  if (!code) return "Not specified";
  return CATEGORY_LABELS[code as keyof typeof CATEGORY_LABELS] ?? code;
}

export function buyerTypeLabel(code: string | undefined): string {
  if (!code) return "Not specified";
  return BUYER_TYPE_LABELS[code as keyof typeof BUYER_TYPE_LABELS] ?? code;
}

export function quantityLabel(code: string | undefined): string {
  if (!code) return "Not specified";
  return QUANTITY_LABELS[code as keyof typeof QUANTITY_LABELS] ?? code;
}

export function timelineLabel(code: string | undefined): string {
  if (!code) return "Not specified";
  return TIMELINE_LABELS[code as keyof typeof TIMELINE_LABELS] ?? code;
}

export function fabricLabel(code: string | undefined): string {
  if (!code) return "Not specified";
  return FABRIC_LABELS[code as keyof typeof FABRIC_LABELS] ?? code;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function categoriesDisplay(requirements: Requirements): string[] {
  if (requirements.categories && requirements.categories.length > 0) {
    return requirements.categories;
  }
  if (requirements.category) {
    return [categoryLabel(requirements.category)];
  }
  return [];
}

export function requirementSummary(requirements: Requirements): string {
  const cats = categoriesDisplay(requirements);
  const catText =
    cats.length === 0
      ? "Not specified"
      : cats.length <= 2
        ? cats.join(", ")
        : `${cats.slice(0, 2).join(", ")} +${cats.length - 2} more`;
  const bits = [
    catText,
    quantityLabel(requirements.quantityBand),
    requirements.destinationCountry,
    timelineLabel(requirements.timeline),
  ].filter(Boolean);
  return bits.join(" · ");
}
