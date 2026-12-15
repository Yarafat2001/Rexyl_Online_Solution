import { can } from "@/domain/permissions";
import { currentStaff } from "@/lib/auth";
import { fail } from "@/lib/http";
import { getRepo } from "@/lib/repo-index";
import {
  buyerTypeLabel,
  categoryLabel,
  commercialLabel,
  fabricLabel,
  quantityLabel,
  stageLabel,
  timelineLabel,
} from "@/lib/format";

function csvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request): Promise<Response> {
  const staff = await currentStaff();
  if (!staff) {
    return fail(request, 401, "UNAUTHORIZED", "Sign in to export desk records.");
  }
  if (!can(staff.role, "export.run")) {
    return fail(request, 403, "FORBIDDEN", "Your role cannot run CSV exports.");
  }

  const repo = await getRepo();
  const mayValue = can(staff.role, "value.read");
  const { items } = await repo.listBriefs({ limit: 1000 });

  const headers = [
    "Reference",
    "Company",
    "Country",
    "Contact",
    "Contact Email",
    "Stage",
    "Commercial Stage",
    "Category",
    "Buyer Type",
    "Quantity Band",
    "Destination",
    "Timeline",
    "Fabric Route",
    "Completeness %",
    "Owner",
    "Priority",
    "Estimated Value",
    "Currency",
    "Source",
    "Submitted At",
    "Last Activity At",
  ];

  const rows = items.map((brief) => [
    brief.reference,
    brief.companyName ?? "",
    brief.countryCode ?? "",
    brief.contactName ?? "",
    brief.contactEmail ?? "",
    stageLabel(brief.stage),
    commercialLabel(brief.commercialStage),
    categoryLabel(brief.requirements.category),
    buyerTypeLabel(brief.requirements.buyerType),
    quantityLabel(brief.requirements.quantityBand),
    brief.requirements.destinationCountry ?? "",
    timelineLabel(brief.requirements.timeline),
    fabricLabel(brief.requirements.fabricSourcing),
    brief.completenessScore,
    brief.ownerName ?? "Unassigned",
    brief.priority,
    mayValue ? (brief.estimatedValue ?? "") : "Restricted",
    mayValue ? brief.currency : "",
    brief.source ?? "",
    brief.submittedAt ?? "",
    brief.lastActivityAt,
  ]);

  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

  await repo.audit({
    actorType: "staff",
    actorId: staff.id,
    action: "briefs.exported",
    entityType: "BRIEF",
    after: { count: items.length, includesValue: mayValue },
  });

  return new Response(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="rexyl-briefs-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
