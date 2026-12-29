"""Fail closed on unexpected production bindings, deployment or migrations."""
import json
import os
import pathlib
import sys
import tomllib
import urllib.request

ROOT = pathlib.Path(os.environ["RUNNER_TEMP"]) / "hub-release"
DB = "ba8051c4-259d-4c0c-aacd-cfc596653bef"
WORKER = "ragasaan-po-live"
EXPECTED = {"20261229_hub_register.sql", "20261229b_hub_workflows.sql"}
CONFIG = pathlib.Path("wrangler.production.example.toml")


def check(ok, message):
    if not ok:
        raise SystemExit(message)


def api(path):
    account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
    token = os.environ["CLOUDFLARE_API_TOKEN"]
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/{WORKER}/{path}",
        headers={"Authorization": f"Bearer {token}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            data = json.load(response)
        check(data.get("success"), "Cloudflare API request failed.")
        return data["result"]
    except Exception:
        raise SystemExit("Cloudflare API request failed. Check token permissions.") from None


def snapshot():
    config = tomllib.loads(CONFIG.read_text())
    check(config["name"] == WORKER and config["d1_databases"][0]["database_id"] == DB,
          "Repository production configuration changed.")
    bindings = api("settings")["bindings"]
    by_name = {b["name"]: b for b in bindings}
    check(len(by_name) == len(bindings), "Duplicate binding names.")
    db = by_name.get("DB", {})
    check(db.get("type") == "d1" and (db.get("id") or db.get("database_id")) == DB,
          "Live D1 binding does not match the approved database.")
    r2 = by_name.get("EVENT_LOGOS", {})
    check(r2.get("type") == "r2_bucket" and r2.get("bucket_name") == config["r2_buckets"][0]["bucket_name"],
          "Live R2 binding does not match the approved bucket.")
    check(by_name.get("MENU_DESIGN_AI", {}).get("type") == "ai", "Live AI binding differs.")
    allowed = {"DB", "EVENT_LOGOS", "MENU_DESIGN_AI", "ASSETS"}
    for b in bindings:
        check(b["name"] in allowed or b["type"] in {"plain_text", "json", "secret_text"},
              "Unexpected live binding. Review configuration before release.")
    secrets = sorted(b["name"] for b in bindings if b["type"] == "secret_text")
    check("AUTH_RATE_SECRET" in secrets, "Required live authentication secret is missing.")
    for name, value in config["vars"].items():
        check(by_name.get(name, {}).get("text") == value, "A production variable differs from the template.")
    deployments = api("deployments").get("deployments", [])
    check(bool(deployments) and bool(deployments[0].get("id")), "Cannot identify current deployment.")
    return {"deployment": deployments[0]["id"], "versions": deployments[0].get("versions", []), "secrets": secrets}


mode = sys.argv[1]
if mode in {"capture", "unchanged", "deployed"}:
    current = snapshot()
    file = ROOT / "baseline.json"
    if mode == "capture":
        file.write_text(json.dumps(current))
        print("Production bindings and deployment verified.")
    else:
        baseline = json.loads(file.read_text())
        check(current["secrets"] == baseline["secrets"], "Worker secret names changed.")
        if mode == "unchanged":
            check(current["deployment"] == baseline["deployment"], "Production deployment changed; stopping.")
        else:
            check(current["deployment"] != baseline["deployment"], "New deployment not detected.")
        print("Deployment guard passed.")
elif mode == "migrations":
    data = json.loads((ROOT / "migrations.json").read_text())
    check(isinstance(data, list) and data[0].get("success") is True, "Cannot read migration history.")
    applied = {r["name"] for r in data[0]["results"]}
    files = {p.name for p in pathlib.Path("web-migration/live/migrations").glob("*.sql")}
    check(EXPECTED <= files, "Approved Hub migration files are missing.")
    pending = files - applied
    check(pending in (EXPECTED, set()), "Unexpected or partially applied migrations. Review D1 history manually.")
    (ROOT / "migration-state").write_text("pending" if pending else "applied")
    print("Only the approved Hub migrations are pending, or both are already applied.")
else:
    raise SystemExit("Unknown guard mode.")
