/* ==========================================================================
   Точка Сияния — интерактивные частицы «Хаос → Сияние» (Canvas 2D)
   ========================================================================== */

(function () {
  "use strict";

  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  function initParticles(canvas, word) {
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isSmall = window.innerWidth < 768;
    const N = isSmall ? 850 : 1800;

    let active = false;
    let prevActive = false;
    let opacity = 0;
    let t0 = 0;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let rafId = 0;
    let visible = false;

    const particles = [];
    const palette = ["#e8a8b8", "#d4a5a5", "#c9b8a8", "#faf7f2", "#f5cad6"];

    function buildTargets() {
      const rect = canvas.parentElement.getBoundingClientRect();
      w = Math.max(10, Math.round(rect.width));
      h = Math.max(10, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";

      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const octx = off.getContext("2d");
      const fs = Math.min(w * 0.27, h * 0.25);
      octx.font = `italic 600 ${fs}px "Cormorant", Georgia, serif`;
      octx.textAlign = "center";
      octx.textBaseline = "middle";
      octx.fillStyle = "#fff";
      octx.fillText(word || "Сияние", w / 2, h / 2);

      const img = octx.getImageData(0, 0, w, h).data;
      const step = Math.max(2, Math.round(w / 150));
      const pts = [];
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          if (img[(y * w + x) * 4 + 3] > 130) pts.push([x, y]);
        }
      }
      for (let i = pts.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pts[i];
        pts[i] = pts[j];
        pts[j] = tmp;
      }

      particles.length = 0;
      for (let i = 0; i < N; i++) {
        const pt = pts.length ? pts[i % pts.length] : [w / 2, h / 2];
        const ox = Math.random() * w;
        const oy = Math.random() * h;
        const angle = Math.random() * Math.PI * 2;
        const dist = 45 + Math.random() * Math.min(w, h) * 0.38;
        particles.push({
          ox,
          oy,
          bx: ox + Math.cos(angle) * dist,
          by: oy + Math.sin(angle) * dist,
          tx: pt[0] + (Math.random() - 0.5) * 2.2,
          ty: pt[1] + (Math.random() - 0.5) * 2.2,
          delay: Math.random() * 0.65,
          size: 1.3 + Math.random() * 1.9,
          color: palette[Math.floor(Math.random() * palette.length)],
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(buildTargets);
    } else {
      buildTargets();
    }

    let resizeTimer;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(buildTargets, 180);
    };
    window.addEventListener("resize", onResize, { passive: true });

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? false;
      },
      { rootMargin: "200px" }
    );
    io.observe(canvas);

    let lastTime = performance.now();

    function tick(now) {
      rafId = requestAnimationFrame(tick);
      if (!visible) return;

      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (active && !prevActive) t0 = now / 1000;
      prevActive = active;

      const goalOpacity = active ? 1 : 0;
      opacity += (goalOpacity - opacity) * Math.min(1, delta * (active ? 6.5 : 7.5));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (opacity < 0.015 || !particles.length) return;

      const nowSec = now / 1000;
      const u = reduced ? 99 : nowSec - t0;

      ctx.globalAlpha = opacity;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        let x, y;
        if (u < 0.55) {
          const e = easeOut(Math.max(0, u) / 0.55);
          x = p.ox + (p.bx - p.ox) * e;
          y = p.oy + (p.by - p.oy) * e;
        } else {
          const c = Math.min(1, Math.max(0, (u - 0.55 - p.delay) / 1.05));
          const e = easeInOut(c);
          x = p.bx + (p.tx - p.bx) * e;
          y = p.by + (p.ty - p.by) * e;
          if (c >= 1 && !reduced) {
            x += Math.sin(nowSec * 1.2 + p.phase) * 0.7;
            y += Math.cos(nowSec * 0.95 + p.phase) * 0.7;
          }
        }
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    rafId = requestAnimationFrame(tick);

    return {
      setActive(val) {
        active = Boolean(val);
      },
      destroy() {
        cancelAnimationFrame(rafId);
        io.disconnect();
        window.removeEventListener("resize", onResize);
      },
    };
  }

  window.initParticles = initParticles;
})();
