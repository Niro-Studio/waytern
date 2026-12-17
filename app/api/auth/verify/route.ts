import { z } from "zod";
import { jsonError, parseBody, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { signIn } from "@/lib/domain/session-login";
import { sessionCookie } from "@/lib/domain/session";

export const dynamic = "force-dynamic";

const schema = z.object({
  address: z.string().trim().regex(/^G[A-Z2-7]{55}$/, "Enter a valid Stellar address (starts with G, 56 characters)."),
  message: z.string().trim().min(1).max(800),
  signature: z.string().trim().min(1).max(400),
  token: z.string().trim().min(1).max(200),
});

/** Sign in with Stellar, step 2: check the signature and set the 7 day session cookie. */
export async function POST(request: Request) {
  try {
    const body = parseBody(schema, await readJson(request));
    const { token, profile } = await signIn(getDb(), body.address, {
      message: body.message,
      signature: body.signature,
      token: body.token,
    });
    return Response.json({ address: body.address, profile }, { headers: { "Set-Cookie": sessionCookie(token) } });
  } catch (error) {
    return jsonError(error);
  }
}
