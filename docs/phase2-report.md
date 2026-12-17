# KO Studio · Phase 2 implementation report

17 December 2026 · Software implemented and tested. Physical acceptance is open.

## What you can play

The EP-133 USB monitor routes a selected input to the Mac independently of
the sequencer. It starts on request at conservative gain with mute,
pre-gain stereo meters, clipping indicators, device-loss protection and
negotiated stream diagnostics. The owner confirmed Mac playback,
independent control of the sampler speaker at volume zero, physical and
screen pad operation, and successful disconnection and reconnection.

![Sequencer and USB monitor](workstation.png)

The 4/4 sequencer starts with Classic house at 126 BPM. Use 16, 32 or 64
sixteenths, up to 48 mapped tracks, velocity, probability, gate, swing,
mute, solo, preview and quantised MIDI overdub. The six original presets
and Academy exercises teach beats, subdivisions, four-on-the-floor,
backbeats and offbeat hats. Software patterns support undo, redo, named
snapshots, duplication, autosave and validated JSON exchange.

![Academy with the introductory rhythm](academy.png)

## Engineering and safeguards

- Independent Web Audio contexts separate monitoring from click and local
  drums. A metering worklet runs outside the direct monitoring route.
- A monotonic clock drives an anchored scheduler with 42 ms lookahead.
  Timestamped MIDI, explicit note ownership, transport cleanup and a
  non-rendering clock follower sit outside React. Browser rendering reads
  the playhead. New playback never resumes automatically after route loss.
- Notes only is the default. Studio master sends 24 F8 pulses per quarter.
  Hardware master follows incoming pulses. Device-specific Start, Stop and
  Continue transmission is withheld. There are no sample, hardware project,
  SysEx or cloud operations.
- IndexedDB stores snapshots and the working document. One emergency
  localStorage record covers interrupted unsaved navigation. The project
  format cannot restore monitoring, recording or hardware sync automatically.
  React and React DOM remain the only direct runtime dependencies.

## Verification

A clean install from the committed npm lockfile produced the same build as the local preview. Strict type checks passed. **46 tests passed**,
including all Phase 1 coverage, 29 Node tests and 17 Chrome tests. The
browser suite isolates MIDI ports and uses synthetic stereo for audio
checks. A deterministic ten-minute clock simulation verified the
unrounded schedule. See [the verification record](verification.md).

A separate Chrome 159 test ran eight bars at 126 BPM to a virtual CoreMIDI
destination. Each run received 768 of 768 pulses. The expected interval
was 19.841270 ms. The table gives receiver callback timing relative to the
first pulse. It excludes fixed delivery delay.

| Run | 95th percentile absolute error | RMS interval jitter | Final drift |
| --- | ---: | ---: | ---: |
| Idle | 0.0526 ms | 0.0184 ms | +0.0244 ms |
| UI load | 0.0489 ms | 0.0221 ms | +0.0062 ms |

The owner noticed possible missed hits when layering sounds. The production
sequencer submitted 1,144 note attacks and 1,144 releases in a separate
virtual test with stacks from 2 to 48 notes. All arrived in order as 128
complete timestamp groups. This exercises scheduling and delivery up to
the virtual endpoint. The owner subsequently reported that the apparent
omissions seemed resolved. Their cause is unknown. If they recur, use
[Playback diagnostics](sequencing.md) to isolate
software skips, then compare individual sounds and hardware mute groups.

An unconnected interactive context in headless Chrome reported 48 kHz,
5.33 ms base latency and 16.0 ms output latency. No USB stream was captured
during that measurement. The below-20 ms monitoring goal needs an independent
onset measurement. See [signal routing](audio.md), [timing methods](timing.md)
and [machine-readable results](clock-run.json).

## Limits and next work

Chrome on this Mac lacked MIDI queue clearing. Already queued events can
survive Stop for up to the scheduling window. A release cannot traverse a
disconnected cable. Clock sync is opt-in and unverified on this specific
hardware setup. Browser storage belongs to a specific profile and origin.
Export JSON before using a different port or clearing site data.

Finish the [physical checklist](phase2-acceptance.md) before acceptance,
especially measured stereo monitoring, long patterns, armed
recording and both clock directions. For Phase 3, prioritise reproducible
audio latency measurements and a small non-destructive local sample editor
with audition, trim, fades, normalisation and offline export. Extend
Academy with gain staging, envelopes and listening exercises. Keep device
file writes outside this work.

## Git milestones

| Commit | Scope |
| --- | --- |
| [255fbec](https://github.com/egg-ai-agent/ko-studio/commit/255fbec94aace61fb9d026fd4ba7ecdc4b830d28) | Independent audio monitor |
| [0aebdaa](https://github.com/egg-ai-agent/ko-studio/commit/0aebdaa5e6c6e41f50e856513c9146061ad19267) | Timing engine and MIDI scheduling |
| [3fdc0ff](https://github.com/egg-ai-agent/ko-studio/commit/3fdc0ffb517fdcb6838d6e4945f3d5299329021d) | Sequencer, library, local previews and Academy |
| [f3bb08f](https://github.com/egg-ai-agent/ko-studio/commit/f3bb08fc6c0a97c919036f8dfc9f84857ce60df7) | Tempo changes, overdub protection and recovery |
| [df340ff](https://github.com/egg-ai-agent/ko-studio/commit/df340ffddddbdc8e4eb7fba56e2ed276f0a05c45) | Stacked-note diagnostics and repeatable benchmarks |
