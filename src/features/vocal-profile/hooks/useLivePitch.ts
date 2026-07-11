"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LIVE_PITCH_HOLD } from "../config/analysis-config";
import {
  detectPitchAutocorrelation,
  type LivePitchFrame,
} from "../lib/live-pitch";
import { hzToMidi } from "../lib/frequency";

export type LivePitchState = {
  frame: LivePitchFrame;
  holdProgress: number; // 0–1
  heldNote: string | null;
  heldMidi: number | null;
  extremeMidi: number | null; // lowest or highest tracked
};

export function useLivePitch(
  stream: MediaStream | null,
  options?: {
    enabled?: boolean;
    trackExtreme?: "low" | "high" | null;
    targetMidi?: number | null;
  },
) {
  const enabled = options?.enabled ?? true;
  const trackExtreme = options?.trackExtreme ?? null;
  const targetMidi = options?.targetMidi ?? null;

  const [state, setState] = useState<LivePitchState>({
    frame: {
      hz: null,
      midi: null,
      note: null,
      cents: null,
      rms: 0,
      clarity: 0,
    },
    holdProgress: 0,
    heldNote: null,
    heldMidi: null,
    extremeMidi: null,
  });

  const holdStartRef = useRef<number | null>(null);
  const holdMidiRef = useRef<number | null>(null);
  const extremeRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const contextRef = useRef<AudioContext | null>(null);

  const resetHold = useCallback(() => {
    holdStartRef.current = null;
    holdMidiRef.current = null;
    setState((prev) => ({
      ...prev,
      holdProgress: 0,
      heldNote: null,
      heldMidi: null,
    }));
  }, []);

  useEffect(() => {
    if (!stream || !enabled) {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      void contextRef.current?.close();
      contextRef.current = null;
      return;
    }

    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    contextRef.current = context;
    const data = new Float32Array(analyser.fftSize);

    const tick = () => {
      analyser.getFloatTimeDomainData(data);
      const frame = detectPitchAutocorrelation(data, context.sampleRate);

      let holdProgress = 0;
      let heldNote: string | null = null;
      let heldMidi: number | null = null;

      const strongEnough =
        frame.rms >= LIVE_PITCH_HOLD.minRms &&
        frame.midi != null &&
        frame.hz != null;

      if (strongEnough && frame.midi != null && frame.hz != null) {
        const midiFloat = hzToMidi(frame.hz);
        const focusMidi = targetMidi ?? frame.midi;
        const centsFromFocus = Math.abs((midiFloat - focusMidi) * 100);
        const stableEnough =
          targetMidi != null
            ? centsFromFocus <= LIVE_PITCH_HOLD.centsTolerance
            : (frame.clarity > 0.05 || frame.rms > 0.03);

        if (stableEnough) {
          if (holdMidiRef.current !== focusMidi) {
            holdMidiRef.current = focusMidi;
            holdStartRef.current = performance.now();
          }
          const started = holdStartRef.current ?? performance.now();
          holdProgress = Math.min(
            1,
            (performance.now() - started) / LIVE_PITCH_HOLD.holdMs,
          );
          if (holdProgress >= 1) {
            heldMidi = frame.midi;
            heldNote = frame.note;
          }
        } else {
          holdStartRef.current = null;
          holdMidiRef.current = null;
        }

        if (trackExtreme === "low") {
          extremeRef.current =
            extremeRef.current == null
              ? frame.midi
              : Math.min(extremeRef.current, frame.midi);
        } else if (trackExtreme === "high") {
          extremeRef.current =
            extremeRef.current == null
              ? frame.midi
              : Math.max(extremeRef.current, frame.midi);
        }
      } else {
        holdStartRef.current = null;
        holdMidiRef.current = null;
      }

      setState({
        frame,
        holdProgress,
        heldNote,
        heldMidi,
        extremeMidi: extremeRef.current,
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      void context.close();
      contextRef.current = null;
    };
  }, [stream, enabled, trackExtreme, targetMidi]);

  return { ...state, resetHold, resetExtreme: () => {
    extremeRef.current = null;
    setState((p) => ({ ...p, extremeMidi: null }));
  } };
}
