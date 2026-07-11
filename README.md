# Vocal Profile Calibrator

Personal vocal-range measurement for Windows desktop (Next.js).

Measures notes with **local Praat**, stores a **measurement session**, generates a **`voice-profile.json`**, and can validate melodies.  
Live on-screen pitch (note + cents + hold ring) guides singers **without absolute pitch**.  
Default Praat grading is **lenient** (±60¢); switch to **strict** in the UI if needed.  
**Skills packaging (`SKILL.md`) is out of scope.**

## Install Praat (required)

Pitch analysis runs the Praat CLI on your machine. The browser never does F0 detection itself.

### Windows (recommended)

```powershell
winget install --id UniversityOfAmsterdam.praat -e --accept-package-agreements --accept-source-agreements
```

1. Close and reopen the terminal (PATH refresh).
2. Confirm:

```powershell
where.exe Praat
Praat --version
```

If `where` fails, set an explicit path (PowerShell):

```powershell
$env:PRAAT_PATH = "$env:LOCALAPPDATA\Microsoft\WinGet\Links\Praat.exe"
```

Or permanently:

```powershell
[System.Environment]::SetEnvironmentVariable(
  "PRAAT_PATH",
  "$env:LOCALAPPDATA\Microsoft\WinGet\Links\Praat.exe",
  "User"
)
```

### Manual download

1. Open [https://www.fon.hum.uva.nl/praat/](https://www.fon.hum.uva.nl/praat/)
2. Download the Windows 64-bit zip
3. Extract and point `PRAAT_PATH` at `Praat.exe`

### macOS / Linux

Install Praat from the official site or your package manager, then ensure `praat` is on `PATH` or set `PRAAT_PATH`.

## App setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## User flow

1. Read preparation instructions and confirm
2. Enable mic, pass quality checks
3. **Explore lowest / highest** with live pitch visual (like a tuner)
4. Confirm starting note (or continue from explore midpoint)
5. Guided descending → ascending → boundary retest (live pitch + Praat)
6. Review ranges on piano keyboard
7. Save profile locally + download RAW JSON

## Key paths

| Path | Role |
|------|------|
| `praat/analyze-attempt.praat` | Non-interactive pitch script |
| `POST /api/vocal-profile/analyze-attempt` | WAV → Praat → analysis JSON |
| `POST /api/vocal-profile/generate-profile` | Session → VoiceProfile |
| `GET/POST /api/vocal-profile/current` | Load/save active profile under `data/` |
| `data/voice-profile.json` | Active profile (created on save) |

## Scripts

```bash
npm run dev
npm test
npm run build
```
