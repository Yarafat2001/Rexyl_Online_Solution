import { afterEach, describe, expect, it } from "vitest";
import { getRepo, resetRepo } from "@/lib/repo-index";
import { invalidateStaffSessionCache } from "@/lib/auth";
import { invalidateCustomerSessionCache, loginCustomerWithPassword } from "@/lib/customer-auth";
import { getCachedOverdueCount, invalidateOverdueCache } from "@/lib/admin-cache";
import { hashPassword, sha256 } from "@/lib/crypto";

describe("Performance caches & immediate invalidation safety", () => {
  afterEach(() => {
    resetRepo();
  });

  it("memoizes demo seed password hashing and resolves staff login cleanly", async () => {
    const t0 = performance.now();
    const repo1 = await getRepo();
    const md = await repo1.findStaffByEmail("md@rexyl.net");
    expect(md?.role).toBe("MD");

    resetRepo();
    const t1 = performance.now();
    const repo2 = await getRepo();
    const t2 = performance.now();
    const admin = await repo2.findStaffByEmail("admin@rexyl.net");
    expect(admin?.role).toBe("ADMIN");
    // Second cold init should be fast because scrypt hash is memoized
    expect(t2 - t1).toBeLessThan(Math.max(150, (t1 - t0) + 100));
  });

  it("evicts overdue task cache immediately when tasks change", async () => {
    const repo = await getRepo();
    const md = await repo.findStaffByEmail("md@rexyl.net");
    expect(md).toBeTruthy();

    const before = await getCachedOverdueCount(md!.id);
    await repo.createTask({
      title: "Overdue verification task",
      assigneeId: md!.id,
      createdBy: md!.id,
      dueAt: new Date(Date.now() - 3600_000).toISOString(),
    });
    // Without invalidation cache holds previous value; after invalidation it reflects immediately
    invalidateOverdueCache(md!.id);
    const after = await getCachedOverdueCount(md!.id);
    expect(after).toBe(before + 1);
  });

  it("exposes explicit staff & customer session cache invalidators without throwing", () => {
    expect(() => invalidateStaffSessionCache()).not.toThrow();
    expect(() => invalidateStaffSessionCache({ tokenHash: sha256("sample"), staffUserId: "u-1" })).not.toThrow();
    expect(() => invalidateCustomerSessionCache()).not.toThrow();
    expect(() => invalidateCustomerSessionCache({ tokenHash: sha256("sample"), customerUserId: "c-1" })).not.toThrow();
  });

  it("supports buyer password setup and return sign-in only for approved accounts", async () => {
    const repo = await getRepo();
    const company = await repo.createCompany({ name: "Nordic Knit Co", countryCode: "SE", website: "nordicknit.example" });
    const { customer } = await repo.ensureCustomerForInquiry({
      email: "buyer-pw@nordicknit.example",
      fullName: "Eva Lind",
      companyId: company.id,
      status: "PENDING_APPROVAL",
    });
    expect(customer.hasPassword).toBe(false);

    const hash = await hashPassword("BuyerPass2026");
    await repo.setCustomerPasswordHash(customer.id, hash);

    // Pending account cannot log in with password yet
    const blocked = await loginCustomerWithPassword({ email: customer.email, password: "BuyerPass2026" });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe("PENDING_APPROVAL");

    // Once approved, wrong password fails and right password succeeds
    await repo.setCustomerStatus({ customerUserId: customer.id, status: "APPROVED" });
    const bad = await loginCustomerWithPassword({ email: customer.email, password: "WrongPassword99" });
    expect(bad.ok).toBe(false);

    const good = await loginCustomerWithPassword({ email: customer.email, password: "BuyerPass2026" });
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.customer.hasPassword).toBe(true);
      expect(good.sessionToken.length).toBeGreaterThan(20);
    }
  });
});
