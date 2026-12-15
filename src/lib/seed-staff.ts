import type { Repository } from "@/lib/repo";
import type { StaffUser } from "@/lib/types";

export async function ensureSeedStaffAccount(
  repo: Pick<Repository, "listAllStaff" | "createStaff">,
  input: Parameters<Repository["createStaff"]>[0],
): Promise<StaffUser> {
  const email = input.email.trim().toLowerCase();
  const existing = (await repo.listAllStaff()).find((staff) => staff.email.toLowerCase() === email);
  return existing ?? repo.createStaff({ ...input, email });
}
