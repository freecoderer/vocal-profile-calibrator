import { NextResponse } from "next/server";
import { createEmptySession } from "@/features/vocal-profile/lib/raw-session";
import { VocalMeasurementSessionSchema } from "@/features/vocal-profile/schema/measurement-session.schema";
import { noteNameToMidi } from "@/features/vocal-profile/lib/notes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      startingNote?: string;
    };
    const startingNote = body.startingNote ?? "C3";
    noteNameToMidi(startingNote);
    const session = createEmptySession({ startingNote });
    const validated = VocalMeasurementSessionSchema.parse(session);
    return NextResponse.json({ success: true, session: validated });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        session: null,
        error: {
          code: "SESSION_CREATE_FAILED",
          message: error instanceof Error ? error.message : "Failed",
        },
      },
      { status: 400 },
    );
  }
}
