#!/usr/bin/env python3
"""Block private portfolio data from entering this (public) repository.

Modes
  --staged          check the files staged for commit (pre-commit hook)
  --range A..B      check every file changed in the commits being pushed (pre-push hook)
  --tree            check every tracked file in the working tree (CI)

Rules
  1. Path allowlist: only website/, .githooks/, .github/, README.md, .gitignore may be tracked.
  2. Blocked file types anywhere: databases, spreadsheets, CSV, Python, pickles, archives.
  3. Size limit: nothing over 5 MB (the tracker database is ~14 MB).
  4. Content fingerprints of broker/transaction data (column names, tracker internals,
     "NNNNNNNN - Margin"-style account labels, external account references).
  5. Website JSON may only contain chart keys (dates / series / name / values).
  6. Local-only literal patterns (e.g. real account numbers) from .git/info/sensitive-patterns,
     which is never committed, so this public script does not itself leak them.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import PurePosixPath

ALLOWED_PREFIXES = ("website/", ".githooks/", ".github/")
ALLOWED_FILES = {"README.md", ".gitignore"}
WEBSITE_EXTENSIONS = {".html", ".css", ".js", ".json", ".pdf", ".png", ".jpg", ".jpeg", ".gif",
                      ".svg", ".webp", ".ico", ".txt", ".xml", ".woff", ".woff2", ".webmanifest"}
BLOCKED_EXTENSIONS = {".db", ".sqlite", ".sqlite3", ".db-journal", ".db-wal", ".db-shm", ".csv",
                      ".tsv", ".xlsx", ".xls", ".xlsm", ".parquet", ".pkl", ".pickle", ".feather",
                      ".zip", ".gz", ".tar", ".7z", ".ipynb"}
MAX_BYTES = 5 * 1024 * 1024
FINGERPRINTS = [
    (re.compile(r"PERFORMANCE_SEED|OPENING_MARKS|ALLOWED_ACCOUNT_NUMBERS|performance_daily|portfolio_transactions"),
     "tracker source/database internals"),
    (re.compile(r"Settlement Date|Symbol Description|Source File|Transaction ID"),
     "broker transaction export columns"),
    (re.compile(r"\b\d{8}\s*-\s*(Margin|TFSA|RRSP|RRIF|RESP|RDSP|FHSA|LIRA|LIF|LRSP|Cash|Savings|Spousal)\b", re.I),
     "brokerage account label"),
    (re.compile(r"\b(HSBC|RBC|TD|BMO|CIBC|Scotia)\s+ACCT\b", re.I), "external bank account reference"),
]
JSON_ALLOWED_KEYS = {"dates", "series", "name", "values", "annualized", "fx", "equity"}
TEXT_EXTENSIONS = {".html", ".css", ".js", ".json", ".txt", ".xml", ".svg", ".md", ".yml", ".yaml",
                   ".py", ".sh", ".webmanifest", ""}


def git(*args: str, binary: bool = False):
    out = subprocess.run(["git", *args], check=True, capture_output=True)
    return out.stdout if binary else out.stdout.decode()


def local_patterns() -> list[str]:
    try:
        path = git("rev-parse", "--git-path", "info/sensitive-patterns").strip()
        with open(path, encoding="utf-8") as fh:
            return [ln.strip() for ln in fh if ln.strip() and not ln.startswith("#")]
    except (OSError, subprocess.CalledProcessError):
        return []


def check_file(path: str, data: bytes, literals: list[str]) -> list[str]:
    problems = []
    p = PurePosixPath(path)
    ext = "".join(p.suffixes[-1:]).lower()
    # The guard itself names the fingerprints it looks for; only check literals + size there.
    allowed_here = path.startswith(".githooks/")
    if not (path in ALLOWED_FILES or path.startswith(ALLOWED_PREFIXES)):
        problems.append("path is outside the public allowlist (website/, .githooks/, .github/, README.md)")
    if ext in BLOCKED_EXTENSIONS or any(s.lower() in BLOCKED_EXTENSIONS for s in p.suffixes):
        problems.append(f"blocked data file type ({ext})")
    if path.startswith("website/") and ext not in WEBSITE_EXTENSIONS:
        problems.append(f"file type {ext or '(none)'} is not allowed in website/")
    if len(data) > MAX_BYTES:
        problems.append(f"file is {len(data)/1e6:.1f} MB (limit 5 MB)")
    if ext in TEXT_EXTENSIONS or ext == ".pdf":
        text = data.decode("utf-8", errors="ignore")
        for lit in literals:
            if lit in text:
                problems.append("contains a private literal from .git/info/sensitive-patterns")
                break
        if not allowed_here and ext != ".pdf":
            for rx, label in FINGERPRINTS:
                if rx.search(text):
                    problems.append(f"looks like private data: {label}")
        if ext == ".json" and path.startswith("website/"):
            try:
                keys = set()
                stack = [json.loads(text)]
                while stack:
                    node = stack.pop()
                    if isinstance(node, dict):
                        keys |= set(node)
                        stack.extend(node.values())
                    elif isinstance(node, list):
                        stack.extend(node)
                extra = keys - JSON_ALLOWED_KEYS
                if extra:
                    problems.append("JSON has non-chart keys: " + ", ".join(sorted(extra)[:8]))
            except ValueError:
                problems.append("invalid JSON")
    return problems


def files_staged():
    names = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").split("\0")
    return [(n, git("show", f":{n}", binary=True)) for n in names if n]


def files_in_range(rng: str):
    """Every file version added or modified by any commit in the range (history, not just the tip)."""
    out = []
    for commit in git("rev-list", rng).split():
        names = git("diff-tree", "--no-commit-id", "--name-only", "-r", "-z", "--diff-filter=ACMR", "--root", commit)
        for name in filter(None, names.split("\0")):
            out.append((f"{name} @ {commit[:8]}", name, git("show", f"{commit}:{name}", binary=True)))
    return out


def files_tree():
    names = git("ls-files", "-z").split("\0")
    out = []
    for n in names:
        if n:
            with open(n, "rb") as fh:
                out.append((n, fh.read()))
    return out


def main(argv: list[str]) -> int:
    literals = local_patterns()
    if argv[:1] == ["--staged"]:
        items = [(n, n, d) for n, d in files_staged()]
    elif argv[:1] == ["--range"] and len(argv) == 2:
        items = files_in_range(argv[1])
    elif argv[:1] == ["--tree"]:
        items = [(n, n, d) for n, d in files_tree()]
    else:
        print(__doc__)
        return 2
    failures = 0
    for label, path, data in items:
        for problem in check_file(path, data, literals):
            failures += 1
            print(f"  ✗ {label}: {problem}", file=sys.stderr)
    if failures:
        print(f"\nBLOCKED: {failures} privacy problem(s). This repository is public; the tracker code and "
              "portfolio data must stay local (tracker/ is git-ignored).", file=sys.stderr)
        return 1
    print(f"privacy check passed ({len(items)} file(s){', with local patterns' if literals else ''})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
