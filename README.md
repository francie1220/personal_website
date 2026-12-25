# Beyond Prices — website

Static site for *Beyond Prices* (a perspective by Francie Chen), published with GitHub Pages
from the `website/` folder by `.github/workflows/pages.yml`.

## What is (and is not) in this repository

Only the public website lives here. The dashboards used to maintain it and all portfolio data
(databases, broker CSV/XLSX exports) stay on the owner's computer in a separate folder outside
this repository, and are never pushed anywhere.

Safeguards:

- `.gitignore` excludes databases, CSV/XLSX and similar data files, in case one is ever copied here.
- `.githooks/pre-commit` and `.githooks/pre-push` run `.githooks/check_sensitive.py`, which allows
  only `website/`, `.githooks/`, `.github/`, `README.md` and `.gitignore`; blocks data file types
  and large files; and scans for broker-export fingerprints and chart JSON with non-chart fields.
  Real account identifiers are checked from `.git/info/sensitive-patterns` (local, never committed).
- The Pages workflow runs the same check before every deployment.

After cloning, enable the hooks once:

```sh
git config core.hooksPath .githooks
```

## Updating the Performance data

Run the Portfolio Tracker dashboard locally, open the **Website** page, pull the latest equity returns
from the tracker or edit/upload FX rows, review the preview, then click **Save & deploy to website**.
That writes only `website/` files, commits them (privacy hooks run), and pushes; Pages updates in
about a minute.

Preview locally: `python3 -m http.server -d website 8000` → http://localhost:8000/
