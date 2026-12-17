# Physical acceptance · Phase 2

Use the same Chrome profile and URL throughout. Record firmware, project,
output route, negotiated stream settings and any custom channel assignments.
Start quietly on a backed-up unit. Stop physical playback, recording and
sampling. Leave Keys off and MIDI thru off (130). Use a known empty hardware
pattern for sync checks. Do not change sample assignments or write projects.

| Check | Action and pass criterion |
| --- | --- |
| 1 · USB route | Find audio → EP-133 → Mac mini Speakers → Monitor. Verify sound comes through the Mac. |
| 2 · Physical pads | Tap A7, then representative pads B7, C7, D7. Check IN notes 45, 57, 69, 81, releases and matching sound on populated pads. |
| 3 · Virtual pads | Connect MIDI, check both ports and channel. Click matching screen pads at velocity 100. Expect a single sound through the Mac per populated pad. |
| 4 · Speaker independence | Lower the K.O. II knob to zero. Mac audio should continue. Mute in Studio and check that only the Mac return stops. Restore low gain. |
| 5 · Stereo | Check two channels and rate. Use known left/right material to verify channel order and separation. Check the input peak bars and clear any latched red indicators. Avoid loud levels. |
| 6 · Delay | Record displayed estimates separately and describe the feel. Where equipment permits, measure the two-channel onset difference in [Audio](audio.md). |
| 7 · Basic groove | Choose Studio notes only, setting 100. Map the rows by ear and play Classic house at 126 BPM. Listen for four evenly spaced kicks per bar. |
| 8 · Long loops | Select 32 then 64, vary a last-bar hit, listen for a clean wrap and check the bar/beat/step counter. |
| 9 · Dynamics | Add even-numbered hats, change swing 50→60, compare mute and solo, edit velocity and gate, and compare 0% and 100% chance. |
| 10 · Overdub | Arm Studio at 1/16, play and tap a new physical pad. Expect one quantised hit on later passes. Stop disarms. Undo the edit. |
| 11 · Sync | Test 101 with Studio master and F8 clock only. Start the hardware manually only if desired. Test 102 with Hardware master, arm Studio Play first, then start the device. Compare tempo, downbeat and clock loss. Stop both devices separately. Restore notes only and 100. |
| 12 · Cable | With no notes held and no device write in progress, unplug USB and reconnect. Check offline state, matched MIDI IDs, no automatic replay, audio stopped, then manually resume monitoring. |
| 13 · Stop | Stop and restart during a groove, then use Panic. Check for held notes, duplicate triggers and clock leakage. A physically disconnected port cannot receive releases. |
| 14 · Persistence | Save a named pattern, edit the workspace, refresh and verify the edit, then load the snapshot. Export and reimport JSON. Check that monitoring, playback and sync remain off. |

Report each as pass, fail or untested. Distinguish sound heard from bytes
accepted by the browser. The [verification record](verification.md) tracks
which checks have physical evidence.
