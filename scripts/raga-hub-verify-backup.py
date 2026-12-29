import hashlib
import json
import sqlite3
import sys
from pathlib import Path

sql_file, snapshot_file = map(Path, sys.argv[1:3])
snapshot = json.loads(snapshot_file.read_text())
db = sqlite3.connect(":memory:")
try:
    db.executescript(sql_file.read_text(encoding="utf-8"))
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise ValueError("SQLite integrity check failed")
    if db.execute("PRAGMA foreign_key_check").fetchone() is not None:
        raise ValueError("Foreign key check failed")
    tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'") if not r[0].startswith(("sqlite_", "_cf_"))}
    if tables != set(snapshot["counts"]):
        raise ValueError("Export table inventory differs")
    for table in tables:
        quoted = '"' + table.replace('"', '""') + '"'
        count = db.execute("SELECT COUNT(*) FROM " + quoted).fetchone()[0]
        if count != snapshot["counts"][table]:
            raise ValueError("Export row count differs for a table")
finally:
    db.close()
print("Restored SQL passed integrity, foreign key and table row-count checks.")
