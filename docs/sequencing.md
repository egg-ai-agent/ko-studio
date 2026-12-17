# Playing the step sequencer

See [Studio](studio.md) for the current source selector, mixer, controller input and kit workflow.

## Start with one bar

1. Without connecting MIDI, press **Play** on Classic house. The sequencer
   generates original drum previews locally. Switch on **Click** for an
   accented first beat. Both use the system audio output. The USB monitor
   has its own signal path, gain and mute.
2. The three numbers are **bar · beat · step**. In 4/4, one bar has four
   quarter-note beats. Each beat contains four steps. At 126 BPM each beat
   lasts about 476 ms and each sixteenth about 119 ms.
3. Open **Academy**. Try the kick, clap and hat lessons in order. Start with
   the provided grid or clear just the lesson row using Practice from blank.
   Count “one e and a, two e and a”. Kick on each number, clap on two and
   four, open hat on “and”. The checker evaluates the first bar's positions.
4. In **Library**, try the six house and techno examples. Each changes the
   rhythm, tempo and swing. Presets reuse matching preview voice assignments
   where possible. Check mappings after loading. Undo restores the previous edit.

![Week 1 exercise and rhythm grid](academy.png)

## Map a kit

With recording and sampling off, exit Keys mode and connect MIDI. For Auto rows, opening an
output switches from local drum previews to MIDI notes. Explicit Sample and
Preview rows stay local. With
no output, unassigned and Auto pads still log silent SIM messages. To listen on
the Mac, use the [USB monitor](audio.md) separately.

Play one physical pad. Note the group and key in the MIDI monitor, then
choose that address in a track's dropdown. The row's triangle auditions its
pad. Try a low thump for kick, a sharp noise for clap and a long bright wash
for open hat. The supplied A1–A6 assignments are examples. A track name is
editable text, with no information about the sample loaded on the device.
The preview voice only affects local playback. Selecting an occupied pad
swaps assignments. Add tracks as needed up to 48. Address numbers follow the
[standard map](research.md).

## Edit and perform

- Click an empty step to add it. Click a hit to remove it. Drag to paint
  the first cell's state across a region. A drag is one undo operation.
  Shift-click or right-click to select a hit without erasing it.
- Set step velocity (1–127), chance (0–100%) and gate (5–95% of the local
  step interval). Chance is drawn on every pass. Gate sets the Note Off
  deadline. A hardware one-shot may continue ringing. New hits use the
  velocity dial. The channel dial affects all outgoing notes.
- **M** mutes. **S** solos one or more tracks. Mute still wins on a soloed
  row. Solo and audition help identify sounds independently.
- Set 16, 32 or 64 steps for one, two or four bars. Expansion copies bar one
  into empty new bars. Shortening hides later steps. Populated hidden bars
  survive. Reset steps asks first and clears every bar, including hidden ones.
- Select a bar to edit it during playback. This turns off automatic paging.
  Enable Follow playhead to resume paging. The readout continues to advance.
- Swing at 50% is straight. At 60%, two steps split an eighth note 60/40.
  Use a closed hat on steps 2, 4, 6 and 8 to hear the change. The kick,
  clap and open hat in unedited Classic house all land on odd steps, so
  they stay put.
- Edits affect future unscheduled steps. Already committed messages can
  play for another 42 ms. Tempo changes take effect at the first uncommitted
  eighth-note boundary. Stop returns to bar one. Restart begins there immediately
  after the queue guard. Neither stops USB monitoring.
- Space toggles playback when focus is outside interactive controls.
  Cmd/Ctrl+Z undoes. Add Shift to redo. Escape or Panic stops, disarms and
  returns to notes-only mode. A focused control takes its native keys first.

## Record a physical performance

Connect a MIDI input. Leave hardware recording **off**. Choose record
quantisation of 1/16, 1/8 or 1/4. Click Arm, then Play. Only incoming
mapped note attacks during playback are recorded. Their velocity goes to
the nearest selected subdivision. Quantisation can wrap across the loop
boundary. This is overdub recording. A repeated hit replaces that step,
and a new pad gets a row if absent. Gate uses the default 60%. Note lengths
and incoming channels are not recorded. An early recorded hit is suppressed
on its first software pass to avoid echo. Already queued attacks cannot be
recalled on every browser. Stop disarms. Undo reverses individual hits.

For clock settings and failure recovery see [Timing and sync](timing.md).
For named snapshots, backup and moving a pattern between origins see
[Pattern storage](patterns.md).

## If stacked hits seem to disappear

Open Playback diagnostics below the grid. It resets each time Play starts.
MIDI attacks counts successful submissions, including pending events. The
largest stack counts simultaneous programmed attacks submitted on one step.
Late steps missed the scheduling window. Busy notes were suppressed to
respect a held pitch, a gate or queue drain. Overdub skips avoid doubling
freshly played physical notes. Local hits count preview voices. Probability,
solo and mute are applied before counting attacks.

Start with two assigned sounds that are easy to tell apart. Set chance to
100% and verify each row alone with Solo. Combine them, listen, then move
one hit a step later and compare. Watch the peak LEDs for clipping. Check
the OUT log and counters. In unedited Classic house the largest stack is two
and each complete bar programs ten attacks. The first beat of the next pass
can already be queued when you stop.

If events are present but one voice disappears, inspect the hardware mute
groups and try shorter sounds. Members of one mute group cut each other off
and sustained tails consume voices. Similar sounds can mask one another.
These are hypotheses to test. The browser cannot tell which sound was
audible. Save the JSON, tempo, assignments and counters for reproduction.

## Local performance and mixing

[Open Night shift](studio.md#shape-the-mix) in Library for a four-bar,
six-pad example. Select a row's source to reveal the mixer. Changes to
level, pan, envelope, choke, tuning, filter and drive affect the next
unscheduled voice. A physical note does not move mixer selection. Look at
**Last in** under Pad input for the most recent incoming attack. A brief
highlight links the address to the row and pad. Unassigned notes and
notes outside the standard map have explicit messages. The readout uses
the standard mapping and cannot identify the sampler's own pad sound.
