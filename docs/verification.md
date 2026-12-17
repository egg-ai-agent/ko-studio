# Verification record

## Post-incident stability and backup preflight · 17 December 2026

The owner reported a normal display, pad response and playback with USB power during the short post-recovery check. This is a positive functional observation. It leaves battery-only operation, sustained behaviour, storage integrity and the cause of the interruption open. KO Studio did not connect to the instrument. Live FILE access stays suspended.

The new offline [P01 checker](backup-workflow.md#capture-a-private-p01-backup-after-an-interruption) reports scene references, marker bytes, member sizes and agreement with the historical prefixes. Two new tests check the synthetic A22/B04 pair, missing members, invalid containers, privacy and original-file preservation. The factory file and older public PPAK both correctly report absent targets. With both optional public archives, 97 Node and 64 Chrome tests passed, including the production isolation check. TypeScript passed.

## Phase 4A / 5A · Offline reliability and portability · 17 December 2026

**No physical session during this iteration.** No hardware inquiry, note, live file access, recording or persistent change. The normal display after recovery was the last owner observation. The [incident reconstruction and later checklist](incident.md) distinguish inferred request order from evidence. The production bundle excludes the file codec, reader, inventory UI, replay and lab. No private backup was opened.

**159 passing checks** with both optional archives, comprising 95 Node tests and 64 Chrome tests. Strict TypeScript and the production build passed. The test build uses a separate output folder and loopback port 4175 so tests do not replace an active preview. The production HTML and JS served at 4174 matched the local build.

| Scope | Result and limits |
| --- | --- |
| Interrupted reads | Deterministic replay now covers failure while waiting on metadata, interruption after a valid first project page, individual header predicates, malformed or stale frames, timeout, cancellation, late replies and cleanup. Simulated only. |
| Archive | Factory index found 309 PCM16 WAVs at 46,875 Hz, 180 assigned slots and 180 assignments. The historical unit had 174 assignments. The factory archive cannot substitute for that snapshot. Name, format, project, pad, audition and raw member views exercised offline. Inspector layout checked from 320 to 1440 px. |
| [Native patterns](native.md) | A01 and B01 from one published 2.0.5 PPAK matched independently parsed note tuples including tick gates. Chrome opened, re-exported and rendered A01. A22 and B04 on 2.6.1 remain opaque. No paired physical listening comparison. |
| [Manual exchange](portability.md) | Night shift, four bars at 126 BPM and 54% swing. Six local WAVs on A1–A6, 158,196 bytes of WAV files. Python zipfile and wave checked all nine members, CRCs, names, channel counts, frame counts, nonzero levels and PCM16 at 46,875 Hz. Conversion tests also cover stereo, lower rates, alias rejection, edits, missing assets and clipping. No official tool upload. |
| MIDI | Existing fake MIDI output received just the four note pairs in the proposed two-second pass and one pair on an early stop. No clock, transport, activation or file messages. Reception, recording and independent playback of the new test are unverified. |
| Sound design | Generated hi-hat and tuned percussion exported as WAVs, assigned to tracks, saved and reapplied as a kit, packaged and sequenced in an isolated profile. No hardware audio test. |

Reproduce with local reference files only. The optional archive checks add four tests to the default suite. Generated examples and source archives stay under ignored `private/`. No fixture downloads occur during testing.

```sh
KO_FACTORY_ARCHIVE=private/ep-133-factory-DRyE_DHC.pak \
KO_NATIVE_ARCHIVE=private/reference/ZacharySBrown-3-reference_minimal.ppak npm run check
npm run build
```

**Open physical checks** include stable standalone operation and data integrity after recovery, owner-approved official backup comparison, MIDI clock in each direction, measured latency and sustained playback. A separate owner decision is required for any recording or sample installation. No live storage retry is planned.

## Read-only inventory · 17 December 2026

**Physical evidence.** A USB EP-133 reported OS and software 2.6.1 in
normal mode. The owner confirmed readiness. Three isolated Chrome sessions
checked the directory layout, collected sound and project details, then
compared every pad with the serialized project records. Each held a
nonblocking advisory lock on `/tmp/ep-device.lock`, verified identity and
firmware before FILE, used one outstanding request and closed both MIDI
ports. The runs sent 27, 1,451 and 1,313 inquiries respectively. No audio
GET, notes, playback, subscriptions, writes, project switching or resets.
Raw device data stayed in memory. No personal archives, sound names or
unit identifiers were added to the repository.

| Sample pool | Bytes | Evidence |
| --- | ---: | --- |
| Capacity | 62,853,120 | Reported maximum for the sounds directory |
| Free | 29,167,776 | Reported available space, 46.41% of capacity |
| Used | 33,685,344 | Capacity minus free |
| Listed sound sizes | 33,013,780 | Sum of 309 distinct entries |
| Difference | 671,564 | Unexplained. No allocation or overhead assumptions. |

Every listed sound had a name and reported `s16` at 46,875 Hz. Of the
309 slots, 247 were mono and 62 stereo. This confirms the metadata only.
No audio bytes were retrieved or compared with factory sounds.

| Project | TAR bytes per project | Live assigned pads per project | Matching stored pad records per project |
| --- | ---: | ---: | ---: |
| P01, active | 57,856 | 30 | 48, including 18 zero assignments |
| P02–P05 | 40,960 | 36 | 36 |
| P06–P09 | 4,096 | 0 | 0, directory entries only |

All 432 pad metadata reads completed. The 192 stored pad records agreed
with the corresponding live slots. All 240 positions without a stored
record reported slot zero. There were **174 nonzero assignments** across
the nine projects. This counts assignments, which may reuse sounds.

**Interpretation.** The existing decoder read 126 BPM, three populated
scene entries and a one-entry song list in P01. Its two pattern files
were A22 (88 bytes) and B04 (32 bytes). Both begin with 1, and their
lengths do not match the older eight-byte event format. Scene 6 refers
to both. Treat them as present with undecoded events. Do not infer a
note count or silence. Screen and listening verification are outstanding.

### Interrupted application trial and recovery

The three completed instrument reads above used isolated probes. A
later application trial did **not** complete. The sequence matters.

1. The first guarded run stopped at P01 GET open after 704 requests.
   The composite header validation failed. No project pages followed.
   The failing field was not captured. Extra bytes were a hypothesis.
2. A subsequent run with a different header check lost the USB route
   on request 26, while reading sound metadata. The OS registered the
   device again. The new run never reached the changed header check.
3. After the owner reported a normal display, a fresh session sent
   one universal identity inquiry and received an unexpected response.
   No GREET or FILE request followed. The owner then reported changing
   numbers and letters. There was no stable error code. All hardware
   checks stopped. The normal display returned after an ordinary power
   cycle. There have been no further device requests.

No persistent write, reset, format or restore command was sent. The
cause remains unknown. An interrupted read may leave session state.
No concurrent client or particular firmware fault was established.
Post-restart data integrity and repeatable safe read access remain
unverified. The production application excludes the experimental FILE
reader. See [inventory status](hardware-check.md#inventory-status).

**Software evidence.** All 129 checks passed, including 69 Node tests and
60 Chrome tests, strict TypeScript and a production build. A bundle test
checks that neither the inventory codec nor the simulator ships with the
application. The automated suite uses the optional public
factory archive and synthetic MIDI. A separate in-memory browser lab
covers simulated inventory, cancellation mid-project, mismatched reply
IDs, unsupported firmware, snapshot disposal and layout checks at 320,
390, 860 and 1420 CSS pixels. These tests cannot establish hardware safety.

## Direct identification · 17 December 2026

**Physical result.** The connected K.O. II reported **OS 2.6.1** and
**software 2.6.1** twice in normal mode. The Mac was running macOS
26.7.3 and Chrome 159.0.8154.108. The owner confirmed that other MIDI
tools were closed and the sampler was ready for read-only discovery.

| Observation | Evidence |
| --- | --- |
| USB enumeration | teenage engineering EP-133, vendor `2367`, product `8020` in hex. USB device revision alone cannot establish the OS. |
| First check, isolated Chrome | One input and output named EP-133. The 17-byte identity reply matched the model and had four zero revision bytes. A separate 162-byte GREET response reported EP-133, TE032AS001, normal mode and both version fields at 2.6.1. |
| Second check, built Device page | A [guarded Chrome run](hardware-check.md#read-the-installed-firmware) repeated the result and verified both ports closed. Only a universal identity inquiry and an empty metadata inquiry were allowed through. |

Four inquiries across the two checks. No notes, clock, transport, file
session, sample or project access, settings changes, updates or writes.
No serial numbers, chip IDs or raw metadata are retained. The versions
come from the unit. The public release list and factory archive were
independent references. This establishes no other firmware compatibility
or storage state.

**Automated evidence.** All 114 checks passed with the optional public
factory archive, including 61 Node and 53 Chrome tests. Strict TypeScript
and the production build passed. The suite uses simulated MIDI. Synthetic
replies exercise malformed packets, mismatched IDs, version disagreement,
other models, modes and manufacturers, and suppression of private fields.
Chrome covers confirmation, permission denial and late grants, overlapping
tabs, cancellation, timeouts, disconnection and cleanup. The factory tests
still use only the public pack. The identification panel was checked at
320, 390, 1024 and 1420 CSS pixels with MIDI disabled.

The later inventory runs above cover storage and occupied slots. The
standalone firmware check still ends before FILE. See the
[compatibility matrix](device-research.md).

## Factory archive and local copies · 17 December 2026

**91 checks passed with the optional factory pack** including 55 Node
tests and 36 Chrome tests. Two of the browser tests require the public
file. The other 89 tests need no external assets. TypeScript and the
production build passed. See the [reproduction steps](backup-workflow.md).

The selected [EP-133 factory pack](https://teenage.engineering/apps/ep-sample-tool/assets/ep-133-factory-content-DRyE_DHC.pak)
is 27,375,018 bytes. Its SHA-256 digest is
`036afe2495ab1a5410bbde50e2f66fdc4c963069210d513a72acd254d9ab0eaa`.
An independent ZIP integrity check passed. A second TAR reader confirmed
the entry counts. Metadata identifies factory version 1.1.0, generated
24 November 2023. This establishes no installed firmware version.

| Archive observation | Result |
| --- | --- |
| Sample inventory | 309 WAVs at 46,875 Hz. 247 mono and 62 stereo. Every WAV decoded. |
| P01 | 48 pad records. 36 assignments resolved. The remaining 12 records have slot zero. |
| P02 through P05 | Each has 36 pad records with 36 resolved assignments. |
| P06 through P09 | Valid directory-only TARs, previously rejected as corrupt. This observation says nothing about free hardware slots. |
| Pattern data | No recorded notes, scene members or tempo settings in these projects. |
| Browser workflow | Auditioned a WAV through an isolated bus, saved a 36-pad local kit, opened a 12-pad grid, reloaded a beat and reapplied the kit without losing notes. |
| House exercise | An original 126 BPM Studio rhythm used Group A with 22 hits across six rows. Chrome scheduled at least 22 local attacks. The stereo 48 kHz render had 91,429 frames and a non-silent channel. Undo restored Classic house. |
| UI | Archive layouts checked at 320, 390, 700, 860, 1024 and 1420 CSS pixels. |

Generated archives separately exercised gated note conversion with accepted
rounding, missing WAVs, unsupported timing and pitch, duplicate hits,
automation rejection, undo and reload. No user backup was inspected.
Tests used disposable browser profiles and no physical MIDI. No device
writes, hardware listening or firmware verification occurred.

## First Phase 3C sound design milestone · 17 December 2026

**82 checks passed** including all existing tests, 50 Node tests in total
and 32 Chrome tests. TypeScript and the production build passed. Layouts
were checked in isolated Chrome from 320 to 1290 CSS pixels. The original
portable project and the new Bass mix both opened on the updated build.

- A generated one-second A1 sine at 48 kHz had 55 positive crossings.
  Kick and bass fixtures have zero endpoints. Drive curves are bounded,
  symmetric, monotonic and cached. Project and kit tests exercise old
  data, invalid parameters and optional effect settings.
- The browser high-pass render reduced the bass peak to less than a
  tenth of dry. Drive raised the low-pass example peak. Bypass after
  reload reproduced the original checked channel exactly. The real-time
  graph created the drive node and disposed of it on Stop. A separate
  [timing check](timing.md) caught and fixed a premature choke fade.
- In a clean profile the generated Night shift Bass mix routed six
  simulated physical pad taps locally. Play produced no MIDI sends with
  a simulated output available. Undo restored Classic house. The stereo
  WAV has 365,714 frames, 48 kHz, 16-bit PCM and a measured peak of
  −11.50 dBFS. A separate WAV reader confirmed these figures. Reproduce
  with `KO_BASS_MIX=1 npm run test:e2e -- e2e/integration.spec.ts -g 'Night shift'`.
  This regenerates the ignored bass demo files under private/.
- This suite used simulated ports and isolated live audio. The physical
  acceptance items below remain open.

## Controller feedback and offline discovery · 17 December 2026

The owner heard Mac audio from physical pads and saw the Local meter pulse.
They could not see a corresponding pad change. The new Last in line records
a received attack, channel, velocity, assigned track and local routing result.
A short flash on the pad and row survives an immediate release. A simulated
same-turn attack and release, unassigned D9 and zero echo passed in Chrome.
Physical confirmation of the updated visual response, the four individual
sounds, absence of doubling and the complete groove remains open. The
owner reports current firmware without a version number.

47 Node and 28 Chrome checks passed with strict TypeScript and production
build. The [backup inspector](device-research.md) opened an original generated
archive, checked WAV metadata, pad, scene and note data, and displayed a
group comparison without requesting MIDI or creating an audio library.
Fixture tests cover request isolation, corrupt archives, conversion losses
and byte-preserving velocity trials. No real archive was available.

## Phase 3B · 17 December 2026

The first integrated suite passed 42 Node and 27 isolated Chrome checks,
strict TypeScript and a production build. [Night shift](studio.md) used four
original WAVs, a kick fade, 126 BPM, swing, a percussive pickup, individual
pan, tuning and level. Play scheduled all twelve local hits. The project
and kit survived export, a browser reload and import into a fresh profile.
The stereo bounce contained 91,429 frames at 48 kHz. A cross-profile
comparison found one value off by one integer code in 182,858 values.
The regression test checks the entire WAV header exactly and every PCM
value within one 16-bit code. Probability and swing decisions are tested
separately with exact comparisons. No bit-identical browser guarantee.

Simulated MIDI tests exercised opt-in controller taps, keyboard, virtual
pads, mixed routes, source switches, blocked hardware exports, missing
assets and stop. Additional tests covered pinning, linked edits, 48 pads,
legacy format migration, kit operations, bundle integrity, voice limits and
chokes. These tests use a disconnected output bus. The subsequent physical
controller observation is recorded above. Long-session operation,
hardware clock and full-path delay remain open.

Reproduce the example with `KO_EVIDENCE=1 npm run test:e2e -- e2e/integration.spec.ts`.
The original demo project, kit, WAVs and screenshot go in ignored private/.
No user audio or device archives are fixtures.

## Phase 3 · First sample editor milestone · 17 December 2026

**59 automated checks passed** with strict TypeScript and a production
build. The 36 Node tests and 23 Chrome tests include all Phase 1 and 2
coverage. No physical ports, sampler files or user recordings were used
in the new tests. Chrome played into a disconnected test bus.

| Check | Observation |
| --- | --- |
| Frame editing | Fixtures covered 8/16/24/32-bit integer and 32-bit float WAV input, odd chunks, stereo ordering, fades, trim, silence, gain and clipping rejection. |
| Render | Chrome imported 4,410 stereo frames at 44.1 kHz. Trimming to [441, 3969) yielded 3,528 frames. The downloaded audio preserved channel order, fade endpoints and the expected −1 dBFS peak within PCM rounding. |
| Persistence | Named copy restored after reload. Duplicate names, malformed files, a cancelled switch and corrupt stored data kept the active sound intact. The unsaved edit warning remained active while the sequencer was visible. |
| Limits | The final frame of a 15-second, 96 kHz stereo fixture was selectable. Overlong WAV data was rejected. The editor layout was checked from 320 to 1440 CSS pixels. |
| Isolation | Entering Samples stopped simulated MIDI playback and disarmed recording. Pad shortcuts produced no additional sends. Leaving Samples closed the audition context and preserved the draft. |
| Stereo exercise | Synthetic attacks at frames 4,800 and 5,520 at 48 kHz produced +15.000 ms. Negative offsets, a marker at frame zero and a missing crossing were also checked. |

The [measurement guide](samples.md#measure-the-difference-between-two-onsets)
describes the required recording. Actual monitoring delay, listening
quality and sampler file compatibility remain unverified.

## Phase 2 · 16–17 December 2026

**Implementation delivered. Physical acceptance remains open.** The owner
heard EP-133 audio through the Mac and could independently control the two
listening levels. On this unit, setting the K.O. II volume knob to zero
silenced its built-in speaker while USB audio continued. A headphone
workaround was unnecessary and has not been tested.

| Evidence | Result |
| --- | --- |
| Physical USB audio | Owner confirmed Mac playback and independent levels. No audio recording was collected. |
| Browser-only latency | An unconnected interactive AudioContext in headless Chrome reported 48 kHz, 5.33 ms base and 16.0 ms output. It had no capture stream. These values do not measure the user's monitoring path. |
| Clock timing | The [benchmark](timing.md) reports ideal deadlines, native timestamps and virtual receiver callbacks for idle and loaded Chrome. A separate simulated 10-minute test checked accumulated error. |
| Automated checks | 29 Node tests and 17 Chrome tests passed. The suite retains the Phase 1 checks. It uses mock MIDI ports, a synthetic stereo signal in a real audio graph, real IndexedDB and a temporary browser profile. |
| Persistence | An immediate reload initially restored the prior edit. A pending-workspace journal fixed that regression. Tests cover reload, named saves, duplicate, import, bad JSON and recovery without losing snapshots. |
| Clock cancellation | Chrome 159 on this Mac exposed no MIDIOutput.clear. The app guards the next start and sends releases for queued notes. A submitted attack or pulse may still arrive during the 42 ms window. |
| Safety | No hardware transport command, sample write, project write or file protocol was added. The clock benchmark targets an isolated virtual destination only. |

### Owner's workstation check

- The owner reported the physical and on-screen pad check through the
  Mac working. No individual B–D logs, channel separation test or negotiated
  stream settings were reported. Phase 1 had separate raw A7 evidence.
- Disconnect and reconnect worked well according to the owner.
- The owner initially heard possible omissions on stacked beats and later
  reported on 17 December that the issue appeared resolved. No repeatable
  failure or specific hardware fix has been established. The isolated
  [CoreMIDI stress test](timing.md) received all 2,288 messages. It does not
  verify the sampler's mix or prove a cause. Playback diagnostics now show
  submitted attacks, peak stack, skipped late steps and note ownership conflicts.

**Outstanding physical acceptance.** Use the [14 checks](phase2-acceptance.md).
If a stacked hit goes missing again, record the pattern and diagnostics.
Record representative group mappings,
stereo separation, clipping, playing feel and instrumented latency where possible.
Confirm the long loops, swing, mute, solo, velocity, overdub, both sync
directions, repeated stops and manual audio restart individually. Local pattern
restoration passed automated browser testing. The owner's normal-profile reload
check remains open. No result here establishes a sub-20 ms end-to-end monitoring
delay. Start, Stop and Continue have no device-specific bidirectional proof.

### Phase 1 · 16 December 2026

## Phase 1 acceptance

After the instrumented checks below, the owner tested KO Studio with the
EP-133 and reported that bidirectional MIDI communication worked well.
This completes Phase 1. A7 is the only pad with individually recorded
physical input and playback results. The broader test did not include a
per-pad log or a report on cable removal.

## Environment

The folder already had an empty Git repository on main and an origin remote.
No existing application files or commits were present. Testing used an
Apple Silicon Mac mini on macOS 26.7.3, Node 24.11.1, npm 11.6.2, Git 2.56.1
and Google Chrome 159.0.8154.108. Chrome ran in temporary test contexts.
The owner reported current firmware, backup and factory reset, USB audio,
USB MIDI and prior official Sample Tool use. KO Studio did not query the
firmware or read the backup.

## Physical EP-133

| Check | Result | Evidence |
| --- | --- | --- |
| USB enumeration | Passed | macOS reported EP-133 from teenage engineering, vendor 2367 and product 8020 in hex |
| CoreMIDI | Passed | One online source and one online destination, both named EP-133 |
| Chrome Web MIDI | Passed | KO Studio opened both real endpoints, disconnected and reopened both. Ordinary MIDI access returned with SysEx disabled. |
| Input, A7 | Passed | Owner confirmed tapping physical group A, key 7. KO Studio received channel 1 note 45 at velocity 100, then a zero-velocity release. |
| Output, A7 at 40 | Inconclusive for playback | Chrome accepted one authorised note and release. The owner reported silence although the physical pad was audible. |
| Output, A7 at 100 | Passed for audible playback | A second authorised tap matched the velocity of the captured physical attack. The owner confirmed hearing A7. |
| Audio enumeration | Observed only | Core Audio reported two inputs and outputs for EP-133 at 48 kHz. The sampler was the default Mac input and Mac mini Speakers the default output. KO Studio did not capture audio or change routing. |

### Raw monitor observations

Times are local to the test Mac. The differences between these timestamps
describe the time between events. They do not measure audible latency.

| Time | Direction | Bytes in hex | Interpretation |
| --- | --- | --- | --- |
| 22:46:12.482 | IN | `90 2D 64` | A7 attack at 100 |
| 22:46:12.550 | IN | `90 2D 00` | A7 release via Note On with zero velocity |
| 22:51:12.513 | OUT | `90 2D 28` | A7 attack at 40 |
| 22:51:12.665 | OUT | `80 2D 00` | A7 release |
| 22:52:51.750 | OUT | `90 2D 64` | A7 attack at 100 |
| 22:52:51.902 | OUT | `80 2D 00` | A7 release |

During the instrumented output checks, KO Studio sent two individually
authorised note pairs to the sampler. No sample or project operations were performed.
Web MIDI accepted both pairs. The cause of the silent first test is unknown.
There is insufficient evidence to infer a minimum velocity or change the
1–127 output range. The default is 100.

## Virtual destination and simulated tests

A temporary macOS CoreMIDI destination independently received `90 2D 64`
and `80 2D 00` through the real Chrome MIDI implementation. Its removal
showed up as an offline selection. The test allowed sends to that virtual
destination only. An initial attempt counted an unrelated identity request
on the virtual port and stopped too soon. Filtering for note messages
corrected that test. This check did not exercise the sampler.

`npm run check` passed with strict type checking, a production build, 13 Node
tests and 8 Chrome tests. The automated suite used synthetic ports. It
checked the mapping of every pad, encoding on all 16 channels, all 48
clickable note pairs, input monitoring, permission errors, preview, touch,
keyboard interaction, focus loss, routing and recovery. Layouts were
inspected at desktop and phone widths between 320 and 1440 pixels.

## Follow-up hardware checks

- Confirm the other 47 physical positions and compare the actual sounds of
  populated pads. Record each result separately.
- Verify physical cable removal and automatic reconnect on this unit.
  Manual reconnect passed. Simulated hot-plug and real virtual destination
  removal passed.
- The later firmware check established OS 2.6.1. Record per-pad overrides
  and gated-sound release behaviour. Earlier runs have no firmware capture.
- Phase 1 did not measure end-to-end latency, timing under sustained load,
  sample formats, transfer compatibility or physical SysEx behaviour.

Use the [hardware checklist](hardware-check.md) for repeatable follow-up.
