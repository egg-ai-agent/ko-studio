# Research notes · 16 December 2026

The sources below establish the published profile. [Session evidence](verification.md)
records what was actually observed with one device. Firmware, system settings,
the active project and pad overrides can all affect the result.

## EP-133 firmware and MIDI

The manufacturer’s [downloads index](https://teenage.engineering/downloads)
and [guide index](https://teenage.engineering/guides) list **2.6.1**. The
[device-specific change log](https://teenage.engineering/downloads/ep-133)
reviewed here ends at **2.6**, dated 4 December 2026. Its MIDI changes specify
that unassigned pads transmit their map notes and individually channelled pads
listen only on the assigned channel. Patch-level differences remain uncertain.
On 17 December the connected unit independently reported **2.6.1** in
[two metadata checks](verification.md). No update was made.

[System guide §§14.1–14.2](https://teenage.engineering/guides/ep-133/system)
is the mapping authority. Note numbers are decimal. In this convention note
60 is C4. Below, each cell gives the group’s three notes in left-to-right
order for one physical row.

| Physical keys | Group A | Group B | Group C | Group D |
| --- | --- | --- | --- | --- |
| 7, 8, 9 | 45, 46, 47 | 57, 58, 59 | 69, 70, 71 | 81, 82, 83 |
| 4, 5, 6 | 42, 43, 44 | 54, 55, 56 | 66, 67, 68 | 78, 79, 80 |
| 1, 2, 3 | 39, 40, 41 | 51, 52, 53 | 63, 64, 65 | 75, 76, 77 |
| . , 0, Enter | 36, 37, 38 | 48, 49, 50 | 60, 61, 62 | 72, 73, 74 |

- **Normal pad mode.** The 12 physical positions address four logical banks.
  The app's group buttons change computer-keyboard focus only.
- **Channel and mode.** System 110 receives all channels and sends on 1.
  Settings 111–126 select a single channel. Setting 127 restricts sending to
  pads with a channel assignment. [Sound Edit §8.2.5](https://teenage.engineering/guides/ep-133/modes)
  describes pad-specific channels. Keys mode changes incoming interpretation
  to chromatic playing. An EMPTY sound can still have a MIDI role. See
  [external MIDI examples §§12.8–12.9](https://teenage.engineering/guides/ep-133/how-to).
- **Other signals.** The chart documents clock, transport, program and bank
  selection, controller functions and SysEx identity and proprietary traffic.
  For example, CC12 and CC13 address effects. Phase 1 only displays non-note
  traffic the browser delivers. The [technical specifications](https://teenage.engineering/guides/ep-133/tech-specs)
  distinguish 96 ticks per quarter note internally from the available
  external analogue sync rates. Do not use 96 as a MIDI clock rate.

## Audio and sample limits

The [product specifications](https://teenage.engineering/products/ep-133) and
[firmware feature guide](https://teenage.engineering/guides/ep-133/whats-new)
describe mono and stereo 16-bit sampling, a high rate of 46,875 Hz, and up to
16 mono or 12 stereo voices. Stretching, pitch and stereo use affect capacity.
OS 2.5 added bidirectional USB audio, 26,250 and 32,000 Hz recording options and
up to 40 seconds of mono recording. The stream rate macOS reports is separate
from stored sample rates. Phase 1 did not open an audio stream. Phase 2 added opt-in [monitoring](audio.md).

The current product page and [sample guide §10.2](https://teenage.engineering/guides/ep-133/functions)
describe 128 MB. The [older Sample Tool support article](https://support.teenage.engineering/hc/en-us/articles/11639171890204-how-to-use-the-EP-sample-tool)
describes 64 MB and 999 slots. Use the actual unit's available space before
planning any transfer. The guide says Sample Tool preserves rates below
46,875 Hz. Community tools work with WAV files. The official pages reviewed
do not establish a complete import codec list. Validate container, channels,
bit depth, rate conversion, duration and size separately before accepting a
format. No format was transferred in this phase.

## Sample Tool and open-source evidence

The [manufacturer’s instructions](https://support.teenage.engineering/hc/en-us/articles/11639171890204-how-to-use-the-EP-sample-tool)
confirm desktop Web MIDI over USB for sample management, pad assignment and
backup/restore. They do not supply a stable public file API.

| Community source | Earlier leads for the [offline prototype review](device-research.md) |
| --- | --- |
| [ep-series-sysex](https://github.com/kmorrill/ep-series-sysex) | Protocol notes, project and backup layouts, Python tooling, request IDs and seven-bit payload packing |
| [ko2-io](https://github.com/trusch/ko2-io) | Rust implementation of file operations over USB MIDI, WAV handling and project tooling, drawing on earlier community work |
| [EP-133 Project Export](https://github.com/giers10/ep-133-project-export) | Independent export workflow, archive parsing and DAW conversions |

These projects describe manufacturer-specific SysEx frames (manufacturer
ID `00 20 76`, EP-133 product `33`, FILE command `05`, hexadecimal) with
request/reply correlation and packed data. Listing, reading, modifying and
deleting are separate operations. This is **community evidence**, with
shared provenance in some implementations. No community code was imported.
Performance MIDI requests `sysex: false`. The firmware check separately
requests SysEx for identity and metadata. The later [inventory check](device-research.md#live-inventory)
observed a limited read-only FILE subset on OS 2.6.1. Live access is
now suspended following the [interruption](verification.md). No write safety
or sample retrieval compatibility follows from these reads. Use the
official tool separately for backups.

## Browser, timing and permissions

- The [Web MIDI specification](https://www.w3.org/TR/webmidi/) and
  [MDN overview](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)
  cover secure contexts, permission, port maps, state changes and events.
  Use a top-level loopback page or HTTPS. An embedding policy can deny MIDI.
- [Chrome’s permission change](https://developer.chrome.com/blog/web-midi-permission-prompt)
  applies even to ordinary MIDI. [Compatibility data](https://caniuse.com/midi)
  indicates desktop Chromium and Firefox support, with no native Safari
  support. Browser policy and platform vary. Only macOS Chrome was tested.
- [MIDIOutput.send](https://developer.mozilla.org/en-US/docs/Web/API/MIDIOutput/send)
  queues bytes with an optional performance-clock deadline. Successful return
  cannot confirm an audible hit. Event delivery, USB buffering and the audio
  path introduce separate delays. A recorded press duration is not latency.
- [Web Audio](https://webaudio.github.io/web-audio-api/) and
  [A tale of two clocks](https://web.dev/articles/audio-scheduling) explain
  audio scheduling and main-thread timer jitter. Studio now uses
  audio-clock scheduling and short lookahead with measured clock conversion.
  See [architecture](architecture.md) for the library comparison.

## Phase 2 addendum · 16–17 December 2026

- [What's new](https://teenage.engineering/guides/ep-133/whats-new) describes
  bidirectional USB audio. The [system guide](https://teenage.engineering/guides/ep-133/system)
  describes sampler USB input and MIDI clock settings. The owner confirmed
  independent Mac listening with sampler volume at zero on this unit. See
  [monitoring](audio.md) for routing and [acceptance](phase2-acceptance.md)
  for physical checks.
- [Play and record](https://teenage.engineering/guides/ep-133/play-and-record)
  documents the device's own performance modes. Studio recording is an
  independent quantised software overdub. Nothing arms the hardware.
- [Chrome output selection](https://developer.chrome.com/blog/audiocontext-setsinkid),
  [media device enumeration](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/enumerateDevices)
  and [capture constraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
  informed the two-stage permission and routing design. Actual negotiated
  stream settings are displayed during monitoring.
- The [MIDI message reference](https://midi.org/summary-of-midi-1-0-messages)
  defines 24 pulses per quarter. Only the Studio master mode transmits
  timing clock. [Timing evidence](timing.md) distinguishes virtual delivery,
  device verification and audible onset.

### Stacked attacks

The owner reported that some simultaneous sounds might be hard to hear.
The [mute group section](https://teenage.engineering/guides/ep-133/modes)
describes groups in which the most recent hit cuts off other members.
[Published voice limits](https://teenage.engineering/guides/ep-133/whats-new)
are up to 16 mono or 12 stereo voices, reduced in some circumstances.
A small number of simultaneous sequencer rows alone does not prove voice
exhaustion. Long previous notes, mute groups, velocity, masking and timing
are separate variables. See the [diagnostic procedure](sequencing.md).

## Local WAV editing · 17 December 2026

The owner later reported that the apparent stacked omissions seemed
resolved. The [verification record](verification.md) keeps the original
observation and evidence limits.

The [RIFF layout](https://learn.microsoft.com/en-us/windows/win32/xaudio2/resource-interchange-file-format--riff-)
defines sized chunks and alignment. The [WAVEFORMATEX fields](https://learn.microsoft.com/en-us/windows/win32/api/mmreg/ns-mmreg-waveformatex)
describe frame stride, channel count and sample rate. The sample reader
accepts a [specific subset](samples.md) tested with generated fixtures.
The [Web Audio specification](https://www.w3.org/TR/webaudio-1.0/#dom-baseaudiocontext-decodeaudiodata)
explains why decoding through a playback context can change frame counts.
The editor preserves file rate independently of the output device.
Hardware sample acceptance, device read-back and transfer remain untested.

## Phase 3B controller routing

The [official external MIDI guide](https://teenage.engineering/guides/ep-133/how-to)
documents sound 000 as a way to use a pad for MIDI without consuming a
voice. The [system guide](https://teenage.engineering/guides/ep-133/system)
describes channel restrictions and MIDI thru. Actual EMPTY pad output still
requires a firmware-specific check. Studio does not configure these settings.

## Public factory pack · 17 December 2026

The [EP Sample Tool's factory file](https://teenage.engineering/apps/ep-sample-tool/assets/ep-133-factory-content-DRyE_DHC.pak)
provided first-party, offline data for the [verification run](verification.md).
It confirms the inspected container and several pad layouts for a single
pack. It cannot establish live FILE semantics, today's installed OS, exact
pad behaviour on a specific sampler or the native pattern format. Studio
uses only the archive selected by the user. No factory files ship in Git.
