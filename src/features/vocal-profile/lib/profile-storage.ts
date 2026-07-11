import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  VoiceProfileSchema,
  type VoiceProfile,
} from "@/features/vocal-profile/schema/voice-profile.schema";

function dataDir(): string {
  return path.join(/* turbopackIgnore: true */ process.cwd(), "data");
}

export function voiceProfilePath(): string {
  return path.join(dataDir(), "voice-profile.json");
}

export async function loadCurrentVoiceProfile(): Promise<VoiceProfile | null> {
  try {
    const raw = await readFile(voiceProfilePath(), "utf8");
    return VoiceProfileSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveCurrentVoiceProfile(
  profile: VoiceProfile,
): Promise<void> {
  const validated = VoiceProfileSchema.parse(profile);
  await mkdir(dataDir(), { recursive: true });
  await writeFile(
    voiceProfilePath(),
    `${JSON.stringify(validated, null, 2)}\n`,
    "utf8",
  );
}
