# EP-133 USB interruption · 17 December 2026

**Live storage access remains suspended.** OS 2.6.1, software 2.6.1. This investigation is offline. The [verification log](verification.md) records the three completed probes, the subsequent application trials and the owner's observations. The normal display returned after ordinary power cycling. This does not establish integrity, continuing reliability or the cause.

## Reconstruction

Reviewed the earlier probe and trial logs, the checks in the quarantined browser build (SHA-256 `dedd43d96a655250a38fe590920c92ea0e67121ccae5b673eaac49386e89f677`) and the isolated parser. Session counts include identity and firmware. Request sizes below are calculated from that encoder. No raw bus trace, offending payload, exact reply size or numeric correlation ID was retained.

| Run | Last success and subsequent boundary |
| --- | --- |
| Final completed probe | Request 1,313 completed the pad cross-check. Node 3512, metadata page zero. P01 had yielded 57,856 bytes, exactly 113 TAR blocks. |
| First application trial | #703 succeeded. The ordering points to the last active D pad metadata, inferred from code. #704 opened P01 node 3000 at offset zero. The response failed the compound project-header check. No project data page followed. |
| Second trial | #25 succeeded, likely the last sound directory page. The route disappeared on #26, metadata for sound 1, page zero. macOS enumerated a new connection. The modified P01 predicate was never exercised. |
| Last contact | One six-byte universal identity inquiry, unexpected reply, no firmware or file inquiry. The owner saw changing characters. No stable error number or sequence was available for comparison with the [system guide](https://teenage.engineering/guides/ep-133/system). |

The open request used eight payload bytes, ten after 7-bit packing, twenty total with framing. Sound metadata used six, seven and seventeen respectively. A project **open** exchanges a descriptor before body pages. TAR block sizes say nothing about USB packet boundaries.

The first error was downstream of the envelope checks (EP prefix, reply class, matching transaction ID and command, success status), unpacking and parsing the seven fixed descriptor bytes plus a terminated UTF-8 name. The failed predicate required matching node, no remaining bytes, low flag bits equal to 6, positive size aligned to 512 bytes, within the remaining budget and at most 4 MiB. Any one could have failed. The earlier exploratory check tolerated 8–127 bytes and checked ID and size without all these conditions. Extra data is plausible. There is no evidence that accepting it would be correct.

The trial allowed 30 s for permission, 2.5 s for port opening, 1.8 s for identity or firmware, 3.5 s per file exchange, with overall guards of 180 s and 32,768 requests. Neither failure was logged as a timeout. Only one request could wait on the host. For #704 the reply had settled the wait before semantic rejection. At route loss there was at most one unsettled request, with no proof of receipt or completion at either endpoint. Cancellation invalidated host work and detached listeners. Both ports were asked to close with a bounded 1.5 s wait and the browser context was closed. Host cleanup gives no acknowledgement of device-side GET termination.

## Unknowns and containment

- No evidence of overlapping Studio requests or another client transmitting. Advisory process and browser locks, plus the owner's readiness check, cannot rule out independent clients or unsolicited USB traffic.
- A firmware-dependent descriptor, unfinished session, USB disruption and unexpected traffic remain hypotheses. Community observations on other firmware cannot explain this fault. The identity anomaly and the display are temporally associated only.
- No persistent write, restore, format, update or reset was issued. Do not retry or send a speculative cleanup command. The production build excludes the transport, inventory parser and lab.
- The test-only Replay accepts a synthetic responder, records request kind, ID, byte counts and envelope acceptance, and aborts pending work on cancellation, timeout or simulated disconnect. Stale IDs, bad framing, status and oversized replies fail closed. Late replies cannot restart work. Browser tests also cover cancellation during body paging. The quarantined simulation now distinguishes node, trailing bytes, length, flags, empty body, alignment and budget failures without logging content. Tests interrupt a sound metadata wait and a second project page after a valid first page. These are synthetic reproductions of failure classes. The original field is still unknown.

## Later checks, by agreement

1. Leave experimental access suspended. With USB disconnected and normal power available, check the normal display, controls and quiet playback of familiar sounds and an existing pattern. Keep recording and sampling off. Stop if the display changes unexpectedly, playback fails or the unit becomes unresponsive.
2. If the issue recurs, note the exact sequence or take a photo, record the power and USB situation and contact [Teenage Engineering support](https://support.teenage.engineering/hc/en-us/requests/new). Avoid further trials or recovery operations.
3. Only after stable operation and separate owner agreement, prefer an existing official backup. If a fresh backup is agreed, use the official tool alone and its backup operation only. Preserve originals privately. Close the tool before opening the local copy in Studio.
4. Compare archive metadata, assignments, scenes and familiar audio with owner expectations. Absence from an archive does not establish a free slot. Do not restore or overwrite anything. A successful backup does not lift the suspension or authorise recording.
