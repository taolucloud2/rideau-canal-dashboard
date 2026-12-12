# Rideau Canal Skateway Dashboard

## 1. Overview

This is the web dashboard for the Rideau Canal Skateway monitoring system. It shows live ice conditions for three locations: Dow's Lake, Fifth Avenue and NAC. The dashboard is hosted on Azure App Service.

**Where the data comes from:**

```
Python sensor simulator → Azure IoT Hub → Azure Stream Analytics → Azure Cosmos DB → Dashboard
```

1. A Python simulator ([rideau-canal-sensor-simulation](https://github.com/taolucloud2/rideau-canal-sensor-simulation)) acts as three IoT sensors and sends one reading per location to **Azure IoT Hub** every 10 seconds.
2. **Azure Stream Analytics** groups the readings into 5-minute windows, calculates averages, minimums and maximums, and assigns a safety status.
3. The results are stored in **Azure Cosmos DB**.
4. This dashboard reads Cosmos DB and refreshes the page every 30 seconds.

### Dashboard Features

The page is organized from top to bottom:

| Section            | What it shows                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Header**         | When the sensor data was last updated (date, time and how long ago)                                                                        |
| **Status bar**     | Overall status, locations reporting (e.g. 3 / 3) and data feed (Live / Stale)                                                              |
| **Warning banner** | Appears only when data stops arriving, and lists the affected locations                                                                    |
| **Location cards** | One card each for Dow's Lake, Fifth Avenue and NAC, with a safety badge, ice thickness, surface temperature, snow and external temperature |
| **Trend charts**   | Average ice thickness and average surface temperature for the last hour                                                                    |
| **Footer**         | When the page last checked for new data, a countdown to the next check, and the safety rules                                               |

### Technologies Used

| Part     | Technology                              |
| -------- | --------------------------------------- |
| Backend  | Node.js, Express, @azure/cosmos, dotenv |
| Frontend | HTML, CSS, JavaScript, Chart.js         |
| Hosting  | Azure App Service                       |

### Technologies Used

| Part     | Technology                              |
| -------- | --------------------------------------- |
| Backend  | Node.js, Express, @azure/cosmos, dotenv |
| Frontend | HTML, CSS, JavaScript, Chart.js         |
| Hosting  | Azure App Service                       |

## 2. Prerequisites

**Software:**

- [Node.js](https://nodejs.org/) 18 or later (includes npm)
- Git

**Azure resources** (the dashboard depends on the full data pipeline):

| Resource                  | Requirement                                                                         |
| ------------------------- | ----------------------------------------------------------------------------------- |
| Azure IoT Hub             | 3 registered devices: `dows-lake`, `fifth-avenue`, `nac`                            |
| Azure Stream Analytics    | Job with IoT Hub as input and Cosmos DB as output, in **Running** state             |
| Azure Cosmos DB for NoSQL | Database `RideauCanalDB`, container `SensorAggregations`, partition key `/location` |
| Azure App Service         | Only needed for deployment (see section 6)                                          |

Setup steps for these resources are in the [main documentation repository](https://github.com/taolucloud2/rideau-canal-monitoring).

**Credentials:**

- Cosmos DB **URI** and **Primary Key** (Cosmos DB → Settings → Keys)

**Data source:**

- The [sensor simulator](https://github.com/taolucloud2/rideau-canal-sensor-simulation) running and sending data to IoT Hub

**To deploy:**

- An Azure subscription (Azure for Students works)
- A GitHub account with this repository

## 3. Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/taolucloud2/rideau-canal-dashboard.git
   cd rideau-canal-dashboard
   ```

2. Install the dependencies:

   ```bash
   npm install
   ```

   This installs the packages listed in `package.json`:

   | Package         | Purpose                             |
   | --------------- | ----------------------------------- |
   | `express`       | Web server and API routes           |
   | `@azure/cosmos` | Reads data from Cosmos DB           |
   | `dotenv`        | Loads settings from the `.env` file |

3. Project structure:
   ```
   rideau-canal-dashboard/
   ├── server.js             # Backend: Express server and API endpoints
   ├── package.json          # Dependencies and start script
   ├── .env.example          # Example environment variables
   ├── public/               # Frontend
   │   ├── index.html        # Page layout
   │   ├── styles.css        # Styles
   │   └── app.js            # Calls the API, updates cards and charts
   └── docs/
       └── api-documentation.md
   ```

Next, set up the Cosmos DB connection in [Configuration](#4-configuration).

## 4. Configuration

The dashboard reads its Cosmos DB settings from environment variables.

### Environment Variables

1. Copy the example file:

   ```bash
   cp .env.example .env
   ```

2. Open `.env` and fill in your values:
   ```
   COSMOS_ENDPOINT=https://<your-cosmos-account>.documents.azure.com:443/
   COSMOS_KEY=<your-cosmos-primary-key>
   ```

| Variable          | Description           | Where to find it                          |
| ----------------- | --------------------- | ----------------------------------------- |
| `COSMOS_ENDPOINT` | Cosmos DB URI         | Cosmos DB → Settings → Keys → URI         |
| `COSMOS_KEY`      | Cosmos DB primary key | Cosmos DB → Settings → Keys → Primary Key |

The database (`RideauCanalDB`), container (`SensorAggregations`) and port (`3000`) use default values in `server.js`, so they do not need to be set.

### Run Locally

```bash
npm start
```

Open http://localhost:3000

You should see:

```
Dashboard running at http://localhost:3000
```

## 5. API Endpoints

### Endpoint List

| Method | Endpoint               | Description                                                    |
| ------ | ---------------------- | -------------------------------------------------------------- |
| GET    | `/api/health`          | Checks that the server is running                              |
| GET    | `/api/latest`          | Latest 5-minute aggregation for each location                  |
| GET    | `/api/history?hours=1` | Aggregations from the last N hours (1–24), grouped by location |
| GET    | `/api/status`          | Overall system status across all locations                     |

All endpoints are read-only and return JSON. On a server error they return HTTP 500 with `{ "error": "<message>" }`.

### Example Requests and Responses

#### GET /api/health

**Request**

```
GET /api/health
```

**Response**

```json
{
  "status": "ok",
  "time": "2026-12-08T20:45:10.512Z"
}
```

#### GET /api/latest

**Request**

```
GET /api/latest
```

**Response** – one object per location

```json
[
  {
    "location": "dows-lake",
    "name": "Dow's Lake",
    "windowEnd": "2026-12-05T21:20:00.0000000Z",
    "avgIceThickness": 33.67,
    "minIceThickness": 32,
    "maxIceThickness": 35.8,
    "avgSurfaceTemperature": -5.96,
    "minSurfaceTemperature": -7.6,
    "maxSurfaceTemperature": -4.6,
    "maxSnowAccumulation": 3.7,
    "avgExternalTemperature": -11.39,
    "readingCount": 29,
    "safetyStatus": "Safe",
    "isFresh": true
  },
  {
    "location": "fifth-avenue",
    "name": "Fifth Avenue",
    "...": "same fields"
  },
  {
    "location": "nac",
    "name": "NAC",
    "...": "same fields"
  }
]
```

`isFresh` is `false` when the reading is more than 10 minutes old.

#### GET /api/history

**Request**

```
GET /api/history?hours=1
```

| Parameter | Default | Description                      |
| --------- | ------- | -------------------------------- |
| `hours`   | `1`     | Number of hours to return (1–24) |

**Response** – grouped by location, sorted from oldest to newest

```json
{
  "hours": 1,
  "since": "2026-12-05T20:22:00.000Z",
  "locations": {
    "dows-lake": [
      {
        "windowEnd": "2026-12-05T20:25:00.0000000Z",
        "avgIceThickness": 33.1,
        "...": "..."
      },
      {
        "windowEnd": "2026-12-05T20:30:00.0000000Z",
        "avgIceThickness": 32.8,
        "...": "..."
      }
    ],
    "fifth-avenue": ["..."],
    "nac": ["..."]
  }
}
```

Each item has the same fields as `/api/latest`.

#### GET /api/status

**Request**

```
GET /api/status
```

**Response** – all locations have recent data

```json
{
  "overallStatus": "Unsafe",
  "locationsReporting": 3,
  "totalLocations": 3,
  "lastUpdated": "2026-12-05T21:20:00.0000000Z",
  "dataFresh": true,
  "unknownLocations": []
}
```

**Response** – one or more locations have no recent data

```json
{
  "overallStatus": "Unknown",
  "locationsReporting": 0,
  "totalLocations": 3,
  "lastUpdated": "2026-12-05T21:30:00.0000000Z",
  "dataFresh": false,
  "unknownLocations": ["Dow's Lake", "Fifth Avenue", "NAC"]
}
```

| Field                | Description                                                                                                                              |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `overallStatus`      | Most severe status if all locations have recent data; `Unknown` if any location has no recent data; `No Data` if there is no data at all |
| `locationsReporting` | Number of locations with data from the last 10 minutes                                                                                   |
| `totalLocations`     | Total number of monitored locations                                                                                                      |
| `lastUpdated`        | Most recent window end time (UTC)                                                                                                        |
| `dataFresh`          | `true` if the latest data is 10 minutes old or less                                                                                      |
| `unknownLocations`   | Names of locations with no recent data                                                                                                   |

## 6. Deployment to Azure App Service

### Steps

1. **Create a Web App** – Code, Node 24 LTS, Linux, Canada Central, Free F1.
2. **Add app settings** – Environment variables → add `COSMOS_ENDPOINT` and `COSMOS_KEY`.
3. **Connect GitHub** – Deployment Center → GitHub → this repository, branch `main` → Save. Azure adds a GitHub Actions workflow and deploys the app.
4. **Open the site** – https://app-rideau-taolu-g8eecmcddhgtf3fa.canadacentral-01.azurewebsites.net

### Configuration

| Setting           | Value                 |
| ----------------- | --------------------- |
| `COSMOS_ENDPOINT` | Cosmos DB URI         |
| `COSMOS_KEY`      | Cosmos DB primary key |

- Every push to `main` deploys the app automatically.
- App Service sets the port automatically (`process.env.PORT`).

## 7. Dashboard Features

- Live data cards for Dow's Lake, Fifth Avenue and NAC
- Safety status badges: Safe, Caution, Unsafe and Unknown
- Overall status, locations reporting and data feed status
- Time of the last data update at the top of the page
- Warning banner when sensor data stops arriving
- Trend charts for the last hour
- Auto-refresh every 30 seconds

## 8. Troubleshooting

**Problem: The dashboard showed old data when there was no new data**

When the Stream Analytics job was stopped, no new data arrived in Cosmos DB, but the dashboard still showed the last data and the last safety status. This could mislead users into thinking the ice was still safe.

**Fix:** I added a 10-minute freshness check in `server.js`. If a location has no new data for more than 10 minutes, the dashboard shows **Unknown** instead of the old status, the data feed shows **Stale**, and a warning banner appears. To see live data again, start the simulator and the Stream Analytics job, and wait about 5–10 minutes.
