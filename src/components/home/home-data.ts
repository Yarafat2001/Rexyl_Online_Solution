export const homeCategories = [
  {
    id: "cat-knit",
    code: "KNITS",
    name: "Garments (KNIT)",
    examples: "Trousers, Sweatshirt, Fleece / Mid-Layer, T-shirt, Polo shirts, Knits, Underwear & Base Layers, Headwear",
    image: "/images/cat-knits.webp",
    imageAlt: "Folded cotton piqué polo collars and knitwear fabrics",
    assessmentNotes: "We confirm GSM weight, knit structure, dyeing route and decoration details before costing.",
    keywords: ["knit", "trousers", "sweatshirt", "fleece", "t-shirt", "polo", "knits", "underwear", "headwear"],
    href: "/catalogue?category=cat-knit",
  },
  {
    id: "cat-woven",
    code: "WOVEN",
    name: "Garments (WOVEN)",
    examples: "Jackets, Shirts, Blouses, Vests, Overalls, Dress, Apron, Skirts",
    image: "/images/cat-woven.webp",
    imageAlt: "Tailored cotton poplin shirts and twill chinos in a textile studio",
    assessmentNotes: "Woven programmes depend on mill selection and weave construction, aligned early in qualification.",
    keywords: ["woven", "jackets", "shirts", "blouses", "vests", "overalls", "dress", "apron", "skirts"],
    href: "/catalogue?category=cat-woven",
  },
  {
    id: "cat-workwear",
    code: "OTHER",
    name: "Garments (WORKWEAR)",
    examples: "Jackets, Trousers, Sweatshirt, Fleece / Mid-Layer, T-shirt, Polo shirts",
    image: "/images/cat-workwear.webp",
    imageAlt: "Protective occupational workwear and technical outerwear",
    assessmentNotes: "Workwear construction, reinforcement and any required testing evidence are confirmed before sampling.",
    keywords: ["workwear", "hi-vis", "jackets", "trousers", "sweatshirt", "fleece", "t-shirt", "polo"],
    href: "/catalogue?category=cat-workwear",
  },
  {
    id: "cat-terry-towel",
    code: "OTHER",
    name: "Terry Towel",
    examples: "Towels — hospitality, gym and promotional cotton towels",
    image: "/images/cat-terry-towels.webp",
    imageAlt: "Folded cotton terry towels",
    assessmentNotes: "Towel dimensions, pile weight and finishing standards are confirmed per brief.",
    keywords: ["terry", "towel", "towels", "bath", "cotton"],
    href: "/catalogue?category=cat-terry-towel",
  },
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
