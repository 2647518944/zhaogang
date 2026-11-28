import { deleteOssObject, getOssObjectMetadata } from './oss';
import type { Env } from './types';

export interface MediaMetadata {
  size: number;
  contentType: string;
}

export async function getMediaMetadata(
  env: Env,
  key: string,
): Promise<MediaMetadata | null> {
  const object = await env.MEDIA_BUCKET.head(key);
  if (object) {
    return {
      size: object.size,
      contentType: (object.httpMetadata?.contentType ?? '')
        .split(';')[0]
        .trim()
        .toLowerCase(),
    };
  }
  return getOssObjectMetadata(env, key);
}

export async function deleteMediaObject(
  env: Env,
  key: string,
): Promise<void> {
  await env.MEDIA_BUCKET.delete(key);
  await deleteOssObject(env, key).catch(() => undefined);
}
