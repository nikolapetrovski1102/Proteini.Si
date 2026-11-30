// Crop state: zoom (1 = image just covers the frame) and the point of the image that sits in the
// middle of the frame, as fractions of the image (fx, fy). Independent of the frame's pixel size.
export const DEFAULT_CROP = { zoom: 1, fx: 0.5, fy: 0.5 };

export const MAX_ZOOM = 4;
// Below 1 the photo gets smaller than the frame; the uncovered part is filled from its edges.
export const MIN_ZOOM = 0.5;

// Size of the visible part of the image, in image pixels, for a frame of the given aspect.
export const visibleSize = (iw, ih, aspect, zoom) => {
  const base = iw / ih > aspect ? { w: ih * aspect, h: ih } : { w: iw, h: iw / aspect };
  return { w: base.w / zoom, h: base.h / zoom };
};

// The photo may move past its edges (so it can shift up/down even when it already fits the frame
// exactly), as long as the middle of the frame stays on the photo.
export const clampCrop = (crop) => ({
  zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, crop.zoom)),
  fx: Math.min(1, Math.max(0, crop.fx)),
  fy: Math.min(1, Math.max(0, crop.fy)),
});

const averageColor = (img) => {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, 1, 1);
  return x.getImageData(0, 0, 1, 1).data;
};

// Draws the crop into a w x h canvas context. Used for both the preview and the exported file, so
// the preview is exactly what gets saved. Wherever the photo doesn't reach, its edge pixels are
// stretched out and softened, which continues plain or gradient backgrounds naturally.
export function drawCrop(ctx, img, crop, w, h) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const c = clampCrop(crop || DEFAULT_CROP);
  const vis = visibleSize(iw, ih, w / h, c.zoom);
  const scale = w / vis.w; // canvas px per image px
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = w / 2 - c.fx * dw;
  const dy = h / 2 - c.fy * dh;
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";

  const gaps = dx > 0.5 || dy > 0.5 || dx + dw < w - 0.5 || dy + dh < h - 0.5;
  if (gaps) {
    // Base colour: the photo's average, so the softened edges never fade into black.
    const avg = averageColor(img);
    ctx.fillStyle = `rgb(${avg[0]},${avg[1]},${avg[2]})`;
    ctx.fillRect(0, 0, w, h);
    try {
      ctx.filter = `blur(${Math.max(2, Math.round(w / 250))}px)`;
    } catch {
      /* no canvas filter support: edges are stretched without softening */
    }
    const e = 2; // edge strip thickness in image px
    const L = Math.max(0, dx), T = Math.max(0, dy), R = Math.min(w, dx + dw), B = Math.min(h, dy + dh);
    const sx = (x) => Math.min(iw, Math.max(0, (x - dx) / scale));
    const sy = (y) => Math.min(ih, Math.max(0, (y - dy) / scale));
    const strip = (srcX, srcY, srcW, srcH, x, y, ww, hh) => {
      if (ww > 0 && hh > 0 && srcW > 0 && srcH > 0) ctx.drawImage(img, srcX, srcY, srcW, srcH, x, y, ww, hh);
    };
    // top / bottom: stretch the first / last rows of the visible columns
    strip(sx(L), 0, sx(R) - sx(L), e, L, 0, R - L, T + 1);
    strip(sx(L), ih - e, sx(R) - sx(L), e, L, B - 1, R - L, h - B + 1);
    // left / right: stretch the first / last columns of the visible rows
    strip(0, sy(T), e, sy(B) - sy(T), 0, T, L + 1, B - T);
    strip(iw - e, sy(T), e, sy(B) - sy(T), R - 1, T, w - R + 1, B - T);
    // corners: the corner pixels
    strip(0, 0, e, e, 0, 0, L + 1, T + 1);
    strip(iw - e, 0, e, e, R - 1, 0, w - R + 1, T + 1);
    strip(0, ih - e, e, e, 0, B - 1, L + 1, h - B + 1);
    strip(iw - e, ih - e, e, e, R - 1, B - 1, w - R + 1, h - B + 1);
    ctx.filter = "none";
  }
  ctx.drawImage(img, dx, dy, dw, dh);
}

export const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    // Current banners come from the server; ask for CORS so the canvas can still export them.
    if (!src.startsWith("blob:") && !src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.src = src;
  });

// Cuts the chosen area out of the image and returns it as a JPEG File at exactly outW x outH.
export async function cropImageToFile(src, crop, outW, outH, name = "banner.jpg") {
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  drawCrop(canvas.getContext("2d"), img, crop, outW, outH);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("Could not crop the image");
  return new File([blob], name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}
