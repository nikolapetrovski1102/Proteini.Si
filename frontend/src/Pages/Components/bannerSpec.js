// Home banner sizes, shared by the shop hero (Slider.jsx) and the admin cropper so the
// "may be hidden" guides in the admin always match what the shop really does.
//
// The hero is always full width. Its height follows the banner's shape, but on short screens it
// shrinks (so the next section's title stays in view) down to minRatio at most; the banner is then
// trimmed evenly from the top and bottom. Nothing is ever cut from the sides.
export const MOBILE_BREAKPOINT = 768; // below this width the phone banner is used

export const BANNER_SPECS = {
  desktop: { key: "desktop", w: 3200, h: 1200, minRatio: 3, aspectClass: "aspect-[8/3]" },
  mobile: { key: "mobile", w: 1080, h: 1350, minRatio: 0.9, aspectClass: "aspect-[4/5]" },
};

// Pixels (in the banner file) that can be hidden at the top and at the bottom on short screens.
export const hiddenStripPx = (spec) => Math.round((spec.h - spec.w / spec.minRatio) / 2);

// ---- Exact hero geometry (mirrors Slider.jsx's CSS and the values the page measures) ----------
// Header above the hero, tab bar below it (phone) and the room kept for the next section's title
// (--home-peek: section padding + title + margin, see NewInTheShop.jsx / Home.jsx).
const LAYOUT = {
  desktop: { top: 119, below: 0, peek: (vw) => 8 + Math.min(64, Math.max(12, vw * 0.05 - 60)) + 48 + 16 },
  mobile: { top: 99, below: 62, peek: () => 85 },
};

// Hero size in CSS px on a browser window of vw x vh (the part of the window the page gets).
export function heroBox(spec, vw, vh) {
  const l = LAYOUT[spec.key];
  const natural = vw / (spec.w / spec.h);
  const floor = vw / spec.minRatio;
  const h = Math.min(natural, Math.max(floor, vh - l.top - l.below - l.peek(vw)));
  // Banner pixels cut off at the top and at the bottom (the same on both).
  const cut = Math.max(0, Math.round(((natural - h) / 2) * (spec.h / natural)));
  return { w: vw, h, natural, cut };
}

// Slider controls on top of the banner, in CSS px (Slider.jsx).
export function heroControls(spec, slides) {
  const n = Math.max(1, slides);
  return spec.key === "desktop"
    ? { arrow: 44, arrowInset: 16, dotsW: n * 40 + (n - 1) * 6 + 20, dotsH: 16, dotsBottom: 16 }
    : { arrow: 36, arrowInset: 8, dotsW: n * 12 + 12, dotsH: 24, dotsBottom: 2 };
}

// Typical browser windows (the visible page area, without the browser's own bars).
export const PREVIEW_SCREENS = {
  desktop: [
    { id: "window", label: "This window" },
    { id: "monitor", label: "Big monitor", w: 1920, h: 960 },
    { id: "macbook", label: "MacBook", w: 1440, h: 780 },
    { id: "winlaptop", label: "Windows laptop", w: 1536, h: 730 },
    { id: "small", label: "Small laptop", w: 1366, h: 650 },
  ],
  mobile: [
    { id: "iphone", label: "iPhone (Safari)", w: 390, h: 664 },
    { id: "small", label: "Small phone", w: 375, h: 553 },
    { id: "big", label: "Big phone", w: 430, h: 740 },
    { id: "full", label: "Phone, bars hidden", w: 390, h: 844 },
  ],
};
