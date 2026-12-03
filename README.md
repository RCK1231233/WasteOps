# WasteOps — Smart Waste Management Platform

WasteOps is a smart waste management platform designed to support municipal waste collection through connected bin monitoring, automated truck dispatch, and dedicated portals for administrators, drivers, and citizens.

> **Project status:** Academic / prototype project. The backend, frontend, simulator, and ESP32 firmware should be configured and tested together before deployment in a live municipal environment.

## Core capabilities

- **Admin portal:** Monitor bins, trucks, collection tasks, operational statistics, schedules, and citizen reports.
- **Driver portal:** View assigned collection tasks and update collection status.
- **Citizen portal:** Find nearby bins, view collection schedules, learn waste segregation, and submit issues.
- **IoT integration:** Receive bin fill-level and battery readings through the hardware API.
- **Automated dispatch:** When a bin crosses its configured fill threshold, the dispatch service can assign an available truck based on capacity, zone preference, and proximity.
- **Simulation:** Run a hardware simulator to generate readings for development and demonstrations.

## Technology stack

- Node.js and Express REST API
- SQLite using sql.js (WebAssembly)
- JWT-based authentication and bcrypt password hashing
- HTML, CSS, and vanilla JavaScript frontend
- Leaflet and OpenStreetMap for maps
- ESP32-based smart-bin prototype (ultrasonic fill sensing and gas sensing)
- Hardware simulator for backend testing

## Repository layout

The application keeps the backend and static frontend in the same project root so the Express static-file path continues to work.

```text
WasteOps/
├── server.js
├── package.json
├── package-lock.json
├── .env.example
├── .gitignore
├── db/
│   ├── connection.js
│   └── seed.js
├── middleware/
├── routes/
├── services/
├── utils/
├── hardware-simulator/
├── hardware/
│   ├── esp32/
│   │   └── smart_dustbin.ino
│   └── README.md
├── public/
│   ├── admin/
│   ├── citizen/
│   ├── driver/
│   ├── css/
│   └── js/
└── docs/
```

Some folders or files may be added as the project evolves.

## Getting started

### Requirements

- Node.js (LTS recommended)
- npm

### Install dependencies

```bash
npm install
```

### Configure environment

Copy `.env.example` to `.env` and fill in local development values. Do not commit `.env` or real credentials.

### Seed the database

```bash
npm run seed
```

### Start the server

```bash
npm start
```

The server uses port `4000` by default unless `PORT` is configured. Open:

```text
http://localhost:4000
```

Health check:

```text
http://localhost:4000/health
```

### Run the hardware simulator

```bash
npm run simulate
```

The simulator expects the backend to be running and should be configured according to its own script and environment settings.

## IoT data flow

A supported device sends a reading to:

```http
POST /api/hardware/reading
Content-Type: application/json
X-Device-Key: <configured-device-key>
```

Example JSON payload:

```json
{
  "fill_percent": 82,
  "battery_percent": 96
}
```

The backend records the reading and updates the bin's current fill level. When the configured threshold is crossed and no active collection task exists, the dispatch logic can select an idle truck with sufficient remaining capacity. It prefers a truck in the same zone and can use geographic distance to choose among candidates. If no suitable truck is currently available, assignment can be retried when a truck becomes idle.

The exact behavior is determined by the implementation and configuration in the backend source.

## ESP32 smart-bin prototype

The firmware prototype described for this project uses:

| Component | Connection |
|---|---|
| MQ gas sensor analog output | GPIO 34 |
| Servo signal | GPIO 13 |
| Ultrasonic TRIG | GPIO 18 |
| Ultrasonic ECHO | GPIO 19 |
| I2C LCD SDA | GPIO 21 |
| I2C LCD SCL | GPIO 22 |

The prototype estimates fill percentage from ultrasonic distance and reports gas-sensor readings/status. The described firmware currently sends telemetry over Bluetooth Classic; it does **not** by itself post readings to the backend over Wi-Fi/HTTP. An integration layer or firmware extension is needed to connect the physical ESP32 directly to the hardware API.

### Important hardware safety notes

- ESP32 GPIO pins are **not 5 V tolerant**. An HC-SR04 ECHO pin powered from 5 V can output a 5 V signal; use a suitable voltage divider or level shifter before connecting it to the ESP32.
- Power the servo from a suitable external supply and connect the supply ground to ESP32 ground. Do not assume the ESP32 board can safely supply servo current.
- MQ sensor raw ADC values are not calibrated gas concentration (ppm) measurements. Do not present them as ppm without calibration and a validated sensing method.

See `hardware/README.md` for wiring and firmware notes.

## Security and deployment notes

Before a public or production deployment:

- Set a strong, unique JWT secret and device key through environment variables.
- Restrict CORS to the intended frontend origins instead of allowing every origin.
- Use HTTPS behind a properly configured reverse proxy.
- Do not publish local database files, real user data, API keys, tokens, or passwords.
- Review authentication, authorization, input validation, rate limits, and device authentication.
- SQLite is suitable for a single-instance prototype; use a server database such as PostgreSQL for a multi-instance production deployment.
- Review dispatch behavior, route optimization, and operational failure handling before real-world use.

## Development scripts

The project currently documents these npm scripts:

| Command | Purpose |
|---|---|
| `npm start` | Start the Express server |
| `npm run dev` | Start the Express server for development |
| `npm run seed` | Seed the local database |
| `npm run simulate` | Run the hardware simulator |

Check `package.json` for the authoritative list of scripts and dependencies.

## License

No license has been selected yet. Unless a license is added, normal copyright restrictions apply to reuse and redistribution.
