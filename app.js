/* Look Forward To — vanilla JS, no dependencies. */
(function () {
  "use strict";

  const CATS = {
    trip:      { label: "Trip",       emoji: "✈️", cssVar: "--cat-trip",      pastelVar: "--cat-trip-pastel" },
    concert:   { label: "Concert",    emoji: "🎵", cssVar: "--cat-concert",   pastelVar: "--cat-concert-pastel" },
    milestone: { label: "Milestone",  emoji: "🏠", cssVar: "--cat-milestone", pastelVar: "--cat-milestone-pastel" },
    task:      { label: "Prep task",  emoji: "📝", cssVar: "--cat-task",      pastelVar: "--cat-task-pastel" },
    other:     { label: "Other",      emoji: "🎉", cssVar: "--cat-other",     pastelVar: "--cat-other-pastel" },
  };
  // Distinct pastel color per event, cycling if there are more events than colors.
  const EVENT_PALETTE = [
    "#cfe3fb", // blue
    "#fbdbe9", // pink
    "#e1d7f7", // purple
    "#d3f2df", // green
    "#faf0c5", // yellow
    "#fbe3d0", // peach
    "#cdeee7", // teal
    "#f0d7f5", // orchid
    "#fbd4d4", // coral
    "#d7dcf7", // indigo
    "#dcf0d0", // light green
    "#f7dde3", // rose
    "#e7ded2", // tan
  ];
  const CUSTOM_KEY = "lookForwardTo.customEvents";
  const DONE_KEY = "lookForwardTo.done";
  const OVERRIDES_KEY = "lookForwardTo.dateOverrides";
  const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const DOW = ["Mo","Tu","We","Th","Fr","Sa","Su"];

  function parseDate(s) { return new Date(s + "T00:00:00"); }
  function startOfDay(d) { const c = new Date(d); c.setHours(0,0,0,0); return c; }
  function today() { return startOfDay(new Date()); }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
  function weeksAndDaysText(days) {
    const weeks = Math.floor(days / 7);
    const rest = days % 7;
    let text = `${weeks} week${weeks === 1 ? "" : "s"}`;
    if (rest > 0) text += `, ${rest} day${rest === 1 ? "" : "s"}`;
    return text;
  }
  function fmtDate(s) {
    return parseDate(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }
  function fmtDateObj(d) {
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }
  function isoDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  // The nth (1-based) occurrence of `weekday` (0=Sun..6=Sat) in a given month.
  function nthWeekdayOfMonth(year, month, weekday, n) {
    const first = new Date(year, month, 1);
    const offset = (weekday - first.getDay() + 7) % 7;
    return new Date(year, month, 1 + offset + (n - 1) * 7);
  }
  function recurrenceDatesInRange(recurrence, rangeStart, rangeEnd) {
    const dates = [];
    let cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
    const boundary = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), 1);
    while (cursor <= boundary) {
      const d = nthWeekdayOfMonth(cursor.getFullYear(), cursor.getMonth(), recurrence.weekday, recurrence.n);
      if (d >= rangeStart && d <= rangeEnd) dates.push(d);
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    return dates;
  }
  function nextRecurrenceDate(recurrence, fromDate) {
    let cursor = new Date(fromDate.getFullYear(), fromDate.getMonth(), 1);
    for (let i = 0; i < 24; i++) {
      const d = nthWeekdayOfMonth(cursor.getFullYear(), cursor.getMonth(), recurrence.weekday, recurrence.n);
      if (d >= fromDate) return d;
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    return fromDate;
  }
  function catMeta(cat) { return CATS[cat] || CATS.other; }
  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  function loadCustom() {
    try { return JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]"); }
    catch (e) { return []; }
  }
  function saveCustom(list) { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list)); }

  function loadDone() {
    try { return JSON.parse(localStorage.getItem(DONE_KEY) || "{}"); }
    catch (e) { return {}; }
  }
  function saveDone(map) { localStorage.setItem(DONE_KEY, JSON.stringify(map)); }

  function loadOverrides() {
    try { return JSON.parse(localStorage.getItem(OVERRIDES_KEY) || "{}"); }
    catch (e) { return {}; }
  }
  function saveOverrides(map) { localStorage.setItem(OVERRIDES_KEY, JSON.stringify(map)); }

  let seedEvents = [];
  let customEvents = loadCustom();
  let doneMap = loadDone();
  let overrides = loadOverrides();
  let calMonth = today().getMonth();
  let calYear = today().getFullYear();
  let selectedDay = null;

  function allTopLevelEvents() {
    return [...seedEvents, ...customEvents];
  }

  // Dragging a day box to a new date stores an override keyed by occurrence id
  // (the event's own id for one-off events, "id::originalDate" for a recurring
  // instance) rather than mutating the event definition, since seed events come
  // from a read-only JSON file. Multi-day events store both a new start and end
  // (shifted by the same amount) so dragging preserves the trip's length.
  function moveEventTo(occurrenceId, newDateStr, newEndDateStr) {
    overrides[occurrenceId] = newEndDateStr ? { date: newDateStr, endDate: newEndDateStr } : newDateStr;
    saveOverrides(overrides);
    render();
  }
  // Resolves an occurrence's natural start/end against any stored override.
  function resolveOccurrence(occurrenceId, naturalStart, naturalEnd) {
    const o = overrides[occurrenceId];
    if (!o) return { start: naturalStart, end: naturalEnd || naturalStart };
    if (typeof o === "string") return { start: parseDate(o), end: naturalEnd ? parseDate(o) : parseDate(o) };
    return { start: parseDate(o.date), end: o.endDate ? parseDate(o.endDate) : parseDate(o.date) };
  }

  // Each top-level event gets its own pastel color, by its order among all events.
  function eventColor(id) {
    const idx = allTopLevelEvents().findIndex(ev => ev.id === id);
    return EVENT_PALETTE[(idx < 0 ? 0 : idx) % EVENT_PALETTE.length];
  }

  // Flatten every event and task into one list of dated items for the calendar / agenda.
  // Recurring events are expanded into individual dated instances within a window
  // around the currently-viewed months (padded by a month on each side so the
  // agenda for a visible day always has what it needs).
  function allItems() {
    const items = [];
    const rangeStart = new Date(calYear, calMonth - 1, 1);
    const rangeEnd = new Date(calYear, calMonth + CAL_MONTHS_SHOWN + 1, 0);

    for (const ev of allTopLevelEvents()) {
      if (ev.recurrence) {
        for (const natural of recurrenceDatesInRange(ev.recurrence, rangeStart, rangeEnd)) {
          const occId = `${ev.id}::${isoDate(natural)}`;
          const { start } = resolveOccurrence(occId, natural, null);
          items.push({ id: occId, baseId: ev.id, title: ev.title, date: isoDate(start), category: ev.category, emoji: ev.emoji, fun: ev.fun, notes: ev.notes, isTask: false, custom: !!ev.custom, color: eventColor(ev.id), draggable: true });
        }
      } else {
        const occId = ev.id;
        const { start, end } = resolveOccurrence(occId, parseDate(ev.date), ev.endDate ? parseDate(ev.endDate) : null);
        items.push({ id: occId, baseId: ev.id, title: ev.title, date: isoDate(start), endDate: ev.endDate ? isoDate(end) : undefined, category: ev.category, emoji: ev.emoji, fun: ev.fun, notes: ev.notes, isTask: false, custom: !!ev.custom, color: eventColor(ev.id), draggable: true });
        for (const t of (ev.tasks || [])) {
          items.push({ id: t.id, title: t.title, date: t.date, category: "task", fun: false, isTask: true, parentTitle: ev.title, parentId: ev.id, color: cssVar(CATS.task.pastelVar), draggable: false });
        }
      }
    }
    return items;
  }

  function isDone(id) { return !!doneMap[id]; }
  function toggleDone(id) {
    doneMap[id] = !doneMap[id];
    saveDone(doneMap);
    render();
  }

  // ---------- Countdown cards ----------
  function renderCountdowns() {
    const grid = document.getElementById("countdown-grid");
    const emptyMsg = document.getElementById("countdown-empty");
    grid.innerHTML = "";

    const t = today();
    const upcoming = allTopLevelEvents()
      .map(ev => {
        let start, end;
        if (ev.recurrence) {
          const natural = nextRecurrenceDate(ev.recurrence, t);
          const occId = `${ev.id}::${isoDate(natural)}`;
          ({ start, end } = resolveOccurrence(occId, natural, null));
        } else {
          ({ start, end } = resolveOccurrence(ev.id, parseDate(ev.date), ev.endDate ? parseDate(ev.endDate) : null));
        }
        return { ev, start, end };
      })
      .filter(({ end }) => end >= t)
      .sort((a, b) => a.start - b.start);

    if (upcoming.length === 0) {
      emptyMsg.hidden = false;
      return;
    }
    emptyMsg.hidden = true;

    for (const { ev, start, end } of upcoming) {
      const meta = catMeta(ev.category);
      const card = document.createElement("div");
      card.className = "countdown-card";
      card.style.setProperty("--cat-color", eventColor(ev.id));

      let bigNumber, bigLabel, bigNumberClass = "cc-days";
      const untilStart = daysBetween(t, start);
      if (ev.endDate && t >= start && t <= end) {
        const dayNum = daysBetween(start, t) + 1;
        const totalDays = daysBetween(start, end) + 1;
        bigNumber = "Now";
        bigLabel = `Day ${dayNum} of ${totalDays}`;
      } else if (untilStart === 0) {
        bigNumber = "Today!";
        bigLabel = "";
      } else if (untilStart >= 7) {
        bigNumber = weeksAndDaysText(untilStart);
        bigLabel = `to go · ${untilStart} days`;
        bigNumberClass = "cc-days cc-days-phrase";
      } else {
        bigNumber = untilStart;
        bigLabel = untilStart === 1 ? "day to go" : "days to go";
      }

      const dateLabel = ev.endDate ? `${fmtDateObj(start)} – ${fmtDateObj(end)}` : fmtDateObj(start);

      card.innerHTML = `
        <div class="cc-cat">${ev.emoji || meta.emoji} ${meta.label}${ev.fun ? "" : " · chore"}</div>
        <div class="cc-title">${escapeHtml(ev.title)}</div>
        <div class="${bigNumberClass}">${bigNumber}</div>
        <div class="cc-days-label">${bigLabel}</div>
        <div class="cc-date">${dateLabel}</div>
        ${ev.notes ? `<div class="cc-notes">${escapeHtml(ev.notes)}</div>` : ""}
      `;

      const tasks = ev.tasks || [];
      if (tasks.length) {
        const wrap = document.createElement("div");
        wrap.className = "cc-tasks";
        for (const task of tasks) {
          const td = daysBetween(t, parseDate(task.date));
          const done = isDone(task.id);
          const row = document.createElement("label");
          row.className = "cc-task" + (done ? " done" : "");
          const dayText = done ? "done" : td === 0 ? "today" : td > 0 ? `in ${td}d` : `${-td}d ago`;
          row.innerHTML = `<input type="checkbox" ${done ? "checked" : ""}> ${escapeHtml(task.title)} <span class="cc-task-days">(${dayText})</span>`;
          row.querySelector("input").addEventListener("change", () => toggleDone(task.id));
          wrap.appendChild(row);
        }
        card.appendChild(wrap);
      }

      grid.appendChild(card);
    }
  }

  // ---------- Add form ----------
  function renderCustomList() {
    const wrap = document.getElementById("custom-list");
    wrap.innerHTML = "";
    customEvents.forEach((ev, i) => {
      const meta = catMeta(ev.category);
      const row = document.createElement("div");
      row.className = "custom-item";
      row.innerHTML = `<span>${ev.emoji || meta.emoji} ${escapeHtml(ev.title)} — ${fmtDate(ev.date)}</span>`;
      const del = document.createElement("button");
      del.textContent = "Remove";
      del.addEventListener("click", () => {
        customEvents.splice(i, 1);
        saveCustom(customEvents);
        render();
      });
      row.appendChild(del);
      wrap.appendChild(row);
    });
  }

  function setupForm() {
    const form = document.getElementById("add-form");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const title = document.getElementById("f-title").value.trim();
      const date = document.getElementById("f-date").value;
      const category = document.getElementById("f-category").value;
      const fun = document.getElementById("f-fun").checked;
      const notes = document.getElementById("f-notes").value.trim();
      if (!title || !date) return;

      customEvents.push({
        id: "custom-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
        title, date, category, fun, notes, custom: true, tasks: [],
      });
      saveCustom(customEvents);
      form.reset();
      document.getElementById("f-fun").checked = true;
      render();
    });
  }

  // ---------- Calendar ----------
  const CAL_MONTHS_SHOWN = 4;
  const CAL_MAX_ITEMS_PER_DAY = 4;

  // Drag a day box to a new date to reschedule it. Multi-day trips and prep
  // tasks aren't draggable (their id.draggable is false), everything else is.
  // cellDate is the specific day this box is rendered on (a multi-day event's
  // box appears on several days) — it's the drag "handle" used to compute how
  // far the whole event should shift when dropped elsewhere.
  function setupItemDrag(el, it, cellDate) {
    if (!it.draggable) return;
    el.draggable = true;
    el.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", JSON.stringify({ id: it.id, sourceDate: isoDate(cellDate) }));
      e.dataTransfer.effectAllowed = "move";
      el.classList.add("dragging");
    });
    el.addEventListener("dragend", () => el.classList.remove("dragging"));
  }

  function renderMiniMonth(container, year, month, items, t) {
    const monthBox = document.createElement("div");
    monthBox.className = "mini-month";

    const label = document.createElement("div");
    label.className = "mini-month-label";
    label.textContent = `${MONTH_NAMES[month]} ${year}`;
    monthBox.appendChild(label);

    const grid = document.createElement("div");
    grid.className = "calendar-grid";

    for (const d of DOW) {
      const cell = document.createElement("div");
      cell.className = "cal-dow";
      cell.textContent = d;
      grid.appendChild(cell);
    }

    const firstOfMonth = new Date(year, month, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < startOffset; i++) {
      const cell = document.createElement("div");
      cell.className = "cal-day empty";
      grid.appendChild(cell);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(year, month, day);
      const dayItems = items.filter(it => {
        const s = parseDate(it.date);
        const e = it.endDate ? parseDate(it.endDate) : s;
        return cellDate >= s && cellDate <= e;
      });

      const cell = document.createElement("div");
      cell.className = "cal-day";
      if (daysBetween(t, cellDate) === 0) cell.classList.add("today");
      if (cellDate < t) cell.classList.add("past");
      cell.innerHTML = `<span class="cal-daynum">${day}</span>`;

      if (dayItems.length === 1) {
        // The common case: one event fills the whole cell with color.
        const it = dayItems[0];
        const meta = catMeta(it.category);
        const box = document.createElement("div");
        box.className = "cal-item cal-item-fill" + (it.draggable ? " cal-item-draggable" : "");
        box.style.setProperty("--item-color", it.color || cssVar(meta.pastelVar));
        box.title = it.draggable ? `${it.title} (drag to reschedule)` : it.title;
        box.innerHTML = `<span class="cal-item-emoji">${it.emoji || meta.emoji}</span><span class="cal-item-text">${escapeHtml(it.title)}</span>`;
        setupItemDrag(box, it, cellDate);
        cell.appendChild(box);
      } else if (dayItems.length > 1) {
        // Rare multi-event day: compact solid chips instead of full-box fills.
        const list = document.createElement("div");
        list.className = "cal-item-list";
        const shown = dayItems.slice(0, CAL_MAX_ITEMS_PER_DAY);
        for (const it of shown) {
          const meta = catMeta(it.category);
          const row = document.createElement("div");
          row.className = "cal-item cal-item-compact" + (it.draggable ? " cal-item-draggable" : "");
          row.style.setProperty("--item-color", it.color || cssVar(meta.pastelVar));
          row.title = it.draggable ? `${it.title} (drag to reschedule)` : it.title;
          row.innerHTML = `<span class="cal-item-emoji">${it.emoji || meta.emoji}</span><span class="cal-item-text">${escapeHtml(it.title)}</span>`;
          setupItemDrag(row, it, cellDate);
          list.appendChild(row);
        }
        if (dayItems.length > shown.length) {
          const more = document.createElement("div");
          more.className = "cal-item-more";
          more.textContent = `+${dayItems.length - shown.length} more`;
          list.appendChild(more);
        }
        cell.appendChild(list);
      }

      cell.addEventListener("click", () => {
        selectedDay = new Date(year, month, day);
        renderAgenda();
      });
      cell.addEventListener("dragover", (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        cell.classList.add("drag-over");
      });
      cell.addEventListener("dragleave", () => cell.classList.remove("drag-over"));
      cell.addEventListener("drop", (e) => {
        e.preventDefault();
        cell.classList.remove("drag-over");
        const raw = e.dataTransfer.getData("text/plain");
        if (!raw) return;
        let payload;
        try { payload = JSON.parse(raw); } catch (err) { return; }
        const deltaDays = daysBetween(parseDate(payload.sourceDate), cellDate);
        if (deltaDays === 0) return;
        const dragged = items.find(x => x.id === payload.id);
        if (!dragged) return;
        const newStart = new Date(parseDate(dragged.date));
        newStart.setDate(newStart.getDate() + deltaDays);
        let newEndStr = null;
        if (dragged.endDate) {
          const newEnd = new Date(parseDate(dragged.endDate));
          newEnd.setDate(newEnd.getDate() + deltaDays);
          newEndStr = isoDate(newEnd);
        }
        moveEventTo(payload.id, isoDate(newStart), newEndStr);
      });
      grid.appendChild(cell);
    }

    monthBox.appendChild(grid);
    container.appendChild(monthBox);
  }

  function renderCalendar() {
    const quadTop = document.getElementById("calendar-quad-top");
    const quadBottom = document.getElementById("calendar-quad-bottom");
    const label = document.getElementById("cal-month-label");
    quadTop.innerHTML = "";
    quadBottom.innerHTML = "";

    const items = allItems();
    const t = today();

    const lastMonth = calMonth + (CAL_MONTHS_SHOWN - 1);
    const lastDate = new Date(calYear, lastMonth, 1);
    label.textContent = `${MONTH_NAMES[calMonth]} ${calYear} – ${MONTH_NAMES[lastDate.getMonth()]} ${lastDate.getFullYear()}`;

    const half = CAL_MONTHS_SHOWN / 2;
    for (let i = 0; i < CAL_MONTHS_SHOWN; i++) {
      const d = new Date(calYear, calMonth + i, 1);
      renderMiniMonth(i < half ? quadTop : quadBottom, d.getFullYear(), d.getMonth(), items, t);
    }
  }

  function renderAgenda() {
    const box = document.getElementById("day-agenda");
    if (!selectedDay) { box.hidden = true; return; }
    const items = allItems().filter(it => {
      const s = parseDate(it.date);
      const e = it.endDate ? parseDate(it.endDate) : s;
      return selectedDay >= s && selectedDay <= e;
    });
    box.hidden = false;
    const heading = selectedDay.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    if (items.length === 0) {
      box.innerHTML = `<h3>${heading}</h3><p class="empty-msg">Nothing scheduled.</p>`;
      return;
    }
    const rows = items.map(it => {
      const meta = catMeta(it.category);
      const sub = it.isTask ? ` <span style="color:var(--text-muted)">(prep for ${escapeHtml(it.parentTitle)})</span>` : "";
      return `<div class="day-agenda-item">${it.emoji || meta.emoji} <strong>${escapeHtml(it.title)}</strong>${sub}</div>`;
    }).join("");
    box.innerHTML = `<h3>${heading}</h3>${rows}`;
  }

  // ---------- Monthly fun counts ----------
  function renderMonthlyCounts() {
    const wrap = document.getElementById("monthly-counts");
    wrap.innerHTML = "";
    const t = today();
    const months = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(t.getFullYear(), t.getMonth() + i, 1);
      months.push({ year: d.getFullYear(), month: d.getMonth(), count: 0, funDays: 0 });
    }

    const rangeStart = new Date(t.getFullYear(), t.getMonth(), 1);
    const lastMonth = months[months.length - 1];
    const rangeEnd = new Date(lastMonth.year, lastMonth.month + 1, 0);

    const funOccurrences = [];
    for (const ev of allTopLevelEvents()) {
      if (!ev.fun) continue;
      if (ev.recurrence) {
        for (const natural of recurrenceDatesInRange(ev.recurrence, rangeStart, rangeEnd)) {
          const { start, end } = resolveOccurrence(`${ev.id}::${isoDate(natural)}`, natural, null);
          funOccurrences.push({ start, end });
        }
      } else {
        const { start, end } = resolveOccurrence(ev.id, parseDate(ev.date), ev.endDate ? parseDate(ev.endDate) : null);
        funOccurrences.push({ start, end });
      }
    }

    for (const { start } of funOccurrences) {
      const m = months.find(mo => mo.year === start.getFullYear() && mo.month === start.getMonth());
      if (m) m.count++;
    }

    for (const m of months) {
      const daysInMonth = new Date(m.year, m.month + 1, 0).getDate();
      for (let day = 1; day <= daysInMonth; day++) {
        const cellDate = new Date(m.year, m.month, day);
        if (funOccurrences.some(({ start, end }) => cellDate >= start && cellDate <= end)) m.funDays++;
      }
    }

    const max = Math.max(1, ...months.map(m => m.funDays));
    for (const m of months) {
      const row = document.createElement("div");
      row.className = "monthly-row";
      const pct = Math.round((m.funDays / max) * 100);
      const eventLabel = m.count === 1 ? "event" : "events";
      const dayLabel = m.funDays === 1 ? "day" : "days";
      row.innerHTML = `
        <span>${MONTH_NAMES[m.month]} ${m.year}</span>
        <span class="monthly-bar-track"><span class="monthly-bar-fill" style="width:${pct}%"></span></span>
        <span class="monthly-n">${m.count} ${eventLabel} · ${m.funDays} ${dayLabel}</span>
      `;
      wrap.appendChild(row);
    }
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function render() {
    renderCountdowns();
    renderCustomList();
    renderCalendar();
    renderAgenda();
    renderMonthlyCounts();
  }

  function shiftCalendar(delta) {
    const d = new Date(calYear, calMonth + delta, 1);
    calYear = d.getFullYear();
    calMonth = d.getMonth();
    selectedDay = null;
    renderCalendar();
    renderAgenda();
  }

  function goToToday() {
    calMonth = today().getMonth();
    calYear = today().getFullYear();
    selectedDay = null;
    renderCalendar();
    renderAgenda();
  }

  function setupCalendarNav() {
    document.getElementById("cal-prev").addEventListener("click", () => shiftCalendar(-CAL_MONTHS_SHOWN));
    document.getElementById("cal-next").addEventListener("click", () => shiftCalendar(CAL_MONTHS_SHOWN));
    document.getElementById("cal-today").addEventListener("click", goToToday);
  }

  fetch("data/events.json")
    .then(r => r.json())
    .then(data => {
      seedEvents = data.events || [];
      setupForm();
      setupCalendarNav();
      render();
    })
    .catch(err => {
      console.error("Failed to load events.json", err);
      seedEvents = [];
      setupForm();
      setupCalendarNav();
      render();
    });
})();
