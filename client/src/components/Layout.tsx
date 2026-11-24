import { useEffect, useState, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Menu, X, Instagram, Mail, ChevronDown } from 'lucide-react';
import { cn } from '@client/src/lib/utils';
import { useIsMobile } from '@client/src/hooks/use-mobile';
import CameraCursor from '@client/src/components/CameraCursor';
import ShutterLogo from '@client/src/components/ShutterLogo';
import signatureImg from '@client/src/assets/signature.png';
import * as portfolio from '@client/src/api/portfolio';
import { UniversalLink } from '@client/src/components/UniversalLink';
import { Image } from '@client/src/components/ui/image';
import type { Category } from '@shared/api.interface';

const Nav = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const logoBtnRef = useRef<HTMLButtonElement>(null);

  const { data: homepageCopy } = useQuery({
    queryKey: ['homepage-copy'],
    queryFn: portfolio.getHomepageCopy,
    staleTime: 60_000,
  });
  const { data: imageCategoriesData } = useQuery({
    queryKey: ['categories', 'image'],
    queryFn: () => portfolio.getCategoryList('image'),
    staleTime: 60_000,
  });
  const { data: videoCategoriesData } = useQuery({
    queryKey: ['categories', 'video'],
    queryFn: () => portfolio.getCategoryList('video'),
    staleTime: 60_000,
  });

  const signatureSrc = homepageCopy?.signatureUrl || signatureImg;
  const categoryHref = (
    mediaType: 'photos' | 'videos',
    category: Category,
  ) =>
    `/works/${mediaType}?category=${encodeURIComponent(
      category.slug || category.nameZh,
    )}`;
  const workNavItems: DropdownItem[] = [
    { kind: 'groupLabel', label: '图片' },
    { label: '全部图片', to: '/works/photos' },
    ...(imageCategoriesData?.items ?? []).map((category) => ({
      label: category.nameZh,
      to: categoryHref('photos', category),
    })),
    { kind: 'groupLabel', label: '视频' },
    { label: '全部视频', to: '/works/videos' },
    ...(videoCategoriesData?.items ?? []).map((category) => ({
      label: category.nameZh,
      to: categoryHref('videos', category),
    })),
  ];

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBrandClick = () => {
    setMobileOpen(false);
    navigate('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header
      className={cn(
        'site-header fixed top-0 left-0 right-0 z-50 transition-all duration-500 ease-out',
        scrolled ? 'nav-scrolled' : 'nav-top',
      )}
    >
      <nav className="site-nav mx-auto grid max-w-[96rem] grid-cols-[1fr_auto_1fr] items-center px-6 py-5 md:px-12">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <button
            ref={logoBtnRef}
            onClick={handleBrandClick}
            className="group shrink-0 transition-transform hover:scale-105 active:scale-95"
            aria-label="返回首页"
          >
            <ShutterLogo size={36} className="transition-all duration-300 group-hover:drop-shadow-[0_0_8px_hsla(42_71%_57%_0.5)]" />
          </button>
          <div className="flex items-center pointer-events-none">
            <Image
              src={signatureSrc}
              alt="鹿野"
              priority
              className="h-8 w-auto bg-transparent object-contain md:h-10"
              style={{ filter: 'brightness(0) invert(1)' }}
              />
          </div>
        </div>

        {/* Desktop Nav */}
        {!isMobile && (
          <ul className="flex items-center justify-center gap-10">
            <NavDropdown
              label="作品"
              items={workNavItems}
              onSelect={handleNavClick}
            />
            <li>
              <button
                type="button"
                onClick={() => handleNavClick('/#journey')}
                className="text-sm font-medium tracking-widest text-foreground/80 transition-colors hover:text-primary"
              >
                历程
              </button>
            </li>
            <NavDropdown
              label="关于"
              items={[
                { label: '个人档案', to: '/about' },
                { label: '商业合作', to: '/cooperation' },
              ]}
              onSelect={handleNavClick}
            />
          </ul>
        )}

        {/* Right actions */}
        {!isMobile ? (
          <div className="flex items-center justify-end gap-3">
            <UniversalLink
              to="/cooperation"
              className="flex h-10 w-10 items-center justify-center border border-border bg-foreground/[0.03] text-foreground/70 transition-all duration-300 hover:border-primary/60 hover:text-primary"
              aria-label="联系合作"
            >
              <Mail size={17} strokeWidth={1.5} />
            </UniversalLink>
            <UniversalLink
              to="/cooperation"
              className="inline-flex h-10 items-center justify-center bg-primary px-6 text-[10px] font-semibold tracking-[0.22em] text-primary-foreground transition-all duration-300 hover:bg-primary/90"
            >
              联系合作
            </UniversalLink>
          </div>
        ) : (
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="col-start-3 justify-self-end p-2 text-foreground transition-colors hover:text-primary"
            aria-label={mobileOpen ? '关闭菜单' : '打开菜单'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        )}
      </nav>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {isMobile && mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="border-t border-border bg-background/95 backdrop-blur-md"
          >
            <ul className="flex flex-col px-6 py-4">
              <MobileDropdownGroup
                label="作品"
                items={workNavItems}
                onClick={handleNavClick}
              />
              <MobileDropdownGroup
                label="关于"
                items={[
                  { label: '个人档案', to: '/about' },
                  { label: '商业合作', to: '/cooperation' },
                ]}
                onClick={handleNavClick}
              />
              <li>
                <button
                  type="button"
                  onClick={() => handleNavClick('/cooperation')}
                  className="w-full py-4 text-left text-sm font-medium tracking-widest text-primary"
                >
                  联系合作
                </button>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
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
        className="flex items-center gap-1 text-sm font-medium tracking-widest text-foreground/80 transition-colors hover:text-primary"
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

const XiaohongshuIcon = ({ size = 18 }: { size?: number }) => (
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
    <path d="M8 8h3v8H8z" />
    <path d="M13 12h3v4h-3z" />
    <path d="M16 8h.01" />
  </svg>
);

const DouyinIcon = ({ size = 18 }: { size?: number }) => (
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
    <path d="M9 18a4 4 0 0 1-4-4V6" />
    <path d="M9 10v8" />
    <path d="M15 6a4 4 0 0 0 4 4" />
    <path d="M15 6v10" />
    <path d="M9 18a3 3 0 0 1-3-3" />
  </svg>
);

const WeiboIcon = ({ size = 18 }: { size?: number }) => (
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
    <ellipse cx="12" cy="14" rx="7" ry="5" />
    <path d="M17 8a4 4 0 0 0-4-3" />
    <circle cx="17" cy="8" r="0.5" fill="currentColor" stroke="none" />
    <circle cx="19" cy="5.5" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);

const CtripIcon = ({ size = 18 }: { size?: number }) => (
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
    <path d="M12 22c-4.5 0-8-2.5-8-6v-3c0-3.5 3.5-6 8-6s8 2.5 8 6v3c0 3.5-3.5 6-8 6z" />
    <path d="M9 10h6" />
    <path d="M9 14h6" />
    <circle cx="7" cy="13" r="1" fill="currentColor" stroke="none" />
    <circle cx="17" cy="13" r="1" fill="currentColor" stroke="none" />
    <path d="M8 6l4-3 4 3" />
  </svg>
);

const Footer = () => {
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

  type SocialKey = 'xiaohongshuUrl' | 'douyinUrl' | 'weiboUrl' | 'instagramUrl' | 'ctripUrl';

  const socialLinks: Array<{
    key: SocialKey;
    label: string;
    icon: React.FC<{ size?: number }>;
  }> = [
    { key: 'xiaohongshuUrl', label: '小红书', icon: XiaohongshuIcon },
    { key: 'douyinUrl', label: '抖音', icon: DouyinIcon },
    { key: 'weiboUrl', label: '微博', icon: WeiboIcon },
    { key: 'instagramUrl', label: 'Instagram', icon: Instagram as React.FC<{ size?: number }> },
    { key: 'ctripUrl', label: '携程', icon: CtripIcon },
  ];

  const getSocialHref = (url: string): string => {
    const trimmed = url.trim();
    if (!trimmed) return '#';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  };

  const visibleLinks = socialLinks.filter(
    ({ key }) => settings?.[key] && settings[key].trim().length > 0,
  );
  const cooperationEmail =
    homepageCopy?.cooperationEmail?.trim() ||
    settings?.email?.trim() ||
    '';
  const cooperationPhone = homepageCopy?.cooperationPhone?.trim() || '';
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <div className="flex flex-col gap-8 py-12 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <ShutterLogo size={44} />
            <div>
              <p className="font-display text-2xl font-light tracking-[0.08em]">
                光影诗篇
              </p>
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.3em] text-muted-foreground">
                Fine Art Photography
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {visibleLinks.map(({ key, label, icon: Icon }) => (
              <UniversalLink
                key={key}
                to={getSocialHref(settings![key])}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 w-11 items-center justify-center border border-border bg-foreground/[0.035] text-foreground/65 transition-all duration-300 hover:border-primary/60 hover:text-primary"
                aria-label={label}
              >
                <Icon size={18} />
              </UniversalLink>
            ))}
            {settings?.email && settings.email.trim().length > 0 && (
              <UniversalLink
                to={`mailto:${settings.email.trim()}`}
                className="flex h-11 w-11 items-center justify-center border border-border bg-foreground/[0.035] text-foreground/65 transition-all duration-300 hover:border-primary/60 hover:text-primary"
                aria-label="Email"
              >
                <Mail size={18} />
              </UniversalLink>
            )}
          </div>
        </div>

        <div className="grid gap-5 border-t border-border py-7 text-xs leading-7 text-muted-foreground md:grid-cols-2 md:items-end">
          <div className="space-y-1">
            {cooperationEmail && (
              <p>
                商业合作：邮箱
                <UniversalLink
                  to={`mailto:${cooperationEmail}`}
                  className="ml-2 text-foreground/75 transition-colors hover:text-primary"
                >
                  {cooperationEmail}
                </UniversalLink>
              </p>
            )}
            {cooperationPhone && (
              <p>
                联系电话：
                <UniversalLink
                  to={`tel:${cooperationPhone}`}
                  className="ml-2 text-foreground/75 transition-colors hover:text-primary"
                >
                  {cooperationPhone}
                </UniversalLink>
              </p>
            )}
          </div>

          <div className="md:text-right">
            <p>所有作品均受版权保护</p>
            <p className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground/55">
              © {currentYear} 光影诗篇
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};

const Layout = () => {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {!isAdminRoute && <CameraCursor />}
      {!isAdminRoute && <Nav />}
      <main className={cn('flex-1', !isAdminRoute && 'pt-20')}>
        <Outlet />
      </main>
      {!isAdminRoute && <Footer />}
    </div>
  );
};

export default Layout;
