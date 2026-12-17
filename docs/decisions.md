# Architectural decisions

## ADR 002 · Explicit USB audio routes

**Accepted.** Use MediaDevices and an interactive Web Audio context. Open
a separate, exact input after the permission-only scan. Block sampler
outputs and matching hardware groups. Route the output with setSinkId when
available. Disconnect on device changes rather than trusting a substituted
default. This trades automatic restart for a predictable listening path.
An audio worklet reports per-channel maxima. No recordings are retained.

## ADR 003 · Anchored musical time

**Accepted.** Derive timestamped events from integer pulse indices and
an anchor. Fill a short bounded window using a replaceable clock.
A timer may be late, so the deadline belongs to the MIDI port or audio
engine. A render callback only reads the timeline. Clock follower mode
counts incoming pulses directly. Use the system's published clock modes.
The generic transport chart alone does not establish specific hardware
command behaviour. Withhold FA, FB and FC transmission pending verification.
Chrome's lack of queue clearing requires a short drain interval on restart.

## ADR 004 · IndexedDB and refresh recovery

**Accepted.** [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
stores versioned working documents and named snapshots asynchronously.
It supports transactional renames and can accommodate larger future
collections. [Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API)
is synchronous and string-based. Limit its use to a single recovery record
on navigation while a write is pending. An immediate-reload browser test
demonstrated the need for this fallback. No continuous synchronous writes
occur in the scheduling callback. Browser origin and storage quota remain
operational limits.

## ADR 005 · Original preview voices and manual sound identity

**Accepted.** A small independent Web Audio graph supplies local percussion
and click accents. It requires no samples, library or external service.
MIDI output takes precedence over preview percussion. The real sampler's
sound names cannot be inferred from note numbers. Keep preview voices,
user-assigned labels and hardware addresses distinct. Swapping an occupied
address prevents duplicate tracks firing the same hardware note. Presets
and Academy exercises change the software workspace only.

## ADR 006 · Source frames and reversible local edits

**Accepted for the short-sample prototype.** Parse bounded uncompressed WAV
files directly so the recorder's sample clock is preserved. The
[Web Audio decoding algorithm](https://www.w3.org/TR/webaudio-1.0/#dom-baseaudiocontext-decodeaudiodata)
can resample to the context rate. A bounded reader trades format breadth
for deterministic frame indices and explicit memory limits. Use the same
pure floating-point render for audition and export. Web Audio plays the
result on demand. An offline render needs no output device or second clock.

Store a versioned source and edit together under a new name in a separate
IndexedDB database. This duplicates source bytes across variants but keeps
each snapshot atomic and leaves the pattern schema intact. Revisit asset
deduplication, portable backups and large-file processing before expanding
the library.

## ADR 007 · One transport and versioned instruments

Use explicit Sample, Hardware MIDI and Preview routes. Auto preserves
pre-existing behaviour. Preload immutable AudioBuffers, schedule voices
on the audio clock and share the local graph with OfflineAudioContext.
Block audible hardware tracks during offline export. Keep controller input
off until a gesture. No MIDI echo or automatic controller restore.

Keep the transport running during in-place mixing and source inspection.
File parsing and waveform edits remain synchronous, so entering the full
editor stops Studio. Assignment is explicit. Content-addressed assets
supersede the per-copy byte duplication in ADR 006. See [format 2](patterns.md).

## ADR 008 · Separate archive access from ordinary MIDI

Begin device file research with a private file chosen in Device. Restrict
the adapter to correlated, bounded metadata, sound and project reads.
Keep the transport and ordinary MIDI client independent. Hardware version,
capacity and provenance cannot be inferred from a ZIP file. The offline
diff has no apply action. See [read boundaries](device-research.md).

## ADR 009 · Render synthesis to source and process the instrument

Generate bounded kick and bass one-shots as original WAV assets. This
keeps saved projects independent of later changes to synthesis code.
Recipe editing after restore remains a limitation. Keep filter and drive
on the instrument so two pads sharing a revision can sound different.
Optional settings allow existing projects and kits to load dry. The live
and offline graph is shared. Use an independent short gain envelope for
choke and gate release so a future cut cannot modify an earlier attack.

## ADR 010 · Treat archive data as a source for new local work

Use the EP-133 factory archive as optional integration evidence. Keep it
outside the app and Git. Directory-only project entries need valid headers
and termination. Never interpret them as approval or available capacity.

Separate inspection, audition, local kit storage and opening a working
project. A kit save commits all referenced originals and the kit together.
An open creates independent, explicitly local instruments. Reuse the
standard project format and preserve preferences. Reject notes outside
the supported grid and require acknowledgement for rounded gate lengths.
The optional P01 rhythm is authored in Studio for a specific observed
layout. It is independent of native project exchange.

## ADR 011 · Keep firmware inquiry separate from performance and files

The EP-133 returned zero revision bytes to universal identity. Use that
reply to check the model, then request the device metadata once. Require
normal mode and matching OS and software versions for a successful check.
This conservative rule can reject other firmware variants. Report them as
unverified until their semantics are known.

Use one explicit gesture and an exclusive same-origin lock. Preserve the
ordinary MIDI permissions and the offline reader. Never start a FILE session
to identify a sampler. Store no hardware identifiers, raw replies or
permissions in the project. See the [evidence](verification.md).

## ADR 012 · Isolate inventory after the interrupted read

The sampler exposes two different views of pad state. Compare live
metadata with records from the serialized project. Preserve missing
records, explicit zeroes and conflicts separately. Show the device's
reported sound capacity and free bytes independently from file totals.
Keep unknown pattern formats visible without guessing their note events.

A device error followed an incomplete project read and a subsequent
USB disconnect. Read-only command semantics do not guarantee safe session
cleanup. Exclude FILE access from the production app. Run the reader
and panel only against generated data in an isolated test build. Preserve
the short firmware check and offline archive inspector. Before considering
a new physical trial, establish how to handle an interrupted GET without
another command or data loss. See the [incident record](verification.md).
