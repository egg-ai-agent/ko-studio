# Architecture

KO Studio runs as a single local browser application. Vite serves the app on
loopback during development. The production build is static. React is the
control surface. A separate TypeScript MIDI session owns all device I/O.
There is no backend, cloud account, telemetry, microphone access or sample store.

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
Transmit just note on and note off for the documented range. No probe, MIDI
thru, clock, CC, program change, SysEx, sample transfer or project command.
Hardware recording and sampling must be off during performance tests.

## Session behaviour

`src/midi/ports.ts` is the only browser access boundary. The user moves from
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
- All session data is in memory. Page reload drops state. The browser may
  remember site permissions independently. If a user chooses a port manually
  the app can address other MIDI equipment, so check the destination first.

## Timing and audio

Presses call `MIDIOutput.send` synchronously in the input handler. Incoming
timestamps come from `MIDIMessageEvent.timeStamp`. Local events use
`performance.now()`. Conversion to local wall time happens only for the log.
React receives at most one visual update per animation frame. A tap shorter
than a frame may only be visible in the last-note readout and the log.

No measured end-to-end latency is claimed. The future scheduler should use one
musical timeline with separate adapters for the performance clock in
milliseconds and Web Audio time in seconds. Schedule short lookahead windows
with explicit send/start timestamps. Re-estimate the clock relationship using
audio output timestamps where available. Reset queues and release owned notes
on stop or clock loss. Measure clock drift and timing percentiles on loopback
and physical hardware under load before choosing a horizon. Keep graphics,
persistence and expensive audio work out of the scheduling callback.

## Dependency choices

React and React DOM are the only direct runtime packages. Native Web MIDI
covers port lifetimes and byte-level diagnostics. Vite and TypeScript provide a
small static build. Node's built-in test runner executes erasable TypeScript.
Playwright tests browser input, DOM behaviour and routing separately from
physical checks. Fonts, icons and the display are local CSS and SVG.

Native Web Audio is the reference candidate for future synthesis and offline
rendering. [Tone.js](https://github.com/Tonejs/Tone.js) offers musical time,
a transport, instruments and effects. Its transport and lookahead would add
another timing model before clock ownership has been established.
[Howler](https://github.com/goldfire/howler.js) is useful for sample playback
and sprites but does not solve device routing or clock alignment. Defer both.
Compare timing, cancellation, bundle impact and offline rendering in a
measured prototype before adopting an audio layer.

A future local library should keep assets and metadata separate from MIDI
session state. Device file access would require its own permission boundary,
firmware-specific fixtures, a preview of the exact target and change, explicit
authorisation per destructive operation, a recoverable backup and read-back
verification. No such pathway exists in Phase 1.
