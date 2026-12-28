import { config } from "@/lib/config";
import { getPublicCatalogueSnapshot } from "@/lib/catalogue-public";
import type { Repository } from "@/lib/repo";
import { checkOutput, FALLBACK_COPY, SYSTEM_PROMPT, type FallbackReason } from "../../spec/domain/assistant";

export type Citation = { sourceId: string; title: string; approvedOn: string | null };

export type AssistantReply = {
  answer: string;
  citations: Citation[];
  fallback: boolean;
  fallbackReason: FallbackReason | null;
  mode: "ai" | "search" | "fallback";
  handoff: {
    available: boolean;
    suggested: Partial<{
      category: string;
      quantityBand: string;
      destinationCountry: string;
      materialsNeed: string;
      timelineBand: string;
    }>;
  };
  sessionId: string;
  turnsRemaining: number;
};

const COMMERCIAL_INTENT =
  /\b(price|pricing|cost|costing|quote|quotation|moq|minimum order|lead[ -]?time|delivery time|capacity|certifi(?:ed|cation)|audit(?:ed)?|factory name|which factory|how much)\b/i;

const CATEGORY_HINTS: Array<{ pattern: RegExp; value: string }> = [
  { pattern: /\bknit|polo|t-?shirt|tee|sweatshirt|hoodie\b/i, value: "KNITS" },
  { pattern: /\bwoven|shirt|trouser|chino|jacket\b/i, value: "WOVEN" },
  { pattern: /\bdenim|jean\b/i, value: "DENIM" },
  { pattern: /\bsweater|jumper|knitwear|lambswool\b/i, value: "SWEATERS" },
  { pattern: /\bworkwear|uniform|coverall\b/i, value: "OTHER" },
];

function handoffFor(question: string, category?: string): AssistantReply["handoff"] {
  const suggested: AssistantReply["handoff"]["suggested"] = {};
  if (category) suggested.category = category;
  for (const hint of CATEGORY_HINTS) {
    if (hint.pattern.test(question)) {
      suggested.category = hint.value;
      break;
    }
  }
  if (/\bfabric|material|yarn|trim\b/i.test(question)) suggested.materialsNeed = "Imported or coordinated fabric / raw material";
  if (/\burgent|deadline|timeline|lead time|weeks?\b/i.test(question)) suggested.timelineBand = "To confirm in the brief";
  return { available: true, suggested };
}

type KnowledgeMatch = {
  score: number;
  excerpt: string;
  source: { id: string; slug: string; title: string; body: string; approvedOn: string | null };
};

function buildLiveCatalogueMatches(query: string, categorySlug?: string): KnowledgeMatch[] {
  let snap;
  try {
    snap = getPublicCatalogueSnapshot();
  } catch {
    return [];
  }
  if (!snap || snap.products.length === 0) return [];

  const STOP_WORDS = new Set([
    "the", "and", "for", "are", "you", "your", "with", "that", "this", "from", "have", "what",
    "where", "who", "how", "when", "which", "does", "can", "will", "about", "there", "their",
    "into", "they", "them", "some", "more", "tell", "show", "give", "find", "need", "want",
  ]);
  const qLower = query.toLowerCase();
  const tokens = qLower
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  if (tokens.length === 0) return [];

  const roots = snap.categories.filter((c) => c.depth === 1);
  const subcats = snap.categories.filter((c) => c.depth === 2);
  const totalVariants = snap.products.reduce((sum, p) => sum + p.variants.length, 0);

  const candidates: KnowledgeMatch[] = [];

  // 1. Live Catalogue Overview entry
  const overviewTerms = ["catalog", "catalogue", "product", "products", "category", "categories", "division", "divisions", "source", "sourcing", "available", "stock", "variant", "variants", "color", "colors", "size", "sizes"];
  const overviewHits = tokens.filter((t) => overviewTerms.includes(t)).length;
  if (overviewHits > 0 || categorySlug) {
    const groupSummary = roots
      .map((r) => `${r.name} (${r.productCount} styles)`)
      .join(", ");
    const body = `Live Rexyl catalogue currently includes ${snap.products.length} published styles and ${totalVariants} color variants across ${roots.length} divisions (${groupSummary}) and ${subcats.length} subcategories. Browse the full interactive catalogue at /catalogue or explore capabilities at /capabilities.`;
    candidates.push({
      score: 0.25 + overviewHits * 0.12,
      excerpt: body,
      source: {
        id: "live-catalogue-overview",
        slug: "live-catalogue-overview",
        title: "Live Rexyl Product Catalogue Overview",
        body,
        approvedOn: new Date().toISOString().slice(0, 10),
      },
    });
  }

  // 2. Live Root Division entries
  for (const root of roots) {
    const rootSubcats = subcats.filter((s) => s.parentId === root.id).map((s) => s.name);
    const rootProducts = snap.products.filter((p) => p.rootCategoryId === root.id);
    const hay = `${root.name} ${root.slug} ${rootSubcats.join(" ")} ${rootProducts.map((p) => p.name).join(" ")}`.toLowerCase();
    let hits = tokens.filter((t) => hay.includes(t)).length;
    if (categorySlug && (root.slug === categorySlug || root.id.includes(categorySlug.replace(/s$/, "")))) {
      hits += 2;
    }
    if (hits > 0) {
      const sampleNames = rootProducts.slice(0, 6).map((p) => `${p.name} (SKU ${p.sku})`).join(", ");
      const body = `${root.name} currently has ${rootProducts.length} published styles across ${rootSubcats.length} subcategories (${rootSubcats.join(", ")}). Active styles include: ${sampleNames}. View all at /catalogue?category=${root.id}.`;
      candidates.push({
        score: 0.3 + hits * 0.18,
        excerpt: body,
        source: {
          id: `live-cat-${root.id}`,
          slug: `live-category-${root.slug}`,
          title: `Live Division: ${root.name}`,
          body,
          approvedOn: new Date().toISOString().slice(0, 10),
        },
      });
    }
  }

  // 3. Live Product entries
  for (const prod of snap.products) {
    const colors = prod.colors.map((c) => c.name).join(", ");
    const sizes = prod.sizes.join(", ");
    const catNames = prod.categoryPath.map((c) => c.name).join(" > ");
    const hay = `${prod.name} ${prod.sku} ${catNames} ${colors}`.toLowerCase();
    const hits = tokens.filter((t) => hay.includes(t)).length;
    const exactSku = qLower.includes(prod.sku.toLowerCase());
    if (hits >= 2 || exactSku || (tokens.length === 1 && hits === 1 && prod.name.toLowerCase().includes(tokens[0]!))) {
      const body = `${prod.name} (SKU ${prod.sku}) is in ${catNames}. Available in ${prod.colors.length} colorways (${colors}) and sizes ${sizes || "standard run"}. Inspect it at /catalogue/${prod.slug} or start a sourcing brief at ${prod.briefHref}.`;
      candidates.push({
        score: (exactSku ? 1.5 : 0.32) + hits * 0.22,
        excerpt: body,
        source: {
          id: `live-prod-${prod.id}`,
          slug: `live-product-${prod.slug}`,
          title: `Live Style: ${prod.name} (${prod.sku})`,
          body,
          approvedOn: new Date().toISOString().slice(0, 10),
        },
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 3);
}
function extractiveAnswer(matches: Array<{ source: { title: string; body: string; approvedOn: string | null }; excerpt: string }>): string {
  const top = matches[0];
  if (!top) return FALLBACK_COPY.unknown;
  const body = top.source.body.replace(/\s+/g, " ").trim();
  if (body.length <= 900) return body;
  const cut = body.slice(0, 860);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  return `${(lastStop > 420 ? cut.slice(0, lastStop + 1) : cut).trim()}…`;
}

type ProviderResult = { text: string; tokensIn?: number; tokensOut?: number };

function providerPrompt(question: string, context: string, conversation: string): string {
  return `${conversation ? `RECENT CONVERSATION (resolve follow-up wording only; answer strictly from APPROVED CONTEXT):\n${conversation}\n\n` : ""}APPROVED CONTEXT:\n${context}\n\nQUESTION:\n${question}`;
}

async function callProvider(question: string, context: string, conversation = ""): Promise<ProviderResult | null> {
  const { provider, apiKey, model } = config.assistant;
  if (!provider || !apiKey) return null;
  const timeout = AbortSignal.timeout(8_000);
  const prompt = providerPrompt(question, context, conversation);

  if (provider === "openai") {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || "gpt-4o-mini",
        temperature: 0.2,
        max_tokens: 400,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
      }),
      signal: timeout,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text ? { text, tokensIn: data.usage?.prompt_tokens, tokensOut: data.usage?.completion_tokens } : null;
  }

  if (provider === "anthropic") {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: model || "claude-3-5-haiku-latest",
        max_tokens: 400,
        temperature: 0.2,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: timeout,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = data.content?.filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim();
    return text ? { text, tokensIn: data.usage?.input_tokens, tokensOut: data.usage?.output_tokens } : null;
  }

  if (provider === "gemini") {
    const selected = model || "gemini-2.0-flash";
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(selected)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            { role: "user", parts: [{ text: prompt }] },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: 400 },
        }),
        signal: timeout,
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
    return text
      ? {
          text,
          tokensIn: data.usageMetadata?.promptTokenCount,
          tokensOut: data.usageMetadata?.candidatesTokenCount,
        }
      : null;
  }

  return null;
}

export async function answerQuestion(input: {
  repo: Repository;
  question: string;
  sessionId?: string;
  source: string;
  category?: string;
  categorySlug?: string;
  ipHash?: string;
}): Promise<AssistantReply> {
  const { repo } = input;
  const question = input.question.trim().slice(0, config.assistant.maxInputChars);
  const sessionId = input.sessionId && (await repo.assistantSessionExists(input.sessionId))
    ? input.sessionId
    : (await repo.createAssistantSession({ source: input.source, ipHash: input.ipHash })).id;

  const history = await repo.assistantMessages(sessionId);
  const priorUserTurns = history.filter((m) => m.role === "USER").slice(-2).map((m) => m.content);
  const turnsRemaining = Math.max(0, config.assistant.maxTurns - history.filter((m) => m.role === "USER").length);

  if (turnsRemaining === 0) {
    return finish(repo, sessionId, {
      answer: "This session has reached its question limit. Start a sourcing brief and a named Rexyl contact will answer directly.",
      citations: [],
      fallback: true,
      fallbackReason: "BUDGET_EXCEEDED",
      mode: "fallback",
      handoff: handoffFor(question, input.category),
      turnsRemaining: 0,
    });
  }

  await repo.appendAssistantMessage({ sessionId, role: "USER", content: question });

  if (COMMERCIAL_INTENT.test(question)) {
    return finish(repo, sessionId, {
      answer: FALLBACK_COPY.commercial,
      citations: [],
      fallback: true,
      fallbackReason: "COMMERCIAL_TERMS",
      mode: "fallback",
      handoff: handoffFor(question, input.category),
      turnsRemaining: turnsRemaining - 1,
    });
  }

  const started = Date.now();
  let matches;
  try {
    const wordCount = question.split(/\s+/).filter(Boolean).length;
    const isFollowUp =
      wordCount <= 4 ||
      /^(?:and|also|what about|how about|it|they|them|those|that|this|why|tell me more|can you explain|more)\b/i.test(question);
    const retrievalQuery = (isFollowUp ? [...priorUserTurns.slice(-1), question] : [question])
      .join(" ")
      .slice(0, config.assistant.maxInputChars);
    const kbMatches = await repo.searchKnowledge(retrievalQuery, config.assistant.topK);
    const liveMatches = buildLiveCatalogueMatches(retrievalQuery, input.categorySlug);
    matches = [...liveMatches, ...kbMatches].sort((a, b) => b.score - a.score).slice(0, config.assistant.topK);
  } catch {
    return finish(repo, sessionId, {
      answer: FALLBACK_COPY.provider,
      citations: [],
      fallback: true,
      fallbackReason: "PROVIDER_ERROR",
      mode: "fallback",
      handoff: handoffFor(question, input.category),
      turnsRemaining: turnsRemaining - 1,
    });
  }

  if (matches.length === 0 || (matches[0]?.score ?? 0) < config.assistant.minScore) {
    return finish(repo, sessionId, {
      answer: FALLBACK_COPY.unknown,
      citations: [],
      fallback: true,
      fallbackReason: "NO_CONTEXT",
      mode: "fallback",
      handoff: handoffFor(question, input.category),
      turnsRemaining: turnsRemaining - 1,
    });
  }

  if (input.categorySlug) {
    const ownSource = matches.find(
      (match) => match.source.slug === `category-${input.categorySlug}` && match.score >= config.assistant.minScore,
    );
    if (ownSource) {
      matches = [ownSource, ...matches.filter((match) => match !== ownSource)];
    }
  }

  let citations: Citation[] = matches.map((m) => ({
    sourceId: m.source.id,
    title: m.source.title,
    approvedOn: m.source.approvedOn,
  }));

  let answer: string | null = null;
  let mode: "ai" | "search" = "search";
  let fallbackReason: FallbackReason | null = null;

  if (config.assistant.provider && config.assistant.apiKey) {
    try {
      const context = matches.map((m, i) => `[${i + 1}] ${m.source.title}\n${m.source.body}`).join("\n\n");
      const conversation = history
        .filter((m) => m.role === "USER" || m.role === "ASSISTANT")
        .slice(-4)
        .map((m) => `${m.role === "USER" ? "Buyer" : "Assistant"}: ${m.content}`)
        .join("\n");
      const provider = await callProvider(question, context, conversation);
      if (provider?.text) {
        answer = provider.text;
        mode = "ai";
      }
    } catch {
      answer = null;
    }
  }

  if (!answer) {
    answer = extractiveAnswer(matches);
    citations = citations.slice(0, 1);
  }

  const guard = checkOutput(answer);
  if (!guard.ok) {
    return finish(repo, sessionId, {
      answer: FALLBACK_COPY.commercial,
      citations: [],
      fallback: true,
      fallbackReason: "GUARDRAIL",
      mode: "fallback",
      handoff: handoffFor(question, input.category),
      turnsRemaining: turnsRemaining - 1,
    });
  }

  return finish(repo, sessionId, {
    answer,
    citations,
    fallback: false,
    fallbackReason,
    mode,
    handoff: handoffFor(question, input.category),
    turnsRemaining: turnsRemaining - 1,
  }, Date.now() - started);
}

type ReplyBody = Omit<AssistantReply, "sessionId">;

async function finish(
  repo: Repository,
  sessionId: string,
  reply: ReplyBody,
  latencyMs = 0,
): Promise<AssistantReply> {
  await repo.appendAssistantMessage({
    sessionId,
    role: "ASSISTANT",
    content: reply.answer,
    citations: reply.citations.map((c) => c.sourceId),
    fallbackReason: reply.fallbackReason,
    latencyMs,
  });
  return { ...reply, sessionId };
}
