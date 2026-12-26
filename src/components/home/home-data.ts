import { site } from "@/content/site";

export const homeCategories = [
  ...site.capabilities.cards.map((category) => ({
    ...category,
    id: category.code,
    href: `/capabilities/${category.code.toLowerCase()}`,
  })),
  ...site.capabilities.additionalCards.map((category) => ({
    ...category,
    href: `/capabilities/${category.id}`,
  })),
] as const;

export type HomeCategory = (typeof homeCategories)[number];

export function matchesHomeCategory(category: HomeCategory, query: string) {
  const terms = query
    .trim()
    .toLocaleLowerCase()
    .replace(/[-/]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (terms.length === 0) return true;

  const keywords = "keywords" in category ? category.keywords : [];
  const searchableText = [
    category.name,
    category.examples,
    category.imageAlt,
    category.assessmentNotes,
    ...keywords,
  ]
    .join(" ")
    .toLocaleLowerCase()
    .replace(/[-/]/g, " ");

  return terms.every((term) => searchableText.includes(term));
}
