import { NextResponse } from "next/server";
import { z } from "zod";
import { VocalAttemptAnalysisSchema } from "@/features/vocal-profile/schema/analysis.schema";
import { noteNameToMidi } from "@/features/vocal-profile/lib/notes";
import {
  analyzeWavWithPraat,
  PraatNotFoundError,
} from "@/features/vocal-profile/lib/praat/run-praat";
import { ANALYSIS_PRESETS } from "@/features/vocal-profile/config/analysis-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MetaSchema = z.object({
  sessionId: z.string().min(1).optional(),
  targetNote: z.string().min(1),
  targetMidi: z.number().int().min(0).max(127).optional(),
  attemptNumber: z.number().int().min(1).max(3).optional(),
  direction: z
    .enum(["descending", "ascending", "boundary_retest", "manual"])
    .optional(),
  referenceA4Hz: z.number().positive().optional(),
  preset: z.enum(["lenient", "strict"]).optional(),
});

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const metaRaw = form.get("meta");

    if (!(audio instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          analysis: null,
          error: { code: "MISSING_AUDIO", message: "audio file is required" },
        },
        { status: 400 },
      );
    }

    if (typeof metaRaw !== "string") {
      return NextResponse.json(
        {
          success: false,
          analysis: null,
          error: { code: "MISSING_META", message: "meta JSON is required" },
        },
        { status: 400 },
      );
    }

    const meta = MetaSchema.parse(JSON.parse(metaRaw));
    const targetMidi = meta.targetMidi ?? noteNameToMidi(meta.targetNote);
    const wavBuffer = Buffer.from(await audio.arrayBuffer());
    const thresholds =
      ANALYSIS_PRESETS[meta.preset ?? "lenient"];

    if (wavBuffer.byteLength < 44) {
      return NextResponse.json(
        {
          success: false,
          analysis: null,
          error: {
            code: "INVALID_AUDIO",
            message: "audio payload is too small to be a WAV file",
          },
        },
        { status: 400 },
      );
    }

    const { analysis, engineVersion, praatPath } = await analyzeWavWithPraat({
      wavBuffer,
      targetMidi,
      targetNote: meta.targetNote,
      referenceA4Hz: meta.referenceA4Hz,
      thresholds,
    });

    const validated = VocalAttemptAnalysisSchema.parse(analysis);

    return NextResponse.json({
      success: true,
      analysis: validated,
      engine: {
        name: "praat",
        version: engineVersion,
        path: praatPath,
        preset: meta.preset ?? "lenient",
      },
      error: null,
    });
  } catch (error) {
    if (error instanceof PraatNotFoundError) {
      return NextResponse.json(
        {
          success: false,
          analysis: null,
          error: { code: "PRAAT_NOT_FOUND", message: error.message },
        },
        { status: 503 },
      );
    }

    const message =
      error instanceof Error ? error.message : "Unknown analysis error";
    return NextResponse.json(
      {
        success: false,
        analysis: null,
        error: { code: "ANALYSIS_ERROR", message },
      },
      { status: 500 },
    );
  }
}
