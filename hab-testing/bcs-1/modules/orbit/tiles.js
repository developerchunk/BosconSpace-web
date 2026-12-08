// NASA GIBS imagery (public domain, CORS enabled), EPSG:4326 tile grid. Adapted from visuals/boscon-mesh-3d/tiles.js.
// Level z tile spans 288 / 2^z degrees, origin at (-180 lon, +90 lat), 512 px tiles.
// Only imagery is requested; no user data is sent. When offline every request fails and the caller keeps its procedural globe.
// No em dash anywhere (project rule).

const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best';

export const LAYERS = {
  day: { path: 'BlueMarble_NextGeneration/default/2004-08-01/500m', ext: 'jpeg' },
  night: { path: 'VIIRS_CityLights_2012/default/2012-01-01/500m', ext: 'jpg' },
};

export const tileDeg = (z) => 288 / (1 << z);
export function gridSize(z) {
  const d = tileDeg(z);
  return { cols: Math.ceil(360 / d), rows: Math.ceil(180 / d) };
}

// fetch queue shared by the module (the browser cache keeps tiles between mounts)
const MAX_ACTIVE = 6;
const queue = [];
let active = 0;
function pump() {
  while (active < MAX_ACTIVE && queue.length) {
    const job = queue.shift();
    if (job.stale()) { job.resolve(null); continue; }
    active++;
    fetch(job.url, { mode: 'cors', signal: job.signal })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
      .then(job.resolve, () => job.resolve(null))
      .finally(() => { active--; pump(); });
  }
}
function getTile(layer, z, y, x, stale, signal) {
  const url = `${GIBS}/${layer.path}/${z}/${y}/${x}.${layer.ext}`;
  return new Promise((resolve) => { queue.push({ url, resolve, stale, signal }); pump(); });
}

// Paint a whole layer at level z into an equirectangular canvas (360 x 180 degrees). Returns the number of tiles drawn.
export async function paintGlobal(layer, z, canvas, { stale = () => false, signal } = {}) {
  const d = tileDeg(z);
  const { cols, rows } = gridSize(z);
  const g = canvas.getContext('2d');
  const ts = d * (canvas.width / 360);
  let ok = 0;
  const jobs = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      jobs.push(getTile(layer, z, y, x, stale, signal)
        .then((b) => (b && !stale() ? createImageBitmap(b) : null))
        .then((bm) => { if (!bm) return; if (!stale()) { g.drawImage(bm, x * ts, y * ts, ts, ts); ok++; } bm.close(); })
        .catch(() => {}));
    }
  }
  await Promise.all(jobs);
  return ok;
}
