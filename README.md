# Beyond Prices — website

Static site for *Beyond Prices* (a perspective by Francie Chen), published with GitHub Pages
from the `website/` folder by `.github/workflows/pages.yml`.

## What is (and is not) in this repository

Only the public website lives here. The Streamlit portfolio tracker and all portfolio data
(databases, broker CSV/XLSX exports) stay on the owner's computer in `tracker/`, which is
git-ignored and is its own local-only repository.

Safeguards:

- `.gitignore` excludes `tracker/`, databases, CSV/XLSX and similar data files.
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

Run the tracker locally (`tracker/`), open the **Website** page, pull the latest equity returns
from the tracker or edit/upload FX rows, review the preview, then click **Save & deploy to website**.
That writes only `website/` files, commits them (privacy hooks run), and pushes; Pages updates in
about a minute.

Preview locally: `python3 -m http.server -d website 8000` → http://localhost:8000/
