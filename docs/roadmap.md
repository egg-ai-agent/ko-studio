# Roadmap

**Phase 1 is accepted. Phase 2 software is implemented and physical acceptance
is pending.** The [verification record](verification.md) tracks observations.
The remaining [hardware checklist](phase2-acceptance.md) gates full sign-off.
Phase 3 has begun with a [local sample editor and stereo measurement tool](samples.md).
The physical latency check still requires an independent recording.

| Phase | Work | Exit evidence |
| --- | --- | --- |
| 1 · Hardware foundation | Standard MIDI ports, 48-pad profile, monitor, lifecycle, safe note output, local preview | All 21 automated tests passed. Physical A7 input, audible playback at velocity 100 and manual reconnection were confirmed. Full pad coverage and cable reconnection were tested with simulated ports. |
| 2 · Monitoring and sequencing | Independent USB monitor, timed multitrack patterns, opt-in sync, IndexedDB library, preview drums and Academy | Mac playback and speaker independence confirmed. Software tests and virtual scheduling benchmark passed. Hardware matrix still open. |
| 3 · Sound and learning | Local WAV editing, audition, named copies, offline rendering, onset measurements and Academy listening exercises. | Automated audio fixtures and WAV round trips passed. Independent monitoring measurement and listening feedback remain open. |
| 4 · Local library | Extend named copies with metadata, portable backups and restore. Investigate read-only device inspection in an isolated prototype. | Offline restore drill, sample rate and channel fixtures, documented compatibility matrix by firmware |
| 5 · Device exchange | Only for operations verified on supported firmware, implement opt-in transfers and partial state synchronisation. Keep unknown fields explicit. | Target-specific approval, backup, interruption recovery, read-back comparisons and proof that unrelated slots and projects remain unchanged |
| 6 · Composition and performance | Piano roll, harmony tools, arrangements, recording and live sets | Recoverable recordings, long-session stability, keyboard and touch workflows, project export |
| 7 · Optional creative assistance | Local-first, auditionable sound design and music suggestions with undo | Core workflow still works without an AI service. No suggestion changes device state without separate approval. |

Treat each note event as performance data. Project state, sample names and
parameter values require independent verification.
