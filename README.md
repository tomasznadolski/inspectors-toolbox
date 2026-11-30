# Inspector's Toolbox

Work-only toolbox for marine petroleum inspectors in the NY/NJ harbor — a
standalone spin-off of the Nadolski Toolbox with only the work modules.
Built to be shared: one public link, no login, no API keys, no setup —
open it and it works, on phones (especially iPhones) and Windows laptops.

## Pages

- **Strapping Charts** (landing) — terminal/tank/chart dropdowns + TOV
  calculator. Two separate figures, never combined: TOV for the gauge and
  Water TOV for the water, each with its interpolation transcript above
  the figure; critical zone flagged automatically.
- **Vessel Calculations** — prepare a vessel/barge calculation request
  (chart photo + figures) to send for interpolation.
- **Work Toolbox** — Reference Heights, Barge Info, Contacts, Converters,
  driven by `data/work.json`. Reference Heights shows each height as
  **Ref / Obs**: the observed height beside the reference height
  (an em dash until observed values are on file).
- **Instruments** — the gauging units (MMC, HERMetic, TankTech, and what
  "UTI" means), with photos of the actual units bundled in `img/` so they
  work offline. Descriptions come from `data/work.json` (`methodNotes`).

New tabs are added by registering the page in `index.html` (sidebar +
dock), `TITLES`/`DOCK` in `app.js`, and a `page-<name>` section — nothing
is hard-coded to the current page count.

## Offline + auto-update

The service worker (`sw.js`, VERSION `it-v1`) precaches the shell, all
three data files and the instrument photos on first load, so the whole
toolbox works with zero signal afterwards. Strategy is
stale-while-revalidate with `skipWaiting` + `clients.claim`; when a new
version takes control, the page reloads itself once (loop-guarded), so
updates reach everyone on their next online open with no action from
them. The running version is printed on the Strapping page and in the
sidebar footer. **Bump `VERSION` in `sw.js` (and the version label in
`index.html`) on every publish that changes any cached file.**

Install: iPhone — open in Safari → Share → Add to Home Screen.
Android/Windows — Chrome/Edge offer "Install app" (manifest, standalone).

## Data notes

- `data/strapping.json`, `data/tables.json` — byte-for-byte copies of the
  Nadolski Toolbox originals at extraction time (Nov 27, 2026).
- `data/work.json` — same copy, plus one added field: every
  reference-height set carries `"observedRows": null`. It will hold
  `[compartment, height]` pairs parallel to the set's `rows`, extracted
  from job workbooks; until then the UI renders "Obs —". (One barge, DS
  43, already has observed heights as its own set marked
  `"observed": true` — the UI pairs those beside its reference set
  automatically.)
- Instrument photos are representative manufacturer/distributor product
  photos (MMC Flexi-Dip UTI, Honeywell HERMetic UTImeter Gtex, TankTech
  T2000-TFC-02), downloaded and bundled — never hotlinked.

No add/edit/delete controls anywhere — every choice is a dropdown, and
content updates ship as new app versions.
