"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  BUYER_TYPES,
  BUYER_TYPE_LABELS,
  CATEGORIES,
  CATEGORY_LABELS,
  QUANTITY_BANDS,
  QUANTITY_LABELS,
  TIMELINES,
  TIMELINE_LABELS,
  FABRIC_SOURCING,
  FABRIC_LABELS,
  missingItems,
  scoreBrief,
  type Requirements,
} from "@/domain/brief";
import type { Brief } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { trackEvent } from "@/components/analytics-ping";
import { site } from "@/content/site";

export type BriefCategoryGroup = {
  id: string;
  name: string;
  briefCode: (typeof CATEGORIES)[number];
  subcategories: Array<{ id: string; name: string }>;
};

const DEFAULT_DIVISIONS: BriefCategoryGroup[] = [
  { id: "cat-knit", name: "Garments (KNIT)", briefCode: "KNITS", subcategories: [{ id: "cat-knit-trousers", name: "Trousers" }, { id: "cat-knit-sweatshirt", name: "Sweatshirt" }, { id: "cat-knit-fleece-mid-layer", name: "Fleece / Mid-Layer" }, { id: "cat-knit-t-shirt", name: "T-shirt" }, { id: "cat-knit-polo-shirts", name: "Polo shirts" }, { id: "cat-knit-knits", name: "Knits" }, { id: "cat-knit-underwear-base-layers", name: "Underwear & Base Layers" }, { id: "cat-knit-headwear", name: "Headwear" }] },
  { id: "cat-woven", name: "Garments (WOVEN)", briefCode: "WOVEN", subcategories: [{ id: "cat-woven-jackets", name: "Jackets" }, { id: "cat-woven-shirts-blouses", name: "Shirts, Blouses" }, { id: "cat-woven-vests", name: "Vests" }, { id: "cat-woven-overalls", name: "Overalls" }, { id: "cat-woven-dress", name: "Dress" }, { id: "cat-woven-apron", name: "Apron" }, { id: "cat-woven-skirts", name: "Skirts" }] },
  { id: "cat-workwear", name: "Garments (WORKWEAR)", briefCode: "WOVEN", subcategories: [{ id: "cat-workwear-jackets", name: "Jackets" }, { id: "cat-workwear-trousers", name: "Trousers" }, { id: "cat-workwear-sweatshirt", name: "Sweatshirt" }, { id: "cat-workwear-fleece-mid-layer", name: "Fleece / Mid-Layer" }, { id: "cat-workwear-t-shirt", name: "T-shirt" }, { id: "cat-workwear-polo-shirts", name: "Polo shirts" }] },
  { id: "cat-terry-towel", name: "Terry Towel", briefCode: "OTHER", subcategories: [{ id: "cat-terry-towel-towels", name: "Towels" }] },
];

type FormState = {
  fullName: string;
  email: string;
  phone: string;
  roleTitle: string;
  buyerType: string;
  companyName: string;
  companyWebsite: string;
  companyCountry: string;
  category: string;
  selectedCategories: string[];
  notes: string;
  techPackReady: string;
  sampleRequired: string;
  fabricSourcing: string;
  quantityBand: string;
  timeline: string;
  destinationCountry: string;
  targetPrice: string;
  privacy: boolean;
  marketing: boolean;
};

const INITIAL: FormState = {
  fullName: "",
  email: "",
  phone: "",
  roleTitle: "",
  buyerType: "",
  companyName: "",
  companyWebsite: "",
  companyCountry: "",
  category: "",
  selectedCategories: [],
  notes: "",
  techPackReady: "",
  sampleRequired: "",
  fabricSourcing: "",
  quantityBand: "",
  timeline: "",
  destinationCountry: "",
  targetPrice: "",
  privacy: false,
  marketing: false,
};

const COUNTRIES: Array<[string, string]> = [
  ["US", "United States"], ["GB", "United Kingdom"], ["SE", "Sweden"], ["NO", "Norway"],
  ["DK", "Denmark"], ["FI", "Finland"], ["DE", "Germany"], ["FR", "France"],
  ["NL", "Netherlands"], ["IT", "Italy"], ["ES", "Spain"], ["PL", "Poland"],
  ["AE", "United Arab Emirates"], ["SA", "Saudi Arabia"], ["QA", "Qatar"], ["KW", "Kuwait"],
  ["JP", "Japan"], ["KR", "South Korea"], ["SG", "Singapore"], ["HK", "Hong Kong"],
  ["AU", "Australia"], ["CA", "Canada"], ["IN", "India"], ["TR", "Türkiye"],
  ["BR", "Brazil"], ["MX", "Mexico"], ["ZA", "South Africa"], ["CN", "China"],
  ["BD", "Bangladesh"],
];

const STEPS = [
  { n: 1, short: "Contact", title: "You & your company", hint: "We use this only to reply to your brief. No account needed." },
  { n: 2, short: "Product", title: "Product & categories", hint: "Select one or multiple categories and describe what you want to produce." },
  { n: 3, short: "Order", title: "Order & timeline", hint: "Approximate bands are enough. Exact figures can be confirmed later." },
  { n: 4, short: "Review", title: "Review & consent", hint: "Check your details below, then submit to receive a tracked reference number immediately." },
] as const;

function inferPrimaryCategoryCode(
  selected: string[],
  divisions: BriefCategoryGroup[],
  fallback?: string,
): Requirements["category"] {
  for (const label of selected) {
    for (const div of divisions) {
      if (div.name === label || div.subcategories.some((s) => `${div.name} — ${s.name}` === label || s.name === label)) {
        return div.briefCode;
      }
    }
  }
  if (fallback && (CATEGORIES as readonly string[]).includes(fallback)) {
    return fallback as Requirements["category"];
  }
  return selected.length > 0 ? "OTHER" : undefined;
}

function resolveInitialSelectedCategories(
  initialCategory: string | undefined,
  divisions: BriefCategoryGroup[],
): string[] {
  if (!initialCategory) return [];
  const clean = initialCategory.trim();
  const byId = divisions.find((d) => d.id === clean);
  if (byId) return [byId.name];
  const byCode = divisions.find((d) => d.briefCode === clean.toUpperCase());
  if (byCode) return [byCode.name];
  const byName = divisions.find((d) => d.name.toLowerCase() === clean.toLowerCase());
  if (byName) return [byName.name];
  return [];
}

function requirementsFrom(form: FormState, divisions: BriefCategoryGroup[]): Requirements {
  const primary = inferPrimaryCategoryCode(form.selectedCategories, divisions, form.category);
  return {
    category: primary,
    categories: form.selectedCategories.length > 0 ? form.selectedCategories : undefined,
    buyerType: form.buyerType ? (form.buyerType as Requirements["buyerType"]) : undefined,
    quantityBand: form.quantityBand ? (form.quantityBand as Requirements["quantityBand"]) : undefined,
    destinationCountry: form.destinationCountry || undefined,
    timeline: form.timeline ? (form.timeline as Requirements["timeline"]) : undefined,
    fabricSourcing: form.fabricSourcing ? (form.fabricSourcing as Requirements["fabricSourcing"]) : undefined,
    techPackReady: form.techPackReady === "" ? undefined : form.techPackReady === "yes",
    sampleRequired: form.sampleRequired === "" ? undefined : form.sampleRequired === "yes",
    targetPrice: form.targetPrice || undefined,
    notes: form.notes || undefined,
  };
}

function validateStep(step: number, form: FormState): Record<string, string> {
  const errors: Record<string, string> = {};
  if (step === 1) {
    if (form.fullName.trim().length < 2) errors.fullName = "Please enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Enter a valid business email address.";
    if (form.companyName.trim().length < 2) errors.companyName = "Please enter your company name.";
    if (!/^[A-Za-z]{2}$/.test(form.companyCountry)) errors.companyCountry = "Choose the company's country.";
  }
  if (step === 2) {
    if (form.selectedCategories.length === 0 && !form.category) {
      errors.category = "Select at least one product category.";
    }
    if (form.notes.trim().length < 20) errors.notes = "Please describe the product in at least 20 characters.";
  }
  if (step === 3) {
    if (!form.quantityBand) errors.quantityBand = "Choose a quantity band.";
    if (!form.timeline) errors.timeline = "Choose a target timeline.";
    if (!/^[A-Za-z]{2}$/.test(form.destinationCountry)) errors.destinationCountry = "Choose the destination country.";
  }
  if (step === 4 && !form.privacy) {
    errors.privacy = "Privacy consent is required to submit.";
  }
  return errors;
}

function ChevronDownIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 160ms ease", flex: "0 0 auto" }}
    >
      <path d="m5 7.5 5 5 5-5" />
    </svg>
  );
}

function MultiCategoryDropdown({
  divisions,
  selected,
  onChange,
  hasError,
}: {
  divisions: BriefCategoryGroup[];
  selected: string[];
  onChange: (next: string[]) => void;
  hasError?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const allDivisionNames = useMemo(() => divisions.map((d) => d.name), [divisions]);
  const allDivisionsSelected = allDivisionNames.length > 0 && allDivisionNames.every((name) => selected.includes(name));

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => searchInputRef.current?.focus());
    function onPointerDown(e: PointerEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filteredDivisions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return divisions;
    return divisions
      .map((div) => {
        const divMatch = div.name.toLowerCase().includes(q);
        const matchingSubs = div.subcategories.filter((s) => s.name.toLowerCase().includes(q));
        if (divMatch) return div;
        if (matchingSubs.length > 0) return { ...div, subcategories: matchingSubs };
        return null;
      })
      .filter((item): item is BriefCategoryGroup => Boolean(item));
  }, [divisions, query]);

  function toggleItem(label: string) {
    if (selected.includes(label)) {
      onChange(selected.filter((item) => item !== label));
    } else {
      onChange([...selected, label]);
    }
  }

  function toggleAllDivisions() {
    if (allDivisionsSelected) {
      onChange([]);
    } else {
      const merged = Array.from(new Set([...allDivisionNames, ...selected]));
      onChange(merged);
    }
  }

  const triggerLabel =
    selected.length === 0
      ? "Select one or more product categories…"
      : selected.length === 1
        ? selected[0]
        : `${selected.length} categories selected (${selected.slice(0, 2).join(", ")}${selected.length > 2 ? ` +${selected.length - 2}` : ""})`;

  return (
    <div className="brief-ms" ref={containerRef}>
      <button
        id="field-category"
        type="button"
        className={`brief-ms-trigger${open ? " is-open" : ""}${hasError ? " is-invalid" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={hasError || undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={`brief-ms-trigger-text${selected.length === 0 ? " is-placeholder" : ""}`}>
          {triggerLabel}
        </span>
        <span className="brief-ms-trigger-meta">
          {selected.length > 0 ? <span className="brief-ms-count num">{selected.length}</span> : null}
          <ChevronDownIcon open={open} />
        </span>
      </button>

      {open ? (
        <div className="brief-ms-panel" role="dialog" aria-label="Choose product categories">
          <div className="brief-ms-search-bar">
            <input
              ref={searchInputRef}
              type="search"
              className="input"
              dir="auto"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter divisions or subcategories…"
              aria-label="Filter categories"
            />
          </div>

          <div className="brief-ms-all-row">
            <label className="brief-ms-check-label">
              <input
                type="checkbox"
                checked={allDivisionsSelected}
                onChange={toggleAllDivisions}
              />
              <span><strong>Select all {divisions.length} divisions</strong></span>
            </label>
            {selected.length > 0 ? (
              <button type="button" className="brief-ms-clear-btn" onClick={() => onChange([])}>
                Clear all
              </button>
            ) : null}
          </div>

          <div className="brief-ms-options" role="listbox" aria-multiselectable="true">
            {filteredDivisions.length === 0 ? (
              <p className="small muted" style={{ padding: "12px 10px", margin: 0 }}>
                No categories match “{query}”.
              </p>
            ) : (
              filteredDivisions.map((div) => {
                const divChecked = selected.includes(div.name);
                return (
                  <div key={div.id} className="brief-ms-group">
                    <label className={`brief-ms-check-label is-parent${divChecked ? " is-checked" : ""}`}>
                      <input
                        type="checkbox"
                        checked={divChecked}
                        onChange={() => toggleItem(div.name)}
                      />
                      <span>{div.name}</span>
                    </label>
                    {div.subcategories.length > 0 ? (
                      <div className="brief-ms-subs">
                        {div.subcategories.map((sub) => {
                          const subValue = `${div.name} — ${sub.name}`;
                          const subChecked = selected.includes(subValue);
                          return (
                            <label key={sub.id} className={`brief-ms-check-label is-sub${subChecked ? " is-checked" : ""}`}>
                              <input
                                type="checkbox"
                                checked={subChecked}
                                onChange={() => toggleItem(subValue)}
                              />
                              <span>{sub.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          <div className="brief-ms-foot">
            <span className="small muted num">
              {selected.length} {selected.length === 1 ? "category" : "categories"} selected
            </span>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      ) : null}

      {selected.length > 0 ? (
        <div className="brief-ms-chips" aria-label="Selected categories">
          {selected.map((label) => (
            <span key={label} className="brief-ms-chip">
              <span>{label}</span>
              <button
                type="button"
                aria-label={`Remove ${label}`}
                onClick={() => toggleItem(label)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const DRAFT_TOKEN_KEY = "rexyl_draft_token";
const DRAFT_AUTOSAVE_KEY = "rexyl_brief_autosave_v1";

export function BriefWizard({
  catalogueDivisions,
  initialCategory,
  initialNotes,
  initialFabric,
  initialBuyerType,
  initialToken,
}: {
  catalogueDivisions?: BriefCategoryGroup[];
  initialCategory?: string;
  initialNotes?: string;
  initialFabric?: string;
  initialBuyerType?: string;
  initialToken?: string;
}) {
  const divisions = catalogueDivisions && catalogueDivisions.length > 0 ? catalogueDivisions : DEFAULT_DIVISIONS;
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(() => {
    const initialCats = resolveInitialSelectedCategories(initialCategory, divisions);
    return {
      ...INITIAL,
      category: initialCategory && (CATEGORIES as readonly string[]).includes(initialCategory) ? initialCategory : "",
      selectedCategories: initialCats,
      notes: initialNotes ? initialNotes.slice(0, 4000) : "",
      fabricSourcing: initialFabric && (FABRIC_SOURCING as readonly string[]).includes(initialFabric) ? initialFabric : "",
      buyerType: initialBuyerType && (BUYER_TYPES as readonly string[]).includes(initialBuyerType) ? initialBuyerType : "",
    };
  });
  const [token, setToken] = useState<string | null>(initialToken ?? null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "loading" | "saving" | "saved" | "submitting" | "submitted" | "error">(initialToken ? "loading" : "idle");
  const [message, setMessage] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [hydratedLocal, setHydratedLocal] = useState(false);
  const [origin, setOrigin] = useState("");

  /* 1. Immediately restore in-progress local draft (fields + step) on reload, then sync server draft if available. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    setOrigin(window.location.origin);

    // Restore local autosaved form + step first (unless user came with explicit prefill params like ?notes= from PDP)
    const hasPrefillParams = Boolean(initialCategory || initialNotes || initialFabric || initialBuyerType);
    let restoredLocalForToken = false;
    if (!hasPrefillParams) {
      try {
        const raw = window.localStorage.getItem(DRAFT_AUTOSAVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { step?: number; token?: string | null; form?: Partial<FormState> } | null;
          const matchesToken = !initialToken || !parsed?.token || parsed.token === initialToken;
          if (parsed?.form && matchesToken) {
            restoredLocalForToken = true;
            setForm((current) => ({
              ...current,
              ...parsed.form,
              // Never auto-check required legal consent across sessions
              privacy: false,
            }));
            if (typeof parsed.step === "number" && parsed.step >= 1 && parsed.step <= 4) {
              setStep(parsed.step);
            }
          }
        }
      } catch {}
    }
    setHydratedLocal(true);

    const stored = window.localStorage.getItem(DRAFT_TOKEN_KEY);
    const candidate = initialToken ?? stored;
    if (!candidate) return;
    if (!initialToken) setToken(candidate);
    setState("loading");
    void (async () => {
      try {
        const response = await fetch(`/api/briefs/${encodeURIComponent(candidate)}`);
        if (!response.ok) throw new Error("Draft not found");
        const data = (await response.json()) as { brief: Brief };
        // Only overwrite form from server if we didn't just restore newer local autosaved edits for this same draft
        if (!restoredLocalForToken) {
          applyBrief(data.brief);
        } else {
          setBrief(data.brief);
        }
        setToken(candidate);
        setState("idle");
      } catch {
        // If server draft expired (e.g. local memory server restart), drop only the stale token — preserve local inputs!
        window.localStorage.removeItem(DRAFT_TOKEN_KEY);
        setToken(null);
        setState("idle");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  /* 2. Auto-persist in-progress form state + step to localStorage so reload never loses user input. */
  useEffect(() => {
    if (!hydratedLocal || state === "submitted" || typeof window === "undefined") return;
    const hasAnyInput = Boolean(
      form.fullName.trim() ||
      form.email.trim() ||
      form.companyName.trim() ||
      form.notes.trim() ||
      form.selectedCategories.length > 0 ||
      form.quantityBand ||
      form.timeline,
    );
    const timer = window.setTimeout(() => {
      try {
        if (!hasAnyInput) {
          window.localStorage.removeItem(DRAFT_AUTOSAVE_KEY);
          return;
        }
        window.localStorage.setItem(
          DRAFT_AUTOSAVE_KEY,
          JSON.stringify({
            step,
            token,
            form: { ...form, privacy: false },
            savedAt: Date.now(),
          }),
        );
      } catch {}
    }, 150);
    return () => window.clearTimeout(timer);
  }, [form, step, token, hydratedLocal, state]);

  function clearDraft() {
    setForm({ ...INITIAL });
    setStep(1);
    setToken(null);
    setBrief(null);
    setErrors({});
    setState("idle");
    setMessage("");
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(DRAFT_AUTOSAVE_KEY);
      window.localStorage.removeItem(DRAFT_TOKEN_KEY);
      const url = new URL(window.location.href);
      url.searchParams.delete("draft");
      window.history.replaceState({}, "", url.toString());
    }
  }

  function applyBrief(value: Brief) {
    setBrief(value);
    const r = value.requirements ?? {};
    const restoredCats =
      r.categories && r.categories.length > 0
        ? r.categories
        : r.category
          ? resolveInitialSelectedCategories(r.category, divisions)
          : [];
    setForm((current) => ({
      ...current,
      fullName: value.contactName ?? current.fullName,
      email: value.contactEmail ?? current.email,
      companyName: value.companyName ?? current.companyName,
      companyCountry: value.countryCode ?? current.companyCountry,
      buyerType: r.buyerType ?? current.buyerType,
      category: r.category ?? current.category,
      selectedCategories: restoredCats.length > 0 ? restoredCats : current.selectedCategories,
      notes: r.notes ?? current.notes,
      techPackReady: r.techPackReady === undefined ? current.techPackReady : r.techPackReady ? "yes" : "no",
      sampleRequired: r.sampleRequired === undefined ? current.sampleRequired : r.sampleRequired ? "yes" : "no",
      fabricSourcing: r.fabricSourcing ?? current.fabricSourcing,
      quantityBand: r.quantityBand ?? current.quantityBand,
      timeline: r.timeline ?? current.timeline,
      destinationCountry: r.destinationCountry ?? current.destinationCountry,
      targetPrice: r.targetPrice ?? current.targetPrice,
    }));
  }

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const errorKey = key === "selectedCategories" ? "category" : (key as string);
      if (!current[errorKey]) return current;
      const next = { ...current };
      delete next[errorKey];
      return next;
    });
  }

  const reqSnapshot = useMemo(() => requirementsFrom(form, divisions), [form, divisions]);

  const completeness = useMemo(
    () =>
      scoreBrief({
        requirements: reqSnapshot,
        company: { name: form.companyName, countryCode: form.companyCountry },
        contact: { fullName: form.fullName, email: form.email },
      }),
    [reqSnapshot, form.companyName, form.companyCountry, form.fullName, form.email],
  );

  const missing = useMemo(
    () =>
      missingItems({
        requirements: reqSnapshot,
        company: { name: form.companyName, countryCode: form.companyCountry },
        contact: { fullName: form.fullName, email: form.email },
      }),
    [reqSnapshot, form.companyName, form.companyCountry, form.fullName, form.email],
  );

  async function createDraft(): Promise<string | null> {
    setState("saving");
    setMessage("");
    try {
      const response = await fetch("/api/briefs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contact: {
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            phone: form.phone.trim() || undefined,
            roleTitle: form.roleTitle.trim() || undefined,
          },
          company: {
            name: form.companyName.trim(),
            website: form.companyWebsite.trim() || undefined,
            countryCode: form.companyCountry,
          },
          requirements: reqSnapshot,
          marketingConsent: form.marketing || undefined,
          source: typeof window !== "undefined" ? (new URLSearchParams(window.location.search).get("utm_source") ?? "website") : "website",
        }),
      });
      const data = (await response.json()) as { token: string; brief: Brief } | { error: { message: string } };
      if (!response.ok || "error" in data) {
        setState("error");
        setMessage("error" in data ? data.error.message : "We could not save your brief. Your answers are still here.");
        return null;
      }
      setToken(data.token);
      setBrief(data.brief);
      trackEvent("inquiry_form_start", { category: reqSnapshot.category || undefined });
      if (typeof window !== "undefined") {
        window.localStorage.setItem(DRAFT_TOKEN_KEY, data.token);
        const url = new URL(window.location.href);
        url.searchParams.set("draft", data.token);
        window.history.replaceState({}, "", url.toString());
      }
      setState("saved");
      return data.token;
    } catch {
      setState("error");
      setMessage("We could not save your brief. Your answers are still here. Please retry.");
      return null;
    }
  }

  async function patchDraft(existingToken: string): Promise<boolean> {
    setState("saving");
    setMessage("");
    try {
      const response = await fetch(`/api/briefs/${encodeURIComponent(existingToken)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          requirements: reqSnapshot,
          company: {
            name: form.companyName.trim(),
            website: form.companyWebsite.trim() || undefined,
            countryCode: form.companyCountry,
          },
          contact: {
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            phone: form.phone.trim() || undefined,
            roleTitle: form.roleTitle.trim() || undefined,
          },
        }),
      });
      const data = (await response.json()) as { brief: Brief } | { error: { message: string } };
      if (!response.ok || "error" in data) {
        setState("error");
        setMessage("error" in data ? data.error.message : "We could not save. Your answers are still here.");
        return false;
      }
      setBrief(data.brief);
      setState("saved");
      return true;
    } catch {
      setState("error");
      setMessage("We could not save. Your answers are still here. Please retry.");
      return false;
    }
  }

  async function next() {
    const found = validateStep(step, form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0];
      if (first) document.getElementById(`field-${first}`)?.focus();
      return;
    }
    if (step === 1) {
      if (!token) {
        const created = await createDraft();
        if (!created) return;
      } else {
        const saved = await patchDraft(token);
        if (!saved) {
          const recreated = await createDraft();
          if (!recreated) return;
        }
      }
    } else if (step < 4) {
      if (token) {
        const saved = await patchDraft(token);
        if (!saved) {
          const recreated = await createDraft();
          if (!recreated) return;
        }
      } else if (Object.keys(validateStep(1, form)).length === 0) {
        const recreated = await createDraft();
        if (!recreated) return;
      }
    }
    setStep((current) => Math.min(4, current + 1));
    setState("idle");
    document.getElementById("wizard-step-title")?.focus();
  }

  function back() {
    setStep((current) => Math.max(1, current - 1));
    setErrors({});
  }

  async function saveForLater() {
    if (!token) {
      const found = validateStep(1, form);
      if (Object.keys(found).length > 0) {
        setStep(1);
        setErrors(found);
        return;
      }
      await createDraft();
    } else {
      await patchDraft(token);
    }
  }

  async function submit() {
    const found = validateStep(4, form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    // Ensure a live server draft exists even if local memory server restarted mid-form
    let activeToken = token;
    if (!activeToken) {
      activeToken = await createDraft();
      if (!activeToken) return;
    } else {
      const saved = await patchDraft(activeToken);
      if (!saved) {
        activeToken = await createDraft();
        if (!activeToken) return;
      }
    }

    setState("submitting");
    setMessage("");
    try {
      const response = await fetch(`/api/briefs/${encodeURIComponent(activeToken)}/submit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: true, privacyConsent: true, marketingConsent: form.marketing }),
      });
      const data = (await response.json()) as { brief: Brief; token: string } | { error: { message: string } };
      if (!response.ok || "error" in data) {
        setState("error");
        setMessage("error" in data ? data.error.message : "We could not submit your brief. Your draft is preserved.");
        return;
      }
      setBrief(data.brief);
      setToken(data.token);
      setState("submitted");
      trackEvent("inquiry_form_submit", { category: reqSnapshot.category || undefined });
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(DRAFT_TOKEN_KEY);
        window.localStorage.removeItem(DRAFT_AUTOSAVE_KEY);
        const url = new URL(window.location.href);
        url.searchParams.delete("draft");
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      setState("error");
      setMessage(`We could not submit your brief. Your draft is preserved. Please retry or email ${site.email} or ${site.infoEmail}.`);
    }
  }

  if (state === "submitted" && brief) {
    return (
      <div className="card card-accent" dir="ltr" style={{ maxWidth: 680, margin: "0 auto", textAlign: "center", padding: "clamp(24px, 5vw, 48px)" }}>
        <p className="eyebrow" style={{ justifyContent: "center" }}>Brief received</p>
        <h2 className="num" style={{ fontSize: "clamp(1.7rem, 3vw, 2.3rem)", marginBottom: 10 }}>{brief.reference}</h2>
        <p className="lede" style={{ margin: "0 auto 20px" }}>
          {process.env.NEXT_PUBLIC_EXPERIMENT === "1"
            ? "Your brief was received. Rexyl desk staff will review it; buyer portal access will be emailed once approved."
            : "A named Rexyl coordinator will review your requirement and reply in writing. Your acknowledgment email is on its way."}
        </p>
        <div className="grid grid-2" style={{ textAlign: "left", marginBottom: 22 }}>
          <div className="card card-flat">
            <p className="stat-label">Response by</p>
            <p className="num" style={{ fontWeight: 600, margin: 0 }}>{formatDateTime(brief.slaDueAt)}</p>
            <p className="hint" style={{ margin: "4px 0 0" }}>Dhaka business hours</p>
          </div>
          <div className="card card-flat">
            <p className="stat-label">What happens next</p>
            <p className="small" style={{ margin: 0 }}>Triage, then a written decision: proceed, needs information, or decline with a reason.</p>
          </div>
        </div>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link href={`/status/${token}`} className="btn btn-primary">View brief status</Link>
          <Link href="/catalogue" className="btn">Browse catalogue</Link>
        </div>
        <p className="hint" style={{ marginTop: 16 }}>
          Keep this reference. You can return to your status page with the link above; no account is needed.
        </p>
      </div>
    );
  }

  const resumeUrl = token ? (origin ? `${origin}/brief?draft=${token}` : `/brief?draft=${token}`) : "";

  return (
    <div className="grid brief-wizard-layout" dir="ltr">
      <section className="card card-accent" aria-labelledby="wizard-step-title">
        {/* Clean 4-Step Visual Progress Stepper */}
        <ol className="brief-stepper" aria-label="Brief progress">
          {STEPS.map((s) => {
            const done = step > s.n;
            const current = step === s.n;
            return (
              <li key={s.n} className={`brief-step-item${current ? " is-current" : ""}${done ? " is-done" : ""}`}>
                <button
                  type="button"
                  className="brief-step-btn"
                  disabled={!done && !current}
                  onClick={() => {
                    if (done) {
                      setStep(s.n);
                      setErrors({});
                    }
                  }}
                >
                  <span className="brief-step-num num">{done ? "✓" : s.n}</span>
                  <span className="brief-step-label">{s.short}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="between" style={{ marginBottom: 18 }}>
          <div style={{ minWidth: 0 }}>
            <p className="eyebrow num" style={{ marginBottom: 4 }}>Step {step} of 4 · {STEPS[step - 1]?.title}</p>
            <h2 id="wizard-step-title" tabIndex={-1} style={{ fontSize: "clamp(1.35rem, 2.2vw, 1.75rem)", marginBottom: 0 }}>
              {STEPS[step - 1]?.title}
            </h2>
          </div>
          <span className="badge badge-brand num">{completeness}% complete</span>
        </div>

        {state === "loading" ? <p className="small muted">Loading your saved draft…</p> : null}
        {state === "error" && message ? (
          <div className="callout callout-danger" role="alert" style={{ marginBottom: 16 }}>{message}</div>
        ) : null}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (step < 4) void next();
            else void submit();
          }}
          noValidate
        >
          {step === 1 ? (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="hint" style={{ marginBottom: 16 }}>{STEPS[0].hint}</legend>
              <div className="grid grid-2">
                <Field id="fullName" label="Full name" error={errors.fullName} required>
                  <input id="field-fullName" dir="auto" className="input" value={form.fullName} onChange={(e) => update("fullName", e.target.value)} autoComplete="name" placeholder="e.g. Anna Lindqvist" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "err-fullName" : undefined} />
                </Field>
                <Field id="email" label="Business email" error={errors.email} required>
                  <input id="field-email" dir="ltr" className="input" type="email" value={form.email} onChange={(e) => update("email", e.target.value)} autoComplete="email" placeholder="you@company.com" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "err-email" : undefined} />
                </Field>
              </div>
              <div className="grid grid-2">
                <Field id="companyName" label="Company" error={errors.companyName} required>
                  <input id="field-companyName" dir="auto" className="input" value={form.companyName} onChange={(e) => update("companyName", e.target.value)} autoComplete="organization" placeholder="Company or brand name" aria-invalid={Boolean(errors.companyName)} aria-describedby={errors.companyName ? "err-companyName" : undefined} />
                </Field>
                <Field id="companyCountry" label="Company country" error={errors.companyCountry} required>
                  <select id="field-companyCountry" className="select" value={form.companyCountry} onChange={(e) => update("companyCountry", e.target.value)} aria-invalid={Boolean(errors.companyCountry)} aria-describedby={errors.companyCountry ? "err-companyCountry" : undefined}>
                    <option value="">Select a country</option>
                    {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                </Field>
              </div>
              <div className="grid grid-2">
                <Field id="buyerType" label="Buyer type (optional)">
                  <select id="field-buyerType" className="select" value={form.buyerType} onChange={(e) => update("buyerType", e.target.value)}>
                    <option value="">Select organisation type</option>
                    {BUYER_TYPES.map((code) => <option key={code} value={code}>{BUYER_TYPE_LABELS[code]}</option>)}
                  </select>
                </Field>
                <Field id="roleTitle" label="Role (optional)">
                  <input id="field-roleTitle" dir="auto" className="input" value={form.roleTitle} onChange={(e) => update("roleTitle", e.target.value)} autoComplete="organization-title" placeholder="e.g. Head of Sourcing" />
                </Field>
              </div>
              <div className="grid grid-2">
                <Field id="phone" label="Phone (optional)">
                  <input id="field-phone" dir="ltr" className="input" value={form.phone} onChange={(e) => update("phone", e.target.value)} autoComplete="tel" placeholder="+44 20 7946 0000" />
                </Field>
                <Field id="companyWebsite" label="Company website (optional)">
                  <input id="field-companyWebsite" dir="ltr" className="input" value={form.companyWebsite} onChange={(e) => update("companyWebsite", e.target.value)} placeholder="example.com" autoComplete="url" />
                </Field>
              </div>
            </fieldset>
          ) : null}

          {step === 2 ? (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="hint" style={{ marginBottom: 16 }}>{STEPS[1].hint}</legend>
              <Field
                id="category"
                label="Product categories (select one or multiple)"
                error={errors.category}
                hint={`Aligned with Rexyl's ${divisions.length} live product divisions. Choose whole divisions or specific subcategories.`}
                required
              >
                <MultiCategoryDropdown
                  divisions={divisions}
                  selected={form.selectedCategories}
                  onChange={(nextCats) => update("selectedCategories", nextCats)}
                  hasError={Boolean(errors.category)}
                />
              </Field>
              <Field id="notes" label="Describe the product" error={errors.notes} required hint="Fabric weight (GSM), construction, colours, trims, certifications or reference styles — whatever you would tell a colleague.">
                <textarea id="field-notes" dir="auto" className="textarea" rows={4} value={form.notes} onChange={(e) => update("notes", e.target.value)} maxLength={4000} placeholder="e.g. 220 GSM combed cotton piqué polo shirts in 3 colourways, S–3XL, with custom woven neck label and GOTS certification…" aria-invalid={Boolean(errors.notes)} aria-describedby={errors.notes ? "err-notes" : undefined} />
              </Field>
              <div className="grid grid-3" style={{ gap: 14 }}>
                <Field id="fabricSourcing" label="Fabric sourcing">
                  <select id="field-fabricSourcing" className="select" value={form.fabricSourcing} onChange={(e) => update("fabricSourcing", e.target.value)}>
                    <option value="">Not decided yet</option>
                    {FABRIC_SOURCING.map((code) => <option key={code} value={code}>{FABRIC_LABELS[code]}</option>)}
                  </select>
                </Field>
                <Field id="techPackReady" label="Tech pack ready?">
                  <select id="field-techPackReady" className="select" value={form.techPackReady} onChange={(e) => update("techPackReady", e.target.value)}>
                    <option value="">Not sure</option><option value="yes">Yes</option><option value="no">No, not yet</option>
                  </select>
                </Field>
                <Field id="sampleRequired" label="Sample required?">
                  <select id="field-sampleRequired" className="select" value={form.sampleRequired} onChange={(e) => update("sampleRequired", e.target.value)}>
                    <option value="">Not sure</option><option value="yes">Yes</option><option value="no">No</option>
                  </select>
                </Field>
              </div>
            </fieldset>
          ) : null}

          {step === 3 ? (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="hint" style={{ marginBottom: 16 }}>{STEPS[2].hint}</legend>
              <Field id="quantityBand" label="Quantity band" error={errors.quantityBand} required>
                <select id="field-quantityBand" className="select" value={form.quantityBand} onChange={(e) => update("quantityBand", e.target.value)} aria-invalid={Boolean(errors.quantityBand)} aria-describedby={errors.quantityBand ? "err-quantityBand" : undefined}>
                  <option value="">Select a band</option>
                  {QUANTITY_BANDS.map((code) => <option key={code} value={code}>{QUANTITY_LABELS[code]}</option>)}
                </select>
              </Field>
              <div className="grid grid-2">
                <Field id="timeline" label="Target timeline" error={errors.timeline} required>
                  <select id="field-timeline" className="select" value={form.timeline} onChange={(e) => update("timeline", e.target.value)} aria-invalid={Boolean(errors.timeline)} aria-describedby={errors.timeline ? "err-timeline" : undefined}>
                    <option value="">Select a timeline</option>
                    {TIMELINES.map((code) => <option key={code} value={code}>{TIMELINE_LABELS[code]}</option>)}
                  </select>
                </Field>
                <Field id="destinationCountry" label="Destination country" error={errors.destinationCountry} required>
                  <select id="field-destinationCountry" className="select" value={form.destinationCountry} onChange={(e) => update("destinationCountry", e.target.value)} aria-invalid={Boolean(errors.destinationCountry)} aria-describedby={errors.destinationCountry ? "err-destinationCountry" : undefined}>
                    <option value="">Select a country</option>
                    {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                  </select>
                </Field>
              </div>
              <Field id="targetPrice" label="Target price note (optional)" hint="For your own context only. Rexyl confirms pricing in writing after technical review.">
                <input id="field-targetPrice" dir="auto" className="input" value={form.targetPrice} onChange={(e) => update("targetPrice", e.target.value)} placeholder="e.g. Target FOB $6.50–$7.50 / pc" maxLength={160} />
              </Field>
            </fieldset>
          ) : null}

          {step === 4 ? (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="hint" style={{ marginBottom: 16 }}>{STEPS[3].hint}</legend>
              <div className="card card-flat" style={{ marginBottom: 18 }}>
                <div className="between" style={{ marginBottom: 12 }}>
                  <h3 style={{ fontSize: "1.02rem", margin: 0 }}>Brief summary</h3>
                  <div className="row" style={{ gap: 6 }}>
                    {[1, 2, 3].map((n) => (
                      <button key={n} type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(n)}>
                        Edit step {n}
                      </button>
                    ))}
                  </div>
                </div>
                <dl className="small brief-summary-dl">
                  <dt className="muted">Contact</dt>
                  <dd dir="auto">{form.fullName} · {form.email}{form.phone ? ` · ${form.phone}` : ""}</dd>
                  <dt className="muted">Company</dt>
                  <dd dir="auto">{form.companyName} · {form.companyCountry}{form.buyerType ? ` · ${BUYER_TYPE_LABELS[form.buyerType as keyof typeof BUYER_TYPE_LABELS]}` : ""}</dd>
                  <dt className="muted">Categories</dt>
                  <dd>
                    {form.selectedCategories.length > 0 ? (
                      <div className="brief-summary-pills">
                        {form.selectedCategories.map((cat) => (
                          <span key={cat} className="badge badge-info">{cat}</span>
                        ))}
                      </div>
                    ) : (
                      CATEGORY_LABELS[form.category as keyof typeof CATEGORY_LABELS] ?? "—"
                    )}
                  </dd>
                  <dt className="muted">Quantity</dt>
                  <dd>{QUANTITY_LABELS[form.quantityBand as keyof typeof QUANTITY_LABELS] ?? "—"}</dd>
                  <dt className="muted">Timeline</dt>
                  <dd>{TIMELINE_LABELS[form.timeline as keyof typeof TIMELINE_LABELS] ?? "—"}</dd>
                  <dt className="muted">Destination</dt>
                  <dd>{form.destinationCountry || "—"}</dd>
                  {form.notes ? (
                    <>
                      <dt className="muted">Product notes</dt>
                      <dd dir="auto" style={{ whiteSpace: "pre-wrap" }}>{form.notes}</dd>
                    </>
                  ) : null}
                </dl>
              </div>

              {/* Clean Stacked Consent Cards — zero inline collision */}
              <div className="brief-consent-stack">
                <label className={`check brief-consent-card${errors.privacy ? " is-invalid" : ""}`}>
                  <input
                    id="field-privacy"
                    type="checkbox"
                    checked={form.privacy}
                    onChange={(e) => update("privacy", e.target.checked)}
                    aria-invalid={Boolean(errors.privacy)}
                    aria-describedby={errors.privacy ? "err-privacy" : undefined}
                  />
                  <span className="small">
                    <strong>Required:</strong> I agree that Rexyl Textile Limited may use these details to respond to my sourcing inquiry, as described in the{" "}
                    <Link href="/privacy">Privacy Notice</Link> (version 2026-01).
                  </span>
                </label>
                {errors.privacy ? <p className="field-error" id="err-privacy" role="alert" style={{ margin: 0 }}>{errors.privacy}</p> : null}

                <label className="check brief-consent-card">
                  <input
                    type="checkbox"
                    checked={form.marketing}
                    onChange={(e) => update("marketing", e.target.checked)}
                  />
                  <span className="small muted">
                    <strong style={{ color: "var(--ink)" }}>Optional:</strong> Send me occasional sourcing updates and seasonal production capacity notes. I can unsubscribe at any time.
                  </span>
                </label>
              </div>

              <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
                Submission creates your tracked record immediately. You will receive a reference number and a committed response-by date.
              </p>
            </fieldset>
          ) : null}

          <div className="between brief-actions-bar">
            <div className="row">
              {step > 1 ? <button type="button" className="btn" onClick={back}>Back</button> : null}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void saveForLater()} disabled={state === "saving" || state === "submitting"}>
                {state === "saving" ? "Saving…" : "Save and finish later"}
              </button>
              {form.fullName || form.email || form.notes || form.selectedCategories.length > 0 ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearDraft} disabled={state === "saving" || state === "submitting"}>
                  Start fresh
                </button>
              ) : null}
            </div>
            <button type="submit" className="btn btn-primary" disabled={state === "saving" || state === "submitting"}>
              {step === 4 ? (state === "submitting" ? "Submitting…" : "Submit sourcing brief") : state === "saving" ? "Saving…" : "Continue →"}
            </button>
          </div>
          {state === "saved" ? <p className="hint" role="status" style={{ marginTop: 10, marginBottom: 0 }}>Saved. Your draft is linked to this browser.</p> : null}
        </form>
      </section>

      <aside className="stack">
        <div className="card">
          <div className="between" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Completeness</h3>
            <strong className="num small">{completeness}%</strong>
          </div>
          <div role="progressbar" aria-valuenow={completeness} aria-valuemin={0} aria-valuemax={100} aria-label="Brief completeness" style={{ height: 8, borderRadius: 999, background: "var(--surface-2)", overflow: "hidden", marginBottom: 10 }}>
            <div style={{ width: `${completeness}%`, height: "100%", background: completeness >= 80 ? "var(--ok)" : completeness >= 50 ? "var(--red)" : "var(--danger)", transition: "width 200ms ease" }} />
          </div>
          <p className="small muted" style={{ marginBottom: missing.length ? 10 : 0 }}>
            {completeness >= 80 ? "Complete enough for immediate qualification." : "Enough to submit at 50%. More detail means a faster, more accurate answer."}
          </p>
          {missing.length > 0 ? (
            <>
              <p className="small" style={{ marginBottom: 4 }}><strong>Still missing</strong></p>
              <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                {missing.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </>
          ) : null}
        </div>

        {form.selectedCategories.length > 0 ? (
          <div className="card card-flat">
            <h3 style={{ marginBottom: 8 }}>Selected categories ({form.selectedCategories.length})</h3>
            <div className="brief-summary-pills">
              {form.selectedCategories.map((cat) => (
                <span key={cat} className="badge badge-brand">{cat}</span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="card card-flat">
          <h3>What we do with this</h3>
          <p className="small" style={{ marginBottom: 8 }}>
            Your brief is reviewed directly by our Dhaka merchandising desk. No price, MOQ, lead time or certification is promised automatically online.
          </p>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Reference format: <span className="num">RX-2026-000000</span>. You can withdraw before review from your status page.
          </p>
        </div>

        {token ? (
          <div className="card card-flat">
            <div className="between" style={{ marginBottom: 6 }}>
              <h3 style={{ margin: 0 }}>Resume link</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  if (resumeUrl && typeof navigator !== "undefined" && navigator.clipboard) {
                    void navigator.clipboard.writeText(resumeUrl).then(() => {
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    });
                  }
                }}
              >
                {copiedLink ? "Copied ✓" : "Copy link"}
              </button>
            </div>
            <p className="small muted" style={{ marginBottom: 8 }}>Keep this link to resume your draft or check status anytime — no account required.</p>
            <code className="small" style={{ display: "block", wordBreak: "break-all", background: "var(--surface-2)", padding: 10, borderRadius: 4 }}>
              {resumeUrl}
            </code>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  required,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label className="label" htmlFor={`field-${id}`}>
        {label} {required ? <span style={{ color: "var(--danger)" }} aria-hidden="true">*</span> : null}
      </label>
      {children}
      {hint ? <p className="hint" style={{ margin: "4px 0 0" }}>{hint}</p> : null}
      {error ? <p className="field-error" id={`err-${id}`} role="alert">{error}</p> : null}
    </div>
  );
}
