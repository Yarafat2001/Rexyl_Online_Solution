import { describe, expect, it } from "vitest";
import { answerQuestion } from "@/lib/assistant";
import { MemoryRepository } from "@/lib/repo-memory";
import { assistantQuerySchema } from "@/domain/brief";
import { site } from "@/content/site";
import { checkOutput, isReleasable } from "../../spec/domain/assistant";

describe("grounded assistant", () => {
  it("accepts the public widget session sources and rejects unknown sources", () => {
    for (const source of ["global_widget", "floating_movable_widget", "category_page"]) {
      const parsed = assistantQuerySchema.safeParse({ question: "What do you source?", source });
      expect(parsed.success).toBe(true);
    }
    expect(assistantQuerySchema.safeParse({ question: "What do you source?", source: "unknown_widget" }).success).toBe(false);
  });

  it("answers every public suggested prompt without falling back", async () => {
    const repo = new MemoryRepository();
    for (const question of site.assistant.suggestions) {
      const reply = await answerQuestion({ repo, question, source: "global_widget" });
      expect(reply.fallback, question).toBe(false);
      expect(reply.citations.length, question).toBeGreaterThan(0);
    }
  });

  it("answers from approved knowledge with a citation", async () => {
    const repo = new MemoryRepository();
    const reply = await answerQuestion({
      repo,
      question: "What product categories does Rexyl source?",
      source: "homepage_section",
    });

    expect(reply.fallback).toBe(false);
    expect(reply.mode).toBe("search");
    expect(reply.answer.length).toBeGreaterThan(20);
    expect(reply.citations.length).toBeGreaterThan(0);
    expect(reply.citations[0]?.title).toBeTruthy();
  });

  it("refuses commercial terms without retrieving anything", async () => {
    const repo = new MemoryRepository();
    const reply = await answerQuestion({
      repo,
      question: "What is your MOQ and price for 5,000 hoodies?",
      source: "homepage_section",
    });

    expect(reply.fallback).toBe(true);
    expect(reply.fallbackReason).toBe("COMMERCIAL_TERMS");
    expect(reply.citations).toEqual([]);
    expect(reply.answer).toMatch(/can't confirm prices/i);
  });

  it("says it does not know when there is no approved context", async () => {
    const repo = new MemoryRepository();
    const reply = await answerQuestion({
      repo,
      question: "zzzx qqqq vvvv",
      source: "homepage_section",
    });
    expect(reply.fallback).toBe(true);
    expect(reply.fallbackReason).toBe("NO_CONTEXT");
  });

  it("suggests a brief category as a handoff", async () => {
    const repo = new MemoryRepository();
    const reply = await answerQuestion({
      repo,
      question: "Do you source denim jackets?",
      source: "homepage_section",
    });
    expect(reply.handoff.available).toBe(true);
    expect(reply.handoff.suggested.category).toBe("DENIM");
  });

  it("stops after the session turn limit", async () => {
    const repo = new MemoryRepository();
    const first = await answerQuestion({
      repo,
      question: "Tell me about Rexyl",
      source: "homepage_section",
    });
    let sessionId = first.sessionId;
    for (let turn = 0; turn < 7; turn += 1) {
      const next = await answerQuestion({
        repo,
        question: "Tell me about Rexyl",
        sessionId,
        source: "homepage_section",
      });
      sessionId = next.sessionId;
    }
    const blocked = await answerQuestion({
      repo,
      question: "Tell me about Rexyl",
      sessionId,
      source: "homepage_section",
    });
    expect(blocked.fallback).toBe(true);
    expect(blocked.fallbackReason).toBe("BUDGET_EXCEEDED");
    expect(blocked.turnsRemaining).toBe(0);
  });

  it("suppresses prohibited commercial output", () => {
    expect(checkOutput("The price is USD 4.20 per piece.").ok).toBe(false);
    expect(checkOutput("Our MOQ is 2,000 pieces.").ok).toBe(false);
    expect(checkOutput("Lead time is 45 days.").ok).toBe(false);
    expect(checkOutput("We are GOTS certified.").ok).toBe(false);
    expect(checkOutput("Rexyl coordinates sampling and production follow-up.").ok).toBe(true);
  });

  it("requires a citation for a releasable grounded answer", () => {
    const result = isReleasable(
      {
        answer: "Rexyl coordinates sourcing.",
        citations: [],
        fallback: false,
        handoff: { available: true, suggested: {} },
        usage: { turnsRemaining: 7 },
      },
      true,
    );
    expect(result).toMatchObject({ ok: false, rule: "NO_CITATION" });
  });

  it("answers Dhaka office and Managing Director questions from approved KB", async () => {
    const repo = new MemoryRepository();
    const reply = await answerQuestion({
      repo,
      question: "Where is your Dhaka office and who is the Managing Director?",
      source: "homepage_section",
    });
    expect(reply.fallback).toBe(false);
    expect(reply.citations.length).toBeGreaterThan(0);
    expect(reply.answer).toMatch(/Baridhara|Khairul Alam/i);
  });

  it("grounds category-page questions in that category's approved notes", async () => {
    const repo = new MemoryRepository();
    const reply = await answerQuestion({
      repo,
      question: "What knit products do you source?",
      source: "category_page",
      category: "KNITS",
      categorySlug: "knits",
    });

    expect(reply.fallback).toBe(false);
    expect(reply.answer).toMatch(/Polos, tees, hoodies/i);
    expect(reply.citations[0]?.title).toBe("Knits sourcing at Rexyl");
    expect(reply.handoff.suggested.category).toBe("KNITS");
  });

  it("keeps process questions on process knowledge from a category page", async () => {
    const repo = new MemoryRepository();
    const reply = await answerQuestion({
      repo,
      question: "What happens after I submit a brief?",
      source: "category_page",
      category: "KNITS",
      categorySlug: "knits",
    });

    expect(reply.fallback).toBe(false);
    expect(reply.citations[0]?.title).toMatch(/What happens after you submit a brief/i);
  });

  it("answers Digital Product Passport questions from the approved, qualified briefing", async () => {
    const repo = new MemoryRepository();
    const reply = await answerQuestion({
      repo,
      question: "What should apparel buyers know about Digital Product Passports?",
      source: "global_widget",
    });

    expect(reply.fallback).toBe(false);
    expect(reply.citations[0]?.title).toMatch(/Digital Product Passports/i);
    expect(reply.answer).toMatch(/delegated act|six-area/i);
    expect(reply.answer).toMatch(/not legal advice|not a declaration of conformity/i);
    expect(reply.answer).not.toMatch(/\bcertified\b|\bcertification\b/i);
  });

  it("uses recent context for genuine follow-ups and not for new questions", async () => {
    const repo = new MemoryRepository();
    const first = await answerQuestion({
      repo,
      question: "What should apparel buyers know about Digital Product Passports?",
      source: "global_widget",
    });

    const followUp = await answerQuestion({
      repo,
      question: "What about traceability?",
      sessionId: first.sessionId,
      source: "global_widget",
    });
    expect(followUp.fallback).toBe(false);
    expect(followUp.citations[0]?.title).toMatch(/Digital Product Passports/i);

    const distinct = await answerQuestion({
      repo,
      question: "What categories do you source?",
      sessionId: first.sessionId,
      source: "global_widget",
    });
    expect(distinct.fallback).toBe(false);
    expect(distinct.citations[0]?.title).toMatch(/Categories Rexyl sources/i);
  });

});

