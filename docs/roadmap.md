# Roadmap

The creative workflow runs from a sound through an edit, pad, kit, pattern
and mix to a portable project. The hardware goal is independent playback
after unplugging the Mac, plus recovery of music from the device. Studio
performance over MIDI and native project exchange are separate capabilities.

| Phase | Work | Evidence required |
| --- | --- | --- |
| 1 · Hardware foundation | Accepted. Standard MIDI ports, 48-pad profile, diagnostics and lifecycle. | [Session record](verification.md) |
| 2 · Monitoring and sequencing | Implemented. Keep the [hardware checklist](phase2-acceptance.md) open. | Physical sync in both directions, representative pads, sustained loops, stereo and independent delay measurement |
| 3A · Sound and learning | Implemented. Local WAV edits, listening exercises, offline sample export and onset tool. | [Editor fixtures](samples.md), user listening feedback |
| 3B · Integrated instruments | Implemented. Route each track to a local revision, hardware or original preview. Share the timing engine across pads, controllers, mixing, kits, projects and stereo bounces. | Four-sound groove, reload, portable restore, stereo render and physical controller check |
| 4A · Accelerated read-only discovery | Identification available. Storage, 309 sounds, 432 pads and nine projects observed on 2.6.1. Live inventory suspended after an [interrupted read](verification.md). | [Compatibility and evidence](device-research.md). Establish safe interruption handling before further live trials. Validate pattern formats offline. |
| 3C · Sound design | First installment delivered. Original kick and bass, filters, drive and amplitude envelopes are available. Independent pitch and time processing, delay, reverb and additional editing remain planned. | Compare renders and live playback. Separate rate tuning, duration-preserving pitch change and pitch-preserving stretch. |
| 4B · Library | Archive sound search and local kit copies available. Extend library metadata, collections and recovery. | Offline restore drill and storage accounting |
| 5A · Native patterns and projects | Offline group comparison and limited single-group import tested on generated fixtures. Decode and compile timing, notes, groups, scenes and settings. Preview losses, preserve unknown fields and validate offline round trips. Investigate manual MIDI recording separately. | Independent hardware playback, read-back and recovery on an authorised disposable slot |
| 5B · Sample and kit exchange | Sound metadata and storage measured in a one-unit trial. Live access disabled. Direct audio retrieval, conversion, destination validation and safe assignments remain open. | Target-specific authorisation and proof of unrelated data preservation |
| 6 · Composition and performance | Piano roll, harmony tools, arrangements, recording and live sets. | Recoverable recordings and long-session stability |
| 7 · Optional assistance | Local-first, auditionable sound design and music suggestions with undo. | No mandatory external service |

No persistent hardware writes are authorised. Before the first one, require
compatible firmware, verified protocol behaviour, automatic recoverable
backups, explicit target and change preview, conflict and stale-state checks,
separate user approval, interruption handling, read-back and tested recovery.
