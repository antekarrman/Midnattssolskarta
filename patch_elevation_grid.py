import urllib.request
import json
import time
import re

# Read current JS file
js_path = "c:/Users/Ante/Documents/Scripts/Solkarta/elevation_data.js"
with open(js_path, "r", encoding="utf-8") as f:
    js_content = f.read()

# Extract parameters using regex
lat_min = float(re.search(r"latMin:\s*([\d\.-]+)", js_content).group(1))
lat_max = float(re.search(r"latMax:\s*([\d\.-]+)", js_content).group(1))
lat_step = float(re.search(r"latStep:\s*([\d\.-]+)", js_content).group(1))
lng_min = float(re.search(r"lngMin:\s*([\d\.-]+)", js_content).group(1))
lng_max = float(re.search(r"lngMax:\s*([\d\.-]+)", js_content).group(1))
lng_step = float(re.search(r"lngStep:\s*([\d\.-]+)", js_content).group(1))
rows = int(re.search(r"rows:\s*(\d+)", js_content).group(1))
cols = int(re.search(r"cols:\s*(\d+)", js_content).group(1))

# Extract the data list
data_match = re.search(r"data:\s*(\[[^\]]+\])", js_content)
grid_data = json.loads(data_match.group(1))

print(f"Loaded grid: {rows}x{cols} ({len(grid_data)} points)")

# Find indices of zeros
zero_indices = [i for i, val in enumerate(grid_data) if val == 0]
print(f"Found {len(zero_indices)} points with zero elevation (includes sea and failed chunks)")

# Map indices to coordinates
zero_coords = []
for idx in zero_indices:
    r = idx // cols
    c = idx % cols
    lat = round(lat_max - r * lat_step, 2)
    lng = round(lng_min + c * lng_step, 2)
    zero_coords.append((idx, lat, lng))

# Re-fetch zero points in chunks of 80 with a safe 1.5s delay
chunk_size = 80
updated_count = 0

for i in range(0, len(zero_coords), chunk_size):
    chunk = zero_coords[i:i + chunk_size]
    
    lats_str = ",".join(str(c[1]) for c in chunk)
    lngs_str = ",".join(str(c[2]) for c in chunk)
    
    url = f"https://api.open-meteo.com/v1/elevation?latitude={lats_str}&longitude={lngs_str}"
    
    success = False
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=10) as response:
                res_data = json.loads(response.read().decode())
                api_elevations = res_data["elevation"]
                
                # Apply updates
                for item, el in zip(chunk, api_elevations):
                    idx = item[0]
                    grid_data[idx] = round(el)
                    if el > 0:
                        updated_count += 1
                        
                success = True
                break
        except Exception as e:
            print(f"Attempt {attempt+1} failed for chunk starting at {i}: {e}")
            time.sleep(3)
            
    if success:
        print(f"Processed {i + len(chunk)} / {len(zero_coords)} zero points. Updated {updated_count} so far.")
    else:
        print(f"Failed to fetch chunk starting at {i}.")
        
    time.sleep(1.5) # generous sleep to avoid rate limiting

# Write updated data back
js_content_updated = f"""// Auto-generated elevation data grid for Scandinavia
const ELEVATION_GRID = {{
  latMin: {lat_min},
  latMax: {lat_max},
  latStep: {lat_step},
  lngMin: {lng_min},
  lngMax: {lng_max},
  lngStep: {lng_step},
  rows: {rows},
  cols: {cols},
  data: {json.dumps(grid_data)}
}};
"""

with open(js_path, "w", encoding="utf-8") as f:
    f.write(js_content_updated)

print(f"Patched and saved. Total updated from 0 to positive height: {updated_count}")
