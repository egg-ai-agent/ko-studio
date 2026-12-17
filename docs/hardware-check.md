# EP-133 hardware check

For Phase 2 use the [workstation acceptance checklist](phase2-acceptance.md).
The following procedure covers the original pad and MIDI checks. Leave the
sequencer stopped, choose Studio notes only and stop USB monitoring for
these isolated tests.

Allow about five minutes for a first check. The extended map pass takes
longer. Use an existing project containing sounds. No reset, sample import,
pad reassignment or firmware change is required.

## 1. Prepare a safe listening path

1. Keep a current backup. Stop playback, recording, sampling and resampling.
   Exit Keys mode. Leave the device in normal pad mode. Do not test while a
   recording could capture performance notes. For extra protection the
   [system guide §14.3](https://teenage.engineering/guides/ep-133/system)
   documents a reversible lock mode by holding MAIN during power-on.
2. Start at a low listening level. Confirm that a physical A7 tap produces a
   recognisable sound. Use the sampler speaker, connected headphones or your
   existing monitoring path. Selecting the EP-133 as a Mac input alone does
   not route its audio to the Mac speakers.
3. Connect a data-capable USB-C cable directly. Close Sample Tool and other
   MIDI routers during diagnosis. Avoid a loop via MIDI thru. Note firmware,
   project, system channel and any custom pad assignments without editing them.
4. Start `npm run dev` and open [the app](http://127.0.0.1:5173/) in Chrome.
   Click a screen pad before connecting. Expect two silent **SIM** entries.
   Click Clear.

## 2. Establish both directions

1. Click **Connect MIDI** and allow MIDI for the local page. Verify both
   selectors read **EP-133** and the header reads **Connected**. If ports are
   missing, check the cable and Chrome site settings. Use the input and output
   selectors individually if automatic matching is ambiguous. Select **Off**
   for the output to do a listen-only check.
2. With the monitor on **Events**, select group A on the hardware and tap
   7. Look for an **IN** note 45 (A2), followed by a release. An attack on
   channel 1 at velocity 100 reads `90 2D 64` in hexadecimal. Either
   `90 2D 00` or `80 2D 00` closes the gate. A velocity-sensitive pad can
   report different attack values. No **OUT** entry should appear from an
   incoming note alone.
3. Check the app's output, channel and velocity. For this setup use the EP-133,
   channel 1 and velocity 100. Double-click both dials to restore these values.
   Press and release the on-screen **A 7** once. Expect **OUT** attack
   `90 2D 64` and release `80 2D 00`. Compare by ear with the physical tap.
   The hardware's USB indicator can provide additional evidence of reception.
   One-shot samples may continue after release. Listen for unintended repeats.
4. Try the matching physical and virtual positions across banks. **Numbers**
   shows decimal MIDI numbers. Compare with the [full table](research.md).
   Check one group at a time, writing down missing, unexpected or duplicated
   notes. Mark empty pads separately. Do not assign samples just to pass a test.

## 3. Test recovery

- Hold a virtual pad, then switch window focus. Check for an OUT release.
  Press Escape to release all app-held notes. Test a gated sound separately
  from one-shot sounds if available.
- Release every key first. Click **Disconnect**. Physical notes should stop
  appearing. Screen notes should return to SIM. Reconnect using the button.
- With both ports open and **no notes held**, unplug the cable and reconnect.
  Check for the waiting state, reappearance of both endpoints, one incoming
  event pair per tap and no automatic outgoing notes. If Chrome allocates a
  different ID, reselect the port. Never remove power during a device write.
- If the sampler is silent, compare the local physical pad and the screen pad
  at the same channel and velocity. Inspect the activity icon, Keys mode,
  group mutes and pad channel overrides. System 110 receives all and sends on
  1. System 111–126 fixes the channel. Consult [the guide](https://teenage.engineering/guides/ep-133/system)
  before changing anything. The monitor only records browser events.
- If a cable comes out mid-note, an OUT release may be impossible. Stop the
  performance and silence the sound at the sampler. Reconnect before resuming.

## Optional assisted port check

With only a trusted copy of this repo running at the local dev URL, use a
second terminal and run either command.

```sh
npm run verify:ports
npm run verify:ports -- --listen
```

The first command checks both hardware endpoints and a manual disconnect
and reconnect. The second also waits up to five minutes for a physical note
and prints the first observed attack and release. Tap one pad at a time.
These checks use a fresh Chrome context. In the tested Chrome build ordinary
MIDI permission alone was insufficient for automation. The script grants
both Chrome MIDI permission names only to that temporary loopback context,
rejects a SysEx-enabled access object and blocks all Web MIDI sends.
It closes the browser afterwards. These checks are separate from the
simulated suite and do not verify sound.

## Record a run

Record date, firmware, OS/browser, project, MIDI channel, Keys and velocity
settings. Use one row per result. Keep failed observations alongside passes.

| Physical pad | Expected note | IN attack / release | OUT attack / release | Heard and matched | Notes |
| --- | --- | --- | --- | --- | --- |
| A7 | 45 | | | | |
| B7 | 57 | | | | |
| C7 | 69 | | | | |
| D7 | 81 | | | | |
