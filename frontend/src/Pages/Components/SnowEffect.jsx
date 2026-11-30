import { useEffect, useRef, useState } from "react";
import { api } from "../../services/api";

/**
 * Falling snow over the shop, switched on in admin ("Make it snow" on the overview page).
 * A single canvas that never takes clicks; sits above the header (z-40) and below menus and
 * dialogs (z-50). Pauses while the tab is hidden and stays off for "reduce motion" visitors.
 */
export default function SnowEffect() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getShippingSettings()
      .then((settings) => {
        if (!cancelled) setEnabled(Boolean(settings?.snowEnabled ?? settings?.SnowEnabled));
      })
      .catch(() => {});
    const onChange = (event) => setEnabled(Boolean(event.detail));
    window.addEventListener("proteini:snow", onChange);
    return () => {
      cancelled = true;
      window.removeEventListener("proteini:snow", onChange);
    };
  }, []);

  if (!enabled) return null;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return null;
  return <SnowCanvas />;
}

// Depth layers: far flakes are small, faint and slow; near ones are bigger, clearer and faster.
const LAYERS = [
  { share: 0.5, r: [0.8, 1.3], speed: [14, 22], alpha: [0.5, 0.7], sway: [5, 12] },
  { share: 0.37, r: [1.4, 2], speed: [24, 36], alpha: [0.7, 0.85], sway: [8, 18] },
  { share: 0.13, r: [2.1, 2.8], speed: [36, 50], alpha: [0.7, 0.85], sway: [12, 24], crystals: 0.35 },
];
const ICE = "112, 156, 204"; // icy blue rim: visible on the white shop and on dark banners
const between = ([min, max]) => min + Math.random() * (max - min);

/** Soft round flake with a faint halo. Drawn once, stamped every frame. */
function roundSprite(dpr) {
  const size = 32;
  const c = document.createElement("canvas");
  c.width = c.height = size * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  const mid = size / 2;
  const grad = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
  // Even pale-ice disc: reads as a soft dot on white and as a light flake on dark banners.
  grad.addColorStop(0, "rgba(206,222,240,1)");
  grad.addColorStop(0.3, "rgba(190,210,233,1)");
  grad.addColorStop(0.42, "rgba(170,196,226,0.85)");
  grad.addColorStop(0.58, `rgba(${ICE},0.22)`);
  grad.addColorStop(1, `rgba(${ICE},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Six-arm ice crystal for a few of the near flakes. */
function crystalSprite(dpr) {
  const size = 48;
  const c = document.createElement("canvas");
  c.width = c.height = size * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  g.translate(size / 2, size / 2);
  g.lineCap = "round";
  const arms = (width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i * Math.PI) / 3);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -19);
      g.moveTo(0, -8);
      g.lineTo(-5, -13);
      g.moveTo(0, -8);
      g.lineTo(5, -13);
      g.moveTo(0, -14);
      g.lineTo(-3.5, -17.5);
      g.moveTo(0, -14);
      g.lineTo(3.5, -17.5);
      g.stroke();
      g.restore();
    }
  };
  arms(4.6, `rgba(${ICE},0.7)`); // blue outline so the white crystal shows on white
  arms(2, "rgba(255,255,255,1)");
  g.fillStyle = "#fff";
  g.beginPath();
  g.arc(0, 0, 2.6, 0, Math.PI * 2);
  g.fill();
  return c;
}

function SnowCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return undefined;

    let width = 0;
    let height = 0;
    let flakes = [];
    let frame = 0;
    let last = 0;
    let sprites = null;

    const pickLayer = () => {
      let roll = Math.random();
      for (const layer of LAYERS) {
        roll -= layer.share;
        if (roll <= 0) return layer;
      }
      return LAYERS[0];
    };

    const makeFlake = (anywhere) => {
      const layer = pickLayer();
      const crystal = Math.random() < (layer.crystals || 0);
      const r = between(layer.r) * (crystal ? 2.1 : 1);
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -r * 3,
        r,
        crystal,
        speed: between(layer.speed) * (crystal ? 0.8 : 1),
        sway: between(layer.sway),
        phase: Math.random() * Math.PI * 2,
        swaySpeed: 0.35 + Math.random() * 0.7,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 1.1,
        alpha: between(layer.alpha),
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sprites = { round: roundSprite(dpr), crystal: crystalSprite(dpr) };
      // Fewer flakes on phones so it stays light and doesn't cover the products.
      const count = Math.round(Math.min(90, Math.max(30, (width * height) / 16000)));
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(makeFlake(true));
    };

    const draw = (time) => {
      const dt = last ? Math.min((time - last) / 1000, 0.05) : 0;
      last = time;
      const t = time / 1000;
      // Slow gusts push the whole snowfall gently left and right.
      const wind = Math.sin(t * 0.13) * 14 + Math.sin(t * 0.37) * 5;
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.x += wind * (f.speed / 50) * dt;
        f.phase += f.swaySpeed * dt;
        f.angle += f.spin * dt;
        if (f.y - f.r * 3 > height) Object.assign(f, makeFlake(false));
        if (f.x < -20) f.x += width + 40;
        else if (f.x > width + 20) f.x -= width + 40;
        const x = f.x + Math.sin(f.phase) * f.sway;
        ctx.globalAlpha = f.alpha;
        if (f.crystal) {
          const s = f.r * 2;
          ctx.save();
          ctx.translate(x, f.y);
          ctx.rotate(f.angle);
          ctx.drawImage(sprites.crystal, -s, -s, s * 2, s * 2);
          ctx.restore();
        } else {
          const s = f.r * 2.2; // sprite includes the halo around the flake
          ctx.drawImage(sprites.round, x - s, f.y - s, s * 2, s * 2);
        }
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };

    const start = () => {
      if (frame) return;
      last = 0;
      frame = requestAnimationFrame(draw);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    resize();
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[45] h-full w-full"
    />
  );
}
