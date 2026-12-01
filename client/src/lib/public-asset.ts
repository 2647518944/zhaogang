/**
 * 把 public 下的资源路径（如 /images/hero-noir.svg）转成带应用 base 前缀的 URL。
 * 本地 base 为 / 时行为不变；托管到 /app/<id>/ 子路径时资源仍能命中。
 */
export function publicAsset(assetPath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/+$/, '')}/${assetPath.replace(/^\/+/, '')}`;
}
