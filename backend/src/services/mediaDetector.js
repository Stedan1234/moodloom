// Works out what kind of board item a captured URL is. Video is embedded
// through the provider's own player (never re-hosted); the client builds the
// player from {provider, videoId}, so no HTML is stored or injected.

const IMAGE_EXTENSIONS = /\.(jpe?g|png|gif|webp|avif|svg)$/i;
const VIDEO_FILE_EXTENSIONS = /\.(mp4|webm)$/i;

export function extractYouTubeId(url) {
  const patterns = [
    /(?:youtube\.com\/watch\?(?:[^#]*&)?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/(?:shorts|embed|live)\/)([\w-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function extractVimeoId(url) {
  const match = url.match(/vimeo\.com\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d{6,12})(?:[/?#]|$)/);
  return match ? match[1] : null;
}

// The moment a link points at: ?t=90, &start=90, ?t=1m30s, Vimeo's #t=90s.
export function startSeconds(url) {
  const match = url.match(/[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?(?=[&#]|$)/);
  if (!match) return null;
  const total = Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
  return total > 0 && total < 86400 ? total : null;
}
const withStart = (meta, url) => {
  const start = startSeconds(url);
  return start ? { ...meta, start } : meta;
};

/**
 * @returns {{mediaType: 'image'|'video'|'link', thumbnailUrl: string|null, meta: object, wantsPreview: boolean}}
 * wantsPreview: fetch the page's og:image/title to fill in a thumbnail or title.
 */
export function detectMedia(sourceUrl) {
  let pathname = '';
  try {
    pathname = new URL(sourceUrl).pathname;
  } catch {
    /* not parseable: treated as a plain link below */
  }

  const youTubeId = extractYouTubeId(sourceUrl);
  if (youTubeId) {
    return {
      mediaType: 'video',
      thumbnailUrl: `https://img.youtube.com/vi/${youTubeId}/hqdefault.jpg`,
      meta: withStart({ provider: 'youtube', videoId: youTubeId }, sourceUrl),
      wantsPreview: false,
    };
  }

  const vimeoId = extractVimeoId(sourceUrl);
  if (vimeoId) {
    return { mediaType: 'video', thumbnailUrl: null, meta: withStart({ provider: 'vimeo', videoId: vimeoId }, sourceUrl), wantsPreview: true };
  }

  // Instagram and TikTok both have a public player page for a single post.
  // Neither reliably gives a server a preview image, but it costs nothing to try.
  const instagram = sourceUrl.match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]{5,40})/);
  if (instagram) {
    return { mediaType: 'video', thumbnailUrl: null, meta: { provider: 'instagram', videoId: instagram[2] }, wantsPreview: true };
  }
  const tiktok = sourceUrl.match(/tiktok\.com\/(?:@[\w.-]+\/video|embed(?:\/v2)?|player\/v1)\/(\d{10,24})/);
  if (tiktok) {
    return { mediaType: 'video', thumbnailUrl: null, meta: { provider: 'tiktok', videoId: tiktok[1] }, wantsPreview: true };
  }

  if (IMAGE_EXTENSIONS.test(pathname)) {
    return { mediaType: 'image', thumbnailUrl: sourceUrl, meta: {}, wantsPreview: false };
  }

  if (VIDEO_FILE_EXTENSIONS.test(pathname)) {
    return { mediaType: 'video', thumbnailUrl: null, meta: { provider: 'file' }, wantsPreview: false };
  }

  return { mediaType: 'link', thumbnailUrl: null, meta: {}, wantsPreview: true };
}

// For rows captured before meta existed: derive the player info on the fly.
export function videoMetaFor(sourceUrl) {
  const detected = detectMedia(sourceUrl);
  return detected.mediaType === 'video' ? detected.meta : {};
}
