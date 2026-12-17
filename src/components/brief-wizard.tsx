"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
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
];

const STEPS = [
  { n: 1, title: "You", hint: "We use this only to reply to your brief. No account needed." },
  { n: 2, title: "The product", hint: "Describe it the way you'd describe it to a colleague. A tech pack is helpful but not required." },
  { n: 3, title: "The order", hint: "Bands are enough. Exact figures can be confirmed later." },
  { n: 4, title: "Review & consent", hint: "Check the details, then submit. You will receive a reference number immediately." },
] as const;

function requirementsFrom(form: FormState): Requirements {
  return {
    category: form.category ? (form.category as Requirements["category"]) : undefined,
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Enter a valid email address.";
    if (form.companyName.trim().length < 2) errors.companyName = "Please enter your company name.";
    if (!/^[A-Za-z]{2}$/.test(form.companyCountry)) errors.companyCountry = "Choose the company's country.";
  }
  if (step === 2) {
    if (!form.category) errors.category = "Choose a category, or select Other / not sure.";
    if (form.notes.trim().length < 20) errors.notes = "Please describe the product in at least 20 characters.";
  }
  if (step === 3) {
    if (!form.quantityBand) errors.quantityBand = "Choose a quantity band.";
    if (!form.timeline) errors.timeline = "Choose a timeline.";
    if (!/^[A-Za-z]{2}$/.test(form.destinationCountry)) errors.destinationCountry = "Choose the destination country.";
  }
  if (step === 4 && !form.privacy) {
    errors.privacy = "Privacy consent is required to submit.";
  }
  return errors;
}

export function BriefWizard({
  initialCategory,
  initialNotes,
  initialFabric,
  initialBuyerType,
  initialToken,
}: {
  initialCategory?: string;
  initialNotes?: string;
  initialFabric?: string;
  initialBuyerType?: string;
  initialToken?: string;
}) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>({
    ...INITIAL,
    category: initialCategory && (CATEGORIES as readonly string[]).includes(initialCategory) ? initialCategory : "",
    notes: initialNotes ? initialNotes.slice(0, 4000) : "",
    fabricSourcing: initialFabric && (FABRIC_SOURCING as readonly string[]).includes(initialFabric) ? initialFabric : "",
    buyerType: initialBuyerType && (BUYER_TYPES as readonly string[]).includes(initialBuyerType) ? initialBuyerType : "",
  });
  const [token, setToken] = useState<string | null>(initialToken ?? null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "loading" | "saving" | "saved" | "submitting" | "submitted" | "error">(initialToken ? "loading" : "idle");
  const [message, setMessage] = useState("");

  /* Resume a draft from ?draft= or from the browser. */
  useEffect(() => {
    const stored = typeof window !== "undefined" ? window.localStorage.getItem("rexyl_draft_token") : null;
    const candidate = initialToken ?? stored;
    if (!candidate) return;
    if (!initialToken) setToken(candidate);
    setState("loading");
    void (async () => {
      try {
        const response = await fetch(`/api/briefs/${encodeURIComponent(candidate)}`);
        if (!response.ok) throw new Error("Draft not found");
        const data = (await response.json()) as { brief: Brief };
        applyBrief(data.brief);
        setToken(candidate);
        setState("idle");
      } catch {
        if (typeof window !== "undefined") window.localStorage.removeItem("rexyl_draft_token");
        setState("idle");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  function applyBrief(value: Brief) {
    setBrief(value);
    const r = value.requirements ?? {};
    setForm((current) => ({
      ...current,
      fullName: value.contactName ?? current.fullName,
      email: value.contactEmail ?? current.email,
      companyName: value.companyName ?? current.companyName,
      companyCountry: value.countryCode ?? current.companyCountry,
      buyerType: r.buyerType ?? current.buyerType,
      category: r.category ?? current.category,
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
      if (!current[key as string]) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  }

  const completeness = useMemo(
    () =>
      scoreBrief({
        requirements: requirementsFrom(form),
        company: { name: form.companyName, countryCode: form.companyCountry },
        contact: { fullName: form.fullName, email: form.email },
      }),
    [form],
  );

  const missing = useMemo(
    () =>
      missingItems({
        requirements: requirementsFrom(form),
        company: { name: form.companyName, countryCode: form.companyCountry },
        contact: { fullName: form.fullName, email: form.email },
      }),
    [form],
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
          requirements: requirementsFrom(form),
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
      trackEvent("inquiry_form_start", { category: form.category || undefined });
      if (typeof window !== "undefined") {
        window.localStorage.setItem("rexyl_draft_token", data.token);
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
          requirements: requirementsFrom(form),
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
        if (!saved) return;
      }
    } else if (step < 4 && token) {
      const saved = await patchDraft(token);
      if (!saved) return;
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
      await createDraft();
    } else {
      await patchDraft(token);
    }
  }

  async function submit() {
    const found = validateStep(4, form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (!token) return;
    const saved = await patchDraft(token);
    if (!saved) return;
    setState("submitting");
    setMessage("");
    try {
      const response = await fetch(`/api/briefs/${encodeURIComponent(token)}/submit`, {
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
      trackEvent("inquiry_form_submit", { category: form.category || undefined });
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("rexyl_draft_token");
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
      <div className="card card-accent" style={{ maxWidth: 680, margin: "0 auto", textAlign: "center", padding: "clamp(24px, 5vw, 48px)" }}>
        <p className="eyebrow" style={{ justifyContent: "center" }}>Brief received</p>
        <h1 className="num" style={{ fontSize: "clamp(1.7rem, 3vw, 2.3rem)" }}>{brief.reference}</h1>
        <p className="lede" style={{ margin: "0 auto 20px" }}>
          {process.env.NEXT_PUBLIC_EXPERIMENT === "1"
            ? "Your brief was received. Rexyl desk staff will review it; portal access will be emailed after Rexyl desk review."
            : "A named Rexyl coordinator will review your requirement and reply in writing. Your acknowledgment email is on its way."}
        </p>
        <div className="grid grid-2" style={{ textAlign: "left", marginBottom: 22 }}>
          <div className="card card-flat">
            <p className="stat-label">Response by</p>
            <p className="num" style={{ fontWeight: 600, margin: 0 }}>{formatDateTime(brief.slaDueAt)}</p>
            <p className="hint">Dhaka business hours</p>
          </div>
          <div className="card card-flat">
            <p className="stat-label">What happens next</p>
            <p className="small" style={{ margin: 0 }}>Triage, then a written decision: proceed, needs information, or decline with a reason.</p>
          </div>
        </div>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link href={`/status/${token}`} className="btn btn-primary">View brief status</Link>
          <Link href="/" className="btn">Back to home</Link>
        </div>
        <p className="hint" style={{ marginTop: 16 }}>
          Keep this reference. You can return to your status page with the link above; no account is needed.
        </p>
      </div>
    );
  }

  return (
    <div className="grid brief-wizard-layout">
      <section className="card card-accent" aria-labelledby="wizard-step-title">
        <div className="between" style={{ marginBottom: 18 }}>
          <div>
            <p className="eyebrow num" style={{ marginBottom: 4 }}>Step {step} of 4 · {STEPS[step - 1]?.title}</p>
            <h1 id="wizard-step-title" tabIndex={-1} style={{ fontSize: "clamp(1.4rem, 2.4vw, 1.9rem)", marginBottom: 0 }}>
              {STEPS[step - 1]?.title}
            </h1>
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
              <Field id="fullName" label="Full name" error={errors.fullName} required>
                <input id="field-fullName" className="input" value={form.fullName} onChange={(e) => update("fullName", e.target.value)} autoComplete="name" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "err-fullName" : undefined} />
              </Field>
              <Field id="email" label="Business email" error={errors.email} required>
                <input id="field-email" className="input" type="email" value={form.email} onChange={(e) => update("email", e.target.value)} autoComplete="email" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "err-email" : undefined} />
              </Field>
              <div className="grid grid-2">
                <Field id="companyName" label="Company" error={errors.companyName} required>
                  <input id="field-companyName" className="input" value={form.companyName} onChange={(e) => update("companyName", e.target.value)} autoComplete="organization" aria-invalid={Boolean(errors.companyName)} aria-describedby={errors.companyName ? "err-companyName" : undefined} />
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
                  <input id="field-roleTitle" className="input" value={form.roleTitle} onChange={(e) => update("roleTitle", e.target.value)} autoComplete="organization-title" />
                </Field>
              </div>
              <div className="grid grid-2">
                <Field id="phone" label="Phone (optional)">
                  <input id="field-phone" className="input" value={form.phone} onChange={(e) => update("phone", e.target.value)} autoComplete="tel" />
                </Field>
                <Field id="companyWebsite" label="Company website (optional)">
                  <input id="field-companyWebsite" className="input" value={form.companyWebsite} onChange={(e) => update("companyWebsite", e.target.value)} placeholder="example.com" autoComplete="url" />
                </Field>
              </div>
            </fieldset>
          ) : null}

          {step === 2 ? (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="hint" style={{ marginBottom: 16 }}>{STEPS[1].hint}</legend>
              <Field id="category" label="Category" error={errors.category} required>
                <select id="field-category" className="select" value={form.category} onChange={(e) => update("category", e.target.value)} aria-invalid={Boolean(errors.category)} aria-describedby={errors.category ? "err-category" : undefined}>
                  <option value="">Select a category</option>
                  {CATEGORIES.map((code) => <option key={code} value={code}>{CATEGORY_LABELS[code]}</option>)}
                </select>
              </Field>
              <Field id="notes" label="Describe the product" error={errors.notes} required hint="Fabric, construction, colours, reference styles — whatever you would tell a colleague.">
                <textarea id="field-notes" className="textarea" value={form.notes} onChange={(e) => update("notes", e.target.value)} maxLength={4000} aria-invalid={Boolean(errors.notes)} aria-describedby={errors.notes ? "err-notes" : undefined} />
              </Field>
              <div className="grid grid-2">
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
              </div>
              <Field id="sampleRequired" label="Sample required before an order?">
                <select id="field-sampleRequired" className="select" value={form.sampleRequired} onChange={(e) => update("sampleRequired", e.target.value)}>
                  <option value="">Not sure</option><option value="yes">Yes</option><option value="no">No</option>
                </select>
              </Field>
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
              <Field id="targetPrice" label="Target price note (optional)" hint="For your own context only. Rexyl does not quote or confirm a price online.">
                <input id="field-targetPrice" className="input" value={form.targetPrice} onChange={(e) => update("targetPrice", e.target.value)} maxLength={160} />
              </Field>
            </fieldset>
          ) : null}

          {step === 4 ? (
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="hint" style={{ marginBottom: 16 }}>{STEPS[3].hint}</legend>
              <div className="card card-flat" style={{ marginBottom: 16 }}>
                <h3 style={{ fontSize: "1rem" }}>Summary</h3>
                <dl className="small" style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "6px 12px", margin: 0 }}>
                  <dt className="muted">Contact</dt><dd style={{ margin: 0 }}>{form.fullName} · {form.email}</dd>
                  <dt className="muted">Company</dt><dd style={{ margin: 0 }}>{form.companyName} · {form.companyCountry}{form.buyerType ? ` · ${BUYER_TYPE_LABELS[form.buyerType as keyof typeof BUYER_TYPE_LABELS]}` : ""}</dd>
                  <dt className="muted">Product</dt><dd style={{ margin: 0 }}>{CATEGORY_LABELS[form.category as keyof typeof CATEGORY_LABELS] ?? "—"}</dd>
                  <dt className="muted">Quantity</dt><dd style={{ margin: 0 }}>{QUANTITY_LABELS[form.quantityBand as keyof typeof QUANTITY_LABELS] ?? "—"}</dd>
                  <dt className="muted">Timeline</dt><dd style={{ margin: 0 }}>{TIMELINE_LABELS[form.timeline as keyof typeof TIMELINE_LABELS] ?? "—"}</dd>
                  <dt className="muted">Destination</dt><dd style={{ margin: 0 }}>{form.destinationCountry || "—"}</dd>
                </dl>
                <div style={{ marginTop: 12 }}>
                  {[1, 2, 3].map((n) => (
                    <button key={n} type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(n)}>Edit step {n}</button>
                  ))}
                </div>
              </div>
              <label className="check">
                <input type="checkbox" checked={form.privacy} onChange={(e) => update("privacy", e.target.checked)} aria-invalid={Boolean(errors.privacy)} aria-describedby={errors.privacy ? "err-privacy" : undefined} />
                <span className="small">
                  I agree that Rexyl Textile Limited may use these details to respond to my inquiry, as described in the{" "}
                  <Link href="/privacy">Privacy Notice</Link> (version 2026-01). This is required.
                </span>
              </label>
              {errors.privacy ? <p className="field-error" id="err-privacy">{errors.privacy}</p> : null}
              <label className="check">
                <input type="checkbox" checked={form.marketing} onChange={(e) => update("marketing", e.target.checked)} />
                <span className="small">Optional: send me occasional sourcing updates. I can unsubscribe at any time.</span>
              </label>
              <p className="hint">Submission creates the record immediately. You will get a reference number and a response-by date.</p>
            </fieldset>
          ) : null}

          <div className="between" style={{ marginTop: 22, gap: 10 }}>
            <div className="row">
              {step > 1 ? <button type="button" className="btn" onClick={back}>Back</button> : null}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void saveForLater()} disabled={state === "saving" || state === "submitting"}>
                {state === "saving" ? "Saving…" : "Save and finish later"}
              </button>
            </div>
            <button type="submit" className="btn btn-primary" disabled={state === "saving" || state === "submitting"}>
              {step === 4 ? (state === "submitting" ? "Submitting…" : "Submit sourcing brief") : state === "saving" ? "Saving…" : "Continue"}
            </button>
          </div>
          {state === "saved" ? <p className="hint" role="status" style={{ marginTop: 10 }}>Saved. Your draft is linked to this browser.</p> : null}
        </form>
      </section>

      <aside className="stack">
        <div className="card">
          <h3>Completeness</h3>
          <div role="progressbar" aria-valuenow={completeness} aria-valuemin={0} aria-valuemax={100} aria-label="Brief completeness" style={{ height: 8, borderRadius: 2, background: "var(--surface-2)", overflow: "hidden", marginBottom: 10 }}>
            <div style={{ width: `${completeness}%`, height: "100%", background: completeness >= 80 ? "var(--ok)" : completeness >= 50 ? "var(--red)" : "var(--danger)" }} />
          </div>
          <p className="small muted" style={{ marginBottom: missing.length ? 8 : 0 }}>
            {completeness >= 80 ? "Complete enough for qualification." : "Enough to submit at 50%. More detail means a faster, better answer."}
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
        <div className="card card-flat">
          <h3>What we do with this</h3>
          <p className="small" style={{ marginBottom: 8 }}>Your brief is used to respond to your inquiry and is visible only to the Rexyl desk. No price, MOQ, lead time or certification is promised online.</p>
          <p className="small muted" style={{ marginBottom: 0 }}>Reference format: RX-2026-000000. You can withdraw before review from the status page.</p>
        </div>
        {token ? (
          <div className="card card-flat">
            <h3>Resume link</h3>
            <p className="small muted">Keep this link. It is the key to your draft and status page — no account needed.</p>
            <code className="small" style={{ display: "block", wordBreak: "break-all", background: "var(--surface-2)", padding: 10, borderRadius: 2 }}>
              {typeof window !== "undefined" ? `${window.location.origin}/brief?draft=${token}` : `/brief?draft=${token}`}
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
      {hint ? <p className="hint" style={{ margin: 0 }}>{hint}</p> : null}
      {error ? <p className="field-error" id={`err-${id}`} role="alert">{error}</p> : null}
    </div>
  );
}
