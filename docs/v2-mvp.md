# Terminal v2 — MVP requirements

Status: initial working specification; implementation and hardware verification pending.

## Scope

A standalone browser-based engineering terminal, replacing routine CuteCom workflows and a collection of text files. Design for later integration into Tech UTrack without depending on it now.

Architecture direction: React + TypeScript + Vite, with separate serial transport, command/profile storage, scenario execution, log parsing and UI. Retain Web Serial as the transport, not the old monolithic class. Standalone mode uses local storage and export/import; a future integration can use an explicit UTrack adapter.

### Required workspace
- Connect/disconnect, port and serial settings, connection status.
- Unmodified RX/TX log with clear, scroll control, export and optional timestamps.
- Manual single command, raw text, and block input; configurable endings.
- Editable/groupable quick-command buttons that send saved commands or multiline blocks.
- Searchable Cheatsheet: syntax, description, arguments, model, HW/FW compatibility, examples, response, warnings. Insert/copy/send or add to a button. Unknown compatibility remains unknown.
- Local profiles and import/export. Preserve manual terminal access when no device is recognized.
- Live device information parsed from received logs without depending on a UTrack backend.
- Optional paced sequences with configurable delay/timeout/expected response and cancellation. Never auto-retry destructive commands or automatically send commands on connection.

## Observed workflow: R2, R3, MPI-102

The supplied user command lists are plain text. Blank lines separate blocks; consecutive command lines are pasted and sent together in CuteCom. A block may contain commands separated by semicolons on a single line. Lines starting with // are human notes, including compatibility conditions and warnings; the user does not transmit them.

Import:
- Preserve source blocks, order, exact syntax and case, leading zeroes in parameter numbers, and comments as metadata.
- Normalize line separators only at the construction of the transmitted payload, according to the chosen serial settings.
- In normal command/block modes exclude full-line comments and blank lines that delimit blocks; do not strip arbitrary inline text.
- Preserve a semicolon within a command line; do not automatically split it.
- A comment-only block is a note, not an executable command.
- One multiline block is normally transmitted together, without artificial delays or acknowledgement gating. Paced/response-driven sequences are a separate mode.
- Allow preview of the actual payload before sending. Flag reset, erase, firmware update, identifier changes and other sensitive operations for explicit confirmation. Do not infer that a block applies to every firmware of a model.
- Preserve duplicates and variant blocks on import; do not silently merge different values.
- Some legacy comments contain replacement characters; retain them and flag that they need manual correction.

Raw mode is an explicit exact-data mode: it must not silently modify user-provided bytes. Do not use it as the default for a commented command list.

## Verified configuration for the observed R3 session

Source: user-provided CuteCom screenshot and terminal transcript.

| Setting | Value |
| --- | --- |
| Host device (example) | /dev/ttyUSB0 |
| Baud | 115200 |
| Data bits | 8 |
| Parity | None |
| Stop bits | 1 |
| Flow control | None |
| Mode | Read/write |
| Command ending | CR (0x0D) |
| Character delay | 0 ms |
| Auto reconnect in CuteCom | Enabled |

Treat CR as the default for this profile, not CR+LF. Browser port selection is permission-based; do not assume the OS path is exposed directly by Web Serial. Actual wire framing and encoding still require raw-byte capture.

## Observed R3 output

Examples below are illustrative format-preserving pseudodata with fake identifiers and version/date values. No actual customer data, SIM identifiers, endpoints or credentials are included.

```text
*** Terminal power on
*** Model: "uTrack R3", HW: 1.1, SW: 1.3.000000.00:00:00
*** IMEI: 000000000000000, SN: 00001
*** System power: 4081mV(85%), time: 04/01/01,01:02:16
*** Heap total: 131072, count: 0, max: 0, used: 168, free: 130904
01:02:17 SYS: GSM reg status: SEARCH
01:02:17 SYS: GPRS reg status: SEARCH
01:02:17 MAIN: main power supply: 12.0V
01:02:17 MAIN: ignition off
01:02:18 MAIN: sim card CCID: 00000000000000000000
01:02:18 MAIN: sim card PIN state: READY
01:02:22 SYS: GSM reg status: DENIED
01:02:22 SYS: GPRS reg status: DENIED
Model:uTrack R3, SN:1, IMEI:000000000000000, HW:1.1, SW:1.3.000000
Link:0, GPRS:0, IP:0.0.0.0, GSM:24, Roaming:0
DIN:1, DOUT:0, AIN:0, PSV:12058, VBAT:3432
GPS:0, JAM:0, SV:14, SR:14, SU:0, SL:36, Lat:0.00000, Lng:0.00000, Alt:0, Spd:0, Dir:0, Time:28/03/10,04:01:48
```

This session produced startup output, timestamped debug events and plain responses to a block containing getver, getstatus, getio, getgps. CuteCom displayed the entered block as concatenated text; this does not prove that there were no command separators on the wire.

### Parser requirements
- Process a continuous byte stream; handle messages split across read chunks, multiple lines in one chunk, CR/LF/CRLF, and unsolicited debug output interleaved with responses.
- Retain raw bytes for optional hex diagnostics; do not assume all bytes are valid UTF-8. An escaped/non-ASCII byte was visible in the supplied transcript. Avoid injecting untrusted text as HTML.
- Recognize startup and command-response formats separately. Capture model, HW, SW and optionally build time, IMEI and SN (strings). Retain zero-padded serial text; a later unpadded form must not overwrite it blindly. Do not use IMEI/SN as the UTrack internal primary key.
- Capture battery/system voltage and percentage in startup output; capture PSV and VBAT in getio separately, with distinct sources and sample times. Do not assume they represent the same measurement as startup System power.
- Capture registration state, SIM PIN state, ICCID, link/GPRS/IP, GSM value, roaming, DIN/DOUT/AIN, GPS fields, heap and optional device time. Preserve undocumented field names/values; do not assume meanings for GSM, SV, SR, SU, SL, JAM or bit fields before confirming.
- Distinguish device-reported time from local receive timestamp. Device time can be invalid at boot; do not treat it as an authoritative wall clock.
- Display unknown fields as unknown, not zero or success. Keep last-observed value/source/time and clear stale identity on new port/session or device reboot as appropriate. Update information without requiring a manual query.
- Keep terminal evidence accessible and parsing non-blocking; malformed/unknown lines must not break reading.
- Log handling and profile import are local by default. No raw user logs, actual device identifiers, server settings, PINs or passwords committed to this public repository or uploaded automatically.

## Future UTrack integration

Expose structured device observations and configuration-session results independently of the UI. Future UTrack can resolve an internal equipment UUID from authorized identifiers, show profiles and write verified operation history through its own API. Do not silently write records or claim successful configuration solely because bytes were transmitted.

## Open questions / hardware verification
- Capture exact sent/received bytes, inter-command separators, and device response boundaries.
- Confirm encoding and meanings/units of undocumented fields; collect R2 and MPI-102 logs and other HW/FW versions.
- Verify which quick actions are safe read-only, which mutate state, and which require explicit restrictions.
- Decide whether profile selection is manual, automatic suggestion, or a confirmed switch on recognition.
- Verify reconnect behavior, RTS/DTR behavior and serial permissions on supported browsers and Linux machines.
