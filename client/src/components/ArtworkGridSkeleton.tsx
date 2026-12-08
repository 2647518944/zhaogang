import { Skeleton } from '@client/src/components/ui/skeleton';

type ArtworkGridSkeletonProps = {
  /** 骨架卡片数量，默认与首屏网格密度一致。 */
  count?: number;
};

/** 图片/视频作品网格的加载骨架，替代整页 spinner，避免首屏跳版。 */
const ArtworkGridSkeleton = ({ count = 8 }: ArtworkGridSkeletonProps) => (
  <div
    className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3 md:gap-6 lg:grid-cols-4"
    aria-hidden="true"
    data-testid="artwork-grid-skeleton"
  >
    {Array.from({ length: count }).map((_, index) => (
      <div key={index} className="min-w-0">
        <Skeleton className="aspect-[4/3] w-full rounded-sm border border-border/40 bg-card/70" />
        <Skeleton className="mt-2 h-3 w-2/3 rounded-sm md:mt-3" />
      </div>
    ))}
  </div>
);

export default ArtworkGridSkeleton;