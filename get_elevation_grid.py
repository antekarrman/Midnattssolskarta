import urllib.request
import json
import time
import socket

# Prevent socket hangs
socket.setdefaulttimeout(15)

# Grid Configuration (concentrated on Scandinavia midnight sun boundary)
lat_min, lat_max, lat_step = 64.0, 71.2, 0.08
lng_min, lng_max, lng_step = 10.0, 24.4, 0.16

# Generate grid coordinates
lat_points = []
lat = lat_min
while lat <= lat_max + 0.001:
    lat_points.append(round(lat, 3))
    lat += lat_step

lng_points = []
lng = lng_min
while lng <= lng_max + 0.001:
    lng_points.append(round(lng, 3))
    lng += lng_step

# Flatten list of coords
all_coords = []
for lat in lat_points:
    for lng in lng_points:
        all_coords.append((lat, lng))

total_points = len(all_coords)
print(f"Grid size: {len(lat_points)} latitudes x {len(lng_points)} longitudes = {total_points} points")

# Fetch in chunks of 80 (OpenTopoData limit is 100)
chunk_size = 80
elevations = []

start_time = time.time()

for idx in range(0, total_points, chunk_size):
    chunk = all_coords[idx:idx + chunk_size]
    
    # OpenTopoData uses pipe separator for coordinates
    locs_str = "|".join(f"{c[0]},{c[1]}" for c in chunk)
    
    # Use eudem25m (European DEM with 25m resolution)
    url = f"https://api.opentopodata.org/v1/eudem25m?locations={locs_str}"
    
    success = False
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=12) as response:
                data = json.loads(response.read().decode())
                
                # Extract elevations
                chunk_elevations = [r["elevation"] for r in data["results"]]
                # OpenTopoData might return None for some sea points; default to 0
                chunk_elevations = [round(el) if el is not None else 0 for el in chunk_elevations]
                
                elevations.extend(chunk_elevations)
                success = True
                break
        except Exception as e:
            print(f"Attempt {attempt+1} failed for chunk starting at index {idx}: {e}")
            time.sleep(3)
            
    if not success:
        print(f"ERROR: Chunk starting at {idx} failed completely. Filling with zeros.")
        elevations.extend([0] * len(chunk))
        
    progress = min(100, round((len(elevations) / total_points) * 100))
    print(f"Progress: {progress}% completed ({len(elevations)} / {total_points} points)")
    
    # OpenTopoData rate limit is 1 request per second. We sleep 1.2s to be completely safe.
    time.sleep(1.2)

print(f"Finished in {time.time() - start_time:.2f} seconds.")

# Save as JS file
js_content = f"""// Auto-generated elevation data grid for Scandinavia
const ELEVATION_GRID = {{
  latMin: {lat_min},
  latMax: {lat_max},
  latStep: {lat_step},
  lngMin: {lng_min},
  lngMax: {lng_max},
  lngStep: {lng_step},
  rows: {len(lat_points)},
  cols: {len(lng_points)},
  data: {json.dumps(elevations)}
}};
"""

with open("c:/Users/Ante/Documents/Scripts/Solkarta/elevation_data.js", "w", encoding="utf-8") as f:
    f.write(js_content)

print("Saved data to elevation_data.js successfully.")
