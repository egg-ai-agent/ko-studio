# EP-133 read-only discovery · 17 December 2026

**Feasibility.** A browser can inspect a selected file locally without
opening a MIDI port. The prototype can compare a group pattern with the
working Studio loop. The [public factory archive](https://teenage.engineering/apps/ep-sample-tool/assets/ep-133-factory-content-DRyE_DHC.pak)
passed inventory, WAV, pad map, audition and local kit checks. It contains
no recorded patterns. Native pattern conversion has synthetic evidence
only. Installed firmware and current sampler contents remain unknown.
Persistent hardware exchange remains blocked.

## Try the inspector

1. Keep the original official backup somewhere safe. In Device choose
   **Inspect .pak / .ppak** and select a private copy from this EP-133.
   This stops Studio and disarms controller input. A sampler connection
   is unnecessary. Close the official tool before using live MIDI.
2. Check the capture metadata and listed project and WAV slots. Select a
   sound to read its format and length. A rejected WAV can simply exceed
   this editor's format or duration limits. Slot gaps in a partial pack
   tell us nothing about free space on the device.
3. Select a project, expand **Pad assignments and scenes** and compare
   known pads with your notes from that project. Pick a group pattern.
   **Note changes** lists proposed additions and removals per pad and
   tick. A changed velocity appears as a removal and an addition.
   The reverse check identifies conflicts with the software grid.
4. **Close backup** releases the in-memory reference. Switching away from
   Device also closes the inspector. Inspection alone stores nothing.
   Explicitly saving or opening a copy stores the selected audio locally.
   See the [factory workflow](backup-workflow.md).

## Compatibility and evidence

| Operation | Status on this unit | Evidence and limit |
| --- | --- | --- |
| MIDI notes and USB monitor | Physical observations | A7 in and out, independent sampler and Mac volume and reconnect. Latest pad test produced Mac audio and meter activity. See [verification](verification.md). |
| MIDI identity and installed OS | Unconfirmed | Owner reports current firmware. The [download index](https://teenage.engineering/downloads) and [change log](https://teenage.engineering/downloads/ep-133) describe releases. Record the exact version shown by the device or official tool. A fresh, dated backup can corroborate that reading. |
| Free space, occupied slots, voice availability | Unknown | Published storage figures vary. No capacity probe or derivation from archive size. See [audio and sample limits](research.md#audio-and-sample-limits). |
| PAK inventory, sample and project reads | Public factory archive verified offline | Nine project members, 309 decodable WAVs. PPAK and other releases require independent checks. Model metadata is unauthenticated. |
| Local sample and kit copies | Factory kit and synthetic shelf checks | Raw sources only. Registered sound edits on hardware are outside the copy. |
| Assignments, events, scenes, song list and tempo | Experimental, offline | Factory pad assignments checked offline. Recognises valid directory-only members. Import of compatible single-group notes tested on synthetic fixtures. Unknown members stay opaque. |
| Native comparison and round trip | Experimental, offline | One group at a time. A fixture-only trial changes known velocity bytes on a copy and restores the entire original project TAR byte for byte. No regenerated ZIP or hardware restore test. |
| Proprietary live reads and direct hardware sample retrieval | Unsupported | Ordinary Web MIDI requests remain SysEx-disabled. No live adapter is registered. |
| Native project, kit and sample writes | Unauthorised and unavailable | No command builder, transfer, automatic hardware recording or restore. |

## Source review

The [official Sample Tool instructions](https://support.teenage.engineering/hc/en-us/articles/11639171890204-how-to-use-the-EP-sample-tool)
describe supported operations over USB MIDI. The [system chart](https://teenage.engineering/guides/ep-133/system)
and [technical specifications](https://teenage.engineering/guides/ep-133/tech-specs)
anchor the pad map and timing. The internal file layouts below come from
community research. No community implementation was executed or included.

| Reviewed snapshot and licence | Useful evidence and limits |
| --- | --- |
| [kmorrill/ep-series-sysex, 891a905](https://github.com/kmorrill/ep-series-sysex/tree/891a905c5faf8b5c7b0ae1bdfee260c21f7417eb) · MIT | Python file client, identity, TAR and before/after format experiments. The [project notes](https://github.com/kmorrill/ep-series-sysex/blob/891a905c5faf8b5c7b0ae1bdfee260c21f7417eb/docs/project-format.md) focus on 2.5.1. The [protocol notes](https://github.com/kmorrill/ep-series-sysex/blob/891a905c5faf8b5c7b0ae1bdfee260c21f7417eb/docs/sysex-protocol.md) report zero version bytes in some 2.5.x identity replies and stalled file sessions. |
| [trusch/ko2-io, 3d5622f](https://github.com/trusch/ko2-io/tree/3d5622f5f1629092e12a06b787933c831d055d3b) · MIT | Rust file client, project member handling and session exclusivity. Shares protocol provenance with the Python work. Agreement adds limited independent confidence. |
| [giers10/ep-133-project-export, aacd6bb](https://github.com/giers10/ep-133-project-export/tree/aacd6bbd81b56b451afdb270742997fd5f34cc64) · AGPL-3.0 | Browser TAR handling and DAW conversion. Its format notes include 27-byte pads and interpretations of sound parameters that differ from other reports. Reviewed for behaviour only. |
| [ZacharySBrown/ep133-ppak, 93f0f6b](https://github.com/ZacharySBrown/ep133-ppak/tree/93f0f6b1f6110701e6378e2702f39fd7e9a9d687) · MIT | Earlier 2.0.5 Sample Tool experiments, leading-slash ZIP paths, song data and template preservation. This research also informs the first project's container notes. |

None establishes compatibility with the owner's installed firmware. In
particular, native 26-byte pads and 27-byte export variants must remain
distinguishable. Reports disagree on several flags and control meanings.

## Read boundary

The file picker authorises one browser File. The inspector accepts a
single-volume ZIP up to 192 MiB, 2,048 entries and 256 MiB declared total.
It checks names, offsets, inflated lengths and CRC on reads. Project TAR
members use 512-byte blocks and verified header checksums. No filesystem
extraction. These are software limits. The reader permits only metadata
(64 KiB), a project (4 MiB) or a sound (64 MiB). Each session checks
slot ranges, permits one outstanding request, correlates the reply, and
closes on timeout, cancellation or a bad reply. The five-second deadline
covers asynchronous reads. It cannot interrupt synchronous parsing.

Community FILE implementations describe packed manufacturer messages,
correlated directory and metadata requests and chunked file retrieval.
No proprietary messages were sent. Any future live adapter needs a distinct
permission gesture, a confirmed device and firmware, closed Sample Tool,
stopped playback, exclusive tab ownership, no open transfer, bounded
response assembly and cancellation on route loss. A browser lock cannot
exclude another application. Stop on contention or uncertainty and
require a fresh session. Never issue a reset or write as a read retry.

## 5A · Native pattern feasibility

- The internal timeline uses 96 ticks per quarter, versus 24 MIDI clocks
  per quarter. For 4/4 a straight sixteenth takes 24 internal ticks.
  Studio's odd steps move by 24 × (swing − 50) / 50 ticks. Durations use
  the swung interval and gate percentage. The projection reports rounding
  and the risk of global swing being applied again.
- A group entry has a four-byte header followed by eight-byte records.
  The parser recognises pad indices, little-endian start and duration,
  pitch, velocity and a trailing flag. Pad ordinal 1 means top-left 7,
  ordinal 7 means 1. Pad root pitch and pad address serve different roles.
  Automation counts towards the tentative 255-record limit. Preserve
  unknown flags, settings, mixed records, order and padding.
- The projection uses captured root pitch where known. It flags missing
  assignments, mix differences, probabilistic or muted steps, mismatched
  loop length, tempo and meter. It cannot equate a Studio asset to a slot.
  Local pattern copies reject off-grid hits, collisions, per-note pitch
  changes and automation. Gate changes need review. Scene arrangements
  remain outside Studio.
  Validate a future compiler against real paired captures and small known
  edits before offering a native file. Preserve unknown bytes on no-op.
- The [performance guide](https://teenage.engineering/guides/ep-133/play-and-record)
  suggests a separate manual recording experiment. Under future explicit
  approval, use a backed-up disposable target, confirmed clock and pad
  map, and manual hardware record control. Compare captured notes, loop
  alignment and unplugged playback. Timing jitter, quantisation and
  probability choices can be baked into the take. This cannot reproduce
  sample assignments, mixer state or scenes. Studio Arm only records locally.

## 5B · Gate for both kinds of exchange

First validate a private official backup against the unit and establish
exact OS, device model, usable storage, occupied IDs, sample metadata,
channel count, rate, bit depth, duration and available capacity. The
[local WAV reader](samples.md) establishes no transfer compatibility.
Plan reversible conversions with audition and byte counts. Verify sample
read-back and pad assignments separately before batching kits.

Require a verified protocol, automatic recoverable backup and a tested
restore procedure, a confirmed disposable first project, explicit
destination selection, exact changes and losses, fresh state and conflict
checks, and separate target-specific user confirmation. On interruption
halt and reconcile from a new read. Verify changed and untouched data by
read-back, then test independent playback after unplugging. No slot is
presumed free. These gates apply before any persistent hardware operation.
