"use client";

import { useCallback, useRef, useState } from "react";
import { MEASUREMENT_TIMING } from "../config/analysis-config";
import { encodeWavMono } from "../lib/wav";

export type RecordingPhase =
  | "idle"
  | "reference"
  | "prepare"
  | "countdown"
  | "recording"
  | "done"
  | "error";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function collectPcm(
  stream: MediaStream,
  durationMs: number,
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const context = new AudioContext();
  const sampleRate = context.sampleRate;
  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];

  source.connect(processor);
  processor.connect(context.destination);

  processor.onaudioprocess = (event) => {
    chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)));
  };

  await sleep(durationMs);

  processor.disconnect();
  source.disconnect();
  await context.close();

  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const samples = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    samples.set(chunk, offset);
    offset += chunk.length;
  }

  return { samples, sampleRate };
}

export function useNoteRecorder() {
  const [phase, setPhase] = useState<RecordingPhase>("idle");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef(false);

  const playReference = useCallback(async (frequencyHz: number) => {
    const context = new AudioContext();
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = "sine";
    osc.frequency.value = frequencyHz;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start();
    await sleep(MEASUREMENT_TIMING.referenceNoteDurationMs);
    osc.stop();
    await context.close();
  }, []);

  const runMeasurement = useCallback(
    async (stream: MediaStream, frequencyHz: number) => {
      abortRef.current = false;
      setError(null);
      try {
        setPhase("reference");
        await playReference(frequencyHz);
        if (abortRef.current) return null;

        setPhase("prepare");
        await sleep(MEASUREMENT_TIMING.preparationDelayMs);
        if (abortRef.current) return null;

        setPhase("countdown");
        for (const n of [3, 2, 1]) {
          setCountdown(n);
          await sleep(400);
          if (abortRef.current) return null;
        }
        setCountdown(null);

        setPhase("recording");
        const { samples, sampleRate } = await collectPcm(
          stream,
          MEASUREMENT_TIMING.recordingDurationMs,
        );
        if (abortRef.current) return null;

        const wav = encodeWavMono(samples, sampleRate);
        setPhase("done");
        return new Blob([wav], { type: "audio/wav" });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Recording failed";
        setError(message);
        setPhase("error");
        return null;
      }
    },
    [playReference],
  );

  const reset = useCallback(() => {
    abortRef.current = true;
    setPhase("idle");
    setCountdown(null);
  }, []);

  return {
    phase,
    countdown,
    error,
    runMeasurement,
    reset,
  };
}
