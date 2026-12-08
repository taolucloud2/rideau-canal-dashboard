/**
 * Rideau Canal Skateway - Dashboard frontend
 * Fetches data from the Express API every 30 seconds and updates
 * the header, system status bar, location cards and charts.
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

/** Show only the time for today's data, and add the date for older data. */
function formatTime(iso) {
  const date = parseTime(iso);
  const isToday = date.toDateString() === new Date().toDateString();
  const options = isToday
    ? { hour: "2-digit", minute: "2-digit" }
    : { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" };
  return date.toLocaleString([], options);
}

/** How long ago something happened, e.g. "4 min ago", "3 hours ago", "2 days ago". */
function timeAgo(iso) {
  const minutes = Math.round((Date.now() - parseTime(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hours ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** CSS class for a status. Unknown and No Data are both shown in grey. */
function statusKey(status) {
  if (!status || status === "Unknown" || status === "No Data") return "nodata";
  return status.toLowerCase();
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

// ---- Header and system status --------------------------------------------

function renderSystemStatus(status) {
  // Header: when the data was last updated
  document.getElementById("data-updated").textContent = status.lastUpdated
    ? formatTime(status.lastUpdated)
    : "No data yet";
  document.getElementById("data-age").textContent = status.lastUpdated
    ? timeAgo(status.lastUpdated)
    : "";

  // Overall status is worked out by the server (Unknown if any location has no recent data)
  const badge = document.getElementById("overall-status");
  badge.textContent = status.overallStatus;
  badge.className = `badge status-${statusKey(status.overallStatus)}`;

  document.getElementById("locations-reporting").textContent =
    `${status.locationsReporting} / ${status.totalLocations}`;

  const fresh = document.getElementById("data-fresh");
  fresh.textContent = status.dataFresh ? "Live" : "Stale";
  fresh.className = `value ${status.dataFresh ? "fresh" : "stale"}`;

  // Warning banner listing the locations with no recent data
  const banner = document.getElementById("stale-banner");
  const unknown = status.unknownLocations || [];
  if (unknown.length > 0 && status.lastUpdated) {
    banner.textContent =
      `⚠ No recent data from ${unknown.join(", ")}. ` +
      "Their safety status is shown as Unknown until new data arrives. " +
      "Do not use old readings for safety decisions.";
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

// ---- Location cards -------------------------------------------------------

/** The four measurements shown on every card. */
function metricsHtml(data) {
  return `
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
    </div>`;
}

function renderCards(latest) {
  const container = document.getElementById("cards");
  container.innerHTML = "";

  LOCATIONS.forEach((loc) => {
    const data = latest.find((d) => d.location === loc.id);
    const card = document.createElement("article");

    // 1. No data has ever been received for this location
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

    // 2. Data is too old: do not show its safety status, show Unknown instead
    if (!data.isFresh) {
      card.className = "card";
      card.innerHTML = `
        <div class="card-header">
          <h3>${loc.name}</h3>
          <span class="badge status-nodata">Unknown</span>
        </div>
        <div style="opacity:0.5">${metricsHtml(data)}</div>
        <div class="card-footer">
          No recent data. Last reading ${formatTime(data.windowEnd)} (${timeAgo(data.windowEnd)}).
        </div>`;
      container.appendChild(card);
      return;
    }

    // 3. Recent data: show the real safety status
    const key = statusKey(data.safetyStatus);
    card.className = `card border-${key}`;
    card.innerHTML = `
      <div class="card-header">
        <h3>${loc.name}</h3>
        <span class="badge status-${key}">${data.safetyStatus}</span>
      </div>
      ${metricsHtml(data)}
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
  // Show a message instead of empty axes when there is no data in the last hour
  const hasData = Object.values(history.locations).some(
    (rows) => rows.length > 0,
  );
  document.querySelectorAll(".chart-card").forEach((card) => {
    let note = card.querySelector(".chart-empty");
    if (!note) {
      note = document.createElement("p");
      note.className = "chart-empty";
      note.style.cssText = "color:#64748b;text-align:center;margin:0 0 0.5rem;";
      note.textContent = "No data in the last hour.";
      card.querySelector("h2").after(note);
    }
    note.style.display = hasData ? "none" : "block";
  });

  // Collect every window end time across all locations as the x-axis
  const allTimes = new Set();
  Object.values(history.locations).forEach((rows) =>
    rows.forEach((r) => allTimes.add(r.windowEnd)),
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

  iceChart = drawChart(
    iceChart,
    "ice-chart",
    labels,
    buildDatasets("avgIceThickness"),
  );
  tempChart = drawChart(
    tempChart,
    "temp-chart",
    labels,
    buildDatasets("avgSurfaceTemperature"),
  );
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
  } catch (err) {
    console.error(err);
    errorBanner.textContent =
      "⚠ Could not reach the server. The data shown may be out of date. Retrying in 30 seconds.";
    errorBanner.classList.remove("hidden");
  }

  // Footer: when the page last checked for new data
  document.getElementById("page-checked").textContent =
    new Date().toLocaleTimeString();
  secondsUntilRefresh = REFRESH_INTERVAL_MS / 1000;
}

// Countdown in the footer so the auto-refresh is visible
setInterval(() => {
  secondsUntilRefresh = Math.max(secondsUntilRefresh - 1, 0);
  document.getElementById("countdown").textContent = secondsUntilRefresh;
}, 1000);

refresh();
setInterval(refresh, REFRESH_INTERVAL_MS);
