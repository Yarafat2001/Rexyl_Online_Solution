import type { Repository } from "@/lib/repo";
import type { StaffUser } from "@/lib/types";

export async function ensureSeedStaffAccount(
  repo: Pick<Repository, "listAllStaff" | "createStaff" | "setStaffPasswordHash">,
  input: Parameters<Repository["createStaff"]>[0],
  options: { resetExistingPassword?: boolean } = {},
): Promise<StaffUser> {
  const email = input.email.trim().toLowerCase();
  const existing = (await repo.listAllStaff()).find((staff) => staff.email.toLowerCase() === email);
  if (existing && options.resetExistingPassword) {
    await repo.setStaffPasswordHash(existing.id, input.passwordHash);
    return existing;
  }
  return existing ?? repo.createStaff({ ...input, email });
}
