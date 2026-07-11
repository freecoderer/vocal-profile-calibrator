"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type MicrophoneState = {
  permission: "unknown" | "granted" | "denied" | "prompt";
  devices: MediaDeviceInfo[];
  deviceId: string | null;
  error: string | null;
  level: number;
  peak: number;
  clipping: boolean;
  stream: MediaStream | null;
};

export function useMicrophone() {
  const [state, setState] = useState<MicrophoneState>({
    permission: "unknown",
    devices: [],
    deviceId: null,
    error: null,
    level: 0,
    peak: 0,
    clipping: false,
    stream: null,
  });

  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMeter = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    stopMeter();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void contextRef.current?.close();
    contextRef.current = null;
    analyserRef.current = null;
    setState((prev) => ({
      ...prev,
      level: 0,
      peak: 0,
      clipping: false,
      stream: null,
    }));
  }, [stopMeter]);

  const refreshDevices = useCallback(async () => {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
      (d) => d.kind === "audioinput",
    );
    setState((prev) => ({
      ...prev,
      devices,
      deviceId: prev.deviceId ?? devices[0]?.deviceId ?? null,
    }));
  }, []);

  const startMeter = useCallback((stream: MediaStream) => {
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    contextRef.current = context;
    analyserRef.current = analyser;

    const data = new Float32Array(analyser.fftSize);
    let peak = 0;

    const tick = () => {
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      let framePeak = 0;
      for (let i = 0; i < data.length; i += 1) {
        const v = Math.abs(data[i]);
        sum += data[i] * data[i];
        if (v > framePeak) framePeak = v;
      }
      const rms = Math.sqrt(sum / data.length);
      peak = Math.max(peak * 0.95, framePeak);
      setState((prev) => ({
        ...prev,
        level: rms,
        peak,
        clipping: framePeak >= 0.98,
      }));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const requestAccess = useCallback(
    async (deviceId?: string | null) => {
      stop();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: deviceId ? { exact: deviceId } : undefined,
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        streamRef.current = stream;
        await refreshDevices();
        startMeter(stream);
        setState((prev) => ({
          ...prev,
          permission: "granted",
          error: null,
          deviceId: deviceId ?? prev.deviceId,
          stream,
        }));
        return stream;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Microphone access failed";
        setState((prev) => ({
          ...prev,
          permission: "denied",
          error: message,
        }));
        throw error;
      }
    },
    [refreshDevices, startMeter, stop],
  );

  const setDeviceId = useCallback(
    async (deviceId: string) => {
      setState((prev) => ({ ...prev, deviceId }));
      if (state.permission === "granted") {
        await requestAccess(deviceId);
      }
    },
    [requestAccess, state.permission],
  );

  useEffect(() => () => stop(), [stop]);

  return {
    ...state,
    streamRef,
    requestAccess,
    setDeviceId,
    refreshDevices,
    stop,
  };
}
