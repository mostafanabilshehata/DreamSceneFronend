/**
 * Resolves the best available poster/thumbnail URL for a video.
 *
 * Priority:
 * 1. An explicitly uploaded/admin-provided thumbnail.
 * 2. A YouTube thumbnail derived from the video URL.
 * 3. A Cloudinary poster frame generated from a Cloudinary video URL
 *    (e.g. /video/upload/so_1,w_900,f_jpg/...), so uploaded MP4/WebM
 *    files show a real frame instead of a plain colour block.
 */
export function getVideoThumbnailUrl(
  videoUrl?: string | null,
  thumbnailUrl?: string | null
): string {
  const explicit = (thumbnailUrl || '').trim();
  if (explicit) {
    return explicit;
  }

  const url = (videoUrl || '').trim();
  if (!url) {
    return '';
  }

  const youTubeId = getYouTubeId(url);
  if (youTubeId) {
    return `https://img.youtube.com/vi/${youTubeId}/hqdefault.jpg`;
  }

  const cloudinary = url.match(
    /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)$/i
  );
  if (cloudinary) {
    const [, prefix, rest] = cloudinary;
    return `${prefix}so_1,w_900,f_jpg/${rest}`;
  }

  return '';
}

export function getYouTubeId(url?: string | null): string | null {
  if (!url) {
    return null;
  }
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/
  );
  return match ? match[1] : null;
}
