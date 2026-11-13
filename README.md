# Ragasaan Purchase Order Studio

This is the authenticated **Ragasaan PO** Cloudflare Workers app. It includes the four-step calculator, Recipe Book, Admin Studio, saved drafts, venue/contact lookups and supplier Word preview and export. It is not Menu Studio. The repository also retains the separate Streamlit app and preview workflows for compatibility. The Windows launcher in this guide starts the Cloudflare PO app.

## Open the app on Windows

1. Install [Node.js LTS](https://nodejs.org/en/download) (at least **22.12**). Use the installer with npm and PATH enabled.
2. Right-click this ZIP and select **Extract All**. Open the extracted folder and double-click **Start-PO-Windows.cmd**. The first run needs internet to install the pinned dependencies.
3. Leave the command window open. When it says **Ready**, go to **http://127.0.0.1:8787**.
4. On the first visit, copy the **One-time LOCAL Admin setup key** from the command window. Choose a username and a password of at least 14 characters. Create the administrator, then sign in with that username and password.

On macOS/Linux, or from a Windows terminal opened in the extracted folder, the equivalent is:

```sh
npm ci
npm run local
```

The launcher sets up the local database and imports the bundled masters on first run. Later launches keep your local accounts, edits and drafts. No Cloudflare login is needed for local use. Your live accounts and saved orders are not copied to your PC. Do not open `index.html` directly. Stop the local app with Ctrl+C in its terminal.

The bundle includes the available venue and contact records. A placeholder or missing value stays blank. Before exporting Word, save the draft in step 4, select a supplier with a complete address, and enter the delivery date, time, address and contact. Some bundled suppliers have no valid address. Update those in Admin Studio before using them. Word exports are based on the saved consolidated quantities and should be checked before issuing.

## Update an existing Cloudflare Worker

This deployment path reuses the live PO database and credentials. It does not use the retired root `worker.js`, `schema.sql`, or `seed.sql` from the old ZIP.

1. Identify the existing **PO** Worker and the D1 database its authenticated build uses. In D1, the correct database has tables such as `auth_users`, `po_master_snapshots` and `po_orders`. If the only tables are from the old API (such as `ingredients`), that is not the authenticated app database. Do not bind to a Menu Studio database.
2. Copy `wrangler.production.example.toml` to `wrangler.production.toml`. Set `name` to your existing Worker name, and replace both D1 placeholders with the exact PO database name and ID. Keep the binding named `DB`. The example uses the workers.dev address. Keep any custom routes or domains configured on your existing Worker.
3. Run these commands in the extracted folder, signed in to the Cloudflare account that owns the Worker:

   ```sh
   npm ci
   npm test
   npx wrangler login
   npm run db:migrate:cloud
   npm run deploy
   ```

4. Confirm `AUTH_RATE_SECRET` is set under **Worker → Settings → Variables and Secrets**. Reuse the existing secret if login already works. Existing D1 accounts and drafts are preserved. Open the deployed URL and confirm sign-in, venue/contact lookups, draft history and a test Word download. The setup form should not appear on a database with an existing administrator.

Do **not** run the master seed command against an existing PO database. The ZIP has only the bundled master snapshot, not a backup of your live D1.

## Create a new Cloudflare installation

Use the same steps with a new PO Worker and new empty D1 database. After `npm run db:migrate:cloud` and before `npm run deploy`, import the master data:

```sh
npm run db:seed:cloud -- --new-database
```

After deploying, add these two separate Worker secrets in Cloudflare before opening the app:

- `AUTH_RATE_SECRET` for login rate limiting.
- `ADMIN_SETUP_KEY` for one-time first Admin setup. Remove it after creating the first administrator.

Generate each value separately with:

```sh
node -e "console.log(require('node:crypto').randomBytes(36).toString('base64url'))"
```

Use the setup key in the browser to create your first administrator. There is no default password. Keep both secrets out of GitHub and the ZIP.

## If you keep the code in GitHub

Keep this repository **private** because `database/` contains internal master data. Do not publish it as GitHub Pages or upload the whole folder as public assets. The Cloudflare Worker serves only the files in `web-migration/live/public/`. The repository keeps the legacy Streamlit fallback and existing GitHub Actions. The old root API-only Worker and its SQL are retired.

For Cloudflare Git builds, point the project at the repository root. Set the build command to `npm run build` and the deploy command to `npm run deploy`. This requires the configured production TOML at build time. If committing that configuration to your private repo, adjust the ignore rule for that file and include only the Worker name and binding details, never secret values. Apply migrations separately before the first Git deployment that needs them. For CLI deployments, leave the production config ignored and local.

## What each part is for

| File or folder | Purpose |
| --- | --- |
| `web-migration/live/` | Worker, browser UI, migrations, build/import scripts and regression tests |
| `database/` | Private master JSON for first-run setup and new databases |
| `package.json` and `package-lock.json` | Commands and reproducible dependency installation |
| `wrangler.toml` | Local Wrangler configuration only |
| `wrangler.production.example.toml` | Template for the real Cloudflare Worker and D1 binding |
| `scripts/` | Local startup and new-database import |
| `Start-PO-Windows.cmd` | Optional double-click launcher for Windows only |
| `README.md` | Instructions only. Not needed by the running app. |

Generated `node_modules/`, `.wrangler/`, `.dev.vars` and embedded UI output are excluded from the ZIP. Do not upload generated local credentials or state to GitHub.

## Troubleshooting

- **The browser can't connect** — leave the command window open, wait for **Ready**, then use the address printed by the launcher. Check the console for an installation error or another process using port 8787.
- **Secure database is not connected / missing its tables** — confirm the `DB` binding and that the five PO migrations were applied to that database.
- **Purchase-order master is missing or incomplete** — check which D1 database the Worker is using. A new database needs the master import. An existing database should be repaired or restored from its own current master backup, not overwritten with the bundled data.
- **Login rate limiting is not configured** — set `AUTH_RATE_SECRET` on the Cloudflare Worker. Local startup generates it automatically.
- **A supplier isn't selectable for Word export** — update its address in the Vendor master and reopen the draft.
