"use client";

import type { CSSProperties, ReactNode } from "react";
import { useFormStatus } from "react-dom";

export function PendingButton({
  children,
  pendingText = "Saving…",
  className = "btn btn-primary btn-sm",
  disabled = false,
  style,
}: {
  children: ReactNode;
  pendingText?: string;
  className?: string;
  disabled?: boolean;
  style?: CSSProperties;
}) {
  const { pending } = useFormStatus();
  const isDisabled = disabled || pending;
  return (
    <button
      type="submit"
      className={className}
      disabled={isDisabled}
      aria-busy={pending}
      style={style}
    >
      {pending ? (
        <span className="btn-pending-inner">
          <span className="btn-spinner" aria-hidden="true" />
          <span>{pendingText}</span>
        </span>
      ) : (
        children
      )}
    </button>
  );
}
