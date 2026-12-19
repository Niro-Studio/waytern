import { getRegistryReputation } from "@/lib/stellar/waytern-registry";

export const dynamic = "force-dynamic";

const KEY = /^G[A-Z2-7]{55}$/;

/** Public, read only. Reads are cached for a minute and never fail the request. */
export async function GET(_request: Request, context: { params: Promise<{ address: string }> }) {
  const { address } = await context.params;
  if (!KEY.test(address)) return Response.json({ error: { code: "INVALID_ADDRESS", message: "Enter a valid Stellar address (starts with G, 56 characters)." } }, { status: 400 });
  return Response.json(await getRegistryReputation(address), { headers: { "Cache-Control": "public, max-age=30" } });
}
