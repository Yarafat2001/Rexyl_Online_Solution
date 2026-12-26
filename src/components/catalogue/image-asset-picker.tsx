"use client";

import { useRef, useState } from "react";

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5" />
      <path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}

/**
 * Dual-mode image selector supporting BOTH direct file upload (/api/catalogue/upload)
 * and manual image URL/path entry, with live thumbnail preview.
 */
export function ImageAssetPicker({
  id,
  label,
  value,
  onChange,
  placeholder = "/images/catalogue/... or https://...",
  required = false,
  compact = false,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
  required?: boolean;
  compact?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | null | undefined) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/catalogue/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as { url?: string; error?: { message?: string } } | null;
      if (!res.ok || !data?.url) {
        throw new Error(data?.error?.message ?? `Upload failed (${res.status}).`);
      }
      onChange(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className={`img-picker${compact ? " is-compact" : ""}`}>
      {label ? (
        <label className="label" htmlFor={id}>
          {label}
        </label>
      ) : null}

      <div className="img-picker-row">
        <div className="img-picker-preview" aria-hidden="true">
          {value ? (
            <img src={value} alt="" />
          ) : (
            <span>No img</span>
          )}
        </div>

        <div className="img-picker-controls">
          <div className="img-picker-input-bar">
            <input
              id={id}
              className="input"
              value={value}
              onChange={(e) => {
                setError(null);
                onChange(e.target.value);
              }}
              placeholder={placeholder}
              required={required}
              aria-label={label ?? "Image URL or uploaded path"}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="sr-only"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            <button
              type="button"
              className="btn btn-sm img-picker-upload-btn"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              <UploadIcon />
              <span>{uploading ? "Uploading…" : "Upload"}</span>
            </button>
            {value ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onChange("")}
                title="Clear image"
              >
                Clear
              </button>
            ) : null}
          </div>
          {error ? <p className="field-error" style={{ margin: "4px 0 0", fontSize: "0.78rem" }}>{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
