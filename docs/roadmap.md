# Roadmap

**Phase 1 is complete.** The owner tested bidirectional MIDI on the EP-133.
The [verification record](verification.md) separates the observed results
from follow-up hardware checks. Later phases are design targets.

| Phase | Work | Exit evidence |
| --- | --- | --- |
| 1 · Hardware foundation | Standard MIDI ports, 48-pad profile, monitor, lifecycle, safe note output, local preview | All 21 automated tests passed. Physical A7 input, audible playback at velocity 100 and manual reconnection were confirmed. Full pad coverage and cable reconnection were tested with simulated ports. |
| 2 · Timing and sequencing | Measure timing, choose a clock source, implement transport and multitrack steps with tempo, swing, velocity and probability | Repeatable clock and loopback reports under UI load, timing budget, stop/restart and lost-clock tests, predictable offline pattern playback |
| 3 · Sound and learning | Prototype Web Audio and Tone.js, add local drum and synth voices, waveform editing and processing. Teach rhythm, scales and chords alongside the controls. | Measured latency, offline renders, repeatable audio fixtures, understandable first-beat walkthrough |
| 4 · Local library | Non-destructive import, sample metadata, edits and backups. Investigate read-only device inspection in an isolated prototype. | Offline restore drill, sample rate and channel fixtures, documented compatibility matrix by firmware |
| 5 · Device exchange | Only for operations verified on supported firmware, implement opt-in transfers and partial state synchronisation. Keep unknown fields explicit. | Target-specific approval, backup, interruption recovery, read-back comparisons and proof that unrelated slots and projects remain unchanged |
| 6 · Composition and performance | Piano roll, harmony tools, arrangements, recording and live sets | Recoverable recordings, long-session stability, keyboard and touch workflows, project export |
| 7 · Optional creative assistance | Local-first, auditionable sound design and music suggestions with undo | Core workflow still works without an AI service. No suggestion changes device state without separate approval. |

Treat each note event as performance data. Project state, sample names and
parameter values require independent verification.
