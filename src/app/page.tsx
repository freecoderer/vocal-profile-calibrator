import type { Metadata } from "next";
import { CalibratorApp } from "@/features/vocal-profile/components/CalibratorApp";

export const metadata: Metadata = {
  title: "Vocal Profile Calibrator",
  description:
    "Guided vocal range measurement with local Praat analysis and RAW/profile export.",
};

export default function Home() {
  return (
    <main className="min-h-full bg-stone-100 text-stone-900">
      <CalibratorApp />
    </main>
  );
}
