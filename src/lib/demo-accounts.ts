/**
 * Local / demo seed identities used by the memory seed and the Postgres seed
 * script, plus the local-only test credentials card on the admin login page.
 *
 * These are test accounts, not production secrets. The admin login page only
 * shows them on a loopback origin with the local memory store, so remote
 * deployments never expose them.
 */

export const DEMO_STAFF = [
  {
    role: "MD",
    title: "Super Admin (MD/CEO)",
    email: "md@rexyl.net",
    password: "ChangeMe!2026",
    note: "Full access, including people, finance and audit.",
  },
  {
    role: "ADMIN",
    title: "Admin",
    email: "admin@rexyl.net",
    password: "ChangeMe!2026",
    note: "Day-to-day desk work: briefs, buyers, catalogue and documents.",
  },
] as const;

export const DEMO_BUYER = {
  email: "ngicain20@gmail.com",
  password: "BuyerDemo!2026",
  fullName: "Alex Buyer",
  companyName: "ABC Company",
  countryCode: "US",
  domain: "abc-company.example",
  industry: "Apparel retail",
  phone: "+1 212 555 0199",
  roleTitle: "Buyer",
} as const;

export type DemoStaffAccount = (typeof DEMO_STAFF)[number];
export type DemoBuyerAccount = typeof DEMO_BUYER;
