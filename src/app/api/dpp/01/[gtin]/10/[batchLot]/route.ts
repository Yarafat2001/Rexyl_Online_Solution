import { batchLotSchema, canonicalDppUri, gtin14Schema, publicDppProjection } from "@/domain/dpp";
import { fail } from "@/lib/http";
import { getRepo } from "@/lib/repo-index";
import { DppResolverConfigurationError, dppResolverDomainForRequest } from "@/lib/dpp-resolver";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ gtin: string; batchLot: string }> },
): Promise<Response> {
  const { gtin: rawGtin, batchLot: rawBatchLot } = await params;
  const parsedGtin = gtin14Schema.safeParse(rawGtin);
  const parsedBatchLot = batchLotSchema.safeParse(rawBatchLot);
  if (!parsedGtin.success || !parsedBatchLot.success) {
    return fail(request, 400, "INVALID_DIGITAL_LINK", "The GS1 Digital Link identifiers are invalid.");
  }

  let domain: string;
  try {
    domain = dppResolverDomainForRequest(request);
  } catch (error) {
    if (error instanceof DppResolverConfigurationError) {
      return fail(request, 503, "DPP_RESOLVER_NOT_CONFIGURED", error.message);
    }
    throw error;
  }

  const passport = await (await getRepo()).getPublishedDppPassport(parsedGtin.data, parsedBatchLot.data);
  if (!passport) return fail(request, 404, "NOT_FOUND", "Published DPP passport not found.");
  const canonicalUri = canonicalDppUri(parsedGtin.data, parsedBatchLot.data, domain);
  return Response.json(publicDppProjection(passport, canonicalUri), {
    headers: {
      "content-type": "application/ld+json; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
