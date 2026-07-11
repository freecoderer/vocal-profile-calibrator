import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

function tryWhich(command: string): string | null {
  try {
    const output = execFileSync(
      process.platform === "win32" ? "where.exe" : "which",
      [command],
      { encoding: "utf8", windowsHide: true },
    );
    const first = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0);
    return first ?? null;
  } catch {
    return null;
  }
}

export function resolvePraatBinary(): string | null {
  if (process.env.PRAAT_PATH && existsSync(process.env.PRAAT_PATH)) {
    return process.env.PRAAT_PATH;
  }

  const fileCandidates = [
    path.join(
      process.env.LOCALAPPDATA ?? "",
      "Microsoft",
      "WinGet",
      "Links",
      "Praat.exe",
    ),
    "C:\\Program Files\\Praat\\Praat.exe",
    "/usr/bin/praat",
    "/usr/local/bin/praat",
    "/Applications/Praat.app/Contents/MacOS/Praat",
  ];

  for (const candidate of fileCandidates) {
    if (candidate && existsSync(candidate)) {
      return candidate;
    }
  }

  return tryWhich("Praat") ?? tryWhich("praat");
}

export function getPraatScriptPath(): string {
  return path.join(
    /* turbopackIgnore: true */ process.cwd(),
    "praat",
    "analyze-attempt.praat",
  );
}
