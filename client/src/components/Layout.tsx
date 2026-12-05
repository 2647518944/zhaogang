import { useEffect, useState, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Menu, X, ChevronDown, Camera } from 'lucide-react';
import { cn } from '@client/src/lib/utils';
import { publicAsset } from '@client/src/lib/public-asset';
import SiteAuthDialog from '@client/src/components/SiteAuthDialog';
import ClientGalleryOverlay from '@client/src/components/ClientGalleryOverlay';
import { useSiteAuth } from '@client/src/hooks/useSiteAuth';
import { useIsMobile } from '@client/src/hooks/use-mobile';
import { useScrollReveal } from '@client/src/hooks/useScrollReveal';
import brandLogo from '@client/src/assets/brand-logo.png';
import * as portfolio from '@client/src/api/portfolio';
import { UniversalLink } from '@client/src/components/UniversalLink';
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

const Nav = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const { user, logout } = useSiteAuth();
  const isMobile = useIsMobile();
  const reducedMotion = useReducedMotion();
  const navigate = useNavigate();
  const location = useLocation();
  const logoBtnRef = useRef<HTMLButtonElement>(null);

  const isNavActive = (to: string) =>
    !to.startsWith('/#') &&
    (location.pathname === to || location.pathname.startsWith(`${to}/`));

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  const scrollToSection = (hash: string) => {
    const el = document.getElementById(hash);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };

  const handleNavClick = (to: string, highlight?: { mediaType: 'image' | 'video'; categoryName: string }) => {
    setMobileOpen(false);
    if (to.startsWith('/#')) {
      const hash = to.slice(2);
      const doScroll = () => {
        scrollToSection(hash);
        if (highlight) {
          window.dispatchEvent(
            new CustomEvent('highlight-category', { detail: highlight }),
          );
        }
      };
      if (window.location.pathname === '/') {
        doScroll();
      } else {
        navigate('/');
        setTimeout(doScroll, 100);
      }
      return;
    }
    navigate(to);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBrandClick = () => {
    setMobileOpen(false);
    navigate('/');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <header
      className={cn(
        'site-header fixed top-0 left-0 right-0 z-50 transition-all duration-500 ease-out',
        scrolled || mobileOpen ? 'nav-scrolled' : 'nav-top',
      )}
    >
      <nav className="site-nav mx-auto grid min-h-14 max-w-[110rem] grid-cols-[1fr_auto_1fr] items-center py-1 md:min-h-0 md:px-10 lg:px-12">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <button
            ref={logoBtnRef}
            onClick={handleBrandClick}
            className="logo-brand group flex min-h-11 shrink-0 items-center transition-transform hover:scale-[1.02] active:scale-95 md:min-h-0"
            aria-label="返回首页"
          >
            <img
              src={brandLogo}
              alt="Amy Misty 摄影"
              width={404}
              height={133}
              draggable={false}
              className="brand-logo h-7 w-auto object-contain transition-opacity duration-300 group-hover:opacity-80 md:h-8"
            />
          </button>
        </div>

        {/* Desktop Nav */}
        {!isMobile && (
          <ul className="flex items-center justify-center gap-6 lg:gap-10 xl:gap-14">
            {primaryNavItems.map((item) => (
              <li key={item.label}>
                <button
                  type="button"
                  onClick={() => handleNavClick(item.to)}
                  aria-current={isNavActive(item.to) ? 'page' : undefined}
                  className={cn(
                    'text-xs font-medium tracking-[0.16em] transition-colors hover:text-primary lg:text-sm',
                    isNavActive(item.to)
                      ? 'text-primary'
                      : 'text-foreground/85',
                  )}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Right actions */}
        {!isMobile ? (
          <div className="flex items-center justify-end gap-2">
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
                  className="w-64 rounded-xl border-border bg-[#242424] p-3 text-foreground shadow-2xl"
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
      <AnimatePresence>
        {isMobile && mobileOpen && (
          <motion.div
            id="mobile-site-menu"
            initial={{ opacity: 0, y: reducedMotion ? 0 : -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : -10 }}
            transition={{ duration: reducedMotion ? 0 : 0.3, ease: 'easeOut' }}
            className="mobile-site-menu overflow-y-auto overscroll-contain border-t border-border bg-background/95 backdrop-blur-md"
          >
            <ul className="grid grid-cols-2 gap-x-3 py-3">
              {primaryNavItems.map((item) => (
                <li
                  key={item.label}
                  className={item.to.startsWith('/works/') ? '' : 'col-span-2 border-b border-border/45'}
                >
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.to)}
                    aria-current={isNavActive(item.to) ? 'page' : undefined}
                    className={cn(
                      'min-h-11 w-full py-3 text-left text-sm font-medium tracking-[0.12em] transition-colors hover:text-primary',
                      item.to.startsWith('/works/') && 'mb-2 rounded-sm border border-border bg-card px-4 hover:border-primary',
                      isNavActive(item.to)
                        ? 'text-primary'
                        : 'text-foreground/85',
                    )}
                  >
                    {item.label}
                  </button>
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
          </motion.div>
        )}
      </AnimatePresence>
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
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <path d="M7.5 7.5h9v9h-9z" />
    <path d="M13 9.5h3.5V13H13z" />
    <circle cx="16.5" cy="7.5" r="0.7" fill="currentColor" stroke="none" />
  </svg>
);

const DouyinQrIcon = ({ size = 20 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M10 17.5a4 4 0 1 1-3-3.87" />
    <path d="M10 17.5V5.5c1.15 2.3 3.15 3.55 6 3.8" />
    <path d="M16 4v5.3" />
  </svg>
);

const ChannelsQrIcon = ({ size = 20 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M8.2 7.5c2.2 0 3.8 4.5 6 4.5s2.8-2.2 2.1-3.5c-.8-1.5-2.7-1.4-4.1.2L8.2 13c-1.4 1.6-3.4 1.7-4.2.2-.7-1.3.2-3.2 2.1-3.2 2.2 0 3.8 4.5 6 4.5 1.9 0 2.7-1.5 2.1-2.7" />
  </svg>
);

const Footer = () => {
  const [activeQr, setActiveQr] = useState<SocialQrKey | null>(null);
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
                  <UniversalLink
                    to={item.to}
                    className="text-sm tracking-[0.06em] text-foreground/55 transition-colors hover:text-primary"
                  >
                    {item.label}
                  </UniversalLink>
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
                  <div
                    key={item.key}
                    className="relative"
                    onMouseEnter={() => setActiveQr(item.key)}
                    onMouseLeave={() => setActiveQr(null)}
                  >
                    {isActive && (
                      <div className="qr-popover absolute bottom-full left-1/2 z-50 mb-3 w-44 -translate-x-1/2 border border-border bg-white p-2 shadow-2xl md:w-52">
                        <img
                          src={item.image}
                          alt={`${item.label}二维码`}
                          className="block aspect-square h-auto w-full object-contain"
                        />
                        <span className="absolute left-1/2 top-full h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-b border-r border-border bg-white" />
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={`查看${item.label}二维码`}
                      aria-expanded={isActive}
                      onClick={() =>
                        setActiveQr((current) =>
                          current === item.key ? null : item.key,
                        )
                      }
                      onFocus={() => setActiveQr(item.key)}
                      className={cn(
                        'flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-300',
                        isActive
                          ? 'border-primary/70 bg-primary/10 text-primary'
                          : 'border-foreground/15 bg-background text-foreground/65 hover:border-primary/60 hover:text-primary',
                      )}
                    >
                      <Icon size={19} />
                    </button>
                  </div>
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
