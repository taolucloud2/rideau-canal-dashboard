# API Documentation

All endpoints use `GET` and return JSON.

- Local: `http://localhost:3000`
- Azure: `https://app-rideau-taolu-g8eecmcddhgtf3fa.canadacentral-01.azurewebsites.net`

| Endpoint               | Description                                          |
| ---------------------- | ---------------------------------------------------- |
| `/api/health`          | Checks that the server is running                    |
| `/api/latest`          | Newest 5-minute result for each location             |
| `/api/history?hours=1` | Results from the last N hours (1–24), for the charts |
| `/api/status`          | Overall status of all locations                      |

## GET /api/health

```json
{ "status": "ok", "time": "2026-12-11T00:47:57.479Z" }
```

## GET /api/latest

```json
[
  {
    "location": "dows-lake",
    "name": "Dow's Lake",
    "windowEnd": "2026-12-11T01:05:00.0000000Z",
    "avgIceThickness": 32.61,
    "avgSurfaceTemperature": -5.7,
    "maxSnowAccumulation": 3.2,
    "avgExternalTemperature": -11.53,
    "readingCount": 29,
    "safetyStatus": "Safe",
    "isFresh": true
  }
]
```

One object per location. `isFresh` is `false` if the data is more than 10 minutes old.

## GET /api/history?hours=1

```json
{
  "hours": 1,
  "locations": {
    "dows-lake": [{ "windowEnd": "...", "avgIceThickness": 32.61 }],
    "fifth-avenue": ["..."],
    "nac": ["..."]
  }
}
```

## GET /api/status

```json
{
  "overallStatus": "Unsafe",
  "locationsReporting": 3,
  "totalLocations": 3,
  "lastUpdated": "2026-12-11T01:05:00.0000000Z",
  "dataFresh": true,
  "unknownLocations": []
}
```

`overallStatus` is the most dangerous status. If any location has no data for more than 10 minutes, it is `Unknown`.
