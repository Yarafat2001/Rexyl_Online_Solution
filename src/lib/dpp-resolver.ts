import { normalizeResolverDomain } from "@/domain/dpp";
import { config } from "@/lib/config";
import { headers } from "next/headers";

export class DppResolverConfigurationError extends Error {
  constructor() {
    super("NEXT_PUBLIC_DPP_RESOLVER_DOMAIN must be configured outside development.");
    this.name = "DppResolverConfigurationError";
  }
}

export function dppResolverDomainForRequest(request: Request): string {
  if (config.dppResolverDomain) {
    try {
      return normalizeResolverDomain(config.dppResolverDomain);
    } catch {
      throw new DppResolverConfigurationError();
    }
  }
  const requestHost = new URL(request.url).host;
  if (requestHost) {
    return normalizeResolverDomain(requestHost);
  }
  throw new DppResolverConfigurationError();
}

export async function dppResolverDomainForPage(): Promise<string> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim()
    || requestHeaders.get("host");
  if (!host) throw new DppResolverConfigurationError();
  return dppResolverDomainForRequest(new Request(`https://${host}/`));
}
