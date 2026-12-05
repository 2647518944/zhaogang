import React, { useMemo } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { logger } from '@lark-apaas/client-toolkit/logger';
import { portfolio } from '@client/src/api';
import { Image } from '@client/src/components/ui/image';
import ImageLightbox from '@client/src/components/ImageLightbox';
import ShutterSpinner from '@client/src/components/ui/shutter-spinner';
import type { Artwork, Category } from '@shared/api.interface';
import type { LightboxImage } from '@client/src/components/ImageLightbox';

const PhotosPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null);

  const {
    data: categoriesData,
    isLoading: categoriesLoading,
    error: categoriesError,
    refetch: refetchCategories,
  } = useQuery({
    queryKey: ['categories', 'image'],
    queryFn: () => portfolio.getCategoryList('image'),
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
    queryKey: ['artworks', 'image', selectedCategoryId],
    queryFn: ({ pageParam }) =>
      portfolio.getArtworks({
        mediaType: 'image',
        categoryId: selectedCategoryId ?? undefined,
        limit: 24,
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
  const INITIAL_VISIBLE = 12;
  const [expanded, setExpanded] = React.useState(false);
  React.useEffect(() => {
    setExpanded(false);
  }, [selectedCategoryId]);
  // 展开后自动把剩余分页拉完，保证"看全部"。
  React.useEffect(() => {
    if (expanded && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [expanded, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const visibleArtworks = expanded
    ? allArtworks
    : allArtworks.slice(0, INITIAL_VISIBLE);
  const hasOverflow = allArtworks.length > INITIAL_VISIBLE || hasNextPage;

  const lightboxImages: LightboxImage[] = allArtworks.map((artwork: Artwork) => ({
    src: artwork.imageUrl,
    alt: artwork.title || '作品',
    caption: artwork.title || undefined,
    artwork,
  }));

  const handleCategoryClick = (category: Category | null) => {
    logger.debug('[PhotosPage] select category:', category?.nameZh);
    if (category) {
      setSearchParams({ category: category.slug || category.id });
    } else {
      setSearchParams({});
    }
    setLightboxIndex(null);
  };

  const openLightbox = (index: number) => {
    logger.debug('[PhotosPage] open lightbox at index', index);
    setLightboxIndex(index);
  };

  const handleLightboxClose = () => {
    setLightboxIndex(null);
  };

  const handleLightboxIndexChange = (index: number) => {
    setLightboxIndex(index);
  };

  const loading = categoriesLoading || artworksLoading;
  const error = categoriesError || artworksError;

  return (
    <div className="mx-auto min-w-0 max-w-7xl px-4 pb-16 pt-9 sm:px-6 md:py-28">
      <header className="mb-7 text-left md:mb-20 md:text-center">
        <h1 className="title-gradient text-balance font-display text-3xl font-medium tracking-[0.06em] sm:text-4xl md:text-5xl">
          {selectedCategory ? selectedCategory.nameZh : '图片作品'}
        </h1>
        {selectedCategory?.description ? (
          <p className="mx-auto mt-4 max-w-xl text-base tracking-[0.08em] text-foreground/60 md:text-lg">
            {selectedCategory.description}
          </p>
        ) : (
          <p className="mt-4 text-base tracking-[0.08em] text-foreground/60 md:text-lg">
            精选摄影作品合集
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
          <p className="text-muted-foreground">作品加载失败，请稍后重试</p>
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
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
            {visibleArtworks.map((artwork: Artwork, idx: number) => (
              <figure
                key={artwork.id}
                className="min-w-0"
              >
                <button
                  type="button"
                  className="group relative block aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-sm border border-border bg-card transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label={`查看图片：${artwork.title || '未命名作品'}`}
                  onClick={() => openLightbox(idx)}
                >
                  <Image
                    src={artwork.imageUrl}
                    alt=""
                    fill
                    className="object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.02]"
                    sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  />
                </button>
                {artwork.title && (
                  <figcaption className="mt-2 break-words text-sm text-muted-foreground md:mt-3">
                    {artwork.title}
                  </figcaption>
                )}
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

      <ImageLightbox
        images={lightboxImages}
        index={lightboxIndex}
        onClose={handleLightboxClose}
        onIndexChange={handleLightboxIndexChange}
      />
    </div>
  );
};

export default PhotosPage;
