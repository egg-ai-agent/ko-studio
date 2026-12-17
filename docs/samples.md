# Samples · local WAV editor

Choose **Samples** beside **Sequencer**. This stops Studio playback, disarms
overdub and releases app notes where connected. USB monitoring stays available.
If the sampler is playing a hardware pattern, stop it separately. The sample
editor works without MIDI, microphone permission or internet access.

![A trimmed kick with fades and a peak of −1 dBFS](samples.png)

## Shape a kick in a minute

1. Set macOS Sound → Output to your speakers or headphones and start quietly.
   Sample playback uses the system output at 15% linear gain. The USB monitor's
   output selector, gain, mute and meters apply only to the live input.
2. Select **House kick** and press the orange play button. Try **Loop** to
   repeat the selection. Press Esc to stop. Space toggles audition when focus
   is outside a control. A change to processing or loop mode stops playback.
3. Drag across the waveform to select a range. Move IN or OUT to refine it.
   Use **Zoom to trim** for detail and **Show all** to see the original.
   The axis reads milliseconds. Trim fields use zero-based frames. A stereo
   frame contains one value from each channel. OUT is the first excluded frame.
   Press Enter or leave a field to commit a number.
4. Try a 30 ms fade in and a 250 ms fade out. Replay with **Bypass FX** to
   hear the same range with its original level and envelope. Notice how the
   opening punch changes. Try a much shorter fade to soften a cut at a nonzero
   sample. Listen through the loop boundary for clicks.
5. Set **Gain** to −6 dB and compare. With the fades off this roughly halves
   peak amplitude. **Normalise −1 dBFS** finds the largest sample after the
   fades and adjusts both channels together. A 1 dB margin below digital full
   scale leaves some room for peaks. This measures sample peak, without
   estimating perceived loudness or peaks between samples. Silence cannot be
   normalised. If the result exceeds full scale, lower gain before export.
6. **Undo**, **Redo** and **Reset edit** apply to this sound. Cmd/Ctrl+Z
   works outside input fields. Add Shift to redo. Dragging a range is one
   change. Try the handclap and open hat examples to identify their attacks
   and tails. All examples were synthesised locally for these exercises.

## Bring your own sound

Drop one WAV onto the workspace or choose **Import WAV**. No file is
modified. The current editor limits bound memory and processing time.

| Property | Supported |
| --- | --- |
| Input | Little-endian RIFF WAVE, PCM tag 1 at 8, 16, 24 or 32 bits, or IEEE float tag 3 at 32 bits |
| Layout | Mono or stereo, 8,000–96,000 Hz, one data chunk, up to 15 seconds and 24 MiB |
| Output | New 16-bit PCM WAV at the original sample rate and channel count, rounded without dither |
| Excluded | Compressed audio, extensible WAV headers, RF64, multichannel surround and metadata export |

**Save copy** keeps the original file bytes, including metadata, and the edit
settings in this browser. Give each snapshot a unique name. To make a variant,
edit the title and save another copy. Deleting a saved copy requires confirmation.
Working edits survive workspace switches. Save before refreshing or closing
the tab. Undo history, loop mode, zoom and onset markers are temporary.

**Export WAV** downloads just the edited sound with the suffix `-edit.wav`.
Bypass affects listening only. Switch off Measure to export. Keep the original
file and an independent backup. Clearing site data or changing profile, host
or port can remove access to saved copies. A pattern JSON export excludes
samples. Use [Assign](studio.md) to bind a revision to a software pad. No hardware
sample or project operations are involved. Local format support says nothing about hardware compatibility.

## Measure the difference between two onsets

![Synthetic stereo exercise with a known 720-frame delay](onsets.png)

Choose **Delay test → Find onsets**. The left attack starts at frame 4,800
and the right at 5,520. At 48,000 Hz the 720-frame difference is **15 ms**.
This is a generated example. It provides no evidence of Mac or USB latency.

For a real monitoring check, follow the [audio routing guide](audio.md).
Use a **single independent stereo recording** with the direct reference on
the left and the Mac return on the right. The channels must share a timebase.
Ordinary left and right programme audio cannot establish monitoring delay.

1. Import the recording, trim around one matching hit with a little quiet
   lead-in, and zoom. Select **Measure Δ**. It uses the unprocessed waveform.
2. **Find onsets** picks the first absolute level at or above −24 dBFS on
   each channel within the trim. Noise, level differences and slow attacks
   can shift these estimates. Check the markers, then click each lane or
   enter exact frame indices to align the same feature on both channels.
3. The readout is `(right frame − left frame) × 1000 / file Hz`. A negative
   number means the right feature came first. Check routing and markers.
4. Record several results with the output route, recorder rate, channel
   placement, setup and estimated uncertainty. Report the median and range.
   Microphone distance and the reference path affect the result. Keep browser
   latency estimates separate. The editor applies no timing compensation.

## Create a kick or bass sound

Open **Samples → Drum & bass synth**. Start with Bass at A1 (55 Hz),
400 ms and 60% harmonics. Choose **Create sound** to put a new source
in the editor. Audition at low volume. Compare 0% and 80% harmonics
by creating a new sound each time. The higher partials make the note
easier to hear through small speakers. For a kick, try 450 ms and
increase Pitch drop to emphasise the start.

Root is musical pitch. The destination selector uses physical addresses.
For example a bass tuned to the note A1 can go on pad A6. Create sound
renders mono PCM at 48 kHz and 16 bits. Save a copy or assign the result
to keep it. The WAV and subsequent edits travel with the project. The
generator settings remain local controls for creating the next sound.
They cannot be recovered from a saved WAV.

Assign the sound, return to Studio and select the source below the track
name to try [filtering and drive](studio.md#shape-the-mix). The sample
editor still auditions the edit before the track mixer.

## Make a hat or tuned percussion

Choose **Hi-hat**. Try 100 ms and 25% Metal for a short noisy tick. Assign it to a pad. Make a second version at 450 ms and 70% Metal and assign a different pad. Put both in the same choke group in the mixer so a closed hit cuts the longer one short. For **Perc**, start at A3, 240 ms, then increase Ring to bring out the upper resonance. Try quieter hits on steps 4, 8 and 15.

Each generated WAV follows the same editor, save, pad and kit workflow. **Export WAV** gives you the editor file. **Library → Export manual ZIP** prepares the assigned sounds and a beat sheet for [later exchange](portability.md).

## Start with a sound from an EP archive

Use Device to [browse the archive](backup-workflow.md), then choose
**Save to Samples**. Open Samples and select the saved name to trim it
or assign a new revision. This copies the original WAV, including
metadata. Pad-specific hardware processing stays outside the editor.
