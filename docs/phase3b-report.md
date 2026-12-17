# Integrated workstation milestone · 17 December 2026

From baseline d31a51f, the existing suite grew from 59 to 82 passing
checks. The production build and strict TypeScript validation passed.
There are no new runtime dependencies. User audio, private bundles and
hardware files stay outside Git.

## What works

| Stage | Result |
| --- | --- |
| [3B · 057b06d](https://github.com/egg-ai-agent/ko-studio/commit/057b06d) | Stable sample and revision references, per-track routing, 48-slot kits, channel mixer, controller input, sample assignment, portable restore and stereo export. |
| [4A · 3761d0e](https://github.com/egg-ai-agent/ko-studio/commit/3761d0e) | Persistent Last in feedback, opt-in local archive reader, generated fixture coverage, group and event differences and reverse grid checks. |
| First 3C increment | Kick and bass creation, resonant filters, drive and bypass, corrected choke fades and identical deadlines across simultaneous local notes. Four-bar Bass mix available in Library. |
| 5A and 5B preparation | Offline note projection, byte-preserving velocity trials and compatibility gates. Live access and writing remain disabled. |

## Acceptance record

| 3B steps | Evidence |
| --- | --- |
| 1–4 | Chrome imported four original WAVs, changed the kick fade, assigned A1, A2, A3 and A5 and programmed a 126 BPM house groove. |
| 5–6 | The live browser graph scheduled all twelve notes. The owner heard Mac sound from physical pads and saw the local meter. The full groove, individual sound matches and absence of doubling still need confirmation by ear. The initial visual feedback was unclear. The new Last in display and flashing row passed simulated quick taps. |
| 7–10 | Changed level, pan and tuning, saved the Concrete kit and Night shift project, reloaded, restored in a fresh profile and compared stereo WAVs within one 16-bit code. |
| 11–12 | Simulated hardware and local routes, monitoring, disconnection and no echo passed. Previous physical monitoring, MIDI and reconnect observations stand. Repeat the combined check on current hardware. |

[Use the kit guide](studio.md) for a repeatable walkthrough and
[verification](verification.md) for measurements. The [architecture](architecture.md)
keeps one transport and a shared live and offline voice graph. The
[sample editor](samples.md) stops Studio for heavier work. In-place
controls affect future scheduled hits. Browser storage is local to
the origin. Keep a portable project backup with the original audio.

## Next evidence

1. Check the new visual pad feedback and compare the sounds with the six
   local pads in **Library → Open Night shift**. Keep the monitor off for
   this check. Run the [separate Phase 2 checklist](phase2-acceptance.md)
   for clock, stereo routing, sustained operation and measured delay.
2. Record exact installed firmware and compare a private official archive
   with independently known slots, pad assignments, tempo and notes.
   Current prototype evidence is synthetic. See [compatibility,
   provenance and safety gates](device-research.md).
3. Use known captures to validate loss reporting and reversible offline
   changes. Any first persistent hardware operation requires a separate
   decision, a disposable confirmed target, recovery and read-back.
   Continue [3C sound design](roadmap.md) independently.
