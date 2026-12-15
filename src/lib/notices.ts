export type Notice = { message: string; tone: "ok" | "error" };

/** Read the post-action flash message from a page's search params. */
export function noticeFrom(
  params: Record<string, string | string[] | undefined>,
): Notice | null {
  const message = typeof params.notice === "string" ? params.notice : null;
  if (!message) return null;
  const tone = params.tone === "error" ? "error" : "ok";
  return { message: message.slice(0, 500), tone };
}

export function single(params: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}
