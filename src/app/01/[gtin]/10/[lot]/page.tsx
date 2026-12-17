import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DppPublicPassport } from "@/components/dpp-public-passport";
import { batchLotSchema, canonicalDppUri, gtin14Schema, publicDppProjection } from "@/domain/dpp";
import { getRepo } from "@/lib/repo-index";
import { dppResolverDomainForPage } from "@/lib/dpp-resolver";

export const metadata: Metadata = {
  title: "Digital Product Passport",
  robots: { index: false, follow: false },
};

export default async function PublicDppPage({
  params,
}: {
  params: Promise<{ gtin: string; lot: string }>;
}) {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") notFound();
  const { gtin: rawGtin, lot: rawLot } = await params;
  const parsedGtin = gtin14Schema.safeParse(rawGtin);
  const parsedLot = batchLotSchema.safeParse(rawLot);
  if (!parsedGtin.success || !parsedLot.success) notFound();

  const passport = await (await getRepo()).getPublishedDppPassport(parsedGtin.data, parsedLot.data);
  if (!passport) notFound();
  const canonicalUri = canonicalDppUri(parsedGtin.data, parsedLot.data, await dppResolverDomainForPage());
  const projection = publicDppProjection(passport, canonicalUri);

  return <DppPublicPassport passport={projection} />;
}
