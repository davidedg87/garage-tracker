'use strict';

const KEY = 'garage-tracker-v1';
const SOON_DAYS = 30;

const TYPES = {
  assicurazione: { label: 'Assicurazione', months: 12, from: 'deadline' },
  bollo:         { label: 'Bollo',         months: 12, from: 'deadline' },
  revisione:     { label: 'Revisione',     months: 24, from: 'done' },
  gomme:         { label: 'Cambio gomme',  months: 24, from: 'done' },
  altro:         { label: 'Altro',         months: 12, from: 'done' },
};

const $ = (id) => document.getElementById(id);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });

/* ---------- Stato ---------- */

function defaultState() {
  return {
    vehicles: [
      { id: uid(), name: 'Auto', plate: '' },
      { id: uid(), name: 'Scooter', plate: '' },
    ],
    deadlines: [],
    history: [],
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return sanitize(JSON.parse(raw));
  } catch (e) { /* dati corrotti o storage non disponibile */ }
  return defaultState();
}

const isISO = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);

function sanitize(d) {
  if (!d || !Array.isArray(d.vehicles) || !Array.isArray(d.deadlines)) {
    throw new Error('Formato non valido');
  }
  return {
    vehicles: d.vehicles.map((v) => ({
      id: String(v.id || uid()), name: String(v.name || 'Veicolo'), plate: String(v.plate || ''),
    })),
    deadlines: d.deadlines
      .filter((x) => isISO(x.date))
      .map((x) => ({
        id: String(x.id || uid()),
        vehicleId: String(x.vehicleId),
        type: TYPES[x.type] ? x.type : 'altro',
        date: x.date,
        months: Math.max(0, parseInt(x.months, 10) || 0),
        note: String(x.note || ''),
      })),
    // "history" manca nei backup creati prima della v2
    history: (Array.isArray(d.history) ? d.history : [])
      .filter((x) => isISO(x.date))
      .map((x) => ({
        id: String(x.id || uid()),
        vehicleId: String(x.vehicleId),
        type: TYPES[x.type] ? x.type : 'altro',
        date: x.date,
        cost: Number.isFinite(+x.cost) && x.cost !== null && x.cost !== '' ? Math.max(0, +x.cost) : null,
        note: String(x.note || ''),
      })),
  };
}

let state = load();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignora */ }
}

/* ---------- Date ---------- */

function todayISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function daysUntil(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const [ty, tm, td] = todayISO().split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

const fmtDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
};

function status(days) {
  if (days < 0) return { cls: 'late', text: `scaduta da ${-days} g` };
  if (days === 0) return { cls: 'late', text: 'scade oggi' };
  if (days <= SOON_DAYS) return { cls: 'soon', text: `tra ${days} g` };
  if (days < 90) return { cls: 'ok', text: `tra ${days} g` };
  const months = Math.round(days / 30.4);
  return { cls: 'ok', text: months < 24 ? `tra ${months} mesi` : `tra ${(days / 365).toFixed(1).replace('.', ',')} anni` };
}

/* ---------- Render ---------- */

function getView() {
  try { return localStorage.getItem('garage-view') === 'vehicles' ? 'vehicles' : 'list'; } catch (e) { return 'list'; }
}
function setView(v) {
  try { localStorage.setItem('garage-view', v); } catch (e) { /* ignora */ }
}

const ICONS = {
  assicurazione: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
  bollo: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  revisione: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 14l2 2 4-4"/>',
  gomme: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>',
  altro: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  car: '<path d="M3 13l2-5a2 2 0 0 1 2-1.5h10a2 2 0 0 1 2 1.5l2 5v5h-3v-2H6v2H3z"/><circle cx="7.5" cy="13.5" r=".8"/><circle cx="16.5" cy="13.5" r=".8"/>',
  scooter: '<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17H13l2-8h-3M15 9l3 8M5 9h4"/>',
};
const svg = (k) => `<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
const vehicleKind = (v) => (/scooter|moto|vespa/i.test(v.name) ? 'scooter' : 'car');
const vehChip = (v) => `<span class="veh">${svg(vehicleKind(v))}${esc(v.name)}</span>`;

// Numero e unità mostrati a destra di ogni riga
function countdown(days) {
  if (days < 0) return { n: -days, unit: days === -1 ? 'giorno fa' : 'giorni fa' };
  if (days === 0) return { n: 0, unit: 'oggi' };
  if (days <= 90) return { n: days, unit: days === 1 ? 'giorno' : 'giorni' };
  if (days < 730) return { n: Math.round(days / 30.4), unit: 'mesi' };
  return { n: (days / 365).toFixed(1).replace('.', ','), unit: 'anni' };
}

let openId = null;  // riga scadenza espansa
let openVeh = null; // scheda veicolo aperta

const actionButtons = () => `
  <button class="btn primary" data-act="done">✓ Fatto</button>
  <button class="btn" data-act="edit-deadline">Modifica</button>
  <button class="btn danger" data-act="del-deadline">Elimina</button>`;

function deadlineRow(d, vehicle) {
  const days = daysUntil(d.date);
  const st = status(days);
  const c = countdown(days);
  const open = openId === d.id;
  return `
    <div class="deadline ${st.cls}" data-id="${esc(d.id)}">
      <button class="row-main" data-act="toggle" aria-expanded="${open}">
        <span class="ico">${svg(d.type)}</span>
        <span>
          <span class="title">${esc(TYPES[d.type].label)}</span>
          <span class="sub"><span>${esc(fmtDate(d.date))}</span>${vehicle ? vehChip(vehicle) : ''}</span>
        </span>
        <span class="count"><b>${esc(c.n)}</b><small>${esc(c.unit)}</small></span>
      </button>
      ${open ? `<div class="row-actions">${d.note ? `<p class="note">${esc(d.note)}</p>` : ''}<div class="btns">${actionButtons()}</div></div>` : ''}
    </div>`;
}

function heroCard(d, vehicle) {
  const days = daysUntil(d.date);
  const st = status(days);
  const abs = Math.abs(days);
  const digits = String(abs).padStart(3, '0').split('').map((x) => `<span class="dg">${x}</span>`).join('');
  const unit = days < 0 ? (abs === 1 ? 'giorno di ritardo' : 'giorni di ritardo')
    : days === 0 ? 'scade oggi'
    : days === 1 ? 'giorno alla scadenza' : 'giorni alla scadenza';
  return `
    <section class="hero ${st.cls}" data-id="${esc(d.id)}">
      <div class="hero-top">
        <span class="ico">${svg(d.type)}</span>
        <div>
          <h2>${esc(TYPES[d.type].label)}</h2>
          <div class="sub"><span>${esc(fmtDate(d.date))}</span>${vehChip(vehicle)}</div>
        </div>
      </div>
      <div class="odo" role="img" aria-label="${esc(abs + ' ' + unit)}">${digits}<span class="odo-unit">${esc(unit)}</span></div>
      ${d.note ? `<p class="note">${esc(d.note)}</p>` : ''}
      <div class="btns">${actionButtons()}</div>
    </section>`;
}

const STARS = Array.from({ length: 12 }, (_, k) => {
  const a = (k * Math.PI) / 6;
  return `<circle cx="${(10 + 6.5 * Math.cos(a)).toFixed(1)}" cy="${(10 + 6.5 * Math.sin(a)).toFixed(1)}" r="1"/>`;
}).join('');
const fmtPlate = (p) => {
  const m = /^([A-Z]{2})(\d{3})([A-Z]{2})$/.exec(p);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : p;
};
const plateBadge = (v, big) => `
  <span class="plate${big ? ' lg' : ''}"><i><svg viewBox="0 0 20 20" fill="#ffd400" aria-hidden="true">${STARS}</svg><b>I</b></i><span class="${v.plate ? '' : 'none-plate'}">${esc(v.plate ? fmtPlate(v.plate) : 'Senza targa')}</span></span>`;

const FEMININE = { assicurazione: 1, revisione: 1 };
function dueText(d) {
  const days = daysUntil(d.date);
  const c = countdown(days);
  if (days < 0) return `scadut${FEMININE[d.type] ? 'a' : 'o'} da ${c.n} ${c.n === 1 ? 'giorno' : 'giorni'}`;
  if (days === 0) return 'scade oggi';
  return `tra ${c.n} ${c.unit}`;
}

function vehicleCard(v, vehDeadlines, hist) {
  const open = openVeh === v.id;
  const next = vehDeadlines[0];
  const total = hist.reduce((s, h) => s + (h.cost || 0), 0);
  const chip = next
    ? `<span class="vchip ${status(daysUntil(next.date)).cls}">${esc(TYPES[next.type].label)} ${esc(dueText(next))}</span>`
    : '<span class="vchip none">Nessuna scadenza</span>';
  const stats = hist.length
    ? `<span class="g-stats"><span>${hist.length} ${hist.length === 1 ? 'intervento' : 'interventi'}</span>${total ? `<span>${esc(eur(total))} spesi</span>` : ''}</span>`
    : '';

  const doneRows = hist.map((h) => `
      <div class="done" data-id="${esc(h.id)}">
        <span class="ico">${svg(h.type)}</span>
        <span>
          <span class="title">${esc(TYPES[h.type].label)}</span>
          <span class="sub"><span>${esc(fmtDate(h.date))}</span>${h.cost != null ? `<span>${esc(eur(h.cost))}</span>` : ''}${h.note ? `<span>${esc(h.note)}</span>` : ''}</span>
        </span>
        <button class="btn danger" data-act="del-done" aria-label="Elimina dallo storico">Elimina</button>
      </div>`).join('');

  const body = open ? `
    <div class="g-body">
      <h3>Scadenze</h3>
      ${vehDeadlines.length ? vehDeadlines.map((d) => deadlineRow(d)).join('') : '<p class="none">Nessuna scadenza per questo veicolo.</p>'}
      <h3>Interventi fatti${total ? `<span>${esc(eur(total))}</span>` : ''}</h3>
      ${doneRows || '<p class="none">Ancora nessun intervento. Quando segni qualcosa come fatto, lo trovi qui con il costo.</p>'}
      <div class="vehicle-foot">
        <button class="btn" data-act="edit-vehicle">Modifica veicolo</button>
        <button class="btn danger" data-act="del-vehicle">Elimina</button>
      </div>
    </div>` : '';

  return `
    <section class="vehicle garage${open ? ' open' : ''}" data-vid="${esc(v.id)}">
      <button class="g-head" data-act="toggle-veh" aria-expanded="${open}">
        <span class="g-top">${plateBadge(v, true)}<svg class="svg chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></span>
        <span class="g-name">${svg(vehicleKind(v))}<b>${esc(v.name)}</b></span>
        ${chip}
        ${stats}
      </button>
      ${body}
    </section>`;
}

function render() {
  const box = $('vehicles');
  box.innerHTML = '';
  $('empty').hidden = state.vehicles.length > 0;

  const view = getView();
  for (const b of document.querySelectorAll('#tabs [data-view]')) {
    b.classList.toggle('active', b.dataset.view === view);
  }

  const byId = new Map(state.vehicles.map((v) => [v.id, v]));
  const all = state.deadlines
    .filter((d) => byId.has(d.vehicleId))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (view === 'list') {
    if (!state.vehicles.length) return;
    if (!all.length) {
      box.innerHTML = '<div class="vehicle"><div class="none">Nessuna scadenza. Tocca + e scegli Nuova scadenza.</div></div>';
      return;
    }
    box.insertAdjacentHTML('beforeend', heroCard(all[0], byId.get(all[0].vehicleId)));
    if (all.length > 1) {
      box.insertAdjacentHTML('beforeend', `
        <h2 class="sec">Prossime</h2>
        <div class="list">${all.slice(1).map((d) => deadlineRow(d, byId.get(d.vehicleId))).join('')}</div>`);
    }
    return;
  }

  for (const v of state.vehicles) {
    const hist = state.history
      .filter((h) => h.vehicleId === v.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    box.insertAdjacentHTML('beforeend', vehicleCard(v, all.filter((d) => d.vehicleId === v.id), hist));
  }
}

$('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-view]');
  if (!b) return;
  setView(b.dataset.view);
  openId = null; openVeh = null;
  render();
  window.scrollTo(0, 0);
});

/* ---------- Dialog: veicolo e scadenza ---------- */

function fillSelects(f) {
  f.elements.vehicleId.innerHTML = state.vehicles
    .map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');
  f.elements.type.innerHTML = Object.entries(TYPES)
    .map(([k, t]) => `<option value="${k}">${esc(t.label)}</option>`).join('');
}

function openVehicleDialog(v) {
  const f = $('form-vehicle');
  f.dataset.editing = v ? v.id : '';
  $('vehicle-title').textContent = v ? 'Modifica veicolo' : 'Nuovo veicolo';
  f.elements.name.value = v ? v.name : '';
  f.elements.plate.value = v ? v.plate : '';
  $('dlg-vehicle').showModal();
}

function openDeadlineDialog(d) {
  if (!state.vehicles.length) { openVehicleDialog(); return; }
  const f = $('form-deadline');
  f.dataset.editing = d ? d.id : '';
  $('deadline-title').textContent = d ? 'Modifica scadenza' : 'Nuova scadenza';
  fillSelects(f);
  f.elements.vehicleId.value = d ? d.vehicleId : state.vehicles[0].id;
  f.elements.type.value = d ? d.type : 'assicurazione';
  f.elements.date.value = d ? d.date : '';
  f.elements.months.value = d ? d.months : TYPES.assicurazione.months;
  f.elements.note.value = d ? d.note : '';
  $('dlg-deadline').showModal();
}

// Cambiando tipo suggerisce la ricorrenza tipica (solo per nuove scadenze)
$('form-deadline').elements.type.addEventListener('change', (e) => {
  const f = $('form-deadline');
  if (!f.dataset.editing) f.elements.months.value = TYPES[e.target.value].months;
});

$('form-vehicle').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target;
  const name = f.elements.name.value.trim();
  if (!name) return;
  const plate = f.elements.plate.value.trim().toUpperCase();
  const id = f.dataset.editing;
  if (id) {
    Object.assign(state.vehicles.find((v) => v.id === id), { name, plate });
  } else {
    state.vehicles.push({ id: uid(), name, plate });
  }
  save(); render();
});

$('form-deadline').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target;
  const data = {
    vehicleId: f.elements.vehicleId.value,
    type: f.elements.type.value,
    date: f.elements.date.value,
    months: Math.max(0, parseInt(f.elements.months.value, 10) || 0),
    note: f.elements.note.value.trim(),
  };
  const id = f.dataset.editing;
  if (id) Object.assign(state.deadlines.find((d) => d.id === id), data);
  else state.deadlines.push({ id: uid(), ...data });
  save(); render();
});

/* ---------- Dialog: intervento fatto ---------- */

const findDeadline = (vehicleId, type) =>
  state.deadlines.find((d) => d.vehicleId === vehicleId && d.type === type);

// Propone la prossima scadenza (sempre modificabile).
// Assicurazione e bollo: da scadenza a scadenza. Revisione, gomme, altro: dalla data in cui l'hai fatto.
function syncMonths(f) {
  const dl = findDeadline(f.elements.vehicleId.value, f.elements.type.value);
  f.elements.months.value = dl ? dl.months : TYPES[f.elements.type.value].months;
}

function suggestNext(f) {
  const vehicleId = f.elements.vehicleId.value;
  const type = f.elements.type.value;
  const doneDate = f.elements.doneDate.value;
  const dl = findDeadline(vehicleId, type);
  const months = Math.max(0, parseInt(f.elements.months.value, 10) || 0);
  if (!isISO(doneDate) || !months) { f.elements.nextDate.value = ''; $('next-hint').textContent = ''; return; }
  const fromDeadline = TYPES[type].from === 'deadline' && dl;
  const base = fromDeadline ? dl.date : doneDate;
  f.elements.nextDate.value = addMonths(base, months);
  $('next-hint').textContent = fromDeadline
    ? `Proposta: ${months} mesi dalla vecchia scadenza. Puoi cambiarla.`
    : `Proposta: ${months} mesi da quando l'hai fatto. Puoi cambiarla.`;
}

function openDoneDialog({ vehicleId, type } = {}) {
  if (!state.vehicles.length) { openVehicleDialog(); return; }
  const f = $('form-done');
  fillSelects(f);
  f.elements.vehicleId.value = vehicleId || state.vehicles[0].id;
  f.elements.type.value = type || 'gomme';
  f.elements.doneDate.value = todayISO();
  f.elements.cost.value = '';
  f.elements.note.value = '';
  f.dataset.touched = '';
  syncMonths(f);
  suggestNext(f);
  $('dlg-done').showModal();
}

// Cambiando veicolo o tipo si ricarica la ripetizione; cambiando la data si ricalcola la prossima
for (const name of ['vehicleId', 'type']) {
  $('form-done').elements[name].addEventListener('change', () => {
    const f = $('form-done');
    syncMonths(f);
    f.dataset.touched = '';
    suggestNext(f);
  });
}
$('form-done').elements.doneDate.addEventListener('change', () => {
  const f = $('form-done');
  if (!f.dataset.touched) suggestNext(f);
});
// Cambiando i mesi si ricalcola sempre la prossima scadenza
$('form-done').elements.months.addEventListener('input', () => {
  const f = $('form-done');
  f.dataset.touched = '';
  suggestNext(f);
});
$('form-done').elements.nextDate.addEventListener('input', () => {
  $('form-done').dataset.touched = '1';
  $('next-hint').textContent = '';
});

$('form-done').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target;
  const vehicleId = f.elements.vehicleId.value;
  const type = f.elements.type.value;
  const costRaw = f.elements.cost.value.trim().replace(',', '.');
  const cost = costRaw !== '' && Number.isFinite(+costRaw) ? Math.max(0, +costRaw) : null;

  state.history.push({
    id: uid(), vehicleId, type,
    date: f.elements.doneDate.value,
    cost,
    note: f.elements.note.value.trim(),
  });

  const next = f.elements.nextDate.value;
  const months = Math.max(0, parseInt(f.elements.months.value, 10) || 0);
  if (isISO(next)) {
    const dl = findDeadline(vehicleId, type);
    if (dl) { dl.date = next; dl.months = months; }
    else state.deadlines.push({ id: uid(), vehicleId, type, date: next, months, note: '' });
  }
  save(); render();
});

/* ---------- Azioni ---------- */

$('vehicles').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const vid = btn.closest('.vehicle')?.dataset.vid;
  const did = btn.closest('.deadline, .hero')?.dataset.id;
  const hid = btn.closest('.done')?.dataset.id;
  const v = state.vehicles.find((x) => x.id === vid);
  const d = state.deadlines.find((x) => x.id === did);

  if (act === 'toggle') { openId = openId === did ? null : did; render(); return; }
  if (act === 'toggle-veh') { openVeh = openVeh === vid ? null : vid; openId = null; render(); return; }
  if (act === 'edit-vehicle') openVehicleDialog(v);
  else if (act === 'del-vehicle') {
    if (confirm(`Eliminare "${v.name}", le sue scadenze e il suo storico?`)) {
      state.vehicles = state.vehicles.filter((x) => x.id !== vid);
      state.deadlines = state.deadlines.filter((x) => x.vehicleId !== vid);
      state.history = state.history.filter((x) => x.vehicleId !== vid);
      save(); render();
    }
  } else if (act === 'edit-deadline') openDeadlineDialog(d);
  else if (act === 'del-deadline') {
    if (confirm('Eliminare questa scadenza?')) {
      state.deadlines = state.deadlines.filter((x) => x.id !== did);
      save(); render();
    }
  } else if (act === 'done') openDoneDialog({ vehicleId: d.vehicleId, type: d.type });
  else if (act === 'del-done') {
    if (confirm('Eliminare questa voce dallo storico?')) {
      state.history = state.history.filter((x) => x.id !== hid);
      save(); render();
    }
  }
});

$('btn-fab').addEventListener('click', () => $('dlg-add').showModal());
$('add-done').addEventListener('click', () => { $('dlg-add').close(); openDoneDialog(); });
$('add-deadline').addEventListener('click', () => { $('dlg-add').close(); openDeadlineDialog(); });
$('add-vehicle').addEventListener('click', () => { $('dlg-add').close(); openVehicleDialog(); });
$('btn-menu').addEventListener('click', () => $('dlg-menu').showModal());

$('btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `garage-tracker-${todayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('btn-import').addEventListener('click', () => $('file-import').click());
$('file-import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = sanitize(JSON.parse(await file.text()));
    if (!confirm('Sostituire i dati attuali con quelli del backup?')) return;
    state = data;
    save(); render();
    $('dlg-menu').close();
  } catch (err) {
    alert('File non valido.');
  }
});

/* ---------- Avvio ---------- */

// Tocca fuori dal foglio per chiuderlo
for (const dlg of document.querySelectorAll('dialog')) {
  dlg.addEventListener('click', (e) => {
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) dlg.close();
  });
}


render();
// Ricalcola i giorni quando l'app torna in primo piano
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
// Chiede al browser di non cancellare i dati in caso di poco spazio
navigator.storage?.persist?.();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
