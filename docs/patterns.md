# Projects, kits and portable backups · format 2

Version 1 remains readable. On a successful local read its validated rows
receive stable IDs and Auto routing in the same transaction. A malformed
record is retained for recovery. JSON import migrates in memory. The recovery
key keeps its original suffix so interrupted upgrades can still recover.

Version 2 adds project and pattern IDs, a probability seed and optional
kit origin ID. Each track has an ID and instrument. The instrument includes
an ID, source (auto, midi, sample or preview), optional sound reference,
link flag, dB level, pan, semitone offset, attack and release in ms, group
and gate mode. A sound reference carries lineage ID, name, SHA-256 of source
bytes, edit and a revision digest covering the source, DSP version and edit.
Track labels stay independent. Mixer state lives on the instrument. Mute,
solo and the 64 steps belong to the track.

Database ko-studio-instruments stores assets by digest and named version 1
kit templates. A kit has up to 48 named slots without note events. Loading
instantiates each matching slot by pad address, keeping all existing events.
The clips store accepts legacy embedded v1 WAVs and new v2 references.
Multiple edits can share one original. Shelf deletion cannot break a project.
Unreferenced originals are retained for undo and offline snapshots. The site
storage estimate in Library includes other data. Quota failures are reported.
There is no automated garbage collection yet.

Portable project and kit files consist of a little-endian 32-bit manifest
length, UTF-8 JSON (format KO1, kind, value, sizes) and unique originals in
first-use order. Maximum 128 MiB total and 512,000 manifest bytes. Bounds,
schema, WAVs, revisions and digests are checked before the asset transaction.
These checks detect corruption, without authenticating the sender. Keep
bundles private as they include original metadata and trimmed-away audio.
[Studio guide](studio.md) covers missing assets and recovery.

## Original format 1 and shared behaviour

The working pattern autosaves in this browser under the current **origin**
(scheme, hostname and port). Use one tab for editing. For example,
127.0.0.1:4174 and 127.0.0.1:5173 have separate storage. Export JSON before
changing origins, switching profiles, clearing site data or leaving private
browsing. Only a user-selected offline EP archive can supply native data. There is no direct device project access.

Edit the working title, then choose Library → Save pattern. Saving over an
existing name asks for confirmation. A named snapshot stays unchanged while
the working copy evolves. Load opens a snapshot. Rename changes a snapshot's
key. Duplicate gives the working copy a fresh title. Save it to keep both
snapshots. New clears a copy of the current kit. Delete asks for confirmation.
Reset workspace restores Classic house and clears undo history while keeping
named snapshots. Loading or importing is undoable. Use Export project for a full backup with audio. JSON contains references only.

## Legacy schema

The original exporter used one JSON object with exactly three keys. The validator in
[src/sequencer/library.ts](../src/sequencer/library.ts) is authoritative.

| Field | Contract |
| --- | --- |
| version | Integer 1 |
| pattern | Object containing name, bpm, swing, bars and tracks |
| name | Nonblank string, up to 48 characters, also used for track labels |
| bpm / swing / bars | Integer 40–240 / integer 50–70 / 1, 2 or 4 |
| tracks | 1–48 rows, each with name, voice, note, mute, solo, steps |
| voice | Kick, Clap, Open hat, Closed hat, Perc or Tom |
| note | Unique standard MIDI note 36–83 per row |
| mute and solo | Booleans |
| steps | Exactly 64 slots, including hidden bars. Offset zero means step one. |
| slot | null or an object with integer velocity 1–127, probability 0–100 and duration 5–95 |
| prefs | Integer channel 1–16, velocity 1–127, quantise 1/2/4 in sixteenths, boolean numbers for pad legends |

Import rejects files over 512,000 bytes, unknown keys or versions, malformed
records and duplicate notes before replacing the working copy. A corrupt
stored workspace pauses autosave until explicit reset. A corrupt snapshot
can be deleted independently. There is no executable command field.
The format excludes audio, hardware identifiers, permissions, sync mode,
arming, live monitoring, metronome, transport, log and undo history.

## Storage decisions

The IndexedDB database is named `ko-studio`. Store `patterns` contains
`workspace` and keys prefixed by `saved/`. Rename is one read/write
transaction. Undo holds up to 64 in-memory edits. If a page hides with a
pending write, a single emergency copy under `ko-studio.pending.v1` in
localStorage can be replayed on the next load. This covers the immediate
refresh race observed in browser testing. It cannot guarantee recovery from
an OS crash, deliberate data deletion or an exhausted quota.

## Optional sound design settings

Project v2 instruments and kit v1 slots now accept a strictly validated
optional tone object. A missing block means an unchanged dry signal.
Filter can be off, lowpass or highpass. Cutoff is 20–20,000 Hz, resonance
0–12 dB, drive 0–24 dB and bypass a boolean. Numeric fields are integers.
Bypass preserves parameters. Older builds with strict keys cannot open
files containing the new block. Reopen those files with this build or newer.

## Offline EP copies

[Importing from an archive](backup-workflow.md) reuses project v2 and
kit v1. WAV slot numbers form part of the source label. A pad's physical
address determines the track note. Audio identity still uses the complete
source bytes. No live slot binding, archive write-back or connection
permission is stored. Repeated slots share one source in a copy. The
staging limit is 127 MiB of declared WAV data for the selected unique
slots, leaving room for the portable manifest. All ordinary WAV
restrictions still apply. Originals include any embedded metadata.
