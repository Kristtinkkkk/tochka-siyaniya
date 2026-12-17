/* ==========================================================================
   Точка Сияния — Основная логика интерфейса, анимаций, квиза и результатов
   ========================================================================== */

(function () {
  "use strict";

  const S = window.Skincare;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 1. Subtle Ambient Cursor Rose Glow ---------- */
  function initCursorGlow() {
    if (reduced || window.matchMedia("(hover: none)").matches) return;
    const glow = document.getElementById("cursor-glow");
    if (!glow) return;
    let x = -500;
    let y = -500;
    let tx = -500;
    let ty = -500;
    let active = false;

    window.addEventListener(
      "pointermove",
      (e) => {
        tx = e.clientX - 180;
        ty = e.clientY - 180;
        if (!active) {
          active = true;
          glow.classList.add("is-active");
        }
      },
      { passive: true }
    );

    document.addEventListener("pointerleave", () => {
      active = false;
      glow.classList.remove("is-active");
    });

    function loop() {
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      glow.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  /* ---------- 2. Scroll Progress, Nav & Hero Choreography ---------- */
  function initScrollChoreography() {
    const progressEl = document.getElementById("scroll-progress");
    const navEl = document.getElementById("site-nav");
    const heroEl = document.getElementById("top");
    const firstEl = document.getElementById("hero-first");
    const secondEl = document.getElementById("hero-second");
    const cueEl = document.getElementById("scroll-cue");

    const navLinks = Array.from(document.querySelectorAll(".nav-link[data-section]"));
    const sections = navLinks.map((a) => document.getElementById(a.dataset.section)).filter(Boolean);

    function onScroll() {
      const y = window.scrollY || 0;
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (progressEl) {
        progressEl.style.transform = `scaleX(${Math.min(1, y / docHeight)})`;
      }
      if (navEl) {
        navEl.classList.toggle("is-scrolled", y > 40);
      }

      if (heroEl && !reduced) {
        const rect = heroEl.getBoundingClientRect();
        const maxScroll = Math.max(1, heroEl.offsetHeight - window.innerHeight);
        const p = Math.min(1, Math.max(0, -rect.top / maxScroll));

        if (firstEl) {
          const fadeOut = Math.min(1, p / 0.38);
          firstEl.style.opacity = String(Math.max(0, 1 - fadeOut));
          firstEl.style.transform = `translate3d(0, ${(-70 * fadeOut).toFixed(1)}px, 0)`;
          firstEl.style.pointerEvents = fadeOut > 0.7 ? "none" : "auto";
        }
        if (secondEl) {
          const fadeIn = Math.min(1, Math.max(0, (p - 0.44) / 0.28));
          secondEl.style.opacity = String(fadeIn);
          secondEl.style.transform = `translate3d(0, ${(48 * (1 - fadeIn)).toFixed(1)}px, 0)`;
        }
        if (cueEl) {
          cueEl.style.opacity = String(Math.max(0, 1 - p * 4.5));
        }
      }

      // Активный пункт навигации
      let currentId = "";
      for (const sec of sections) {
        const r = sec.getBoundingClientRect();
        if (r.top <= window.innerHeight * 0.42 && r.bottom > 100) {
          currentId = sec.id;
        }
      }
      navLinks.forEach((a) => a.classList.toggle("is-active", a.dataset.section === currentId));
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- 3. Scroll Reveal Observer ---------- */
  function initReveals(root = document) {
    const items = root.querySelectorAll(".reveal:not(.is-visible)");
    if (!items.length) return;

    if (reduced || !("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = Number(entry.target.dataset.delay || 0);
            entry.target.style.transitionDelay = `${delay * 90}ms`;
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    items.forEach((el) => io.observe(el));
  }

  /* ---------- 4. Problem Section: Chaos → Order Particles ---------- */
  function initProblemSection() {
    const section = document.getElementById("problem");
    const card = document.getElementById("chaos-card");
    const badge = document.getElementById("chaos-badge");
    const canvas = document.getElementById("particles-canvas");
    if (!section || !card || !canvas) return;

    const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    if (badge) {
      badge.textContent = isTouch ? "Коснитесь, чтобы рассыпать" : "Наведите, чтобы рассыпать";
    }

    const particles = window.initParticles ? window.initParticles(canvas, "Сияние") : null;
    let active = false;

    function setState(val) {
      active = val;
      card.classList.toggle("is-active", active);
      card.setAttribute("aria-pressed", String(active));
      section.classList.toggle("is-order-lit", active);
      if (particles) particles.setActive(active);
      if (badge) {
        badge.textContent = active
          ? "Из хаоса — в одно слово"
          : isTouch
            ? "Коснитесь, чтобы рассыпать"
            : "Наведите, чтобы рассыпать";
      }
    }

    card.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") setState(true);
    });
    card.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") setState(false);
    });
    card.addEventListener("click", (e) => {
      if (e.pointerType === "mouse") setState(true);
      else setState(!active);
    });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setState(!active);
      }
    });
    card.addEventListener("blur", () => setState(false));
  }

  /* ---------- 5. Interactive 4-Step Quiz ---------- */
  const QUESTIONS = [
    {
      key: "skin",
      eyebrow: "Тип кожи",
      q: "Какая у вас кожа в обычный день?",
      multi: false,
      options: [
        { value: "dry", title: "Сухая", hint: "стянутость, шелушения, к вечеру тянет" },
        { value: "oily", title: "Жирная", hint: "блеск по всему лицу, расширенные поры" },
        { value: "combo", title: "Комбинированная", hint: "T-зона блестит, щёки нормальные или сухие" },
        { value: "normal", title: "Нормальная", hint: "без выраженных проблем, иногда капризы" },
      ],
    },
    {
      key: "sensitive",
      eyebrow: "Чувствительность",
      q: "Бывает, что кожа реагирует на уход?",
      multi: false,
      options: [
        { value: "yes", title: "Да, часто", hint: "краснеет, щиплет от новых средств" },
        { value: "sometimes", title: "Иногда", hint: "реагирует на кислоты, спирт, отдушки" },
        { value: "no", title: "Нет", hint: "переносит почти всё" },
      ],
    },
    {
      key: "goals",
      eyebrow: "Цели",
      q: "Чего вы хотите от ухода? Выберите до трёх.",
      multi: true,
      options: [
        { value: "hydration", title: "Увлажнение", hint: "вернуть комфорт и упругость" },
        { value: "glow", title: "Сияние", hint: "ровный тон, свежий вид" },
        { value: "antiage", title: "Анти-эйдж", hint: "мелкие линии, потеря плотности" },
        { value: "calm", title: "Спокойствие", hint: "убрать покраснения и раздражение" },
        { value: "clarity", title: "Чистые поры", hint: "меньше высыпаний и блеска" },
      ],
    },
    {
      key: "budget",
      eyebrow: "Бюджет",
      q: "На какой набор вы рассчитываете?",
      multi: false,
      options: [
        { value: "mass", title: "До 6 500 ₽", hint: "аптечные и базовые бренды" },
        { value: "mid", title: "До 16 000 ₽", hint: "миддл-сегмент, проверенная классика" },
        { value: "premium", title: "Без ограничений", hint: "премиум до 48 000 ₽ за набор" },
      ],
    },
  ];

  function initQuiz(onComplete) {
    const section = document.getElementById("quiz");
    const stepLabel = document.getElementById("quiz-step-label");
    const backBtn = document.getElementById("quiz-back");
    const dotsEl = document.getElementById("quiz-dots");
    const stageEl = document.getElementById("quiz-stage");
    const fillEl = document.getElementById("quiz-progress-fill");
    if (!section || !stageEl) return;

    let step = 0;
    let done = false;
    let ans = {};
    let autoTimer = null;

    function answeredCount() {
      return [ans.skin, ans.sensitive, ans.goals && ans.goals.length ? ans.goals : null, ans.budget].filter(Boolean).length;
    }

    function updateTint() {
      const pct = answeredCount() * 5.5;
      section.style.backgroundColor = `color-mix(in srgb, #e3a8b8 ${pct}%, #faf7f2)`;
    }

    function renderDots() {
      if (!dotsEl) return;
      dotsEl.innerHTML = QUESTIONS.map((q, i) => {
        const isDone = i < step || done;
        const isCurrent = !done && i === step;
        return `<button type="button" class="quiz-dot ${isDone ? "is-done" : ""} ${isCurrent ? "is-current" : ""}" data-jump="${i}" aria-label="Шаг ${i + 1}: ${q.eyebrow}" ${i > step && !done ? "disabled" : ""}></button>`;
      }).join("");

      dotsEl.querySelectorAll("button[data-jump]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.jump);
          if (idx < step || done) {
            done = false;
            transitionTo(idx, -1);
          }
        });
      });
    }

    function transitionTo(nextStep, dir) {
      clearTimeout(autoTimer);
      stageEl.classList.add(dir >= 0 ? "is-leaving-next" : "is-leaving-prev");
      setTimeout(() => {
        step = nextStep;
        render();
        stageEl.classList.remove("is-leaving-next", "is-leaving-prev");
      }, reduced ? 0 : 210);
    }

    function render() {
      updateTint();
      renderDots();

      const progress = done ? 1 : step / QUESTIONS.length;
      if (fillEl) fillEl.style.transform = `scaleX(${progress})`;

      if (done) {
        if (stepLabel) stepLabel.innerHTML = `<span class="mono">04</span> / 04 · Готово`;
        if (backBtn) backBtn.hidden = true;
        stageEl.innerHTML = `
          <div>
            <h2 class="display-md">Ритуал собран.</h2>
            <p class="hero-sub" style="margin-top:1rem;">Ответы учтены. Прокрутите ниже — персональная подборка уже готова, цены и экономия рассчитаны.</p>
            <div class="quiz-footer-actions">
              <a href="#results" class="btn-solid">К результатам ↓</a>
              <button type="button" id="quiz-restart" class="focus-ring link-u" style="font-size:0.9rem;color:var(--ink-soft);">Пройти заново</button>
            </div>
          </div>
          <div></div>
        `;
        document.getElementById("quiz-restart")?.addEventListener("click", () => {
          done = false;
          ans = {};
          transitionTo(0, -1);
        });
        return;
      }

      const q = QUESTIONS[step];
      if (stepLabel) {
        stepLabel.innerHTML = `<span class="mono">${String(step + 1).padStart(2, "0")}</span> / 04 · ${q.eyebrow}`;
      }
      if (backBtn) backBtn.hidden = step === 0;

      const isSelected = (val) => {
        if (q.multi) return (ans.goals || []).includes(val);
        return ans[q.key] === val;
      };

      const optionsHtml = q.options
        .map((o, idx) => {
          const on = isSelected(o.value);
          return `
            <li>
              <button type="button" class="quiz-opt focus-ring ${on ? "is-selected" : ""}" data-value="${o.value}" aria-pressed="${on}">
                <span class="mono quiz-opt-num">${String(idx + 1).padStart(2, "0")}</span>
                <span>
                  <span class="quiz-opt-title">${o.title}</span>
                  <span class="quiz-opt-hint">${o.hint}</span>
                </span>
                <span class="quiz-indicator ${q.multi ? "is-multi" : ""}" aria-hidden="true"></span>
              </button>
            </li>
          `;
        })
        .join("");

      const multiNextHtml = q.multi
        ? `
          <div class="quiz-footer-actions">
            <button type="button" id="quiz-next" class="btn-solid" ${(ans.goals && ans.goals.length) ? "" : "disabled"}>
              Далее
              <svg width="16" height="9" viewBox="0 0 18 10" fill="none" aria-hidden="true">
                <path d="M1 5h16M13 1l4 4-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
            <span class="hero-meta">Выбрано: <span class="mono">${(ans.goals || []).length}</span> из 3</span>
          </div>`
        : "";

      stageEl.innerHTML = `
        <h2 class="display-md">${q.q}</h2>
        <div>
          <ul class="quiz-options">${optionsHtml}</ul>
          ${multiNextHtml}
        </div>
      `;

      stageEl.querySelectorAll(".quiz-opt").forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = btn.dataset.value;
          if (q.multi) {
            const cur = ans.goals || [];
            if (cur.includes(val)) ans.goals = cur.filter((x) => x !== val);
            else if (cur.length >= 3) ans.goals = [...cur.slice(1), val];
            else ans.goals = [...cur, val];
            render();
          } else {
            ans[q.key] = val;
            render();
            clearTimeout(autoTimer);
            autoTimer = setTimeout(() => {
              if (step < QUESTIONS.length - 1) {
                transitionTo(step + 1, 1);
              } else {
                done = true;
                render();
                onComplete({ ...ans });
              }
            }, 340);
          }
        });
      });

      document.getElementById("quiz-next")?.addEventListener("click", () => {
        if (ans.goals && ans.goals.length) transitionTo(step + 1, 1);
      });
    }

    backBtn?.addEventListener("click", () => {
      if (step > 0) transitionTo(step - 1, -1);
    });

    render();
  }

  /* ---------- 6. Results & Calculator ---------- */
  const CARD_STYLES = [
    { ratio: "4 / 5", radius: "999px 999px 6px 6px" },
    { ratio: "1 / 1", radius: "6px 6px 136px 6px" },
    { ratio: "3 / 4", radius: "6px" },
    { ratio: "5 / 4", radius: "92px 6px 92px 6px" },
    { ratio: "4 / 5", radius: "999px 999px 6px 6px" },
  ];

  let animatedTotalCurrent = 0;

  function animateNumber(el, targetValue) {
    if (!el) return;
    const start = animatedTotalCurrent;
    if (reduced || start === targetValue) {
      animatedTotalCurrent = targetValue;
      el.textContent = S.rub(targetValue);
      return;
    }
    const t0 = performance.now();
    function tick(now) {
      const k = Math.min(1, (now - t0) / 460);
      const e = 1 - Math.pow(1 - k, 3);
      const val = start + (targetValue - start) * e;
      el.textContent = S.rub(val);
      if (k < 1) requestAnimationFrame(tick);
      else animatedTotalCurrent = targetValue;
    }
    requestAnimationFrame(tick);
  }

  function createResultsController() {
    const section = document.getElementById("results");
    if (!section) return { show() {} };

    let currentAnswers = null;
    let currentSlots = [];
    let saveOpen = false;

    function getShareUrls() {
      const chosen = S.selectedProducts(currentSlots);
      const code = S.encodeShare({
        a: currentAnswers,
        p: chosen.map((p) => p.id),
        d: S.catalogDate,
      });
      const base = window.location.href.split("?")[0].split("#")[0];
      const dir = base.endsWith(".html") ? base.slice(0, base.lastIndexOf("/") + 1) : base.endsWith("/") ? base : base + "/";
      return {
        code,
        shareLink: `${base}?r=${code}#results`,
        receiptLink: `${dir}receipt.html?r=${code}`,
      };
    }

    function render() {
      if (!currentAnswers) return;
      section.hidden = false;

      const chosen = S.selectedProducts(currentSlots);
      const calc = S.savings(currentSlots);
      const limit = S.budgetLimit[currentAnswers.budget] || 16000;

      // Заголовок
      const countWord = chosen.length === 1 ? "средство" : chosen.length < 5 ? "средства" : "средств";
      document.getElementById("results-title").innerHTML = `${chosen.length} ${countWord} вместо&nbsp;целой полки.`;

      const sensText = currentAnswers.sensitive !== "no" ? ", чувствительная" : "";
      document.getElementById("results-summary").innerHTML = `
        Кожа: ${S.skinLabel[currentAnswers.skin]}${sensText}.
        Цели: ${currentAnswers.goals.map((g) => S.goalLabel[g]).join(", ")}.
        Набор уложен в <span class="mono">${S.rub(limit)}</span>.
      `;

      // Утро / Вечер таймлайн
      const activeCats = currentSlots.filter((s) => s.included && s.candidates[s.index]).map((s) => s.category);
      const morningSteps = activeCats.map((c) => S.categoryLabel[c]);
      const eveningSteps = activeCats.filter((c) => c !== "spf").map((c) => S.categoryLabel[c]);

      const formatChain = (arr) =>
        arr.length
          ? arr.map((t) => `<span class="routine-chip">${t}</span>`).join('<span class="routine-arrow">→</span>')
          : `<span class="routine-chip">Добавьте средства в набор</span>`;

      document.getElementById("routine-morning").innerHTML = formatChain(morningSteps);
      document.getElementById("routine-evening").innerHTML = formatChain(eveningSteps);

      // Список продуктов
      const listEl = document.getElementById("results-list");
      listEl.innerHTML = currentSlots
        .map((slot, ci) => {
          const p = slot.candidates[slot.index];
          if (!p) return "";
          const style = CARD_STYLES[ci % CARD_STYLES.length];
          const unitVal = parseFloat(p.volume) || 1;
          const unitSuffix = p.volume.replace(/[\d\s.,]+/, "") || "мл";
          const basisLabel =
            p.priceBasis === "goldapple"
              ? "Золотое Яблоко"
              : p.priceBasis === "receipt"
                ? "цена по чеку"
                : "цена-ориентир";
          const storeLink = p.url
            ? `<a href="${p.url}" target="_blank" rel="noopener noreferrer" class="focus-ring link-u" style="color:var(--rose-deep);font-weight:500;">Смотреть в Золотом Яблоке ↗</a>`
            : "";

          return `
            <article class="product-row layout-${ci % 4} ${slot.included ? "" : "is-excluded"}">
              <div class="product-media reveal" style="aspect-ratio:${style.ratio};border-radius:${style.radius};">
                ${S.renderProductSVG(p.id, p.form, p.brand)}
              </div>
              <div class="product-info reveal" data-delay="1">
                <p class="eyebrow">
                  <span class="mono">${String(ci + 1).padStart(2, "0")}</span> · ${S.categoryLabel[slot.category]} · ${S.categoryTime[slot.category]}
                </p>
                <p class="product-brand">${p.brand}</p>
                <h3 class="display-md">${p.name}</h3>
                <div class="product-price-bar">
                  <span class="mono product-price">${S.rub(p.price)}</span>
                  <span class="product-unit">${p.volume} · <span class="mono">${S.rub(p.price / unitVal)}</span>/${unitSuffix}</span>
                </div>
                <p class="product-note">${p.note}</p>
                <p class="product-reason">${S.reasonFor(p, currentAnswers)}</p>
                <div class="product-controls">
                  <span class="mono price-tag">${basisLabel}</span>
                  ${storeLink}
                  ${
                    slot.candidates.length > 1
                      ? `<button type="button" class="focus-ring link-u" data-cycle="${ci}">Другой вариант (${slot.index + 1}/${slot.candidates.length})</button>`
                      : ""
                  }
                  <button type="button" class="focus-ring link-u" style="color:var(--ink-soft);" data-toggle="${ci}">
                    ${slot.included ? "Убрать из набора" : "Вернуть в набор"}
                  </button>
                </div>
              </div>
            </article>
          `;
        })
        .join("");

      listEl.querySelectorAll("button[data-cycle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i = Number(btn.dataset.cycle);
          currentSlots[i].index = (currentSlots[i].index + 1) % currentSlots[i].candidates.length;
          render();
        });
      });

      listEl.querySelectorAll("button[data-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i = Number(btn.dataset.toggle);
          currentSlots[i].included = !currentSlots[i].included;
          render();
        });
      });

      // Калькулятор
      const totalBig = document.getElementById("calc-total-big");
      const totalSmall = document.getElementById("calc-total-small");
      animateNumber(totalBig, calc.total);
      if (totalSmall) totalSmall.textContent = S.rub(calc.total);

      const savingsEl = document.getElementById("calc-savings");
      if (savingsEl) {
        savingsEl.hidden = calc.saved <= 0;
        if (calc.saved > 0) {
          savingsEl.innerHTML = `Если взять самые дорогие подходящие варианты в тех же категориях, выйдет <span class="mono" style="color:var(--paper);">${S.rub(calc.priciest)}</span>. Ваш набор дешевле на <span class="mono" style="color:var(--rose);">${S.rub(calc.saved)}</span>.`;
        }
      }

      const rowsEl = document.getElementById("calc-rows");
      rowsEl.innerHTML =
        currentSlots
          .map((s) => {
            const p = s.candidates[s.index];
            if (!p) return "";
            return `
              <li class="${s.included ? "" : "is-excluded"}">
                <span><span style="color:var(--sand);">${p.brand}</span> — ${p.name}</span>
                <span class="mono">${S.rub(p.price)}</span>
              </li>`;
          })
          .join("") +
        `<li class="calc-sum-row">
          <span style="font-family:var(--font-display);font-size:1.45rem;font-weight:600;">Итого</span>
          <span class="mono" id="calc-total-small" style="font-size:1.22rem;">${S.rub(calc.total)}</span>
        </li>`;

      const dateEl = document.getElementById("catalog-date");
      if (dateEl) dateEl.textContent = S.formatDate(S.catalogDate);

      // Панель шаринга
      const sharePanel = document.getElementById("share-panel");
      if (sharePanel) {
        sharePanel.hidden = !saveOpen;
        if (saveOpen) {
          const { shareLink, receiptLink } = getShareUrls();
          const input = document.getElementById("share-link-input");
          const receiptA = document.getElementById("share-receipt-link");
          if (input) input.value = shareLink;
          if (receiptA) receiptA.href = receiptLink;
        }
      }

      initReveals(section);
    }

    document.getElementById("btn-save-result")?.addEventListener("click", () => {
      saveOpen = true;
      const { code } = getShareUrls();
      try {
        window.history.replaceState(null, "", `?r=${code}#results`);
      } catch {
        // file:// может ограничивать replaceState
      }
      render();
    });

    document.getElementById("btn-copy-link")?.addEventListener("click", async () => {
      const btn = document.getElementById("btn-copy-link");
      const input = document.getElementById("share-link-input");
      if (!input) return;
      try {
        await navigator.clipboard.writeText(input.value);
      } catch {
        input.select();
        document.execCommand("copy");
      }
      if (btn) {
        btn.textContent = "Скопировано";
        setTimeout(() => {
          btn.textContent = "Копировать";
        }, 1800);
      }
    });

    return {
      show(answers, slots, shouldScroll) {
        currentAnswers = answers;
        currentSlots = slots;
        saveOpen = false;
        render();
        if (shouldScroll) {
          setTimeout(() => {
            section.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
          }, 550);
        }
      },
    };
  }

  /* ---------- 7. Knowledge Base Accordion ---------- */
  function initKnowledgeAccordion() {
    const items = Array.from(document.querySelectorAll(".kb-item"));
    items.forEach((item) => {
      const btn = item.querySelector(".kb-trigger");
      btn?.addEventListener("click", () => {
        const willOpen = !item.classList.contains("is-open");
        items.forEach((other) => {
          other.classList.remove("is-open");
          other.querySelector(".kb-trigger")?.setAttribute("aria-expanded", "false");
        });
        if (willOpen) {
          item.classList.add("is-open");
          btn.setAttribute("aria-expanded", "true");
        }
      });
    });
  }

  /* ---------- Bootstrap ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    initCursorGlow();
    initScrollChoreography();
    initReveals();
    initProblemSection();
    initKnowledgeAccordion();

    const results = createResultsController();

    initQuiz((answers) => {
      const slots = S.buildSlots(answers);
      results.show(answers, slots, true);
    });

    // Восстановление подборки из ?r=...
    const r = new URLSearchParams(window.location.search).get("r");
    if (r) {
      const shared = S.decodeShare(r);
      if (shared) {
        results.show(shared.a, S.slotsFromShare(shared), false);
        setTimeout(() => {
          document.getElementById("results")?.scrollIntoView({ behavior: "auto" });
        }, 350);
      }
    }

    // Инициализация 3D-капли из прозрачного розового стекла
    const stage = document.getElementById("drop-stage");
    function mountDrop() {
      if (window.THREE && window.initDropScene && stage && !stage.dataset.mounted) {
        stage.dataset.mounted = "1";
        window.initDropScene(stage);
      }
    }
    if (window.THREE) {
      mountDrop();
    } else {
      window.addEventListener("three:ready", mountDrop, { once: true });
      // Если CDN недоступен в течение 3.5 сек — показываем изящную CSS-каплю
      setTimeout(() => {
        if (stage && !stage.dataset.mounted) stage.classList.add("webgl-fallback");
      }, 3500);
    }
  });
})();
