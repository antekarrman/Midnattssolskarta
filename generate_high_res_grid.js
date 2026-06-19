const fs = require('fs');

// Grid Configuration (High Resolution: 361 x 361 points)
// Bounds: 64.0°N to 71.2°N, 10.0°E to 24.4°E
const latMin = 64.0;
const latMax = 71.2;
const lngMin = 10.0;
const lngMax = 24.4;

const rows = 361;
const cols = 361;

const latStep = (latMax - latMin) / (rows - 1); // 7.2 / 360 = 0.02
const lngStep = (lngMax - lngMin) / (cols - 1); // 14.4 / 360 = 0.04

console.log(`Genererar högupplöst gitter...`);
console.log(`Upplösning: ${rows}x${cols} = ${rows * cols} punkter`);
console.log(`Stegstorlek: latStep=${latStep.toFixed(4)}°, lngStep=${lngStep.toFixed(4)}°`);

// Row 0 is latMax, Row 360 is latMin
const allCoords = [];
for (let r = 0; r < rows; r++) {
  const lat = latMax - r * latStep;
  for (let c = 0; c < cols; c++) {
    const lng = lngMin + c * lngStep;
    allCoords.push([lat, lng]);
  }
}

const totalPoints = allCoords.length;
const elevations = new Array(totalPoints).fill(0);
const chunkSize = 500; // 500 coordinates per request is safe for URL length and fast

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const startTime = Date.now();
  console.log(`Hämtar höjddata från elevation-api.eu i omgångar om ${chunkSize}...`);

  for (let idx = 0; idx < totalPoints; idx += chunkSize) {
    const chunk = allCoords.slice(idx, idx + chunkSize);
    
    // Format coordinates as [[lat,lng],[lat,lng],...]
    const url = `https://www.elevation-api.eu/v1/elevation?pts=${JSON.stringify(chunk)}`;
    
    let success = false;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch(url);
        if (res.status === 429) {
          console.warn(`\n[Rate Limit] API returnerade 429. Väntar 3 sekunder (Försök ${attempt}/4)...`);
          await sleep(3000);
          continue;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        
        const data = await res.json();
        if (!data.elevations) throw new Error("Ingen höjddata i svaret");
        
        for (let i = 0; i < chunk.length; i++) {
          elevations[idx + i] = Math.round(data.elevations[i] || 0);
        }
        success = true;
        break;
      } catch (err) {
        console.error(`\nFörsök ${attempt} misslyckades för grupp startande på index ${idx}: ${err.message}`);
        await sleep(2000);
      }
    }
    
    if (!success) {
      console.error(`\nFEL: Gruppen startande på index ${idx} misslyckades helt. Fyller med 0.`);
    }
    
    const progress = Math.min(100, Math.round(((idx + chunk.length) / totalPoints) * 100));
    process.stdout.write(`\rFramsteg: ${progress}% (${idx + chunk.length} / ${totalPoints} punkter)`);
    
    // We can query up to 10 requests per second. A 150ms sleep ensures we stay well below that.
    await sleep(150);
  }

  console.log(`\n\nHämtade alla punkter på ${((Date.now() - startTime) / 1000).toFixed(1)} sekunder.`);
  
  const jsContent = `// Auto-generated High-Resolution elevation data grid for Scandinavia
const ELEVATION_GRID = {
  latMin: ${latMin.toFixed(1)},
  latMax: ${latMax.toFixed(1)},
  latStep: ${latStep},
  lngMin: ${lngMin.toFixed(1)},
  lngMax: ${lngMax.toFixed(1)},
  lngStep: ${lngStep},
  rows: ${rows},
  cols: ${cols},
  data: ${JSON.stringify(elevations)}
};
`;

  const outputPath = 'c:/Users/Ante/Documents/Scripts/Solkarta/elevation_data.js';
  fs.writeFileSync(outputPath, jsContent, 'utf8');
  console.log(`Sparade högupplöst gitter till elevation_data.js!`);
}

run();
