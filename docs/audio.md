# Live USB monitoring

On macOS use desktop Chrome on loopback or HTTPS. Check that Sound → Output
uses Mac mini Speakers. Keep speaker volume low. Use Find audio if the
selectors are empty. Approve microphone permission. When labels are hidden
this briefly opens the default input solely for permission and immediately
stops its tracks. No audio goes to a speaker or into storage during discovery.

Choose the actual EP-133 input and Mac mini Speakers output, then Monitor.
Mute affects the return to the Mac. It leaves the pre-gain meters running.
Each start caps the initial linear gain at 15%. Red indicators latch at
0.999 peak. Click either meter to clear both. Reduce the source level if
the input clips. Lowering software gain cannot repair clipped input.

The stereo route is USB → exact MediaStream input → Web Audio GainNode →
selected output. A parallel audio worklet reads sample peaks on each channel
and posts only numbers at about 30 Hz. This runs independently of MIDI.
No file, audio recording, network service or Bluetooth connection is required.

The [Chrome routing guide](https://developer.chrome.com/blog/audiocontext-setsinkid)
documents AudioContext.setSinkId. The app uses it for named outputs. If
unavailable, choose the labelled default after explicitly setting macOS
Sound → Output to Mac mini Speakers. If no safe labelled default is exposed,
use supported desktop Chrome. EP-133 outputs and matching input/output
groups are blocked. Avoid external loopback routing. Audio device changes
stop monitoring even if another device changed. Check both selections and
restart manually. Stop audio closes tracks, worklet and context. A lost
input is never replaced by a microphone.

Inspect the actual channels and sample rate next to the monitor. Stereo
is requested. Mono capture cannot restore stereo. Stream settings reports
negotiated echo cancellation, noise suppression and automatic gain control.
All three are requested off. The browser can ignore constraints.

The [EP-133 feature guide](https://teenage.engineering/guides/ep-133/whats-new)
documents USB output. [System codes 510 and 511](https://teenage.engineering/guides/ep-133/system)
control the sampler's USB **input** path. Leave live USB return off when
testing. No independent speaker switch was found there. The
[hardware overview](https://teenage.engineering/guides/ep-133/hardware-overview)
identifies the headphone output. It does not establish the effect of plugging
in headphones or changing master volume on USB output. Test both independently
by comparing speaker, Mac return and pre-gain meters.

## Latency

Use a wired or built-in output. The context requests interactive latency.
The capture setting, [baseLatency](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/baseLatency)
and [outputLatency](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/outputLatency)
are browser reports with different boundaries. Neither their individual values
nor a sum is a measured round trip. To measure added delay, record the same
transient from a direct reference and the monitored return on two channels of
one independent recorder. Divide the onset offset in samples by recorder Hz,
multiply by 1000 and repeat. The [Samples measurement view](samples.md#measure-the-difference-between-two-onsets)
can inspect that recording and report the signed difference. Account for microphone distance. Do not connect
the return to the sampler input. Below 20 ms is a goal, not a measured result.

**Confirmed on the owner's EP-133, 16 December 2026.** Audio reached the
Mac. Turning the K.O. II volume knob to zero silenced its own speaker
while Mac audio continued. The owner could adjust the two levels
independently. This is the recommended setup for this unit. It avoided the
need for a headphone workaround. Headphone behaviour and other firmware
versions remain untested.
