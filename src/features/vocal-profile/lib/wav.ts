/** Encode mono Float32 PCM [-1, 1] as a 16-bit PCM WAV ArrayBuffer. */
export function encodeWavMono(
  samples: Float32Array,
  sampleRate: number,
): ArrayBuffer {
  const bytesPerSample = 2;
  const blockAlign = bytesPerSample;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

function writeString(view: DataView, offset: number, value: string) {
  for (let i = 0; i < value.length; i += 1) {
    view.setUint8(offset + i, value.charCodeAt(i));
  }
}

export function measureWavPcmLevels(wavBuffer: Buffer): {
  peak: number;
  rms: number;
} {
  if (wavBuffer.byteLength < 44) {
    return { peak: 0, rms: 0 };
  }
  const dataOffset = 44;
  const sampleCount = Math.floor((wavBuffer.byteLength - dataOffset) / 2);
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < sampleCount; i += 1) {
    const sample = wavBuffer.readInt16LE(dataOffset + i * 2) / 32768;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
    sumSq += sample * sample;
  }
  return {
    peak,
    rms: sampleCount > 0 ? Math.sqrt(sumSq / sampleCount) : 0,
  };
}

export function createSineWav(options: {
  frequencyHz: number;
  durationSeconds: number;
  sampleRate?: number;
  amplitude?: number;
}): Buffer {
  const sampleRate = options.sampleRate ?? 44100;
  const amplitude = options.amplitude ?? 0.35;
  const total = Math.floor(options.durationSeconds * sampleRate);
  const samples = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    samples[i] =
      Math.sin((2 * Math.PI * options.frequencyHz * i) / sampleRate) *
      amplitude;
  }
  return Buffer.from(encodeWavMono(samples, sampleRate));
}
