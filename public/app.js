/**
 * Rideau Canal Skateway - Dashboard frontend
 * Fetches data from the Express API every 30 seconds and updates
 * the system status bar, the three location cards and the charts.
 */

const REFRESH_INTERVAL_MS = 30000;

const LOCATIONS = [
  { id: "dows-lake", name: "Dow's Lake", color: "#2563eb" },
  { id: "fifth-avenue", name: "Fifth Avenue", color: "#9333ea" },
  { id: "nac", name: "NAC", color: "#ea580c" },
];

let iceChart = null;
let tempChart = null;
let secondsUntilRefresh = REFRESH_INTERVAL_MS / 1000;

// ---- Small helpers --------------------------------------------------------

/** Stream Analytics writes 7 decimal places on seconds; trim to 3 so every browser can parse it. */
function parseTime(iso) {
  return new Date(String(iso).replace(/\.(\d{3})\d*Z$/, ".$1Z"));
}

function formatTime(iso) {
  return parseTime(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** "Caution" -> "caution", "No Data" -> "nodata" (used in CSS class names) */
function statusKey(status) {
  return (status || "No Data").toLowerCase().replace(/\s+/g, "");
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

// ---- Overall system status ------------------------------------------------

function renderSystemStatus(status) {
  const badge = document.getElementById("overall-status");
  badge.textContent = status.overallStatus;
  badge.className = `badge status-${statusKey(status.overallStatus)}`;

  document.getElementById("locations-reporting").textContent =
    `${status.locationsReporting} / ${status.totalLocations}`;

  document.getElementById("last-updated").textContent =
    status.lastUpdated ? formatTime(status.lastUpdated) : "--";

  const fresh = document.getElementById("data-fresh");
  fresh.textContent = status.dataFresh ? "Live" : "Stale";
  fresh.className = `value ${status.dataFresh ? "fresh" : "stale"}`;
}

// ---- Location cards -------------------------------------------------------

function renderCards(latest) {
  const container = document.getElementById("cards");
  container.innerHTML = "";

  LOCATIONS.forEach((loc) => {
    const data = latest.find((d) => d.location === loc.id);
    const card = document.createElement("article");

    if (!data) {
      card.className = "card";
      card.innerHTML = `
        <div class="card-header">
          <h3>${loc.name}</h3>
          <span class="badge status-nodata">No Data</span>
        </div>
        <p class="metric-range">Waiting for the first 5-minute aggregation...</p>`;
      container.appendChild(card);
      return;
    }

    const key = statusKey(data.safetyStatus);
    card.className = `card border-${key}`;
    card.innerHTML = `
      <div class="card-header">
        <h3>${loc.name}</h3>
        <span class="badge status-${key}">${data.safetyStatus}</span>
      </div>
      <div class="metrics">
        <div class="metric">
          <div class="label">Ice Thickness</div>
          <div class="metric-value">${data.avgIceThickness} cm</div>
          <div class="metric-range">min ${data.minIceThickness} / max ${data.maxIceThickness}</div>
        </div>
        <div class="metric">
          <div class="label">Surface Temp</div>
          <div class="metric-value">${data.avgSurfaceTemperature} &deg;C</div>
          <div class="metric-range">min ${data.minSurfaceTemperature} / max ${data.maxSurfaceTemperature}</div>
        </div>
        <div class="metric">
          <div class="label">Max Snow</div>
          <div class="metric-value">${data.maxSnowAccumulation} cm</div>
        </div>
        <div class="metric">
          <div class="label">External Temp</div>
          <div class="metric-value">${data.avgExternalTemperature} &deg;C</div>
        </div>
      </div>
      <div class="card-footer">
        Window ending ${formatTime(data.windowEnd)} &middot; ${data.readingCount} readings
      </div>`;
    container.appendChild(card);
  });
}

// ---- Historical charts ----------------------------------------------------

/** Build one line chart (or update it if it already exists). */
function drawChart(existingChart, canvasId, labels, datasets) {
  if (existingChart) {
    existingChart.data.labels = labels;
    existingChart.data.datasets = datasets;
    existingChart.update();
    return existingChart;
  }
  return new Chart(document.getElementById(canvasId), {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true,
      spanGaps: true,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { position: "bottom" } },
    },
  });
}

function renderCharts(history) {
  // Collect every window end time across all locations as the x-axis
  const allTimes = new Set();
  Object.values(history.locations).forEach((rows) =>
    rows.forEach((r) => allTimes.add(r.windowEnd))
  );
  const times = [...allTimes].sort();
  const labels = times.map(formatTime);

  // One line per location; null where a location has no value for that time
  const buildDatasets = (field) =>
    LOCATIONS.map((loc) => {
      const rows = history.locations[loc.id] || [];
      return {
        label: loc.name,
        data: times.map((t) => {
          const row = rows.find((r) => r.windowEnd === t);
          return row ? row[field] : null;
        }),
        borderColor: loc.color,
        backgroundColor: loc.color,
        tension: 0.3,
      };
    });

  iceChart = drawChart(iceChart, "ice-chart", labels, buildDatasets("avgIceThickness"));
  tempChart = drawChart(tempChart, "temp-chart", labels, buildDatasets("avgSurfaceTemperature"));
}

// ---- Refresh loop ---------------------------------------------------------

async function refresh() {
  const errorBanner = document.getElementById("error-banner");
  try {
    const [status, latest, history] = await Promise.all([
      fetchJson("/api/status"),
      fetchJson("/api/latest"),
      fetchJson("/api/history?hours=1"),
    ]);

    renderSystemStatus(status);
    renderCards(latest);
    renderCharts(history);

    errorBanner.classList.add("hidden");
    document.getElementById("last-refresh").textContent =
      `Last refreshed ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    console.error(err);
    errorBanner.textContent = "Could not load data from the server. Retrying in 30 seconds.";
    errorBanner.classList.remove("hidden");
  }
  secondsUntilRefresh = REFRESH_INTERVAL_MS / 1000;
}

// Countdown text so the auto-refresh is visible in the demo
setInterval(() => {
  secondsUntilRefresh = Math.max(secondsUntilRefresh - 1, 0);
  document.getElementById("countdown").textContent = `Next refresh in ${secondsUntilRefresh}s`;
}, 1000);

refresh();
setInterval(refresh, REFRESH_INTERVAL_MS);
