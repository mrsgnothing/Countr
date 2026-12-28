# Countr

Countr splits bills in the browser. Serve this directory over HTTPS or localhost. No runtime packages or build step are required.

## Calculation rules

Currency labels do not convert amounts. All supported currencies use two decimal places. Divide each item in cents, giving remaining cents to selected people in display order. Calculate VAT, service and tip independently on the subtotal, round each to cents and distribute by item share using largest remainders. Use zero for any included charge. Payments change balances, never the bill total.

## Test

With Node.js and Chrome installed, run these commands from the project root.

    npm ci --ignore-scripts
    node tests/browser.mjs

The test runs an isolated browser on a temporary loopback server. Set CHANNEL to msedge for Edge.

## Deployment checklist

- Publish index.html, styles.css, app.js, cloud.js, vendor/, sw.js, preview.png, fonts/ and _headers. Choose a commercial plan and dedicated origin. Update the Open Graph URLs for that origin.
- The HTML sets a baseline content policy. Configure the host to apply _headers or the equivalent HTTP rules and verify the deployed responses. Increment the cache version in sw.js whenever cached assets change and check offline reload after an online visit.
- Review repository access, two-factor authentication and main branch safeguards. Test deployment and rollback before accepting customers.
- Provide a private support address, operator identity, applicable privacy notice and terms after reviewing hosting logs, retention, target markets and name clearance. The in-app explanation is a product notice.
- Shared links are readable, editable snapshots. Limits are 30 people, 100 items, 80 UTF-16 units per name and 32,768 characters per URL. Some messaging apps may truncate shorter links. Existing drafts and links outside these limits cannot load. Reset erases only the local draft.
- Expiry, revocation and verified authorship require a different sharing design. Before enabling remote error reporting, exclude bill data, URL fragments and form values. No telemetry is enabled here.

## Private storage

The one-time setup in `database/countr.sql` is already applied to production. Use it only on a fresh Supabase database. It creates private bills and groups linked to Supabase Auth users. Clients supply title and payload. The database assigns ownership. Deleting an Auth user cascades to their records. Guest drafts stay local. Saving creates a private snapshot. Open a saved copy on any device and save again to keep edits. Refresh the list to pick up remote changes.

## Authentication

Set the Supabase Site URL to https://mrsgnothing.github.io/Countr/ and enable email sign-in. For other deployments, update home in cloud.js and register the exact HTTPS redirect URL. Set up custom SMTP for public delivery. Open verification and recovery links in the same browser that requested them. The bundled client uses PKCE and only the publishable key. Never ship server credentials. Use a dedicated origin for commercial deployment because browser storage is shared across the origin.

The browser tests intercept Supabase requests with synthetic responses. Verify signup and recovery using a real inbox after deployment. The bundled vendor/supabase.js is the unmodified dist/umd/supabase.js from the pinned @supabase/supabase-js package. Copy the UMD file and license after dependency upgrades.

Run the storage tests from the repository root with Node.js. They use disposable in-memory PostgreSQL with simulated Auth users and never connect to production.

    npm ci --ignore-scripts
    node tests/storage.mjs
