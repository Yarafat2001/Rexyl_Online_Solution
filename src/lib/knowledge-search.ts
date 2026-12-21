import type { KbSource } from "@/lib/types";
import type { KbMatch } from "@/lib/repo";

const KB_SYNONYMS: Record<string, string[]> = {
  polo: ["polos", "knits"],
  tshirt: ["t-shirts", "knits"],
  tee: ["t-shirts", "knits"],
  hoodie: ["hoodies", "sweatshirts", "knits"],
  jeans: ["denim"],
  denim: ["jeans"],
  sweater: ["sweaters", "knit"],
  cardigan: ["sweaters", "knit"],
  workwear: ["workwear", "uniforms"],
  uniform: ["workwear", "uniforms"],
  uniforms: ["workwear", "uniforms"],
  office: ["baridhara", "gulshan", "dhaka", "address"],
  address: ["baridhara", "gulshan", "dhaka", "road-12"],
  location: ["dhaka", "bangladesh", "baridhara"],
  dhaka: ["bangladesh", "baridhara", "hours"],
  hours: ["sunday", "thursday", "dhaka"],
  director: ["khairul", "managing"],
  khairul: ["managing", "director"],
  phone: ["01713042328", "contact"],
  email: ["khairul@rexyl.net", "info@rexyl.net", "contact"],
  reach: ["contact", "email", "brief"],
  submit: ["brief", "six-step", "acknowledgment"],
  after: ["acknowledgment", "qualify", "brief"],
  timing: ["hours", "acknowledgment", "standard"],
  response: ["acknowledgment", "hours", "standard"],
  fabric: ["fabrics", "materials", "imported"],
  yarns: ["yarn", "materials"],
  trim: ["trims", "materials"],
  factory: ["factories", "manufacturing", "partners"],
  factories: ["partners", "manufacturing"],
  usa: ["united", "states", "markets"],
  nordic: ["europe", "markets"],
  middle: ["east", "markets"],
  dpp: ["passport", "passports", "digital", "espr", "readiness"],
  passport: ["passports", "dpp", "digital", "espr", "readiness"],
  passports: ["passport", "dpp", "digital", "espr", "readiness"],
  digital: ["dpp", "passport", "passports"],
  espr: ["dpp", "passport", "passports", "regulation", "digital"],
  regulation: ["espr", "dpp", "passport", "passports"],
  traceability: ["dpp", "passport", "passports", "tier", "origin"],
};

const STOPWORDS = new Set([
  "the", "and", "for", "you", "your", "with", "that", "this", "what", "how", "does", "did", "are", "can",
  "our", "have", "has", "from", "about", "into", "will", "would", "could", "should", "there", "their", "them",
  "then", "than", "when", "where", "which", "who", "why", "not", "but", "all", "any", "may", "also", "just",
]);

/**
 * Deterministic scoring shared by the in-memory and PostgreSQL adapters so both
 * environments retrieve the same approved sources for the same question.
 */
export function searchApprovedKnowledge(
  sources: readonly KbSource[],
  query: string,
  limit: number,
): KbMatch[] {
  const rawTerms = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
  if (rawTerms.length === 0) return [];
  const expanded = new Set<string>(rawTerms);
  for (const term of rawTerms) {
    const syns = KB_SYNONYMS[term];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
    if (term.endsWith("s") && term.length > 4) expanded.add(term.slice(0, -1));
  }
  const terms = [...expanded];
  const matches: KbMatch[] = [];
  for (const source of sources) {
    if (source.status !== "APPROVED") continue;
    const title = source.title.toLowerCase();
    const category = source.category.toLowerCase();
    const body = source.body.toLowerCase();
    let score = 0;
    for (const term of terms) {
      const weight = rawTerms.includes(term) ? 1 : 0.65;
      if (title.includes(term)) score += 2 * weight;
      if (category.includes(term)) score += 1.5 * weight;
      const occurrences = body.split(term).length - 1;
      if (occurrences > 0) score += Math.min(2, (0.6 + occurrences * 0.2) * weight);
    }
    const normalised = Math.min(1, score / (rawTerms.length * 2));
    if (normalised >= 0.18) {
      const firstTerm = terms.find((t) => body.includes(t));
      const index = firstTerm ? Math.max(0, body.indexOf(firstTerm) - 120) : 0;
      const excerpt = source.body.slice(index, index + 420).trim();
      matches.push({ source: { ...source }, score: normalised, excerpt });
    }
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}
