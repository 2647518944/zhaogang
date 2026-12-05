import React, { useMemo, useRef } from 'react';
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Play, ChevronDown, ChevronUp } from 'lucide-react';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { portfolio } from '@client/src/api';
import ShutterSpinner from '@client/src/components/ui/shutter-spinner';
import VideoPreviewModal from '@client/src/components/VideoPreviewModal';
import type { Artwork, Category } from '@shared/api.interface';

const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const VideosPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const [playingVideo, setPlayingVideo] = React.useState<Artwork | null>(null);

  const handleMouseEnter = (id: string) => {
    if (!window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const video = videoRefs.current.get(id);
    if (video) video.play().catch(() => {});
  };

  const handleMouseLeave = (id: string) => {
    const video = videoRefs.current.get(id);
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
  };

  const {
    data: categoriesData,
    isLoading: categoriesLoading,
    error: categoriesError,
    refetch: refetchCategories,
  } = useQuery({
    queryKey: ['categories', 'video'],
    queryFn: () => portfolio.getCategoryList('video'),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const categories: Category[] = categoriesData?.items ?? [];
  const categoryNameFromUrl = searchParams.get('category');

  const selectedCategoryId: string | null = useMemo(() => {
    if (!categoryNameFromUrl) return null;
    const found = categories.find(
      (category: Category) =>
        category.slug === categoryNameFromUrl ||
        category.id === categoryNameFromUrl ||
        category.nameZh === categoryNameFromUrl,
    );
    return found ? found.id : null;
  }, [categories, categoryNameFromUrl]);

  const selectedCategory: Category | null = useMemo(() => {
    if (!selectedCategoryId) return null;
    return categories.find((c: Category) => c.id === selectedCategoryId) ?? null;
  }, [categories, selectedCategoryId]);

  const {
    data,
    isLoading: artworksLoading,
    error: artworksError,
    refetch: refetchArtworks,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['artworks', 'video', selectedCategoryId],
    queryFn: ({ pageParam }) =>
      portfolio.getArtworks({
        mediaType: 'video',
        categoryId: selectedCategoryId ?? undefined,
        limit: 12,
        cursor: pageParam as string | undefined,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  });

  const allArtworks: Artwork[] = data?.pages.flatMap((page) => page.items) ?? [];

  // 作品过多时折叠：默认只展示前 INITIAL_VISIBLE 个，其余收起，可一键展开看全部。
  const INITIAL_VISIBLE = 6;
  const [expanded, setExpanded] = React.useState(false);
  React.useEffect(() => {
    setExpanded(false);
  }, [selectedCategoryId]);
  React.useEffect(() => {
    if (expanded && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [expanded, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const visibleArtworks = expanded
    ? allArtworks
    : allArtworks.slice(0, INITIAL_VISIBLE);
  const hasOverflow = allArtworks.length > INITIAL_VISIBLE || hasNextPage;

  const handleCategoryClick = (category: Category | null) => {
    logger.debug('[VideosPage] select category:', category?.nameZh);
    if (category) {
      setSearchParams({ category: category.slug || category.id });
    } else {
      setSearchParams({});
    }
  };

  const handleVideoClick = (artwork: Artwork) => {
    handleMouseLeave(artwork.id);
    setPlayingVideo(artwork);
  };

  const loading = categoriesLoading || artworksLoading;
  const error = categoriesError || artworksError;

  return (
    <div className="mx-auto min-w-0 max-w-7xl px-4 pb-16 pt-9 sm:px-6 md:py-28">
      <header className="mb-7 text-left md:mb-20 md:text-center">
        <h1 className="title-gradient text-balance font-display text-3xl font-medium tracking-[0.06em] sm:text-4xl md:text-5xl">
          {selectedCategory ? selectedCategory.nameZh : '视频作品'}
        </h1>
        {selectedCategory?.description ? (
          <p className="mx-auto mt-4 max-w-xl text-base tracking-[0.08em] text-foreground/60 md:text-lg">
            {selectedCategory.description}
          </p>
        ) : (
          <p className="mt-4 text-base tracking-[0.08em] text-foreground/60 md:text-lg">
            动态影像与短片合集
          </p>
        )}
      </header>

      <div role="group" aria-label="作品分类" className="mb-5 flex max-w-full items-center gap-2 overflow-x-auto overscroll-x-contain py-1 md:mb-8 md:flex-wrap md:justify-center md:gap-4">
        <button
          type="button"
          onClick={() => handleCategoryClick(null)}
          aria-pressed={selectedCategoryId === null}
          className={`min-h-11 shrink-0 rounded-sm border px-4 py-2 text-sm transition-all duration-300 ${
            selectedCategoryId === null
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-foreground/25 text-foreground/70 hover:border-foreground/70 hover:text-foreground'
          }`}
        >
          全部
        </button>
        {categories.map((category: Category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => handleCategoryClick(category)}
            aria-pressed={selectedCategoryId === category.id}
            className={`min-h-11 shrink-0 rounded-sm border px-4 py-2 text-sm transition-all duration-300 ${
              selectedCategoryId === category.id
                ? 'border-primary bg-primary/5 text-primary'
                : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'
            }`}
          >
            {category.nameZh}
          </button>
        ))}
      </div>

      {loading && allArtworks.length === 0 ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4">
          <ShutterSpinner size={40} className="animate-spin text-primary" />
          <p className="text-muted-foreground">加载中…</p>
        </div>
      ) : error ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 text-center">
          <p className="text-muted-foreground">视频加载失败，请稍后重试</p>
          <button
            type="button"
            onClick={() => {
              void refetchCategories();
              void refetchArtworks();
            }}
            className="border border-foreground/20 px-6 py-2 text-sm transition-colors hover:border-primary hover:text-primary"
          >
            重新加载
          </button>
        </div>
      ) : allArtworks.length === 0 ? (
        <div className="py-24 text-center text-muted-foreground">
          暂无作品
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visibleArtworks.map((artwork: Artwork) => (
              <figure key={artwork.id} className="min-w-0">
                <button
                  type="button"
                  className="group relative block aspect-video w-full overflow-hidden rounded-sm border border-border bg-card hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label={`播放视频：${artwork.title || '未命名作品'}`}
                  onClick={() => handleVideoClick(artwork)}
                  onMouseEnter={() => handleMouseEnter(artwork.id)}
                  onMouseLeave={() => handleMouseLeave(artwork.id)}
                >
                  <video
                    ref={(el) => {
                      if (el) {
                        videoRefs.current.set(artwork.id, el);
                      } else {
                        videoRefs.current.delete(artwork.id);
                      }
                    }}
                    src={artwork.imageUrl}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.02]"
                  />
                  <span className="absolute inset-0 grid place-items-center bg-background/15" aria-hidden="true">
                    <span className="grid size-12 place-items-center rounded-full border border-foreground/70 bg-background/65 text-foreground backdrop-blur-sm group-hover:border-primary group-hover:text-primary">
                      <Play size={20} fill="currentColor" strokeWidth={1.5} />
                    </span>
                  </span>
                  {artwork.durationSeconds !== null && artwork.durationSeconds !== undefined && (
                    <span className="absolute bottom-2 right-2 rounded-sm bg-background/75 px-2 py-1 text-xs text-foreground backdrop-blur-sm tnum">
                      {formatDuration(artwork.durationSeconds)}
                    </span>
                  )}
                </button>
                <figcaption className="mt-3 flex items-center justify-between">
                  <span className="truncate text-sm text-foreground">
                    {artwork.title || '未命名作品'}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>

          {hasOverflow && (
            <div className="mt-16 flex flex-col items-center gap-3 md:mt-20">
              {expanded && hasNextPage && (
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <ShutterSpinner size={14} className="animate-spin" />
                  正在加载全部作品…
                </span>
              )}
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="flex items-center gap-2 rounded-sm border border-foreground/20 px-8 py-3 text-sm transition-all hover:border-primary hover:text-primary"
              >
                {expanded ? (
                  <>
                    <ChevronUp size={16} strokeWidth={1.75} />
                    收起
                  </>
                ) : (
                  <>
                    <ChevronDown size={16} strokeWidth={1.75} />
                    展开看全部
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
      <VideoPreviewModal
        video={playingVideo && {
          id: playingVideo.id,
          src: playingVideo.imageUrl,
          title: playingVideo.title || '未命名作品',
          subtitle: playingVideo.location || undefined,
        }}
        onClose={() => setPlayingVideo(null)}
      />
    </div>
  );
};

export default VideosPage;
