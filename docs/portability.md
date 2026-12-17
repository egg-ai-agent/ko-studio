# From Studio to independent playback

**Current boundary.** Composition, sample preparation and the performance rehearsal work offline. No device recording, sample installation, native transfer or unplugged playback has been demonstrated in this phase. Persistent hardware changes remain unauthorised. The [incident checklist](incident.md) comes first.

## Prepare a kit now

Save your work. Try **Library → Open Night shift**, or use your own project. Each local sample track contributes one WAV, including muted tracks and pads with no steps. Different trims of the same source become distinct files. Use **Export project** as the editable master, then choose **Export manual ZIP**. The ZIP has no device protocol, upload or restore operation.

| File | Use |
| --- | --- |
| README.txt | Installation worksheet with intended pads, source names, WAV filenames, rates, channel counts and space to record actual destination slots. |
| samples/ | Edited mono or stereo WAVs, prefixed by pad. A-dot represents the bottom-left Group A pad. A-enter represents the bottom-right. |
| pattern.txt | Tempo, bar count, swing, mute and solo, beat groups of four sixteenths, and numbered hits with velocity, gate and chance. |
| manifest.json | Versioned local project reference including pad notes, sample properties, active steps, software mixer settings and warnings. No backup archive or hardware identifier. |

**Read the omissions.** MIDI, automatic and preview voices have no confirmed local sample and appear only in the reference. A project with zero sample tracks cannot produce a sound kit. Edits to trim, fades and gain are rendered. Track tuning, effects, level, pan, choke and envelopes remain separate. Audition the actual WAVs. For a listening reference use the Studio stereo render on local tracks. Hidden bars, scenes and hardware parameters cannot be recreated by installing WAVs.

The [manufacturer's specifications](https://teenage.engineering/products/ep-133) describe 16-bit mono and stereo and a 46,875 Hz sampling rate. The [functions guide](https://teenage.engineering/guides/ep-133/functions) describes retaining lower rates in the official tool. Studio emits PCM16, preserves lower rates and converts higher rates with an anti-aliasing filter. These are format checks. Very short files, unusual rates, device allocation overhead and tool-specific behaviour require separate verification. Studio limits sources to 15 s and 24 MiB and the package to 128 MiB. These limits say nothing about available sampler capacity.

**Later installation, only by agreement.** The [official workflow](https://support.teenage.engineering/hc/en-us/articles/11639171890204-how-to-use-the-EP-sample-tool) uses the [EP Sample Tool](https://teenage.engineering/apps/ep-sample-tool/) for sound library uploads and pad assignment. After confirming a recoverable backup and the exact authorised project, slots and pads, use the worksheet one sound at a time. Check the free space and actual destination in the tool. Never derive an available slot from the name or a dated snapshot. Stop on conflicts. This installs sounds. The grid still needs a separate approved manual or performance recording step. Keep the ZIP away from backup restore controls.

## Standard MIDI feasibility

**Plausible, unproven for this unit.** Earlier A7 testing established audible note reception at velocity 100. The [official MIDI guide](https://teenage.engineering/guides/ep-133/how-to) describes playing the instrument externally. The [recording guide](https://teenage.engineering/guides/ep-133/play-and-record) describes live recording with a four-beat count-in. Neither establishes reliable capture of the normal incoming pad map on 2.6.1.

[Release notes](https://teenage.engineering/downloads/ep-133) document changes around per-pad MIDI channels. [Independent tests](https://getpadwork.app/howto/midi-facts) on 2.5.1 concern another version. A [community account](https://www.reddit.com/r/teenageengineering/comments/1pii0ok/ep133_records_cc_from_midi_in_crashes_on_notes_tho/) describes successful looping with an assigned channel as well as failures with other equipment. This anecdote is a reason to isolate routes. It neither explains the storage incident nor proves ordinary drum-pad recording.

A real-time take sends individual notes. It cannot reproduce binary projects, load missing sounds, preserve hidden flags or recreate Studio automation. Manual alignment can rotate a loop. Record quantisation may snap onsets, velocity response may differ and one-shot playback can mask gate length. Probability becomes one realised take. Applying swing at both ends can double it.

### Proposed first trial, pending separate approval

1. Establish [post-incident stability](incident.md) and an agreed recovery point. Identify a specific backed-up **disposable** project, group A, pattern number and scene. Check that the one-bar target is empty, other groups are quiet, the owner permits that exact recording and the required settings already match or are separately approved. No inferred free slots.
2. Confirm an existing audible A7 sound, Keys and sampling off, low volume, no MIDI thru, no clock, no other client. Check channel 1 and [pad mapping](https://teenage.engineering/guides/ep-133/system). Studio Arm and local pad input stay off. Do not alter a channel assignment just to make the test pass.
3. Both ends at 120 BPM, 4/4, straight, one bar, 16 steps, chance 100%. Note 45 on steps 1, 5, 9 and 13 at velocity 100. Each gate is 75 ms, or 60% of a sixteenth. The simulation uses the actual Transport and MidiSession with a virtual clock and fake output. It verifies exactly eight packets and an early-stop case. No SysEx, clock, remote transport, program change, CC or record command.
4. Before a physical trial, separately review a bounded one-pass sender with a visible cancel control. The present test has **no physical adapter**. Do not substitute the continuously looping Play control. Only the owner would activate RECORD then PLAY on the sampler, cue the single pass after the count-in and stop hardware recording manually. Cancel on a wrong destination, doubled sound, disconnect, unexpected display or missed cue. No automatic retry.
5. End the session, verify recording is off and compare hit count, positions and velocities on the sampler. With independent power and all operations idle, disconnect USB. Listen for at least eight loops on the device alone. Check for drift, duplicate events, hangs, silence and unintended changes. An audible Studio performance with USB attached cannot pass this test.
6. If accepted, agree each expansion separately. Try simultaneous pads, multiple groups, two and four bars, varying velocity and gate, then swing. Compare manual alignment with verified clock sync in each direction. Document actual quantisation, offsets and standalone playback. No production transfer control until demonstrated.

For a manual fallback the worksheet and step sheet support owner-entered hardware steps after approval. A future official backup can provide an independent offline comparison. No proprietary live access is needed.
