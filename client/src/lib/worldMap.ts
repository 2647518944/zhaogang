// 世界地图投影工具：与 scripts/gen-world-map.mjs 使用同一套 Natural Earth 公式，
// 保证 SVG 陆地与作品坐标点落在同一坐标系。
import {
  WORLD_W,
  WORLD_H,
  NE_X_MAX,
  NE_Y_MAX,
  WORLD_LAND_PATH,
} from '@client/src/assets/worldLand.gen';

export { WORLD_W, WORLD_H, WORLD_LAND_PATH };

/** 经纬度 → SVG viewBox 坐标（含完整南北极的椭圆投影）。 */
export function projectWorld(lng: number, lat: number): [number, number] {
  const lambda = (lng * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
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
  return [
    ((x / NE_X_MAX) * 0.5 + 0.5) * WORLD_W,
    (0.5 - (y / NE_Y_MAX) * 0.5) * WORLD_H,
  ];
}