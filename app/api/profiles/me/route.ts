import { jsonError, readJson } from "@/lib/api";
import { getDb } from "@/lib/db/client";
import { parseProfile, upsertProfile } from "@/lib/domain/profiles";
import { requireSession } from "@/lib/domain/session";

export const dynamic = "force-dynamic";

/** Saves the profile of the signed-in address. The address comes from the session, so nobody edits another profile. */
export async function PUT(request: Request) {
  try {
    const address = requireSession(request);
    const input = parseProfile(await readJson(request));
    return Response.json({ profile: await upsertProfile(getDb(), address, input) });
  } catch (error) {
    return jsonError(error);
  }
}
