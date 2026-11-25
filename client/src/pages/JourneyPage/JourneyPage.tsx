import React from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getHomepageCopy } from '@client/src/api/portfolio';
import ShutterSpinner from '@client/src/components/ui/shutter-spinner';
import { buildJourneyEntries } from '@client/src/utils/journey';
import { cn } from '@client/src/lib/utils';
import type { HomepageCopy } from '@shared/api.interface';

const JourneyPage: React.FC = () => {
  const { data: copy, isLoading } = useQuery<HomepageCopy>({
    queryKey: ['homepage-copy'],
    queryFn: getHomepageCopy,
    staleTime: 60 * 1000,
    retry: 1,
  });
  const entries = copy ? buildJourneyEntries(copy) : [];

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <ShutterSpinner size={40} className="animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-16 md:px-12 md:py-20">
      <motion.header
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="text-center"
      >
        <p className="font-mono text-[9px] uppercase tracking-[0.4em] text-primary/65">
          Journey Through Time
        </p>
        <h1 className="mt-4 font-display text-3xl font-light md:text-5xl">
          时间历程
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-muted-foreground">
          回望每一次选择、相遇与被光照亮的时刻。
        </p>
      </motion.header>

      {entries.length === 0 ? (
        <div className="mt-14 border border-dashed border-border px-6 py-16 text-center text-muted-foreground">
          暂无时间历程
        </div>
      ) : (
        <div className="relative mx-auto mt-14 max-w-5xl md:mt-18">
          <span
            className="absolute bottom-0 left-4 top-0 w-px bg-gradient-to-b from-transparent via-primary/45 to-transparent md:left-1/2"
            aria-hidden="true"
          />
          <div className="space-y-4 md:space-y-6">
            {entries.map((entry, index) => {
              const isLeft = index % 2 === 0;
              return (
                <motion.div
                  key={`${entry.year}-${entry.category}-${entry.text}`}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-70px 0px' }}
                  transition={{
                    duration: 0.65,
                    delay: Math.min(index * 0.04, 0.24),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group relative grid grid-cols-[2rem_minmax(0,1fr)] items-start md:grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)]"
                >
                  <span
                    className="absolute left-4 top-8 z-10 h-3 w-3 -translate-x-1/2 rotate-45 border border-primary/65 bg-background transition-all duration-500 group-hover:scale-125 group-hover:border-primary group-hover:bg-primary md:left-1/2"
                    aria-hidden="true"
                  />
                  <article
                    className={cn(
                      'col-start-2 w-full origin-center border border-border/65 bg-card/35 p-5',
                      'transition-[transform,background-color,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]',
                      'group-hover:scale-[1.035] group-hover:border-primary/55 group-hover:bg-primary/[0.035]',
                      'will-change-transform md:p-6',
                      isLeft ? 'md:col-start-1' : 'md:col-start-3',
                    )}
                  >
                    <div className="flex items-start justify-between gap-5">
                      <span className="font-display text-3xl font-light text-muted-foreground transition-colors delay-75 duration-300 group-hover:text-primary md:text-4xl">
                        {entry.year}
                      </span>
                      <span className="border border-border/70 px-2 py-1 font-mono text-[8px] tracking-[0.24em] text-muted-foreground/65 transition-colors delay-75 duration-300 group-hover:border-primary/45 group-hover:text-primary">
                        {entry.category}
                      </span>
                    </div>
                    <span className="mt-4 block h-px w-10 bg-primary/30 transition-all duration-500 group-hover:w-16 group-hover:bg-primary/70" />
                    <p className="mt-4 font-display text-base leading-7 tracking-[0.08em] text-foreground/72 transition-colors delay-75 duration-300 group-hover:text-primary md:text-lg">
                      {entry.text}
                    </p>
                  </article>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-12 text-center">
        <Link
          to="/"
          className="font-mono text-[9px] uppercase tracking-[0.3em] text-muted-foreground transition-colors hover:text-primary"
        >
          ← 返回首页
        </Link>
      </div>
    </div>
  );
};

export default JourneyPage;
