# EP-133 hardware check

## Inventory status

**Live FILE access is suspended following a device error.** The normal
app has no live inventory action. Do not use an older preview for this.
[Read the incident record](verification.md) for the exact sequence.
Storage, samples, pads and project counts refer to earlier measurements.
A normal display after restart does not establish that data is intact.

For the owner-led stability check and official download see [capture a private P01 backup](backup-workflow.md#capture-a-private-p01-backup-after-an-interruption).

For offline inspection, leave Studio MIDI disconnected. In **Device**
choose **Inspect .pak / .ppak** and open an existing archive. The
[public factory workflow](backup-workflow.md) requires no connection.
Read the archive version and source before interpreting slot numbers.
An archive cannot tell you current free space. Newer pattern records
remain listed with undecoded notes and cannot be converted.

If the display issue returns, stop using MIDI tools. Note the exact
characters or take a short video if possible. Check the manufacturer's
[error code table, section 14.4](https://teenage.engineering/guides/ep-133/system)
and [contact support](https://support.teenage.engineering/hc/en-us/requests/new).
Avoid formatting, factory reset or restore as a diagnostic step. The
manufacturer warns that formatting erases sounds.

## Read the installed firmware

1. Connect one K.O. II by USB in normal mode. Stop playback, recording
   and sampling on the hardware. Close the EP Sample Tool, updater,
   DAW and other MIDI clients. Stop Studio playback, disarm and choose
   **Disconnect** in every Studio tab using MIDI.
2. In desktop Chrome, open **Device**. Under **Check connected sampler**
   confirm the checklist, select **Check firmware** and allow MIDI SysEx
   if Chrome asks. This is separate from **Connect MIDI**. The check
   sends one identity inquiry and, only for the expected K.O. II identity,
   one metadata inquiry. It sends no performance notes or file operations.
3. Read the model, OS, mode, software version and time in the dark display.
   **Session closed** is expected. The main MIDI status stays disconnected.
   This is the last reading, even if you unplug or swap units. Leave Device
   to clear the display. Run a new check after a change.
4. To stop, choose **Cancel check** or leave Device. Dismiss any browser
   permission prompt still on screen. A late grant cannot restart the read.
   If the check fails, close other clients, check site permissions and the
   USB connection, and confirm only one sampler is present. Avoid repeated
   attempts during other transfers. Treat ambiguous results as unverified.

For a reproducible **physical** check, complete step 1 and run
`npm run build` then `npm run verify:firmware -- --ready` from a trusted
checkout. The flag confirms preparation. The script loads the build in a
temporary Chrome context, grants permission there, blocks outgoing MIDI
except the two inquiries and checks the displayed result and port cleanup.
It uses a separate profile, so it cannot see locks held by your usual
Studio tabs. This command is excluded from automated tests.

## Performance tests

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
