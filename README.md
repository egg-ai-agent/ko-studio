# KO Studio

A local MIDI instrument and diagnostic console for the Teenage Engineering
EP-133 K.O. II. Phase 1 covers USB MIDI discovery, playing and monitoring
the 48 standard pads, and connection recovery.

![KO Studio in silent local preview with all four pad groups and MIDI monitor](docs/preview.png)

## Run it

Use Node 24 or newer, npm and desktop Google Chrome. Run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open [KO Studio on this Mac](http://127.0.0.1:5173/) in Chrome. The dev server
binds to loopback. Once dependencies are installed, no internet connection,
external service or account is needed. Nothing is stored between page loads.

1. Try a pad before connecting. **SIM** shows the bytes the app would send.
   Pad preview is silent. The graphic responds to notes and velocity.
2. Turn down the listening level. Stop recording, sampling and playback on
   the K.O. II. Exit Keys mode and connect by USB-C.
3. Click **Connect MIDI**, allow access and check the input and output
   selectors. A unique EP-133 port is selected in each direction.
4. Play the device and look for **IN**. Press a screen pad to send **OUT**.
   Listen on the hardware or your configured audio route. MIDI carries
   performance instructions. Audio follows its own route.
5. Click **Disconnect** to release held app notes and close the ports.
   See the [hardware check](docs/hardware-check.md) for the full test.

See [Live USB monitoring](docs/audio.md) to hear the EP-133 through the Mac independently of MIDI.

## Controls

| Control | Behaviour |
| --- | --- |
| Pad | Press and release with mouse, touch or a focused button's Space/Enter keys. Multiple touches are supported. |
| Group heading or A–D | Selects which bank the computer keyboard plays. The hardware's active group stays independent. |
| 0–9, period, Enter | Plays the matching pad in that bank. Enter activates a focused button first. |
| Channel / Velocity | Drag vertically or horizontally, use arrow keys for single steps, Home/End for limits or double-click to reset. These controls apply to outgoing notes. |
| Esc | Releases notes held by KO Studio. |
| Notes / Numbers | Switch the small pad legends between pitches and MIDI note numbers. |
| MIDI monitor | Filter by direction or notes, freeze the view, clear events or collapse the log. The newest 160 events stay in memory. Pause only freezes the display. |
| ? | Opens a quick guide. |

The app requests ordinary Web MIDI on demand. It never transmits SysEx,
transport, clock, controller, program, sample or project commands.
**Keep the device out of record and sample modes.** Received notes can be
recorded by an armed instrument. No software can deliver a release across
an unplugged cable.

## Development

| Command | Scope |
| --- | --- |
| `npm test` | Node tests for the profile, codec and session using in-memory ports |
| `npm run typecheck` | Strict TypeScript for source, tests and configuration |
| `npm run build` | Type check and production build to `dist/` |
| `npm run preview` | Serve the existing build on loopback |
| `npm run test:e2e` | Build and run Playwright against a dedicated preview on port 4175 using simulated Web MIDI |
| `npm run check` | Unit tests, type check, production build and Chrome tests |
| `npm run verify:ports` | Separate, optional **physical** check with a trusted dev server running on port 5173. See the [procedure](docs/hardware-check.md). |

The browser suite uses installed Chrome by default. For a machine without
Chrome, install Chromium with `npx playwright install chromium` and run
`KO_CHROMIUM=1 npm run check`. The physical script targets Chrome.

## Engineering notes

- [Architecture and design decisions](docs/architecture.md)
- [Hardware, browser and protocol research](docs/research.md)
- [Physical verification procedure](docs/hardware-check.md)
- [Evidence and remaining tests](docs/verification.md)
- [Roadmap and exit criteria](docs/roadmap.md)

This is an independent project. No factory samples or proprietary assets are included.
