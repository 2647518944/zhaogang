import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Aperture,
  Image as ImageIcon,
  Film,
  Milestone,
  UserRound,
  Handshake,
  House,
  Link2,
  Search,
  Settings2,
} from 'lucide-react';
import { toast } from 'sonner';
import * as portfolio from '@client/src/api/portfolio';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@client/src/components/ui/command';

const OPEN_EVENT = 'site:open-command';

/** 供页面任意位置触发命令面板（例如顶部搜索按钮）。 */
export function openSiteCommand() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

const PAGES = [
  { label: '首页', to: '/', icon: House },
  { label: '图片作品', to: '/works/photos', icon: ImageIcon },
  { label: '视频作品', to: '/works/videos', icon: Film },
  { label: '时间历程', to: '/journey', icon: Milestone },
  { label: '个人档案', to: '/about', icon: UserRound },
  { label: '商业合作', to: '/cooperation', icon: Handshake },
];

const ADMIN_SECTIONS = [
  { label: '后台 · 概览', to: '/admin' },
  { label: '后台 · 作品管理', to: '/admin/artworks' },
  { label: '后台 · 系列管理', to: '/admin/series' },
  { label: '后台 · 首页文案', to: '/admin/homepage' },
  { label: '后台 · 站点设置', to: '/admin/settings' },
];

const SiteCommandPalette = () => {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (
        event.key.toLowerCase() === 'k' &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault();
        setOpen((current) => !current);
        return;
      }
      if (event.key === '/' && !typing && !open) {
        event.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, [open]);

  const { data: seriesData } = useQuery({
    queryKey: ['command', 'series'],
    queryFn: () => portfolio.getSeriesList(),
    enabled: open,
    staleTime: 120_000,
  });

  const { data: artworkData } = useQuery({
    queryKey: ['command', 'artworks'],
    queryFn: () => portfolio.getArtworks({ limit: 24 }),
    enabled: open,
    staleTime: 120_000,
  });

  const seriesList = seriesData?.items ?? [];
  const artworkList = artworkData?.items ?? [];
  const inAdmin = location.pathname.startsWith('/admin');

  const run = useCallback(
    (action: () => void) => {
      setOpen(false);
      // 让 Radix 先完成关闭动画，再执行跳转，避免弹层卡住。
      window.setTimeout(action, 60);
    },
    [],
  );

  const go = useCallback(
    (to: string) => run(() => navigate(to)),
    [navigate, run],
  );

  const copyLink = useCallback(() => {
    run(() => {
      const url = window.location.href;
      void navigator.clipboard
        ?.writeText(url)
        .then(() => toast.success('当前页面链接已复制'))
        .catch(() => toast.error('复制失败，请手动复制地址栏'));
    });
  }, [run]);

  const groups = useMemo(
    () => ({
      performance: artworkList.slice(0, 12),
      series: seriesList.slice(0, 12),
    }),
    [artworkList, seriesList],
  );

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="站点命令面板"
      description="搜索页面、系列与作品，或执行快捷操作"
      showCloseButton={false}
      className="max-w-xl border-border bg-popover shadow-2xl"
    >
      <CommandInput placeholder="搜索页面、系列、作品，或输入操作…" />
      <CommandList className="max-h-[min(60vh,26rem)]">
        <CommandEmpty>
          没有匹配结果，换个关键词试试。
        </CommandEmpty>

        <CommandGroup heading="页面">
          {PAGES.map((page) => {
            const Icon = page.icon;
            return (
              <CommandItem
                key={page.to}
                value={`${page.label} ${page.to}`}
                onSelect={() => go(page.to)}
              >
                <Icon className="text-primary/80" />
                <span>{page.label}</span>
                <CommandShortcut>{page.to}</CommandShortcut>
              </CommandItem>
            );
          })}
        </CommandGroup>

        {groups.series.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="系列">
              {groups.series.map((series) => (
                <CommandItem
                  key={series.id}
                  value={`系列 ${series.titleZh} ${series.titleEn}`}
                  onSelect={() => go(`/series/${series.id}`)}
                >
                  <Aperture className="text-primary/70" />
                  <span className="truncate">{series.titleZh}</span>
                  <CommandShortcut>{series.artworkCount} 幅</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {groups.performance.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="作品">
              {groups.performance.map((artwork) => (
                <CommandItem
                  key={artwork.id}
                  value={`作品 ${artwork.title} ${artwork.location ?? ''}`}
                  onSelect={() =>
                    go(
                      artwork.seriesId
                        ? `/series/${artwork.seriesId}`
                        : artwork.mediaType === 'video'
                          ? '/works/videos'
                          : '/works/photos',
                    )
                  }
                >
                  {artwork.mediaType === 'video' ? (
                    <Film className="text-primary/70" />
                  ) : (
                    <ImageIcon className="text-primary/70" />
                  )}
                  <span className="truncate">{artwork.title}</span>
                  {artwork.location && (
                    <CommandShortcut className="max-w-[8rem] truncate">
                      {artwork.location}
                    </CommandShortcut>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {inAdmin && (
          <>
            <CommandSeparator />
            <CommandGroup heading="后台">
              {ADMIN_SECTIONS.map((item) => (
                <CommandItem
                  key={item.to}
                  value={`${item.label} ${item.to}`}
                  onSelect={() => go(item.to)}
                >
                  <Settings2 className="text-primary/70" />
                  <span>{item.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />
        <CommandGroup heading="快捷操作">
          <CommandItem value="复制链接 copy link" onSelect={copyLink}>
            <Link2 className="text-primary/70" />
            <span>复制当前页面链接</span>
          </CommandItem>
          <CommandItem
            value="全站搜索 图片 视频"
            onSelect={() => go('/works/photos')}
          >
            <Search className="text-primary/70" />
            <span>浏览全部图片作品</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};

export default SiteCommandPalette;