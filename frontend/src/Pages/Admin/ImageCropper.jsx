import { useEffect, useRef, useState } from "react";
import { FiMove, FiZoomIn, FiZoomOut } from "react-icons/fi";
import { DEFAULT_CROP, MAX_ZOOM, MIN_ZOOM, clampCrop, drawCrop, loadImage, visibleSize } from "./imageCrop";
import { PREVIEW_SCREENS, heroBox, heroControls, hiddenStripPx } from "../Components/bannerSpec";

// Frame in the banner's exact shape: drag the photo to move it, zoom with the slider or wheel.
// What is inside the frame is what gets uploaded.
// Size of this browser window, for the "This window" preview.
function useWindowSize() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

// What one screen really shows: the parts of the banner it cuts off (darkened, with a yellow line
// where the cut is) and its arrows and dots, at their real size and place.
function BannerGuides({ spec, screen, slides }) {
  const box = heroBox(spec, screen.w, screen.h);
  const c = heroControls(spec, slides);
  const cutPct = (box.cut / spec.h) * 100;
  const pctX = (px) => (px / box.w) * 100;
  const pctY = (px) => (px / box.natural) * 100;
  const shade = { height: `${cutPct}%`, background: "rgba(20,20,9,0.62)" };
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {box.cut > 0 && (
        <>
          <div className="absolute inset-x-0 top-0 border-b-2 border-dashed border-[#FDC700]" style={shade} />
          <div className="absolute inset-x-0 bottom-0 border-t-2 border-dashed border-[#FDC700]" style={shade} />
        </>
      )}
      {[0, 1].map((side) => (
        <span
          key={side}
          className="absolute -translate-y-1/2 rounded-full border border-white bg-white/45"
          style={{ top: "50%", width: `${pctX(c.arrow)}%`, aspectRatio: 1, [side ? "right" : "left"]: `${pctX(c.arrowInset)}%` }}
        />
      ))}
      <span
        className="absolute left-1/2 -translate-x-1/2 rounded-full border border-white bg-black/30"
        style={{ bottom: `${cutPct + pctY(c.dotsBottom)}%`, width: `${pctX(c.dotsW)}%`, height: `${pctY(c.dotsH)}%` }}
      />
    </div>
  );
}

function ScreenPicker({ screens, value, onChange }) {
  return (
    <p className="mb-1.5 text-xs text-gray-500">
      Preview on:{" "}
      {screens.map((s, i) => (
        <span key={s.id}>
          {i > 0 && " · "}
          <button
            type="button"
            onClick={() => onChange(s.id)}
            className={s.id === value ? "font-semibold text-gray-900 underline underline-offset-2" : "hover:text-gray-900"}
          >
            {s.label}
          </button>
        </span>
      ))}
    </p>
  );
}

function GuideLegend({ spec, screen }) {
  const box = heroBox(spec, screen.w, screen.h);
  const worst = hiddenStripPx(spec);
  return (
    <p className="mt-1.5 text-xs leading-snug text-gray-500">
      <span className="font-semibold text-gray-800">
        {screen.label} ({screen.w} × {screen.h}):{" "}
        {box.cut > 0
          ? `shows ${spec.w} × ${spec.h - 2 * box.cut} px, ${box.cut} px cut at the top and at the bottom (dark).`
          : "shows the whole banner, nothing cut."}
      </span>{" "}
      Nothing is ever cut from the sides; the shortest windows cut at most {worst} px top and bottom.
      Circles and the bar are the slider arrows and dots, at their real size.
    </p>
  );
}

export default function ImageCropper({ src, outW, outH, value, onChange, guides, slides = 1, className = "" }) {
  const win = useWindowSize();
  const screens = guides ? PREVIEW_SCREENS[guides.key] : [];
  const [screenId, setScreenId] = useState(() => screens[0]?.id);
  const picked = screens.find((s) => s.id === screenId) || screens[0];
  const screen = picked && (picked.id === "window" ? { ...picked, w: win.w, h: win.h } : picked);
  const aspect = outW / outH;
  const frameRef = useRef(null);
  const drag = useRef(null);
  const [loaded, setLoaded] = useState(null); // { src, w, h, img } of the last loaded image
  const canvasRef = useRef(null);
  const natural = loaded?.src === src ? loaded : null;
  const [frameW, setFrameW] = useState(0);
  const crop = value || DEFAULT_CROP;

  useEffect(() => {
    let cancelled = false;
    loadImage(src).then((img) => {
      if (!cancelled) setLoaded({ src, w: img.naturalWidth, h: img.naturalHeight, img });
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setFrameW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const set = (next) => natural && onChange(clampCrop(next));

  // Wheel zoom needs a non-passive listener so the modal doesn't scroll at the same time.
  const cropRef = useRef(crop);
  const setRef = useRef(set);
  useEffect(() => {
    cropRef.current = crop;
    setRef.current = set;
  });
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const c = cropRef.current;
      setRef.current({ ...c, zoom: c.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // The preview is drawn with the same code as the export, edge fill included.
  const frameH = frameW / aspect;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !natural || !frameW) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(frameW * dpr);
    const h = Math.round(frameH * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    drawCrop(canvas.getContext("2d"), natural.img, crop, w, h);
  }, [natural, crop, frameW, frameH]);

  let lowRes = false;
  let pastEdge = false;
  if (natural && frameW) {
    const c = clampCrop(crop);
    const vis = visibleSize(natural.w, natural.h, aspect, c.zoom);
    lowRes = Math.min(vis.w, natural.w) < outW * 0.6;
    pastEdge = c.zoom < 1 || c.fx < vis.w / 2 / natural.w - 1e-3 || c.fx > 1 - vis.w / 2 / natural.w + 1e-3
      || c.fy < vis.h / 2 / natural.h - 1e-3 || c.fy > 1 - vis.h / 2 / natural.h + 1e-3;
  }

  const onPointerDown = (e) => {
    if (!natural || !frameW) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, crop };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const vis = visibleSize(natural.w, natural.h, aspect, d.crop.zoom);
    const imgPxPerScreenPx = vis.w / frameW;
    set({
      ...d.crop,
      fx: d.crop.fx - ((e.clientX - d.x) * imgPxPerScreenPx) / natural.w,
      fy: d.crop.fy - ((e.clientY - d.y) * imgPxPerScreenPx) / natural.h,
    });
  };
  const endDrag = () => {
    drag.current = null;
  };

  return (
    <div className={className}>
      {guides && <ScreenPicker screens={screens} value={picked.id} onChange={setScreenId} />}
      <div
        ref={frameRef}
        className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-xl bg-[#f6f5f1] ring-1 ring-black/[0.12] active:cursor-grabbing"
        style={{ aspectRatio: aspect }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${natural ? "" : "opacity-0"}`} />
        {guides && <BannerGuides spec={guides} screen={screen} slides={slides} />}
        <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-semibold text-white">
          <FiMove size={11} aria-hidden="true" /> Drag to move
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" aria-label="Zoom out" onClick={() => set({ ...crop, zoom: crop.zoom / 1.15 })} className="text-gray-500 hover:text-gray-900">
          <FiZoomOut size={16} />
        </button>
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          onChange={(e) => set({ ...crop, zoom: Number(e.target.value) })}
          aria-label="Zoom"
          className="h-1 flex-1 accent-[#141409]"
        />
        <button type="button" aria-label="Zoom in" onClick={() => set({ ...crop, zoom: crop.zoom * 1.15 })} className="text-gray-500 hover:text-gray-900">
          <FiZoomIn size={16} />
        </button>
      </div>
      {guides && <GuideLegend spec={guides} screen={screen} />}
      {pastEdge && <p className="mt-1 text-xs text-gray-500">The photo doesn't reach every edge here; the gap is filled by extending its edges (shown above exactly as it will be saved).</p>}
      {lowRes && <p className="mt-1 text-xs font-medium text-[#b3191f]">This area is small for a {outW} × {outH} banner and may look blurry. Zoom out or use a bigger image.</p>}
    </div>
  );
}
