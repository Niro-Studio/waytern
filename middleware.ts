import { NextResponse, type NextRequest } from "next/server";
import { checkRate, clientKey, ruleFor } from "@/lib/rate-limit";

/** Rate limits every write to the API. Pages and reads pass through untouched. */
export function middleware(request: NextRequest) {
  const match = ruleFor(request.method, request.nextUrl.pathname);
  if (!match) return NextResponse.next();
  const result = checkRate(`${match.group}:${clientKey(request.headers)}`, match.rule);
  if (result.allowed) return NextResponse.next();
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message: "Too many requests. Wait a moment and try again." } },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
  );
}

export const config = { matcher: "/api/:path*" };
