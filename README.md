# WasteOps — Smart Waste Management Platform

A full-stack system for a municipal waste collection network: bin sensors report
fill levels, the backend automatically dispatches the nearest available truck
once a bin crosses a threshold, and admins, drivers and citizens each get a
purpose-built portal.

Built for Tambaram, Tamil Nadu (the seed data is scattered around real streets
there), but every zone, bin and truck is just data — point it anywhere.

---

## What's included

- **Backend** — Node.js + Express REST API, real SQLite database (via
  `sql.js` — pure JavaScript/WebAssembly, so `npm install` never needs a C++ compiler on any OS), JWT authentication,
  bcrypt password hashing.
- **Frontend** — plain HTML/CSS/JS (no build step), three portals:
  - `/admin` — bin, fleet, driver, task, report and schedule management
  - `/citizen` — nearby bins, schedules, issue reporting
  - `/driver` — assigned collection tasks, live location sharing
  - Maps via **Leaflet + OpenStreetMap** (no API key needed)
- **Hardware integration** — a `/api/hardware/reading` endpoint that any bin
  sensor (or an MQTT→HTTP bridge) can POST to, plus a simulator script so you
  can see the dispatch logic run without physical hardware yet.
- **Dynamic dispatch engine** — the core "smart" part: when a bin's fill level
  crosses a configurable threshold, the system finds the nearest idle truck
  with enough spare capacity and assigns it automatically. If nothing is
  available, the bin is queued and re-checked whenever a truck frees up.

---

## Quick start

```bash
npm install
npm run seed      # creates the database and demo accounts (run once)
npm start         # http://localhost:4000
```

Open `http://localhost:4000/login.html`. Demo accounts (all created by the seed script):

| Role    | Email                       | Password    |
|---------|------------------------------|-------------|
| Admin   | admin@wasteops.local          | admin123    |
| Driver  | driver1@wasteops.local (…driver4) | driver123 |
| Citizen | citizen@wasteops.local        | citizen123  |

To watch the dispatch logic run live, in a second terminal:

```bash
npm run simulate   # feeds semi-random rising fill levels to every bin's sensor endpoint
```

Watch the **Overview** map or the **Collection tasks** tab in the admin
console — bins that cross 80% will get a truck assigned automatically, with
the nearest available truck picked by real distance calculation.

---

## Project structure

```
wasteops/
├── server.js                 Express app entrypoint
├── db/
│   ├── connection.js         Schema + SQLite connection
│   └── seed.js                Demo data (Tambaram zones, bins, trucks, drivers)
├── middleware/auth.js        JWT auth + role guards, device-key auth for hardware
├── routes/                   One file per resource (bins, trucks, drivers, tasks, ...)
├── services/assignment.js    The dispatch algorithm
├── utils/geo.js              Haversine distance
├── hardware-simulator/       Standalone script simulating bin sensors
└── public/                   Frontend (static, no build step)
    ├── login.html / register.html
    ├── admin/  citizen/  driver/     (index.html + app.js per portal)
    ├── css/style.css          Shared design system
    └── js/api.js, icons.js    Shared fetch wrapper + icon set
```

---

## How the dynamic assignment works

1. A bin sensor (or the simulator, or an admin manually "sending a reading" in
   the UI) posts `{ fill_percent, battery_percent }` to
   `POST /api/hardware/reading` with header `X-Device-Key: <bin's device key>`.
2. The reading is logged to `bin_readings` and the bin's current `fill_percent`
   is updated.
3. If the new fill level is at or above the configured threshold (default 80%,
   changeable in **Admin → Settings**) and the bin doesn't already have an
   active task:
   - Every **idle** truck is checked for whether its remaining capacity
     (`capacity_litres - current_load_litres`) can hold the bin's estimated
     waste volume (`bin capacity × fill %`).
   - Trucks in the bin's own zone are preferred; among the remaining
     candidates, the nearest by great-circle (haversine) distance to the bin
     wins.
   - A `collection_tasks` row is created, the truck is marked `en_route`, and
     the assigned driver sees it immediately in their portal.
   - If no truck currently qualifies, the task is stored as `unassigned` so
     admins can see the backlog, and it's automatically retried whenever a
     truck becomes idle again (e.g. after finishing another collection or
     being emptied at the depot).
4. When the driver marks a task **collected**, the bin resets to 0%, the
   truck's load increases by the estimated volume it just picked up, and the
   truck becomes idle — which immediately retries any queued/unassigned bins.

This is a nearest-available-truck heuristic, not a full vehicle-routing
optimizer — it's meant to be a solid, understandable starting point. The
natural next step (noted below) is proper multi-stop route optimization once
you have has more than a couple of trucks per zone.

---

## Connecting real hardware

**Current ESP32 firmware note:** the prototype sketch currently sends telemetry over Bluetooth Classic; it does not yet send HTTP requests to this backend directly. A Bluetooth-to-HTTP bridge or firmware update is required for direct integration. Also use a voltage divider or level shifter on a 5 V ultrasonic ECHO signal before connecting it to an ESP32 GPIO, and power the servo from a suitable external supply with a shared ground.

Each bin has a unique `device_key` (set when the bin is registered, and shown
in the admin bin detail view). Whatever board runs on the bin — an ESP32/ESP8266
with an ultrasonic or IR distance sensor is the usual choice — just needs to:

```
POST /api/hardware/reading
Header: X-Device-Key: <the bin's device key>
Body:   { "fill_percent": 82, "battery_percent": 91 }
```

Fill percentage is up to your firmware to compute from raw distance readings
(`fill% = (bin_height - distance_to_waste) / bin_height * 100`, clamped to
0–100). If your sensors talk MQTT rather than HTTP, put a small bridge in
front (e.g. a Node-RED flow or a tiny script subscribing to your MQTT broker
and forwarding to this endpoint) — the backend doesn't need to change.

No hardware yet? `npm run simulate` exercises the exact same endpoint with
synthetic data so you can develop and demo the rest of the system.

---

## API reference (summary)

All routes except `/api/auth/*` and `/api/hardware/*` require
`Authorization: Bearer <token>`.

| Method & path | Who | What |
|---|---|---|
| `POST /api/auth/login` | anyone | Log in, returns JWT + user |
| `POST /api/auth/register` | anyone | Citizen self sign-up |
| `GET /api/bins` | any role | List all bins |
| `GET /api/bins/nearby?lat=&lng=` | any role | Bins sorted by distance |
| `GET /api/bins/:id` | any role | Bin detail + reading history + tasks |
| `POST /api/bins` | admin | Register a new bin |
| `PATCH /api/bins/:id` | admin | Edit a bin |
| `DELETE /api/bins/:id` | admin | Remove a bin |
| `POST /api/bins/:id/reading` | admin | Manually simulate a sensor reading |
| `POST /api/hardware/reading` | device key | What real bin hardware calls |
| `GET/POST/PATCH/DELETE /api/trucks` | admin (GET: any) | Fleet management |
| `GET/POST/DELETE /api/drivers` | admin | Driver accounts |
| `POST /api/drivers/me/location` | driver | Share live GPS position |
| `GET /api/tasks` | admin (all) / driver (own) | Collection task list |
| `PATCH /api/tasks/:id/status` | driver/admin | `en_route` / `collected` / `cancelled` |
| `POST /api/tasks/retry-unassigned` | admin | Re-run dispatch for queued bins |
| `GET/POST/PATCH /api/reports` | citizen (own) / admin (all) | Issue reports |
| `GET/POST/DELETE /api/schedules` | any (GET) / admin (write) | Zone collection windows |
| `GET/PATCH /api/stats/*` | admin | Overview stats, dispatch settings |

---

## Languages, themes and accessibility

**Languages** — English, हिन्दी (Hindi), தமிழ் (Tamil) and ಕನ್ನಡ (Kannada). Pick one from the
selector in the top bar (or on the sign-in page). The choice is remembered, dates are
formatted for the chosen locale, and the page `lang` attribute is updated for screen readers.
All text lives in `public/js/locales.js`. To add a language (say Telugu), copy the `en`
block, translate it, register it as `window.LOCALES.te`, and add one line to `LANGS` in
`public/js/i18n.js`.

**Themes** — Light, Dark, or follow the device setting. Dark mode also darkens the map tiles.

**Accessibility** (the person icon in the top bar opens *Display & accessibility*):
- Text size: normal / large / larger (scales the whole interface)
- High-contrast mode (stronger borders and text colours, in both light and dark)
- Reduce motion (also honours the OS "reduce motion" setting)
- Skip-to-content link, landmarks (`header`, `nav`, `main`), one `h1` per view
- Fully keyboard operable: visible focus rings, dialogs trap focus, `Esc` closes them and
  returns focus to the control you came from
- Screen-reader support: labelled form fields, table captions and column scopes, fill
  levels exposed as `meter` elements, live announcements when you change view or when
  a message appears, text alternatives for the charts, and "opens in a new tab" hints
- Colour is never the only signal: every status and fill level also has text or a number
- All text typed by users is HTML-escaped before display

## Features added in this version
- **Time-to-full estimate** for each bin, calculated from its recent readings
- **7-day collections chart**, average dispatch distance and truck load bars on the admin overview
- **CSV export** of bins and collection tasks (opens correctly in Excel, including non-English text)
- **Directions** links (OpenStreetMap routing) for citizens and drivers
- **Citizen portal**: filter bins by waste type, next-collection countdown, waste-sorting guide
- **Driver portal**: truck load card, completed-collections history, optional live location sharing
- **Search** in the bins list, and a hardware integration snippet in Admin → Settings

---

## Notes on taking this to production

- **Database**: SQLite (via `sql.js`) is used here because it needs zero setup
  and no native build tools, and is fine for a single-server deployment serving
  one municipality. The file `data/wasteops.db` is rewritten shortly after every
  change. For a multi-server deployment, swap `db/connection.js` for a Postgres
  connection (the SQL is close to standard).
- **Secrets**: set a real `JWT_SECRET` via environment variable (see
  `.env.example`) rather than the development default.
- **HTTPS**: put this behind a reverse proxy (nginx/Caddy) with TLS in
  production; the app itself speaks plain HTTP.
- **Hardware auth**: device keys are simple shared secrets, which is fine for
  a pilot. For a larger rollout, consider per-device rotating tokens or
  mutual TLS between the IoT gateway and this server.
- **Route optimization**: the dispatch engine currently assigns one bin to one
  truck at a time by nearest-available match. A production system would batch
  multiple nearby full bins into a single multi-stop route per truck.