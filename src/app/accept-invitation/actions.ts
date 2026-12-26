"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { invitationAcceptSchema } from "@/domain/brief";
import { hashPassword, sha256 } from "@/lib/crypto";
import { getRepo } from "@/lib/repo-index";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function flashAccept(token: string, message: string, tone: "ok" | "error" = "error"): never {
  redirect(`/accept-invitation?token=${encodeURIComponent(token)}&notice=${encodeURIComponent(message)}&tone=${tone}`);
}

export async function acceptInvitationAction(form: FormData): Promise<void> {
  const token = text(form, "token");
  const parsed = invitationAcceptSchema.safeParse({
    password: text(form, "password"),
    confirmPassword: text(form, "confirmPassword"),
  });
  if (!parsed.success) {
    flashAccept(token, parsed.error.issues[0]?.message ?? "Check your password.", "error");
  }

  try {
    const repo = await getRepo();
    const invitation = await repo.getInvitationByTokenHash(sha256(token));
    if (!invitation) flashAccept(token, "This invitation link is invalid.", "error");
    if (invitation.revokedAt) flashAccept(token, "This invitation has been revoked.", "error");
    if (invitation.acceptedAt) flashAccept(token, "This invitation has already been accepted. Sign in instead.", "error");
    if (new Date(invitation.expiresAt).getTime() <= Date.now()) {
      flashAccept(token, "This invitation has expired. Ask an administrator for a new invitation.", "error");
    }
    const passwordHash = await hashPassword(parsed.data.password);
    await repo.acceptStaffInvitation({ tokenHash: sha256(token), passwordHash });
    redirect("/admin/login?notice=" + encodeURIComponent("Invitation accepted. Sign in with your new password.") + "&tone=ok");
  } catch (error) {
    unstable_rethrow(error);
    flashAccept(token, error instanceof Error ? error.message : "Could not accept the invitation.", "error");
  }
}
