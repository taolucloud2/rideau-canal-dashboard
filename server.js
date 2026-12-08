/**
 * Rideau Canal Skateway - Monitoring Dashboard (backend)
 * CST8916 Final Project
 *
 * Express server that:
 *   1. Serves the static dashboard page from /public
 *   2. Exposes REST API endpoints that read the 5-minute
 *      aggregations written to Cosmos DB by Stream Analytics
 */

require("dotenv").config();
const path = require("path");
const express = require("express");
const { CosmosClient } = require("@azure/cosmos");

const app = express();
const PORT = process.env.PORT || 3000;

// The three monitored locations (id = Cosmos partition key value)
const LOCATIONS = [
  { id: "dows-lake", name: "Dow's Lake" },
  { id: "fifth-avenue", name: "Fifth Avenue" },
  { id: "nac", name: "NAC" },
];

// Higher number = more dangerous (used to work out the overall status)
const STATUS_RANK = { Safe: 0, Caution: 1, Unsafe: 2 };

// Data older than this is treated as out of date. A new aggregation is
// expected every 5 minutes, plus 1-2 minutes of processing time.
const STALE_AFTER_MINUTES = 10;

// ---- Cosmos DB connection -------------------------------------------------
const client = new CosmosClient({
  endpoint: process.env.COSMOS_ENDPOINT,
  key: process.env.COSMOS_KEY,
});
const container = client
  .database(process.env.COSMOS_DATABASE || "RideauCanalDB")
  .container(process.env.COSMOS_CONTAINER || "SensorAggregations");

// ---- Helpers --------------------------------------------------------------

/** Minutes between a timestamp and now. */
function minutesSince(iso) {
  return (Date.now() - new Date(iso).getTime()) / 60000;
}

/** True if the data is recent enough to trust its safety status. */
function isFresh(iso) {
  return minutesSince(iso) <= STALE_AFTER_MINUTES;
}

/** Remove Cosmos system fields (_rid, _etag, ...), add a display name and a freshness flag. */
function cleanDocument(doc) {
  const location = LOCATIONS.find((l) => l.id === doc.location);
  return {
    location: doc.location,
    name: location ? location.name : doc.location,
    windowEnd: doc.windowEnd,
    avgIceThickness: doc.avgIceThickness,
    minIceThickness: doc.minIceThickness,
    maxIceThickness: doc.maxIceThickness,
    avgSurfaceTemperature: doc.avgSurfaceTemperature,
    minSurfaceTemperature: doc.minSurfaceTemperature,
    maxSurfaceTemperature: doc.maxSurfaceTemperature,
    maxSnowAccumulation: doc.maxSnowAccumulation,
    avgExternalTemperature: doc.avgExternalTemperature,
    readingCount: doc.readingCount,
    safetyStatus: doc.safetyStatus,
    // false = this reading is too old; the dashboard must not trust its status
    isFresh: isFresh(doc.windowEnd),
  };
}

/** Get the most recent aggregation for one location. */
async function getLatestForLocation(locationId) {
  const querySpec = {
    query:
      "SELECT TOP 1 * FROM c WHERE c.location = @location ORDER BY c.windowEnd DESC",
    parameters: [{ name: "@location", value: locationId }],
  };
  // Passing the partition key keeps the query inside one partition (faster, cheaper)
  const { resources } = await container.items
    .query(querySpec, { partitionKey: locationId })
    .fetchAll();
  return resources.length > 0 ? cleanDocument(resources[0]) : null;
}

/** Get the latest aggregation for every location. */
async function getLatestForAll() {
  const results = await Promise.all(
    LOCATIONS.map((l) => getLatestForLocation(l.id)),
  );
  return results.filter((r) => r !== null);
}

// ---- Static frontend -----------------------------------------------------
app.use(express.static(path.join(__dirname, "public")));

// ---- API endpoints --------------------------------------------------------

/** GET /api/health - simple check that the server is running */
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

/** GET /api/latest - latest 5-minute aggregation for each location */
app.get("/api/latest", async (req, res) => {
  try {
    res.json(await getLatestForAll());
  } catch (err) {
    console.error("Error in /api/latest:", err.message);
    res.status(500).json({ error: "Failed to load latest data" });
  }
});

/** GET /api/history?hours=1 - aggregations from the last N hours, grouped by location */
app.get("/api/history", async (req, res) => {
  try {
    const hours = Math.min(Math.max(Number(req.query.hours) || 1, 1), 24);
    const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

    const querySpec = {
      query:
        "SELECT * FROM c WHERE c.windowEnd >= @since ORDER BY c.windowEnd ASC",
      parameters: [{ name: "@since", value: since }],
    };
    const { resources } = await container.items.query(querySpec).fetchAll();

    // Group the documents by location for the charts
    const grouped = {};
    LOCATIONS.forEach((l) => (grouped[l.id] = []));
    resources.forEach((doc) => {
      if (grouped[doc.location]) grouped[doc.location].push(cleanDocument(doc));
    });

    res.json({ hours, since, locations: grouped });
  } catch (err) {
    console.error("Error in /api/history:", err.message);
    res.status(500).json({ error: "Failed to load history" });
  }
});

/**
 * GET /api/status - overall system status across all locations
 *
 * Rules:
 *  - No data at all                     -> "No Data"
 *  - Any location without recent data  -> "Unknown" (never report Safe from old data)
 *  - All locations have recent data    -> the most severe status
 */
app.get("/api/status", async (req, res) => {
  try {
    const latest = await getLatestForAll();
    const fresh = latest.filter((d) => d.isFresh);

    // Locations whose current condition we do not know
    const unknownLocations = LOCATIONS.filter(
      (l) => !fresh.some((d) => d.location === l.id),
    ).map((l) => l.name);

    if (latest.length === 0) {
      return res.json({
        overallStatus: "No Data",
        locationsReporting: 0,
        totalLocations: LOCATIONS.length,
        lastUpdated: null,
        dataFresh: false,
        unknownLocations,
      });
    }

    // Most recent window end across all locations
    const lastUpdated = latest
      .map((d) => d.windowEnd)
      .sort()
      .pop();

    let overallStatus;
    if (unknownLocations.length > 0) {
      overallStatus = "Unknown";
    } else {
      const worst = fresh.reduce((a, b) =>
        STATUS_RANK[b.safetyStatus] > STATUS_RANK[a.safetyStatus] ? b : a,
      );
      overallStatus = worst.safetyStatus;
    }

    res.json({
      overallStatus,
      locationsReporting: fresh.length,
      totalLocations: LOCATIONS.length,
      lastUpdated,
      dataFresh: isFresh(lastUpdated),
      unknownLocations,
    });
  } catch (err) {
    console.error("Error in /api/status:", err.message);
    res.status(500).json({ error: "Failed to load system status" });
  }
});

// ---- Start server --------------------------------------------------------
app.listen(PORT, () => {
  console.log(`Dashboard running at http://localhost:${PORT}`);
});
