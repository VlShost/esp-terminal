# Device Studio v2 — first implementation
Run on a local workstation (Node 22.18+):
```sh
cd v2
npm ci
npm test
npm run build
npm run dev
```
Open the localhost address in Chrome/Chromium. Web Serial is not available in Firefox; use a supported browser and OS serial permissions. Connect explicitly, select the port, and check the serial settings. Nothing is sent on connect. Quick actions insert into the composer; review the preview and press Send. Unknown/modifying commands and raw mode require confirmation. Imported TXT preserves separate blocks and notes; JSON cards are validated; data stays in this browser profile. Export backups separately. The log is bounded to 4,000 chunks; export before clearing. Raw mode means exact UTF-8 text (not arbitrary binary input). 

Observed identity is per session, never a permanent asset identity. Serial-number classification is a suggestion only; compatibility is a generic model/hardware/module/firmware matcher. Rule data currently lives in identity.ts, including the provisional open-ended R3 range; replace it with editable catalog data when integrating. No firmware writes, automatic recovery, device registry, paced sequences, configuration diffs, or production UTrack integration in this milestone. No real device logs, firmware, credentials or private endpoints are shipped. Hardware behavior still requires bench testing.
