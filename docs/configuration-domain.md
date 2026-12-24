# Command and configuration domain

Status: working design following the user discussion of 2026-12-24. Command cards, device-specific configuration views, reusable configuration sets and handling configuration loss are requested directions. Entity names and storage model below are proposals; exact protocol mappings and hardware behavior require verification.

## Separate reusable knowledge from operations

The terminal is a standalone application first; later Tech UTrack can store these records centrally using its existing domain principles. Use stable internal IDs, references and explicit versions. Do not conflate a command card with a physical equipment card or use protocol parameter numbers as global database primary keys.

| Proposed entity | Responsibility |
| --- | --- |
| Device type/model | R2, R3, MPI-102 and others; hardware revision and firmware applicability are separate dimensions |
| Command definition | Human-readable intent, description, category, notes, typed arguments, risk classification, response expectations |
| Command variant | Exact on-wire command or block, line ending, applicable model/HW/FW, response parser and transport behavior |
| Parameter definition | Stable semantic identity, meaning, data type, units, validation, read/write command mappings by compatible device/firmware |
| Device configuration schema | Available parameter definitions, UI groups/order, read plan, dependency constraints, write/reboot/reconnect requirements and coverage |
| Configuration profile | Named reusable, versioned desired values and optional condition/variable bindings; only explicitly included parameters are managed |
| Device identity record | Local optional registry now / UTrack equipment UUID later; observed identifiers, known identity, model/revision, linked desired configuration |
| Configuration snapshot | Actual observed values, per-field timestamp and read status, originating device/session, schema version, raw-evidence reference where retained |
| Configuration operation | Intent, before/after, requested and actually verified changes, status, provenance and warnings |
| Quick-action layout | References to command cards or configured scenarios, order, display label/group; not a duplicate command database |

A semantic command may have more than one variant. Exact equivalence across device versions must be established rather than inferred from similar syntax. A button, Cheatsheet entry and configuration editor should reuse the same verified definitions. Imported legacy blocks retain their source notes and can become draft cards/scenarios; do not silently merge alternate values or declare them compatible.

## Command cards and response processing

A card may describe a single command, an intentional native multiline block, or a paced scenario. Store the transport mode explicitly. Preserve protocol syntax (including case, leading zeroes and semicolons); human comment lines are metadata, not transmitted.

A quick action can capture typed output (e.g. identity/status), update the live device observation model, report a protocol failure, show a textual result, or produce no structured data. Each variant defines its own response matching and interpretation, including timeouts or expected field extraction where verified. Continue displaying all raw RX/TX in the log. Asynchronous debug messages may interleave; do not classify the next received line as the response by default. Serialize conflicting commands, handle partial/batched responses and retain uncertain outcomes. Do not execute arbitrary imported JavaScript or other code as response handlers; use built-in/validated declarative parsers initially.

## Configuration workspace

Provide schema-driven, model-specific configuration views rather than independent hard-coded copies of the same UI.

1. Select or identify equipment model/HW/FW (confirm ambiguous matches).
2. Select a compatible desired profile or create/edit a reusable parameter list.
3. Read supported values with a declared read plan.
4. Show a side-by-side comparison of actual, desired and pending value. Distinguish matched, changed, different-from-profile, unmanaged, unread/unsupported, invalid and unknown.
5. Preview an explicit write plan, including exact commands, per-device values and required side effects.
6. Apply confirmed changes; re-read and verify where possible. A successful send or generic acknowledgement alone is not proof of persistence.
7. Report verified, failed, partial and unverified outcomes separately. Keep pre/post snapshots and allow an authorized operator to decide next actions.

Two levels can evolve independently:
- **Manual / saved parameter list:** operator creates an editable set of known parameters and command variants, remembers desired values and transmits them as a deliberate block or scenario. Useful before complete model documentation exists.
- **Read configuration:** use a documented bulk dump if supported; otherwise use the known parameter catalog and model-specific reads. Mark read coverage and unknown entries honestly. A read of the entire known catalog is not necessarily a full device configuration. Do not probe unknown parameter numbers indiscriminately.

Store profile values separately from parameter definitions; editing a single device's observed/pending value must not silently alter the shared profile. Allow saving a new profile from explicitly selected values, excluding individual identifiers and secrets by default. Types, valid ranges, units and dependencies must be verified per compatible firmware. Treat network settings, baud changes, reboot/save operations and other disruptive changes as deliberate, ordered steps. Avoid automatic destructive retries; allow cancellation and preserve partial results. Do not promise rollback if connectivity or write semantics make it impossible.

## Configuration loss / recovery

User reports that certain tracker failures reset configuration, including serial number, server port and other settings, while IMEI remains present. Cause, affected revisions, exact reset signature and whether IMEI is unique/stable on every relevant device remain unverified.

Treat identity and configuration independently:
- Read device identity (IMEI, serial, model/HW/FW) and relevant parameters.
- IMEI can be used as a candidate lookup key for a previous local record or future UTrack equipment card; it is not the permanent database primary key. Do not create a new physical asset solely because serial number differs or disappears.
- Compare reported identifiers and configuration with known record/profile; surface suspected configuration loss, not a definitive diagnosis without supporting evidence. A mismatch can also be intentional, stale or caused by a different device.
- Missing/ambiguous identifiers, multiple matching records, incompatible hardware/firmware or conflicting identity must require human resolution. Preserve observed and expected values separately; never overwrite either silently.
- In standalone mode an optional local registry or explicitly supplied expected identity/profile can support recovery. Without a baseline, show observed values and let the operator select/enter the expected values; do not invent a serial number or infer one from IMEI.
- Recovery offers a reviewed write plan restoring only selected compatible values. Device-specific identifiers need explicit confirmation; do not copy an identifier from a generic template. Preserve IMEI when it already identifies the device; do not automatically rewrite it, even if the source command lists contain such commands. Re-read and verify individual settings including identity and server port, including after any required reboot.
- Future UTrack integration should relate the verified recovery operation and pre/post snapshots to the original equipment UUID instead of replacing the equipment card. Do not store actual company identifiers, private addresses, credentials or logs in this public source repository.

## Proposed delivery order

1. Keep the existing terminal MVP; implement reusable command cards and build manual configuration profiles from known commands.
2. Add model-specific parameter schemas and editable actual/desired diff with honest read coverage.
3. Add verified write plans and snapshots, device identification and local recovery flow.
4. Add broader parameter catalogs and central UTrack adapters when the backend exists.

## Open protocol questions

- For R2/R3/MPI-102, what command reads all parameters, if any? Is it a dump or only a catalog? What are output boundaries and failure formats?
- Which per-model parameter IDs map to serial number, server address/port and other values involved in reported reset? Obtain read/write examples without executing destructive tests.
- Which settings survive a failure, and what exact defaults are observed in a real reset case? Is the serial number reset to a fixed default or an empty value?
- Which parameter definitions, ranges, typed values, write/save/reboot semantics and hardware/firmware differences are documented?
- Should standalone mode maintain a remembered local device registry, or only profiles plus operator-supplied expected identity until integrated with Tech UTrack? This remains a design decision.
