export type PraatTsvRow = {
  medianHz: number | null;
  pitchIqrCents: number | null;
  pitchDriftCents: number | null;
  voicedRatio: number;
  stableDurationSeconds: number;
  rmsDb: number | null;
  peakDb: number | null;
  frameCount: number;
  voicedFrameCount: number;
  analysisError: number;
};

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "--undefined--") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function parsePraatTsv(tsv: string): PraatTsvRow {
  const line =
    tsv
      .split(/\r?\n/)
      .map((row) => row.replace(/\s+$/u, ""))
      .find((row) => row.length > 0) ?? "";

  const cols = line.split("\t");
  if (cols.length < 10) {
    throw new Error(
      `Praat TSV expected 10 columns, got ${cols.length}: ${line}`,
    );
  }

  return {
    medianHz: parseOptionalNumber(cols[0]),
    pitchIqrCents: parseOptionalNumber(cols[1]),
    pitchDriftCents: parseOptionalNumber(cols[2]),
    voicedRatio: Number(cols[3]) || 0,
    stableDurationSeconds: Number(cols[4]) || 0,
    rmsDb: parseOptionalNumber(cols[5]),
    peakDb: parseOptionalNumber(cols[6]),
    frameCount: Number(cols[7]) || 0,
    voicedFrameCount: Number(cols[8]) || 0,
    analysisError: Number(cols[9]) || 0,
  };
}
