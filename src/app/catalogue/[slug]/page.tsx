import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { briefCategoryForProduct, getPublicProductBySlug } from "@/lib/catalogue-public";
import { getCatalogueStore } from "@/lib/catalogue-store";
import { ProductDetailView } from "@/components/public-catalogue/product-detail-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolved = getPublicProductBySlug(slug);
  if (!resolved) return { title: "Product not found — Rexyl Catalogue" };
  return {
    title: `${resolved.product.name} (${resolved.product.sku}) — Rexyl Catalogue`,
    description: resolved.product.description,
  };
}

export default async function PublicCatalogueProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolved = getPublicProductBySlug(slug);
  if (!resolved) notFound();

  const store = getCatalogueStore();
  const rawProduct = store.getProduct(resolved.product.id);
  const catsById = new Map(store.listCategories({ includeHidden: false }).map((c) => [c.id, c]));
  const briefCategoryCode = rawProduct ? briefCategoryForProduct(rawProduct, catsById) : "OTHER";

  const combineWith = resolved.snapshot.products
    .filter((p) => p.id !== resolved.product.id && p.rootCategoryId !== resolved.product.rootCategoryId)
    .slice(0, 8);

  return (
    <div className="public-home pub-catalogue-shell">
      <SiteHeader />
      <main id="main">
        <ProductDetailView
          product={resolved.product}
          combineWith={combineWith}
          similarProducts={resolved.related}
          briefCategoryCode={briefCategoryCode}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
