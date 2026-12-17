# Make a beat from an EP archive

Use **Device → Inspect .pak / .ppak** in the same Chrome profile and at
the same URL as your other projects. The file picker grants access to the
selected file. No connected sampler, microphone or MIDI permission is
required. Studio has no restore or write command.

## Capture a private P01 backup after an interruption

**Keep Studio closed during the physical check and download.** This is an owner-operated procedure. The [incident checklist](incident.md) comes first. No live storage session in KO Studio is needed.

1. Save the working Studio project, stop monitoring and playback, disconnect MIDI and close other music tools. On the sampler check that recording and sampling are off. If you have working batteries, switch off normally when idle, disconnect USB, then switch on without holding buttons. With USB power only, leave it connected and keep USB clients closed. This second option cannot check standalone power.
2. At low listening volume, try one familiar pad. With recording disarmed, use PLAY alone for about 30 seconds, then PLAY again to stop. Check display, sound and stop response. Leave the project, pattern, scene and settings as they are. A silent empty pattern cannot prove playback works. A fault, freeze, unexplained silence or restart means stop here. Note the display and consult [support](https://support.teenage.engineering/hc/en-us/requests/new) if the problem persists.
3. Only after a normal check, connect directly by USB-C and use **one** Chrome tab with the [official EP Sample Tool](https://teenage.engineering/apps/ep-sample-tool). Allow MIDI for that site if prompted. Wait for the library to finish loading and confirm that the expected device is available. Stop on repeated reconnects or errors.
4. Choose **Backup and restore → Project → 01 → Download**. Select the project in the backup dialog. No changes on the sampler are needed. This backs up P01, which held both target patterns at the earlier observation. A full device backup is a separate **System** operation. An existing full backup containing P01 can be used instead. Skip Upload, Restore, updates, factory content and pad or sample edits. See the [manufacturer's backup instructions](https://support.teenage.engineering/hc/en-us/articles/11639171890204-how-to-use-the-EP-sample-tool).
5. Leave USB and power in place through completion. Wait for the download to finish, choose **Dismiss** and close the tool. If the tool reports an error, stop and note its message. Avoid repeated attempts. If a transfer must be cancelled, use the official tool's **Abort** control and wait for idle.
6. Keep the original file in a safe location. Copy the completed archive to an ignored local folder such as `private/backups/`. Avoid cloud storage, Git and shared test fixtures. From this point all checks work with the sampler disconnected.

The local command `npm run verify:patterns -- "private/backups/your-file.ppak"` accepts an official project or system archive. It hashes the file, checks metadata and P01 member integrity, and compares lengths and six-byte prefixes for A22 and B04. It reports scene links separately. Exit 2 indicates a missing project or target. Exit 1 indicates an input or parser error. The comparison does not validate other projects, decode sample audio or prove note meanings. Keep the original archive even if a member differs. For broader checks use [the archive verifier](#reproduce-the-checks).

## First session with the factory sounds

1. Save your current work in Library. Keep a portable project backup if you
   want the audio as well as the notes. Leave MIDI disconnected or turn
   output Off. Stop USB monitoring to hear the local sounds in isolation.
   Use a low listening volume.
2. Select the [manufacturer's EP-133 factory archive](https://teenage.engineering/apps/ep-sample-tool/assets/ep-133-factory-content-DRyE_DHC.pak).
   On the development Mac the tested copy is in the repository's ignored
   private folder as `ep-133-factory-DRyE_DHC.pak`. In the macOS file picker
   use **Shift + Command + G** to enter a path. The app makes no network
   requests for this content.
3. Click **P01**, then try the bottom left Group A pad. It plays the
   unprocessed kick WAV. Try A1 to hear the snare. Pad names reflect this
   archive's assignments. Another project, including Night shift, may put a
   different sound on exactly the same physical key.
4. Click **Open house loop**. This puts the 12 populated Group A pads on
   a fresh grid and adds a Studio-created one-bar rhythm. Press **Play**.
   The four kicks mark the beats. The clap plays on beats two and four.
   The open and closed hats share choke group 1. Try reducing swing from
   54% to 50% while listening to the quiet closed hats.
5. Click a source below a track name to adjust level or choose **Edit
   sound**. Save the result under a new project name. Use **Render →
   Render stereo WAV** to capture the local loop.

The starter is offered for P01 of the recognised factory 1.1.0 layout
with the expected slots and names. The factory pack contains no recorded
patterns. No factory audio or project data is bundled with KO Studio.

| Pad in P01 | WAV slot | Part in the Studio rhythm |
| --- | --- | --- |
| A period | 001 | Kick |
| A Enter | 300 | Clap |
| A6 | 218 | Open hat |
| A5 | 200 | Closed hat |
| A4 | 317 | Tambourine |
| A7 | 343 | Percussion |

## Choose how much to bring across

| Action | Result |
| --- | --- |
| Search by name or number | Filters the WAV list. Selecting a sound reads its original waveform and format. Audition WAV plays it locally. |
| Click an assigned pad | Plays a single local preview. A new selection stops the previous sound. Stop, Panic, hiding the page and leaving Device also cancel audition. |
| Save to Samples | Adds one editable source in Samples → Saved copies. Pick a unique name. |
| Copy from → All groups or a selected group | Sets the scope for the kit or blank grid. Empty and unlisted pads are excluded. Missing WAVs block the affected copy. |
| Save local kit | Stores the pad addresses and their sounds together in Library. Existing named kits and the current beat stay intact. Loading a kit later preserves existing notes by pad address and leaves unmatched rows alone. Check unmatched routes before Play. |
| Open blank grid | Creates a 126 BPM local project with the selected sounds and no notes. |
| Open pattern in Studio | Creates a separate local loop from the selected native group when supported. Only pads used by the notes are copied. |
| Close backup | Releases the inspection session. Explicitly saved copies remain in browser storage. |

Opening any grid replaces the working copy and stops playback. Undo can
restore it during this session. Save before opening to preserve it across
a reload. Neither kit nor project import replicates hardware trimming,
tuning, fader settings, effects or playback mode. Unassigned virtual pads
retain the normal MIDI routing rules. Software pad input is opt-in.

## Archive filters

The source banner shows the archive kind, OS field and generation date when available. These values are supplied by the file. The factory release date differs from the date of a personal backup. Search names or slot numbers. Categories are estimates from names. **Index formats & pads** reads the selected archive locally, one member at a time. Filter by WAV channel count, encoding and rate, or by assignments across all recognised projects or the selected project. The audition panel lists matching project and pad references. “No known assignment” does not establish availability on a connected unit.

Open **Original project bytes** for the preserved TAR member offsets, 256-byte hex pages and scene references. Marker 1 remains inspection only.

## Native pattern conversion

A [public EP-133 capture](native.md) and generated fixtures exercise this path. Compare the captured
notes and the current Studio projection in Device. One group can open
locally when it fits 1, 2 or 4 straight 4/4 bars, integer 40–240 BPM,
one hit per pad per sixteenth, valid velocities and the recorded pad root.
The conversion rejects automation, missing samples, unsupported pitch,
non-grid notes and ambiguous collisions. It does not infer a new tempo.
Native scenes, song order, pad processing and event flags stay in the
original archive.

Select **Keep original note durations** for local gates in ticks including notes longer than a step. Shift-click a hit to edit the tick value. A gated voice still ends when its source finishes. MIDI uses a bounded percentage fallback. Each sixteenth spans 24 ticks on the older 96-tick timeline. The alternative conversion uses
whole percentages from 5% to 95% for a gated note. For example, a
20-tick duration becomes 83% or 19.92 ticks. Every rounded or limited
gate is listed. Review these changes and explicitly accept them before
opening with that option. Keep the original archive. Older Studio builds may reject projects with tick gates.

## Reproduce the checks

The usual test suite uses generated data. For the extra, local factory
checks put the original file in private/ and run the following commands.

```sh
npm run verify:backup -- private/ep-133-factory-DRyE_DHC.pak
KO_FACTORY_ARCHIVE=private/ep-133-factory-DRyE_DHC.pak npm run check
```

The first command reads each recognised project and WAV locally, checks
member integrity, and prints a SHA-256 digest and aggregate counts. It
does not print sample names or extract audio. A nonzero exit indicates a
failed read, rejected WAV or unresolved sample reference. The optional
browser checks target this specific public factory layout in temporary
Chrome profiles, with MIDI inaccessible and the listening bus disconnected.
See [verification](verification.md) and the [compatibility report](device-research.md).
