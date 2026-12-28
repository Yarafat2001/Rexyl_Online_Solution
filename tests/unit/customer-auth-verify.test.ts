import { afterEach, describe, expect, it } from "vitest";
import { GET, POST } from "@/app/customer/auth/verify/route";
import {
  customerMagicLinkFor,
  isLocalPreviewMode,
  validateLocalPreviewUrl,
  verifyCustomerMagicLink,
} from "@/lib/customer-auth";
import { getRepo, resetRepo } from "@/lib/repo-index";

const SEED_COMPANY_ID = "11111111-1111-4111-8111-111111111101";

function headerReader(host: string) {
  return {
    get(name: string) {
      const key = name.toLowerCase();
      if (key === "host") return host;
      return null;
    },
  };
}

async function approvedCustomer(email: string) {
  const repo = await getRepo();
  const enrolled = await repo.ensureCustomerForInquiry({
    email,
    fullName: "Buyer Verify Test",
    companyId: SEED_COMPANY_ID,
    status: "APPROVED",
  });
  return { repo, customer: enrolled.customer };
}

describe("Local magic-link preview helpers", () => {
  it("accepts only loopback /customer/auth/verify links on a loopback request", () => {
    const headers = headerReader("localhost:3100");
    const valid = "http://localhost:3100/customer/auth/verify?token=abc123";
    expect(isLocalPreviewMode(headers)).toBe(true);
    expect(validateLocalPreviewUrl(valid, headers)).toBe(valid);
    expect(validateLocalPreviewUrl("http://127.0.0.1:3100/customer/auth/verify?token=abc123", headers)).toBeTruthy();

    // External or non-verify URLs are never trusted, even if the request is local.
    expect(validateLocalPreviewUrl("https://evil.example/customer/auth/verify?token=abc123", headers)).toBeNull();
    expect(validateLocalPreviewUrl("http://localhost:3100/customer/login?token=abc123", headers)).toBeNull();
    expect(validateLocalPreviewUrl("http://localhost:3100/customer/auth/verify", headers)).toBeNull();
    expect(validateLocalPreviewUrl("javascript:alert(1)", headers)).toBeNull();
    expect(validateLocalPreviewUrl("http://user:pass@localhost:3100/customer/auth/verify?token=abc123", headers)).toBeNull();

    // A non-loopback host never gets local preview mode.
    const remote = headerReader("desk.rexyl.net");
    expect(isLocalPreviewMode(remote)).toBe(false);
    expect(validateLocalPreviewUrl(valid, remote)).toBeNull();
  });
});

describe("Magic-link verification route", () => {
  afterEach(() => {
    resetRepo();
  });

  it("does not consume the token on GET and only redeems it on POST", async () => {
    const { repo, customer } = await approvedCustomer("buyer-verify@acceptance.example");
    const link = await customerMagicLinkFor(repo, customer, {
      purpose: "VERIFY_EMAIL",
      nextPath: "/customer/profile?setup=1",
    });
    const token = new URL(link.url).searchParams.get("token")!;

    // GET renders a confirmation page (scanner-safe) without consuming the token.
    const getResponse = await GET(new Request(link.url, { method: "GET" }));
    expect(getResponse.status).toBe(200);
    expect(getResponse.headers.get("cache-control")).toContain("no-store");
    expect(getResponse.headers.get("referrer-policy")).toBe("no-referrer");
    const html = await getResponse.text();
    expect(html).toContain('name="token"');
    expect(html).toContain(token);
    expect(html).toContain('method="post"');
    expect(html).toContain("/customer/profile?setup=1");

    // The token is still available after GET and is consumed by the POST form.
    const postResponse = await POST(
      new Request("http://localhost:3000/customer/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token, next: "/customer/profile?setup=1" }).toString(),
      }),
    );
    expect(postResponse.status).toBe(303);
    expect(postResponse.headers.get("location")).toBe("http://localhost:3000/customer/profile?setup=1");
    const cookie = postResponse.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("rexyl_customer_session=");
    expect(cookie.toLowerCase()).toContain("httponly");

    // Replaying the exact same single-use token fails.
    const replay = await POST(
      new Request("http://localhost:3000/customer/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token }).toString(),
      }),
    );
    expect(replay.status).toBe(303);
    expect(replay.headers.get("location")).toBe("http://localhost:3000/customer/login?error=invalid");
  });

  it("escapes untrusted query values on the confirmation page and rejects empty tokens", async () => {
    const malicious = `"><script>alert(1)</script>`;
    const response = await GET(
      new Request(`http://localhost:3000/customer/auth/verify?token=${encodeURIComponent(malicious)}&next=${encodeURIComponent(malicious)}`),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).not.toContain(malicious);
    expect(html).toContain("&lt;script&gt;");

    const empty = await GET(new Request("http://localhost:3000/customer/auth/verify", { method: "GET" }));
    expect(empty.status).toBe(303);
    expect(empty.headers.get("location")).toBe("http://localhost:3000/customer/login?error=invalid");
  });

  it("consumes activation links through the helper exactly once", async () => {
    const { repo, customer } = await approvedCustomer("buyer-verify-helper@acceptance.example");
    const link = await customerMagicLinkFor(repo, customer, { purpose: "LOGIN" });
    const token = new URL(link.url).searchParams.get("token")!;
    const first = await verifyCustomerMagicLink({ token });
    expect(first?.customer.email).toBe("buyer-verify-helper@acceptance.example");
    expect(await verifyCustomerMagicLink({ token })).toBeNull();
  });
});
