import { NextResponse } from "next/server";
import { z } from "zod";
import { VocalMeasurementSessionSchema } from "@/features/vocal-profile/schema/measurement-session.schema";
import { summarizeNotes } from "@/features/vocal-profile/lib/note-pass";
import { generateVoiceProfile } from "@/features/vocal-profile/lib/profile-generator";
import { VoiceProfileSchema } from "@/features/vocal-profile/schema/voice-profile.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  session: VocalMeasurementSessionSchema,
  displayName: z.string().min(1),
  profileId: z.string().min(1).optional(),
  acceptPartial: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const body = RequestSchema.parse(await request.json());
    const warnings: string[] = [];

    if (
      body.session.status !== "review" &&
      body.session.status !== "completed" &&
      !body.acceptPartial
    ) {
      return NextResponse.json(
        {
          success: false,
          profile: null,
          warnings: [
            "Session is incomplete. Pass acceptPartial: true to force a low-confidence profile.",
          ],
        },
        { status: 400 },
      );
    }

    if (body.acceptPartial && body.session.status !== "completed") {
      warnings.push("Generated from a partial / low-confidence session.");
    }

    const outcomes = summarizeNotes(body.session.attempts);
    if (outcomes.filter((o) => o.passed).length < 3) {
      warnings.push("Fewer than 3 passing notes — ranges may be unreliable.");
    }

    const profile = generateVoiceProfile({
      outcomes,
      displayName: body.displayName,
      profileId: body.profileId,
      engine: "praat",
    });

    const validated = VoiceProfileSchema.parse(profile);

    return NextResponse.json({
      success: true,
      profile: validated,
      warnings,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        profile: null,
        warnings: [],
        error: {
          code: "GENERATE_FAILED",
          message: error instanceof Error ? error.message : "Generate failed",
        },
      },
      { status: 400 },
    );
  }
}
