import json
import re

js_path = "c:/Users/Ante/Documents/Scripts/Solkarta/elevation_data.js"
with open(js_path, "r", encoding="utf-8") as f:
    js_content = f.read()

# Extract parameters using regex
rows = int(re.search(r"rows:\s*(\d+)", js_content).group(1))
cols = int(re.search(r"cols:\s*(\d+)", js_content).group(1))

# Extract the data list
data_match = re.search(r"data:\s*(\[[^\]]+\])", js_content)
grid_data = json.loads(data_match.group(1))

print(f"Loaded grid data with {len(grid_data)} elements. Rows: {rows}, Cols: {cols}")

# Reverse the rows vertically (Row 0 becomes Row rows-1, etc.)
reversed_data = []
for r in range(rows - 1, -1, -1):
    row_data = grid_data[r * cols : (r + 1) * cols]
    reversed_data.extend(row_data)

# Format the updated JS content
js_content_updated = re.sub(
    r"data:\s*\[[^\]]+\]",
    f"data: {json.dumps(reversed_data)}",
    js_content
)

with open(js_path, "w", encoding="utf-8") as f:
    f.write(js_content_updated)

print("Successfully reversed the grid rows vertically in elevation_data.js!")
