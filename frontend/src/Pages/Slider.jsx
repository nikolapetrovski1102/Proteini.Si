import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import { InlineLoader } from "./Components/Loaders/BrandLoader";
import { useNavigate } from "react-router-dom";
import { BANNER_SPECS, MOBILE_BREAKPOINT } from "./Components/bannerSpec";

const SLIDE_MS = 8000;

// ---- Banner list cache --------------------------------------------------------------------
// The list used to be fetched on every visit to the home page, with a loader in place of the
// hero until it arrived, and only then could the images start. Now the last list (and each
// banner's shape) is kept in localStorage: the hero renders at once from it, with the images
// straight from the browser cache, while a fresh list is fetched in the background.
const CACHE_KEY = "home-sliders-v1";

const readCache = () => {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    return cached && Array.isArray(cached.sliders) ? cached : null;
  } catch {
    return null;
  }
};

const writeCache = (value) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(value));
  } catch {
    // storage full or blocked: the hero still works, just without the head start
  }
};

// One request per page load, started as soon as this module loads (in parallel with the
// app booting) and shared by every mount of the hero.
let listPromise = null;
const loadSliders = () => {
  if (!listPromise) {
    listPromise = api.getHomeSliders().then((data) => {
      if (!Array.isArray(data)) throw new Error("Invalid data format from API");
      return data.filter((slider) => slider.isActive === true);
    });
    listPromise.catch(() => {
      listPromise = null; // let the next visit try again
    });
  }
  return listPromise;
};
if (typeof window !== "undefined" && window.location.pathname === "/") loadSliders();

// Full-screen hero carousel for the home page.
export default function Slider() {
  const navigate = useNavigate();
  const [cached] = useState(readCache);
  const [sliders, setSliders] = useState(() => cached?.sliders || []);
  const [loading, setLoading] = useState(() => !cached?.sliders?.length);
  const [error, setError] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < MOBILE_BREAKPOINT);
  const touchStartX = useRef(null);
  const sectionRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const hadCache = Boolean(cached?.sliders?.length);
    loadSliders()
      .then((fresh) => {
        if (cancelled) return;
        // Same list as the cached one: keep the current state so nothing re-renders or jumps.
        setSliders((current) =>
          JSON.stringify(current) === JSON.stringify(fresh) ? current : fresh,
        );
      })
      .catch((err) => {
        console.error("Failed to fetch sliders:", err);
        // A cached list stays on screen; only without one is the hero hidden.
        if (!cancelled && !hadCache) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  },[cached]); // cached never changes after mount

  const count = sliders.length;

  // Remember the list for the next visit.
  useEffect(() => {
    if (count) writeCache({ sliders });
  }, [sliders, count]);

  const goTo = useCallback(
    (index) => {
      if (!count) return;
      setCurrentIndex(((index % count) + count) % count);
    },
    [count],
  );

  const next = useCallback(() => goTo(currentIndex + 1), [goTo, currentIndex]);
  const prev = useCallback(() => goTo(currentIndex - 1), [goTo, currentIndex]);

  // Auto-advance; restarts whenever the slide changes so manual navigation resets the timer.
  useEffect(() => {
    if (count < 2 || paused) return;
    const timer = setTimeout(next, SLIDE_MS);
    return () => clearTimeout(timer);
  }, [count, paused, next, currentIndex]);

  useEffect(() => {
    const handleKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [next, prev]);

  const getImageUrl = (slider) =>
    isMobile && slider.mobileImageUrl ? slider.mobileImageUrl : slider.imageUrl;

  const handleSlideClick = (slider) => {
    if (slider.clickUrl && slider.clickUrl.trim() !== "") {
      const url = slider.clickUrl.trim();
      // Same-site links navigate inside the app (no full reload); anything else opens normally.
      let internal = url.startsWith("/") && !url.startsWith("//");
      let path = url;
      if (!internal) {
        try {
          const parsed = new URL(url, window.location.origin);
          if (parsed.origin === window.location.origin) {
            internal = true;
            path = parsed.pathname + parsed.search + parsed.hash;
          }
        } catch {
          /* not a URL, fall through */
        }
      }
      if (internal) navigate(path);
      else window.location.assign(url);
    }
  };

  // Banner shapes: desktop 3200x1200 (8:3), phone 1080x1350 (4:5). The hero is always full width
  // and every banner fills it edge to edge (object-cover), so there are never bars around it.
  // Its height is the banner's own shape, but never more than the screen minus the header and
  // the next section's title (--home-peek, measured by that section), so that title is always in
  // view; then the banner's top and bottom are trimmed evenly. It never gets flatter than
  // MIN_RATIO, so at most a thin strip (~5% top and bottom) is ever cut off.
  const spec = isMobile ? BANNER_SPECS.mobile : BANNER_SPECS.desktop;
  const heroRatio = spec.w / spec.h;
  const minRatio = spec.minRatio;
  const below = isMobile ? " - var(--tabbar-h, 0px)" : "";
  const heroStyle = {
    height: `min(calc(100vw / ${heroRatio}), max(calc(100vw / ${minRatio}), calc(100svh - var(--hero-top, var(--header-h, 0px))${below} - var(--home-peek, 120px))))`,
  };

  if (loading) {
    return (
      <section
        className="home-section w-full flex items-center justify-center bg-[#141409]"
        style={heroStyle}
      >
        <InlineLoader size={40} />
      </section>
    );
  }

  if (error || count === 0) {
    if (error) console.error("Error loading slider:", error);
    return null;
  }

  return (
    <section
      ref={sectionRef}
      className="home-section group/hero relative w-full overflow-hidden bg-[#141409] select-none"
      style={heroStyle}
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
      }}
    >
      {sliders.map((slider, i) => {
        const active = i === currentIndex;
        // Only the slide on screen and its neighbours load their images (hidden slides used to all
        // download at once and slow down the banner actually shown). Slide 0 always renders so the
        // hero never starts empty; slides seen before come back from the browser cache.
        const distance = Math.min(Math.abs(i - currentIndex), count - Math.abs(i - currentIndex));
        const load = i === 0 || distance <= 1;
        return (
          <div
            key={slider.id}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              active ? "opacity-100 z-[1]" : "opacity-0 z-0 pointer-events-none"
            } ${slider.clickUrl ? "cursor-pointer" : ""}`}
            onClick={() => handleSlideClick(slider)}
            aria-hidden={!active}
          >
            {load && <img
              src={getImageUrl(slider)}
              alt={slider.title || `slide-${i + 1}`}
              fetchPriority={i === 0 ? "high" : "low"}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />}
          </div>
        );
      })}

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={prev}
            className="group absolute left-2 top-1/2 sm:left-4 z-[3] -translate-y-1/2 flex h-9 w-9 shadow-md items-center justify-center rounded-full bg-white/80 backdrop-blur transition hover:bg-white hover:scale-105 sm:h-11 sm:w-11"
          >
            <img
              src="/logos/left-arrow.svg"
              alt=""
              className="h-4 w-4 transition group-hover:-translate-x-0.5 sm:h-5 sm:w-5"
            />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={next}
            className="group absolute right-2 top-1/2 sm:right-4 z-[3] -translate-y-1/2 flex h-9 w-9 shadow-md items-center justify-center rounded-full bg-white/80 backdrop-blur transition hover:bg-white hover:scale-105 sm:h-11 sm:w-11"
          >
            <img
              src="/logos/right-arrow.svg"
              alt=""
              className="h-4 w-4 transition group-hover:translate-x-0.5 sm:h-5 sm:w-5"
            />
          </button>

          {/* Progress indicators */}
          <div
            className="absolute bottom-0.5 left-1/2 z-[3] flex -translate-x-1/2 sm:bottom-4 sm:gap-1.5 sm:rounded-full sm:bg-black/25 sm:px-2.5 sm:py-1.5"
          >
            {sliders.map((slider, i) => (
              <button
                key={slider.id}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === currentIndex}
                onClick={() => goTo(i)}
                className="flex h-6 items-center px-[2px] sm:h-auto sm:px-0"
              >
                <span className={`relative block h-[3px] overflow-hidden rounded-full bg-white/60 shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-[width] duration-300 sm:h-1 sm:w-10 sm:bg-white/40 sm:shadow-none ${i === currentIndex ? "w-5" : "w-2"}`}>
                {i === currentIndex && (
                  <span
                    key={`${currentIndex}-${paused}`}
                    className="absolute inset-0 origin-left rounded-full bg-[#FDC700]"
                    style={{
                      animation: paused
                        ? "none"
                        : `hero-progress ${SLIDE_MS}ms linear forwards`,
                      transform: paused ? "scaleX(1)" : undefined,
                    }}
                  />
                )}
                </span>
              </button>
            ))}
          </div>
        </>
      )}

    </section>
  );
}
