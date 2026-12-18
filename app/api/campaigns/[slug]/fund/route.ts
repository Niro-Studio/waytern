import { z } from "zod";
import { jsonError, parseBody, readJson } from "@/lib/api";
import { isEscrowConfigured } from "@/lib/config";
import { getDb } from "@/lib/db/client";
import { requireSessionFor } from "@/lib/domain/session";
import { reserveCampaign } from "@/lib/domain/fund-campaign";
import { liveProbe } from "@/lib/domain/live";
import { AppError } from "@/lib/errors";
import { assertHttpUrl, assertImageUrl } from "@/lib/http";
import { MAX_IMAGE_FIELD_LENGTH } from "@/lib/image-url";
import { SPONSORING_PREVIEW_NOTE } from "@/lib/present";

export const dynamic = "force-dynamic";

const schema = z.object({
  sponsorAddress: z.string().trim().min(56).max(56),
  sponsorName: z.string().trim().max(80, "The sponsor name must be 80 characters or fewer.").optional(),
  sponsorUrl: z.string().trim().max(500, "The site URL must be 500 characters or fewer.").optional(),
  sponsorLogoUrl: z.string().trim().max(MAX_IMAGE_FIELD_LENGTH, "The logo URL is too long.").optional(),
  recognitionNote: z.string().trim().max(140, "The recognition note must be 140 characters or fewer.").optional(),
});

function optionalUrl(value: string | undefined, label: string): string | null {
  if (!value?.trim()) return null;
  return assertHttpUrl(value, label);
}

/** Reserves every milestone of the campaign for one sponsor, so one multi-release escrow can hold them all. */
export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const body = parseBody(schema, await readJson(request));
    requireSessionFor(request, body.sponsorAddress);
    if (!isEscrowConfigured()) {
      console.info("ESCROW_NOT_CONFIGURED");
      throw new AppError("ESCROW_NOT_CONFIGURED", SPONSORING_PREVIEW_NOTE, 503);
    }
    const reserved = await reserveCampaign(
      getDb(),
      {
        slug,
        sponsorAddress: body.sponsorAddress,
        sponsorName: body.sponsorName?.trim() || null,
        sponsorUrl: optionalUrl(body.sponsorUrl, "Site URL"),
        sponsorLogoUrl: body.sponsorLogoUrl?.trim() ? assertImageUrl(body.sponsorLogoUrl, "Logo URL", "logo") : null,
        recognitionNote: body.recognitionNote?.trim() || null,
      },
      liveProbe(),
    );
    return Response.json({
      sponsorshipId: reserved.anchor.id,
      milestones: reserved.sponsorships.length,
      totalUsdc: reserved.totalUsdc,
      reservedUntil: reserved.anchor.reservedUntil.toISOString(),
      approver: reserved.anchor.approverAddress,
      releaseSigner: reserved.anchor.releaseSignerAddress,
      receiver: reserved.anchor.receiverAddress,
      disputeResolver: reserved.anchor.disputeResolverAddress,
    });
  } catch (error) {
    return jsonError(error);
  }
}
