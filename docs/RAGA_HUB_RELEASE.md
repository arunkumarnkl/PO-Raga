# Deploy Raga Hub

The **Deploy Raga Hub** GitHub Actions workflow is manual. Merging this workflow does not deploy anything.

## Before running

1. In the repository, open Settings → Secrets and variables → Actions. The workflow uses the existing `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` secrets. The token needs access to the existing Worker, D1 and the resources required by Wrangler to deploy.
2. Add a repository or protected environment secret named `RAGA_BACKUP_PASSPHRASE`. Generate a strong random passphrase of at least 32 characters and retain a secure independent copy. It encrypts the D1 recovery archive. GitHub does not reveal saved secret values.
3. Verify staging acceptance, existing production R2 access and asset recovery, and the live Worker configuration. The workflow does not back up R2 or recover secrets. Do not select staging verified until these checks are complete.

## Run

Open Actions → **Deploy Raga Hub** → **Run workflow** on `main`.

- Choose **validate** for checks only. It runs tests, verifies live bindings and migration history, and performs a deployment dry run.
- For a release, choose **deploy**, tick **staging verified**, and enter `DEPLOY_RAGA_HUB`.

The release creates a D1 Time Travel bookmark and encrypted SQL export, verifies decryption, uploads the encrypted recovery package for seven days, then applies only the two expected pending Hub migrations. It checks the live deployment has not changed before deploying the existing Worker. Unexpected bindings, migration history or missing credentials stop the release.

Download the encrypted recovery package to approved secure storage before expiry. Keep the passphrase separately. It contains sensitive data after decryption. Never commit it or the decrypted SQL. Decrypt with `gpg --decrypt backup.tar.gpg > backup.tar` on a trusted machine.

## After release

The workflow checks the public Hub asset and unauthenticated API protection. A staff member must also verify sign-in, existing records, menus, calculations, client access and the new Hub flows. The workflow does not perform authenticated acceptance tests.

If migration or deployment fails, inspect the Cloudflare deployment and D1 migration history before retrying. A failed migration may leave earlier migrations applied. The workflow never automatically restores D1 or rolls back the Worker. Use the recorded previous version and bookmark with the existing release runbook. Restoring D1 can discard subsequent writes and requires a separate recovery decision.
