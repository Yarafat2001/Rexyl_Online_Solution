import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { JsonLd } from "@/components/json-ld";
import { briefCategoryForProduct, getPublicProductBySlug } from "@/lib/catalogue-public";
import { getCatalogueStore } from "@/lib/catalogue-store";
import { ProductDetailView } from "@/components/public-catalogue/product-detail-view";
import { breadcrumbSchema, buildPageMetadata, productSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolved = getPublicProductBySlug(slug);
  if (!resolved) {
    return { title: "Product not found", robots: { index: false, follow: false } };
  }
  const { product } = resolved;
  const primaryImage = product.images.find((image) => image.isPrimary) ?? product.images[0];
  return buildPageMetadata({
    title: `${product.name} (${product.sku})`,
    description: product.description,
    path: `/catalogue/${product.slug}`,
    image: primaryImage
      ? { url: primaryImage.imageUrl, alt: primaryImage.imageAlt }
      : { url: "/images/cat-workwear.webp", alt: product.name },
    keywords: [product.name, product.sku, product.rootCategoryName, "apparel sourcing", "B2B catalogue"],
  });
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

  const productPath = `/catalogue/${resolved.product.slug}`;

  return (
    <div className="public-home pub-catalogue-shell">
      <JsonLd
        data={[
          productSchema(resolved.product, productPath),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Products", path: "/catalogue" },
            ...resolved.product.categoryPath.map((node) => ({
              name: node.name,
              path: `/catalogue?category=${encodeURIComponent(node.id)}`,
            })),
            { name: resolved.product.name, path: productPath },
          ]),
        ]}
      />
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
