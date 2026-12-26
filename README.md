# Family Savings

Installable savings app. The figures live in a private Google Sheet, reached through an Apps Script inside that sheet.
This repository holds no figures, links or keys.

| File | What it is |
|---|---|
| `index.html`, `app.js`, `calc.js`, `styles.css`, `sw.js` | The app (`calc.js` holds every money calculation) |
| `apps-script/Code.gs` | Paste into the sheet: Extensions > Apps Script |
| `tests/` | `node tests/e2e.js` runs the whole app with made-up figures |

## Set up the sheet script (once)
1. In the sheet, open **Extensions > Apps Script**, replace everything with `apps-script/Code.gs` and save.
2. Run **setup**, allow access, and copy the app key from the log.
3. **Deploy > New deployment > Web app**. Execute as **Me**, access **Anyone**. Copy the link ending in `/exec`.

After a later change to `Code.gs`: **Deploy > Manage deployments > Edit > New version**, so the link stays the same.
