# KO Studio

KO Studio is a local-first EP-133 workstation for playing pads, hearing
USB audio on the Mac, making drum patterns and editing short WAV files.
The [integrated kit and project workflow](docs/studio.md) is available while
[Phase 2 physical acceptance](docs/phase2-acceptance.md) remains open.
See the [integrated workstation report](docs/phase3b-report.md), [Phase 2 report](docs/phase2-report.md) and [verification record](docs/verification.md).

![Night shift with four assigned samples](docs/studio-3b.png)

## Run it

Use Node 24 or newer, npm and desktop Google Chrome. Run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open [KO Studio on this Mac](http://127.0.0.1:5173/) in Chrome. The dev server
binds to loopback. Once dependencies are installed, no internet connection,
external service or account is needed. Patterns autosave locally per browser origin.
For a first local session, choose **Library → Open Night shift**, return
to Sequencer and press Play. Save existing work first. Undo restores the
previous pattern during the session. Try A1–A6 and select the source
below Bass to explore Filter & drive.
Auto uses original preview drums when disconnected. Sample tracks play the assigned audio. Try Academy for Week 1 exercises.
Use Library to save snapshots and export a portable project with audio. JSON holds references only.

Choose **Samples** to try the original drum examples or drop in a WAV.
Trim, fade and normalise a sound, then choose **Save copy** to keep a
reversible edit, **Assign** to play it on a track or **Export WAV** to download it. Opening Samples
stops Studio playback and disarms recording. The USB monitor stays independent.
See the [editor walkthrough and stereo delay exercise](docs/samples.md).

To [check the installed firmware](docs/hardware-check.md#read-the-installed-firmware),
leave normal MIDI disconnected and open **Device → Check firmware**.
The connected EP-133 reported OS and software **2.6.1** on 17 December 2026.
This check reads identity and version only.

**Live inventory is paused.** During a separate read-only trial, the
sampler displayed an error. The normal display returned after a restart.
The production app excludes the FILE reader. For sample and project
inspection, use an existing backup in **Device → Inspect .pak / .ppak**.
See the [hardware findings and interruption record](docs/verification.md)
and [offline workflow](docs/hardware-check.md#inventory-status).

1. Try a pad before connecting. **SIM** shows the bytes the app would send.
   Simulated MIDI is silent. Assigned local samples and explicit Preview pads play on the Mac. The graphic responds to notes and velocity.
2. Turn down the listening level. Stop recording, sampling and playback on
   the K.O. II. Exit Keys mode and connect by USB-C.
3. Click **Connect MIDI**, allow access and check the input and output
   selectors. A unique EP-133 port is selected in each direction.
4. Play the device and look for **IN**. Press a screen pad to send **OUT**.
   Listen on the hardware or your configured audio route. MIDI carries
   performance instructions. Audio follows its own route.
5. Click **Disconnect** to release held app notes and close the ports.
   See the [hardware check](docs/hardware-check.md) for the full test.

For USB sound choose **Find audio**, allow the browser permission and
choose **EP-133 → Mac mini Speakers**. Click **Monitor**. On the tested
unit the sampler volume knob can be turned to zero while the Mac remains
audible. See [audio routing](docs/audio.md) and [the sequencing guide](docs/sequencing.md).

## Use an EP-133 backup locally

Choose **Device → Inspect .pak / .ppak** to browse a local archive, audition
the pad map and save WAVs or a kit. For the tested factory archive, select
**P01 → Open house loop**. This creates an editable Studio beat using the
factory Group A pad addresses. Save the current project first.
See the [archive walkthrough and limits](docs/backup-workflow.md).

Use **Index formats & pads** to filter sounds by encoding and known assignments. [Supported native loops](docs/native.md) can retain their local gate durations. The newer A22 and B04 layouts remain undecoded.

## Prepare a manual K.O. II kit

In **Library**, export your project for editing and choose **Export manual ZIP** for converted WAVs, a pad worksheet, a step sheet and a JSON manifest. Try **Open Night shift** after saving current work. [Installation and recording](docs/portability.md) remain separate, unverified physical steps. No hardware writes are authorised. See the [incident review](docs/incident.md).

## Controls

| Control | Behaviour |
| --- | --- |
| Pad | Press and release with mouse, touch or a focused button's Space/Enter keys. Multiple touches are supported. |
| Group heading or A–D | Selects which bank the computer keyboard plays. The hardware's active group stays independent. |
| 0–9, period, Enter | Plays the matching pad in that bank. Enter activates a focused button first. |
| Channel / Velocity | Drag vertically or horizontally, use arrow keys for single steps, Home/End for limits or double-click to reset. These controls apply to outgoing notes. |
| Play / Space | Start or stop the Studio loop. Use Space outside interactive controls. |
| Arm | Record incoming MIDI notes into the software pattern during playback. |
| Shift-click | Inspect a step and adjust velocity, probability and gate. |
| Cmd/Ctrl+Z | Undo. Add Shift to redo. |
| Esc / Panic | Stop the sequencer, disarm, release app notes where connected and return to notes-only mode. |
| Notes / Numbers | Switch the small pad legends between pitches and MIDI note numbers. |
| MIDI monitor | Filter by direction or notes, freeze the view, clear events or collapse the log. The newest 160 events stay in memory. Pause only freezes the display. |
| ? | Opens a quick guide. |

**Connect MIDI** requests ordinary Web MIDI with SysEx off. Studio notes
only is the default. Studio master explicitly enables F8 timing clock.
The separate firmware check requests SysEx for two fixed inquiries.
The production build has no live file requests, hardware writes, restore
or sample transfer commands.

**Keep the device out of record and sample modes.** Received notes can be
recorded by an armed instrument. No software can deliver a release across
an unplugged cable.

## Development

| Command | Scope |
| --- | --- |
| `npm test` | Node tests for MIDI, audio, patterns, transport, WAV handling and edits |
| `npm run typecheck` | Strict TypeScript for source, tests and configuration |
| `npm run build` | Type check and production build to `dist/` |
| `npm run preview` | Serve the existing build on loopback |
| `npm run test:e2e` | Build and run Playwright against a dedicated preview on port 4175 using simulated Web MIDI |
| `npm run check` | Unit tests, type check, production build and Chrome tests |
| `npm run benchmark` | Optional virtual CoreMIDI [timing benchmark](docs/timing.md) on macOS with Chrome and Apple developer tools |
| `npm run verify:backup -- path/to/archive.pak` | Offline archive checks and aggregate counts, no MIDI or file extraction |
| `npm run verify:patterns -- path/to/archive.ppak` | Compare offline P01 with the [A22 and B04 observations](docs/native.md) without decoding sample audio |
| `npm run verify:ports` | Separate, optional **physical** check with a trusted dev server running on port 5173. See the [procedure](docs/hardware-check.md). |
| `npm run verify:firmware -- --ready` | Optional **physical** identification using a fresh local build. Follow the [preparation steps](docs/hardware-check.md#read-the-installed-firmware) first. |

The browser suite uses installed Chrome by default. For a machine without
Chrome, install Chromium with `npx playwright install chromium` and run
`KO_CHROMIUM=1 npm run check`. The physical scripts target Chrome.

## Engineering notes

- [Assign sounds, mix, save a kit and export a project](docs/studio.md)
- [Sequencing and Academy](docs/sequencing.md)
- [Samples, WAV formats and onset measurement](docs/samples.md)
- [USB monitoring, mute and latency](docs/audio.md)
- [Timing, sync modes and benchmark](docs/timing.md)
- [Pattern storage and JSON format](docs/patterns.md)
- [Architecture](docs/architecture.md) and [decision records](docs/decisions.md)
- [Phase 2 acceptance checklist](docs/phase2-acceptance.md)
- [Hardware, browser and protocol research](docs/research.md)
- [Factory pad map, sample import and local house loop](docs/backup-workflow.md)
- [Offline backup inspector, compatibility and native exchange research](docs/device-research.md)
- [Physical verification procedure](docs/hardware-check.md)
- [Evidence and remaining tests](docs/verification.md)
- [Roadmap and exit criteria](docs/roadmap.md)

This is an independent project. No factory samples or proprietary assets are included.
