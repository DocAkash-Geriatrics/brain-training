# Deployment (do not run without approval)

Production today: `main` branch → GitHub Pages → version 9. **Nothing in this branch changes production.**

## Before deploying v10
1. Clinical review items signed off (CLINICIAN_REVIEW.md); Hindi strings reviewed.
2. Create a **new** Google Sheet and Apps Script project from `docs/backend/Code.gs`; set Script Property `ORGANISER_KEY`; deploy as a web app (execute as me, access: anyone). Test with synthetic codes only.
3. In `src/core/config.js` set `BACKEND.mode = 'appsscript'` and `appsScriptUrl` to the new deployment URL. Keep `?dev=1` for the mock.
4. Run unit and e2e tests against a local server with the new endpoint in a staging copy.
5. Merge `version-10-redesign` into `main` only after approval. v9 stays available at `legacy/v9/index.html` and in Git history for rollback (`git revert` the merge).

## Hosting note
GitHub Pages' terms do not allow commercial or SaaS use. Before charging subscriptions, move to Cloudflare Pages or Netlify (both deploy straight from this repository) on your own domain. Moving domain later loses on-device progress for existing users (browser storage is per site), so connect the domain before inviting participants.
