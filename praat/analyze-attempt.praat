# analyze-attempt.praat
# Non-interactive pitch analysis for Vocal Profile Calibrator.
#
# Usage:
#   Praat --run analyze-attempt.praat <wav> <out.tsv> <targetHz> <startTrim> <endTrim> <floorHz> <ceilingHz>
#
# TSV columns (single data row, no header):
# medianHz  pitchIqrCents  pitchDriftCents  voicedRatio  stableDurationSeconds
# rmsDb  peakDb  frameCount  voicedFrameCount  analysisError
#
# analysisError: 0=ok, 1=too short, 2=no voiced frames

form Analyze attempt
  sentence input_wav
  sentence output_tsv
  positive target_hz 261.63
  real start_trim 0.3
  real end_trim 0.3
  positive floor_hz 70
  positive ceiling_hz 600
endform

analysisError = 0
medianHz = undefined
pitchIqrCents = undefined
pitchDriftCents = undefined
voicedRatio = 0
stableDurationSeconds = 0
rmsDb = undefined
peakDb = undefined
frameCount = 0
voicedFrameCount = 0

sound = Read from file: input_wav$
duration = Get total duration

analyzeStart = start_trim
analyzeEnd = duration - end_trim

if analyzeEnd - analyzeStart < 0.2
  analysisError = 1
else
  selectObject: sound
  Extract part: analyzeStart, analyzeEnd, "rectangular", 1, "no"
  part = selected("Sound")

  selectObject: part
  intensity = To Intensity: 100, 0, "yes"
  selectObject: intensity
  rmsDb = Get mean: 0, 0, "energy"
  peakDb = Get maximum: 0, 0, "Parabolic"
  Remove

  selectObject: part
  pitch = To Pitch (ac): 0.0, floor_hz, 15, "no", 0.03, 0.45, 0.01, 0.35, 0.14, ceiling_hz

  selectObject: pitch
  frameCount = Get number of frames
  voicedFrameCount = Count voiced frames

  if frameCount > 0
    voicedRatio = voicedFrameCount / frameCount
  else
    voicedRatio = 0
  endif

  if voicedFrameCount < 1
    analysisError = 2
  else
    selectObject: pitch
    medianHz = Get quantile: 0, 0, 0.50, "Hertz"
    q1 = Get quantile: 0, 0, 0.25, "Hertz"
    q3 = Get quantile: 0, 0, 0.75, "Hertz"

    if medianHz = undefined
      analysisError = 2
    else
      if q1 <> undefined and q3 <> undefined and q1 > 0
        pitchIqrCents = 1200 * log2 (q3 / q1)
      endif

      firstHz = undefined
      lastHz = undefined
      for iframe from 1 to frameCount
        f0 = Get value in frame: iframe, "Hertz"
        if f0 <> undefined
          if firstHz = undefined
            firstHz = f0
          endif
          lastHz = f0
        endif
      endfor

      if firstHz <> undefined and lastHz <> undefined and firstHz > 0
        pitchDriftCents = abs (1200 * log2 (lastHz / firstHz))
      endif

      timeStep = Get time step
      stableFrames = 0
      for iframe from 1 to frameCount
        f0 = Get value in frame: iframe, "Hertz"
        if f0 <> undefined and medianHz > 0
          cents = abs (1200 * log2 (f0 / medianHz))
          if cents <= 35
            stableFrames += 1
          endif
        endif
      endfor
      stableDurationSeconds = stableFrames * timeStep
    endif
  endif

  selectObject: pitch
  Remove
  selectObject: part
  Remove
endif

selectObject: sound
Remove

if medianHz = undefined
  medianHz$ = ""
else
  medianHz$ = string$ (medianHz)
endif
if pitchIqrCents = undefined
  pitchIqrCents$ = ""
else
  pitchIqrCents$ = string$ (pitchIqrCents)
endif
if pitchDriftCents = undefined
  pitchDriftCents$ = ""
else
  pitchDriftCents$ = string$ (pitchDriftCents)
endif
if rmsDb = undefined
  rmsDb$ = ""
else
  rmsDb$ = string$ (rmsDb)
endif
if peakDb = undefined
  peakDb$ = ""
else
  peakDb$ = string$ (peakDb)
endif

line$ = medianHz$ + tab$ + pitchIqrCents$ + tab$ + pitchDriftCents$ + tab$ + string$ (voicedRatio) + tab$ + string$ (stableDurationSeconds) + tab$ + rmsDb$ + tab$ + peakDb$ + tab$ + string$ (frameCount) + tab$ + string$ (voicedFrameCount) + tab$ + string$ (analysisError)
writeFileLine: output_tsv$, line$
