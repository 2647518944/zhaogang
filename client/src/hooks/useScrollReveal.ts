import { useEffect } from 'react';

/**
 * 整站滚动渐显：自动为主内容里的 section 注册进入视口动画，
 * 动态新增的区块通过 MutationObserver 继续注册，尊重减少动态效果偏好。
 */
export const useScrollReveal = (pathname: string) => {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const registered = new WeakSet<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('reveal-visible');
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -6% 0px' },
    );

    const register = () => {
      document
        .querySelectorAll('main section:not([data-no-reveal])')
        .forEach((section) => {
          if (registered.has(section)) return;
          registered.add(section);
          section.classList.add('reveal-on-scroll');
          observer.observe(section);
        });
    };

    register();
    const main = document.querySelector('main');
    const mutations = new MutationObserver(register);
    if (main) mutations.observe(main, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, [pathname]);
};
