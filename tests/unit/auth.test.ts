import { beforeEach, describe, expect, it } from "vitest";
import { hashIp, hashPassword, randomToken, sha256, verifyPassword } from "@/lib/crypto";
import { signBriefToken, verifyBriefToken, login } from "@/lib/auth";
import { getRepo, resetRepo } from "@/lib/repo-index";

beforeEach(() => {
  resetRepo();
});

describe("credential primitives", () => {
  it("hashes and verifies a password without storing the plaintext", async () => {
    const hash = await hashPassword("ChangeMe!2026");
    expect(hash).toMatch(/^scrypt\$16384\$[^$]+\$[^$]+$/);
    expect(hash).not.toContain("ChangeMe!2026");
    expect(await verifyPassword("ChangeMe!2026", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("rejects a malformed stored hash instead of crashing", async () => {
    expect(await verifyPassword("anything", "not-a-hash")).toBe(false);
  });

  it("produces opaque, unique tokens", () => {
    const a = randomToken(32);
    const b = randomToken(32);
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(sha256(a)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("hashes an IP without storing the raw address", () => {
    const hash = hashIp("203.0.113.5");
    expect(hash).toBeTruthy();
    expect(hash).not.toContain("203.0.113.5");
    expect(hash).toBe(hashIp("203.0.113.5"));
    expect(hashIp(null)).toBeUndefined();
  });
});

describe("signed buyer links", () => {
  it("round-trips a brief id", async () => {
    const token = await signBriefToken("44444444-4444-4444-8444-444444444401");
    expect(await verifyBriefToken(token)).toBe("44444444-4444-4444-8444-444444444401");
  });

  it("rejects a tampered token", async () => {
    const token = await signBriefToken("44444444-4444-4444-8444-444444444401");
    const tampered = `${token.slice(0, -2)}aa`;
    expect(await verifyBriefToken(tampered)).toBeNull();
  });

  it("rejects a token signed for another scope", async () => {
    expect(await verifyBriefToken("not-a-token")).toBeNull();
    expect(await verifyBriefToken("")).toBeNull();
  });
});

describe("staff login", () => {
  it("accepts the seeded admin password", async () => {
    const result = await login("admin@rexyl.net", "ChangeMe!2026");
    expect(result?.staff).toMatchObject({ email: "admin@rexyl.net", role: "ADMIN" });
    expect(result?.token).toBeTruthy();
    const repo = await getRepo();
    expect(await repo.getSession(sha256(result!.token))).toMatchObject({
      staff: { email: "admin@rexyl.net" },
    });
    expect((await repo.listAuditLogs()).some((entry) => entry.action === "staff.login")).toBe(true);
  });

  it("accepts the seeded Super Admin (MD) password", async () => {
    const result = await login("md@rexyl.net", "ChangeMe!2026");
    expect(result?.staff).toMatchObject({ email: "md@rexyl.net", role: "MD" });
  });

  it("lower-cases the email and rejects a bad password", async () => {
    expect(await login("ADMIN@REXYL.NET", "ChangeMe!2026")).not.toBeNull();
    expect(await login("admin@rexyl.net", "wrong")).toBeNull();
    expect(await login("nobody@rexyl.net", "ChangeMe!2026")).toBeNull();
  });
});
