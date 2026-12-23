/* ==========================================================================
   MaaşAkışı v2 — Tasarım Fazı B: GPU Dostu Canlı Atmosfer Motoru
   Tek <canvas> (DPR <= 1.5) · visibilitychange uyku · reduced-motion uyumlu
   6 İmza Sahne: Kuzey Masalı, Gece Kadifesi, Sıcak Şömine, Obsidyen Altın,
   Kış Masalı ve Sade Kağıt (statik mikro doku)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const MAX_DPR = 1.5;

  let layerEl = null;
  let canvasEl = null;
  let ctx = null;
  let paperPattern = null;

  let vw = 0;
  let vh = 0;
  let dpr = 1;

  let rafId = null;
  let isRunning = false;
  let simTime = 0;
  let lastTs = 0;
  let resizeTimer = null;

  let config = {
    themeId: 'light',
    mode: 'light',
    fxIntensity: 'calm',
    glassDepth: 'balanced',
    budgetPulseLight: false,
    healthLevel: 'off',
  };

  let reducedMotionQuery = null;
  let prefersReducedMotion = false;
  let listenersBound = false;

  // Deterministik küçük tohum üreteci (yeniden çizimlerde sıçrama olmaz)
  function seededRand(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function next() {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  // Sabit düşük yoğunluklu parçacık havuzları (bellek tahsisi yok)
  const northStars = (function () {
    const rnd = seededRand(101);
    const arr = [];
    for (let i = 0; i < 16; i++) {
      arr.push({
        x: rnd(),
        y: rnd() * 0.62,
        r: 0.7 + rnd() * 1.15,
        phase: rnd() * Math.PI * 2,
        speed: 0.45 + rnd() * 0.8,
        alpha: 0.25 + rnd() * 0.45,
      });
    }
    return arr;
  })();

  const fireplaceEmbers = (function () {
    const rnd = seededRand(202);
    const arr = [];
    for (let i = 0; i < 14; i++) {
      arr.push({
        x: 0.08 + rnd() * 0.84,
        progress: rnd(),
        speed: 0.032 + rnd() * 0.038,
        size: 1.0 + rnd() * 1.65,
        drift: 0.014 + rnd() * 0.025,
        phase: rnd() * Math.PI * 2,
      });
    }
    return arr;
  })();

  const winterBokeh = (function () {
    const rnd = seededRand(303);
    const arr = [];
    for (let i = 0; i < 14; i++) {
      arr.push({
        x: rnd(),
        y: rnd(),
        r: 10 + rnd() * 26,
        speedY: 0.008 + rnd() * 0.014,
        driftX: 0.005 + rnd() * 0.012,
        phase: rnd() * Math.PI * 2,
        alpha: 0.08 + rnd() * 0.14,
      });
    }
    return arr;
  })();

  function ensureLayerDom() {
    if (layerEl && canvasEl && document.body && document.body.contains(layerEl)) {
      return true;
    }
    if (!document.body) return false;

    layerEl = document.getElementById('atmosphere-layer');
    if (!layerEl) {
      layerEl = document.createElement('div');
      layerEl.id = 'atmosphere-layer';
      layerEl.className = 'atmosphere-layer';
      layerEl.setAttribute('aria-hidden', 'true');
      document.body.prepend(layerEl);
    }

    if (!layerEl.querySelector('.atmosphere-ambient')) {
      const amb = document.createElement('div');
      amb.className = 'atmosphere-ambient';
      layerEl.appendChild(amb);
    }

    canvasEl = layerEl.querySelector('#atmosphere-canvas');
    if (!canvasEl) {
      canvasEl = document.createElement('canvas');
      canvasEl.id = 'atmosphere-canvas';
      canvasEl.className = 'atmosphere-canvas';
      canvasEl.setAttribute('aria-hidden', 'true');
      layerEl.appendChild(canvasEl);
    }

    if (!layerEl.querySelector('.atmosphere-pulse-glow')) {
      const pulse = document.createElement('div');
      pulse.className = 'atmosphere-pulse-glow';
      layerEl.appendChild(pulse);
    }

    try {
      ctx = canvasEl.getContext('2d', { alpha: true });
    } catch (e) {
      ctx = null;
    }

    return Boolean(ctx);
  }

  function resizeCanvas() {
    if (!canvasEl || !ctx) return;
    vw = Math.max(1, Math.round(global.innerWidth || document.documentElement.clientWidth || 1280));
    vh = Math.max(1, Math.round(global.innerHeight || document.documentElement.clientHeight || 720));
    dpr = Math.min(global.devicePixelRatio || 1, MAX_DPR);

    canvasEl.width = Math.max(1, Math.round(vw * dpr));
    canvasEl.height = Math.max(1, Math.round(vh * dpr));
    canvasEl.style.width = vw + 'px';
    canvasEl.style.height = vh + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function buildPaperPattern() {
    if (paperPattern || !ctx) return paperPattern;
    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;

    const rnd = seededRand(909);
    // Çok ince sıcak porselen/kağıt mikro dokusu
    for (let i = 0; i < 420; i++) {
      const x = Math.floor(rnd() * 128);
      const y = Math.floor(rnd() * 128);
      const dark = rnd() > 0.45;
      tctx.fillStyle = dark ? 'rgba(120, 108, 92, 0.032)' : 'rgba(255, 255, 255, 0.05)';
      tctx.fillRect(x, y, 1, 1);
    }
    paperPattern = ctx.createPattern(tile, 'repeat');
    return paperPattern;
  }

  function getMotionParams() {
    if (config.fxIntensity === 'vivid') {
      return { speed: 1.0, alphaScale: 1.0, starLimit: 16, emberLimit: 14, bokehLimit: 14 };
    }
    return { speed: 0.55, alphaScale: 0.72, starLimit: 11, emberLimit: 9, bokehLimit: 9 };
  }

  function shouldAnimate() {
    return (
      !document.hidden &&
      !prefersReducedMotion &&
      config.fxIntensity !== 'static' &&
      config.themeId !== 'light'
    );
  }

  // 1. Kuzey Masalı: Zümrüt–camgöbeği aurora şeritleri & silik yıldızlar
  function drawNorthScene(t, p) {
    const a = p.alphaScale;
    const ribbons = [
      { yBase: vh * 0.2, amp: 34, freq: 2.1, phase: t * 0.22, h: vh * 0.28, c1: `rgba(45, 212, 191, ${0.14 * a})`, c2: `rgba(14, 165, 233, ${0.06 * a})` },
      { yBase: vh * 0.3, amp: 28, freq: 1.7, phase: -t * 0.18 + 1.4, h: vh * 0.24, c1: `rgba(56, 189, 248, ${0.12 * a})`, c2: `rgba(16, 185, 129, ${0.05 * a})` },
    ];

    ribbons.forEach((rb) => {
      const grad = ctx.createLinearGradient(0, rb.yBase - rb.h * 0.5, 0, rb.yBase + rb.h * 0.9);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.35, rb.c1);
      grad.addColorStop(0.7, rb.c2);
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.beginPath();
      const steps = 18;
      ctx.moveTo(0, rb.yBase - rb.h * 0.45);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * vw;
        const y = rb.yBase + Math.sin(u * Math.PI * rb.freq + rb.phase) * rb.amp;
        ctx.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i--) {
        const u = i / steps;
        const x = u * vw;
        const y =
          rb.yBase +
          rb.h * 0.72 +
          Math.sin(u * Math.PI * rb.freq + rb.phase + 0.8) * (rb.amp * 0.75);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    });

    const count = Math.min(northStars.length, p.starLimit);
    for (let i = 0; i < count; i++) {
      const s = northStars[i];
      const twinkle = 0.45 + 0.55 * Math.sin(t * s.speed + s.phase);
      ctx.beginPath();
      ctx.arc(s.x * vw, s.y * vh, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(226, 245, 255, ${(s.alpha * twinkle * a).toFixed(3)})`;
      ctx.fill();
    }
  }

  // 2. Gece Kadifesi: Mor / neon-lila / indigo ışık sisleri & ince mimari çizgiler
  function drawVelvetScene(t, p) {
    const a = p.alphaScale;
    const mists = [
      { cx: vw * (0.22 + Math.sin(t * 0.14) * 0.08), cy: vh * (0.2 + Math.cos(t * 0.11) * 0.06), r: Math.max(vw, vh) * 0.44, col: `rgba(168, 85, 247, ${0.14 * a})` },
      { cx: vw * (0.8 + Math.cos(t * 0.12) * 0.07), cy: vh * (0.34 + Math.sin(t * 0.16) * 0.06), r: Math.max(vw, vh) * 0.42, col: `rgba(99, 102, 241, ${0.13 * a})` },
      { cx: vw * (0.5 + Math.sin(t * 0.09 + 2) * 0.1), cy: vh * (0.82 + Math.cos(t * 0.1) * 0.05), r: Math.max(vw, vh) * 0.36, col: `rgba(192, 132, 252, ${0.09 * a})` },
    ];

    mists.forEach((m) => {
      const g = ctx.createRadialGradient(m.cx, m.cy, 0, m.cx, m.cy, m.r);
      g.addColorStop(0, m.col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, vw, vh);
    });

    // Çok düşük opaklıklı mimari ışık çizgileri
    ctx.save();
    ctx.lineWidth = 1;
    const lineAlpha = 0.042 * a;
    ctx.strokeStyle = `rgba(216, 180, 254, ${lineAlpha.toFixed(3)})`;
    const drift = Math.sin(t * 0.08) * 18;
    for (let i = -1; i < 4; i++) {
      const xStart = vw * (0.12 + i * 0.28) + drift;
      ctx.beginPath();
      ctx.moveTo(xStart, 0);
      ctx.lineTo(xStart - vh * 0.28, vh);
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(167, 139, 250, ${(lineAlpha * 0.8).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, vh * 0.24 - drift * 0.3);
    ctx.lineTo(vw, vh * 0.18 + drift * 0.3);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Sıcak Şömine: Alt kenardan nefes alan bakır–kehribar parıltı & ince altın kıvılcımlar
  function drawFireplaceScene(t, p) {
    const a = p.alphaScale;
    const breathe = 0.88 + 0.12 * Math.sin(t * 0.72);
    const gx = vw * (0.5 + Math.sin(t * 0.2) * 0.04);
    const gy = vh * 1.02;
    const gr = Math.max(vw * 0.62, vh * 0.56) * breathe;

    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    g.addColorStop(0, `rgba(251, 146, 60, ${(0.22 * a * breathe).toFixed(3)})`);
    g.addColorStop(0.38, `rgba(217, 119, 6, ${(0.11 * a).toFixed(3)})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, vh);

    const count = Math.min(fireplaceEmbers.length, p.emberLimit);
    for (let i = 0; i < count; i++) {
      const e = fireplaceEmbers[i];
      const prog = (e.progress + t * e.speed) % 1;
      const x = e.x * vw + Math.sin(prog * Math.PI * 3 + e.phase) * (e.drift * vw);
      const y = vh * (1.02 - prog * 0.86);
      const fade = Math.sin(prog * Math.PI);
      const alpha = fade * fade * 0.58 * a;
      if (alpha <= 0.01) continue;

      ctx.beginPath();
      ctx.arc(x, y, e.size * (0.65 + (1 - prog) * 0.45), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(253, 224, 71, ${alpha.toFixed(3)})`;
      ctx.fill();
    }
  }

  // 4. Obsidyen Altın: Mat kömür siyahında yavaş kayan metalik altın yansıma & keskin çizgiler
  function drawObsidianGoldScene(t, p) {
    const a = p.alphaScale;
    const sweepPos = ((t * 0.032) % 1.8) - 0.4; // -0.4 -> 1.4 arası sakin kayma
    const cx = sweepPos * vw;
    const sheenW = Math.max(220, vw * 0.34);

    const grad = ctx.createLinearGradient(cx - sheenW, 0, cx + sheenW, vh * 0.85);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.45, `rgba(234, 179, 8, ${(0.035 * a).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(253, 224, 71, ${(0.075 * a).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(202, 138, 4, ${(0.035 * a).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);

    // İnce metalik hairline yüzey çizgileri
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(234, 179, 8, ${(0.065 * a).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, vh * 0.16);
    ctx.lineTo(vw, vh * 0.08);
    ctx.stroke();

    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.045 * a).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(vw * 0.72, 0);
    ctx.lineTo(vw * 0.48, vh);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Kış Masalı: Serin gümüş–buz mavisi ışıklar & seyrek yumuşak kar bokehleri
  function drawWinterScene(t, p) {
    const a = p.alphaScale;
    const sweep = ctx.createRadialGradient(
      vw * (0.2 + Math.sin(t * 0.11) * 0.1),
      vh * 0.14,
      0,
      vw * 0.25,
      vh * 0.18,
      Math.max(vw, vh) * 0.55
    );
    sweep.addColorStop(0, `rgba(255, 255, 255, ${(0.42 * a).toFixed(3)})`);
    sweep.addColorStop(0.55, `rgba(186, 230, 253, ${(0.18 * a).toFixed(3)})`);
    sweep.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sweep;
    ctx.fillRect(0, 0, vw, vh);

    const count = Math.min(winterBokeh.length, p.bokehLimit);
    for (let i = 0; i < count; i++) {
      const b = winterBokeh[i];
      const yNorm = (b.y + t * b.speedY) % 1.18 - 0.09;
      const xNorm = b.x + Math.sin(t * 0.26 + b.phase) * b.driftX;
      const bx = xNorm * vw;
      const by = yNorm * vh;

      const bg = ctx.createRadialGradient(bx, by, 0, bx, by, b.r);
      bg.addColorStop(0, `rgba(255, 255, 255, ${(b.alpha * 1.45 * a).toFixed(3)})`);
      bg.addColorStop(0.65, `rgba(186, 230, 253, ${(b.alpha * 0.72 * a).toFixed(3)})`);
      bg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 6. Sade Kağıt: Statik sıcak gün ışığı gradyanı + mikro kağıt dokusu (sıfır hareket)
  function drawPaperScene() {
    const daylight = ctx.createRadialGradient(vw * 0.88, vh * 0.04, 0, vw * 0.82, vh * 0.08, Math.max(vw, vh) * 0.65);
    daylight.addColorStop(0, 'rgba(254, 243, 199, 0.26)');
    daylight.addColorStop(0.55, 'rgba(245, 236, 219, 0.08)');
    daylight.addColorStop(1, 'rgba(245, 241, 232, 0)');
    ctx.fillStyle = daylight;
    ctx.fillRect(0, 0, vw, vh);

    const pat = buildPaperPattern();
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  function drawFrame(t) {
    if (!ctx || vw <= 0 || vh <= 0) return;
    ctx.clearRect(0, 0, vw, vh);
    const p = getMotionParams();

    switch (config.themeId) {
      case 'xmas_north':
        drawNorthScene(t, p);
        break;
      case 'velvet_night':
        drawVelvetScene(t, p);
        break;
      case 'xmas_fireplace':
        drawFireplaceScene(t, p);
        break;
      case 'obsidian_gold':
        drawObsidianGoldScene(t, p);
        break;
      case 'xmas_winter':
        drawWinterScene(t, p);
        break;
      case 'light':
      default:
        drawPaperScene();
        break;
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    isRunning = false;
    lastTs = 0;
  }

  function tick(ts) {
    if (!shouldAnimate()) {
      stopLoop();
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min((ts - lastTs) / 1000, 0.1);
    lastTs = ts;
    const p = getMotionParams();
    simTime += dt * p.speed;
    drawFrame(simTime);
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (isRunning || !shouldAnimate()) return;
    isRunning = true;
    lastTs = 0;
    rafId = requestAnimationFrame(tick);
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else if (shouldAnimate()) {
      startLoop();
    } else {
      drawFrame(simTime);
    }
  }

  function onResize() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeCanvas();
      drawFrame(simTime);
    }, 120);
  }

  function onReducedMotionChange(e) {
    prefersReducedMotion = Boolean(e && e.matches);
    if (shouldAnimate()) {
      startLoop();
    } else {
      stopLoop();
      drawFrame(simTime);
    }
  }

  function bindGlobalListeners() {
    if (listenersBound) return;
    listenersBound = true;

    if (typeof global.matchMedia === 'function') {
      reducedMotionQuery = global.matchMedia('(prefers-reduced-motion: reduce)');
      prefersReducedMotion = Boolean(reducedMotionQuery.matches);
      if (typeof reducedMotionQuery.addEventListener === 'function') {
        reducedMotionQuery.addEventListener('change', onReducedMotionChange);
      } else if (typeof reducedMotionQuery.addListener === 'function') {
        reducedMotionQuery.addListener(onReducedMotionChange);
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    global.addEventListener('resize', onResize, { passive: true });
  }

  function sync(nextOpts) {
    const opts = nextOpts && typeof nextOpts === 'object' ? nextOpts : {};
    const validThemeId =
      App.Defaults && App.Defaults.resolveThemeId
        ? App.Defaults.resolveThemeId(opts.themeId || config.themeId)
        : opts.themeId || config.themeId;

    config = {
      themeId: validThemeId,
      mode: opts.mode === 'dark' ? 'dark' : 'light',
      fxIntensity: ['vivid', 'calm', 'static'].includes(opts.fxIntensity) ? opts.fxIntensity : 'calm',
      glassDepth: ['matte', 'balanced', 'crystal'].includes(opts.glassDepth) ? opts.glassDepth : 'balanced',
      budgetPulseLight: Boolean(opts.budgetPulseLight),
      healthLevel: opts.budgetPulseLight
        ? ['good', 'warning', 'danger'].includes(opts.healthLevel)
          ? opts.healthLevel
          : 'neutral'
        : 'off',
    };

    const root = document.documentElement;
    root.setAttribute('data-theme', config.mode);
    root.setAttribute('data-theme-id', config.themeId);
    root.setAttribute('data-fx-intensity', config.fxIntensity);
    root.setAttribute('data-reduce-motion', config.fxIntensity === 'static' ? 'true' : 'false');
    root.setAttribute('data-glass-depth', config.glassDepth);
    root.setAttribute('data-budget-pulse', config.healthLevel);

    bindGlobalListeners();
    if (!ensureLayerDom()) return;

    if (vw === 0 || vh === 0) {
      resizeCanvas();
    }

    // Statik kareyi hemen çiz (geçiş anında boş kare olmasın)
    drawFrame(shouldAnimate() ? simTime : 0.6);

    if (shouldAnimate()) {
      startLoop();
    } else {
      stopLoop();
    }
  }

  function getStatus() {
    return {
      themeId: config.themeId,
      mode: config.mode,
      fxIntensity: config.fxIntensity,
      glassDepth: config.glassDepth,
      budgetPulseLight: config.budgetPulseLight,
      healthLevel: config.healthLevel,
      dpr,
      width: vw,
      height: vh,
      isRunning,
      reducedMotion: prefersReducedMotion,
    };
  }

  function destroy() {
    stopLoop();
    if (resizeTimer) {
      clearTimeout(resizeTimer);
      resizeTimer = null;
    }
    if (listenersBound) {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      global.removeEventListener('resize', onResize);
      if (reducedMotionQuery) {
        if (typeof reducedMotionQuery.removeEventListener === 'function') {
          reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
        } else if (typeof reducedMotionQuery.removeListener === 'function') {
          reducedMotionQuery.removeListener(onReducedMotionChange);
        }
      }
      listenersBound = false;
    }
  }

  App.AtmosphereEngine = {
    sync,
    getStatus,
    destroy,
  };
})(window);
