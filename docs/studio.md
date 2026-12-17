# Build and perform a kit

Start in the same Chrome profile and at the same URL you normally use.
Use Mac speakers or headphones as the system output. Set a low listening
level. Keep hardware recording, sampling and Keys off. You can complete
the local workflow with no hardware attached.

![Night shift with four original WAVs](studio-3b.png)

## From a sound to a beat

1. Save a named snapshot of any current work in Library. Try Classic house
   at 126 BPM. The track labels describe musical roles. The smaller line
   below each name identifies its sound or route.
2. Click the source under Kick to select the channel. Choose **Assign sound**
   and drop in a WAV. In Samples, trim it and try a fade out. **Save copy**
   keeps an editable version on the shelf. **Assign** binds the current edit
   to the selected pad and track in the project, even without a shelf copy.
3. For a four-sound kit, use A1 kick, A2 clap, A3 open hat and A5 percussion.
   Choose each destination before Assign. An unused destination creates a
   new track. **Back to Studio** returns to the same pattern.
4. Use steps 1, 5, 9 and 13 on the kick. Put the clap on 5 and 13 and hats
   on 3, 7, 11 and 15. Try percussion on 8 and 15. Click Play. Try changing
   swing with that even-numbered percussion step in the loop.
5. Click a row's triangle to audition or its source to select the mixer.
   Try lowering the hat by 3 dB and moving the percussion to the right.
   Tune changes playback speed and duration in semitones. Attack and release
   ramp amplitude in milliseconds. One shot plays to the end. Gated follows
   step duration or a held pad. Give open and closed hats the same nonzero
   choke group to cut off the earlier one. Zero allows overlap.
6. **Edit sound** reopens the source and edit settings. Replacing a sample
   leaves the rhythm in place. Undo reverses an assignment. Changing the
   playback source keeps the reference so you can switch back.
7. Use **Save kit** in Library to reuse assignments and mix settings by
   pad address. Loading preserves the current notes, track mute and solo,
   and rows outside the kit. Check those rows before pressing Play. Rename
   and Duplicate kit operate on saved kits. Save pattern captures the whole
   working project under the pattern name, including mix and sound references.

The editor stops transport, disarms recording, disables controller input
and preserves the grid. File parsing and full-waveform processing can occupy
the main thread. Keep playing while adjusting the in-place mixer and
inspecting sources. Changes there affect the next unscheduled attack.
An editor draft is heard on its audition button until explicitly assigned.
Returning to Studio never automatically starts playback.

## Which device plays?

| Source | Sequencer and row audition | Screen and computer pads |
| --- | --- | --- |
| Sample | Assigned revision on Mac | Same revision |
| Hardware MIDI | MIDI output required | MIDI output required |
| Preview only | Original local synthesis | Same preview |
| Auto | Hardware if connected, preview otherwise | Hardware if connected, silent diagnostic SIM otherwise |

Unassigned pads keep the original MIDI or SIM behaviour. Mute and solo
apply to the sequencer. Direct performance and audition remain available.
Local controls never send mixer CCs. The local meter estimates the software
mix before system output. USB meters and mute apply separately to the live
monitor. Master headroom cannot guarantee a clip-free mix.

**Physical pad input is opt-in.** To use the sampler as a controller,
stop the USB monitor, set the sampler volume to zero on the tested unit,
connect MIDI and select MIDI output Off for a local-only check. Disable
hardware MIDI thru and select **Pad input**. Strike the mapped pads.
**Last in** stays visible after release. With Night shift, A1 should show
Sub pulse, A2 Dry clap, A3 Silver hat and A5 Wood block. The matching
track and pad light briefly. Local trigger means Studio scheduled a voice.
Confirm the sound by ear. The mixer selection stays where you left it.

This listens for incoming notes on Sample and Preview only rows. It sends
no echo and loads no sounds onto the device. Arm is separate and adds
incoming hits to the running software pattern. Panic, hiding the page,
entering Samples and route changes disable controller input. A hardware
pattern transmitting the same notes can also trigger these sounds.

The [official MIDI example](https://teenage.engineering/guides/ep-133/how-to)
describes EMPTY sound 000 for MIDI use. Try an existing empty assignment
only if already configured. Behaviour on this firmware needs verification.
KO Studio changes no device setting or assignment.

## Revisions and backups

Assignments are pinned by default. To edit several pads together, select
**Link revisions** when assigning the same sound to each. Reopen a linked
sound and choose **Update linked** after editing. This changes only the
participating assignments in the working project. Pinned pads, saved kits,
shelf copies and named projects stay fixed. Changing one destination with
Assign affects that pad alone.

- **Export project** creates a .kostudio file containing the pattern, mix
  and original WAVs. **Export kit** creates a .kokit file without notes.
  **Import project / kit** validates both formats. A project restores the
  workspace and a kit enters the kit list. Project audio can be reopened
  from each row without a named shelf copy. Treat these files as private.
- **Export JSON** saves metadata only. Missing audio stays visibly missing,
  without fallback. Restore the portable bundle or assign the WAV again.
- **Render → Render stereo WAV** exports one pass at project tempo and
  48 kHz. Muting or reassigning every audible hardware track is required.
  With Auto, disconnecting MIDI explicitly changes the sound to preview.
  A fresh Play and the render start at the same probability seed. The
  optional two-second tail adds no further notes. USB, click and live pads
  are excluded. Render rejects a silent or overloaded mix.

## Shape the mix

**Library → Open Night shift** creates the four-bar Bass mix with six
editable, local sounds. It replaces the working pattern with Undo
available. Save your current project first to retain it across a reload.
Close Library and press Play. Try muting the bass, then bringing it back
on the next bar. To hear the kit alone, keep hardware recording, sampling
and Keys off, USB monitoring stopped and MIDI output Off. Pad input is
optional. The original four-sound test project remains a separate file.

| Pad | Sound | Try this |
| --- | --- | --- |
| A1 | Sub pulse | Listen to the steady four beats per bar. |
| A2 | Dry clap | Count beats two and four. Hear the extra pickup at the end. |
| A3 | Silver hat | The open hat sits between kicks. |
| A4 | Tight hat | A short edit of the same source cuts off the open hat in choke group 1. |
| A5 | Wood block | Centre Pan and compare its position with the original. |
| A6 | Round bass | Solo this row and open Filter & drive. Compare the dry and processed sound with Bypass. |

A low-pass filter reduces frequencies above Cutoff. High-pass reduces
frequencies below it. Resonance emphasises the region near the cutoff.
Drive adds saturation and can increase perceived loudness. Lower Level
before raising Drive or Resonance. Use Bypass to compare with the original
at a similar listening level. The settings apply to new local attacks,
including the stereo render. The sampler and USB monitor stay independent.

Tune speeds up or slows down the sound. Up 12 semitones doubles speed and
halves duration. Pitch shifting at a fixed duration and stretching time
while retaining pitch remain future work.
