import {
  adminCookie,
  clearFailures,
  clearedAdminCookie,
  createAdminToken,
  isAdminConfigured,
  isThrottled,
  recordFailure,
  secretMatches,
} from "@/lib/admin/disputes-auth";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function notFound(): Response {
  return new Response(null, { status: 404, headers: NO_STORE });
}

function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/** Sign in. The secret travels in the JSON body only, never in the URL. */
export async function POST(request: Request) {
  if (!isAdminConfigured()) return notFound();
  const key = clientKey(request);
  if (isThrottled(key)) {
    return Response.json({ error: { code: "TOO_MANY_ATTEMPTS" } }, { status: 429, headers: NO_STORE });
  }
  const body = (await request.json().catch(() => null)) as { secret?: unknown } | null;
  if (!secretMatches(body?.secret)) {
    recordFailure(key);
    return Response.json({ error: { code: "INVALID_SECRET" } }, { status: 401, headers: NO_STORE });
  }
  clearFailures(key);
  const token = createAdminToken();
  if (!token) return notFound();
  return Response.json({ ok: true }, { headers: { ...NO_STORE, "Set-Cookie": adminCookie(token) } });
}

/** Sign out. */
export async function DELETE() {
  if (!isAdminConfigured()) return notFound();
  return Response.json({ ok: true }, { headers: { ...NO_STORE, "Set-Cookie": clearedAdminCookie() } });
}
