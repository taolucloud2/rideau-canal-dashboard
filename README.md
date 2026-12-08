# Rideau Canal Skateway Dashboard

## 1. Overview

This is the web dashboard for the Rideau Canal Skateway monitoring system. It reads the 5-minute aggregations that Azure Stream Analytics writes to Cosmos DB and shows live ice conditions for three locations. The dashboard is hosted on Azure App Service.

### Dashboard Features

- Live data cards for Dow's Lake, Fifth Avenue and NAC
- Safety status badges: Safe, Caution, Unsafe and Unknown
- Overall status, locations reporting and data feed status
- Time of the last data update at the top of the page
- Warning banner when sensor data stops arriving
- Trend charts for the last hour
- Auto-refresh every 30 seconds

### Technologies Used

| Part     | Technology                              |
| -------- | --------------------------------------- |
| Backend  | Node.js, Express, @azure/cosmos, dotenv |
| Frontend | HTML, CSS, JavaScript, Chart.js         |
| Hosting  | Azure App Service                       |

## 2. Prerequisites

## 3. Installation

## 4. Configuration

### Environment Variables

### Run Locally

## 5. API Endpoints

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

### Endpoint List

### Example Requests and Responses

#### GET /api/health

#### GET /api/latest

#### GET /api/history

#### GET /api/status

## 6. Deployment to Azure App Service

### Step-by-Step Deployment Guide

#### 1. Create the Web App

#### 2. Add App Settings

#### 3. Deploy the Code

#### 4. Open the Live Site

### Configuration Settings

#### App Settings

#### Start Command and Port

## 7. Dashboard Features

### Real-time Updates

### Charts and Visualizations

### Safety Status Indicators

#### Safe / Caution / Unsafe / Unknown

#### Overall Status

#### Data Feed (Live / Stale)

## 8. Troubleshooting

### Common Issues and Fixes
