"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { DppPartyKind } from "@/lib/types";

type ProductChoice = {
  id: string;
  gtin: string;
  sku: string | null;
  styleCode: string | null;
  productName: string | null;
};

type PartyChoice = {
  id: string;
  name: string;
  partyKind: DppPartyKind;
};

type ApiFailure = { error?: { message?: string } };

async function postJson<T>(path: string, value: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(value),
  });
  const result = await response.json() as T & ApiFailure;
  if (!response.ok) throw new Error(result.error?.message ?? "The request could not be completed.");
  return result;
}

export function DppCreateForm({
  products,
  parties,
}: {
  products: ProductChoice[];
  parties: PartyChoice[];
}) {
  const router = useRouter();
  const [productId, setProductId] = useState(products.length ? "" : "__new");
  const [partyId, setPartyId] = useState(parties.length ? "" : "__new");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function createPassport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setPending(true);
    setError("");

    try {
      let selectedProductId = productId;
      if (productId === "__new") {
        let responsiblePartyId = partyId;
        if (partyId === "__new") {
          const party = await postJson<{ party: { id: string } }>("/api/dpp/parties", {
            partyKind: formData.get("partyKind"),
            name: formData.get("partyName"),
            countryCode: formData.get("partyCountry") || undefined,
          });
          responsiblePartyId = party.party.id;
        }
        const product = await postJson<{ product: { id: string } }>("/api/dpp/products", {
          gtin: formData.get("gtin"),
          sku: formData.get("sku") || undefined,
          styleCode: formData.get("styleCode") || undefined,
          productName: formData.get("productName") || undefined,
          responsiblePartyId,
        });
        selectedProductId = product.product.id;
      }

      const rawWeight = String(formData.get("fabricWeightGsm") ?? "").trim();
      const response = await postJson<{ passport: { id: string } }>("/api/dpp/passports", {
        productId: selectedProductId,
        batchLot: formData.get("batchLot"),
        productionDate: formData.get("productionDate") || undefined,
        fabricWeightGsm: rawWeight ? Number(rawWeight) : undefined,
        orderId: formData.get("orderId") || undefined,
        briefId: formData.get("briefId") || undefined,
      });
      router.push(`/admin/dpp/${response.passport.id}`);
      router.refresh();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "The passport could not be created.";
      setError(productId === "__new"
        ? `${message} If a party or product was saved before this error, return to the list and continue with the saved record.`
        : message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="card dpp-form-card" onSubmit={createPassport}>
      <div className="dpp-form-intro">
        <p className="eyebrow">Record setup</p>
        <h2>Identify the product and batch</h2>
        <p className="muted">Required identifiers are validated by the server before records are saved.</p>
      </div>

      <div className="field">
        <label className="label" htmlFor="dpp-product-choice">Product record</label>
        <select
          className="select"
          id="dpp-product-choice"
          required
          value={productId}
          onChange={(event) => setProductId(event.currentTarget.value)}
        >
          {products.length ? <option value="" disabled>Select a product record</option> : null}
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {[product.productName, product.styleCode, product.sku, product.gtin].filter(Boolean).join(" · ")}
            </option>
          ))}
          <option value="__new">Create a new product record</option>
        </select>
      </div>

      {productId === "__new" ? (
        <section className="dpp-form-section" aria-labelledby="dpp-new-product-title">
          <h3 id="dpp-new-product-title">New product identification</h3>
          <div className="dpp-form-grid">
            <div className="field">
              <label className="label" htmlFor="dpp-gtin">GTIN</label>
              <input className="input" id="dpp-gtin" name="gtin" inputMode="numeric" autoComplete="off" required />
              <span className="hint">Enter the real GTIN; its check digit is validated before saving.</span>
            </div>
            <div className="field">
              <label className="label" htmlFor="dpp-product-name">Product name</label>
              <input className="input" id="dpp-product-name" name="productName" maxLength={200} />
            </div>
            <div className="field">
              <label className="label" htmlFor="dpp-style-code">Style code</label>
              <input className="input" id="dpp-style-code" name="styleCode" maxLength={100} />
            </div>
            <div className="field">
              <label className="label" htmlFor="dpp-sku">SKU</label>
              <input className="input" id="dpp-sku" name="sku" maxLength={100} />
            </div>
          </div>

          <div className="field">
            <label className="label" htmlFor="dpp-party-choice">Responsible party</label>
            <select
              className="select"
              id="dpp-party-choice"
              required
              value={partyId}
              onChange={(event) => setPartyId(event.currentTarget.value)}
            >
              {parties.length ? <option value="" disabled>Select a responsible party</option> : null}
              {parties.map((party) => <option key={party.id} value={party.id}>{party.name} · {party.partyKind}</option>)}
              <option value="__new">Add a responsible party</option>
            </select>
          </div>

          {partyId === "__new" ? (
            <div className="dpp-form-grid">
              <div className="field">
                <label className="label" htmlFor="dpp-party-name">Party name</label>
                <input className="input" id="dpp-party-name" name="partyName" required maxLength={200} />
              </div>
              <div className="field">
                <label className="label" htmlFor="dpp-party-kind">Party type</label>
                <select className="select" id="dpp-party-kind" name="partyKind" defaultValue="" required>
                  <option value="" disabled>Select a party type</option>
                  <option value="BRAND">Brand</option>
                  <option value="SUPPLIER">Supplier</option>
                  <option value="MANUFACTURER">Manufacturer</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="dpp-party-country">Country code</label>
                <input className="input" id="dpp-party-country" name="partyCountry" maxLength={2} autoComplete="country" />
                <span className="hint">Optional ISO 3166-1 alpha-2 code.</span>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="dpp-form-section" aria-labelledby="dpp-batch-title">
        <h3 id="dpp-batch-title">Batch / lot</h3>
        <div className="dpp-form-grid">
          <div className="field">
            <label className="label" htmlFor="dpp-batch-lot">Batch / lot identifier</label>
            <input className="input" id="dpp-batch-lot" name="batchLot" required maxLength={100} autoComplete="off" />
          </div>
          <div className="field">
            <label className="label" htmlFor="dpp-production-date">Production date</label>
            <input className="input" id="dpp-production-date" name="productionDate" type="date" />
          </div>
          <div className="field">
            <label className="label" htmlFor="dpp-fabric-weight">Fabric weight (GSM)</label>
            <input className="input" id="dpp-fabric-weight" name="fabricWeightGsm" type="number" min="0.01" max="10000" step="any" />
          </div>
          <div className="field">
            <label className="label" htmlFor="dpp-order-id">Linked order ID</label>
            <input className="input" id="dpp-order-id" name="orderId" autoComplete="off" />
            <span className="hint">Optional existing record UUID.</span>
          </div>
          <div className="field">
            <label className="label" htmlFor="dpp-brief-id">Linked sourcing brief ID</label>
            <input className="input" id="dpp-brief-id" name="briefId" autoComplete="off" />
            <span className="hint">Optional existing record UUID.</span>
          </div>
        </div>
      </section>

      <p className="dpp-form-note">
        New product and party records are saved before the batch passport. If a later step fails, the error will identify that partial creation so you can continue with the saved product.
      </p>
      {error ? <p className="dpp-form-message dpp-form-error" role="alert">{error}</p> : null}
      <div className="row">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Creating record…" : "Create draft passport"}
        </button>
        <span className="hint">A new passport starts with unverified sections; this does not assert product compliance.</span>
      </div>
    </form>
  );
}
