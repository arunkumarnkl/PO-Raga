# Deploy the Ragasaan PO four-step wizard PREVIEW

**Warning: This is a demonstration website, NOT the operational Ragasaan purchase-order application.** It uses synthetic example data and sample Word PO downloads. Do not create or send real supplier orders from the preview.

## One-time setup
1. In GitHub, open this repository's **Settings → Secrets and variables → Actions**.
2. Add a repository secret named **CLOUDFLARE_API_TOKEN**. Obtain a scoped Workers-edit deployment API token in your Cloudflare account; do not paste the token into GitHub files, issues, or chat.
3. Add a second repository secret named **CLOUDFLARE_ACCOUNT_ID** using the account ID shown in Cloudflare.
4. Open **Actions → Deploy Ragasaan PO Wizard PREVIEW to Cloudflare → Run workflow**. Select branch `main` and run.
5. Inspect the deployment output. If Cloudflare permits the Worker name, preview should be available at `https://ragasaan-po-wizard-preview.<your-workers-subdomain>.workers.dev`; the exact confirmed URL is displayed by Wrangler. This URL is **not** the existing Streamlit app URL.

## Deployment scope
- The workflow runs automated tests and JavaScript syntax checks BEFORE deployment.
- The static build includes ONLY `index.html`, `style.css`, and the four explicitly listed frontend ES modules.
- It does not deploy the root `database/` JSON files, any GitHub credentials, or server-side code.
- The Worker name is fixed to `ragasaan-po-wizard-preview` to avoid replacing production or Menu Studio.
- This workflow runs manually only. No automatic merge-trigger deployment.

## After deploying the preview
Full real-data calculation parity, authentication/RBAC, D1, images, pricing, and production Word documents remain outstanding. These must be implemented, tested, and separately approved before moving production off Streamlit.
