import manifest from "./image-manifest.json";

/**
 * srcSet of WebP sizes for a photo in /uploads (including project subfolders),
 * or undefined when none exist (external URLs, or photos not yet processed).
 *
 *   /uploads/vrindavan-bungalow/cover.jpg
 *     -> /uploads/_opt/vrindavan-bungalow/cover-960.webp 960w, …
 */
function webpPath(src, width) {
  const relative = src.replace(/^\/uploads\//, "").replace(/\.[^.]+$/, "");
  const parts = relative.split("/");
  const base = parts.pop();
  const dir = parts.map(encodeURIComponent).join("/");
  const prefix = dir ? `${dir}/` : "";
  return `/uploads/_opt/${prefix}${encodeURIComponent(base)}-${width}.webp`;
}

export function responsiveSrcSet(src) {
  const widths = manifest[src];
  if (!widths?.length) return undefined;
  return widths.map((w) => `${webpPath(src, w)} ${w}w`).join(", ");
}

/** One WebP near the requested width, so the browser is not sent the original PNG. */
export function responsiveSrc(src, maxWidth = 960) {
  const widths = manifest[src];
  if (!widths?.length) return src;
  const chosen = [...widths].reverse().find((w) => w <= maxWidth) || widths[0];
  return webpPath(src, chosen);
}
