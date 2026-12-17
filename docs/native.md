# Native pattern evidence

## P01 on the previously connected 2.6.1 unit

The [historical read](verification.md) found 126 BPM under the existing settings interpretation. Scene entries 1, 6 and 66 mapped to A–D indices 1/1/1/1, 22/4/6/6 and 66/66/66/66, with 4/4 fields and one song-order entry. A scene reference alone cannot establish that every referenced pattern has notes. Only the two pattern files below were observed. No original project TAR was retained.

| Member | Size | Observed prefix, hex | Structural test |
| --- | ---: | --- | --- |
| A22 | 88 | `01 01 0c 00 00 00` | (88 − 4) / 12 = 7 |
| B04 | 32 | `01 01 04 00 23 00` | (32 − 4) / 4 = 7 |

Both fit a hypothetical four-byte header and seven-byte records. Reading bytes 4–5 as little-endian yields 0 and 35. Neither value is established as a time. Bar count, event count, resolution, pad packing, pitch, velocity, duration and the significance of the first byte are unresolved for this layout. Never apply the older decoder by padding a byte. Tests use synthetic filler after the retained prefixes. No simulation can recover missing bytes.

A future **agreed offline backup** with these members and known playback would allow checking every boundary, comparing repeated hits and testing candidate time units against independently counted positions. Use the member browser to compare raw evidence with scene references. A single size match cannot qualify a decoder.

## Older layout, reproducible offline

The [public reference capture](https://github.com/ZacharySBrown/ep133-ppak/blob/93f0f6b1f6110701e6378e2702f39fd7e9a9d687/tests/fixtures/captures/reference_minimal.ppak) is attributed to an EP-133 by the publisher. The archive identifies OS 2.0.5, SKU TE032AS001 and a project backup. This is third-party evidence. The source unit and its playback were not independently witnessed.

Reviewed the [pattern anatomy](https://github.com/ZacharySBrown/ep133-ppak/blob/93f0f6b1f6110701e6378e2702f39fd7e9a9d687/docs/diagrams/06_pattern_anatomy.md), [project notes](https://github.com/kmorrill/ep-series-sysex/blob/891a905c5faf8b5c7b0ae1bdfee260c21f7417eb/docs/project-format.md) and [event tests](https://github.com/giers10/ep-133-project-export/blob/aacd6bbd81b56b451afdb270742997fd5f34cc64/tests/pattern-events.test.ts). Across ten additional [public project TARs](https://github.com/generalgroovy/ko/tree/ae8880eaa1a6efaae30bddd87561739f5fbfc4fa/daw_projects/device_library) all 319 pattern members began with zero. This survey only checked the marker. No private material or third-party audio is committed.

- Independent Python ZIP, TAR and little-endian struct reads agreed with Studio on 120 BPM, 48 pad records, 12 patterns, three scenes and the two examples below. Structural offsets are checked against the source bytes. Musical field meanings are community interpretations consistent with this example, outside an official format specification.
- The older header is marker 0, bars byte and a little-endian count word. Require exact member length of 4 + 8 × count. For each record read tick uint16, packed pad byte, pitch, velocity, duration uint16 and an unresolved final flag byte. A multiple of eight gives a zero-based pad position in display order. Other encodings cannot safely become notes. The group comes from the member name. A sixteenth spans 24 ticks assuming 96 per quarter in 4/4.
- The project settings float at offset 4 and scene references are decoded only for recognised member sizes. The original bytes, including unknown members, flags and unrecognised events, remain available while inspecting. Studio does not reserialize native members or infer device availability.

| Pattern | Bars | Pad and source | Steps from 1 | Velocity / pitch | Gate ticks | Flags, decimal |
| --- | ---: | --- | --- | --- | --- | --- |
| A01 | 2 | A dot, MIDI 36, p10, slot 700 | 1, 9, 17, 25 | 100 / 60 | 24, 29, 32, 29 | 0, 8, 16, 0 |
| B01 | 1 | B dot, MIDI 48, p10, slot 701 | 1, 9 | 100 / 60 | 29, 40 | 0, 0 |

Both patterns reprojected with zero missing or additional note tuples (time, pad, pitch, velocity and gate). A01 also opened in Chrome, displayed two hits on each bar, exported with its original stereo 44.1 kHz WAV and tick values, unpacked and rendered four seconds of stereo audio with signal at seconds 0, 1, 2 and 3. Independent inspection of the exported project confirmed the embedded WAV was byte-identical to the source. At 48 kHz, each tick is 250 frames here. Last nonzero frames were 5,999, 7,249, 7,999 and 7,249 relative to the four attacks, exactly matching the four gates. These checks cover note reconstruction. The local copy uses the original WAV at its root with a Studio gate. Unknown flags, hardware sound processing, scenes and device playback modes can affect the musical result.

## Repeat

Place the pinned reference under ignored `private/`. SHA-256 `b3dbd112e70184d87f876d0c0af3aa4c14c6e9d2b5c3daf88ddd3a79a453edb4`. Run `KO_NATIVE_ARCHIVE=private/reference/ZacharySBrown-3-reference_minimal.ppak npm run check`. No test fetches a file. The node check verifies the digest before comparing expected notes. The Chrome test uses a muted profile and rejects MIDI access.

Or open the file in **Device → P01**, select A1 (two bars), enable **Keep original note durations** and choose **Open pattern in Studio**. Save current work first. Use **Bar 2** to see steps 17 and 25. Shift-click to edit a local gate. See [archive workflow](backup-workflow.md) for conversion limits.
