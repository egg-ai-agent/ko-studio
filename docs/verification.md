# Verification record · 16 December 2026

## Phase 1 acceptance

After the instrumented checks below, the owner tested KO Studio with the
EP-133 and reported that bidirectional MIDI communication worked well.
This completes Phase 1. A7 is the only pad with individually recorded
physical input and playback results. The broader test did not include a
per-pad log or a report on cable removal.

## Environment

The folder already had an empty Git repository on main and an origin remote.
No existing application files or commits were present. Testing used an
Apple Silicon Mac mini on macOS 26.7.3, Node 24.11.1, npm 11.6.2, Git 2.56.1
and Google Chrome 159.0.8154.108. Chrome ran in temporary test contexts.
The owner reported current firmware, backup and factory reset, USB audio,
USB MIDI and prior official Sample Tool use. KO Studio did not query the
firmware or read the backup.

## Physical EP-133

| Check | Result | Evidence |
| --- | --- | --- |
| USB enumeration | Passed | macOS reported EP-133 from teenage engineering, vendor 2367 and product 8020 in hex |
| CoreMIDI | Passed | One online source and one online destination, both named EP-133 |
| Chrome Web MIDI | Passed | KO Studio opened both real endpoints, disconnected and reopened both. Ordinary MIDI access returned with SysEx disabled. |
| Input, A7 | Passed | Owner confirmed tapping physical group A, key 7. KO Studio received channel 1 note 45 at velocity 100, then a zero-velocity release. |
| Output, A7 at 40 | Inconclusive for playback | Chrome accepted one authorised note and release. The owner reported silence although the physical pad was audible. |
| Output, A7 at 100 | Passed for audible playback | A second authorised tap matched the velocity of the captured physical attack. The owner confirmed hearing A7. |
| Audio enumeration | Observed only | Core Audio reported two inputs and outputs for EP-133 at 48 kHz. The sampler was the default Mac input and Mac mini Speakers the default output. KO Studio did not capture audio or change routing. |

### Raw monitor observations

Times are local to the test Mac. The differences between these timestamps
describe the time between events. They do not measure audible latency.

| Time | Direction | Bytes in hex | Interpretation |
| --- | --- | --- | --- |
| 22:46:12.482 | IN | `90 2D 64` | A7 attack at 100 |
| 22:46:12.550 | IN | `90 2D 00` | A7 release via Note On with zero velocity |
| 22:51:12.513 | OUT | `90 2D 28` | A7 attack at 40 |
| 22:51:12.665 | OUT | `80 2D 00` | A7 release |
| 22:52:51.750 | OUT | `90 2D 64` | A7 attack at 100 |
| 22:52:51.902 | OUT | `80 2D 00` | A7 release |

During the instrumented output checks, KO Studio sent two individually
authorised note pairs to the sampler. No sample or project operations were performed.
Web MIDI accepted both pairs. The cause of the silent first test is unknown.
There is insufficient evidence to infer a minimum velocity or change the
1–127 output range. The default is 100.

## Virtual destination and simulated tests

A temporary macOS CoreMIDI destination independently received `90 2D 64`
and `80 2D 00` through the real Chrome MIDI implementation. Its removal
showed up as an offline selection. The test allowed sends to that virtual
destination only. An initial attempt counted an unrelated identity request
on the virtual port and stopped too soon. Filtering for note messages
corrected that test. This check did not exercise the sampler.

`npm run check` passed with strict type checking, a production build, 13 Node
tests and 8 Chrome tests. The automated suite used synthetic ports. It
checked the mapping of every pad, encoding on all 16 channels, all 48
clickable note pairs, input monitoring, permission errors, preview, touch,
keyboard interaction, focus loss, routing and recovery. Layouts were
inspected at desktop and phone widths between 320 and 1440 pixels.

## Follow-up hardware checks

- Confirm the other 47 physical positions and compare the actual sounds of
  populated pads. Record each result separately.
- Verify physical cable removal and automatic reconnect on this unit.
  Manual reconnect passed. Simulated hot-plug and real virtual destination
  removal passed.
- Record the precise installed firmware, per-pad overrides and gated-sound
  release behaviour before attributing further results to a firmware version.
- No end-to-end latency, timing under sustained load, sample formats,
  transfer compatibility or physical SysEx behaviour was tested.

Use the [hardware checklist](hardware-check.md) for repeatable follow-up.
