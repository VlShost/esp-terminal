# Device Studio
Current application: React + TypeScript + Vite at the repository root. The original CRA terminal is preserved in [legacy/](legacy/README.md); it is not part of the new build.

## Local development
Node.js 22.18 or later:
```sh
npm ci
npm test
npm run build
npm run dev
```
Open the localhost address in a Web Serial-compatible browser. Connect explicitly and select the port. Nothing is sent on connection. Quick commands send directly; hover for their actual payload and description. Unknown/modifying commands and raw mode require confirmation including the payload. In the composer put one command per line in Command block mode and press Send block or Ctrl+Enter; the entire native block is written together, using the selected line ending. Save as card creates a pinnable reusable block. Open Cheatsheet for editing, importing, exporting, pinning or inserting cards. Port settings expands only when requested.

## Terminal and device data
Text RX rows follow actual stream line endings (CR/LF/CRLF), not read-buffer boundaries. Unfinished text is visible and completed in place. The default clean view shows device text only; blank rows and probable command echoes are hidden. Disable Hide echo to see all nonempty RX lines, or enable Details for all RX/TX/INFO rows, optional time and raw Hex chunks. Echo detection matches recently transmitted block commands (2-second window); it is presentation-only and can be disabled. Export preserves both views, including raw chunks, timestamps, and TX write status, bounded to the last 4,000 entries each. The compact device/connection summary shows observed identity and network fields without issuing any commands automatically. The device configuration dialog displays currently observed fields, not a full device dump. It never sends commands automatically. The command library and imported TXT/JSON cards stay in the browser profile; export backups separately.

Observed identity is per session, never a permanent asset identity. Serial number classification is a suggestion only. Compatibility is a generic model/hardware/module/firmware matcher. Rules currently live in identity.ts, including the provisional open-ended R3 range. No firmware writes, automatic recovery, device registry, configuration writes/diffs, paced sequences or production UTrack integration in this milestone. Real firmware, identifiers and private endpoints are not included.

The GitHub Pages workflow builds the root Vite application and deploys only on main; v2-dev builds and tests without deployment.
