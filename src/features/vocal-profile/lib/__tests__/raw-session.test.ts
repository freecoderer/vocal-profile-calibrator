import { describe, expect, it } from "vitest";
import { createDemoSession } from "../demo-session";
import { buildRawExport, parseRawExport } from "../raw-session";

describe("raw export", () => {
  it("builds a valid RAW envelope from a session", () => {
    const session = createDemoSession();
    const raw = buildRawExport({
      session,
      displayName: "Dong Hyeon Kim",
    });

    expect(raw.exportKind).toBe("vocal-measurement-raw");
    expect(raw.exportVersion).toBe("1.0");
    expect(raw.session.attempts.length).toBeGreaterThan(0);
    expect(raw.session.generatedProfile).toBeNull();
  });

  it("round-trips through parseRawExport", () => {
    const session = createDemoSession();
    const raw = buildRawExport({
      session,
      displayName: "Test User",
    });
    const parsed = parseRawExport(JSON.parse(JSON.stringify(raw)));
    expect(parsed.session.sessionId).toBe(session.sessionId);
    expect(parsed.displayName).toBe("Test User");
  });

  it("rejects non-RAW payloads", () => {
    expect(() =>
      parseRawExport({
        schemaVersion: "1.0",
        profileId: "x",
      }),
    ).toThrow();
  });
});
