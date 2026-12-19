/* ============================================================
   VANTA — Halo One
   Interactions: preloader, split text, WebGL hero shader,
   particle sound-field, reversible scroll scenes, cursor, tilt.
   ============================================================ */
(() => {
  "use strict";

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /* ----------------------------------------------------------
     1. Split text into animatable characters
     ---------------------------------------------------------- */
  function splitElement(el) {
    const text = el.textContent.trim();
    if (el.closest("[aria-label]")) el.setAttribute("aria-hidden", "true");
    el.textContent = "";
    const baseDelay = parseFloat(el.dataset.delay || "0") / 100;
    el.style.setProperty("--d", `${baseDelay}s`);
    Array.from(text).forEach((ch, i) => {
      const wrap = document.createElement("span");
      wrap.className = "char-wrap";
      const char = document.createElement("span");
      char.className = "char";
      char.textContent = ch === " " ? "\u00A0" : ch;
      char.style.setProperty("--i", i);
      wrap.appendChild(char);
      el.appendChild(wrap);
    });
  }

  document.querySelectorAll("[data-split]").forEach(splitElement);

  /* ----------------------------------------------------------
     2. Preloader
     ---------------------------------------------------------- */
  const preloader = document.getElementById("preloader");
  const preCount = document.getElementById("preloaderCount");
  const preBar = document.getElementById("preloaderBar");
  let preDone = false;

  function finishPreloader() {
    if (preDone) return;
    preDone = true;
    if (preloader) preloader.classList.add("is-done");
    document.body.classList.remove("is-loading");
    document.body.classList.add("loaded");
    const heroTitle = document.getElementById("heroTitle");
    if (heroTitle) heroTitle.classList.add("is-in");
    document.querySelectorAll(".hero .split").forEach((s) => s.classList.add("is-in"));
    window.setTimeout(() => {
      if (preloader && preloader.parentNode) preloader.parentNode.removeChild(preloader);
    }, 1300);
  }

  (function runPreloader() {
    const dur = prefersReduced ? 120 : 1500;
    const t0 = performance.now();
    function step(now) {
      const p = clamp((now - t0) / dur, 0, 1);
      if (preCount) preCount.textContent = String(Math.round(p * 100)).padStart(2, "0");
      if (preBar) preBar.style.transform = `scaleX(${p})`;
      if (p < 1) requestAnimationFrame(step);
      else window.setTimeout(finishPreloader, 160);
    }
    requestAnimationFrame(step);
    // Safety net in case rAF is throttled (e.g. background tab)
    window.setTimeout(finishPreloader, dur + 1500);
  })();

  /* ----------------------------------------------------------
     3. Navigation, mobile menu, scroll progress
     ---------------------------------------------------------- */
  const nav = document.getElementById("nav");
  const burger = document.getElementById("burger");
  const menu = document.getElementById("menu");
  const scrollProgress = document.getElementById("scrollProgress");

  function setMenu(open) {
    if (!menu || !burger) return;
    menu.classList.toggle("is-open", open);
    burger.classList.toggle("is-active", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.setAttribute("aria-hidden", String(!open));
    document.body.style.overflow = open ? "hidden" : "";
  }

  if (burger) burger.addEventListener("click", () => setMenu(!menu.classList.contains("is-open")));
  if (menu) menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu && menu.classList.contains("is-open")) setMenu(false);
  });

  /* ----------------------------------------------------------
     4. Manifesto — scroll-lit words
     ---------------------------------------------------------- */
  const manifestoEl = document.getElementById("manifestoText");
  const manifestoWords = [];
  const ACCENT_WORDS = new Set(["room", "disappears", "music"]);

  if (manifestoEl) {
    const raw = manifestoEl.textContent.replace(/\s+/g, " ").trim();
    manifestoEl.textContent = "";
    raw.split(" ").forEach((word) => {
      const span = document.createElement("span");
      span.className = "word";
      const clean = word.toLowerCase().replace(/[^a-z]/g, "");
      if (ACCENT_WORDS.has(clean)) span.classList.add("accent");
      span.textContent = word;
      manifestoEl.appendChild(span);
      manifestoEl.appendChild(document.createTextNode(" "));
      manifestoWords.push(span);
    });
  }

  /* ----------------------------------------------------------
     5. Horizontal scroll scene
     ---------------------------------------------------------- */
  const hSection = document.getElementById("craft");
  const hTrack = document.getElementById("hscrollTrack");
  const hBar = document.getElementById("hscrollProgress");
  const mqMobile = window.matchMedia("(max-width: 900px)");
  let hMaxX = 0;
  let lastSlide = 0;
  let onSlideChange = null;

  function measureHScroll() {
    if (!hSection || !hTrack) return;
    hMaxX = Math.max(0, hTrack.scrollWidth - window.innerWidth);
  }
  measureHScroll();

  /* ----------------------------------------------------------
     6. Scroll update (rAF throttled)
     ---------------------------------------------------------- */
  let ticking = false;

  function updateScroll() {
    const y = window.scrollY || window.pageYOffset || 0;
    const vh = window.innerHeight;

    // progress bar
    const scrollMax = document.documentElement.scrollHeight - vh;
    if (scrollProgress) {
      scrollProgress.style.transform = `scaleX(${scrollMax > 0 ? clamp(y / scrollMax, 0, 1) : 0})`;
    }

    // navbar
    if (nav) nav.classList.toggle("is-scrolled", y > 30);

    // manifesto
    if (manifestoEl && manifestoWords.length) {
      const rect = manifestoEl.getBoundingClientRect();
      const p = clamp((vh * 0.78 - rect.top) / (rect.height + vh * 0.3), 0, 1);
      const lit = Math.round(p * manifestoWords.length * 1.02);
      for (let i = 0; i < manifestoWords.length; i++) {
        manifestoWords[i].classList.toggle("lit", i < lit);
      }
    }

    // horizontal pinned track
    if (hSection && hTrack && !mqMobile.matches) {
      const rect = hSection.getBoundingClientRect();
      const total = hSection.offsetHeight - vh;
      const p = total > 0 ? clamp(-rect.top / total, 0, 1) : 0;
      if (!hMaxX) measureHScroll();
      hTrack.style.transform = `translate3d(${-p * hMaxX}px, 0, 0)`;
      if (hBar) hBar.style.transform = `scaleX(${p})`;
      const slideIdx = clamp(Math.round(p * 2), 0, 2);
      if (slideIdx !== lastSlide) {
        const dir = slideIdx > lastSlide ? 1 : -1;
        lastSlide = slideIdx;
        if (typeof onSlideChange === "function") onSlideChange(slideIdx, dir);
      }
    }
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateScroll();
      ticking = false;
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => {
    measureHScroll();
    onScroll();
  });

  if (prefersReduced) manifestoWords.forEach((w) => w.classList.add("lit"));

  /* ----------------------------------------------------------
     7. Reveal observer + stagger
     ---------------------------------------------------------- */
  const revealEls = Array.from(document.querySelectorAll("[data-reveal]"));
  revealEls.forEach((el) => {
    const siblings = Array.from(el.parentElement.children).filter((c) =>
      c.hasAttribute("data-reveal")
    );
    const idx = Math.max(0, siblings.indexOf(el));
    el.style.setProperty("--delay", String(Math.min(idx, 7)));
  });

  if ("IntersectionObserver" in window && !prefersReduced) {
    const revealIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            revealIO.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    revealEls.forEach((el) => revealIO.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-in"));
  }

  /* ----------------------------------------------------------
     8. Animated counters
     ---------------------------------------------------------- */
  const counters = Array.from(document.querySelectorAll(".counter"));

  function runCounter(el) {
    if (el.dataset.done) return;
    el.dataset.done = "1";
    const target = parseFloat(el.dataset.target || "0");
    const suffix = el.dataset.suffix || "";
    if (prefersReduced) {
      el.textContent = `${target}${suffix}`;
      return;
    }
    const duration = 1900;
    const start = performance.now();
    function tick(now) {
      const t = clamp((now - start) / duration, 0, 1);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      el.textContent = `${Math.round(target * eased)}${suffix}`;
      if (t < 1) requestAnimationFrame(tick);
      else el.textContent = `${target}${suffix}`;
    }
    requestAnimationFrame(tick);
  }

  if ("IntersectionObserver" in window) {
    const counterIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            runCounter(entry.target);
            counterIO.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.5 }
    );
    counters.forEach((c) => counterIO.observe(c));
  } else {
    counters.forEach(runCounter);
  }

  /* ----------------------------------------------------------
     8b. Sound design engine — original SFX via Web Audio
     ---------------------------------------------------------- */
  const Sound = (() => {
    const FILES = {
      ambient: { src: "assets/audio/ambient.mp3", gain: 1.0 },
      hover: { src: "assets/audio/hover.mp3", gain: 0.55 },
      click: { src: "assets/audio/click.mp3", gain: 0.62 },
      whoosh: { src: "assets/audio/whoosh.mp3", gain: 0.42 },
      chime: { src: "assets/audio/chime.mp3", gain: 0.68 },
      error: { src: "assets/audio/error.mp3", gain: 0.55 },
      impact: { src: "assets/audio/impact.mp3", gain: 0.42 },
    };
    const AMBIENT_LEVEL = 0.3;

    const toggleBtn = document.getElementById("soundToggle");
    const labelEl = document.getElementById("soundLabel");
    const buffers = {};
    let ctx = null;
    let master = null;
    let ambientGain = null;
    let ambientSource = null;
    let loadPromise = null;
    let enabled = true;

    try {
      if (window.localStorage.getItem("vanta-sound") === "0") enabled = false;
    } catch (err) {
      /* storage unavailable */
    }

    function updateToggle() {
      if (!toggleBtn) return;
      toggleBtn.classList.toggle("is-on", enabled);
      toggleBtn.setAttribute("aria-pressed", String(enabled));
      toggleBtn.setAttribute(
        "aria-label",
        enabled ? "Sound on — click to mute" : "Sound off — click to enable"
      );
      toggleBtn.title = enabled ? "Sound on — click to mute" : "Click to enable sound";
      if (labelEl) labelEl.textContent = enabled ? "Sound On" : "Sound Off";
    }

    function startAmbient() {
      if (!ctx || !buffers.ambient || ambientSource) return;
      ambientSource = ctx.createBufferSource();
      ambientSource.buffer = buffers.ambient;
      ambientSource.loop = true;
      ambientGain = ctx.createGain();
      ambientGain.gain.value = 0;
      ambientSource.connect(ambientGain);
      ambientGain.connect(master);
      ambientSource.start();
      ambientGain.gain.setTargetAtTime(AMBIENT_LEVEL, ctx.currentTime, 1.8);
    }

    function ensureLoaded() {
      if (loadPromise) return loadPromise;
      loadPromise = Promise.all(
        Object.entries(FILES).map(async ([name, def]) => {
          try {
            const res = await fetch(def.src);
            if (!res.ok) throw new Error("HTTP " + res.status);
            const data = await res.arrayBuffer();
            buffers[name] = await ctx.decodeAudioData(data);
          } catch (err) {
            /* A missing sound should never break the page — it just stays silent. */
          }
        })
      ).then(() => {
        if (enabled && ctx && ctx.state === "running") startAmbient();
      });
      return loadPromise;
    }

    function createContext() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
      ensureLoaded();
      return true;
    }

    async function unlock() {
      if (!enabled) return;
      try {
        if (!ctx && !createContext()) return;
        if (ctx.state === "suspended") await ctx.resume();
        if (!enabled) return;
        if (buffers.ambient) {
          if (!ambientSource) startAmbient();
          else if (ambientGain) ambientGain.gain.setTargetAtTime(AMBIENT_LEVEL, ctx.currentTime, 1.1);
        }
      } catch (err) {
        /* Audio blocked or unavailable — silent fallback. */
      }
    }

    function play(name, opts = {}) {
      if (!enabled || !ctx || ctx.state !== "running") return;
      const buf = buffers[name];
      if (!buf) return;
      try {
        const def = FILES[name];
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const jitter = opts.humanize === false ? 1 : 0.98 + Math.random() * 0.04;
        src.playbackRate.value = (opts.rate || 1) * jitter;
        const gain = ctx.createGain();
        gain.gain.value = (def.gain || 1) * (opts.gain != null ? opts.gain : 1);
        let tail = src;
        if (opts.pan && ctx.createStereoPanner) {
          const panner = ctx.createStereoPanner();
          panner.pan.value = clamp(opts.pan, -1, 1);
          src.connect(panner);
          tail = panner;
        }
        tail.connect(gain);
        gain.connect(master);
        src.start(ctx.currentTime + (opts.delay || 0));
      } catch (err) {
        /* Ignore playback errors. */
      }
    }

    function setEnabled(value) {
      enabled = Boolean(value);
      try {
        window.localStorage.setItem("vanta-sound", enabled ? "1" : "0");
      } catch (err) {
        /* ignore */
      }
      updateToggle();
      if (enabled) {
        unlock().then(() => play("click", { gain: 0.55, rate: 0.95 }));
      } else if (ctx) {
        if (ambientGain) {
          try {
            ambientGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
          } catch (err) {
            /* ignore */
          }
        }
        try {
          if (ctx.state === "running") ctx.suspend();
        } catch (err) {
          /* ignore */
        }
      }
    }

    if (toggleBtn) toggleBtn.addEventListener("click", () => setEnabled(!enabled));

    // Browsers require a user gesture before audio can start.
    const firstGesture = () => unlock();
    window.addEventListener("pointerdown", firstGesture, { once: true, capture: true });
    window.addEventListener("keydown", firstGesture, { once: true, capture: true });

    // Soft hover ticks
    let lastHover = null;
    document.addEventListener("pointerover", (e) => {
      if (e.pointerType === "touch") return;
      const target = e.target instanceof Element ? e.target.closest("a, button") : null;
      if (!target) {
        lastHover = null;
        return;
      }
      const from = e.relatedTarget instanceof Element ? e.relatedTarget.closest("a, button") : null;
      if (target === from || target === lastHover) return;
      lastHover = target;
      const isCta = target.classList.contains("btn") || target.classList.contains("sound-toggle");
      play("hover", { gain: isCta ? 0.7 : 0.5, rate: isCta ? 0.9 : 1.08 });
    });

    // Tactile press
    document.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const target = e.target instanceof Element ? e.target.closest("a, button") : null;
      if (!target) return;
      const isBig =
        target.classList.contains("btn--solid") || target.classList.contains("btn--ghost");
      play("click", { gain: isBig ? 0.72 : 0.48, rate: isBig ? 0.92 : 1.02 });
    });

    // Anchor jumps get an airy whoosh
    document.addEventListener("click", (e) => {
      const anchor = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
      if (!anchor) return;
      play("whoosh", { gain: 0.62, rate: 0.92, pan: 0.1, delay: 0.04 });
    });

    updateToggle();

    return {
      unlock,
      play,
      setEnabled,
      isEnabled: () => enabled,
      duckAmbient() {
        if (ctx && ambientGain && enabled) {
          try {
            ambientGain.gain.setTargetAtTime(AMBIENT_LEVEL * 0.15, ctx.currentTime, 0.35);
          } catch (err) {
            /* ignore */
          }
        }
      },
      restoreAmbient() {
        if (ctx && ambientGain && enabled) {
          try {
            ambientGain.gain.setTargetAtTime(AMBIENT_LEVEL, ctx.currentTime, 0.6);
          } catch (err) {
            /* ignore */
          }
        }
      },
    };
  })();

  // Scene-change sound design
  onSlideChange = (idx, dir) => {
    Sound.play("whoosh", {
      gain: 0.58,
      rate: dir > 0 ? 1.0 : 0.86,
      pan: dir > 0 ? 0.22 : -0.22,
    });
  };

  const statsBand = document.querySelector(".stats");
  if (statsBand && "IntersectionObserver" in window) {
    const statsSoundIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            Sound.play("impact", { gain: 0.72, humanize: false });
            statsSoundIO.disconnect();
          }
        });
      },
      { threshold: 0.35 }
    );
    statsSoundIO.observe(statsBand);
  }

  /* ----------------------------------------------------------
     8c. Film — Wan 2.2 motion study
     ---------------------------------------------------------- */
  (function initFilm() {
    const section = document.getElementById("film");
    const video = document.getElementById("filmVideo");
    const toggle = document.getElementById("filmToggle");
    const toggleLabel = document.getElementById("filmToggleLabel");
    const progress = document.getElementById("filmProgress");
    const timeEl = document.getElementById("filmTime");
    const durEl = document.getElementById("filmDuration");
    if (!section || !video) return;

    let userPaused = false;
    let inView = false;

    function fmt(t) {
      if (!isFinite(t) || t < 0) t = 0;
      return "00:" + String(Math.floor(t)).padStart(2, "0");
    }

    function syncUI() {
      const playing = !video.paused;
      if (toggle) {
        toggle.setAttribute("aria-pressed", String(playing));
        toggle.setAttribute("aria-label", playing ? "Pause film" : "Play film");
      }
      if (toggleLabel) toggleLabel.textContent = playing ? "Pause film" : "Play film";
    }

    function tryPlay() {
      if (prefersReduced || userPaused || !inView) return;
      const p = video.play();
      if (p && typeof p.catch === "function") p.catch(() => syncUI());
    }

    video.addEventListener("loadedmetadata", () => {
      if (durEl) durEl.textContent = fmt(video.duration);
    });
    video.addEventListener("play", syncUI);
    video.addEventListener("pause", syncUI);
    video.addEventListener("timeupdate", () => {
      const d = video.duration;
      if (!d || !isFinite(d)) return;
      const ratio = clamp(video.currentTime / d, 0, 1);
      if (progress) progress.style.transform = `scaleX(${ratio})`;
      if (timeEl) timeEl.textContent = fmt(video.currentTime);
    });
    video.addEventListener("error", () => {
      section.classList.add("is-fallback");
    });

    if (toggle) {
      toggle.addEventListener("click", () => {
        if (video.paused) {
          userPaused = false;
          tryPlay();
        } else {
          userPaused = true;
          video.pause();
        }
      });
    }

    if (prefersReduced) {
      video.pause();
      syncUI();
      return;
    }

    if ("IntersectionObserver" in window) {
      const filmIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            inView = en.isIntersecting;
            if (inView) tryPlay();
            else if (!video.paused) video.pause();
          });
        },
        { threshold: 0.35 }
      );
      filmIO.observe(section);
    } else {
      inView = true;
      tryPlay();
    }

    // Scroll-linked parallax on the video plate (only while the film is on screen)
    let ticking = false;
    function parallax() {
      ticking = false;
      const vh = window.innerHeight;
      const rect = section.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > vh) return;
      const total = Math.max(1, section.offsetHeight - vh);
      const p = clamp(-rect.top / total, 0, 1);
      video.style.transform = `translate3d(0, ${((0.5 - p) * 26).toFixed(2)}px, 0) scale(${(1.075 - 0.055 * p).toFixed(4)})`;
    }
    function requestParallax() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(parallax);
    }
    window.addEventListener("scroll", requestParallax, { passive: true });
    window.addEventListener("resize", requestParallax);
    video.addEventListener("loadeddata", requestParallax);
    requestParallax();
    syncUI();
  })();

  /* ----------------------------------------------------------
     9. Custom cursor
     ---------------------------------------------------------- */
  if (finePointer) {
    const dot = document.getElementById("cursorDot");
    const ring = document.getElementById("cursorRing");
    if (dot && ring) {
      document.documentElement.classList.add("has-cursor");
      dot.style.opacity = "0";
      ring.style.opacity = "0";
      let mx = window.innerWidth / 2;
      let my = window.innerHeight / 2;
      let rx = mx;
      let ry = my;
      let shown = false;

      window.addEventListener(
        "pointermove",
        (e) => {
          mx = e.clientX;
          my = e.clientY;
          if (!shown) {
            shown = true;
            rx = mx;
            ry = my;
            dot.style.opacity = "1";
            ring.style.opacity = "1";
          }
        },
        { passive: true }
      );

      document.addEventListener("pointerover", (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const viewEl = t.closest('[data-cursor="view"]');
        const hoverEl = t.closest('a, button, input, label, [data-cursor="hover"]');
        ring.classList.toggle("is-view", Boolean(viewEl));
        ring.classList.toggle("is-hover", !viewEl && Boolean(hoverEl));
      });

      (function cursorLoop() {
        rx += (mx - rx) * 0.16;
        ry += (my - ry) * 0.16;
        dot.style.transform = `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%)`;
        ring.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
        requestAnimationFrame(cursorLoop);
      })();
    }
  }

  /* ----------------------------------------------------------
     10. Magnetic buttons
     ---------------------------------------------------------- */
  if (finePointer && !prefersReduced) {
    document.querySelectorAll(".magnetic").forEach((el) => {
      const inner = el.querySelector(".magnetic__inner");
      if (!inner) return;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - r.left - r.width / 2;
        const dy = e.clientY - r.top - r.height / 2;
        inner.style.transform = `translate(${dx * 0.2}px, ${dy * 0.28}px)`;
      });
      el.addEventListener("pointerleave", () => {
        inner.style.transform = "";
      });
    });
  }

  /* ----------------------------------------------------------
     11. WebGL hero — aurora + ring shader
     ---------------------------------------------------------- */
  (function initHeroGL() {
    const canvas = document.getElementById("heroCanvas");
    if (!canvas) return;
    let gl = null;
    try {
      gl =
        canvas.getContext("webgl", {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: "high-performance",
        }) || canvas.getContext("experimental-webgl");
    } catch (err) {
      gl = null;
    }
    if (!gl) return;

    const vsSrc = `
      attribute vec2 a_pos;
      void main() {
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;

    const fsSrc = `
      precision highp float;
      uniform vec2 u_res;
      uniform float u_time;
      uniform vec2 u_mouse;
      uniform float u_scroll;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.02 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float m = min(u_res.x, u_res.y);
        vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / m;
        vec2 p = uv;
        float t = u_time * 0.32;

        // gentle mouse bulge (liquid lens)
        vec2 md = p - u_mouse;
        float mdLen = length(md);
        p -= md * 0.14 * exp(-mdLen * 2.4);

        // scroll drift
        p += vec2(0.0, u_scroll * 0.55);

        // domain-warped fbm
        float n1 = fbm(p * 1.25 + vec2(t * 0.42, -t * 0.22));
        float n2 = fbm(p * 1.75 + n1 * 1.55 + vec2(-t * 0.26, t * 0.3) + 4.2);
        float n3 = fbm(p * 2.3 + n2 * 1.15 + vec2(t * 0.16, 0.0) - 2.7);

        vec3 col = vec3(0.026, 0.034, 0.038);
        vec3 lime = vec3(0.776, 1.0, 0.227);
        vec3 cyan = vec3(0.275, 0.902, 0.827);
        vec3 violet = vec3(0.27, 0.23, 0.72);

        float f1 = smoothstep(0.36, 0.86, n2);
        float f2 = smoothstep(0.46, 0.9, n3);

        col += lime * f1 * 0.52 * (0.55 + 0.45 * sin(n1 * 6.0 + t * 2.0));
        col += cyan * f2 * 0.38 * smoothstep(-0.35, 0.55, uv.y + 0.25 * sin(t));
        col += violet * smoothstep(0.52, 0.96, n1) * 0.42;

        // the "field" ring / halo
        vec2 c = vec2(0.3, 0.04);
        vec2 d = uv - c;
        float r = length(d);
        float ang = atan(d.y, d.x);
        float ringR = 0.355
          + 0.015 * sin(ang * 3.0 + t * 2.2)
          + 0.007 * sin(ang * 7.0 - t * 3.4);
        float ring = smoothstep(0.014, 0.0, abs(r - ringR));
        float halo = exp(-abs(r - ringR) * 15.0);
        vec3 ringCol = mix(lime, cyan, 0.5 + 0.5 * sin(ang + t * 1.4));
        col += ringCol * ring * 0.95;
        col += ringCol * halo * 0.2;
        col += lime * exp(-r * r * 8.0) * 0.09;

        // inner shimmering arcs
        float arc = smoothstep(0.006, 0.0, abs(r - ringR * 0.72 + 0.02 * sin(ang * 2.0 - t)));
        col += cyan * arc * 0.35 * (0.5 + 0.5 * sin(ang * 2.0 + t * 2.0));

        // darken left side for legibility
        float leg = smoothstep(-0.62, 0.28, uv.x);
        col *= mix(0.32, 1.0, leg);

        // soft bottom fade
        col *= mix(1.0, 0.78, smoothstep(0.15, 0.62, -uv.y));

        // vignette
        col *= 1.0 - smoothstep(0.55, 1.15, length(uv * vec2(0.72, 0.92)));

        // film grain / dithering
        float g = hash(gl_FragCoord.xy + fract(u_time) * 61.0);
        col += (g - 0.5) * 0.032;

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    function compile(type, src) {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn("Shader compile error:", gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("Program link error:", gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, "u_res");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uMouse = gl.getUniformLocation(program, "u_mouse");
    const uScroll = gl.getUniformLocation(program, "u_scroll");

    const pointer = { x: 0.62, y: 0.08 };
    const smooth = { x: 0.62, y: 0.08 };
    let W = 1;
    let H = 1;
    let dpr = 1;
    let visible = true;
    const t0 = performance.now();

    function resize() {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      W = w;
      H = h;
      gl.viewport(0, 0, W, H);
    }

    function draw(timeSec) {
      smooth.x += (pointer.x - smooth.x) * 0.055;
      smooth.y += (pointer.y - smooth.y) * 0.055;
      gl.uniform2f(uRes, W, H);
      gl.uniform1f(uTime, timeSec);
      gl.uniform2f(uMouse, smooth.x, smooth.y);
      gl.uniform1f(uScroll, clamp((window.scrollY || 0) / Math.max(1, window.innerHeight), 0, 1.4));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    window.addEventListener(
      "pointermove",
      (e) => {
        const rect = canvas.getBoundingClientRect();
        const min = Math.min(rect.width, rect.height) || 1;
        pointer.x = clamp((e.clientX - rect.left - rect.width / 2) / min, -1.4, 1.4);
        pointer.y = clamp(-(e.clientY - rect.top - rect.height / 2) / min, -1.4, 1.4);
      },
      { passive: true }
    );

    window.addEventListener("resize", () => {
      resize();
      if (prefersReduced) draw(0);
    });

    resize();

    if (prefersReduced) {
      draw(0);
      return;
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          visible = entries[0].isIntersecting;
        },
        { threshold: 0 }
      ).observe(canvas);
    }

    (function loop(now) {
      if (visible) draw((now - t0) / 1000);
      requestAnimationFrame(loop);
    })(t0);
  })();

  /* ----------------------------------------------------------
     12. Particle "sound field" sphere
     ---------------------------------------------------------- */
  (function initField() {
    const stage = document.getElementById("orbStage");
    const canvas = document.getElementById("fieldCanvas");
    if (!stage || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const N = 760;
    const pts = [];
    const GA = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = GA * i;
      pts.push({
        x: Math.cos(th) * r,
        y,
        z: Math.sin(th) * r,
        s: 0.6 + Math.random() * 1.35,
        ph: Math.random() * Math.PI * 2,
      });
    }

    let w = 0;
    let h = 0;
    let running = false;
    let rafId = 0;
    const state = { tiltX: 0, tiltY: 0, tx: 0, ty: 0 };

    function resize() {
      const rect = stage.getBoundingClientRect();
      if (rect.width < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (prefersReduced) draw(0);
    }

    function draw(t) {
      if (w < 2) return;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      const cx = w / 2;
      const cy = h / 2;
      const min = Math.min(w, h);
      const R = min * 0.335;

      // core glow
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.3);
      coreGrad.addColorStop(0, "rgba(198, 255, 58, 0.16)");
      coreGrad.addColorStop(0.45, "rgba(70, 230, 211, 0.06)");
      coreGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, w, h);

      const rotY = t * 0.21 + 0.7 + state.tiltY;
      const rotX = Math.sin(t * 0.27) * 0.2 + state.tiltX;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      // orbit rings
      ctx.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        const rx = R * (1.05 + k * 0.075);
        const ry = rx * (0.25 + 0.045 * k);
        const ang = -0.42 + state.tiltY * 0.35 + k * 0.55 + Math.sin(t * 0.2 + k) * 0.06;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.strokeStyle = "rgba(242, 245, 236, 0.09)";
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // sphere points
      const perspF = 2.3;
      for (let i = 0; i < N; i++) {
        const p = pts[i];
        let x = p.x * cosY - p.z * sinY;
        let z = p.x * sinY + p.z * cosY;
        const y = p.y * cosX - z * sinX;
        z = p.y * sinX + z * cosX;

        const pulse = 1 + 0.028 * Math.sin(t * 1.5 + p.ph);
        const persp = perspF / (perspF - z * 0.92);
        const sx = cx + x * R * persp * pulse;
        const sy = cy + y * R * persp * pulse;

        const depth = (z + 1) / 2;
        const alpha = 0.1 + depth * depth * 0.88;
        const size = Math.max(0.45, (0.5 + depth * 1.7) * (min / 430) * p.s * 0.86);

        const r = Math.round(70 + (198 - 70) * depth);
        const g = Math.round(230 + (255 - 230) * depth);
        const b = Math.round(211 + (58 - 211) * depth);

        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, size, 0, 6.2832);
        ctx.fill();
      }

      // orbiting satellites
      const sats = [
        { r: 1.16, sp: 0.68, ph: 0.4, col: "198,255,58" },
        { r: 0.94, sp: -0.5, ph: 2.2, col: "70,230,211" },
        { r: 1.3, sp: 0.36, ph: 4.4, col: "242,245,236" },
      ];
      for (let i = 0; i < sats.length; i++) {
        const s = sats[i];
        const a = t * s.sp + s.ph;
        const ox = cx + Math.cos(a) * R * s.r;
        const oy = cy + Math.sin(a) * R * s.r * 0.34 + Math.sin(a * 1.3) * 8;
        const halo = ctx.createRadialGradient(ox, oy, 0, ox, oy, 14);
        halo.addColorStop(0, `rgba(${s.col},0.9)`);
        halo.addColorStop(0.3, `rgba(${s.col},0.32)`);
        halo.addColorStop(1, `rgba(${s.col},0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(ox, oy, 14, 0, 6.2832);
        ctx.fill();
        ctx.fillStyle = `rgba(${s.col},1)`;
        ctx.beginPath();
        ctx.arc(ox, oy, 1.8, 0, 6.2832);
        ctx.fill();
      }

      ctx.globalCompositeOperation = "source-over";
    }

    function loop(now) {
      if (!running) return;
      state.tiltX += (state.tx - state.tiltX) * 0.06;
      state.tiltY += (state.ty - state.tiltY) * 0.06;
      draw(now / 1000);
      rafId = requestAnimationFrame(loop);
    }

    function start() {
      if (running || prefersReduced) return;
      running = true;
      rafId = requestAnimationFrame(loop);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(rafId);
    }

    stage.addEventListener(
      "pointermove",
      (e) => {
        const rect = stage.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        state.ty = nx * 0.75;
        state.tx = -ny * 0.45;
      },
      { passive: true }
    );
    stage.addEventListener("pointerleave", () => {
      state.tx = 0;
      state.ty = 0;
    });

    resize();
    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(stage);
    else window.addEventListener("resize", resize);

    if (!prefersReduced && "IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting) start();
            else stop();
          });
        },
        { threshold: 0.05 }
      ).observe(stage);
    } else if (!prefersReduced) {
      start();
    }
  })();

  /* ----------------------------------------------------------
     13. Reserve form
     ---------------------------------------------------------- */
  const form = document.getElementById("reserveForm");
  if (form) {
    const input = document.getElementById("email");
    const note = document.getElementById("formNote");
    const submit = form.querySelector(".form__submit .magnetic__inner");
    const defaultNote = note ? note.textContent : "";

    if (input) {
      input.addEventListener("input", () => {
        form.classList.remove("is-error");
        if (note && !form.classList.contains("is-done")) note.textContent = defaultNote;
      });
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (form.classList.contains("is-done")) return;
      const value = input ? input.value.trim() : "";
      const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
      if (!valid) {
        form.classList.add("is-error");
        if (note) note.textContent = "That email doesn't look right — mind checking it?";
        if (input) input.focus();
        Sound.play("error", { gain: 0.8, humanize: false });
        return;
      }
      form.classList.remove("is-error");
      form.classList.add("is-done");
      if (input) input.readOnly = true;
      if (submit) submit.innerHTML = 'Reserved <span aria-hidden="true">✓</span>';
      if (note) note.textContent = "You're in — welcome to the frequency. We'll email you when your build slot opens.";
      Sound.play("chime", { gain: 1.0, humanize: false, delay: 0.08 });
    });
  }

  /* ----------------------------------------------------------
     14. Initial paint
     ---------------------------------------------------------- */
  updateScroll();
  // Fonts can shift layout (marquee/track widths) — re-measure once loaded
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      measureHScroll();
      updateScroll();
    });
  }
})();
