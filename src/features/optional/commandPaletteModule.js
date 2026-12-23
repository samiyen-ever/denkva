/* ==========================================================================
   MaaşAkışı - Faz 11: Masaüstü Komut Paleti (Ctrl+K / Cmd+K)
   Hızlı Aksiyonlar · Sekme Geçişleri · Canlı Kayıt Arama (Klavye + Göz Modu)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  let isOpen = false;
  let queryText = '';
  let activeIndex = 0;
  let previousFocusEl = null;
  let navigateFn = null;
  let renderMainFn = null;
  let initialized = false;

  function normTr(str) {
    return String(str || '').toLocaleLowerCase('tr-TR').trim();
  }

  function ensurePaletteDom() {
    let backdrop = document.getElementById('cmd-palette-backdrop');
    if (backdrop) return backdrop;

    backdrop = document.createElement('div');
    backdrop.id = 'cmd-palette-backdrop';
    backdrop.className = 'cmd-palette-backdrop hidden';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Hızlı Komut Paleti');
    backdrop.innerHTML = `
      <div class="cmd-palette-panel">
        <div class="cmd-palette-search-row">
          <span class="cmd-palette-search-ico" aria-hidden="true">⌘</span>
          <input
            id="cmd-palette-input"
            class="cmd-palette-input"
            type="text"
            autocomplete="off"
            placeholder="Aksiyon, sekme veya kayıt ara... (gider, abonelik, hedef, kart)"
          />
          <kbd class="cmd-kbd">Esc</kbd>
        </div>
        <div id="cmd-palette-results" class="cmd-palette-results" role="listbox"></div>
        <div class="cmd-palette-footer">
          <span><kbd class="cmd-kbd">↑</kbd> <kbd class="cmd-kbd">↓</kbd> Seç</span>
          <span><kbd class="cmd-kbd">Enter</kbd> Çalıştır</span>
          <span><kbd class="cmd-kbd">Esc</kbd> Kapat</span>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closePalette();
    });

    const inputEl = backdrop.querySelector('#cmd-palette-input');
    inputEl.addEventListener('input', () => {
      queryText = inputEl.value;
      activeIndex = 0;
      renderResults();
    });

    inputEl.addEventListener('keydown', (e) => {
      const items = getFilteredItems();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (items.length > 0) {
          activeIndex = (activeIndex + 1) % items.length;
          renderResults();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (items.length > 0) {
          activeIndex = (activeIndex - 1 + items.length) % items.length;
          renderResults();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = items[activeIndex];
        if (chosen && typeof chosen.run === 'function') {
          closePalette(true);
          chosen.run();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePalette();
      }
    });

    return backdrop;
  }

  function buildAllItems() {
    const state = App.Store.getState();
    const { formatMoney } = App.Utils;
    const isPriv = App.Utils.isPrivacyMode && App.Utils.isPrivacyMode();
    const isDemo = Boolean(App.Features.DemoMode && App.Features.DemoMode.isDemoMode());
    const isWorkHours = Boolean(state.workHours && state.workHours.enabled);
    const hasByokKey = Boolean(state.aiConfig && String(state.aiConfig.apiKey || '').trim());

    const goTab = (tab, focus) => {
      if (typeof navigateFn === 'function') {
        navigateFn(tab, focus);
      } else if (tab === 'overview' && focus) {
        App.Store.setFocusView(focus);
      }
    };

    const actions = [
      {
        id: 'act_add_exp',
        group: 'Hızlı Aksiyonlar',
        icon: '➕',
        title: 'Hızlı Gider Ekle',
        subtitle: 'Yeni harcama penceresini aç',
        keywords: 'harcama masraf yeni gider ekle',
        run: () => {
          if (App.Features.Expenses && App.Features.Expenses.openExpenseModal) {
            App.Features.Expenses.openExpenseModal(null);
          }
        },
      },
      {
        id: 'act_import_stmt',
        group: 'Hızlı Aksiyonlar',
        icon: '📄',
        title: 'Ekstre Yükle',
        subtitle: 'Yerel .xlsx, .csv veya metin ekstresi içe aktar',
        keywords: 'banka ekstre csv excel yukle ice aktar',
        run: () => {
          if (App.Features.StatementImport) {
            App.Features.StatementImport.openStatementImportModal();
          }
        },
      },
      {
        id: 'act_refresh_rates',
        group: 'Hızlı Aksiyonlar',
        icon: '💱',
        title: 'Kurları Güncelle',
        subtitle: `USD, EUR ve Gram Altın kurlarını yenile`,
        keywords: 'doviz dolar euro altin kur guncelle yenile',
        run: async () => {
          if (App.RatesService && App.RatesService.fetchLiveRates) {
            App.UI.showToast('Canlı kurlar güncelleniyor...');
            const curGold = Number(state.rates && state.rates.GOLD) || App.Defaults.DEFAULT_RATES.GOLD;
            const res = await App.RatesService.fetchLiveRates(curGold);
            if (res.ok && res.rates) {
              App.Store.setRates(res.rates.USD, res.rates.EUR, res.rates.GOLD, {
                source: 'live',
                lastUpdatedAt: res.fetchedAt,
                skipDirty: true,
              });
              App.UI.showToast(`Kurlar güncellendi (1$=${res.rates.USD}₺, 1€=${res.rates.EUR}₺).`);
              return;
            }
          }
          if (App.Features.CurrencyModal) {
            App.Features.CurrencyModal.openCurrencyRateModal();
          }
        },
      },
      {
        id: 'act_print_report',
        group: 'Hızlı Aksiyonlar',
        icon: '📄',
        title: 'Dönem Raporu Yazdır / PDF',
        subtitle: 'Sade Kağıt A4 yönetici özeti (koyu temada da temiz baskı)',
        keywords: 'yazdir pdf rapor donem karnesi print a4',
        run: () => {
          if (App.PrintReport && App.PrintReport.printActivePeriodReport) {
            App.PrintReport.printActivePeriodReport();
          }
        },
      },
      {
        id: 'act_pin_settings',
        group: 'Hızlı Aksiyonlar',
        icon: '🔐',
        title: 'Yerel PIN Kilidi Ayarları',
        subtitle: '4 haneli cihaz içi kilit oluştur, düzenle veya kaldır',
        keywords: 'pin kilit guvenlik sifre lock',
        run: () => {
          if (App.Features.PinLock && App.Features.PinLock.openPinSettingsModal) {
            App.Features.PinLock.openPinSettingsModal();
          }
        },
      },
      {
        id: 'act_onboarding_wizard',
        group: 'Hızlı Aksiyonlar',
        icon: '✨',
        title: 'Hızlı Kurulum Sihirbazını Aç',
        subtitle: 'Gelir, sabit gider, borç, abonelik ve başlangıç bakiyeni 1 dakikada ayarla',
        keywords: 'kurulum sihirbaz baslangic onboarding rehber hazirla',
        run: () => {
          if (App.Features.OnboardingWizard && App.Features.OnboardingWizard.openWizard) {
            App.Features.OnboardingWizard.openWizard({ force: true });
          }
        },
      },
      {
        id: 'act_guided_tour',
        group: 'Hızlı Aksiyonlar',
        icon: '🧭',
        title: 'Uygulama Keşif Turunu Başlat',
        subtitle: '30 saniyede 5 duraklı sakin arayüz rehberi',
        keywords: 'tur kesif rehber spotlight nerede ne var yardim',
        run: () => {
          if (App.Features.GuidedTour && App.Features.GuidedTour.startTour) {
            App.Features.GuidedTour.startTour();
          }
        },
      },
      {
        id: 'act_appearance_studio',
        group: 'Hızlı Aksiyonlar',
        icon: '🎨',
        title: 'Görünüm Stüdyosu (Tema & Atmosfer)',
        subtitle: '6 imza tema, atmosfer hareketi, cam derinliği ve bütçe nabzı ışığı',
        keywords: 'tema gorunum studyo atmosfer cam derinlik koyu acik kuzey kadife somine altin kis kagit nabiz',
        run: () => {
          if (App.Features.ThemeGallery && App.Features.ThemeGallery.openThemeGalleryModal) {
            App.Features.ThemeGallery.openThemeGalleryModal();
          }
        },
      },
      {
        id: 'act_privacy',
        group: 'Hızlı Aksiyonlar',
        icon: isPriv ? '👁️' : '🙈',
        title: isPriv ? 'Gizlilik (Göz) Modunu Kapat' : 'Gizlilik (Göz) Modunu Aç',
        subtitle: isPriv ? 'Maskeli tutarları tekrar görünür yap' : 'Tüm tutarları tek tıkla gizle',
        keywords: 'gizlilik goz modu maskele sakla tutar',
        run: () => {
          const next = App.Utils.setPrivacyMode(!App.Utils.isPrivacyMode());
          if (typeof renderMainFn === 'function') renderMainFn();
          App.UI.showToast(next ? 'Gizlilik Modu açıldı (tutarlar gizlendi).' : 'Gizlilik Modu kapatıldı.');
        },
      },
      {
        id: 'act_work_hours',
        group: 'Hızlı Aksiyonlar',
        icon: '⏱️',
        title: isWorkHours ? 'Emek Saati Modunu Kapat' : 'Emek Saati Modunu Aç',
        subtitle: `Harcamaların saat/gün emeği karşılığı (${(state.workHours && state.workHours.monthlyHours) || 180} sa/ay)`,
        keywords: 'emek saati mesai calisma saat',
        run: () => {
          App.Store.setWorkHoursConfig({ enabled: !isWorkHours });
          App.UI.showToast(!isWorkHours ? 'Emek Saati Modu açıldı.' : 'Emek Saati Modu kapatıldı.');
        },
      },
      {
        id: 'act_cat_limits',
        group: 'Hızlı Aksiyonlar',
        icon: '🎯',
        title: 'Kategori Limitlerini Düzenle',
        subtitle: 'Dijital Zarf — kategorilere aylık limit belirle',
        keywords: 'kategori limit zarf dijital butce sinir',
        run: () => {
          if (App.Features.Expenses && App.Features.Expenses.openCategoryLimitsModal) {
            App.Features.Expenses.openCategoryLimitsModal();
          }
        },
      },
      {
        id: 'act_excel',
        group: 'Hızlı Aksiyonlar',
        icon: '📊',
        title: 'Excel Raporu İndir (.xlsx)',
        subtitle: '6 sekmeli formüllü Excel raporu oluştur',
        keywords: 'excel xlsx rapor indir disari aktar',
        run: async () => {
          if (App.ExcelExport && App.ExcelExport.exportReport) {
            try {
              App.UI.showToast('Excel raporu hazırlanıyor...');
              const fn = await App.ExcelExport.exportReport();
              App.UI.showToast('Excel raporu indirildi: ' + fn);
            } catch (err) {
              App.UI.showToast((err && err.message) || 'Excel dışa aktarılamadı.');
            }
          }
        },
      },
      {
        id: 'act_json_backup',
        group: 'Hızlı Aksiyonlar',
        icon: '💾',
        title: 'JSON Yedek İndir',
        subtitle: 'Tüm verilerin tam yedeğini cihaza kaydet',
        keywords: 'json yedek backup indir kaydet',
        run: () => {
          if (App.Backup && App.Backup.exportJson) {
            App.Backup.exportJson();
            App.UI.showToast('JSON yedeği indirildi.');
          }
        },
      },
      {
        id: 'act_vault_backup',
        group: 'Hızlı Aksiyonlar',
        icon: '🔐',
        title: 'Şifreli Yedek İndir (.denkva)',
        subtitle: 'AES-GCM 256-bit parola korumalı kasa yedeği oluştur',
        keywords: 'sifreli kasa denkva maas aes yedek backup guvenli parola',
        run: () => {
          if (App.CryptoBackup && App.CryptoBackup.openExportEncryptedModal) {
            App.CryptoBackup.openExportEncryptedModal();
          }
        },
      },
      {
        id: 'act_export_ics',
        group: 'Hızlı Aksiyonlar',
        icon: '📅',
        title: 'Yaklaşan Ödemeleri Takvime Aktar (.ics)',
        subtitle: 'Kart son ödeme, abonelik ve faturaları telefon takvimine indir',
        keywords: 'takvim ics hatirlatma odeme calendar indir',
        run: () => {
          if (App.CalendarExport && App.CalendarExport.exportUpcomingPaymentsIcs) {
            const res = App.CalendarExport.exportUpcomingPaymentsIcs();
            if (res && res.ok) {
              App.UI.showToast(`📅 ${res.count} yaklaşan ödeme takvim dosyası (.ics) olarak indirildi.`);
            } else {
              App.UI.showToast((res && res.error) || 'Aktarılacak yaklaşan ödeme bulunamadı.');
            }
          }
        },
      },
      {
        id: 'act_wrapped',
        group: 'Hızlı Aksiyonlar',
        icon: '🎬',
        title: 'Dönem Hikayeni İzle (Wrapped)',
        subtitle: 'Dönem özeti slaytları & PNG kartı',
        keywords: 'wrapped hikaye donem ozeti png kart',
        run: () => {
          if (App.Features.WrappedStory && App.Features.WrappedStory.openWrappedStoryModal) {
            App.Features.WrappedStory.openWrappedStoryModal();
          }
        },
      },
      {
        id: 'act_ai',
        group: 'Hızlı Aksiyonlar',
        icon: '✨',
        title: 'Asistanı Aç / Kapat',
        subtitle: 'Denkva Yapay Zeka Asistan çekmecesi',
        keywords: 'ai yapay zeka asistan sohbet drawer',
        run: () => {
          const bd = document.getElementById('ai-drawer-backdrop');
          if (bd && !bd.classList.contains('hidden')) {
            if (App.Features.AiDrawer && App.Features.AiDrawer.closeAiDrawer) {
              App.Features.AiDrawer.closeAiDrawer();
            }
          } else if (App.Features.AiDrawer && App.Features.AiDrawer.openAiDrawer) {
            App.Features.AiDrawer.openAiDrawer(() => goTab('settings'));
          }
        },
      },
      {
        id: 'act_demo',
        group: 'Hızlı Aksiyonlar',
        icon: '👀',
        title: isDemo ? "Demo Modu'ndan Çık" : 'Demo Modu ile Önizle',
        subtitle: isDemo ? 'Gerçek verilerine geri dön' : 'Gerçek verilerin korunarak örnek verilerle incele',
        keywords: 'demo onizleme ornek veri',
        run: () => {
          if (!App.Features.DemoMode) return;
          if (isDemo) {
            App.Features.DemoMode.exitDemoMode();
          } else {
            App.Features.DemoMode.enterDemoMode();
          }
        },
      },
    ];

    if (hasByokKey) {
      actions.splice(2, 0, {
        id: 'act_receipt_scan',
        group: 'Hızlı Aksiyonlar',
        icon: '📷',
        title: 'Fiş / Dekont Oku',
        subtitle: 'Fotoğraf, sürükle-bırak veya Ctrl+V ekran görüntüsünden kayıt çıkar',
        keywords: 'fis dekont fatura fotograf kamera tarama ocr',
        run: () => {
          if (App.Features.ReceiptScanner && App.Features.ReceiptScanner.openReceiptScannerModal) {
            App.Features.ReceiptScanner.openReceiptScannerModal();
          }
        },
      });
    }

    if (App.Features.PinLock && App.Features.PinLock.isEnabled && App.Features.PinLock.isEnabled()) {
      actions.unshift({
        id: 'act_pin_lock_now',
        group: 'Hızlı Aksiyonlar',
        icon: '🔒',
        title: 'Şimdi Kilitle',
        subtitle: 'Yerel PIN kilit ekranını hemen aç',
        keywords: 'kilitle pin lock guvenlik',
        run: () => {
          App.Features.PinLock.lockNow();
        },
      });
    }

    const tabs = [
      { id: 'tab_ov', group: 'Sekme Geçişleri', icon: '🏠', title: 'Özet → Genel Akış', subtitle: 'Ana bütçe, grafikler ve harcamalar', keywords: 'ozet genel akis ana sayfa', run: () => goTab('overview', 'overview') },
      { id: 'tab_today', group: 'Sekme Geçişleri', icon: '📅', title: 'Özet → Bugün & Yaklaşanlar', subtitle: 'Mini Takvim, Nakit Dip Radarı ve 12 Ay', keywords: 'bugun yaklasanlar takvim dip radar', run: () => goTab('overview', 'today') },
      { id: 'tab_plan', group: 'Sekme Geçişleri', icon: '🐷', title: 'Özet → Tampon & Plan', subtitle: 'Tampon, Hedef Kavanozları, Borçlar ve Devir', keywords: 'tampon plan hedef kavanoz borc devir', run: () => goTab('overview', 'plan') },
      { id: 'tab_assets', group: 'Sekme Geçişleri', icon: '💳', title: 'Özet → Varlık & Kartlar', subtitle: 'Net Servet, Hesaplar, Kredi Kartları ve Alacaklarım', keywords: 'varlik kartlar net servet banka nakit altin alacak', run: () => goTab('overview', 'assets') },
      { id: 'tab_inc', group: 'Sekme Geçişleri', icon: '📈', title: 'Gelir & Maaş', subtitle: 'Maaş, çoklu gelir kalemleri ve takvim', keywords: 'gelir maas odeme', run: () => goTab('income') },
      { id: 'tab_models', group: 'Sekme Geçişleri', icon: '🎯', title: 'Plan Modelleri', subtitle: '50/30/20, Önce Kendine Öde, Sıfır Tabanlı', keywords: 'plan modelleri 50 30 20 butce kurali', run: () => goTab('plans') },
      { id: 'tab_subs', group: 'Sekme Geçişleri', icon: '🔁', title: 'Abonelikler', subtitle: 'Aylık/yıllık abonelikler ve zam dedektörü', keywords: 'abonelikler netflix spotify zam', run: () => goTab('subscriptions') },
      { id: 'tab_cats', group: 'Sekme Geçişleri', icon: '🏷️', title: 'Kategoriler', subtitle: 'Kategori ekle, düzenle, renk/ikon seç', keywords: 'kategoriler renk ikon', run: () => goTab('categories') },
      { id: 'tab_settings', group: 'Sekme Geçişleri', icon: '⚙️', title: 'Araçlar & Yedekleme', subtitle: 'JSON/Excel yedek, Emek Saati, Gelişmiş Araçlar', keywords: 'ayarlar araclar yedekleme', run: () => goTab('settings') },
    ];

    const records = [];
    const q = normTr(queryText);
    if (q.length > 0) {
      // Giderler
      (state.expenses || []).forEach((exp) => {
        const cat = App.Store.getCategoryById(exp.categoryId);
        const hay = normTr(`${exp.title} ${exp.note || ''} ${cat ? cat.name : ''}`);
        if (hay.includes(q)) {
          records.push({
            id: 'rec_exp_' + exp.id,
            group: 'Canlı Kayıtlar',
            icon: '🧾',
            title: exp.title,
            subtitle: `Gider · ${cat ? cat.name : ''} · ${exp.date || ''}`,
            rightText: '-' + formatMoney(exp.amountTry, state),
            run: () => goTab('overview', 'overview'),
          });
        }
      });

      // Abonelikler
      (state.subscriptions || []).forEach((sub) => {
        if (normTr(sub.name).includes(q)) {
          records.push({
            id: 'rec_sub_' + sub.id,
            group: 'Canlı Kayıtlar',
            icon: '🔁',
            title: sub.name,
            subtitle: `Abonelik · ${sub.active ? 'Aktif' : 'Pasif'}`,
            rightText: formatMoney(sub.amountTry, state),
            run: () => goTab('subscriptions'),
          });
        }
      });

      // Hedef Kavanozları
      (state.goals || []).forEach((g) => {
        if (normTr(g.title).includes(q)) {
          const saved = App.Store.getGoalLiveSavedTry ? App.Store.getGoalLiveSavedTry(g, state.rates) : g.savedTry;
          records.push({
            id: 'rec_goal_' + g.id,
            group: 'Canlı Kayıtlar',
            icon: g.icon || '🎯',
            title: g.title,
            subtitle: `Hedef Kavanozu · Hedef: ${formatMoney(g.targetTry, state)}`,
            rightText: formatMoney(saved, state),
            run: () => goTab('overview', 'plan'),
          });
        }
      });

      // Aktif Borçlar
      (state.debts || []).forEach((d) => {
        if (normTr(d.title).includes(q)) {
          records.push({
            id: 'rec_debt_' + d.id,
            group: 'Canlı Kayıtlar',
            icon: '📉',
            title: d.title,
            subtitle: 'Aktif Borç',
            rightText: '-' + formatMoney(d.remainingTry, state),
            run: () => goTab('overview', 'plan'),
          });
        }
      });

      // Hesap & Kartlar
      const accIcons = { bank: '🏦', cash: '💵', investment: '📈', credit_card: '💳' };
      (state.accounts || []).forEach((a) => {
        if (normTr(a.name).includes(q)) {
          const val =
            a.type === 'credit_card'
              ? '-' + formatMoney(a.debtTry, state)
              : formatMoney(App.Store.getAccountLiveValueTry(a, state.rates), state);
          records.push({
            id: 'rec_acc_' + a.id,
            group: 'Canlı Kayıtlar',
            icon: accIcons[a.type] || '🏦',
            title: a.name,
            subtitle: a.type === 'credit_card' ? 'Kredi Kartı (Güncel Borç)' : 'Hesap / Varlık',
            rightText: val,
            run: () => goTab('overview', 'assets'),
          });
        }
      });
    }

    return { actions, tabs, records: records.slice(0, 12) };
  }

  function getFilteredItems() {
    const q = normTr(queryText);
    const { actions, tabs, records } = buildAllItems();
    const match = (item) => {
      if (!q) return true;
      return normTr(`${item.title} ${item.subtitle || ''} ${item.keywords || ''}`).includes(q);
    };
    const filteredActions = actions.filter(match);
    const filteredTabs = tabs.filter(match);
    return [...filteredActions, ...filteredTabs, ...records];
  }

  function renderResults() {
    const listEl = document.getElementById('cmd-palette-results');
    if (!listEl) return;
    const { escapeHtml } = App.Utils;
    const items = getFilteredItems();

    if (activeIndex >= items.length) activeIndex = Math.max(0, items.length - 1);

    if (items.length === 0) {
      listEl.innerHTML = `<div class="cmd-palette-empty">Eşleşen aksiyon, sekme veya kayıt bulunamadı.</div>`;
      return;
    }

    let html = '';
    let lastGroup = '';
    items.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        html += `<div class="cmd-palette-group-lbl">${escapeHtml(item.group)}</div>`;
      }
      const isActive = idx === activeIndex;
      html += `
        <button
          type="button"
          class="cmd-palette-item ${isActive ? 'active' : ''}"
          role="option"
          aria-selected="${isActive ? 'true' : 'false'}"
          data-cmd-idx="${idx}"
        >
          <span class="cmd-item-ico" aria-hidden="true">${escapeHtml(item.icon)}</span>
          <span class="cmd-item-main">
            <strong>${escapeHtml(item.title)}</strong>
            ${item.subtitle ? `<small>${escapeHtml(item.subtitle)}</small>` : ''}
          </span>
          ${item.rightText ? `<span class="cmd-item-right">${escapeHtml(item.rightText)}</span>` : ''}
        </button>
      `;
    });

    listEl.innerHTML = html;

    listEl.querySelectorAll('[data-cmd-idx]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        activeIndex = Number(btn.dataset.cmdIdx);
        listEl.querySelectorAll('[data-cmd-idx]').forEach((el) => {
          const active = Number(el.dataset.cmdIdx) === activeIndex;
          el.classList.toggle('active', active);
          el.setAttribute('aria-selected', active ? 'true' : 'false');
        });
      });
      btn.addEventListener('click', () => {
        const chosen = items[Number(btn.dataset.cmdIdx)];
        if (chosen && typeof chosen.run === 'function') {
          closePalette(true);
          chosen.run();
        }
      });
    });

    const activeBtn = listEl.querySelector('.cmd-palette-item.active');
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ block: 'nearest' });
    }
  }

  function openPalette() {
    const backdrop = ensurePaletteDom();
    if (!isOpen) {
      previousFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    isOpen = true;
    queryText = '';
    activeIndex = 0;
    backdrop.classList.remove('hidden');

    const inputEl = backdrop.querySelector('#cmd-palette-input');
    if (inputEl) {
      inputEl.value = '';
      setTimeout(() => inputEl.focus(), 10);
    }
    renderResults();
  }

  function closePalette(skipFocusRestore) {
    const backdrop = document.getElementById('cmd-palette-backdrop');
    if (!backdrop || !isOpen) return;
    isOpen = false;
    backdrop.classList.add('hidden');

    if (!skipFocusRestore && previousFocusEl && previousFocusEl.isConnected && typeof previousFocusEl.focus === 'function') {
      previousFocusEl.focus();
    }
    previousFocusEl = null;
  }

  function togglePalette() {
    if (isOpen) closePalette();
    else openPalette();
  }

  function initCommandPalette(opts) {
    const o = opts || {};
    if (typeof o.navigateTab === 'function') navigateFn = o.navigateTab;
    if (typeof o.renderMain === 'function') renderMainFn = o.renderMain;

    if (initialized) return;
    initialized = true;

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        togglePalette();
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        closePalette();
      }
    });
  }

  App.Features = App.Features || {};
  App.Features.CommandPalette = {
    initCommandPalette,
    openPalette,
    closePalette,
    togglePalette,
    getFilteredItems,
  };
})(window);
