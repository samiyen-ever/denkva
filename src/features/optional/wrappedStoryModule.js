/* ==========================================================================
   MaaşAkışı - Faz 9: Wrapped Dönem Hikayesi & HTML5 Canvas PNG Kart İndirme
   Harici kütüphane olmadan 5 kartlık etkileşimli hikaye + gizli mod + PNG.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function collectStoryData(state) {
    const snap = App.Hub.getSnapshot();
    const history = Array.isArray(state.periodHistory) ? state.periodHistory : [];
    const isMulti = history.length >= 2;
    const isLiveOnly = history.length === 0;

    // Canlı dönem verisi (arşiv boşsa veya ek bağlam için)
    const liveIncome = snap.incomeTotals.receivedTry || snap.incomeTotals.totalTry || 0;
    const livePaid = snap.payments.paidTry || 0;
    const liveTotalExp = App.Store.getTotalExpensesTry();
    const liveTopCat = snap.breakdown.categoryFlows[0] || null;

    let livePlanned = 0;
    let liveKeyfi = 0;
    let liveEssential = 0;
    (state.expenses || []).forEach((e) => {
      const a = Number(e.amountTry) || 0;
      if (e.tagId === 'tag_planli') livePlanned += a;
      else if (e.tagId === 'tag_keyfi') liveKeyfi += a;
      else if (e.tagId === 'tag_zorunlu') liveEssential += a;
    });
    const expDenom = Math.max(1, liveTotalExp);

    const base = {
      modeTitle: isLiveOnly
        ? 'Anlık Dönem Hikayen'
        : isMulti
        ? `${history.length} Dönemlik Denkva Özeti`
        : `${history[0].label} Hikayesi`,
      periodCount: history.length,
      isLiveOnly,
      isMulti,
      totalIncomeTry: isLiveOnly
        ? liveIncome
        : history.reduce((s, r) => s + (Number(r.receivedIncomeTry) || Number(r.totalIncomeTry) || 0), 0),
      totalExpenseTry: isLiveOnly
        ? livePaid
        : history.reduce((s, r) => s + (Number(r.paidTry) || Number(r.totalExpensesTry) || 0), 0),
      savingsRatePct: 0,
      topCategoryName: liveTopCat ? liveTopCat.name : 'Henüz veri yok',
      topCategoryPct: liveTopCat ? Math.round(liveTopCat.percentOfIncome || liveTopCat.percentOfExpenses || 0) : 0,
      essentialPct: Math.round((liveEssential / expDenom) * 100),
      plannedPct: Math.round((livePlanned / expDenom) * 100),
      keyfiPct: Math.round((liveKeyfi / expDenom) * 100),
      keyfiTotalTry: liveKeyfi,
      bufferTry: snap.bufferBalanceTry,
      goalsSummary: snap.goalsSummary || { count: 0, totalSavedTry: 0, totalTargetTry: 0, overallPct: 0 },
      debtsSummary: snap.debtsSummary || { count: 0, activeCount: 0, totalRemainingTry: 0, monthlyPlannedTry: 0 },
      clearedDebtsCount: (state.debts || []).filter((d) => (Number(d.remainingTry) || 0) <= 0).length,
      finishedInstCount: (state.installments || []).filter((i) => i.type === 'installment' && (Number(i.remainingMonths) || 0) <= 0).length,
      mostDisciplinedLabel: '',
      mostDisciplinedPct: 0,
      laborInfo: snap.laborInfo || { active: false, hourlyNetTry: 0, monthlyHours: 180 },
    };

    if (!isLiveOnly) {
      // Arşivden ortalama etiket oranları & baskın kategori
      const n = history.length;
      base.essentialPct = Math.round(history.reduce((s, r) => s + (Number(r.essentialPct) || 0), 0) / n);
      base.plannedPct = Math.round(history.reduce((s, r) => s + (Number(r.plannedPct) || 0), 0) / n);
      base.keyfiPct = Math.round(history.reduce((s, r) => s + (Number(r.discretionaryPct) || 0), 0) / n);

      const catScores = {};
      history.forEach((r) => {
        if (r.categoryTotalsTry && typeof r.categoryTotalsTry === 'object') {
          Object.keys(r.categoryTotalsTry).forEach((k) => {
            catScores[k] = (catScores[k] || 0) + (Number(r.categoryTotalsTry[k]) || 0);
          });
        } else if (r.topCategoryName) {
          catScores[r.topCategoryName] = (catScores[r.topCategoryName] || 0) + (Number(r.topCategoryAmountTry) || 1);
        }
      });
      const bestCat = Object.entries(catScores).sort((a, b) => b[1] - a[1])[0];
      if (bestCat) {
        base.topCategoryName = bestCat[0];
        base.topCategoryPct = base.totalExpenseTry > 0 ? Math.min(100, Math.round((bestCat[1] / base.totalExpenseTry) * 100)) : 0;
      }

      // En disiplinli dönem (en düşük keyfi oranı + pozitif net değişim öncelikli)
      if (isMulti) {
        const sorted = history.slice().sort((a, b) => {
          const scoreA = (Number(a.netChangeTry) >= 0 ? 50 : 0) - (Number(a.discretionaryPct) || 0);
          const scoreB = (Number(b.netChangeTry) >= 0 ? 50 : 0) - (Number(b.discretionaryPct) || 0);
          return scoreB - scoreA;
        });
        const best = sorted[0];
        if (best) {
          base.mostDisciplinedLabel = best.label;
          base.mostDisciplinedPct = Number(best.discretionaryPct) || 0;
        }
      }

      // Arşiv keyfi tutarı tahmini (emek saati hesabı için)
      base.keyfiTotalTry = history.reduce(
        (s, r) => s + ((Number(r.paidTry) || 0) * (Number(r.discretionaryPct) || 0)) / 100,
        0
      );
    }

    base.savingsRatePct =
      base.totalIncomeTry > 0
        ? Math.max(-100, Math.min(100, Math.round(((base.totalIncomeTry - base.totalExpenseTry) / base.totalIncomeTry) * 100)))
        : 0;

    return base;
  }

  function downloadWrappedPng(data, state, hideAmounts) {
    const { formatMoney } = App.Utils;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');

    // Arka plan koyu fintech gradyanı
    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#0b1220');
    grad.addColorStop(0.55, '#0f2942');
    grad.addColorStop(1, '#091526');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Dekoratif yumuşak ışık halkaları
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.arc(920, 180, 260, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
    ctx.beginPath();
    ctx.arc(160, 1180, 240, 0, Math.PI * 2);
    ctx.fill();

    function roundRect(x, y, w, h, r, fill, stroke) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Üst başlık
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('DENKVA · DÖNEM HİKAYESİ', 80, 118);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(data.modeTitle.slice(0, 30), 80, 190);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(hideAmounts ? 'Gizli Mod · Yalnızca oranlar ve rozetler' : 'Kişisel bütçe ve nakit akışı özeti', 80, 238);

    // 4 özet kutusu
    const boxes = [
      {
        label: 'TASARRUF / KALAN ORANI',
        val: (data.savingsRatePct >= 0 ? '+' : '') + '%' + data.savingsRatePct,
        sub: hideAmounts
          ? 'Gelir / Gider dengesi'
          : `Gelir: ${formatMoney(data.totalIncomeTry, state)}`,
        color: data.savingsRatePct >= 0 ? '#34d399' : '#f87171',
      },
      {
        label: 'EN BASKIN KATEGORİ',
        val: data.topCategoryName.slice(0, 16),
        sub: `Pay: %${data.topCategoryPct}`,
        color: '#38bdf8',
      },
      {
        label: 'HEDEF & TAMPON',
        val: data.goalsSummary.count > 0 ? `%${data.goalsSummary.overallPct} Hedef` : 'Güvence',
        sub: hideAmounts
          ? `${data.goalsSummary.count} hedef kavanozu`
          : `Tampon: ${formatMoney(data.bufferTry, state)}`,
        color: '#fbbf24',
      },
      {
        label: data.mostDisciplinedLabel ? 'EN DİSİPLİNLİ DÖNEM' : 'HARCAMA DENGESİ',
        val: data.mostDisciplinedLabel ? data.mostDisciplinedLabel.slice(0, 16) : `%${data.essentialPct} Zorunlu`,
        sub: data.mostDisciplinedLabel
          ? `Keyfi oranı: %${data.mostDisciplinedPct}`
          : `Planlı %${data.plannedPct} · Keyfi %${data.keyfiPct}`,
        color: '#a78bfa',
      },
    ];

    boxes.forEach((b, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 80 + col * 475;
      const y = 300 + row * 260;
      roundRect(x, y, 445, 225, 28, 'rgba(15, 23, 42, 0.72)', 'rgba(148, 163, 184, 0.22)');
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(b.label, x + 32, y + 54);
      ctx.fillStyle = b.color;
      ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(b.val, x + 32, y + 128);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(b.sub.slice(0, 28), x + 32, y + 182);
    });

    // Etiket Dağılımı Çubuğu
    roundRect(80, 845, 920, 195, 28, 'rgba(15, 23, 42, 0.72)', 'rgba(148, 163, 184, 0.22)');
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('Etiket Dengesi (Zorunlu / Planlı / Keyfi)', 116, 902);

    const barX = 116;
    const barY = 935;
    const barW = 848;
    const totalP = Math.max(1, data.essentialPct + data.plannedPct + data.keyfiPct);
    const w1 = (data.essentialPct / totalP) * barW;
    const w2 = (data.plannedPct / totalP) * barW;
    const w3 = Math.max(0, barW - w1 - w2);
    roundRect(barX, barY, barW, 28, 14, 'rgba(148,163,184,0.18)');
    if (w1 > 0) roundRect(barX, barY, w1, 28, 10, '#6366f1');
    if (w2 > 0) roundRect(barX + w1, barY, w2, 28, 6, '#10b981');
    if (w3 > 0) roundRect(barX + w1 + w2, barY, w3, 28, 10, '#f59e0b');

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(`Zorunlu %${data.essentialPct}   ·   Planlı %${data.plannedPct}   ·   Keyfi %${data.keyfiPct}`, 116, 1008);

    // Emek Saati veya Borç özeti
    let footLine = 'Yerel cihaz verilerinden üretilmiştir · denkva';
    if (data.laborInfo.active && data.keyfiTotalTry > 0) {
      const lbl = App.Hub.formatLaborShort(data.keyfiTotalTry);
      footLine = `Keyfi harcamaların emek karşılığı: ${lbl}`;
    } else if (data.debtsSummary.activeCount > 0) {
      footLine = hideAmounts
        ? `${data.debtsSummary.activeCount} aktif borç takip ediliyor`
        : `Aktif borç: ${formatMoney(data.debtsSummary.totalRemainingTry, state)}`;
    }
    roundRect(80, 1075, 920, 110, 24, 'rgba(56, 189, 248, 0.12)', 'rgba(56, 189, 248, 0.3)');
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(footLine, 116, 1140);

    // Alt marka damgası
    ctx.fillStyle = '#64748b';
    ctx.font = '22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('Denkva v2 · ' + App.Utils.getTodayIso(), 80, 1280);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `Denkva-Hikaye-${App.Utils.getTodayIso()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function openWrappedStoryModal() {
    const state = App.Store.getState();
    const data = collectStoryData(state);
    const { escapeHtml, formatMoney } = App.Utils;

    let slideIdx = 0;
    let hideAmounts = false;

    const moneyOrMask = (tryAmt) => (hideAmounts ? '•••' : formatMoney(tryAmt, state));

    function buildSlides() {
      const keyfiLabor =
        data.laborInfo.active && data.keyfiTotalTry > 0 ? App.Hub.formatLaborShort(data.keyfiTotalTry) : '';

      return [
        {
          kicker: data.isLiveOnly ? 'CANLI DÖNEM' : `${data.periodCount} DÖNEMLİK ÖZET`,
          title: data.modeTitle,
          big: `${data.savingsRatePct >= 0 ? '+' : ''}%${data.savingsRatePct}`,
          bigSub: 'Tasarruf / Kalan Oranı',
          body: hideAmounts
            ? 'Tutarlar gizli. Gelir-gider dengen ve dönem disiplinin oran bazında özetleniyor.'
            : `Toplam giren: <strong>${moneyOrMask(data.totalIncomeTry)}</strong> · Toplam çıkan: <strong>${moneyOrMask(data.totalExpenseTry)}</strong>.`,
          accent: '#38bdf8',
        },
        {
          kicker: 'HARCAMA & ETİKET DENGESİ',
          title: `En Baskın: ${data.topCategoryName}`,
          big: `%${data.topCategoryPct}`,
          bigSub: 'Toplam harcama içindeki payı',
          body: `Zorunlu <strong>%${data.essentialPct}</strong> · Planlı <strong>%${data.plannedPct}</strong> · Keyfi <strong>%${data.keyfiPct}</strong>${
            keyfiLabor ? `<br /><span class="wrapped-pill">Keyfi emek karşılığı: ${escapeHtml(keyfiLabor)}</span>` : ''
          }`,
          accent: '#f59e0b',
        },
        {
          kicker: 'GÜVENCE & HEDEFLER',
          title: 'Tampon & Hedef Kavanozları',
          big: data.goalsSummary.count > 0 ? `%${data.goalsSummary.overallPct}` : data.bufferTry > 0 ? 'Hazır ✓' : 'Başlangıç',
          bigSub: data.goalsSummary.count > 0 ? `${data.goalsSummary.count} hedefte ortalama doluluk` : 'Kıt günler tamponu',
          body: hideAmounts
            ? `${data.goalsSummary.count} hedef kavanozu takip ediliyor; tampon güvencen devrede.`
            : `Tampon: <strong>${moneyOrMask(data.bufferTry)}</strong> · Hedeflerde biriken: <strong>${moneyOrMask(data.goalsSummary.totalSavedTry)}</strong>.`,
          accent: '#10b981',
        },
        {
          kicker: 'DİSİPLİN & BORÇ DURUMU',
          title: data.mostDisciplinedLabel ? `En Disiplinli: ${data.mostDisciplinedLabel}` : 'Borç & Taksit Takibi',
          big: data.mostDisciplinedLabel
            ? `%${data.mostDisciplinedPct} Keyfi`
            : data.debtsSummary.activeCount > 0
            ? `${data.debtsSummary.activeCount} Borç`
            : 'Borçsuz ✓',
          bigSub: data.mostDisciplinedLabel
            ? 'En dengeli dönem performansın'
            : data.clearedDebtsCount + data.finishedInstCount > 0
            ? `${data.clearedDebtsCount} kapanan borç · ${data.finishedInstCount} biten taksit`
            : 'Temiz nakit akışı',
          body:
            data.debtsSummary.activeCount > 0
              ? hideAmounts
                ? `${data.debtsSummary.activeCount} aktif borç planlı şekilde izleniyor.`
                : `Kalan aktif borç: <strong>${moneyOrMask(data.debtsSummary.totalRemainingTry)}</strong>.`
              : 'Aktif borç yükün bulunmuyor; birikim ve hedeflere odaklanabilirsin.',
          accent: '#a78bfa',
        },
        {
          kicker: 'PAYLAŞILABİLİR ÖZET',
          title: 'Hikayen Hazır!',
          big: '',
          bigSub: hideAmounts ? 'Tutarlar gizli · Sadece oranlar' : `${data.modeTitle} · Tam özet görseli`,
          body: 'Aşağıdaki butonla bu hikayenin temiz bir özet kartını cihazına PNG olarak indirebilirsin.',
          accent: '#34d399',
          isFinal: true,
        },
      ];
    }

    function render(root, close) {
      const slides = buildSlides();
      const s = slides[slideIdx] || slides[0];

      const barsHtml = slides
        .map(
          (_, i) =>
            `<button type="button" class="wrapped-bar ${i < slideIdx ? 'done' : i === slideIdx ? 'active' : ''}" data-w-jump="${i}" aria-label="Kart ${i + 1}"></button>`
        )
        .join('');

      root.innerHTML = `
        <div class="wrapped-shell">
          <div class="wrapped-progress-row">${barsHtml}</div>

          <div class="wrapped-top-tools">
            <label class="wrapped-hide-toggle">
              <input type="checkbox" id="wrapped-hide-chk" ${hideAmounts ? 'checked' : ''} />
              <span>👁️ Tutarları Gizle (Sadece Oranlar)</span>
            </label>
            <span class="hint-text">${slideIdx + 1} / ${slides.length}</span>
          </div>

          <div class="wrapped-stage" style="--w-accent:${s.accent};">
            <div class="wrapped-kicker">${escapeHtml(s.kicker)}</div>
            <h3 class="wrapped-title">${escapeHtml(s.title)}</h3>
            ${
              s.isFinal
                ? `<div class="wrapped-final-emblem" aria-hidden="true">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <rect x="3" y="4" width="18" height="16" rx="3"></rect>
                      <path d="M7 14l3-3 3 3 4-5"></path>
                      <circle cx="8.5" cy="8.5" r="1"></circle>
                    </svg>
                  </div>
                  <div class="wrapped-final-stats">
                    <span class="wrapped-final-chip">Tasarruf: ${data.savingsRatePct >= 0 ? '+' : ''}%${data.savingsRatePct}</span>
                    <span class="wrapped-final-chip">${escapeHtml(data.topCategoryName)} (%${data.topCategoryPct})</span>
                    ${
                      data.goalsSummary.count > 0
                        ? `<span class="wrapped-final-chip">Hedef: %${data.goalsSummary.overallPct}</span>`
                        : ''
                    }
                  </div>`
                : `<div class="wrapped-big">${escapeHtml(s.big)}</div>`
            }
            <div class="wrapped-big-sub">${escapeHtml(s.bigSub)}</div>
            <div class="wrapped-body">${s.body}</div>
            ${
              s.isFinal
                ? `<button type="button" id="wrapped-dl-png" class="btn btn-primary" style="margin-top:12px;">📸 Özet Kartını İndir (.png)</button>`
                : ''
            }
          </div>

          <div class="wrapped-nav-row">
            <button type="button" id="wrapped-prev" class="btn btn-secondary btn-sm" ${slideIdx === 0 ? 'disabled' : ''}>← Önceki</button>
            ${
              s.isFinal
                ? ''
                : '<button type="button" id="wrapped-dl-mini" class="btn btn-secondary btn-sm" title="Özet kartını PNG olarak indir">📸 PNG</button>'
            }
            <button type="button" id="wrapped-next" class="btn btn-primary btn-sm">
              ${slideIdx === slides.length - 1 ? 'Bitir ✓' : 'Sonraki →'}
            </button>
          </div>
        </div>
      `;

      root.querySelectorAll('[data-w-jump]').forEach((b) => {
        b.addEventListener('click', () => {
          slideIdx = Number(b.dataset.wJump) || 0;
          render(root, close);
        });
      });

      root.querySelector('#wrapped-hide-chk').addEventListener('change', (e) => {
        hideAmounts = e.target.checked;
        render(root, close);
      });

      root.querySelector('#wrapped-prev').addEventListener('click', () => {
        if (slideIdx > 0) {
          slideIdx--;
          render(root, close);
        }
      });

      root.querySelector('#wrapped-next').addEventListener('click', () => {
        if (slideIdx < slides.length - 1) {
          slideIdx++;
          render(root, close);
        } else {
          cleanupAndClose(close);
        }
      });

      const dlAction = () => {
        downloadWrappedPng(data, state, hideAmounts);
        App.UI.showToast('Özet kartı (.png) indirildi!');
      };
      const dlMain = root.querySelector('#wrapped-dl-png');
      const dlMini = root.querySelector('#wrapped-dl-mini');
      if (dlMain) dlMain.addEventListener('click', dlAction);
      if (dlMini) dlMini.addEventListener('click', dlAction);
    }

    let keyHandler = null;
    function detachKeys() {
      if (keyHandler) {
        document.removeEventListener('keydown', keyHandler);
        keyHandler = null;
      }
    }
    function cleanupAndClose(close) {
      detachKeys();
      close();
    }

    App.UI.openModal(
      '✨ Denkva Dönem Hikayen',
      '<div id="wrapped-root"></div>',
      (root, close) => {
        render(root, close);
        keyHandler = (e) => {
          if (e.key === 'ArrowRight') {
            if (slideIdx < 4) {
              slideIdx++;
              render(root, close);
            }
          } else if (e.key === 'ArrowLeft') {
            if (slideIdx > 0) {
              slideIdx--;
              render(root, close);
            }
          }
        };
        document.addEventListener('keydown', keyHandler);
      },
      { onClose: detachKeys }
    );
  }

  App.Features = App.Features || {};
  App.Features.WrappedStory = { openWrappedStoryModal };
})(window);
