/* ==========================================================================
   Точка Сияния — каталог, подбор ухода, шаринг и визуализация флаконов
   ========================================================================== */

(function () {
  "use strict";

  const raw = window.CATALOG_DATA || { parsedAt: "2026-12-16", products: [] };
  const catalog = raw.products || [];
  const catalogDate = raw.parsedAt || "2026-12-16";

  const categoryLabel = {
    cleanser: "Очищение",
    toner: "Тонизирование",
    serum: "Сыворотка",
    moisturizer: "Крем",
    spf: "Защита от солнца",
  };

  const categoryTime = {
    cleanser: "Утро и вечер",
    toner: "Утро и вечер",
    serum: "Утро / вечер",
    moisturizer: "Утро и вечер",
    spf: "Каждое утро",
  };

  const skinLabel = {
    dry: "сухая",
    oily: "жирная",
    combo: "комбинированная",
    normal: "нормальная",
  };

  const goalLabel = {
    hydration: "увлажнение",
    glow: "сияние",
    antiage: "анти-эйдж",
    calm: "спокойствие кожи",
    clarity: "чистота пор",
  };

  const budgetLimit = {
    mass: 6500,
    mid: 16000,
    premium: 48000,
  };

  function byId(id) {
    return catalog.find((p) => p.id === id);
  }

  function rub(n) {
    return new Intl.NumberFormat("ru-RU").format(Math.round(n)) + "\u00a0₽";
  }

  function formatDate(iso) {
    return new Date(iso + "T00:00:00").toLocaleDateString("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  function score(p, a) {
    let s = 0;
    s += p.skinTypes.includes(a.skin) ? 3 : -4;
    if (a.sensitive === "yes") s += p.sensitiveOk ? 2 : -10;
    if (a.sensitive === "sometimes") s += p.sensitiveOk ? 1 : -3;
    s += a.goals.filter((g) => p.goals.includes(g)).length * 2;
    if (p.tier === a.budget) s += 1.5;
    return s;
  }

  function buildSlots(a) {
    const cats = ["cleanser", "serum", "moisturizer", "spf"];
    if ((a.skin === "oily" || a.skin === "combo") && a.sensitive === "no" && a.goals.includes("clarity")) {
      cats.splice(1, 0, "toner");
    }

    const slots = cats.map((category) => {
      const candidates = catalog
        .filter((p) => p.category === category)
        .map((p) => ({ p, s: score(p, a) }))
        .filter((x) => x.s > -5)
        .sort((x, y) => y.s - x.s || x.p.price - y.p.price)
        .map((x) => x.p);
      return { category, candidates, index: 0, included: candidates.length > 0 };
    });

    const limit = budgetLimit[a.budget] || 16000;
    const total = () => slots.reduce((t, s) => (s.included ? t + s.candidates[s.index].price : t), 0);

    let guard = 40;
    while (total() > limit && guard-- > 0) {
      let best = null;
      for (const slot of slots) {
        if (!slot.included) continue;
        const cur = slot.candidates[slot.index];
        slot.candidates.forEach((c, idx) => {
          if (c.price >= cur.price) return;
          const loss = Math.max(0.5, score(cur, a) - score(c, a));
          const ratio = (cur.price - c.price) / loss;
          if (!best || ratio > best.ratio) best = { slot, idx, ratio };
        });
      }
      if (!best) break;
      best.slot.index = best.idx;
    }

    return slots;
  }

  function reasonFor(p, a) {
    const parts = [];
    if (p.skinTypes.includes(a.skin)) parts.push(`для кожи: ${skinLabel[a.skin]}`);
    const matched = a.goals.filter((g) => p.goals.includes(g));
    if (matched.length) parts.push(`цель — ${matched.map((g) => goalLabel[g]).join(", ")}`);
    if (a.sensitive !== "no" && p.sensitiveOk) parts.push("мягкая формула");
    return parts.length ? parts.join(" · ") : "дополняет ритуал";
  }

  function selectedProducts(slots) {
    return slots.filter((s) => s.included && s.candidates[s.index]).map((s) => s.candidates[s.index]);
  }

  function savings(slots) {
    let total = 0;
    let priciest = 0;
    for (const s of slots) {
      if (!s.included || !s.candidates[s.index]) continue;
      total += s.candidates[s.index].price;
      priciest += Math.max(...s.candidates.map((c) => c.price));
    }
    return { total, priciest, saved: Math.max(0, priciest - total) };
  }

  function encodeShare(s) {
    const json = JSON.stringify(s);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    bytes.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeShare(str) {
    try {
      const b = str.replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      const json = new TextDecoder().decode(bytes);
      const s = JSON.parse(json);
      if (!s || !s.a || !Array.isArray(s.p)) return null;
      return s;
    } catch {
      return null;
    }
  }

  function slotsFromShare(s) {
    const base = buildSlots(s.a);
    for (const slot of base) {
      const chosen = s.p.map(byId).find((p) => p && p.category === slot.category);
      if (chosen) {
        const i = slot.candidates.findIndex((c) => c.id === chosen.id);
        if (i >= 0) slot.index = i;
        else {
          slot.candidates.unshift(chosen);
          slot.index = 0;
        }
        slot.included = true;
      } else {
        slot.included = false;
      }
    }
    return base;
  }

  /* ---------- Эстетичные SVG-иллюстрации флаконов со стеклянными бликами ---------- */
  const palettes = [
    { bg: "#eadfd3", body: "#faf4ee", glass: "#f3c7d0", acc: "#8b6f5e", ink: "#2d2a26" },
    { bg: "#e2bcc2", body: "#fcf8f6", glass: "#e6a6b4", acc: "#2d2a26", ink: "#2d2a26" },
    { bg: "#2b2826", body: "#d5c4b5", glass: "#e8b0bc", acc: "#faf7f2", ink: "#2d2a26" },
    { bg: "#d4c3b4", body: "#faf7f2", glass: "#df9fae", acc: "#b98383", ink: "#2d2a26" },
    { bg: "#eed7d4", body: "#fffdfb", glass: "#eaaebc", acc: "#5d554d", ink: "#2d2a26" },
  ];

  function hash(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }

  function escapeXml(str) {
    return String(str).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));
  }

  function renderProductSVG(id, form, brand) {
    const h = hash(id);
    const pal = palettes[h % palettes.length];
    const layout = (h >> 3) % 4;
    const shift = ((h >> 5) % 5) - 2;
    const label = escapeXml(brand.length > 13 ? brand.slice(0, 13) : brand);
    const uid = `pv-${id.replace(/[^a-z0-9]/gi, "")}-${h % 997}`;

    let bg = "";
    if (layout === 0) {
      bg = `<path d="M40 360 V150 A110 110 0 0 1 260 150 V360 Z" fill="${pal.bg}"/>`;
    } else if (layout === 1) {
      bg = `<circle cx="150" cy="190" r="128" fill="${pal.bg}"/>`;
    } else if (layout === 2) {
      bg = `<g><rect x="30" y="60" width="240" height="300" fill="${pal.bg}"/><rect x="30" y="268" width="240" height="92" fill="#000" opacity="0.06"/></g>`;
    } else {
      bg = `<g><rect x="0" y="0" width="300" height="360" fill="#000" opacity="0.03"/><path d="M0 250 L300 170 V360 H0 Z" fill="${pal.bg}"/></g>`;
    }

    const bodyFill = `url(#${uid}-body)`;
    let obj = "";
    switch (form) {
      case "jar":
        obj = `
          <rect x="80" y="214" width="140" height="78" rx="14" fill="${bodyFill}" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>
          <rect x="74" y="182" width="152" height="35" rx="7" fill="${pal.acc}"/>
          <rect x="92" y="226" width="10" height="56" rx="5" fill="#fff" opacity="0.65"/>
          <rect x="198" y="226" width="5" height="56" rx="2.5" fill="#fff" opacity="0.3"/>
          <text x="150" y="258" text-anchor="middle" font-size="9.5" letter-spacing="2.4" fill="${pal.ink}" font-family="Onest, sans-serif" font-weight="500">${label}</text>`;
        break;
      case "pump":
        obj = `
          <rect x="104" y="148" width="92" height="144" rx="18" fill="${bodyFill}" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>
          <rect x="136" y="128" width="28" height="24" fill="${pal.acc}"/>
          <rect x="116" y="104" width="68" height="26" rx="6" fill="${pal.acc}"/>
          <rect x="176" y="110" width="40" height="8" rx="3" fill="${pal.acc}"/>
          <rect x="116" y="162" width="9" height="116" rx="4.5" fill="#fff" opacity="0.65"/>
          <text x="150" y="232" text-anchor="middle" font-size="9.5" letter-spacing="2.4" fill="${pal.ink}" font-family="Onest, sans-serif" font-weight="500">${label}</text>`;
        break;
      case "tube":
        obj = `
          <rect x="98" y="108" width="104" height="9" rx="2" fill="${pal.acc}"/>
          <path d="M100 117 H200 L180 262 H120 Z" fill="${bodyFill}" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
          <rect x="120" y="262" width="60" height="32" rx="5" fill="${pal.acc}"/>
          <path d="M112 128 L124 128 L134 256 L126 256 Z" fill="#fff" opacity="0.58"/>
          <text x="150" y="186" text-anchor="middle" font-size="9.5" letter-spacing="2.4" fill="${pal.ink}" font-family="Onest, sans-serif" font-weight="500">${label}</text>`;
        break;
      case "spray":
        obj = `
          <rect x="106" y="168" width="88" height="124" rx="22" fill="${bodyFill}" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>
          <rect x="138" y="148" width="24" height="24" fill="${pal.acc}"/>
          <rect x="122" y="114" width="56" height="36" rx="7" fill="${pal.acc}"/>
          <rect x="112" y="124" width="14" height="8" rx="3" fill="${pal.acc}"/>
          <rect x="118" y="184" width="9" height="90" rx="4.5" fill="#fff" opacity="0.65"/>
          <text x="150" y="238" text-anchor="middle" font-size="9.5" letter-spacing="2.4" fill="${pal.ink}" font-family="Onest, sans-serif" font-weight="500">${label}</text>`;
        break;
      case "dropper":
        obj = `
          <rect x="136" y="96" width="28" height="74" rx="14" fill="${pal.acc}"/>
          <rect x="128" y="166" width="44" height="20" rx="3" fill="${pal.acc}" opacity="0.88"/>
          <rect x="106" y="186" width="88" height="106" rx="16" fill="${bodyFill}" stroke="rgba(255,255,255,0.75)" stroke-width="1"/>
          <rect x="117" y="198" width="8" height="82" rx="4" fill="#fff" opacity="0.7"/>
          <text x="150" y="244" text-anchor="middle" font-size="9.5" letter-spacing="2.4" fill="${pal.ink}" font-family="Onest, sans-serif" font-weight="500">${label}</text>`;
        break;
      default:
        obj = `
          <rect x="124" y="98" width="52" height="42" rx="7" fill="${pal.acc}"/>
          <rect x="132" y="138" width="36" height="26" fill="${bodyFill}" opacity="0.92"/>
          <rect x="100" y="160" width="100" height="132" rx="30" fill="${bodyFill}" stroke="rgba(255,255,255,0.7)" stroke-width="1"/>
          <rect x="112" y="178" width="9" height="96" rx="4.5" fill="#fff" opacity="0.68"/>
          <text x="150" y="232" text-anchor="middle" font-size="9.5" letter-spacing="2.4" fill="${pal.ink}" font-family="Onest, sans-serif" font-weight="500">${label}</text>`;
    }

    return `
      <svg viewBox="0 0 300 360" class="product-svg" role="img" aria-label="${label}" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="${uid}-sh" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#2d2a26" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#2d2a26" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${uid}-body" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
            <stop offset="45%" stop-color="${pal.body}" stop-opacity="0.96"/>
            <stop offset="100%" stop-color="${pal.glass}" stop-opacity="0.52"/>
          </linearGradient>
        </defs>
        <rect width="300" height="360" fill="#faf7f2"/>
        ${bg}
        <g transform="translate(${shift * 5} 0)">
          <ellipse cx="152" cy="295" rx="72" ry="8.5" fill="url(#${uid}-sh)"/>
          ${obj}
        </g>
      </svg>`;
  }

  window.Skincare = {
    catalog,
    catalogDate,
    byId,
    categoryLabel,
    categoryTime,
    skinLabel,
    goalLabel,
    budgetLimit,
    rub,
    formatDate,
    buildSlots,
    reasonFor,
    selectedProducts,
    savings,
    encodeShare,
    decodeShare,
    slotsFromShare,
    renderProductSVG,
  };
})();
