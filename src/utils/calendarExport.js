/* ==========================================================================
   MaaşAkışı - Yaklaşan Ödemeler İçin RFC-5545 Takvim İhracı (.ics)
   Sunucusuz, %100 yerel — Google / Apple / Outlook takvimine 1 gün önceden
   hatırlatmalı etkinlikler olarak aktarılır.
   ========================================================================== */
(function (global) {
  const App = (global.MaasAkisi = global.MaasAkisi || {});
  const tt = (k, p) => (App.I18n ? App.I18n.t(k, p) : k);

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
          ? tt('calExtra.tlDescPriv', { title: ev.title })
          : tt('calExtra.tlDesc', { title: ev.title, amount: formatMoney(ev.amountTry, state) }),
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
          ? tt('calExtra.expDescPriv', { title: exp.title })
          : tt('calExtra.expDesc', { title: exp.title, amount: formatMoney(exp.amountTry, state) }),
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
        summary: tt('calExtra.recSummary', { title: rec.title }) + amtStr,
        description: isPriv
          ? tt('calExtra.recDescPriv', { title: rec.title })
          : tt('calExtra.recDesc', { title: rec.title, amount: formatMoney(rec.amountTry, state) }),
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
      'X-WR-CALNAME:' + tt('calendar.upcomingCalName'),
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
      return { ok: false, count: 0, error: tt('calExtra.noUpcomingError') };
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

  function exportSubscriptionsIcs() {
    const state = App.Store.getState();
    const { formatMoney, getPaydayCountdown } = App.Utils;
    const isPriv = App.Utils.isPrivacyMode && App.Utils.isPrivacyMode();
    const todayIso = App.Utils.getTodayIso();
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const subs = (state.subscriptions || []).filter((s) => {
      const st = s.status || (s.active === false ? 'paused' : 'active');
      return st === 'active' || st === 'trial';
    });

    if (subs.length === 0) {
      return { ok: false, count: 0, error: tt('calExtra.noActiveSubsError') };
    }

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Denkva//v2 Subscriptions Calendar//TR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + tt('calendar.calName'),
    ];

    let count = 0;
    subs.forEach((sub) => {
      const st = sub.status || (sub.active === false ? 'paused' : 'active');
      const myCycleTry = App.Store.getSubscriptionMyCycleTry
        ? App.Store.getSubscriptionMyCycleTry(sub, state)
        : Number(sub.amountTry) || 0;
      const amtStr = isPriv ? '' : ` — ${formatMoney(myCycleTry, state)}`;
      const titleBase = sub.planName ? `${sub.name} (${sub.planName})` : sub.name;

      if (st === 'trial' && sub.trialEndDate && sub.trialEndDate >= todayIso) {
        const dt = parseIsoLocal(sub.trialEndDate);
        if (dt) {
          const summary = tt('calendar.trialEvent', { title: titleBase }) + amtStr;
          lines.push('BEGIN:VEVENT');
          lines.push(`UID:denkva-trial-${sub.id}@denkva.local`);
          lines.push(`DTSTAMP:${nowStamp}`);
          lines.push(`DTSTART;VALUE=DATE:${toYmdBasic(dt)}`);
          lines.push(`DTEND;VALUE=DATE:${nextDayYmdBasic(dt)}`);
          lines.push(`SUMMARY:${escapeIcsText(summary)}`);
          lines.push(`DESCRIPTION:${escapeIcsText(tt('calExtra.trialDesc'))}`);
          lines.push('BEGIN:VALARM');
          lines.push('ACTION:DISPLAY');
          lines.push(`DESCRIPTION:${escapeIcsText(summary)}`);
          lines.push('TRIGGER:-P1D');
          lines.push('END:VALARM');
          lines.push('END:VEVENT');
          count++;
        }
        return;
      }

      // Aktif abonelik yenileme tarihi + RRULE
      const cd = getPaydayCountdown(sub.renewalDay || 1);
      const dt = cd && cd.targetDate ? cd.targetDate : new Date();
      let rrule = 'FREQ=MONTHLY';
      if (sub.billingCycle === 'yearly') {
        rrule = 'FREQ=YEARLY';
      } else if (sub.billingCycle === 'quarterly') {
        rrule = 'FREQ=MONTHLY;INTERVAL=3';
      }
      const summary = tt('calendar.subEvent', { title: titleBase }) + amtStr;
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:denkva-sub-${sub.id}@denkva.local`);
      lines.push(`DTSTAMP:${nowStamp}`);
      lines.push(`DTSTART;VALUE=DATE:${toYmdBasic(dt)}`);
      lines.push(`DTEND;VALUE=DATE:${nextDayYmdBasic(dt)}`);
      lines.push(`RRULE:${rrule}`);
      lines.push(`SUMMARY:${escapeIcsText(summary)}`);
      lines.push(`DESCRIPTION:${escapeIcsText(tt('calExtra.subDesc', { title: titleBase }))}`);
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(summary)}`);
      lines.push('TRIGGER:-P1D');
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
      count++;
    });

    if (count === 0) {
      return { ok: false, count: 0, error: tt('calExtra.noValidSubDatesError') };
    }

    lines.push('END:VCALENDAR');
    const content = lines.join('\r\n') + '\r\n';
    const filename = `denkva-abonelikler-${todayIso}.ics`;
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, count, filename, content };
  }

  App.CalendarExport = {
    buildUpcomingCalendarEvents,
    buildIcsContent,
    exportUpcomingPaymentsIcs,
    exportSubscriptionsIcs,
  };
})(window);
