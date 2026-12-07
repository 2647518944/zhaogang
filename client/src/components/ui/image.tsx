'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@client/src/lib/utils';
import ShutterSpinner from '@client/src/components/ui/shutter-spinner';

type ImageFormat = 'jpg' | 'png' | 'webp' | 'bmp' | 'gif' | 'tiff';

type NativeImgProps = React.ComponentPropsWithoutRef<'img'>;

export interface ImageProps extends NativeImgProps {
  quality?: number;
  format?: ImageFormat;
  breakpoints?: Array<number>;
  /** 是否填充父容器（position: absolute + inset-0） */
  fill?: boolean;
  /** 是否优先加载（关闭 lazy loading） */
  priority?: boolean;
  /** 是否为阿里云 OSS 图片（自定义域名时由调用方指定） */
  isOss?: boolean;
}

const DEFAULT_QUALITY = 80;
const DEFAULT_RESOLUTIONS: number[] = [
  16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048,
  3840,
];

const SRC_ALLOWLIST = [
  '/runtime/api/v1/storage/object/',
  '/aily/api/v1/feisuda/attachments/',
  '/aily/api/v1/files/static/',
];

const MAX_RETRY = 2;

function getClosestResolution(target: number): number {
  return DEFAULT_RESOLUTIONS.reduce((prev, curr) => {
    return Math.abs(curr - target) < Math.abs(prev - target) ? curr : prev;
  });
}

function applyParamsToUrl(
  src: string,
  params: Record<string, string | number | undefined>,
): string {
  const search = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => {
      return `${k},${v}`;
    })
    .join('/');
  if (!search) return src;

  const [pathAndQuery = '', hash] = src.split('#');
  const [base, query] = pathAndQuery.split('?');
  const urlParams = new URLSearchParams(query);
  urlParams.set('x-tos-process', `image/${search}`);

  return `${base}?${urlParams.toString()}${hash ? '#' + hash : ''}`;
}

function applyOssParamsToUrl(
  src: string,
  params: Record<string, string | number | undefined>,
): string {
  const search = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => {
      return `${k},${v}`;
    })
    .join('/');
  if (!search) return src;

  const [pathAndQuery = '', hash] = src.split('#');
  const [base, query] = pathAndQuery.split('?');
  const urlParams = new URLSearchParams(query);
  urlParams.set('x-oss-process', `image/${search}`);

  return `${base}?${urlParams.toString()}${hash ? '#' + hash : ''}`;
}

function isTargetSrc(originSrc: string) {
  return SRC_ALLOWLIST.some((item) => originSrc.includes(item));
}

function isOssSrc(originSrc: string, isOssProp?: boolean) {
  if (isOssProp) return true;
  return originSrc.includes('aliyuncs.com');
}

function supportWebp() {
  try {
    return (
      document
        .createElement('canvas')
        .toDataURL('image/webp')
        .indexOf('data:image/webp') === 0
    );
  } catch (err) {
    return false;
  }
}

function buildSrcSet(
  src: string,
  widths: number[],
  format: ImageFormat | undefined,
  quality: number,
  width?: number,
  sizes?: string,
): string | undefined {
  if (!widths || widths.length === 0 || (!width && !sizes)) return undefined;
  const fmt = format;
  if (width) {
    return [1, 2]
      .map((dpr) => {
        const targetWidth = getClosestResolution(width * dpr);
        return `${applyParamsToUrl(src, { resize: `w_${targetWidth}`, quality: `Q_${quality}`, format: fmt })} ${dpr}x`;
      })
      .join(', ');
  }
  return widths
    .map(
      (w) =>
        `${applyParamsToUrl(src, { resize: `w_${w}`, quality: `Q_${quality}`, format: fmt })} ${w}w`,
    )
    .join(', ');
}

function buildOssSrcSet(
  src: string,
  widths: number[],
  format: ImageFormat | undefined,
  quality: number,
  width?: number,
  sizes?: string,
): string | undefined {
  if (!widths || widths.length === 0 || (!width && !sizes)) return undefined;
  const fmt = format;
  if (width) {
    return [1, 2]
      .map((dpr) => {
        const targetWidth = getClosestResolution(width * dpr);
        return `${applyOssParamsToUrl(src, { resize: `w_${targetWidth}`, quality: `q_${quality}`, format: fmt })} ${dpr}x`;
      })
      .join(', ');
  }
  return widths
    .map(
      (w) =>
        `${applyOssParamsToUrl(src, { resize: `w_${w}`, quality: `q_${quality}`, format: fmt })} ${w}w`,
    )
    .join(', ');
}

export const Image = React.forwardRef<HTMLImageElement, ImageProps>(
  (
    {
      src,
      width,
      height,
      quality = DEFAULT_QUALITY,
      format,
      sizes,
      srcSet: userSrcSet,
      breakpoints = DEFAULT_RESOLUTIONS,
      className,
      fill,
      priority,
      loading,
      decoding = 'async',
      alt = '',
      isOss,
      ...rest
    },
    ref,
  ) => {
    const [loaded, setLoaded] = React.useState(false);
    const [retry, setRetry] = React.useState(0);
    const [failed, setFailed] = React.useState(false);
    const retryTimer = React.useRef<number | null>(null);
    const innerImgRef = React.useRef<HTMLImageElement | null>(null);

    const defaultFormat = React.useMemo(
      () => (supportWebp() ? 'webp' : undefined),
      [],
    );

    const actualLoading = priority ? 'eager' : loading ?? 'lazy';

    // src 变化时重置加载/重试状态。
    React.useEffect(() => {
      setLoaded(false);
      setRetry(0);
      setFailed(false);
    }, [src]);

    // 命中浏览器缓存时，图片可能在监听器绑定前就已加载完成，load 事件会丢失，
    // 导致组件永远停在占位态（缩略图空白）。挂载后主动核对一次真实加载状态。
    React.useEffect(() => {
      const el = innerImgRef.current;
      if (!el) return;
      const check = () => {
        if (el.complete && el.naturalWidth > 0) {
          setLoaded(true);
          return true;
        }
        return false;
      };
      if (check()) return;
      const timer = window.setTimeout(check, 300);
      return () => window.clearTimeout(timer);
    }, [src, retry]);

    React.useEffect(
      () => () => {
        if (retryTimer.current) window.clearTimeout(retryTimer.current);
      },
      [],
    );

    const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
      setLoaded(true);
      setFailed(false);
      rest.onLoad?.(e);
    };

    // 瞬时网络/代理断连时自动重试，避免预览永久停在加载态。
    const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
      rest.onError?.(e);
      if (retry < MAX_RETRY) {
        const next = retry + 1;
        retryTimer.current = window.setTimeout(
          () => setRetry(next),
          250 * next,
        );
      } else {
        setFailed(true);
      }
    };

    const numericWidth = typeof width === 'number' ? width : undefined;
    const srcIsTos = typeof src === 'string' && isTargetSrc(src);
    const srcIsOss = typeof src === 'string' && isOssSrc(src, isOss);

    let finalSrc = src;
    let finalSrcSet = userSrcSet;
    if (typeof src === 'string' && srcIsTos) {
      finalSrcSet =
        userSrcSet ??
        buildSrcSet(
          src,
          breakpoints,
          format ?? (defaultFormat as ImageFormat),
          quality,
          numericWidth,
          sizes,
        );
      finalSrc = applyParamsToUrl(src, {
        resize: numericWidth ? `w_${numericWidth}` : undefined,
        quality: `Q_${quality}`,
        format: format ?? defaultFormat,
      });
    } else if (typeof src === 'string' && srcIsOss) {
      finalSrcSet =
        userSrcSet ??
        buildOssSrcSet(
          src,
          breakpoints,
          format ?? (defaultFormat as ImageFormat),
          quality,
          numericWidth,
          sizes,
        );
      finalSrc = applyOssParamsToUrl(src, {
        resize: numericWidth ? `w_${numericWidth}` : undefined,
        quality: `q_${quality}`,
        format: format ?? defaultFormat,
      });
    }

    const revealed = loaded || failed;

    return (
      <div
        className={cn(
          'img-hover relative overflow-hidden',
          fill && 'absolute inset-0 h-full w-full',
        )}
      >
        {!loaded && !failed && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-muted/40">
            <ShutterSpinner
              size={28}
              className="animate-spin text-primary/60"
            />
          </div>
        )}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: revealed ? 1 : 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className={cn('h-full w-full', fill && 'h-full w-full')}
        >
          {failed ? (
            <div className="flex h-full w-full items-center justify-center bg-muted/30 text-xs text-muted-foreground">
              图片加载失败
            </div>
          ) : (
            <img
              {...rest}
              key={retry}
              ref={(node) => {
                innerImgRef.current = node;
                if (typeof ref === 'function') ref(node);
                else if (ref) {
                  (ref as React.MutableRefObject<HTMLImageElement | null>).current = node;
                }
              }}
              src={finalSrc}
              width={width}
              height={height}
              sizes={sizes}
              srcSet={finalSrcSet}
              alt={alt}
              className={cn(
                'h-full w-full bg-muted/30 object-cover',
                fill && 'h-full w-full',
                className,
              )}
              loading={actualLoading}
              decoding={decoding}
              onLoad={handleLoad}
              onError={handleError}
            />
          )}
        </motion.div>
      </div>
    );
  },
);

Image.displayName = 'Image';

export default Image;