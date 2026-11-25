# Menu Studio security and regression source — REFERENCE ONLY

These 13 files are verbatim copies of the Menu Studio repository reference security Worker, historical SQL migrations, browser regression tests and static build script from commit `63943faf6744b8e7794340fe5209d193d63a1183`.

**WARNING:** `security/review-only-security-worker.js` explicitly says review-only and is NOT known to match the currently running `ragasaan-security-api` Worker. Do **not** deploy it, replay its migrations, publish secrets or use it to replace the live Menu Studio backend. It is provided to implement a compatibility adapter and test against a separate local D1. The scripts are reference copies and assume their original repository layout; adapt before running from PO-Raga.

The original frontend is separately preserved in the parent directory as 25 immutable source assets, with Git blob SHA checks in `SOURCE_MANIFEST.json`. PO-Raga's currently running Designer remains an archive view pending secure feature-parity integration.
