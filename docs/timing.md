# Timing and synchronisation

The transport uses a replaceable monotonic clock. Each deadline equals the
anchor time plus the integer pulse offset times 60,000 / BPM / 24. The grid
has 96 internal ticks per quarter, four beats per bar, four sixteenths per
beat and six MIDI clocks per sixteenth. Swing is 50–70% of an eighth-note
pair. At 60%, the second sixteenth starts 60% through the pair. Beat and
bar boundaries stay fixed. Tempo changes preserve the committed window and
change the slope at the first unscheduled eighth-note boundary, so a delayed offbeat cannot be overtaken.

A self-scheduling 10 ms wakeup fills a 42 ms window. Timestamped Web MIDI
and Web Audio deadlines carry the timing. Rendering reads positions.
Expired attacks are dropped. A gap over 250 ms stops the internal transport.
Backgrounding the workstation stops playback. The first new attack normally
has 32 ms lead. [Web Audio scheduling](https://web.dev/articles/audio-scheduling),
[performance.now](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now)
and [Web MIDI send](https://developer.mozilla.org/en-US/docs/Web/API/MIDIOutput/send)
explain these clocks.

**Stop and panic.** Stop invalidates the pump and unsent work. Use
[MIDIOutput.clear](https://developer.mozilla.org/en-US/docs/Web/API/MIDIOutput/clear)
where present. It was absent on this Mac in Chrome 159. Already submitted
notes or pulses may consequently sound for up to one lookahead window.
Follow queued attacks with releases and drain the old timestamps before
restarting. Held live notes are paired by channel and pitch. The first
software owner wins a collision. An incoming held pitch suppresses a new
sequenced attack on its channel. External MIDI cannot be recalled. A
physical disconnect makes releases impossible.

## Modes

- **Studio notes** sends notes only. Use 100 for hardware clock off.
- **Studio master** requires explicit selection and an output. Use 101
  for clock input. The app sends F8 at 24 pulses per quarter note. It
  deliberately sends no Start, Stop or Continue. Hardware playback, if
  manually started, layers its own pattern with these notes. Stop it on
  the device. Use an empty hardware pattern to avoid doubled hits.
- **Hardware master** uses setting 102 and requires MIDI input. Press
  Play in Studio to arm, then start the hardware. The first clock is the
  local downbeat. Each sixth pulse advances one step. No clock is returned.
  A rolling 24-interval mean estimates BPM. RMS interval deviation below
  2.5 ms after 12 intervals is labelled stable. After 500 ms without a pulse,
  a 10 s initial wait, or an incoming Stop, press Play again to re-arm.
  Clock alone cannot identify the intended bar if joining mid-pattern.

Keep MIDI thru off (130). Clock-only settings are described in the
[system guide](https://teenage.engineering/guides/ep-133/system).
The [hardware overview](https://teenage.engineering/guides/ep-133/hardware-overview)
mentions USB transport. The [MIDI Association](https://midi.org/summary-of-midi-1-0-messages)
defines FA, FB and FC. Device-specific Start, Continue and Stop behaviour
has not been individually verified. No outbound transport controls are enabled.

## Benchmark · 17 December 2026

Chrome 159 on the Mac mini, 126 BPM. For each run the actual TypeScript
transport timestamped 768 F8 messages (eight bars, about 15.24 s) to a
dedicated virtual CoreMIDI destination. No physical output. The receiver
logged packet host timestamps and callback receipt via AudioGetCurrentHostTime.
The loaded run redrew 96 buttons and occupied the main thread for at least
7 ms per animation frame, 945 frames. The idle run used no such loop.

Expected interval was 19.841270 ms. Error for pulse i is elapsed time
since pulse zero minus i times the exact interval. Drift is final signed
error. Jitter is RMS deviation of consecutive intervals from ideal.
All values below are milliseconds.

| Run and observation | p95 absolute error | Max absolute error | RMS jitter | Drift |
| --- | ---: | ---: | ---: | ---: |
| Planned, both runs | <0.000001 | <0.000001 | <0.000001 | <0.000001 |
| CoreMIDI packet timestamp, both | 0.00094 | 0.00098 | 0.00044 | −0.00097 |
| Virtual callback, idle | 0.0526 | 0.0793 | 0.0184 | +0.0244 |
| Virtual callback, loaded | 0.0489 | 0.0939 | 0.0221 | +0.0062 |

Smallest submission leads were 30.93 and 22.34 ms respectively. Relative
errors exclude fixed delay. These are individual runs, not worst-case bounds.
No USB packet arrival at the EP-133, audible onset or audio round-trip
latency is implied. A deterministic ten-minute test also checks the schedule.

### Reproduce the benchmark

Run `npm run benchmark` from the repository root with Node 24, installed
Chrome, macOS and Apple command line developer tools. Allow about 40 seconds.
Close any external MIDI routers. The optional diagnostic compiles an ephemeral
CoreMIDI receiver in a temporary directory. A fresh browser context runs
the transport with locally intercepted module requests. Chrome's combined
site permission is temporary. The benchmark rejects SysEx-enabled access
and targets only its unique virtual port. There are no runtime dependencies
on these native developer tools. See the [recorded results](clock-run.json).

A third pass exercises the Studio engine with all 48 rows enabled and
alternating stacks of 2, 3, 6, 12, 16, 24, 32 and 48 simultaneous hits
across 64 sixteenths. The UI thread also spends at least 7 ms per frame
updating a counter and simulating work. All 1,144 attacks and 1,144 releases
arrived in order as 128 complete timestamp groups. This is a transport test,
not an assertion that a physical device can render 48 simultaneous voices.
Use `npm run benchmark -- --stacks-only` to repeat just this pass.

## Integrated local playback

Local and MIDI voices consume the same scheduled step. An absolute step
and project seed initialise a probability stream. Restart and one-pass
offline rendering begin at ordinal zero. Later live repetitions get new
draws. Offline rendering uses project BPM and the same alternating swing
delays and gate calculation. It cannot reproduce external clock jitter.
The loop ends at the nearest output frame. A two-second tail is optional.
Previously triggered voices may overlap, up to 32 active voices with
oldest-first stealing. Equal nonzero choke groups interrupt the earlier
voice, with the last row winning simultaneous hits. Stop disconnects queued
and active local sources. The earlier CoreMIDI runs remain historical
evidence for the MIDI scheduler, without measuring integrated audio latency.

A transport step now converts its deadline to the audio clock once for
the whole local stack. A Chrome test observed identical start values for
three local voices in a step. The choke fade uses a separate gain stage
with an explicit point at the cut. A previous ramp could affect audio
before the cut. With simultaneous kick and clap on beat two, the measured
section after the previous kick ends and before beat three matches a
solo clap sample for sample in the checked channel. This exercises the
software mixer only. The earlier reports of possible hardware misses
have no confirmed connection to this issue.
