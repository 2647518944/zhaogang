import { useEffect, useState, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Menu, X, ChevronDown, Camera, Search } from 'lucide-react';
import { cn } from '@client/src/lib/utils';
import { publicAsset } from '@client/src/lib/public-asset';
import SiteAuthDialog from '@client/src/components/SiteAuthDialog';
import SiteCommandPalette, {
  openSiteCommand,
} from '@client/src/components/SiteCommandPalette';
import ClientGalleryOverlay from '@client/src/components/ClientGalleryOverlay';
import { useSiteAuth } from '@client/src/hooks/useSiteAuth';
import { useIsMobile } from '@client/src/hooks/use-mobile';
import { useScrollReveal } from '@client/src/hooks/useScrollReveal';
import brandLogo from '@client/src/assets/brand-logo.png';
import * as portfolio from '@client/src/api/portfolio';
import { UniversalLink } from '@client/src/components/UniversalLink';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@client/src/components/ui/drawer';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@client/src/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@client/src/components/ui/dropdown-menu';

const primaryNavItems = [
  { label: '图片', to: '/works/photos' },
  { label: '视频', to: '/works/videos' },
  { label: '历程', to: '/journey' },
  { label: '个人档案', to: '/about' },
  { label: '商业合作', to: '/cooperation' },
] as const;

const PrimaryNavLink = ({ item, className, onNavigate }: {
  item: (typeof primaryNavItems)[number];
  className: string;
  onNavigate?: () => void;
}) => (
  <NavLink
    to={item.to}
    className={className}
    onClick={(event) => {
      if (event.defaultPrevented || event.button !== 0 ||
          event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      onNavigate?.();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }}
  >
    {item.label}
  </NavLink>
);

const Nav = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const { user, logout } = useSiteAuth();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === '/';
  const logoBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > (isHome ? 0 : 24));
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [isHome]);

  const handleBrandClick = () => {
    setMobileOpen(false);
    navigate('/');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <header
      className={cn(
        'site-header fixed top-0 left-0 right-0 z-50 transition-all duration-500 ease-out',
        isHome && 'home-header motion-reduce:transition-none',
        scrolled || (mobileOpen && !isHome) ? 'nav-scrolled' : 'nav-top',
      )}
    >
      <nav className="site-nav mx-auto grid min-h-14 max-w-[110rem] grid-cols-[1fr_auto_1fr] items-center py-1 md:min-h-0 md:px-10 md:py-0 lg:px-12">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <button
            ref={logoBtnRef}
            onClick={handleBrandClick}
            className="logo-brand group flex min-h-11 shrink-0 items-center transition-transform hover:scale-[1.02] active:scale-95 md:min-h-0"
            aria-label="返回首页"
          >
            <span
              aria-hidden="true"
              className="site-nav-logo h-7 transition-opacity duration-300 group-hover:opacity-80 md:h-8"
            />
          </button>
        </div>

        {/* Desktop Nav */}
        {!isMobile && (
          <ul className="flex items-stretch justify-center gap-2 self-stretch lg:gap-6 xl:gap-10">
            {primaryNavItems.map((item) => (
              <li key={item.to} className="flex">
                <PrimaryNavLink
                  item={item}
                  className="inline-flex min-h-11 items-center justify-center whitespace-nowrap px-2 text-xs font-medium tracking-[0.16em] text-foreground/85 transition-colors hover:text-primary aria-[current=page]:text-primary lg:text-sm"
                />
              </li>
            ))}
          </ul>
        )}

        {/* Right actions */}
        {!isMobile ? (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={openSiteCommand}
              aria-label="打开搜索与快捷命令（Ctrl+K）"
              title="搜索 / 快捷命令  ⌘K"
              className="group flex size-8 items-center justify-center rounded-full border border-border/70 bg-background/40 text-foreground/60 transition-colors hover:border-primary/60 hover:text-primary"
            >
              <Search className="size-3.5" />
            </button>
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="group flex items-center gap-2 rounded-full px-2 py-1 text-foreground/85 outline-none transition-colors hover:bg-white/5 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label="打开个人中心菜单"
                  >
                    <span className="flex size-8 items-center justify-center rounded-full border border-primary/25 bg-primary/10 text-primary">
                      <Camera className="size-4" />
                    </span>
                    <span className="max-w-28 truncate text-xs tracking-[0.08em]">
                      {user.username}
                    </span>
                    <ChevronDown className="size-3.5 transition-transform group-data-[state=open]:rotate-180" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={10}
                  className="w-64 rounded-xl border-border bg-popover p-3 text-popover-foreground shadow-2xl"
                >
                  <DropdownMenuLabel className="flex items-center gap-3 px-3 py-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Camera className="size-5" />
                    </span>
                    <span className="truncate text-base font-medium">
                      {user.username}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuItem
                    onSelect={() => setGalleryOpen(true)}
                    className="cursor-pointer rounded-md px-5 py-3.5 text-base tracking-[0.04em] text-primary focus:bg-white/5 focus:text-primary"
                  >
                    沉浸式作品欣赏
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-border" />
                  {[
                    ['账号管理', '/dashboard/account'],
                  ].map(([label, to]) => (
                    <DropdownMenuItem
                      key={to}
                      onSelect={() => navigate(to)}
                      className="cursor-pointer rounded-md px-5 py-3.5 text-base tracking-[0.04em] focus:bg-white/5 focus:text-primary"
                    >
                      {label}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator className="bg-border" />
                  <DropdownMenuItem
                    disabled={logout.isPending}
                    onSelect={() => {
                      logout.mutate();
                      if (location.pathname.startsWith('/dashboard')) {
                        navigate('/');
                      }
                    }}
                    className="cursor-pointer rounded-md px-5 py-3 text-sm text-muted-foreground focus:bg-white/5 focus:text-primary"
                  >
                    {logout.isPending ? '正在退出…' : '退出登录'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex h-7 items-center justify-center rounded-full bg-primary px-3.5 text-[10px] font-semibold tracking-[0.16em] text-primary-foreground transition-all duration-300 hover:bg-primary/90"
              >
                客户登录
              </button>
            )}
          </div>
        ) : (
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="col-start-3 grid size-11 place-items-center justify-self-end rounded-sm border border-border bg-background/60 text-foreground transition-colors hover:border-primary hover:text-primary"
            aria-label={mobileOpen ? '关闭菜单' : '打开菜单'}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? 'mobile-site-menu' : undefined}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        )}
      </nav>

      {/* Mobile Drawer */}
      <Drawer
        open={isMobile && mobileOpen}
        onOpenChange={setMobileOpen}
        direction="right"
        shouldScaleBackground={false}
      >
        <DrawerContent
          id="mobile-site-menu"
          className="w-[82vw] max-w-xs border-l border-border/70 bg-background/95 px-5 pb-4 pt-5 backdrop-blur-xl data-[vaul-drawer-direction=right]:sm:max-w-xs"
        >
          <DrawerTitle className="sr-only">站点导航</DrawerTitle>
          <DrawerDescription className="sr-only">
            选择要浏览的页面
          </DrawerDescription>
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[10px] tracking-[0.32em] text-muted-foreground">
              MENU
            </span>
            <DrawerClose asChild>
              <button
                type="button"
                aria-label="关闭菜单"
                className="grid size-9 place-items-center rounded-sm border border-border text-foreground/80 transition-colors hover:border-primary hover:text-primary"
              >
                <X size={16} />
              </button>
            </DrawerClose>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <ul className="grid grid-cols-2 gap-x-3 py-1">
              <li className="col-span-2 pb-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    window.setTimeout(openSiteCommand, 200);
                  }}
                  className="flex min-h-11 w-full items-center gap-2 rounded-sm border border-border/70 bg-card/60 px-4 text-left text-sm tracking-[0.1em] text-foreground/70 transition-colors hover:border-primary hover:text-primary"
                >
                  <Search className="size-4 shrink-0" />
                  <span>搜索 / 快速跳转</span>
                </button>
              </li>
              {primaryNavItems.map((item) => (
                <li
                  key={item.label}
                  className={item.to.startsWith('/works/') ? '' : 'col-span-2 border-b border-border/45'}
                >
                  <PrimaryNavLink
                    item={item}
                    onNavigate={() => setMobileOpen(false)}
                    className={cn(
                      'block min-h-11 w-full py-3 text-left text-sm font-medium tracking-[0.12em] text-foreground/85 transition-colors hover:text-primary aria-[current=page]:text-primary',
                      item.to.startsWith('/works/') && 'mb-2 rounded-sm border border-border bg-card px-4 hover:border-primary',
                    )}
                  />
                </li>
              ))}
              <li className="col-span-2 pt-3">
                {user ? (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        setGalleryOpen(true);
                      }}
                      className="min-h-11 w-full rounded-sm bg-primary px-3 text-sm font-semibold tracking-[0.16em] text-primary-foreground transition-colors hover:bg-primary/90"
                    >
                      沉浸式作品欣赏
                    </button>
                    <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        navigate('/dashboard');
                      }}
                      className="flex min-h-11 min-w-0 items-center gap-2 truncate text-left text-sm tracking-[0.08em] text-foreground/85"
                    >
                      <Camera className="size-4 shrink-0 text-primary" />
                      <span className="truncate">{user.username}</span>
                      <span className="shrink-0 text-xs text-primary">个人中心</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        logout.mutate();
                      }}
                      disabled={logout.isPending}
                      className="min-h-11 shrink-0 rounded-sm border border-border px-3 text-xs tracking-[0.16em] text-foreground/85 transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
                    >
                      退出登录
                    </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setAuthOpen(true);
                    }}
                    className="min-h-11 w-full rounded-sm bg-primary px-3 text-sm font-semibold tracking-[0.16em] text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    客户登录
                  </button>
                )}
              </li>
            </ul>
          </div>
        </DrawerContent>
      </Drawer>
      <SiteCommandPalette />
      <SiteAuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        onAuthenticated={() => setGalleryOpen(true)}
      />
      <ClientGalleryOverlay
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
      />
    </header>
  );
};

type DropdownSubItem = {
  label: string;
  to: string;
  highlight?: { mediaType: 'image' | 'video'; categoryName: string };
};

type DropdownItem =
  | {
      kind: 'groupLabel';
      label: string;
    }
  | {
      kind?: 'item';
      label: string;
      to?: string;
      highlight?: { mediaType: 'image' | 'video'; categoryName: string };
      subItems?: DropdownSubItem[];
    };

const NavDropdown: React.FC<{
  label: string;
  items: DropdownItem[];
  onSelect: (to: string, highlight?: { mediaType: 'image' | 'video'; categoryName: string }) => void;
}> = ({ label, items, onSelect }) => {
  const [open, setOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLLIElement>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleEnter = () => {
    clearTimer();
    setOpen(true);
  };

  const handleLeave = () => {
    clearTimer();
    timerRef.current = setTimeout(() => setOpen(false), 120);
  };

  return (
    <li
      ref={containerRef}
      className="relative"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onFocus={handleEnter}
      onBlur={handleLeave}
    >
      <button
        className="flex items-center gap-1 text-xs font-medium tracking-[0.16em] text-foreground/75 transition-colors hover:text-primary lg:text-sm"
        aria-haspopup="true"
        aria-expanded={open}
      >
        {label}
        <ChevronDown
          size={14}
          className={cn(
            'transition-transform duration-300',
            open ? 'rotate-180' : '',
          )}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="classical-menu absolute left-1/2 top-full z-50 mt-3 w-44 -translate-x-1/2 overflow-hidden rounded-sm border border-border bg-background/95 backdrop-blur-md"
            role="menu"
          >
            {items.map((item) => (
              <NavDropdownItem key={item.label} item={item} onSelect={onSelect} />
            ))}
            <div className="absolute left-1/2 top-0 h-px w-12 -translate-x-1/2 -translate-y-px bg-primary" />
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
  );
};

const NavDropdownItem: React.FC<{
  item: DropdownItem;
  onSelect: (to: string, highlight?: { mediaType: 'image' | 'video'; categoryName: string }) => void;
}> = ({ item, onSelect }) => {
  const [subOpen, setSubOpen] = useState(false);
  const subTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasSub = !('kind' in item) && !!item.subItems && item.subItems.length > 0;

  const clearSubTimer = () => {
    if (subTimerRef.current) {
      clearTimeout(subTimerRef.current);
      subTimerRef.current = null;
    }
  };

  const handleSubEnter = () => {
    clearSubTimer();
    setSubOpen(true);
  };

  const handleSubLeave = () => {
    clearSubTimer();
    subTimerRef.current = setTimeout(() => setSubOpen(false), 100);
  };

  if ('kind' in item && item.kind === 'groupLabel') {
    return (
      <li
        className="cursor-default px-5 pb-1 pt-3 text-[11px] font-medium tracking-widest text-muted-foreground/70"
        role="presentation"
      >
        {item.label}
      </li>
    );
  }

  if (hasSub) {
    return (
      <li
        className="relative"
        onMouseEnter={handleSubEnter}
        onMouseLeave={handleSubLeave}
      >
        <button
          className="flex w-full items-center justify-between px-5 py-3 text-left text-sm font-medium tracking-wider text-foreground/80 transition-colors hover:bg-muted/60 hover:text-primary"
          role="menuitem"
          aria-haspopup="true"
          aria-expanded={subOpen}
        >
          {item.label}
          <ChevronDown
            size={12}
            className={cn(
              'shrink-0 -rotate-90 transition-transform duration-200',
              subOpen ? 'rotate-0' : '',
            )}
          />
        </button>
        <AnimatePresence>
          {subOpen && !('kind' in item) && item.subItems && (
            <motion.ul
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="absolute left-full top-0 z-50 ml-1 w-40 overflow-hidden rounded-sm border border-border bg-background/95 shadow-lg backdrop-blur-md"
              role="menu"
            >
                  {!('kind' in item) && item.subItems?.map((sub) => (
                <li key={sub.label}>
                  <button
                    onClick={() => onSelect(sub.to, sub.highlight)}
                    className="block w-full px-4 py-2.5 text-left text-sm font-medium tracking-wider text-foreground/80 transition-colors hover:bg-muted/60 hover:text-primary"
                    role="menuitem"
                  >
                    {sub.label}
                  </button>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </li>
    );
  }

  return (
    <li>
      <button
        onClick={() => item.to && onSelect(item.to, item.highlight)}
        className="block w-full px-5 py-3 text-left text-sm font-medium tracking-wider text-foreground/80 transition-colors hover:bg-muted/60 hover:text-primary"
        role="menuitem"
      >
        {item.label}
      </button>
    </li>
  );
};

const MobileDropdownGroup: React.FC<{
  label: string;
  items: DropdownItem[];
  onClick: (to: string, highlight?: { mediaType: 'image' | 'video'; categoryName: string }) => void;
}> = ({ label, items, onClick }) => {
  const [open, setOpen] = useState(false);

  return (
    <li>
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between py-4 text-left text-sm font-medium tracking-widest text-foreground/80 transition-colors hover:text-primary"
        aria-expanded={open}
      >
        {label}
        <ChevronDown
          size={16}
          className={cn(
            'transition-transform duration-300',
            open ? 'rotate-180' : '',
          )}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="overflow-hidden pl-4"
          >
            <ul className="border-l border-border/60">
              {items.map((item) => (
                <MobileSubItem key={item.label} item={item} onClick={onClick} />
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
};

const MobileSubItem: React.FC<{
  item: DropdownItem;
  onClick: (to: string, highlight?: { mediaType: 'image' | 'video'; categoryName: string }) => void;
}> = ({ item, onClick }) => {
  const [open, setOpen] = useState(false);
  const hasSub = !('kind' in item) && !!item.subItems && item.subItems.length > 0;

  if ('kind' in item && item.kind === 'groupLabel') {
    return (
      <li
        className="cursor-default py-2 text-[11px] font-medium tracking-widest text-muted-foreground/70"
        role="presentation"
      >
        {item.label}
      </li>
    );
  }

  if (hasSub) {
    return (
      <li>
        <button
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between py-3 text-left text-sm tracking-wider text-foreground/70 transition-colors hover:text-primary"
          aria-expanded={open}
        >
          {item.label}
          <ChevronDown
            size={14}
            className={cn(
              'transition-transform duration-200',
              open ? 'rotate-180' : '',
            )}
          />
        </button>
        <AnimatePresence>
          {open && !('kind' in item) && item.subItems && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden pl-4"
            >
              <ul className="border-l border-border/40">
                {!('kind' in item) && item.subItems?.map((sub) => (
                  <li key={sub.label}>
                    <button
                      onClick={() => onClick(sub.to, sub.highlight)}
                      className="block w-full py-2.5 text-left text-sm tracking-wider text-foreground/60 transition-colors hover:text-primary"
                    >
                      {sub.label}
                    </button>
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </li>
    );
  }

  return (
    <li>
      <button
        onClick={() => item.to && onClick(item.to, item.highlight)}
        className="block w-full py-3 text-left text-sm tracking-wider text-foreground/70 transition-colors hover:text-primary"
      >
        {item.label}
      </button>
    </li>
  );
};

type SocialQrKey = 'xiaohongshu' | 'douyin' | 'channels';

const XiaohongshuQrIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M22.405 9.879c.002.016.01.02.07.019h.725a.797.797 0 0 0 .78-.972.794.794 0 0 0-.884-.618.795.795 0 0 0-.692.794c0 .101-.002.666.001.777zm-11.509 4.808c-.203.001-1.353.004-1.685.003a2.528 2.528 0 0 1-.766-.126.025.025 0 0 0-.03.014L7.7 16.127a.025.025 0 0 0 .01.032c.111.06.336.124.495.124.66.01 1.32.002 1.981 0 .01 0 .02-.006.023-.015l.712-1.545a.025.025 0 0 0-.024-.036zM.477 9.91c-.071 0-.076.002-.076.01a.834.834 0 0 0-.01.08c-.027.397-.038.495-.234 3.06-.012.24-.034.389-.135.607-.026.057-.033.042.003.112.046.092.681 1.523.787 1.74.008.015.011.02.017.02.008 0 .033-.026.047-.044.147-.187.268-.391.371-.606.306-.635.44-1.325.486-1.706.014-.11.021-.22.03-.33l.204-2.616.022-.293c.003-.029 0-.033-.03-.034zm7.203 3.757a1.427 1.427 0 0 1-.135-.607c-.004-.084-.031-.39-.235-3.06a.443.443 0 0 0-.01-.082c-.004-.011-.052-.008-.076-.008h-1.48c-.03.001-.034.005-.03.034l.021.293c.076.982.153 1.964.233 2.946.05.4.186 1.085.487 1.706.103.215.223.419.37.606.015.018.037.051.048.049.02-.003.742-1.642.804-1.765.036-.07.03-.055.003-.112zm3.861-.913h-.872a.126.126 0 0 1-.116-.178l1.178-2.625a.025.025 0 0 0-.023-.035l-1.318-.003a.148.148 0 0 1-.135-.21l.876-1.954a.025.025 0 0 0-.023-.035h-1.56c-.01 0-.02.006-.024.015l-.926 2.068c-.085.169-.314.634-.399.938a.534.534 0 0 0-.02.191.46.46 0 0 0 .23.378.981.981 0 0 0 .46.119h.59c.041 0-.688 1.482-.834 1.972a.53.53 0 0 0-.023.172.465.465 0 0 0 .23.398c.15.092.342.12.475.12l1.66-.001c.01 0 .02-.006.023-.015l.575-1.28a.025.025 0 0 0-.024-.035zm-6.93-4.937H3.1a.032.032 0 0 0-.034.033c0 1.048-.01 2.795-.01 6.829 0 .288-.269.262-.28.262h-.74c-.04.001-.044.004-.04.047.001.037.465 1.064.555 1.263.01.02.03.033.051.033.157.003.767.009.938-.014.153-.02.3-.06.438-.132.3-.156.49-.419.595-.765.052-.172.075-.353.075-.533.002-2.33 0-4.66-.007-6.991a.032.032 0 0 0-.032-.032zm11.784 6.896c0-.014-.01-.021-.024-.022h-1.465c-.048-.001-.049-.002-.05-.049v-4.66c0-.072-.005-.07.07-.07h.863c.08 0 .075.004.075-.074V8.393c0-.082.006-.076-.08-.076h-3.5c-.064 0-.075-.006-.075.073v1.445c0 .083-.006.077.08.077h.854c.075 0 .07-.004.07.07v4.624c0 .095.008.084-.085.084-.37 0-1.11-.002-1.304 0-.048.001-.06.03-.06.03l-.697 1.519s-.014.025-.008.036c.006.01.013.008.058.008 1.748.003 3.495.002 5.243.002.03-.001.034-.006.035-.033v-1.539zm4.177-3.43c0 .013-.007.023-.02.024-.346.006-.692.004-1.037.004-.014-.002-.022-.01-.022-.024-.005-.434-.007-.869-.01-1.303 0-.072-.006-.071.07-.07l.733-.003c.041 0 .081.002.12.015.093.025.16.107.165.204.006.431.002 1.153.001 1.153zm2.67.244a1.953 1.953 0 0 0-.883-.222h-.18c-.04-.001-.04-.003-.042-.04V10.21c0-.132-.007-.263-.025-.394a1.823 1.823 0 0 0-.153-.53 1.533 1.533 0 0 0-.677-.71 2.167 2.167 0 0 0-1-.258c-.153-.003-.567 0-.72 0-.07 0-.068.004-.068-.065V7.76c0-.031-.01-.041-.046-.039H17.93s-.016 0-.023.007c-.006.006-.008.012-.008.023v.546c-.008.036-.057.015-.082.022h-.95c-.022.002-.028.008-.03.032v1.481c0 .09-.004.082.082.082h.913c.082 0 .072.128.072.128V11.19s.003.117-.06.117h-1.482c-.068 0-.06.082-.06.082v1.445s-.01.068.064.068h1.457c.082 0 .076-.006.076.079v3.225c0 .088-.007.081.082.081h1.43c.09 0 .082.007.082-.08v-3.27c0-.029.006-.035.033-.035l2.323-.003c.098 0 .191.02.28.061a.46.46 0 0 1 .274.407c.008.395.003.79.003 1.185 0 .259-.107.367-.33.367h-1.218c-.023.002-.029.008-.028.033.184.437.374.871.57 1.303a.045.045 0 0 0 .04.026c.17.005.34.002.51.003.15-.002.517.004.666-.01a2.03 2.03 0 0 0 .408-.075c.59-.18.975-.698.976-1.313v-1.981c0-.128-.01-.254-.034-.38 0 .078-.029-.641-.724-.998z"
      fill="currentColor"
      transform="translate(3.2 3.23) scale(0.73)"
    />
  </svg>
);

const DouyinQrIcon = ({ size = 20 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" fill="currentColor" />
  </svg>
);

const ChannelsQrIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M19.194 3.181c1.162-.47 2.155-.019 2.672 1.277C23.26 7.944 20 21.133 17.441 21.133c-.828 0-1.657-.688-2.624-1.926a23 23 0 0 1-1.357-1.974c-.374-.6-.742-1.232-1.095-1.87L12 14.69l-.018.032a44 44 0 0 1-1.442 2.511c-.467.75-.922 1.416-1.358 1.974c-.966 1.238-1.795 1.926-2.623 1.926C4 21.133.74 7.943 2.133 4.458C2.651 3.162 3.644 2.71 4.806 3.18c.842.34 1.772 1.156 2.81 2.376A32 32 0 0 1 9.548 8.11a59 59 0 0 1 2.137 3.36l.316.538l.316-.538a62 62 0 0 1 1.696-2.71l.44-.65a32 32 0 0 1 1.931-2.553c1.039-1.22 1.968-2.035 2.81-2.376M4.324 4.353c-.49-.199-.743-.084-1.005.57c-.457 1.145-.265 4.028.413 7.264l.158.724l.174.733c.856 3.46 2.087 6.224 2.495 6.224c.28 0 .889-.506 1.615-1.436c.405-.518.835-1.148 1.28-1.863c.362-.581.72-1.194 1.063-1.816l.415-.767l.348-.671l-.364-.638l-.332-.566a58 58 0 0 0-2.09-3.287a31 31 0 0 0-1.852-2.45c-.916-1.077-1.716-1.778-2.318-2.021m16.356.57c-.261-.654-.514-.769-1.005-.57c-.602.243-1.402.944-2.317 2.02a31 31 0 0 0-1.852 2.45a56 56 0 0 0-1.687 2.615l-.574.962l-.527.915l.181.35l.245.465a43 43 0 0 0 1.401 2.438a22 22 0 0 0 1.28 1.864c.727.93 1.336 1.436 1.616 1.436c.408 0 1.639-2.763 2.494-6.224l.174-.733c.805-3.523 1.063-6.758.571-7.987" fill="currentColor" />
  </svg>
);

const Footer = () => {
  const [activeQr, setActiveQr] = useState<SocialQrKey | null>(null);
  const qrCloseTimer = useRef<number | null>(null);
  const canHover =
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const cancelQrClose = () => {
    if (qrCloseTimer.current !== null) {
      window.clearTimeout(qrCloseTimer.current);
      qrCloseTimer.current = null;
    }
  };
  const scheduleQrClose = () => {
    cancelQrClose();
    qrCloseTimer.current = window.setTimeout(() => {
      setActiveQr(null);
      qrCloseTimer.current = null;
    }, 140);
  };
  const { data: settings } = useQuery({
    queryKey: ['site-settings'],
    queryFn: portfolio.getSiteSettings,
    staleTime: 60_000,
  });
  const { data: homepageCopy } = useQuery({
    queryKey: ['homepage-copy'],
    queryFn: portfolio.getHomepageCopy,
    staleTime: 60_000,
  });

  const cooperationEmail =
    homepageCopy?.cooperationEmail?.trim() ||
    settings?.email?.trim() ||
    '';
  const cooperationPhone = homepageCopy?.cooperationPhone?.trim() || '';
  const currentYear = new Date().getFullYear();
  const socialQrItems: Array<{
    key: SocialQrKey;
    label: string;
    image: string;
    icon: React.FC<{ size?: number }>;
  }> = [
    {
      key: 'douyin',
      label: '抖音',
      image: publicAsset('/images/social/douyin-qr.png'),
      icon: DouyinQrIcon,
    },
    {
      key: 'xiaohongshu',
      label: '小红书',
      image: publicAsset('/images/social/xiaohongshu-qr.png'),
      icon: XiaohongshuQrIcon,
    },
    {
      key: 'channels',
      label: '视频号',
      image: publicAsset('/images/social/channels-qr.png'),
      icon: ChannelsQrIcon,
    },
  ];

  return (
    <footer className="bg-background">
      <div className="mx-auto max-w-7xl px-6 py-12 md:px-12 md:py-16">
        <div
          className={cn(
            'grid gap-10 md:gap-12',
            cooperationEmail || cooperationPhone
              ? 'md:grid-cols-[1.6fr_1fr_1fr_1fr]'
              : 'md:grid-cols-[1.6fr_1fr_1fr]',
          )}
        >
          {/* 品牌区 */}
          <div className="flex flex-col items-start gap-4">
            <img
              src={brandLogo}
              alt="Amy Misty 摄影"
              className="brand-logo h-8 w-auto"
            />
            {homepageCopy?.footerCopyright?.trim() && (
              <p className="text-left text-sm tracking-[0.08em] text-foreground/55">
                {homepageCopy.footerCopyright}
              </p>
            )}
          </div>

          {/* 网站导航 */}
          <div>
            <h4 className="mb-5 text-xs font-medium tracking-[0.22em] text-foreground/85">
              网站导航
            </h4>
            <ul className="space-y-3">
              {primaryNavItems.map((item) => (
                <li key={item.to}>
                  <PrimaryNavLink
                    item={item}
                    className="text-sm tracking-[0.06em] text-foreground/55 transition-colors hover:text-primary"
                  />
                </li>
              ))}
            </ul>
          </div>

          {/* 商业合作 */}
          {(cooperationEmail || cooperationPhone) && (
            <div>
              <h4 className="mb-5 text-xs font-medium tracking-[0.22em] text-foreground/85">
                商业合作
              </h4>
              <div className="space-y-4 text-left text-sm tracking-[0.06em] text-foreground/55">
                {cooperationEmail && (
                  <div>
                    <p className="text-xs tracking-[0.16em] text-foreground/45">
                      邮箱
                    </p>
                    <UniversalLink
                      to={`mailto:${cooperationEmail}`}
                      className="mt-1.5 block text-left text-sm text-foreground/75 transition-colors hover:text-primary"
                    >
                      {cooperationEmail}
                    </UniversalLink>
                  </div>
                )}
                {cooperationPhone && (
                  <div>
                    <p className="text-xs tracking-[0.16em] text-foreground/45">
                      电话
                    </p>
                    <UniversalLink
                      to={`tel:${cooperationPhone}`}
                      className="mt-1.5 block text-left text-sm text-foreground/75 transition-colors hover:text-primary"
                    >
                      {cooperationPhone}
                    </UniversalLink>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 关注我 */}
          <div className="text-left">
            <h4 className="mb-5 text-left text-xs font-medium tracking-[0.22em] text-foreground/85">
              关注我
            </h4>
            <div className="flex items-center justify-start gap-2.5">
              {socialQrItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeQr === item.key;
                return (
                  <Popover
                    key={item.key}
                    open={isActive}
                    onOpenChange={(next) => setActiveQr(next ? item.key : null)}
                  >
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label={`查看${item.label}二维码`}
                        onMouseEnter={() => {
                          if (!canHover) return;
                          cancelQrClose();
                          setActiveQr(item.key);
                        }}
                        onMouseLeave={() => {
                          if (!canHover) return;
                          scheduleQrClose();
                        }}
                        className={cn(
                          'flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-300',
                          isActive
                            ? 'border-primary/70 bg-primary/10 text-primary'
                            : 'border-foreground/15 bg-background text-foreground/65 hover:border-primary/60 hover:text-primary',
                        )}
                      >
                        <Icon size={19} />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      side="top"
                      align="center"
                      sideOffset={12}
                      onOpenAutoFocus={(event) => event.preventDefault()}
                      onMouseEnter={cancelQrClose}
                      onMouseLeave={() => {
                        if (!canHover) return;
                        scheduleQrClose();
                      }}
                      className="qr-popover relative w-44 border border-border bg-white p-2 shadow-2xl md:w-52"
                    >
                      <img
                        src={item.image}
                        alt={`${item.label}二维码`}
                        className="block aspect-square h-auto w-full object-contain"
                      />
                      <span className="absolute left-1/2 top-full h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-b border-r border-border bg-white" />
                    </PopoverContent>
                  </Popover>
                );
              })}
            </div>
          </div>
        </div>

        {/* 底栏 */}
        <div className="mt-10 flex flex-col items-center gap-2 md:flex-row md:justify-center md:gap-8">
          <p className="text-xs tracking-[0.1em] text-foreground/40">
            © {currentYear} Atopos鹿野
          </p>
          <UniversalLink
            to="https://beian.miit.gov.cn/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs tracking-[0.1em] text-foreground/40 transition-colors hover:text-primary"
          >
            赣ICP备2026004191号-1
          </UniversalLink>
        </div>
      </div>
    </footer>
  );
};

const Layout = () => {
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isDashboardRoute = location.pathname.startsWith('/dashboard');
  useScrollReveal(location.pathname);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {!isAdminRoute && <Nav />}
      <motion.main
        key={location.pathname}
        className={cn('min-w-0 flex-1', !isAdminRoute && 'site-main')}
        initial={{ opacity: 0, y: reducedMotion ? 0 : 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <Outlet />
      </motion.main>
      {!isAdminRoute && !isDashboardRoute && <Footer />}
    </div>
  );
};

export default Layout;
