import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Compass, Film, Minus, Mountain, Plus, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { getArtworks, getLocationMarkers } from '@client/src/api/portfolio';
import type { Artwork, LocationMarker } from '@shared/api.interface';
import Image from '@client/src/components/ui/image';
import Lightbox from '@client/src/components/Lightbox';

interface Props {
  className?: string;
}

const MIN_ZOOM = 1;
// 上限够放大到街道级别：屏幕上一像素约十几米。
const MAX_ZOOM = 2048;
const ZOOM_STEP = 1.6;
const TILE = 256;
// Esri 暗色底图：免 key、全球覆盖到县级/街道级，与站点的深色底完全贴合。
const TILE_URL = (x: number, y: number, z: number) =>
  `https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${y}/${x}`;
const LABEL_URL = (x: number, y: number, z: number) =>
  `https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/${z}/${y}/${x}`;

/** 经纬度 → Web Mercator 归一化坐标（0..1）。 */
const toUnit = (lng: number, lat: number): [number, number] => {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const s = Math.sin((clamped * Math.PI) / 180);
  const x = (lng + 180) / 360;
  const y = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  return [x, y];
};

/** Mercator 归一化坐标 → 经纬度。 */
const toLngLat = (ux: number, uy: number): [number, number] => {
  const lng = ux * 360 - 180;
  const n = Math.PI - 2 * Math.PI * uy;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return [lng, lat];
};

const wrapLng = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;

const TravelMap: React.FC<Props> = ({ className }) => {
  const { data: markers = [] } = useQuery({
    queryKey: ['location-markers'],
    queryFn: getLocationMarkers,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  const [activeLocation, setActiveLocation] = useState<LocationMarker | null>(null);
  const [locationArtworks, setLocationArtworks] = useState<Artwork[]>([]);
  const [panelLoading, setPanelLoading] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  /* ---------- 地图缩放 / 平移 ---------- */
  // 视图 = 画布中心经纬度 + 倍率（1× 时整个世界宽度正好铺满容器）。
  // 底图用真实地图瓦片（Web Mercator），放大到县级、街道级都是原生清晰度。
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [mapSize, setMapSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ lng: 0, lat: 0, zoom: MIN_ZOOM });
  const viewRef = useRef(view);
  const zoom = view.zoom;
  const [panning, setPanning] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseLng: number;
    baseLat: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const commitView = (next: { lng: number; lat: number; zoom: number }) => {
    viewRef.current = next;
    setView(next);
  };

  // 只保证垂直方向不跑出世界范围（水平方向地球是环绕的，可以无限横向拖动）。
  const clampView = (next: { lng: number; lat: number; zoom: number }) => {
    const w = mapSize.w || 1000;
    const h = mapSize.h || 520;
    const worldW = w * next.zoom;
    const halfH = Math.min(0.49, h / 2 / worldW);
    const [, cyU] = toUnit(next.lng, next.lat);
    const clampedY = Math.max(halfH, Math.min(1 - halfH, cyU));
    const lat = toLngLat(0, clampedY)[1];
    return { lng: wrapLng(next.lng), lat, zoom: next.zoom };
  };

  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const sync = () => setMapSize({ w: el.clientWidth, h: el.clientHeight });
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const metrics = useMemo(() => {
    const w = mapSize.w;
    const h = mapSize.h;
    const worldW = w * view.zoom;
    const [cxU, cyU] = toUnit(view.lng, view.lat);
    return { w, h, worldW, cxU, cyU };
  }, [mapSize, view]);

  // 坐标点布局：按当前视图直接算屏幕像素位置（不整体缩放图层，
  // 所以放大到任意倍数都清晰）。同一像素附近（现实里相距几公里）的点
  // 在放大后会互相压住，这里把它们沿小圆环扇开，并保留引线指回真实位置。
  const markerLayout = useMemo(() => {
    const { w, h, worldW, cxU, cyU } = metrics;
    const pts = markers.map((marker) => {
      const [ux, uy] = toUnit(marker.longitude, marker.latitude);
      // 经度环绕：取离视图中心最近的那个等价位置
      let dx = ux - cxU;
      dx -= Math.round(dx);
      return {
        marker,
        x: w / 2 + dx * worldW,
        y: h / 2 + (uy - cyU) * worldW,
        dx: 0,
        dy: 0,
        angle: 0,
        dist: 0,
        spread: false,
      };
    });
    if (!w || !h || zoom <= MIN_ZOOM || pts.length < 2) return pts;

    const threshold = 14; // 屏幕上小于 14px 视为压在了一起
    const grouped = new Array(pts.length).fill(false);
    for (let i = 0; i < pts.length; i += 1) {
      if (grouped[i]) continue;
      const group = [i];
      grouped[i] = true;
      for (let j = i + 1; j < pts.length; j += 1) {
        if (grouped[j]) continue;
        if (Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y) < threshold) {
          group.push(j);
          grouped[j] = true;
        }
      }
      if (group.length < 2) continue;
      const radius = 16; // 扇开后屏幕上的间距约为 16px
      group.forEach((idx, k) => {
        const angle = -Math.PI / 2 + (k * 2 * Math.PI) / group.length;
        pts[idx].dx = Math.cos(angle) * radius;
        pts[idx].dy = Math.sin(angle) * radius;
        pts[idx].angle = (angle * 180) / Math.PI;
        pts[idx].dist = radius;
        pts[idx].spread = true;
      });
    }
    return pts;
  }, [markers, metrics, zoom]);

  // 瓦片网格：层级随倍率提升，所以放大不会糊。
  const tiles = useMemo(() => {
    const { w, h, worldW, cxU, cyU } = metrics;
    if (!w || !h) return { z: 0, items: [] as { key: string; x: number; y: number; left: number; top: number; size: number; z: number }[] };
    const z = Math.max(1, Math.min(18, Math.ceil(Math.log2(worldW / TILE))));
    const t = TILE * 2 ** z;
    const k = worldW / t;
    const px0 = cxU * t - w / 2 / k;
    const py0 = cyU * t - h / 2 / k;
    const x0 = Math.floor(px0 / TILE);
    const y0 = Math.floor(py0 / TILE);
    const x1 = Math.floor((px0 + w / k) / TILE);
    const y1 = Math.floor((py0 + h / k) / TILE);
    const max = 2 ** z;
    const items: { key: string; x: number; y: number; left: number; top: number; size: number; z: number }[] = [];
    for (let ty = y0; ty <= y1; ty += 1) {
      if (ty < 0 || ty >= max) continue;
      for (let tx = x0; tx <= x1; tx += 1) {
        const wrapped = ((tx % max) + max) % max;
        items.push({
          key: `${z}/${tx}/${ty}`,
          x: wrapped,
          y: ty,
          left: (tx * TILE - px0) * k,
          top: (ty * TILE - py0) * k,
          size: TILE * k + 0.75,
          z,
        });
      }
    }
    return { z, items };
  }, [metrics]);

  // 以 focus（相对地图左上角）为锚点缩放，锚点下的位置保持不动。
  const applyZoom = (next: number, focus?: { x: number; y: number }) => {
    const v = viewRef.current;
    const z1 = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    if (Math.abs(z1 - v.zoom) < 0.0005) return;

    if (z1 === MIN_ZOOM) {
      commitView({ lng: 0, lat: 0, zoom: MIN_ZOOM });
      return;
    }

    const el = mapRef.current;
    const w = el?.clientWidth || 1000;
    const h = el?.clientHeight || 520;
    const [cxU, cyU] = toUnit(v.lng, v.lat);
    const world0 = w * v.zoom;

    // 未指定锚点时，以所有坐标点的质心为锚：放大后光点仍在视野内。
    let fx = w / 2;
    let fy = h / 2;
    if (focus) {
      fx = focus.x;
      fy = focus.y;
    } else if (markers.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const m of markers) {
        const [ux, uy] = toUnit(m.longitude, m.latitude);
        let dx = ux - cxU;
        dx -= Math.round(dx);
        sx += w / 2 + dx * world0;
        sy += h / 2 + (uy - cyU) * world0;
      }
      fx = sx / markers.length;
      fy = sy / markers.length;
    }

    // 锚点当前对应的归一化坐标，缩放后仍要落回同一个屏幕点。
    const world1 = w * z1;
    let ux = cxU + (fx - w / 2) / world0;
    let uy = cyU + (fy - h / 2) / world0;

    // 鼠标压在某个坐标点上时直接吸附到该点：否则亚像素误差会被倍率放大成
    // 几十上百像素，看起来就像"光标跑了"。
    let bestDist = Number.POSITIVE_INFINITY;
    for (const m of markers) {
      const [mx, my] = toUnit(m.longitude, m.latitude);
      let ddx = mx - cxU;
      ddx -= Math.round(ddx);
      const sx = w / 2 + ddx * world0;
      const sy = h / 2 + (my - cyU) * world0;
      const dist = Math.hypot(sx - fx, sy - fy);
      if (dist < bestDist) {
        bestDist = dist;
        if (dist <= 26) {
          ux = cxU + ddx;
          uy = my;
        }
      }
    }

    const nx = ux - (fx - w / 2) / world1;
    const ny = uy - (fy - h / 2) / world1;
    const [lng, lat] = toLngLat(nx, ny);
    commitView(clampView({ lng, lat, zoom: z1 }));
  };

  // 滚轮缩放：以鼠标所在位置为锚点。已在最小缩放还继续缩小时不拦截，
  // 让页面照常滚动。
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const current = viewRef.current.zoom;
      const factor = e.deltaY < 0 ? 1.28 : 1 / 1.28;
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current * factor));
      if (Math.abs(next - current) < 0.0005) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      applyZoom(next, { x: e.clientX - rect.left, y: e.clientY - rect.top });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // applyZoom 只依赖 ref 与实时尺寸，不需要随视图状态重新绑定
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // 不在这里做 pointer capture：一旦捕获，坐标点的 click 会被吞掉。
    if (viewRef.current.zoom <= MIN_ZOOM || e.button !== 0) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseLng: viewRef.current.lng,
      baseLat: viewRef.current.lat,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 4) return;
      d.moved = true;
      setPanning(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const v = viewRef.current;
    const w = mapRef.current?.clientWidth || 1000;
    const world = w * v.zoom;
    const [bx, by] = toUnit(d.baseLng, d.baseLat);
    const [lng, lat] = toLngLat(bx - dx / world, by - dy / world);
    commitView(clampView({ lng, lat, zoom: v.zoom }));
  };

  const handlePointerEnd = () => {
    if (dragRef.current?.moved) suppressClickRef.current = true;
    dragRef.current = null;
    setPanning(false);
  };

  // 拖动结束的那一下不要顺带触发坐标点点击
  const handleClickCapture = (e: React.MouseEvent) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const handleMarkerClick = async (marker: LocationMarker) => {
    setActiveLocation(marker);
    setPanelLoading(true);
    setLocationArtworks([]);

    try {
      const resp = await getArtworks({ location: marker.name, limit: 50 });
      setLocationArtworks(resp.items || []);
    } catch (err: unknown) {
      logger.error('加载地点作品失败', err);
    } finally {
      setPanelLoading(false);
    }
  };

  const handleClosePanel = () => {
    setActiveLocation(null);
    setLocationArtworks([]);
  };

  const handleThumbClick = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const hasCameraInfo = locationArtworks.some(
    (a) =>
      a.shotDirection != null ||
      a.shotAltitude != null ||
      a.shotAngle != null ||
      (a.cameraPositionDesc && a.cameraPositionDesc.trim()),
  );

  return (
    <div className={`relative w-full ${className || ''}`}>
      {/* 真实地图瓦片（Web Mercator）：1× 时整个世界铺满容器，放大到任意倍率
          都是原生分辨率，所以能一路看清到县、到街道。边缘渐隐融入页面。 */}
      <div
        ref={mapRef}
        className={`relative mx-auto w-full max-w-[80rem] overflow-hidden ${
          panning ? 'cursor-grabbing' : zoom > MIN_ZOOM ? 'cursor-grab' : ''
        }`}
        style={{
          aspectRatio: '1000 / 520',
          maskImage:
            'linear-gradient(to right, transparent, black 4%, black 96%, transparent)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent, black 4%, black 96%, transparent)',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onClickCapture={handleClickCapture}
        onDoubleClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          applyZoom(zoom > MIN_ZOOM ? MIN_ZOOM : 4, {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 select-none"
          style={{
            filter: 'brightness(0.74) saturate(0.6) contrast(1.03)',
          }}
        >
          {tiles.items.map((tile) => (
            <img
              key={tile.key}
              src={TILE_URL(tile.x, tile.y, tile.z)}
              alt=""
              draggable={false}
              loading="eager"
              style={{
                position: 'absolute',
                left: tile.left,
                top: tile.top,
                width: tile.size,
                height: tile.size,
                maxWidth: 'none',
                // 上一级瓦片做底衬：新层级还在路上时不会露出空洞
                backgroundImage: `url(${TILE_URL(tile.x >> 2, tile.y >> 2, Math.max(0, tile.z - 2))})`,
                backgroundSize: '100% 100%',
                backgroundColor: 'transparent',
              }}
            />
          ))}
        </div>

        {/* 地名层：升到县级（z>=7）才出现县名、乡镇名 */}
        {tiles.z >= 7 && (
          <div
            className="pointer-events-none absolute inset-0 select-none"
            style={{ opacity: 0.55, mixBlendMode: 'screen' }}
          >
            {tiles.items.map((tile) => (
              <img
                key={`lb-${tile.key}`}
                src={LABEL_URL(tile.x, tile.y, tile.z)}
                alt=""
                draggable={false}
                loading="eager"
                style={{
                  position: 'absolute',
                  left: tile.left,
                  top: tile.top,
                  width: tile.size,
                  height: tile.size,
                  maxWidth: 'none',
                }}
              />
            ))}
          </div>
        )}

        {/* 金色坐标点：按当前视图直接算屏幕坐标，任意倍率下位置都精确 */}
        <div className="absolute inset-0">
          {markerLayout.map(({ marker, x, y, dx, dy, angle, dist, spread }) => {
            const markerScale = Math.min(
              2.2,
              0.8 + Math.sqrt(Math.max(1, marker.artworkCount)) * 0.3,
            );
            return (
              <button
                key={marker.name}
                type="button"
                onClick={() => handleMarkerClick(marker)}
                className="world-marker absolute"
                style={{
                  left: x + dx,
                  top: y + dy,
                  width: 18,
                  height: 18,
                  translate: '-50% -50%',
                }}
                aria-label={`${marker.name}，${marker.artworkCount} 幅作品`}
              >
                {spread && (
                  <span
                    aria-hidden="true"
                    className="world-marker-leader"
                    style={{
                      width: dist,
                      height: 1,
                      transform: `rotate(${angle}deg)`,
                    }}
                  />
                )}
                <span
                  className="absolute inset-0"
                  style={{
                    transform: `scale(${markerScale})`,
                    transformOrigin: 'center',
                  }}
                >
                  <span className="world-marker-pulse absolute" style={{ inset: -11 }} />
                  <span className="world-marker-dot absolute" style={{ inset: 4 }} />
                </span>
              </button>
            );
          })}
        </div>

        {/* 缩放控制 */}
        <div
          className="absolute bottom-3 left-3 z-30 flex items-center gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="缩小地图"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => applyZoom(zoom / ZOOM_STEP)}
            className="flex h-7 w-7 items-center justify-center rounded-sm border border-[color:var(--border)] bg-[color:var(--bg)]/80 text-[color:var(--text)] opacity-60 backdrop-blur-sm transition hover:border-primary/40 hover:text-primary hover:opacity-100 disabled:cursor-default disabled:opacity-25"
          >
            <Minus size={13} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="放大地图"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => applyZoom(zoom * ZOOM_STEP)}
            className="flex h-7 w-7 items-center justify-center rounded-sm border border-[color:var(--border)] bg-[color:var(--bg)]/80 text-[color:var(--text)] opacity-60 backdrop-blur-sm transition hover:border-primary/40 hover:text-primary hover:opacity-100 disabled:cursor-default disabled:opacity-25"
          >
            <Plus size={13} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="重置地图缩放"
            onClick={() => applyZoom(MIN_ZOOM)}
            className={`flex h-7 items-center justify-center rounded-sm border border-[color:var(--border)] bg-[color:var(--bg)]/80 px-2 text-[10px] text-[color:var(--text)] backdrop-blur-sm transition hover:border-primary/40 hover:text-primary ${
              zoom > MIN_ZOOM ? 'opacity-60 hover:opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            重置
          </button>
          <span
            aria-hidden="true"
            className={`select-none text-[10px] tabular-nums text-[color:var(--text)] transition-opacity ${
              zoom > MIN_ZOOM ? 'opacity-45' : 'opacity-0'
            }`}
          >
            {zoom < 10 ? zoom.toFixed(1) : Math.round(zoom)}×
          </span>
        </div>

        <span className="pointer-events-none absolute bottom-3 right-3 z-20 select-none text-[9px] text-[color:var(--text)] opacity-25">
          © Esri · OpenStreetMap contributors
        </span>

        <AnimatePresence>
          {activeLocation && (
            <motion.div
              className="absolute right-0 top-0 bottom-0 z-20 w-[340px] border-l border-[color:var(--border)] bg-[color:var(--bg)]/95 backdrop-blur-sm"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-[color:var(--border)]">
                <div>
                  <div className="font-display text-lg tracking-wide text-[color:var(--text)]">
                    {activeLocation.name}
                  </div>
                  <div className="text-xs text-[color:var(--text)] opacity-50 mt-0.5 tnum">
                    {panelLoading
                      ? '加载中...'
                      : `${locationArtworks.length} 幅作品 · ${activeLocation.latitude.toFixed(4)}, ${activeLocation.longitude.toFixed(4)}`}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="关闭"
                  onClick={handleClosePanel}
                  className="flex h-7 w-7 items-center justify-center rounded-sm text-[color:var(--text)] opacity-50 transition-opacity hover:opacity-100"
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              </div>

              <div className="overflow-y-auto" style={{ height: 'calc(100% - 65px)' }}>
                {panelLoading ? (
                  <div className="text-xs text-[color:var(--text)] opacity-40 text-center py-8">
                    加载作品中...
                  </div>
                ) : locationArtworks.length === 0 ? (
                  <div className="text-xs text-[color:var(--text)] opacity-40 text-center py-8">
                    暂无作品
                  </div>
                ) : (
                  <div className="px-4 py-4">
                    {hasCameraInfo && (
                      <div className="mb-4 rounded-sm border border-[color:var(--border)] bg-[color:var(--bg)] p-3">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[color:var(--text)]">
                          <Camera size={12} strokeWidth={1.5} className="text-primary" />
                          <span>拍摄机位</span>
                        </div>
                        <div className="space-y-1.5 text-xs text-[color:var(--text)] opacity-80">
                          {locationArtworks[0].shotDirection != null && (
                            <div className="flex items-center gap-2">
                              <Compass size={11} strokeWidth={1.5} className="shrink-0 opacity-60" />
                              <span className="tnum">朝向 {locationArtworks[0].shotDirection.toFixed(1)}°</span>
                            </div>
                          )}
                          {locationArtworks[0].shotAltitude != null && (
                            <div className="flex items-center gap-2">
                              <Mountain size={11} strokeWidth={1.5} className="shrink-0 opacity-60" />
                              <span className="tnum">海拔 {locationArtworks[0].shotAltitude.toFixed(0)} m</span>
                            </div>
                          )}
                          {locationArtworks[0].shotAngle != null && (
                            <div className="flex items-center gap-2">
                              <Camera size={11} strokeWidth={1.5} className="shrink-0 opacity-60" />
                              <span className="tnum">
                                俯仰 {locationArtworks[0].shotAngle > 0 ? '+' : ''}
                                {locationArtworks[0].shotAngle.toFixed(1)}°
                              </span>
                            </div>
                          )}
                          {locationArtworks[0].cameraPositionDesc &&
                            locationArtworks[0].cameraPositionDesc.trim() && (
                              <div className="pt-1 mt-1.5 border-t border-[color:var(--border)] leading-relaxed">
                                {locationArtworks[0].cameraPositionDesc}
                              </div>
                            )}
                        </div>
                      </div>
                    )}

                    <div className="mb-2 text-xs text-[color:var(--text)] opacity-60 font-medium">
                      作品
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {locationArtworks.map((artwork, idx) => (
                        <button
                          key={artwork.id}
                          type="button"
                          onClick={() => handleThumbClick(idx)}
                          className="group relative aspect-square overflow-hidden rounded-sm border border-[color:var(--border)] bg-[color:var(--bg)] transition-all hover:border-primary/40"
                          aria-label={`查看 ${artwork.title}`}
                        >
                          {artwork.mediaType === 'video' && (
                            <div className="absolute left-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-white">
                              <Film size={12} strokeWidth={1.5} />
                            </div>
                          )}
                          {artwork.mediaType === 'video' ? (
                            <video
                              src={artwork.imageUrl}
                              muted
                              playsInline
                              preload="metadata"
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                              onLoadedMetadata={(e) => {
                                const v = e.currentTarget;
                                v.currentTime = 1;
                              }}
                            />
                          ) : (
                            <Image
                              src={artwork.imageUrl}
                              alt={artwork.title}
                              priority
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/50 to-transparent opacity-0 transition-opacity group-hover:opacity-100">
                            <div className="px-2 py-1.5 text-[10px] text-white truncate">
                              {artwork.title}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mx-auto mt-4 flex max-w-[80rem] items-center justify-between px-6 text-xs text-[color:var(--text)] opacity-50 md:px-12">
        <span className="font-display tracking-wide">世界光影地图 · World Atlas</span>
        <span className="tnum">
          {markers.length === 0
            ? '上传带拍摄地址的作品后自动标记'
            : `${markers.length} 个拍摄地点 · 作品坐标已同步`}
        </span>
      </div>

      <Lightbox
        images={locationArtworks}
        index={lightboxIndex}
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        onIndexChange={setLightboxIndex}
      />

      <style>{`
        .world-marker {
          cursor: pointer;
          outline: none;
          background: none;
          border: 0;
          padding: 0;
        }
        .world-marker:hover,
        .world-marker:focus-visible {
          background-color: transparent;
        }
        .world-marker-pulse {
          border-radius: 50%;
          background: radial-gradient(circle, color-mix(in srgb, var(--primary) 36%, transparent) 0%, color-mix(in srgb, var(--primary) 16%, transparent) 45%, transparent 72%);
          animation: world-marker-pulse 2.8s ease-out infinite;
        }
        .world-marker-leader {
          position: absolute;
          left: 50%;
          top: 50%;
          transform-origin: 0 50%;
          background: color-mix(in srgb, var(--gold) 45%, transparent);
          pointer-events: none;
        }
        .world-marker-dot {
          border-radius: 50%;
          background: var(--gold);
          border: 2px solid var(--primary-tint);
          box-shadow: 0 0 8px 3px color-mix(in srgb, var(--primary) 65%, transparent), 0 0 22px 8px color-mix(in srgb, var(--primary) 25%, transparent);
          transition: transform .3s ease, box-shadow .3s ease;
        }
        .world-marker:hover .world-marker-dot,
        .world-marker:focus-visible .world-marker-dot {
          transform: scale(1.45);
        }
        @keyframes world-marker-pulse {
          0% { transform: scale(0.7); opacity: 0.85; }
          100% { transform: scale(1.8); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .world-marker-pulse { animation: none; }
        }
      `}</style>
    </div>
  );
};

export default TravelMap;