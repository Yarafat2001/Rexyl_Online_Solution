"use client";

import { useFormStatus } from "react-dom";

export function PendingButton({
  children,
  pendingText = "Working…",
  className = "btn btn-primary btn-sm",
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
