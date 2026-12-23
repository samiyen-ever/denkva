/* ==========================================================================
   MaaşAkışı - Yaklaşan Ödemeler İçin RFC-5545 Takvim İhracı (.ics)
   Sunucusuz, %100 yerel — Google / Apple / Outlook takvimine 1 gün önceden
   hatırlatmalı etkinlikler olarak aktarılır.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});

  function escapeIcsText(str) {
    return String(str == null ? '' : str)
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  function toYmdBasic(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
  }

  function nextDayYmdBasic(dateObj) {
    const next = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + 1);
    return toYmdBasic(next);
  }

  function parseIsoLocal(iso) {
    const p = String(iso || '').split('-');
    if (p.length !== 3) return null;
    const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return isNaN(d.getTime()) ? null : d;
  }

  function buildUpcomingCalendarEvents() {
    const snap = App.Hub ? App.Hub.getSnapshot() : null;
    if (!snap) return [];
    const state = snap.state;
    const { formatMoney } = App.Utils;
    const isPriv = App.Utils.isPrivacyMode && App.Utils.isPrivacyMode();
    const todayIso = App.Utils.getTodayIso();
    const items = [];

    // 1. Nakit Dip Radarı'ndaki yaklaşan 30 günlük çıkışlar (kart son ödeme, abonelik, taksit)
    ((snap.timeline && snap.timeline.events) || []).forEach((ev, idx) => {
      if (!ev || ev.type === 'income' || !ev.date) return;
      const amtStr = isPriv ? '' : ` — ${formatMoney(ev.amountTry, state)}`;
      items.push({
        uid: `denkva-tl-${idx}-${toYmdBasic(ev.date)}@denkva.local`,
        date: ev.date,
        summary: `Denkva: ${ev.title}${amtStr}`,
        description: isPriv
          ? `${ev.title} yaklaşan ödeme hatırlatması (Tutar gizlilik modu nedeniyle gizlendi).`
          : `${ev.title} (${formatMoney(ev.amountTry, state)}) son ödeme hatırlatması.`,
      });
    });

    // 2. Tarihi olan "Sıradaki" (upcoming) giderler
    (state.expenses || []).forEach((exp) => {
      if (exp.status !== 'upcoming' || !exp.date || exp.date < todayIso) return;
      const dt = parseIsoLocal(exp.date);
      if (!dt) return;
      const amtStr = isPriv ? '' : ` — ${formatMoney(exp.amountTry, state)}`;
      items.push({
        uid: `denkva-exp-${exp.id}@denkva.local`,
        date: dt,
        summary: `Denkva: ${exp.title}${amtStr}`,
        description: isPriv
          ? `Sıradaki gider hatırlatması: ${exp.title}`
          : `Sıradaki gider: ${exp.title} (${formatMoney(exp.amountTry, state)})`,
      });
    });

    // 3. Beklenen tarihi olan açık Alacaklarım
    (state.receivables || []).forEach((rec) => {
      if (rec.status === 'collected' || !rec.expectedDate || rec.expectedDate < todayIso) return;
      const dt = parseIsoLocal(rec.expectedDate);
      if (!dt) return;
      const amtStr = isPriv ? '' : ` (+${formatMoney(rec.amountTry, state)})`;
      items.push({
        uid: `denkva-rec-${rec.id}@denkva.local`,
        date: dt,
        summary: `Denkva Alacak: ${rec.title}${amtStr}`,
        description: isPriv
          ? `Beklenen alacak hatırlatması: ${rec.title}`
          : `Beklenen alacak: ${rec.title} (+${formatMoney(rec.amountTry, state)})`,
      });
    });

    items.sort((a, b) => a.date.getTime() - b.date.getTime());
    return items;
  }

  function buildIcsContent(events) {
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Denkva//v2 Offline Budget//TR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Denkva Yaklaşan Ödemeler',
    ];

    events.forEach((ev) => {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${ev.uid}`);
      lines.push(`DTSTAMP:${nowStamp}`);
      lines.push(`DTSTART;VALUE=DATE:${toYmdBasic(ev.date)}`);
      lines.push(`DTEND;VALUE=DATE:${nextDayYmdBasic(ev.date)}`);
      lines.push(`SUMMARY:${escapeIcsText(ev.summary)}`);
      lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(ev.summary)}`);
      lines.push('TRIGGER:-P1D');
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function exportUpcomingPaymentsIcs() {
    const events = buildUpcomingCalendarEvents();
    if (events.length === 0) {
      return { ok: false, count: 0, error: 'Önümüzdeki 30 günde takvime aktarılacak yaklaşan ödeme bulunamadı.' };
    }
    const content = buildIcsContent(events);
    const filename = `denkva-odemeler-${App.Utils.getTodayIso()}.ics`;
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, count: events.length, filename, content };
  }

  App.CalendarExport = {
    buildUpcomingCalendarEvents,
    buildIcsContent,
    exportUpcomingPaymentsIcs,
  };
})(window);
