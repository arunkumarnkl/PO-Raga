# Original Menu Studio frontend — exact source snapshot
Source: arunkumarnkl/Menustudio `main` at commit `63943faf6744b8e7794340fe5209d193d63a1183`.
Contains all **25** original browser build assets from `scripts/build-menustudio.mjs`, including the original 423 KB HTML application, CSS/JS modules, image/logo, menu theme gallery, and public master JSON. Preserve Git-blob SHA matches in `SOURCE_MANIFEST.json`. These files are **unmodified**.

**Not deployed, not served by PO-Raga, and not merged into a shared login yet.** They are intentionally placed outside `web-migration/live/public` so the local/production Worker build cannot accidentally expose a partly integrated Menu Studio.

The actual Menu Studio authentication, permissions, event and client approvals depend on its separate `ragasaan-security-api` Cloudflare Worker and `ragasaan-menu-db` D1; `security-app.js` hardcodes that Security API. Merely copying browser assets will not give them the PO-Raga session, nor reliably work from the PO-Raga origin because the Security API has origin controls. Never deploy the security reference Worker from the source repository over the current API.

**Migration order:** keep original working; build isolated full-designer UI under unified session; adapt source authentication and data APIs through PO-Raga permission enforcement; map source event IDs to Planning events with approved reconciliation; migrate canonical master and client data safely; validate all seven print formats, A4 dietary summary, Basic/Pro, PDF, and original design parity; only then retire the legacy link. No client tokens/credentials in this snapshot. Original remote D1 remains untouched.

See `docs/MENU_STUDIO_FULL_INTEGRATION.md`.
