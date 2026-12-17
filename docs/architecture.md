# Architecture

KO Studio runs as a single local browser application. Vite serves the app on
loopback during development. The production build is static. React is the
control surface. A TypeScript MIDI session owns performance I/O. A separate monitor
manages browser audio permissions and routes. The sample editor stores
audio locally on explicit assignment, bundle import or Save copy. The live monitor never records. There is
no backend, cloud account or telemetry.

## Boundaries

- The EP-133 profile translates physical pad labels to MIDI note numbers.
  The codec validates outbound notes and interprets incoming bytes independently
  of the UI. No component can submit a raw packet.
- A session owns Web MIDI access, port selection, listeners, active notes and
  the recent event history. It exposes snapshots to React. A browser MIDI
  adapter is replaceable with in-memory test ports.
- The view owns interaction and display state. Pointer and keyboard handlers
  enter the same note path. Incoming messages never trigger output. A local
  preview exercises the codec without opening devices.
- There is no persistent hardware mirror. An observed note confirms a
  message arrived. It cannot identify a sample or establish audibility.

## Safety

Request ordinary MIDI only on a Connect gesture. Select a unique EP-133 by
name or require a manual choice. Never fall back to an unrelated destination.
Transmit note on and note off for the documented range. Only explicit
Studio master mode also sends F8 clock. This path has no device probe,
MIDI thru, transport commands, CC, program change, SysEx, sample transfer
or project command. The separate firmware check is described below.
Hardware recording and sampling must be off during performance tests.

## Session behaviour

`src/midi/ports.ts` requests performance MIDI with SysEx disabled. The user moves from
idle to requesting to enabled, or back to idle on denial or cancel. Enabled
means access exists. Each direction separately has a selected ID, list of
available endpoints and a pending, open, missing, disabled or failed state.

- Automatic search resolves only a unique, matching EP-133 name per direction.
  Names are a discovery hint, not authentication. Inspect both selectors.
  Manual choices are per session. Off stays off until changed or disconnected.
- Access state changes refresh both lists. The session remembers a resolved ID
  across unplugging, detaches stale listeners, and reopens that ID on return.
  Choose the new port manually if Chrome assigns another ID. Disconnect forgets
  both IDs. Opening a port can itself emit a state change. A pending reference
  suppresses duplicate opens. Revisions invalidate late promises.
- `src/midi/session.ts` tracks a source (key or pointer) separately from the
  voice (port, channel, note). Multiple sources holding one voice share one
  attack and one final release. A release uses the attack's original channel
  even if the dial has moved. Changing output, losing focus, hiding the tab,
  pressing Escape or disconnecting releases held app voices. Removed hardware
  may miss releases. There is no replay on reconnect.
- Received gates are tracked by channel and note, separately from sent notes.
  A Note On with velocity zero closes the gate. A log entry includes the actual
  bytes so the two release encodings remain distinguishable. The default-map
  highlight is an interpretation, never a hardware state query.
- The recent log holds 160 events. Old clock messages can displace notes.
  Filtering is a view operation. The current gate state and last attack are
  independent of the log. Pause snapshots the visible history. Clearing or
  pausing never interrupts playing.
- Live MIDI state is in memory. Reload drops the connection and log. The browser may
  remember site permissions independently. If a user chooses a port manually
  the app can address other MIDI equipment, so check the destination first.

## Timing and audio

Presses call `MIDIOutput.send` synchronously in the input handler. Incoming
timestamps come from `MIDIMessageEvent.timeStamp`. Local events use
`performance.now()`. Conversion to local wall time happens only for the log.
React receives at most one visual update per animation frame. A tap shorter
than a frame may only be visible in the last-note readout and the log.

The Studio service owns a transport outside React. It translates each
scheduled sixteenth into metronome accents, software drum hits or MIDI
gates. The MIDI session pairs queued attacks and releases by note and
channel. The clock follower consumes incoming F8 events before rendering.
Only every 24th clock requests a display refresh. Clock-only messages are
filtered from Events and can be viewed separately. See [timing](timing.md)
for definitions, stop policy and measurements.

Live monitor audio runs on a dedicated interactive AudioContext. Input
stereo goes directly through a gain node to the selected sink. A parallel
worklet calculates peaks without blocking playback. Its updates change
meter styles directly. The independent preview context schedules original
Web Audio percussion and a metronome against the system output. Stopping
transport silences preview nodes without disturbing USB monitoring.

## Pattern state

Workspace publishes immutable snapshots to React and owns undo history.
Stored projects include patterns and selected preferences. Transport,
arming and device lifetimes stay outside the document. Presets are factories
for editable local data, with no MIDI side effects on load. See the
[format and storage policy](patterns.md) and [decision records](decisions.md).

## Sample workspace

The workspace switch calls Studio stop before opening Samples. React
Activity hides the inactive view, preserving edits while removing keyboard
listeners and stopping its audio effects. USB monitoring and port lifetimes
stay outside this switch. The sample editor has no reference to MIDI.

- `src/samples/wave.ts` bounds input before allocating channel buffers.
  `edit.ts` applies a half-open interval, linear amplitude fades and common
  gain to new Float32 channels. Shorter trims scale overlapping fades down
  to leave at least one full-level frame. Only edit values enter undo history.
- The canvas plots per-column extrema. A separate animation loop reads
  playback position from the audio clock. The player invalidates pending
  resumes on Stop and closes the audition context when leaving Samples.
  Playback uses the system output with its own gain. Export runs locally
  from the rendered PCM and omits audition gain.
- `shelf.ts` uses database `ko-studio-samples`, store `clips`, version 1.
  The name keys an edit and immutable source reference. Legacy snapshots embed the WAV. Reads
  revalidate both. An atomic add prevents overwriting another saved copy.
  See the [user guide](samples.md) and [ADR 006](decisions.md).

## Shared playback

Studio resolves each event to a single output via instrument.ts. The original
transport owns note time. Instruments converts each deadline to context time.
An immutable revision cache preloads decoded buffers and thumbnail extrema
on workspace changes, dropping entries when no tracks reference them.
No IndexedDB work occurs inside a scheduled hit. Preview buffers are prepared
before playback. The metronome and monitor remain independent.

The live and offline paths share VoiceBus. Each local hit gets a source,
amplitude ramp and stereo panner. Rate tuning affects duration. A .45 master
gain leaves mix headroom. The local analyser reads a downmix, so the offline
per-channel peak check is authoritative for export. See [timing](timing.md).

## Dependency choices

React and React DOM are the only direct runtime packages. Native Web MIDI
covers port lifetimes and byte-level diagnostics. Vite and TypeScript provide a
small static build. Node's built-in test runner executes erasable TypeScript.
Playwright tests browser input, DOM behaviour and routing separately from
physical checks. Fonts, icons and the display are local CSS and SVG.

Native Web Audio now handles instrument playback and offline rendering. [Tone.js](https://github.com/Tonejs/Tone.js) offers musical time,
a transport, instruments and effects. Its transport and lookahead would add
a second timing model to the existing transport.
[Howler](https://github.com/goldfire/howler.js) is useful for sample playback
and sprites but does not solve device routing or clock alignment. Defer both.
Compare timing, cancellation, bundle impact and offline rendering in a
measured prototype before adopting an audio layer.

The sample library stays separate from MIDI session state.
Hardware writes would require their own permission boundary,
firmware-specific fixtures, a preview of the exact target and change, explicit
authorisation per destructive operation, a recoverable backup and read-back
verification. No such pathway exists in this build.

## Read-only discovery

**Connected sampler.** Only the dedicated Device gesture can enter
`src/device/discovery.ts`. Normal MIDI holds a shared Web Lock. The check
requires exclusive ownership on this origin, with no queue. It uses
separate SysEx access and one unique, initially closed input/output pair.
The manufacturer, port names, connection and object identities are checked.
An exact universal identity must precede one empty metadata request.
`src/device/identity.ts` verifies the transaction, status and firmware
fields. The view receives a timestamped, in-memory summary. Normal MIDI
drops SysEx before decoding or logging. No raw message API reaches React.

Permission, each port open, each identity reply and cleanup have deadlines
of 30 s, 2.5 s, 1.8 s and 1.5 s respectively. Late grants cannot send.
Leaving Device, hiding the tab, cancellation, transport changes or route
loss interrupt the check. Detach listeners, close ports and release
ownership on exit. No retry or automatic reconnect. Chrome permission
may outlive the session. Other origins, profiles and native clients
cannot be excluded by this lock. Close them before checking.

**Inventory simulation.** The production entry point has no FILE transport.
The separate browser test builds `tests/inventory.html` in memory. Its
only responder is a Playwright function backed by generated data. An
independent test checks the modules in every application bundle. A live
trial exposed unresolved [failure handling](verification.md).

In simulation, `src/device/inventory.ts` verifies model, mode and firmware.
The typed FILE codec encodes only unsubscribed INIT, expected directory
and metadata reads, and project GET. Check response direction, command,
transaction ID, status, page echo and size before assembling any data.
A project read ends exactly at the declared size. Each project is limited
to 4 MiB, the full set to 8 MiB and each metadata record to 8 KiB.
A mismatch in the final storage or active project check rejects the entire
snapshot. This cannot guarantee atomicity. The lab exercises cancellation,
assignment comparison and local browsing with no Web MIDI adapter.

**Offline archive.** Device also mounts an ephemeral backup inspector. The archive reader handles
container bounds and checksums. ReadSession validates queries, correlates
responses and enforces a single in-flight request. The native decoder and
comparison functions operate on memory only. No MIDI or write-command
encoder exists in the file reader. The UI requests a transport stop
before heavy reads. See [device research](device-research.md).

The local-copy module plans a group or project from declared sizes and
pad IDs, then reads each unique WAV slot serially, checks supported PCM
and builds a project in memory. Explicit interface actions commit a shelf
copy, save a kit together with its assets in one IndexedDB transaction,
or store the asset set and switch projects with Undo. A workspace change
or navigation during an asynchronous open prevents the switch. Unreferenced
hashes can remain if an open is interrupted after the asset transaction.
The local audition player has a single quiet voice. It stops with Studio
or when Device unmounts. No selection sends a pad note.

Incoming MIDI attacks are published separately from held-pad snapshots.
The readout stays visible after release. Visual feedback never schedules
an extra voice or changes the selected mixer strip.

## Local sound design

The one-shot generator computes an integrated pitch sweep for the kick
and a fundamental with decaying harmonics for bass. It creates a new WAV
on demand. Night shift prepares five distinct assets for six assignments,
including two different trims of one hat, using the normal digest store.

For each software note, VoiceBus connects a buffer source, optional
BiquadFilter and WaveShaper, amplitude envelope, independent cut envelope,
stereo panner and master. Identical drive values reuse a bounded table
of 1,025-point symmetric curves. The shaper uses 2× oversampling. No
effect has a separate transport or post-note delay. Choke and release
fades start at their own deadlines. Natural completion and explicit
cancellation disconnect every per-voice node.

## Offline portability

- **Evidence boundaries.** Identity is a time-stamped USB result. The historical hardware inventory is a dated observation in the verification log. The app has no active storage mirror. Backup type, generation date, model and OS are claims from the selected file. Neither factory nor user archive metadata authenticates a device. Local copies become independent Studio projects.
- **Quarantined lab.** Replay owns a single pending deadline and one synthetic responder. A disconnect or cancellation ends the session. Envelope validation precedes descriptor validation. Its trace retains IDs, command descriptions, lengths and envelope decisions without raw sample content. Both the module exclusion test and simulated permission guard cover this boundary. See the [incident reconstruction](incident.md).
- **Inspection.** TAR member views retain original bytes and offsets. The raw viewer pages them in 256-byte windows. Layout arithmetic never promotes an unrecognised record to a note. The optional archive index serialises project and sound requests and retains only known assignment references and WAV header summaries. Name-based family tags are advisory. A full decode and revision integrity check still precede use of the audio.
- **Duration.** Supported [older captures](native.md) can populate an optional integer ticks field on a project version 2 hit. Absence preserves the existing percentage path. Local voice scheduling and stereo render scale ticks by straight sixteenth length divided by 24, independent of swing. Hardware output always uses the existing 5–95% fallback to avoid extending queued hardware gates. Tick projects require a reader that understands this optional field. Existing files and kit schemas are unchanged.
- **Manual package.** The exporter clones and validates the working project, reads verified local sample revisions and applies editor trim, gain and fades. Above 46,875 Hz a 64-tap Blackman-windowed sinc converts the rate with a 1,024-interval fractional phase table and a common timebase across channels. Output is encoded as PCM16, decoded again and checked for silence. Clipping and unavailable revisions fail the package. A bounded STORE ZIP writer emits relative filenames, checksums, human instructions, the active loop and JSON. The export does not update the asset store, use Web MIDI, inspect available slots or construct native project files. Keep playback stopped while converting. See [manual exchange](portability.md).
- **Synthesis.** The hi-hat blends second-differenced seeded noise with six inharmonic components. Tuned percussion combines a pitch transient, decaying resonance and a short noise attack. Both follow the existing 48 kHz source, immutable revision, kit and render paths.
