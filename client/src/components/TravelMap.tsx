import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Compass, Film, Minus, Mountain, Plus, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { getArtworks, getLocationMarkers } from '@client/src/api/portfolio';
import {
  projectWorld,
  WORLD_W,
  WORLD_H,
  WORLD_LAND_PATH,
} from '@client/src/lib/worldMap';
import type { Artwork, LocationMarker } from '@shared/api.interface';
import Image from '@client/src/components/ui/image';
import Lightbox from '@client/src/components/Lightbox';

interface Props {
  className?: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.8;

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
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [mapSize, setMapSize] = useState({ w: 0, h: 0 });
  const [panning, setPanning] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  // 连续滚轮事件的间隔可能短于一次 render，用 ref 同步最新值，避免丢步。
  const zoomRef = useRef(MIN_ZOOM);
  const offsetRef = useRef({ x: 0, y: 0 });

  const commitZoom = (next: number) => {
    zoomRef.current = next;
    setZoom(next);
  };

  const commitOffset = (next: { x: number; y: number }) => {
    offsetRef.current = next;
    setOffset(next);
  };

  const clampOffset = (next: { x: number; y: number }, z: number) => {
    const el = mapRef.current;
    if (!el) return next;
    const maxX = (el.clientWidth * (z - 1)) / 2;
    const maxY = (el.clientHeight * (z - 1)) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, next.x)),
      y: Math.max(-maxY, Math.min(maxY, next.y)),
    };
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

  // 坐标点布局：同一像素附近（现实里相距几公里）的点在放大后会互相压住，
  // 这里在放大状态下把它们沿小圆环扇开，并保留一条引线指回真实位置。
  const markerLayout = useMemo(() => {
    const { w, h } = mapSize;
    const pts = markers.map((marker) => {
      const [x, y] = projectWorld(marker.longitude, marker.latitude);
      return {
        marker,
        x: (x / WORLD_W) * (w || 1),
        y: (y / WORLD_H) * (h || 1),
        dx: 0,
        dy: 0,
        angle: 0,
        dist: 0,
        spread: false,
      };
    });
    if (!w || !h || zoom <= MIN_ZOOM || pts.length < 2) return pts;

    const threshold = 14 / zoom; // 屏幕上小于 14px 视为压在了一起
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
      const radius = 16 / zoom; // 扇开后屏幕上的间距约为 16px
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
  }, [markers, mapSize, zoom]);

  // 以 focus（相对地图左上角）为锚点缩放，锚点下的位置保持不动。
  const applyZoom = (next: number, focus?: { x: number; y: number }) => {
    const z0 = zoomRef.current;
    const cur = offsetRef.current;
    const z1 = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    if (Math.abs(z1 - z0) < 0.001) return;

    if (z1 === MIN_ZOOM) {
      commitZoom(MIN_ZOOM);
      commitOffset({ x: 0, y: 0 });
      return;
    }

    const el = mapRef.current;
    const cx = el ? el.clientWidth / 2 : 0;
    const cy = el ? el.clientHeight / 2 : 0;

    // 未指定锚点时，以所有坐标点的质心为锚：放大后光点仍在视野内。
    let anchor = focus;
    if (!anchor && el && markers.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const m of markers) {
        const [mx, my] = projectWorld(m.longitude, m.latitude);
        sx += (mx / WORLD_W) * el.clientWidth;
        sy += (my / WORLD_H) * el.clientHeight;
      }
      anchor = { x: sx / markers.length, y: sy / markers.length };
    }

    const px = anchor ? anchor.x - cx : 0;
    const py = anchor ? anchor.y - cy : 0;
    const f = z1 / z0;
    commitZoom(z1);
    commitOffset(
      clampOffset({ x: px - f * (px - cur.x), y: py - f * (py - cur.y) }, z1),
    );
  };

  // 滚轮缩放：以鼠标所在位置为锚点。已在边界（例如最小缩放还继续缩小）时
  // 不拦截滚轮，让页面照常滚动。
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const current = zoomRef.current;
      const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current * factor));
      if (Math.abs(next - current) < 0.001) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      applyZoom(next, { x: e.clientX - rect.left, y: e.clientY - rect.top });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // applyZoom 依赖 ref，不需要随 zoom/offset 重新绑定
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // 不在这里做 pointer capture：一旦捕获，坐标点的 click 会被吞掉。
    if (zoomRef.current <= MIN_ZOOM || e.button !== 0) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX: offsetRef.current.x,
      baseY: offsetRef.current.y,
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
    commitOffset(clampOffset({ x: d.baseX + dx, y: d.baseY + dy }, zoomRef.current));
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

  // 半透明经纬网：经线/纬线每 10° 的细密底纹，用同一投影采样成平滑曲线。
  const graticulePath = useMemo(() => {
    let d = '';
    for (let lng = -180; lng <= 180; lng += 10) {
      for (let lat = -90; lat <= 90; lat += 3) {
        const [x, y] = projectWorld(lng, lat);
        d += `${lat === -90 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
    }
    for (let lat = -90; lat <= 90; lat += 10) {
      for (let lng = -180; lng <= 180; lng += 3) {
        const [x, y] = projectWorld(lng, lat);
        d += `${lng === -180 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
    }
    return d;
  }, []);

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
      {/* 静态完整世界地图（Natural Earth 椭圆投影）：宽幅、含南北极每个角落，
          左右边缘渐隐融入页面；固定不可拖拽，坐标点按经纬度精确标注。 */}
      <div
        ref={mapRef}
        className={`relative mx-auto w-full max-w-[80rem] overflow-hidden ${
          panning ? 'cursor-grabbing' : zoom > MIN_ZOOM ? 'cursor-grab' : ''
        }`}
        style={{
          aspectRatio: `${WORLD_W} / ${WORLD_H}`,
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
          applyZoom(
            zoom > MIN_ZOOM ? MIN_ZOOM : 2.4,
            { x: e.clientX - rect.left, y: e.clientY - rect.top },
          );
        }}
      >
        <div
          className="absolute inset-0 origin-center"
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
            transition: panning
              ? 'none'
              : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'transform',
          }}
        >
          <svg
            viewBox={`0 0 ${WORLD_W} ${WORLD_H}`}
            preserveAspectRatio="xMidYMid meet"
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <path d={WORLD_LAND_PATH} fill="var(--border)" fillRule="evenodd" />
            <path
              d={graticulePath}
              fill="none"
              stroke="var(--muted-foreground)"
              strokeOpacity={0.05}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* 金色坐标点：位置用百分比，随容器等比缩放始终对齐陆地 */}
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
                    left: mapSize.w ? `${(x / mapSize.w) * 100}%` : '50%',
                    top: mapSize.h ? `${(y / mapSize.h) * 100}%` : '50%',
                    width: 18,
                    height: 18,
                    translate: `calc(-50% + ${dx}px) calc(-50% + ${dy}px)`,
                  }}
                  aria-label={`${marker.name}，${marker.artworkCount} 幅作品`}
                >
                  {spread && (
                    <span
                      aria-hidden="true"
                      className="world-marker-leader"
                      style={{
                        width: `${dist}px`,
                        height: `${1 / zoom}px`,
                        transform: `rotate(${angle}deg)`,
                      }}
                    />
                  )}
                  {/* 反向缩放：地图放大后光点保持恒定大小，位置仍然精确 */}
                  <span
                    className="absolute inset-0"
                    style={{
                      transform: `scale(${markerScale / zoom})`,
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
            onClick={() => applyZoom(zoom - ZOOM_STEP)}
            className="flex h-7 w-7 items-center justify-center rounded-sm border border-[color:var(--border)] bg-[color:var(--bg)]/80 text-[color:var(--text)] opacity-60 backdrop-blur-sm transition hover:border-primary/40 hover:text-primary hover:opacity-100 disabled:cursor-default disabled:opacity-25"
          >
            <Minus size={13} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="放大地图"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => applyZoom(zoom + ZOOM_STEP)}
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
            {zoom.toFixed(1)}×
          </span>
        </div>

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
