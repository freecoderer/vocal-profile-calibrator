import { NextResponse } from "next/server";
import { VoiceProfileSchema } from "@/features/vocal-profile/schema/voice-profile.schema";
import {
  loadCurrentVoiceProfile,
  saveCurrentVoiceProfile,
} from "@/features/vocal-profile/lib/profile-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const profile = await loadCurrentVoiceProfile();
  if (!profile) {
    return NextResponse.json({
      success: true,
      profile: null,
      personalized: false,
      warning: "No saved voice profile. Using generic fallback in consumers.",
    });
  }
  return NextResponse.json({
    success: true,
    profile,
    personalized: true,
    warning: null,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const profile = VoiceProfileSchema.parse(body.profile ?? body);
    await saveCurrentVoiceProfile(profile);
    return NextResponse.json({ success: true, profile, error: null });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        profile: null,
        error: {
          code: "INVALID_PROFILE",
          message: error instanceof Error ? error.message : "Invalid profile",
        },
      },
      { status: 400 },
    );
  }
}
