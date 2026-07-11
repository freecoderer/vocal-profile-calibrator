"use client";

type Props = {
  absolute: { lowestMidi: number; highestMidi: number };
  usable: { lowestMidi: number; highestMidi: number };
  comfortable: { lowestMidi: number; highestMidi: number };
  maximumPeakMidi: number;
  selectedMidi: number | null;
  onSelect: (midi: number) => void;
  minMidi?: number;
  maxMidi?: number;
};

const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);

export function PianoRangeView({
  absolute,
  usable,
  comfortable,
  maximumPeakMidi,
  selectedMidi,
  onSelect,
  minMidi = 36,
  maxMidi = 84,
}: Props) {
  const keys = [];
  for (let midi = minMidi; midi <= maxMidi; midi += 1) {
    keys.push(midi);
  }

  function band(midi: number): string {
    if (midi >= comfortable.lowestMidi && midi <= comfortable.highestMidi) {
      return "bg-teal-400";
    }
    if (midi >= usable.lowestMidi && midi <= usable.highestMidi) {
      return "bg-amber-300";
    }
    if (midi >= absolute.lowestMidi && midi <= absolute.highestMidi) {
      return "bg-stone-300";
    }
    return "bg-white";
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3 text-xs text-stone-600">
        <span className="inline-flex items-center gap-1">
          <i className="inline-block h-3 w-3 bg-teal-400" /> Comfortable
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="inline-block h-3 w-3 bg-amber-300" /> Usable
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="inline-block h-3 w-3 bg-stone-300" /> Absolute
        </span>
        <span>Peak = MIDI {maximumPeakMidi}</span>
      </div>
      <div className="flex overflow-x-auto pb-2">
        {keys.map((midi) => {
          const isWhite = WHITE.has(midi % 12);
          const isPeak = midi === maximumPeakMidi;
          return (
            <button
              key={midi}
              type="button"
              title={`MIDI ${midi}`}
              onClick={() => onSelect(midi)}
              className={[
                "relative border border-stone-400",
                isWhite ? "h-24 w-6" : "h-16 w-4 -mx-1 z-10",
                band(midi),
                selectedMidi === midi ? "ring-2 ring-teal-700" : "",
                isPeak ? "outline outline-2 outline-red-600" : "",
              ].join(" ")}
            />
          );
        })}
      </div>
    </div>
  );
}
