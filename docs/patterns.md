# Pattern storage · format 1

The working pattern autosaves in this browser under the current **origin**
(scheme, hostname and port). Use one tab for editing. For example,
127.0.0.1:4174 and 127.0.0.1:5173 have separate storage. Export JSON before
changing origins, switching profiles, clearing site data or leaving private
browsing. No operation reads or writes EP-133 projects.

Edit the working title, then choose Library → Save pattern. Saving over an
existing name asks for confirmation. A named snapshot stays unchanged while
the working copy evolves. Load opens a snapshot. Rename changes a snapshot's
key. Duplicate gives the working copy a fresh title. Save it to keep both
snapshots. New clears a copy of the current kit. Delete asks for confirmation.
Reset workspace restores Classic house and clears undo history while keeping
named snapshots. Loading or importing is undoable. Use Export JSON as an
independent backup.

## Schema

The app exports one JSON object with exactly three keys. The validator in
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
