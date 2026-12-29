# Raga Hub verified release

The application candidate must descend from production source `5059f67b55536daf37120f3cae662d17a611a7b5`. The full legacy browser CI must pass before production. Staging and backup verification may run while that browser CI is being repaired, provided the other required CI checks pass. Production always requires all four CI checks. The release controller is maintained on main and checks out the candidate by full SHA. Main is never used as application source. The candidate is limited to the Hub presentation files and tests. The legacy parity fixture applies the existing live mixer policy before comparing against the Python calculation engine. The Event Sheet section tiles remain visible during navigation, and the browser acceptance fixture opens the sessions section before testing its controls. Existing data, APIs, permissions, calculations and migration files remain unchanged.

## Run from main

1. Run **Raga Hub verified release** with **stage** and the reviewed candidate SHA. This checks the production version, complete D1 migration histories and isolated staging bindings before deploying only to staging. It runs authenticated desktop and mobile navigation checks and publishes a receipt only after success.
2. Run **verify** with the same SHA and successful staging run ID. This verifies the receipt and current bindings, exports production D1, restores it in an isolated SQLite database, checks integrity and table counts, encrypts the archive, verifies decryption and uploads the encrypted backup. No production code is deployed in this mode.
3. A separately authorised production release uses **production**, the same SHA and staging run ID, and confirmation `DEPLOY_VERIFIED_RAGA`. The workflow repeats the backup and checks before deploying. The production environment may require approval according to repository settings.

## Configuration

Use the existing Cloudflare Actions secrets. Configure `RAGA_STAGE_USERNAME` and `RAGA_STAGE_PASSWORD` for a dedicated staging-only account with Sales and Takeaway access. Configure `RAGA_BACKUP_PASSPHRASE` with at least 32 random characters and keep an independent secure copy. These secrets must never be committed. The staging browser check reads existing screens and does not create records.

The encrypted backup artifact expires after seven days. Copy it and its checksum to approved secure storage before expiry. The archive includes the SQL export and a Time Travel bookmark. A successful restore check compares table inventory and row counts and runs SQLite integrity and foreign key checks. Active writes that change counts during export cause the gate to fail. An independent recovery review is still needed for R2 assets and secrets.

No migrations or seed operations are run. If the pinned production version or staging baseline changes, stop and review the new release ancestry and update the controller deliberately. If any check fails, investigate before retrying. Do not restore production automatically.
