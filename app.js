// Midnattssolskarta - Midnight Sun Explorer Logic

let RAW_MEASURED_POINTS = {};
let MEASURED_POINTS = {};

// --- Propagera mätningar uppåt till alla föräldranivåer (L=0..5) ---
function propagateMeasuredPoints() {
  if (typeof ELEVATION_GRID === 'undefined') return;
  const { latMax, latStep, lngMin, lngStep } = ELEVATION_GRID;
  
  MEASURED_POINTS = {};
  
  const rawPointsWithLevel = [];
  for (const key in RAW_MEASURED_POINTS) {
    const [latStr, lngStr] = key.split('_');
    const lat = parseFloat(latStr);
    const lng = parseFloat(lngStr);
    const el = RAW_MEASURED_POINTS[key];
    if (isNaN(lat) || isNaN(lng) || typeof el !== 'number') continue;
    
    // Hitta koordinatens LOD (nivå) genom att matcha mot gitter-center för respektive nivå
    let M = 5;
    for (let l = 0; l <= 5; l++) {
      const stepLat = latStep / Math.pow(2, l);
      const stepLng = lngStep / Math.pow(2, l);
      const r = Math.floor((latMax - lat) / stepLat);
      const c = Math.floor((lng - lngMin) / stepLng);
      const gridLat = latMax - (r + 0.5) * stepLat;
      const gridLng = lngMin + (c + 0.5) * stepLng;
      if (Math.abs(lat - gridLat) < 1.1e-5 && Math.abs(lng - gridLng) < 1.1e-5) {
        M = l;
        break;
      }
    }
    rawPointsWithLevel.push({ lat, lng, el, key, level: M });
  }

  for (let L = 0; L <= 5; L++) {
    const stepLat = latStep / Math.pow(2, L);
    const stepLng = lngStep / Math.pow(2, L);
    
    const parentGroups = {};
    
    for (const pt of rawPointsWithLevel) {
      if (pt.level < L) {
        // Propagera inte nedåt
        continue;
      }
      
      const r = Math.floor((latMax - pt.lat) / stepLat);
      const c = Math.floor((pt.lng - lngMin) / stepLng);
      
      const parentLat = latMax - (r + 0.5) * stepLat;
      const parentLng = lngMin + (c + 0.5) * stepLng;
      const parentKey = `${parentLat.toFixed(5)}_${parentLng.toFixed(5)}`;
      
      if (!parentGroups[parentKey]) {
        parentGroups[parentKey] = { sum: 0, count: 0 };
      }
      parentGroups[parentKey].sum += pt.el;
      parentGroups[parentKey].count += 1;
    }
    
    for (const parentKey in parentGroups) {
      const group = parentGroups[parentKey];
      MEASURED_POINTS[parentKey] = Math.round(group.sum / group.count);
    }
  }
}

// --- Load persisted elevation data from localStorage ---
if (typeof ELEVATION_GRID !== 'undefined') {
  const { latMin, latMax, latStep, lngMin, lngMax, lngStep, rows, cols } = ELEVATION_GRID;
  
  // 1. Först, försök att ladda koordinatbaserade mätningar
  const savedPointsText = localStorage.getItem('midnattssolskarta_measured_points');
  if (savedPointsText) {
    try {
      RAW_MEASURED_POINTS = JSON.parse(savedPointsText) || {};
      propagateMeasuredPoints();
      
      let appliedCount = 0;
      for (const key in RAW_MEASURED_POINTS) {
        const [latStr, lngStr] = key.split('_');
        const lat = parseFloat(latStr);
        const lng = parseFloat(lngStr);
        const el = RAW_MEASURED_POINTS[key];
        
        if (!isNaN(lat) && !isNaN(lng) && typeof el === 'number') {
          // Hitta motsvarande index i gittret (för grov gitteruppdatering/bakåtkompatibilitet)
          const r = Math.round((latMax - lat) / latStep);
          const c = Math.round((lng - lngMin) / lngStep);
          if (r >= 0 && r < rows && c >= 0 && c < cols) {
            const gridLat = latMax - r * latStep;
            const gridLng = lngMin + c * lngStep;
            // Säkerställ att koordinaterna matchar gitterpunkten mycket nära (inom 10% av stegstorleken)
            if (Math.abs(lat - gridLat) < latStep * 0.1 && Math.abs(lng - gridLng) < lngStep * 0.1) {
              ELEVATION_GRID.data[r * cols + c] = el;
              appliedCount++;
            }
          }
        }
      }
      console.log(`Laddade ${Object.keys(RAW_MEASURED_POINTS).length} sparade API-mätningar (totalt ${Object.keys(MEASURED_POINTS).length} punkter efter propagering).`);
    } catch (e) {
      console.error("Kunde inte läsa sparade mätningar (midnattssolskarta_measured_points) från localStorage:", e);
    }
  } else {
    // 2. Fallback: Ladda gamla full-gitter-formatet om det matchar upplösningen
    const savedData = localStorage.getItem('midnattssolskarta_elevation_data');
    if (savedData) {
      try {
        const parsedData = JSON.parse(savedData);
        if (Array.isArray(parsedData) && parsedData.length === ELEVATION_GRID.data.length) {
          ELEVATION_GRID.data = parsedData;
          console.log("Laddade sparad full gitterdata från localStorage (gammalt format).");
        }
      } catch (e) {
        console.error("Kunde inte läsa sparad gitterdata (midnattssolskarta_elevation_data) från localStorage:", e);
      }
    }
  }
}


// --- Constants & Config ---
const EARTH_RADIUS = 6371000; // in meters

// Cartographic map locations removed as requested (decluttered)

// --- Map Initialization with Multiple Layers ---
const darkMatter = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
  subdomains: 'abcd',
  maxZoom: 20
});

const topoMap = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
  attribution: 'Kartdata: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bidragsgivare, <a href="http://viewfinderpanoramas.org">SRTM</a> | Kartstil: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
  maxZoom: 17
});

const standardMap = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
});

const map = L.map('map-container', {
  center: [66.5, 16.5],
  zoom: 6,
  minZoom: 4,
  maxZoom: 18, // Allow zooming in as close as the user wants
  layers: [topoMap] // Default
});

const baseMaps = {
  "Mörkt tema": darkMatter,
  "Terrängkarta (Topografi)": topoMap,
  "Standardkarta": standardMap
};

L.control.layers(baseMaps, null, { position: 'topright' }).addTo(map);

// Layer group for markers
const markerGroup = L.layerGroup().addTo(map);

// Polygon, line and canvas overlays
let boundaryLine = null;
let labelMarker = null;
let activeMarker = null;
let gridOverlay = null;

// --- State Variables ---
let selectedDay = 172; // June 21st (solstice)
let enableRefraction = true;
let enableElevation = true;
let enableObstruction = true;
let lastClickedLatLng = null;

let localCalcActive = false;
let localCalcTimeout = null;

let selectedTemp = 10;       // in °C (standard standardTemp)
let selectedPressure = 1010;  // in hPa/mbar (standard selectedPressure)


// --- DOM Elements ---
const dateSlider = document.getElementById('date-slider');
const dateLabel = document.getElementById('date-label');
const btnDatePrev = document.getElementById('btn-date-prev');
const btnDateNext = document.getElementById('btn-date-next');
const refractionToggle = document.getElementById('refraction-toggle');
const elevationToggle = document.getElementById('elevation-toggle');
const obstructionToggle = document.getElementById('obstruction-toggle');

const tempSlider = document.getElementById('temp-slider');
const tempLabel = document.getElementById('temp-label');
const pressSlider = document.getElementById('press-slider');
const pressLabel = document.getElementById('press-label');
const refractionSubcontrols = document.getElementById('refraction-subcontrols');

const detailsPanel = document.getElementById('details-panel');
const detailsPlaceholder = document.getElementById('details-content-placeholder');
const detailsContent = document.getElementById('details-content');
const loadingOverlay = document.getElementById('loading-overlay');

const locCoords = document.getElementById('loc-coords');
const locSource = document.getElementById('loc-source');
const locStatusBadge = document.getElementById('loc-status-badge');
const locStatusText = document.getElementById('loc-status-text');

const valElevation = document.getElementById('val-elevation');
const valDip = document.getElementById('val-dip');
const valGeomAlt = document.getElementById('val-geom-alt');
const valAppAlt = document.getElementById('val-app-alt');
const profileChart = document.getElementById('profile-chart');

// --- Local Analysis DOM Elements ---
const btnStartLocal = document.getElementById('btn-start-local');
const btnCancelLocal = document.getElementById('btn-cancel-local');
const localProgressContainer = document.getElementById('local-progress-container');
const localProgressBar = document.getElementById('local-progress-bar');
const localProgressText = document.getElementById('local-progress-text');
const localStatusMessage = document.getElementById('local-status-message');

// --- Physics & Astronomy Formulas ---

// 1. Calculate Solar Declination (in degrees)
function getSolarDeclination(dayOfYear) {
  const angle = (2 * Math.PI * (284 + dayOfYear)) / 365;
  return 23.439 * Math.sin(angle);
}

// 2. Sæmundsson's Refraction Formula (in degrees) with Temperature & Pressure correction
function getRefractionDegrees(trueAltDegrees) {
  if (!enableRefraction || trueAltDegrees <= -5.0) {
    return 0;
  }
  const h = trueAltDegrees;
  const R_arcmin = 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * Math.PI / 180);
  
  // Correction factor based on air density (P / 1010) * (283.15 / (273.15 + T))
  const correction = (selectedPressure / 1010) * (283.15 / (273.15 + selectedTemp));
  
  return Math.max(0, (R_arcmin * correction) / 60);
}

// 3. Horizon Dip (in degrees)
function getHorizonDipDegrees(elevationMeters) {
  if (!enableElevation || elevationMeters <= 0) {
    return 0;
  }
  const dipArcmin = 1.62 * Math.sqrt(elevationMeters);
  return dipArcmin / 60;
}

// Helper to get day and month object
function getDayAndMonth(dayOfYear) {
  const months = [
    { name: "Januari", days: 31 },
    { name: "Februari", days: 28 }, // 2026 is not a leap year
    { name: "Mars", days: 31 },
    { name: "April", days: 30 },
    { name: "Maj", days: 31 },
    { name: "Juni", days: 30 },
    { name: "Juli", days: 31 },
    { name: "Augusti", days: 31 },
    { name: "September", days: 30 },
    { name: "Oktober", days: 31 },
    { name: "November", days: 30 },
    { name: "December", days: 31 }
  ];
  let daysRemaining = dayOfYear;
  for (let i = 0; i < months.length; i++) {
    if (daysRemaining <= months[i].days) {
      return { day: daysRemaining, month: months[i].name };
    }
    daysRemaining -= months[i].days;
  }
  return { day: dayOfYear, month: "" };
}

// 4. Readable Swedish Date (representing night transition)
function getReadableDate(dayOfYear) {
  const date1 = getDayAndMonth(dayOfYear);
  const date2 = getDayAndMonth(dayOfYear + 1);
  
  if (date1.month === date2.month) {
    return `Natten ${date1.day}–${date2.day} ${date1.month}`;
  } else {
    return `Natten ${date1.day} ${date1.month}–${date2.day} ${date2.month}`;
  }
}

// --- Local Elevation Lookup (Bilinear Interpolation) ---
function getElevationFromGrid(lat, lng) {
  if (typeof ELEVATION_GRID === 'undefined') return 0;
  
  const { latMin, latMax, latStep, lngMin, lngMax, lngStep, rows, cols, data } = ELEVATION_GRID;
  
  // Clamp to boundary to handle floating point precision issues at the edges
  const clampedLat = Math.max(latMin, Math.min(latMax, lat));
  const clampedLng = Math.max(lngMin, Math.min(lngMax, lng));
  
  const r_frac = (latMax - clampedLat) / latStep;
  const c_frac = (clampedLng - lngMin) / lngStep;
  
  const r0 = Math.floor(r_frac);
  const r1 = Math.min(rows - 1, r0 + 1);
  const c0 = Math.floor(c_frac);
  const c1 = Math.min(cols - 1, c0 + 1);
  
  const r_weight = r_frac - r0;
  const c_weight = c_frac - c0;
  
  const h00 = data[r0 * cols + c0] || 0;
  const h01 = data[r0 * cols + c1] || 0;
  const h10 = data[r1 * cols + c0] || 0;
  const h11 = data[r1 * cols + c1] || 0;
  
  const h0 = h00 * (1 - c_weight) + h01 * c_weight;
  const h1 = h10 * (1 - c_weight) + h11 * c_weight;
  return h0 * (1 - r_weight) + h1 * r_weight;
}

function getElevation(lat, lng) {
  const key = `${lat.toFixed(5)}_${lng.toFixed(5)}`;
  if (MEASURED_POINTS[key] !== undefined) {
    return MEASURED_POINTS[key];
  }
  return getElevationFromGrid(lat, lng);
}

// --- Dynamic Map Overlay (Canvas Heatmap) ---
function updateGridOverlay(lowRes = false) {
  if (typeof ELEVATION_GRID === 'undefined') return;
  
  const { latMin, latMax, latStep, lngMin, lngMax, lngStep, rows, cols } = ELEVATION_GRID;
  const declination = getSolarDeclination(selectedDay);
  
  // Get current map viewport bounds
  const bounds = map.getBounds();
  
  // Clip viewport to database limits
  const viewLatMin = Math.max(latMin, bounds.getSouth());
  const viewLatMax = Math.min(latMax, bounds.getNorth());
  const viewLngMin = Math.max(lngMin, bounds.getWest());
  const viewLngMax = Math.min(lngMax, bounds.getEast());
  
  // If viewport is completely outside the database bounds, hide overlay and exit
  if (viewLatMin >= viewLatMax || viewLngMin >= viewLngMax) {
    if (gridOverlay) {
      map.removeLayer(gridOverlay);
      gridOverlay = null;
    }
    return;
  }
  
  // Calculate lod (level of detail) based on current zoom level
  const viewLngSpan = viewLngMax - viewLngMin;
  let lod = Math.max(0, Math.round(Math.log2((lngStep * 80) / viewLngSpan)));
  
  // If lowRes (dragging date slider), reduce resolution by 2 levels to keep 60fps
  if (lowRes) {
    lod = Math.max(0, lod - 2);
  }
  lod = Math.min(5, lod); // Limit max lod to 5 (approx. 60m spacing)
  
  const stepLat = latStep / Math.pow(2, lod);
  const stepLng = lngStep / Math.pow(2, lod);
  
  // Find visible cells range
  const rMin = Math.max(0, Math.floor((latMax - viewLatMax) / stepLat));
  const rMax = Math.min(rows * Math.pow(2, lod) - 1, Math.ceil((latMax - viewLatMin) / stepLat));
  const cMin = Math.max(0, Math.floor((viewLngMin - lngMin) / stepLng));
  const cMax = Math.min(cols * Math.pow(2, lod) - 1, Math.ceil((viewLngMax - lngMin) / stepLng));
  
  // Create canvas
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  
  const sunSemiDiameter = 0.267;
  
  // Draw cells
  for (let r = rMin; r <= rMax; r++) {
    const cellCenterLat = latMax - (r + 0.5) * stepLat;
    const geomAlt = cellCenterLat + declination - 90;
    const trueLimbAlt = geomAlt + sunSemiDiameter;
    const trueCenterAlt = geomAlt;
    
    const appLimbAlt = trueLimbAlt + (enableRefraction ? getRefractionDegrees(trueLimbAlt) : 0);
    const appCenterAlt = trueCenterAlt + (enableRefraction ? getRefractionDegrees(trueCenterAlt) : 0);
    
    for (let c = cMin; c <= cMax; c++) {
      const cellCenterLng = lngMin + (c + 0.5) * stepLng;
      const h = getElevation(cellCenterLat, cellCenterLng);
      
      const dip = enableElevation ? getHorizonDipDegrees(h) : 0;
      const horizonAlt = -dip;
      
      let isVisible = false;
      let isPartial = false;
      
      if (appLimbAlt >= horizonAlt) {
        isVisible = true;
        if (appCenterAlt < horizonAlt) {
          isPartial = true;
        }
      }
      
      // Terrain Obstruction Check
      let isBlocked = false;
      if (isVisible && enableObstruction) {
        const dbStep = ELEVATION_GRID.latStep;
        const maxScanSteps = Math.round(0.96 / dbStep);
        for (let i = 1; i <= maxScanSteps; i++) {
          const nlat = cellCenterLat + i * dbStep;
          if (nlat > 71.2) break;
          
          const ndistM = i * dbStep * 111120;
          const nh = getElevation(nlat, cellCenterLng);
          
          const curveDrop = (ndistM * ndistM) / (2 * EARTH_RADIUS);
          const nRelHeight = nh - curveDrop;
          const rayHeight = h + ndistM * Math.tan(appLimbAlt * Math.PI / 180);
          
          if (nRelHeight > rayHeight) {
            isBlocked = true;
            break;
          }
        }
      }
      
      // Paint Cell on canvas
      if (isVisible) {
        let fillStyle = '';
        if (isBlocked) {
          fillStyle = 'rgba(239, 68, 68, 0.24)';   // Red shadow
        } else if (isPartial) {
          fillStyle = 'rgba(252, 211, 77, 0.43)';  // Soft yellow
        } else {
          fillStyle = 'rgba(245, 158, 11, 0.51)';  // Golden amber
        }
        
        // Calculate canvas coordinates
        const x = ((cellCenterLng - 0.5 * stepLng - viewLngMin) / viewLngSpan) * 800;
        const y = ((viewLatMax - (cellCenterLat + 0.5 * stepLat)) / (viewLatMax - viewLatMin)) * 800;
        const cellW = (stepLng / viewLngSpan) * 800;
        const cellH = (stepLat / (viewLatMax - viewLatMin)) * 800;
        
        ctx.fillStyle = fillStyle;
        ctx.fillRect(x, y, cellW - 0.5, cellH - 0.5); // 0.5px gap for sharp grid gridline look
      }
    }
  }
  
  const dataURL = canvas.toDataURL();
  const viewportBounds = [[viewLatMin, viewLngMin], [viewLatMax, viewLngMax]];
  
  if (gridOverlay) {
    gridOverlay.setBounds(viewportBounds);
    gridOverlay.setUrl(dataURL);
  } else {
    gridOverlay = L.imageOverlay(dataURL, viewportBounds, {
      opacity: 0.85,
      interactive: false,
      zIndex: 2
    }).addTo(map);
  }
}

// --- Update Dotted Sea-level Guide Line ---
function updateBoundary() {
  const declination = getSolarDeclination(selectedDay);
  const refractionAtHorizon = enableRefraction ? getRefractionDegrees(-0.567) : 0.0;
  const sunSemiDiameter = 0.267;
  const criticalLat = 90 - declination - sunSemiDiameter - refractionAtHorizon;
  
  if (boundaryLine) map.removeLayer(boundaryLine);
  if (labelMarker) map.removeLayer(labelMarker);
  
  // Dotted line at theoretical sea-level border
  boundaryLine = L.polyline([
    [criticalLat, -20.0],
    [criticalLat, 50.0]
  ], {
    color: '#e2e8f0',
    weight: 1.0,
    dashArray: '4, 6',
    opacity: 0.5,
    interactive: false
  }).addTo(map);
  
  labelMarker = L.marker([criticalLat, 20.0], {
    icon: L.divIcon({
      className: 'boundary-label',
      html: `<div style="color: #e2e8f0; font-family: 'Inter', sans-serif; font-size: 10px; font-weight: 500; white-space: nowrap; text-shadow: 0 1px 3px rgba(0,0,0,0.8); background: rgba(15,23,42,0.8); border: 1px solid rgba(255,255,255,0.1); padding: 2px 5px; border-radius: 4px; pointer-events: none; width: max-content;">Havsnivågräns: ${criticalLat.toFixed(2)}°N</div>`,
      iconSize: [0, 0],
      iconAnchor: [90, 8]
    }),
    interactive: false
  }).addTo(map);
}

// --- Map Click Analysis (Exact Real-Time Query from Open-Meteo API) ---
async function analyzeLocation(latlng, customName = null, presetElevation = null) {
  lastClickedLatLng = latlng;
  
  if (activeMarker) map.removeLayer(activeMarker);
  
  const activeIcon = L.divIcon({
    className: 'active-pin',
    html: `<div style="width: 16px; height: 16px; background: #ea580c; border: 3px solid #fff; border-radius: 50%; box-shadow: 0 0 12px #ea580c; cursor: pointer;"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8]
  });
  
  activeMarker = L.marker(latlng, { icon: activeIcon }).addTo(map);
  
  // Show UI Loading State
  loadingOverlay.classList.add('active');
  detailsPlaceholder.style.display = 'none';
  detailsContent.style.display = 'block';
  
  const lat = latlng.lat;
  const lng = latlng.lng;
  
  // Formulate coordinates array for the 100km profile due North (21 points)
  const coords = [];
  coords.push({ lat, lng });
  
  for (let i = 1; i <= 20; i++) {
    const latN = lat + i * 0.044966; // 5km steps
    coords.push({ lat: latN, lng });
  }
  
  const pts = coords.map(c => [c.lat, c.lng]);
  
  // Query Copernicus DEM API (elevation-api.eu) for exact real-time elevation profile
  const apiUrl = `https://www.elevation-api.eu/v1/elevation?pts=${JSON.stringify(pts)}`;
  
  let elevations = [];
  try {
    const response = await fetch(apiUrl);
    if (!response.ok) throw new Error("API Request Failed");
    const data = await response.json();
    
    // Map values to rounded integers
    elevations = (data.elevations || []).map(el => Math.round(el || 0));
    
    if (presetElevation !== null && elevations.length > 0) {
      elevations[0] = presetElevation;
    }
    
    locSource.textContent = "Källa: Live API (90m upplösning)";
    locSource.style.color = "var(--accent-success)";
  } catch (error) {
    console.error("Kunde inte hämta höjddata från API, faller tillbaka på gitterdatabas:", error);
    // Fallback to local grid database if offline or API rate-limited
    elevations = coords.map(c => getElevationFromGrid(c.lat, c.lng));
    if (presetElevation !== null) elevations[0] = presetElevation;
    
    locSource.textContent = "Källa: Lokal databas (Fallback - API-gräns nådd)";
    locSource.style.color = "var(--accent-sun)";
  } finally {
    loadingOverlay.classList.remove('active');
  }
  
  const h0 = elevations[0] || 0;
  
  // Observer profile points
  const profilePoints = [];
  profilePoints.push({
    distanceM: 0,
    elevation: h0,
    relHeight: h0
  });
  
  for (let i = 1; i <= 20; i++) {
    const distM = i * 5000;
    const hi = elevations[i] || 0;
    
    const curveDrop = (distM * distM) / (2 * EARTH_RADIUS);
    const relHeight = hi - curveDrop;
    
    profilePoints.push({
      distanceM: distM,
      elevation: hi,
      relHeight: relHeight
    });
  }
  
  // --- Physics Calculations ---
  const declination = getSolarDeclination(selectedDay);
  const geomAlt = lat + declination - 90;
  const sunSemiDiameter = 0.267;
  const trueLimbAlt = geomAlt + sunSemiDiameter;
  const trueCenterAlt = geomAlt;
  
  const refractionLimb = enableRefraction ? getRefractionDegrees(trueLimbAlt) : 0;
  const refractionCenter = enableRefraction ? getRefractionDegrees(trueCenterAlt) : 0;
  
  const appLimbAlt = trueLimbAlt + refractionLimb;
  const appCenterAlt = trueCenterAlt + refractionCenter;
  
  const dip = enableElevation ? getHorizonDipDegrees(h0) : 0;
  const horizonAlt = -dip;
  
  // --- Obstruction Check ---
  let isBlocked = false;
  let blockingIndex = -1;
  
  for (let i = 1; i <= 20; i++) {
    const p = profilePoints[i];
    const sunRayHeight = h0 + p.distanceM * Math.tan(appLimbAlt * Math.PI / 180);
    
    if (enableObstruction && p.relHeight > sunRayHeight && !isBlocked) {
      isBlocked = true;
      blockingIndex = i;
    }
  }
  
  // Determine overall visibility status
  let status = "not-visible";
  let statusText = "Inte synlig";
  
  if (appLimbAlt < horizonAlt) {
    status = "not-visible";
    statusText = "Inte synlig (Under horisonten)";
  } else if (isBlocked) {
    status = "blocked";
    statusText = "Blockerad (av berg i norr)";
  } else if (appCenterAlt < horizonAlt) {
    status = "partial";
    statusText = "Delvis synlig (Bara övre kanten)";
  } else {
    status = "visible";
    statusText = "Fullt synlig";
  }
  
  // --- Update Sidebar UI ---
  locCoords.textContent = `${lat.toFixed(3)}°N, ${lng.toFixed(3)}°E`;
  
  locStatusBadge.className = `status-badge ${status}`;
  locStatusText.textContent = statusText;
  
  valElevation.textContent = `${Math.round(h0)} m`;
  valDip.textContent = `${dip.toFixed(2)}°`;
  valGeomAlt.textContent = `${geomAlt.toFixed(2)}°`;
  valAppAlt.textContent = `${appLimbAlt.toFixed(2)}°`;
  
  // --- Render SVG Profile ---
  renderProfileSVG(profilePoints, h0, appLimbAlt, horizonAlt, isBlocked, blockingIndex);
}

// --- SVG Profile Graph Renderer ---
function renderProfileSVG(points, h0, sunAlt, horizonAlt, isBlocked, blockingIndex) {
  profileChart.innerHTML = '';
  
  const svgW = 300;
  const svgH = 140;
  const padL = 30;
  const padR = 270;
  const padT = 20;
  const padB = 120;
  
  let maxH = h0;
  let minH = -785;
  
  points.forEach(p => {
    if (p.relHeight > maxH) maxH = p.relHeight;
    if (p.relHeight < minH) minH = p.relHeight;
  });
  
  const yValMin = minH - 100;
  const yValMax = Math.max(1200, maxH + 100);
  const ySpan = yValMax - yValMin;
  
  function getX(distM) {
    return padL + (distM / 100000) * (padR - padL);
  }
  
  function getY(relHeight) {
    const fraction = (relHeight - yValMin) / ySpan;
    return padB - fraction * (padB - padT);
  }
  
  // 1. Draw Ocean (Sea-level curve)
  const seaPathData = [];
  for (let d = 0; d <= 100000; d += 2000) {
    const drop = (d * d) / (2 * EARTH_RADIUS);
    seaPathData.push(`${getX(d)},${getY(-drop)}`);
  }
  
  const seaPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  seaPath.setAttribute('d', `M${getX(0)},${getY(0)} L` + seaPathData.join(' L') + ` L${getX(100000)},${getY(yValMin)} L${getX(0)},${getY(yValMin)} Z`);
  seaPath.setAttribute('class', 'svg-sea');
  profileChart.appendChild(seaPath);
  
  // 2. Draw Terrain Profile
  const terrainPathData = points.map(p => `${getX(p.distanceM)},${getY(p.relHeight)}`);
  const terrainPathStr = `M${getX(0)},${getY(yValMin)} L` + terrainPathData.join(' L') + ` L${getX(100000)},${getY(yValMin)} Z`;
  
  const terrainPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  terrainPath.setAttribute('d', terrainPathStr);
  terrainPath.setAttribute('class', 'svg-terrain');
  profileChart.appendChild(terrainPath);
  
  // 3. Draw Sun Ray and Sun
  const sunDist = 100000;
  const sunHeight = h0 + sunDist * Math.tan(sunAlt * Math.PI / 180);
  const sunX = getX(sunDist);
  const sunY = getY(sunHeight);
  
  // Draw Sun Circle
  const sunCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  sunCircle.setAttribute('cx', sunX);
  sunCircle.setAttribute('cy', sunY);
  sunCircle.setAttribute('r', 9);
  sunCircle.setAttribute('class', 'svg-sun');
  if (isBlocked || sunAlt < horizonAlt) {
    sunCircle.style.opacity = '0.2';
    sunCircle.style.fill = '#475569';
    sunCircle.style.filter = 'none';
  }
  profileChart.appendChild(sunCircle);
  
  // Draw Ray Line
  const rayLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  rayLine.setAttribute('x1', getX(0));
  rayLine.setAttribute('y1', getY(h0));
  
  if (isBlocked && blockingIndex > 0) {
    const blockPoint = points[blockingIndex];
    const blockX = getX(blockPoint.distanceM);
    const blockY = getY(blockPoint.relHeight);
    
    rayLine.setAttribute('x2', blockX);
    rayLine.setAttribute('y2', blockY);
    rayLine.setAttribute('class', 'svg-ray blocked');
    
    const shadowLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    shadowLine.setAttribute('x1', blockX);
    shadowLine.setAttribute('y1', blockY);
    shadowLine.setAttribute('x2', sunX);
    shadowLine.setAttribute('y2', sunY);
    shadowLine.setAttribute('style', 'stroke: #ef4444; stroke-width: 1; stroke-dasharray: 2, 4; opacity: 0.4;');
    profileChart.appendChild(shadowLine);
  } else {
    rayLine.setAttribute('x2', sunX);
    rayLine.setAttribute('y2', sunY);
    rayLine.setAttribute('class', `svg-ray ${sunAlt >= horizonAlt ? 'clear' : 'blocked'}`);
  }
  profileChart.appendChild(rayLine);
  
  // 4. Draw Observer Marker
  const obsCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  obsCircle.setAttribute('cx', getX(0));
  obsCircle.setAttribute('cy', getY(h0));
  obsCircle.setAttribute('r', 3);
  obsCircle.setAttribute('fill', '#38bdf8');
  profileChart.appendChild(obsCircle);
  
  // Helper for text
  function addText(x, y, text, align = 'start', color = 'var(--text-secondary)') {
    const textNode = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    textNode.setAttribute('x', x);
    textNode.setAttribute('y', y);
    textNode.setAttribute('text-anchor', align);
    textNode.setAttribute('class', 'svg-text');
    textNode.style.fill = color;
    textNode.textContent = text;
    profileChart.appendChild(textNode);
  }
  
  addText(getX(0), getY(h0) - 8, "Du", 'middle', '#38bdf8');
  addText(getX(50000), 135, "Avstånd norrut (100 km)", 'middle', 'var(--text-muted)');
  addText(sunX - 15, sunY - 4, "Sol", 'end', (isBlocked || sunAlt < horizonAlt) ? 'var(--text-muted)' : 'var(--accent-sun-light)');
  addText(getX(85000), getY(yValMin) - 16, "Havsnivå (krökt)", 'end', 'rgba(56, 189, 248, 0.3)');
  
  addText(padL, padB + 12, "0 km", 'middle');
  addText(padR, padB + 12, "100 km", 'middle');
}

// --- Local High-Resolution Analysis ---

function clearLocalCalculation() {
  localCalcActive = false;
  if (localCalcTimeout) {
    clearTimeout(localCalcTimeout);
    localCalcTimeout = null;
  }
  
  // Reset UI
  localProgressContainer.style.display = 'none';
  btnStartLocal.textContent = "Starta lokal beräkning";
  
  // Restore background grid overlay
  updateGridOverlay();
}

async function startLocalCalculation() {
  if (localCalcActive) {
    clearLocalCalculation();
    return;
  }
  
  // Get viewport bounds
  const bounds = map.getBounds();
  
  // Database boundaries and config
  const { latMin, latMax, latStep, lngMin, lngMax, lngStep, rows, cols } = ELEVATION_GRID;
  
  // Clip viewport to database boundaries
  const viewLatMin = Math.max(latMin, bounds.getSouth());
  const viewLatMax = Math.min(latMax, bounds.getNorth());
  const viewLngMin = Math.max(lngMin, bounds.getWest());
  const viewLngMax = Math.min(lngMax, bounds.getEast());
  
  // Check if viewport overlaps with our database region
  if (viewLatMin >= viewLatMax || viewLngMin >= viewLngMax) {
    alert("Vänligen zooma in på norra Skandinavien (mellan 64°N och 71°N) för att göra en lokal beräkning.");
    return;
  }
  
  // Calculate calcLod (level of detail for calculation) dynamically so the total points is always reasonable (approx. 500-1000 cells)
  const viewLngSpan = viewLngMax - viewLngMin;
  let calcLod = Math.max(0, Math.round(Math.log2((lngStep * 32) / viewLngSpan)));
  calcLod = Math.min(5, calcLod); // Limit max calcLod to 5 (approx. 60m spacing)
  
  const stepLat = latStep / Math.pow(2, calcLod);
  const stepLng = lngStep / Math.pow(2, calcLod);
  
  // Find range of cells in viewport
  const rMin = Math.max(0, Math.floor((latMax - viewLatMax) / stepLat));
  const rMax = Math.min(rows * Math.pow(2, calcLod) - 1, Math.ceil((latMax - viewLatMin) / stepLat));
  const cMin = Math.max(0, Math.floor((viewLngMin - lngMin) / stepLng));
  const cMax = Math.min(cols * Math.pow(2, calcLod) - 1, Math.ceil((viewLngMax - lngMin) / stepLng));
  
  const targetPoints = [];
  for (let r = rMin; r <= rMax; r++) {
    const lat = latMax - (r + 0.5) * stepLat;
    for (let c = cMin; c <= cMax; c++) {
      const lng = lngMin + (c + 0.5) * stepLng;
      
      const key = `${lat.toFixed(5)}_${lng.toFixed(5)}`;
      // Only query points that don't have exact API elevations saved yet!
      if (RAW_MEASURED_POINTS[key] === undefined) {
        // Also map to grid index of base grid for backwards compatibility snapping
        const baseR = Math.round((latMax - lat) / latStep);
        const baseC = Math.round((lng - lngMin) / lngStep);
        const baseIdx = baseR * cols + baseC;
        targetPoints.push({ lat, lng, key, baseIdx });
      }
    }
  }
  
  const totalPoints = targetPoints.length;
  
  if (totalPoints === 0) {
    alert("Alla gitterpunkter i denna vy är redan uppdaterade med API-data med högsta precision.");
    return;
  }
  
  if (totalPoints > 2000) {
    alert(`Det finns för många celler i din nuvarande vy (${totalPoints} st). Vänligen zooma in mer på det område du vill mäta innan du startar API-beräkningen.`);
    return;
  }
  
  // UI Update
  localCalcActive = true;
  btnStartLocal.textContent = "Avbryt beräkning";
  
  localProgressContainer.style.display = 'flex';
  localProgressBar.style.width = '0%';
  localProgressText.textContent = "Förbereder...";
  localStatusMessage.textContent = `Mäter och sparar ${totalPoints} punkter i omgångar...`;
  localStatusMessage.style.color = 'var(--text-secondary)';
  btnCancelLocal.textContent = "Avbryt";
  
  const chunkSize = 300;
  let completedPoints = 0;
  
  const sleep = ms => new Promise(resolve => {
    localCalcTimeout = setTimeout(resolve, ms);
  });
  
  async function processChunks() {
    const totalChunks = Math.ceil(totalPoints / chunkSize);
    let chunkIndex = 0;
    
    for (let i = 0; i < totalPoints; i += chunkSize) {
      if (!localCalcActive) return;
      
      chunkIndex++;
      const chunk = targetPoints.slice(i, i + chunkSize);
      
      // Update UI with current status
      localStatusMessage.textContent = `Anropar API (omgång ${chunkIndex} av ${totalChunks}, ${chunk.length} punkter)...`;
      localStatusMessage.style.color = 'var(--accent-sun-light)';
      
      const pts = chunk.map(p => [p.lat, p.lng]);
      const apiUrl = `https://www.elevation-api.eu/v1/elevation?pts=${JSON.stringify(pts)}`;
      
      console.log(`[API] Anropar elevation-api.eu för ${chunk.length} punkter (omgång ${chunkIndex}/${totalChunks})...`);
      
      let success = false;
      let apiElevations = [];
      
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const res = await fetch(apiUrl);
          if (res.status === 429) {
            console.warn(`[API] Fick status 429. Väntar 3 sekunder (försök ${attempt}/3)...`);
            localStatusMessage.textContent = `Väntar pga rate-limit (försök ${attempt}/3)...`;
            await sleep(3000);
            continue;
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          
          const dataRes = await res.json();
          apiElevations = dataRes.elevations || [];
          success = true;
          break;
        } catch (err) {
          console.error(`[API] Försök ${attempt} misslyckades:`, err);
          localStatusMessage.textContent = `Fel vid anrop (försök ${attempt}/3)...`;
          await sleep(1500);
        }
      }
      
      if (success) {
        console.log(`[API] Svar mottaget. Hämtade ${apiElevations.length} punkter.`);
        
        let updatedCount = 0;
        for (let k = 0; k < chunk.length; k++) {
          const pt = chunk[k];
          const el = apiElevations[k];
          if (el !== undefined && el !== null) {
            const roundedEl = Math.round(el);
            
            // Save to RAW_MEASURED_POINTS
            RAW_MEASURED_POINTS[pt.key] = roundedEl;
            
            // Also update the base grid point for backwards compatibility and fallback matching
            if (pt.baseIdx >= 0 && pt.baseIdx < ELEVATION_GRID.data.length) {
              const baseR = Math.floor(pt.baseIdx / cols);
              const baseC = pt.baseIdx % cols;
              const gridLat = latMax - baseR * latStep;
              const gridLng = lngMin + baseC * lngStep;
              // Only snap if it is close enough to the base grid cell center
              if (Math.abs(pt.lat - gridLat) < latStep * 0.1 && Math.abs(pt.lng - gridLng) < lngStep * 0.1) {
                ELEVATION_GRID.data[pt.baseIdx] = roundedEl;
              }
            }
            updatedCount++;
          }
        }
        
        // Propagera mätningar uppåt till alla föräldranivåer (L=0..5)
        propagateMeasuredPoints();
        
        // Spara enbart de uppdaterade koordinaterna till localStorage
        localStorage.setItem('midnattssolskarta_measured_points', JSON.stringify(RAW_MEASURED_POINTS));
        
        // Uppdatera även det gamla formatet för eventuell bakåtkompatibilitet
        localStorage.setItem('midnattssolskarta_elevation_data', JSON.stringify(ELEVATION_GRID.data));
        
        // Uppdatera kartans överlägg
        updateGridOverlay();
        
        localStatusMessage.textContent = `Sparade ${updatedCount} nya punkter i databasen...`;
        localStatusMessage.style.color = 'var(--text-secondary)';
      } else {
        console.error("[API] Omgången misslyckades helt efter 3 försök.");
        alert("Kunde inte hämta data från API:et. Kontrollera din internetuppkoppling eller försök igen senare.");
        clearLocalCalculation();
        return;
      }
      
      completedPoints += chunk.length;
      const progressPct = Math.round((completedPoints / totalPoints) * 100);
      localProgressBar.style.width = `${progressPct}%`;
      localProgressText.textContent = `Framsteg: ${progressPct}%`;
      
      await sleep(150); // rate limit delay
    }
    
    // Finished!
    localCalcActive = false;
    btnStartLocal.textContent = "Starta lokal beräkning";
    btnCancelLocal.textContent = "Återställ sparade";
    localProgressText.textContent = "Klar!";
    localProgressBar.style.width = '100%';
    localStatusMessage.textContent = `Lyckades uppdatera ${totalPoints} punkter via API (detaljnivå ${calcLod}).`;
    localStatusMessage.style.color = 'var(--accent-success)';
    
    // Reload clicked point details with new elevation
    if (lastClickedLatLng) {
      analyzeLocation(lastClickedLatLng);
    }
  }
  
  processChunks();
}

function updateDateState(day, sharpen = false) {
  selectedDay = day;
  dateSlider.value = day;
  dateLabel.textContent = getReadableDate(day);
  updateBoundary();
  updateGridOverlay(!sharpen);
  if (lastClickedLatLng) {
    analyzeLocation(lastClickedLatLng);
  }
}

// --- Event Listeners ---

dateSlider.addEventListener('input', (e) => {
  updateDateState(parseInt(e.target.value), false);
});

dateSlider.addEventListener('change', (e) => {
  updateDateState(parseInt(e.target.value), true);
});

btnDatePrev.addEventListener('click', () => {
  if (selectedDay > 152) {
    updateDateState(selectedDay - 1, true);
  }
});

btnDateNext.addEventListener('click', () => {
  if (selectedDay < 202) {
    updateDateState(selectedDay + 1, true);
  }
});

refractionToggle.addEventListener('change', (e) => {
  enableRefraction = e.target.checked;
  refractionSubcontrols.style.display = enableRefraction ? 'flex' : 'none';
  updateBoundary();
  updateGridOverlay();
  if (lastClickedLatLng) {
    analyzeLocation(lastClickedLatLng);
  }
});

tempSlider.addEventListener('input', (e) => {
  selectedTemp = parseInt(e.target.value);
  tempLabel.textContent = `${selectedTemp} °C`;
  updateBoundary();
  updateGridOverlay(true); // Low-res fast drag
  if (lastClickedLatLng) {
    analyzeLocation(lastClickedLatLng);
  }
});

tempSlider.addEventListener('change', () => {
  updateGridOverlay(false); // Sharpen on release
});

pressSlider.addEventListener('input', (e) => {
  selectedPressure = parseInt(e.target.value);
  pressLabel.textContent = `${selectedPressure} hPa`;
  updateBoundary();
  updateGridOverlay(true); // Low-res fast drag
  if (lastClickedLatLng) {
    analyzeLocation(lastClickedLatLng);
  }
});

pressSlider.addEventListener('change', () => {
  updateGridOverlay(false); // Sharpen on release
});

elevationToggle.addEventListener('change', (e) => {
  enableElevation = e.target.checked;
  updateBoundary();
  updateGridOverlay();
  if (lastClickedLatLng) {
    analyzeLocation(lastClickedLatLng);
  }
});

obstructionToggle.addEventListener('change', (e) => {
  enableObstruction = e.target.checked;
  updateGridOverlay();
  if (lastClickedLatLng) {
    analyzeLocation(lastClickedLatLng);
  }
});

map.on('click', (e) => {
  analyzeLocation(e.latlng);
});

// Update grid resolution when map moves or zooms
map.on('moveend', () => {
  updateGridOverlay();
});

// Local analysis button event listeners
btnStartLocal.addEventListener('click', () => {
  startLocalCalculation();
});

btnCancelLocal.addEventListener('click', () => {
  if (localCalcActive) {
    clearLocalCalculation();
  } else {
    // Om inte aktiv, men vi har sparad data i localStorage, kan vi rensa den!
    if (localStorage.getItem('midnattssolskarta_measured_points') || localStorage.getItem('midnattssolskarta_elevation_data')) {
      if (confirm("Vill du återställa databasen till originalet och ta bort alla sparade API-mätningar?")) {
        localStorage.removeItem('midnattssolskarta_measured_points');
        localStorage.removeItem('midnattssolskarta_elevation_data');
        location.reload(); // Ladda om sidan för att återställa originalgittret
      }
    } else {
      clearLocalCalculation();
    }
  }
});

// --- Initial Launch ---
refractionSubcontrols.style.display = enableRefraction ? 'flex' : 'none';
dateLabel.textContent = getReadableDate(selectedDay);
updateBoundary();
updateGridOverlay();
