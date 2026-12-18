/**
 * URL and media validation helpers for Chaso.
 * Ensures user-entered affiliate links, source links, uploaded images, and
 * embedded video review URLs use safe protocols and allowlisted hosts.
 */

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_THUMBNAIL_DATA_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_VIDEO_EXT_RE = /\.(mp4|webm|ogg)(\?.*)?$/i;

export const MAX_THUMBNAIL_DATA_URL_CHARS = 115000;
export const MAX_COVER_DATA_URL_CHARS = 290000;
export const MAX_SITE_MEDIA_DATA_URL_CHARS = 260000;
export const WARN_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_UPLOAD_RAW_BYTES = 8 * 1024 * 1024;
const ALLOWED_THUMBNAIL_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface ProcessedImageUpload {
  dataUrl: string;
  approxKb: number;
  formatLabel: string;
  wasOverTwoMb: boolean;
}

/**
 * Resizes JPG, PNG, or WebP images client-side while preserving alpha transparency
 * for PNG and WebP files (never fills an opaque background behind transparent PNGs).
 */
export async function processImageUploadToDataUrl(
  file: File,
  options: {maxChars: number; maxSides: number[]},
): Promise<ProcessedImageUpload> {
  if (!ALLOWED_THUMBNAIL_MIMES.has(file.type)) {
    throw new Error('Please upload a .png, .jpg, or .webp image file.');
  }
  if (file.size > MAX_UPLOAD_RAW_BYTES) {
    throw new Error('Image is over 8 MB. Please compress or resize it before uploading.');
  }
  const wasOverTwoMb = file.size > WARN_UPLOAD_BYTES;
  const isPng = file.type === 'image/png';
  const isWebp = file.type === 'image/webp';

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Could not read that image file. Try another PNG, JPG, or WebP.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Could not determine image dimensions.');
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Your browser could not process this image.');
    }

    // Build ordered format attempts — PNG stays PNG first (or transparent WebP fallback if PNG bytes exceed cap)
    const mimeChain: {mime: 'image/png' | 'image/webp' | 'image/jpeg'; quality: number; label: string}[] = isPng
      ? [
          {mime: 'image/png', quality: 1, label: 'PNG'},
          {mime: 'image/webp', quality: 0.85, label: 'WebP (transparent)'},
          {mime: 'image/webp', quality: 0.72, label: 'WebP (transparent)'},
        ]
      : isWebp
        ? [
            {mime: 'image/webp', quality: 0.85, label: 'WebP'},
            {mime: 'image/webp', quality: 0.7, label: 'WebP'},
          ]
        : [
            {mime: 'image/webp', quality: 0.82, label: 'WebP'},
            {mime: 'image/jpeg', quality: 0.78, label: 'JPG'},
            {mime: 'image/jpeg', quality: 0.65, label: 'JPG'},
          ];

    for (const maxSide of options.maxSides) {
      const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const fmt of mimeChain) {
        const dataUrl = canvas.toDataURL(fmt.mime, fmt.quality);
        if (dataUrl.length <= options.maxChars && SAFE_THUMBNAIL_DATA_RE.test(dataUrl)) {
          const approxKb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
          return {dataUrl, approxKb, formatLabel: fmt.label, wasOverTwoMb};
        }
      }
    }

    throw new Error(
      'Image is still too large after resizing. Try a smaller cropped image or paste a hosted URL.',
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function resizeThumbnailFileToDataUrl(
  file: File,
): Promise<ProcessedImageUpload> {
  return processImageUploadToDataUrl(file, {
    maxChars: MAX_THUMBNAIL_DATA_URL_CHARS,
    maxSides: [240, 192, 160],
  });
}

export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeImageSrc(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Allow relative local paths inside public/ (e.g. /images/tin.webp)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  // Allow base64 image data URLs only (strict image MIME allowlist)
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }

  // Allow http/https URLs
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }

  return '';
}

export type ParsedVideoEmbed =
  | {kind: 'iframe'; provider: 'YouTube' | 'Vimeo' | 'TikTok'; embedUrl: string; sourceUrl: string}
  | {kind: 'video'; provider: 'Direct MP4'; src: string; sourceUrl: string};

export function parseVideoEmbed(raw?: string | null): ParsedVideoEmbed | null {
  const safe = sanitizeExternalUrl(raw);
  if (!safe) return null;

  let parsed: URL;
  try {
    parsed = new URL(safe);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // YouTube (watch, youtu.be, shorts, embed)
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
      return {
        kind: 'iframe',
        provider: 'YouTube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
        sourceUrl: safe,
      };
    }
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = parsed.searchParams.get('v');
    let id = vParam && /^[A-Za-z0-9_-]{6,20}$/.test(vParam) ? vParam : null;
    if (!id) {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        if (/^[A-Za-z0-9_-]{6,20}$/.test(parts[1])) {
          id = parts[1];
        }
      }
    }
    if (id) {
      return {
        kind: 'iframe',
        provider: 'YouTube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
        sourceUrl: safe,
      };
    }
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const parts = parsed.pathname.split('/').filter(Boolean);
    const id = parts.find((part) => /^\d{5,15}$/.test(part));
    if (id) {
      return {
        kind: 'iframe',
        provider: 'Vimeo',
        embedUrl: `https://player.vimeo.com/video/${id}`,
        sourceUrl: safe,
      };
    }
  }

  // TikTok
  if (host === 'tiktok.com' || host === 'm.tiktok.com') {
    const match = parsed.pathname.match(/\/video\/(\d{8,25})/);
    if (match?.[1]) {
      return {
        kind: 'iframe',
        provider: 'TikTok',
        embedUrl: `https://www.tiktok.com/embed/v2/${match[1]}`,
        sourceUrl: safe,
      };
    }
  }

  // Direct MP4 / WebM / OGG video files
  if (SAFE_VIDEO_EXT_RE.test(parsed.pathname)) {
    return {
      kind: 'video',
      provider: 'Direct MP4',
      src: safe,
      sourceUrl: safe,
    };
  }

  return null;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function formatUkDate(isoDate?: string | null): string {
  if (!isoDate) return 'Pending verification';
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00Z` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}
