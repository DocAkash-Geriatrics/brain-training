# Backend contract for Phase 2 (for a future secure clinic server)

In development, everything runs against the **mock** backends inside the browser:
- `bts10:mockdb` for device plans and events
- `bts10:clinicdb` for clinical records

The production Google Apps Script adapter is unchanged and has **not** been extended for Phase 2. Before any real patient data is used, a secure server must implement the interface below, and it must be reviewed independently for security, privacy and regulatory requirements. No regulatory compliance is claimed.

## Separation
1. **Clinical records** (assessments, profiles, plans, approvals, schedules, reviews) are stored on the clinic side and are visible only to authorised clinicians.
2. **Device plans** are derived from the approved programme only (`devicePlan(pid)` in `src/clinic/extensions.js`). They contain no assessment values or labels.
3. **Device events** are linked to a clinic participant through the access code only.

## Clinic store interface (`src/clinical/clinic-store.js`; the server must provide the same semantics)

| Operation | Semantics |
|---|---|
| `createParticipant({pseudonym, synthetic})` | Returns a new `pid`. Pseudonyms are unique and must follow `^[A-Za-z0-9-]{3,20}$` (no names). |
| `append(pid, list, kind, data, {algorithmVersion, supersedes, provenance})` | **Append-only.** Assigns id, ts, version (previous + 1 when superseding), schema, appVersion. Records are immutable. |
| `list(pid, list)` / `latest(pid, list, predicate)` | Read records in insertion order. |
| `participants()` / `participant(pid)` | Participant index. |
| `setting(k)` / `setSetting(k, v)` | Clinic settings (report formats, templates). |

Lists: profiles, status, assessments, cognitiveProfiles, suggestions, approvals, programmes, reviews, flags, durationTransitions, goals, resolutions, codes, discontinuations, schedules, pauses.

## Device-facing endpoints (existing v10 protocol, extended payloads)

| Request | Body | Response |
|---|---|---|
| lookup code | `code` | `{ok, plan}`. The plan includes `programme.config`, `minutes`, `scheduleVersion`, `pauses`, `discontinuedOn` |
| send events | `{type:'v10events', pid, events[], profile}` | `{ok}`. Server must de-duplicate by `eid` (the client also de-duplicates) |
| clinician save plan | `{type:'plan', key, plan, isNew}` | `{ok, code}`. Resending the same code updates the device plan (schedule changes, pauses) |
| clinician load | `?key=` | `{ok, plans, participants, events}` |

## Requirements for the real server
- Authentication per clinician; audit log of every read and write; no shared organiser key in public code.
- Encryption in transit and at rest; data residency appropriate for India (DPDP Act 2023) to be confirmed by the owner.
- **No original PDF storage by default.** Only verified values, the report format and a text fingerprint are stored.
- **No third-party AI services** for reports.
- Event idempotency by `eid`; server-side `localDate` is never recomputed (the device's value is authoritative for day grouping).
- Versioned algorithms: store `algorithmVersion` with each derived record; never overwrite earlier versions.
- Backups and a documented deletion and withdrawal procedure.

## 10.5 — capabilities that require a future production backend
- **Event de-duplication by `eid`** at the server. Ledger days use deterministic ids (`rx|<clinic pid>|<date>`), so two devices, or one device after storage loss, can send the same day; the server must keep the first.
- **Device history on code lookup** (`deviceState`): applied participant duration decisions (`from`, `minutes`, `scheduleVersion`), the review history and the last reviewed week, derived from earlier events for that code. The development mock does this from its local store.
- **Versioned timeline in the device plan** (`programme.timeline`). The server must store every schedule, programme, pause and duration version with its effective date and never edit them.
- **Cross-device merge.** The clinician dashboard groups events of all devices registered with a code.
- **Reference date.** In production "today" is the participant-local date; the development reference-date setting must not exist in production builds.
- **Not available in this release:** server-side recomputation of the ledger; detection of conflicting simultaneous use on two devices; recovery of same-day readiness/shorter choices after storage loss (they remain in events only).
