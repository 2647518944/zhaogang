// 生成静态完整世界地图（Natural Earth 椭圆投影）SVG 路径资产。
// 运行：node scripts/gen-world-map.mjs
// 数据：Natural Earth 官方 ne_110m_land.geojson（已在反经线 ±180° 裁切，无横贯接缝）。
// 输出：client/src/assets/worldLand.gen.ts（陆地路径 + 投影常量），
// 前端用同一套投影函数把作品经纬度换算成坐标点位置。
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const DATA_URL =
  'https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_110m_land.geojson';

// Natural Earth 投影（与 d3-geo naturalEarth1Raw 一致），输入弧度。
function neRaw(lambda, phi) {
  const phi2 = phi * phi;
  const phi4 = phi2 * phi2;
  const x =
    lambda *
    (0.8707 -
      0.131979 * phi2 +
      phi4 * (-0.013791 + phi4 * (0.003971 * phi2 - 0.001529 * phi4)));
  const y =
    phi *
    (1.007226 +
      phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4)));
  return [x, y];
}

const NE_X_MAX = Math.PI * 0.8707; // 赤道边缘 x 极值
const NE_Y_MAX = neRaw(0, Math.PI / 2)[1]; // 极点 y 极值
const WORLD_W = 1000;
const WORLD_H = +(WORLD_W * (NE_Y_MAX / NE_X_MAX)).toFixed(2);

function project(lng, lat) {
  const [x, y] = neRaw((lng * Math.PI) / 180, (lat * Math.PI) / 180);
  return [
    +(((x / NE_X_MAX) * 0.5 + 0.5) * WORLD_W).toFixed(2),
    +(((0.5 - (y / NE_Y_MAX) * 0.5)) * WORLD_H).toFixed(2),
  ];
}

// 收集 GeoJSON 中所有多边形环（含孔洞）。
function collectRings(geom, rings) {
  if (!geom) return;
  if (geom.type === 'Polygon') geom.coordinates.forEach((r) => rings.push(r));
  else if (geom.type === 'MultiPolygon')
    geom.coordinates.forEach((p) => p.forEach((r) => rings.push(r)));
  else if (geom.type === 'GeometryCollection')
    geom.geometries.forEach((g) => collectRings(g, rings));
}

const res = await fetch(DATA_URL);
if (!res.ok) throw new Error(`下载地图数据失败：${res.status}`);
const geo = await res.json();

const rings = [];
if (geo.type === 'FeatureCollection')
  geo.features.forEach((f) => collectRings(f.geometry, rings));
else if (geo.type === 'Feature') collectRings(geo.geometry, rings);
else collectRings(geo, rings);

let d = '';
let pointCount = 0;
for (const ring of rings) {
  if (ring.length < 3) continue;
  ring.forEach(([lng, lat], i) => {
    const [x, y] = project(lng, lat);
    d += `${i === 0 ? 'M' : 'L'}${x} ${y}`;
    pointCount++;
  });
  d += 'Z';
}

const out = `// 由 scripts/gen-world-map.mjs 自动生成，请勿手改。
// Natural Earth 椭圆投影，完整世界（含南北极），viewBox ${WORLD_W}×${WORLD_H}。
export const WORLD_W = ${WORLD_W};
export const WORLD_H = ${WORLD_H};
export const NE_X_MAX = ${NE_X_MAX};
export const NE_Y_MAX = ${NE_Y_MAX};
export const WORLD_LAND_PATH =
  '${d}';
`;

const outPath = resolve(ROOT, 'client/src/assets/worldLand.gen.ts');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, out, 'utf8');
console.log(
  `OK rings=${rings.length} points=${pointCount} viewBox=${WORLD_W}x${WORLD_H} bytes=${out.length}`,
);