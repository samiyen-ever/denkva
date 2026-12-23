/* ==========================================================================
   MaaşAkışı - Ayarlar, Yedekleme ve Katlanır Gelişmiş Araçlar (Taslak B)
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function renderToolsAndBackupView(container, onNavigateFocus) {
    const state = App.Store.getState();
    const mods = state.modules || {};
    const { renderIcon } = App.Icons;

    const activeAdvCount = [
      'projection',
      'abCompare',
      'leakRadar',
      'installments',
      'quickPaste',
      'priorityOrder',
    ].filter((k) => Boolean(mods[k])).length;

    const backupInfo =
      App.Backup && App.Backup.getBackupStatusInfo
        ? App.Backup.getBackupStatusInfo(state)
        : { level: 'empty', badgeText: 'Henüz yedek alınmadı', message: null };
    const smartReminder =
      App.Backup && App.Backup.getSmartBackupReminder
        ? App.Backup.getSmartBackupReminder(state)
        : { shouldNotify: false, message: '' };

    const wh = state.workHours || { enabled: false, monthlyHours: 180 };
    const laborSnap = App.Hub ? App.Hub.getSnapshot().laborInfo : null;
    const isDemo = Boolean(App.Features.DemoMode && App.Features.DemoMode.isDemoMode());

    container.innerHTML = `
      ${
        smartReminder.shouldNotify
          ? `<section class="card smart-backup-banner" role="status">
              <span class="smart-backup-text">💾 ${App.Utils.escapeHtml(smartReminder.message)}</span>
              <div class="smart-backup-actions">
                <button type="button" id="smart-rem-json" class="btn btn-primary btn-sm">JSON İndir</button>
                <button type="button" id="smart-rem-vault" class="btn btn-secondary btn-sm">🔐 Şifreli İndir</button>
                <button type="button" id="smart-rem-dismiss" class="tag-reset-btn">7 Gün Ertele</button>
              </div>
            </section>`
          : ''
      }
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${renderIcon('download', 18)} Veri Yedekleme, Geri Yükleme & Sıfırlama</h2>
            <p class="card-subtitle">
              Şema v${state.schemaVersion || 2} · ${(state.expenses || []).length} harcama · ${(state.subscriptions || []).length} abonelik · ${(state.periodHistory || []).length} dönem karnesi. Bozuk dosya yüklense bile mevcut verileriniz korunur.
            </p>
          </div>
          <span class="health-pill ${backupInfo.level}">
            ${App.Utils.escapeHtml(backupInfo.badgeText)}
          </span>
        </div>

        ${
          backupInfo.message
            ? `<div class="backup-reminder-strip status-${backupInfo.level}">
                <span>${backupInfo.level === 'good' ? '✓' : '💾'} ${App.Utils.escapeHtml(backupInfo.message)}</span>
              </div>`
            : ''
        }

        <div class="backup-actions-grid">
          <button type="button" id="btn-export-json" class="btn btn-primary">
            ${renderIcon('download', 16)}
            JSON Yedek İndir
          </button>

          <button type="button" id="btn-export-vault" class="btn btn-primary">
            🔐 Şifreli Yedek İndir (.denkva)
          </button>

          <button type="button" id="btn-export-xlsx" class="btn btn-secondary">
            ${renderIcon('download', 16)}
            Excel Raporu İndir (.xlsx)
          </button>

          <button type="button" id="btn-print-report" class="btn btn-secondary">
            📄 Dönem Raporu Yazdır / PDF
          </button>

          <button type="button" id="btn-import-json" class="btn btn-secondary">
            ${renderIcon('upload', 16)}
            Yedek Yükle (.json / .denkva / .maas)
          </button>

          <button type="button" id="btn-reset-all" class="btn btn-danger-soft">
            ${renderIcon('rotate-ccw', 16)}
            Tüm Verileri Sıfırla
          </button>
        </div>

        <div style="margin-top:10px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <button type="button" id="btn-toggle-demo" class="btn btn-secondary btn-sm">
            ${isDemo ? "Demo'dan Çık & Gerçek Verilerime Dön" : '👀 Demo Modu ile Önizle'}
          </button>
          <button type="button" id="btn-export-csv" class="tag-reset-btn" title="Ham veri, UTF-8 BOM'lu CSV">Ham CSV (UTF-8) indir</button>
        </div>

        <input id="json-file-input" type="file" accept=".json,.denkva,.maas,application/json" style="display:none;" />
      </section>

      <!-- Hızlı Bağlamsal Atlama Satırı (Tek Sahip Kuralı) -->
      <section class="card quick-links-strip">
        <span class="hint-text">Aradığın araç kendi yerinde:</span>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="chip" id="link-to-themes">🎨 Görünüm Stüdyosu</button>
          <button type="button" class="chip" id="link-to-ai">✨ Asistan & API</button>
          <button type="button" class="chip" id="link-to-buffer">🐷 Tampon & Dönem Kapat</button>
          <button type="button" class="chip" id="link-to-cal">📅 Mini Takvim & Dip Noktası</button>
          <button type="button" class="chip" id="link-to-cmd-palette" title="Her ekrandan Ctrl+K veya Cmd+K ile açılır">⌘ Komut Paleti (Ctrl+K)</button>
          <button type="button" class="chip" id="link-to-onboarding-wizard">✨ Hızlı Kurulum Sihirbazını Aç</button>
          <button type="button" class="chip" id="link-to-guided-tour">🧭 Uygulama Keşif Turunu Başlat</button>
        </div>
      </section>

      <!-- Emek Saati Modu: Tek Sade Anahtar + Aylık Çalışma Saati -->
      <section class="card" style="padding:14px 16px;">
        <div class="list-item" style="padding:0; border:none; background:transparent; flex-wrap:wrap; gap:10px;">
          <div class="list-item-left" style="flex:1; min-width:200px;">
            <span class="cat-badge-icon" style="background:#0ea5e9;">⏱️</span>
            <div>
              <div class="item-title">Emek Saati Modu</div>
              <div class="item-meta">
                ${
                  laborSnap && laborSnap.active
                    ? `Saatlik net emeğin: <strong>${App.Utils.formatMoney(laborSnap.hourlyNetTry, state)}/sa</strong>`
                    : 'Harcamaların kaç saat emeğine denk geldiğini sessizce gösterir.'
                }
              </div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:0.8rem; color:var(--text-secondary);">
              <span>Aylık saat:</span>
              <input id="work-hours-input" class="input" type="number" min="1" max="744" value="${wh.monthlyHours || 180}" style="width:74px; height:32px; padding:0 8px; text-align:center;" />
            </label>
            <label class="switch">
              <input type="checkbox" id="work-hours-toggle" ${wh.enabled ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>
        </div>
      </section>

      <!-- İsteğe Bağlı Yerel PIN Kilidi -->
      <section class="card" style="padding:14px 16px;">
        <div class="list-item" style="padding:0; border:none; background:transparent; flex-wrap:wrap; gap:10px;">
          <div class="list-item-left" style="flex:1; min-width:200px;">
            <span class="cat-badge-icon" style="background:var(--accent-600); color:var(--accent-contrast);">🔒</span>
            <div>
              <div class="item-title">
                Yerel PIN Kilidi
                ${
                  App.Features.PinLock && App.Features.PinLock.isEnabled()
                    ? '<span class="sub-badge" style="margin-left:6px;">Aktif</span>'
                    : ''
                }
              </div>
              <div class="item-meta">
                İsteğe bağlı 4 haneli cihaz içi kilit. PIN düz metin saklanmaz; tuzlu SHA-256 özeti tutulur.
              </div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            ${
              App.Features.PinLock && App.Features.PinLock.isEnabled()
                ? '<button type="button" id="btn-pin-lock-now" class="btn btn-secondary btn-sm">🔒 Şimdi Kilitle</button>'
                : ''
            }
            <button type="button" id="btn-pin-settings" class="btn btn-primary btn-sm">
              ${App.Features.PinLock && App.Features.PinLock.isEnabled() ? 'PIN Ayarları' : 'PIN Oluştur'}
            </button>
          </div>
        </div>
      </section>

      <!-- Gelişmiş Opsiyonel Araçlar: Tek Katlanır Akordeon -->
      <details class="card adv-tools-accordion" ${activeAdvCount > 0 ? 'open' : ''}>
        <summary class="adv-tools-summary">
          <div style="display:flex; align-items:center; gap:8px;">
            ${renderIcon('settings', 18)}
            <strong>Gelişmiş Araçlar</strong>
            <span class="sub-badge">${activeAdvCount} açık</span>
          </div>
          <span class="plan-guide-chevron">Aç / Kapat ▾</span>
        </summary>

        <div class="adv-tools-body">
          <div class="list-stack">
            <div class="list-item">
              <div class="list-item-left">
                <span class="cat-badge-icon" style="background:#2563eb;">${renderIcon('activity', 17)}</span>
                <div>
                  <div class="item-title">"Maaşım Ne Kadar Dayanır?" Projeksiyonu</div>
                  <div class="item-meta">Mevcut hızınızla sonraki maaşa kadar gidişat grafiği.</div>
                </div>
              </div>
              <label class="switch">
                <input type="checkbox" data-toggle-mod="projection" ${mods.projection ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="list-item">
              <div class="list-item-left">
                <span class="cat-badge-icon" style="background:#f59e0b;">${renderIcon('scale', 17)}</span>
                <div>
                  <div class="item-title">"A vs. B" Karşılaştırmalı Senaryo</div>
                  <div class="item-meta">İki farklı harcama veya taksit kararını yan yana kıyaslayın.</div>
                </div>
              </div>
              <label class="switch">
                <input type="checkbox" data-toggle-mod="abCompare" ${mods.abCompare ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="list-item">
              <div class="list-item-left">
                <span class="cat-badge-icon" style="background:#ec4899;">${renderIcon('droplet', 17)}</span>
                <div>
                  <div class="item-title">Sızıntı Radarı</div>
                  <div class="item-meta">Küçük ve sık tekrarlanan harcamaların dönem sonu etkisini yakalar.</div>
                </div>
              </div>
              <label class="switch">
                <input type="checkbox" data-toggle-mod="leakRadar" ${mods.leakRadar ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="list-item">
              <div class="list-item-left">
                <span class="cat-badge-icon" style="background:#0891b2;">${renderIcon('credit-card', 17)}</span>
                <div>
                  <div class="item-title">Sabit Gider & Taksit Takibi</div>
                  <div class="item-meta">Kalan ay sayılı taksitleri ve sabit ödemeleri bütçeye dahil edin.</div>
                </div>
              </div>
              <label class="switch">
                <input type="checkbox" data-toggle-mod="installments" ${mods.installments ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="list-item">
              <div class="list-item-left">
                <span class="cat-badge-icon" style="background:#10b981;">${renderIcon('clipboard', 17)}</span>
                <div>
                  <div class="item-title">Hızlı Metin Yapıştırma (SMS / Ekstre)</div>
                  <div class="item-meta">Banka SMS veya ekstre metninden tutar ayıklayıp tek tıkla ekleyin.</div>
                </div>
              </div>
              <label class="switch">
                <input type="checkbox" data-toggle-mod="quickPaste" ${mods.quickPaste ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>

            <div class="list-item">
              <div class="list-item-left">
                <span class="cat-badge-icon" style="background:#ef4444;">${renderIcon('layers', 17)}</span>
                <div>
                  <div class="item-title">Harcama Öncelik Sırası</div>
                  <div class="item-meta">Sıradaki ödemeleri Kritik ve Ertelenebilir olarak düzenleyin.</div>
                </div>
              </div>
              <label class="switch">
                <input type="checkbox" data-toggle-mod="priorityOrder" ${mods.priorityOrder ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>

          ${mods.projection ? '<div id="mod-mount-projection" class="adv-sub-card"></div>' : ''}
          ${mods.abCompare ? '<div id="mod-mount-abcompare" class="adv-sub-card"></div>' : ''}
          ${mods.leakRadar ? '<div id="mod-mount-leakradar" class="adv-sub-card"></div>' : ''}
          ${mods.installments ? '<div id="mod-mount-installments" class="adv-sub-card"></div>' : ''}
          ${mods.quickPaste ? '<div id="mod-mount-quickpaste" class="adv-sub-card"></div>' : ''}
          ${mods.priorityOrder ? '<div id="mod-mount-priority" class="adv-sub-card"></div>' : ''}
        </div>
      </details>

      <details class="card adv-tools-accordion">
        <summary class="adv-tools-summary">
          <div style="display:flex; align-items:center; gap:8px;">
            ${renderIcon('user', 18)}
            <strong>Hazır Hayat Profilleri</strong>
          </div>
          <span class="plan-guide-chevron">İncele ▾</span>
        </summary>
        <div class="adv-tools-body">
          <div id="profiles-mount"></div>
        </div>
      </details>
    `;

    // Hızlı bağlamsal geçişler
    container.querySelector('#link-to-themes').addEventListener('click', () => {
      if (App.Features.ThemeGallery) App.Features.ThemeGallery.openThemeGalleryModal();
    });
    container.querySelector('#link-to-ai').addEventListener('click', () => {
      if (App.Features.AiDrawer) App.Features.AiDrawer.openAiDrawer();
    });
    container.querySelector('#link-to-buffer').addEventListener('click', () => {
      if (typeof onNavigateFocus === 'function') onNavigateFocus('overview', 'plan');
    });
    container.querySelector('#link-to-cal').addEventListener('click', () => {
      if (typeof onNavigateFocus === 'function') onNavigateFocus('overview', 'today');
    });
    const cmdLink = container.querySelector('#link-to-cmd-palette');
    if (cmdLink) {
      cmdLink.addEventListener('click', () => {
        if (App.Features.CommandPalette) App.Features.CommandPalette.openPalette();
      });
    }
    const onbWizardLink = container.querySelector('#link-to-onboarding-wizard');
    if (onbWizardLink) {
      onbWizardLink.addEventListener('click', () => {
        if (App.Features.OnboardingWizard) App.Features.OnboardingWizard.openWizard({ force: true });
      });
    }
    const guidedTourLink = container.querySelector('#link-to-guided-tour');
    if (guidedTourLink) {
      guidedTourLink.addEventListener('click', () => {
        if (App.Features.GuidedTour) App.Features.GuidedTour.startTour();
      });
    }

    const whToggle = container.querySelector('#work-hours-toggle');
    const whInput = container.querySelector('#work-hours-input');
    if (whToggle) {
      whToggle.addEventListener('change', () => {
        App.Store.setWorkHoursConfig({
          enabled: whToggle.checked,
          monthlyHours: parseInt(whInput.value, 10) || 180,
        });
        App.UI.showToast(whToggle.checked ? 'Emek Saati Modu açıldı.' : 'Emek Saati Modu kapatıldı.');
      });
    }
    if (whInput) {
      whInput.addEventListener('change', () => {
        const val = parseInt(whInput.value, 10);
        if (val > 0) {
          App.Store.setWorkHoursConfig({ monthlyHours: val });
        }
      });
    }

    // Opsiyonel modül anahtarları
    container.querySelectorAll('[data-toggle-mod]').forEach((chk) => {
      chk.addEventListener('change', () => {
        App.Store.toggleModule(chk.dataset.toggleMod);
        App.UI.showToast(chk.checked ? 'Araç açıldı.' : 'Araç kapatıldı.');
      });
    });

    // Açık olan gelişmiş araçları çiz
    if (mods.projection && App.Features.ProjectionModule) {
      App.Features.ProjectionModule.renderProjectionModule(container.querySelector('#mod-mount-projection'));
    }
    if (mods.abCompare && App.Features.AbCompareModule) {
      App.Features.AbCompareModule.renderAbCompareModule(container.querySelector('#mod-mount-abcompare'));
    }
    if (mods.leakRadar && App.Features.LeakRadarModule) {
      App.Features.LeakRadarModule.renderLeakRadarModule(container.querySelector('#mod-mount-leakradar'));
    }
    if (mods.installments && App.Features.InstallmentsModule) {
      App.Features.InstallmentsModule.renderInstallmentsModule(container.querySelector('#mod-mount-installments'));
    }
    if (mods.quickPaste && App.Features.QuickPasteModule) {
      App.Features.QuickPasteModule.renderQuickPasteModule(container.querySelector('#mod-mount-quickpaste'));
    }
    if (mods.priorityOrder && App.Features.PriorityModule) {
      App.Features.PriorityModule.renderPriorityModule(container.querySelector('#mod-mount-priority'));
    }

    const profilesMount = container.querySelector('#profiles-mount');
    if (profilesMount && App.Features.ProfilesModule) {
      App.Features.ProfilesModule.renderProfilesSection(profilesMount);
    }

    // Akıllı yedek hatırlatıcı şeridi butonları
    const smartJsonBtn = container.querySelector('#smart-rem-json');
    if (smartJsonBtn) {
      smartJsonBtn.addEventListener('click', () => {
        App.Backup.exportJson();
        App.UI.showToast('JSON yedek dosyası indirildi.');
      });
    }
    const smartVaultBtn = container.querySelector('#smart-rem-vault');
    if (smartVaultBtn) {
      smartVaultBtn.addEventListener('click', () => {
        if (App.CryptoBackup) App.CryptoBackup.openExportEncryptedModal();
      });
    }
    const smartDismissBtn = container.querySelector('#smart-rem-dismiss');
    if (smartDismissBtn) {
      smartDismissBtn.addEventListener('click', () => {
        App.Store.snoozeBackupReminder(7);
        App.UI.showToast('Yedek hatırlatması 7 gün ertelendi.');
      });
    }

    const printRepBtn = container.querySelector('#btn-print-report');
    if (printRepBtn) {
      printRepBtn.addEventListener('click', () => {
        if (App.PrintReport) App.PrintReport.printActivePeriodReport();
      });
    }

    const pinSettingsBtn = container.querySelector('#btn-pin-settings');
    if (pinSettingsBtn) {
      pinSettingsBtn.addEventListener('click', () => {
        if (App.Features.PinLock) App.Features.PinLock.openPinSettingsModal();
      });
    }
    const pinLockNowBtn = container.querySelector('#btn-pin-lock-now');
    if (pinLockNowBtn) {
      pinLockNowBtn.addEventListener('click', () => {
        if (App.Features.PinLock) App.Features.PinLock.lockNow();
      });
    }

    // Yedekleme butonları
    container.querySelector('#btn-export-json').addEventListener('click', () => {
      App.Backup.exportJson();
      App.UI.showToast('JSON yedek dosyası indirildi.');
    });

    const vaultBtn = container.querySelector('#btn-export-vault');
    if (vaultBtn) {
      vaultBtn.addEventListener('click', () => {
        if (App.CryptoBackup) App.CryptoBackup.openExportEncryptedModal();
      });
    }

    const xlsxBtn = container.querySelector('#btn-export-xlsx');
    xlsxBtn.addEventListener('click', async () => {
      if (!App.ExcelExport) {
        App.UI.showToast('Excel modülü yüklenemedi, sayfayı yenileyin.');
        return;
      }
      const originalHtml = xlsxBtn.innerHTML;
      xlsxBtn.disabled = true;
      xlsxBtn.textContent = 'Rapor hazırlanıyor...';
      try {
        const fileName = await App.ExcelExport.exportReport();
        App.UI.showToast('Excel raporu indirildi: ' + fileName);
      } catch (err) {
        App.UI.showToast('Excel raporu oluşturulamadı: ' + ((err && err.message) || 'Bilinmeyen hata'));
      } finally {
        if (xlsxBtn.isConnected) {
          xlsxBtn.disabled = false;
          xlsxBtn.innerHTML = originalHtml;
        }
      }
    });

    const demoBtn = container.querySelector('#btn-toggle-demo');
    if (demoBtn && App.Features.DemoMode) {
      demoBtn.addEventListener('click', () => {
        if (App.Features.DemoMode.isDemoMode()) {
          App.Features.DemoMode.exitDemoMode();
        } else {
          App.Features.DemoMode.enterDemoMode();
        }
      });
    }

    container.querySelector('#btn-export-csv').addEventListener('click', () => {
      App.Backup.exportCsv();
      App.UI.showToast('CSV dökümü indirildi.');
    });

    const fileInput = container.querySelector('#json-file-input');
    container.querySelector('#btn-import-json').addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      App.Backup.importJsonFile(file, (ok, msg) => {
        App.UI.showToast(msg);
      });
    });

    container.querySelector('#btn-reset-all').addEventListener('click', () => {
      const html = `
        <div class="form-grid">
          <p style="margin:0; font-size:0.9rem; color:var(--text-secondary);">
            Bu işlem cihazınızda kayıtlı <strong>tüm gelir, gider, kategori, abonelik ve taksit verilerini</strong> kalıcı olarak siler ve uygulamayı başlangıç haline döndürür.
          </p>
          <p class="hint-text" style="margin:0;">
            Devam etmeden önce isterseniz "JSON Yedek İndir" ile yedeğinizi alabilirsiniz.
          </p>
          <div class="modal-actions">
            <button type="button" id="reset-cancel-btn" class="btn btn-secondary">Vazgeç</button>
            <button type="button" id="reset-confirm-btn" class="btn btn-danger-soft">Evet, Tümünü Sıfırla</button>
          </div>
        </div>
      `;
      App.UI.openModal('Tüm Verileri Sıfırla?', html, (root, close) => {
        root.querySelector('#reset-cancel-btn').addEventListener('click', close);
        root.querySelector('#reset-confirm-btn').addEventListener('click', () => {
          App.Store.resetAllData();
          App.UI.showToast('Tüm veriler sıfırlandı.');
          close();
        });
      });
    });
  }

  App.Features = App.Features || {};
  App.Features.ToolsAndBackup = { renderToolsAndBackupView };
})(window);
