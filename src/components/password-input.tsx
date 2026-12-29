"use client";

import { useState } from "react";

function EyeIcon({ crossed = false }: { crossed?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {crossed ? (
        <>
          <path d="M3 3l18 18" />
          <path d="M10.6 10.7a2 2 0 0 0 2.7 2.7" />
          <path d="M9.9 5.2A10.4 10.4 0 0 1 12 5c5.2 0 8.8 4.4 9.7 6.4a11.7 11.7 0 0 1-2.5 3.4" />
          <path d="M6.2 6.4A11.8 11.8 0 0 0 2.3 11.4C3.2 13.4 6.8 17.8 12 17.8c1 0 2-.2 2.9-.5" />
        </>
      ) : (
        <>
          <path d="M2.3 12.6C3.2 10.6 6.8 6.2 12 6.2s8.8 4.4 9.7 6.4c-.9 2-4.5 6.4-9.7 6.4s-8.8-4.4-9.7-6.4Z" />
          <circle cx="12" cy="12.6" r="2.6" />
        </>
      )}
    </svg>
  );
}

export function PasswordInput({
  id,
  name,
  value,
  onChange,
  autoComplete = "current-password",
  placeholder,
  minLength,
  required = true,
  ariaDescribedBy,
}: {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  minLength?: number;
  required?: boolean;
  ariaDescribedBy?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-field">
      <input
        id={id}
        name={name}
        className="input"
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        minLength={minLength}
        required={required}
        aria-describedby={ariaDescribedBy}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
      >
        <EyeIcon crossed={visible} />
      </button>
    </div>
  );
}
