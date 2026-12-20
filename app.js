'use strict';

const KEY = 'garage-tracker-v1';
const SOON_DAYS = 30;

const TYPES = {
  assicurazione: { label: 'Assicurazione', months: 12, from: 'deadline' },
  bollo:         { label: 'Bollo',         months: 12, from: 'deadline' },
  revisione:     { label: 'Revisione',     months: 24, from: 'done' },
  gomme:         { label: 'Cambio gomme',  months: 24, from: 'done' },
  tagliando:     { label: 'Tagliando',     months: 12, from: 'done', km: true, kmEvery: 15000 },
  altro:         { label: 'Altro',         months: 12, from: 'done' },
};

const $ = (id) => document.getElementById(id);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtKm = (n) => Math.round(n).toLocaleString('it-IT');
const numOrNull = (x) => (x !== null && x !== '' && x !== undefined && Number.isFinite(+x) && +x >= 0 ? Math.round(+x) : null);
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
      id: String(v.id || uid()), name: String(v.name || 'Veicolo'), plate: String(v.plate || ''), km: numOrNull(v.km),
      kind: v.kind === 'scooter' ? 'scooter' : v.kind === 'car' ? 'car' : (/scooter|moto|vespa/i.test(String(v.name || '')) ? 'scooter' : 'car'),
    })),
    deadlines: d.deadlines
      .filter((x) => isISO(x.date) || (x.type === 'tagliando' && numOrNull(x.km) !== null))
      .map((x) => ({
        id: String(x.id || uid()),
        vehicleId: String(x.vehicleId),
        type: TYPES[x.type] ? x.type : 'altro',
        date: isISO(x.date) ? x.date : '',
        km: numOrNull(x.km),
        kmEvery: numOrNull(x.kmEvery) || 0,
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
        km: numOrNull(x.km),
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
  try { return (['vehicles', 'expenses'].includes(localStorage.getItem('garage-view')) ? localStorage.getItem('garage-view') : 'list'); } catch (e) { return 'list'; }
}
function setView(v) {
  try { localStorage.setItem('garage-view', v); } catch (e) { /* ignora */ }
}

const ICONS = {
  assicurazione: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
  bollo: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  revisione: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 14l2 2 4-4"/>',
  gomme: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/>',
  tagliando: '<path d="M14.5 5.5a4 4 0 0 0-5 5L4 16l4 4 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z"/>',
  altro: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  car: '<path d="M2.5 16v-3.5l2.2-1.2 2-3.8h8l3.6 3.8 3 .7V16h-2M5 16H2.5M9.5 16h5"/><path d="M8 11h7"/><circle cx="7.5" cy="16" r="2"/><circle cx="17" cy="16" r="2"/>',
  scooter: '<circle cx="5.5" cy="17.5" r="2.5"/><circle cx="18.5" cy="17.5" r="2.5"/><path d="M18.5 17.5L16 6.5h-2.5M4 11h5.5c1.5 0 2.5 1 2.5 2.5V16h-4M8 17.5h5"/>',
};
const svg = (k) => `<svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
const vehicleKind = (v) => (v.kind === 'scooter' ? 'scooter' : 'car');
const vehChip = (v) => `<span class="veh">${svg(vehicleKind(v))}${esc(v.name)}</span>`;

// Numero e unità mostrati a destra di ogni riga
function countdown(days) {
  if (days < 0) return { n: -days, unit: days === -1 ? 'giorno fa' : 'giorni fa' };
  if (days === 0) return { n: 0, unit: 'oggi' };
  if (days <= 90) return { n: days, unit: days === 1 ? 'giorno' : 'giorni' };
  if (days < 730) return { n: Math.round(days / 30.4), unit: 'mesi' };
  return { n: (days / 365).toFixed(1).replace('.', ','), unit: 'anni' };
}

// Stato di una scadenza: per data, per chilometri o per entrambi (vale la più vicina)
function info(d, v) {
  const days = d.date ? daysUntil(d.date) : null;
  const kmLeft = d.km != null && v && v.km != null ? d.km - v.km : null;
  const useKm = kmLeft !== null && (days === null || kmLeft / 40 < days);
  let cls = 'ok';
  if ((days !== null && days < 0) || (kmLeft !== null && kmLeft < 0)) cls = 'late';
  else if ((days !== null && days <= SOON_DAYS) || (kmLeft !== null && kmLeft <= 1000)) cls = 'soon';
  const parts = [];
  if (d.date) parts.push(fmtDate(d.date));
  if (d.km != null) parts.push(`a ${fmtKm(d.km)} km`);
  let count, hero;
  if (useKm || (days === null && d.km != null)) {
    if (kmLeft === null) {
      count = { n: fmtKm(d.km), unit: 'km' };
      hero = { n: d.km, unit: 'km al tagliando (inserisci i km del veicolo)' };
    } else {
      count = { n: fmtKm(Math.abs(kmLeft)), unit: kmLeft < 0 ? 'km oltre' : 'km' };
      hero = { n: Math.abs(kmLeft), unit: kmLeft < 0 ? 'km oltre il limite' : 'km al limite' };
    }
  } else {
    count = countdown(days);
    hero = {
      n: Math.abs(days),
      unit: days < 0 ? (days === -1 ? 'giorno di ritardo' : 'giorni di ritardo')
        : days === 0 ? 'scade oggi' : days === 1 ? 'giorno alla scadenza' : 'giorni alla scadenza',
    };
  }
  const score = useKm ? kmLeft / 40 : days !== null ? days : 1e9;
  return { cls, sub: parts.join(' · '), count, hero, score, useKm, days, kmLeft };
}

let openId = null;  // riga scadenza espansa
let openVeh = null; // scheda veicolo aperta

const actionButtons = () => `
  <button class="btn primary" data-act="done">✓ Intervento</button>
  <button class="btn" data-act="edit-deadline">Modifica</button>
  <button class="btn danger" data-act="del-deadline">Elimina</button>`;

function deadlineRow(d, vehicle) {
  const st = info(d, vehicle);
  const c = st.count;
  const open = openId === d.id;
  return `
    <div class="deadline ${st.cls}" data-id="${esc(d.id)}">
      <button class="row-main" data-act="toggle" aria-expanded="${open}">
        <span class="ico">${svg(d.type)}</span>
        <span>
          <span class="title">${esc(TYPES[d.type].label)}</span>
          <span class="sub"><span>${esc(st.sub)}</span>${vehicle ? vehChip(vehicle) : ''}</span>
        </span>
        <span class="count"><b>${esc(c.n)}</b><small>${esc(c.unit)}</small></span>
      </button>
      ${open ? `<div class="row-actions">${d.note ? `<p class="note">${esc(d.note)}</p>` : ''}<div class="btns">${actionButtons()}</div></div>` : ''}
    </div>`;
}

function heroCard(d, vehicle) {
  const st = info(d, vehicle);
  const abs = st.hero.n;
  const digits = String(abs).padStart(3, '0').split('').map((x) => `<span class="dg">${x}</span>`).join('');
  const unit = st.hero.unit;
  return `
    <section class="hero ${st.cls}" data-id="${esc(d.id)}">
      <div class="hero-top">
        <span class="ico">${svg(d.type)}</span>
        <div>
          <h2>${esc(TYPES[d.type].label)}</h2>
          <div class="sub"><span>${esc(st.sub)}</span>${vehChip(vehicle)}</div>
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
function dueText(d, v) {
  const inf = info(d, v);
  if (inf.useKm || inf.days === null) {
    if (inf.kmLeft === null) return `a ${fmtKm(d.km)} km`;
    return inf.kmLeft < 0 ? `oltre di ${fmtKm(-inf.kmLeft)} km` : `tra ${fmtKm(inf.kmLeft)} km`;
  }
  const days = inf.days;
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
    ? `<span class="vchip ${info(next, v).cls}">${esc(TYPES[next.type].label)} ${esc(dueText(next, v))}</span>`
    : '<span class="vchip none">Nessuna scadenza</span>';
  const stats = hist.length
    ? `<span class="g-stats"><span>${hist.length} ${hist.length === 1 ? 'intervento' : 'interventi'}</span>${total ? `<span>${esc(eur(total))} spesi</span>` : ''}</span>`
    : '';

  const doneRows = hist.map((h) => `
      <div class="done" data-id="${esc(h.id)}">
        <span class="ico">${svg(h.type)}</span>
        <span>
          <span class="title">${esc(TYPES[h.type].label)}</span>
          <span class="sub"><span>${esc(fmtDate(h.date))}</span>${h.km != null ? `<span>${esc(fmtKm(h.km))} km</span>` : ''}${h.cost != null ? `<span>${esc(eur(h.cost))}</span>` : ''}${h.note ? `<span>${esc(h.note)}</span>` : ''}</span>
        </span>
        <span class="done-btns">
          <button class="btn" data-act="edit-done" aria-label="Modifica intervento">Modifica</button>
          <button class="btn danger" data-act="del-done" aria-label="Elimina dallo storico">Elimina</button>
        </span>
      </div>`).join('');

  const body = open ? `
    <div class="g-body">
      <h3>Scadenze</h3>
      ${vehDeadlines.length ? vehDeadlines.map((d) => deadlineRow(d, v)).join('') : '<p class="none">Nessuna scadenza per questo veicolo.</p>'}
      <h3>Interventi eseguiti${total ? `<span>${esc(eur(total))}</span>` : ''}</h3>
      ${doneRows || '<p class="none">Ancora nessun intervento. Quando registri un intervento, lo trovi qui con il costo.</p>'}
      <div class="vehicle-foot">
        <button class="btn" data-act="edit-vehicle">Modifica veicolo</button>
        <button class="btn danger" data-act="del-vehicle">Elimina</button>
      </div>
    </div>` : '';

  return `
    <section class="vehicle garage${open ? ' open' : ''}" data-vid="${esc(v.id)}">
      <button class="g-head" data-act="toggle-veh" aria-expanded="${open}">
        <span class="g-top">${plateBadge(v, true)}<svg class="svg chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></span>
        <span class="g-name">${svg(vehicleKind(v))}<b>${esc(v.name)}</b>${v.km != null ? `<small>${esc(fmtKm(v.km))} km</small>` : ''}</span>
        ${chip}
        ${stats}
      </button>
      <button class="g-edit" data-act="edit-vehicle" aria-label="Modifica veicolo"><svg class="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button>
      ${body}
    </section>`;
}

// Spese per anno: totale, confronto con l'anno prima, ripartizione per veicolo e per tipo
function renderExpenses(box) {
  const byId = new Map(state.vehicles.map((v) => [v.id, v]));
  const years = new Map();
  for (const h of state.history) {
    if (h.cost == null || !byId.has(h.vehicleId)) continue;
    const y = h.date.slice(0, 4);
    if (!years.has(y)) years.set(y, { total: 0, n: 0, veh: new Map(), type: new Map() });
    const e = years.get(y);
    e.total += h.cost; e.n += 1;
    e.veh.set(h.vehicleId, (e.veh.get(h.vehicleId) || 0) + h.cost);
    e.type.set(h.type, (e.type.get(h.type) || 0) + h.cost);
  }
  if (!years.size) {
    box.innerHTML = '<div class="vehicle"><div class="none">Nessuna spesa. Quando registri un intervento con il costo, qui trovi il totale per anno.</div></div>';
    return;
  }
  const ys = [...years.keys()].sort();
  const max = Math.max(...ys.map((y) => years.get(y).total)) || 1;
  const rows = (m, label) => [...m.entries()].sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<div class="xrow"><span>${esc(label(k))}</span><b>${esc(eur(v))}</b></div>`).join('');

  box.insertAdjacentHTML('beforeend', `
    <section class="vehicle xcmp"><h3>Confronto annuale</h3>
      ${ys.map((y) => `<div class="bar"><span class="by">${y}</span><span class="bt"><i style="width:${Math.max(2, (years.get(y).total / max) * 100).toFixed(1)}%"></i></span><b>${esc(eur(years.get(y).total))}</b></div>`).join('')}
    </section>`);

  for (const y of [...ys].reverse()) {
    const e = years.get(y);
    const prev = years.get(String(+y - 1));
    let delta = '';
    if (prev) {
      const diff = e.total - prev.total;
      const pct = prev.total ? Math.round((diff / prev.total) * 100) : 0;
      delta = `<span class="delta ${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : diff < 0 ? '−' : ''}${esc(eur(Math.abs(diff)))} (${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(pct)}%) rispetto al ${+y - 1}</span>`;
    }
    box.insertAdjacentHTML('beforeend', `
      <section class="vehicle xyear">
        <div class="xhead"><h2>${y}</h2><b>${esc(eur(e.total))}</b></div>
        <p class="xsub">${e.n} ${e.n === 1 ? 'intervento' : 'interventi'} ${delta}</p>
        <h3>Per veicolo</h3>${rows(e.veh, (id) => byId.get(id).name)}
        <h3>Per tipo</h3>${rows(e.type, (k) => TYPES[k].label)}
      </section>`);
  }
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
    .sort((a, b) => info(a, byId.get(a.vehicleId)).score - info(b, byId.get(b.vehicleId)).score);

  if (view === 'expenses') { renderExpenses(box); return; }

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
  f.elements.kind.value = v ? vehicleKind(v) : 'car';
  f.elements.km.value = v && v.km != null ? v.km : '';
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
  f.elements.km.value = d && d.km != null ? d.km : '';
  f.elements.kmEvery.value = d && d.kmEvery ? d.kmEvery : '';
  f.elements.months.value = d ? d.months : TYPES.assicurazione.months;
  syncKmFields(f);
  f.elements.note.value = d ? d.note : '';
  $('dlg-deadline').showModal();
}

// Il tagliando può avere data, chilometri o entrambi: gli altri tipi solo la data
function syncKmFields(f) {
  const isKm = !!TYPES[f.elements.type.value].km;
  f.querySelector('.km-only').hidden = !isKm;
  f.elements.date.required = !isKm;
}

// Cambiando tipo suggerisce la ricorrenza tipica (solo per nuove scadenze)
$('form-deadline').elements.type.addEventListener('change', (e) => {
  const f = $('form-deadline');
  if (!f.dataset.editing) {
    f.elements.months.value = TYPES[e.target.value].months;
    f.elements.kmEvery.value = TYPES[e.target.value].kmEvery || '';
  }
  syncKmFields(f);
});

$('form-vehicle').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target;
  const name = f.elements.name.value.trim();
  if (!name) return;
  const plate = f.elements.plate.value.trim().toUpperCase();
  const km = numOrNull(f.elements.km.value.trim());
  const kind = f.elements.kind.value === 'scooter' ? 'scooter' : 'car';
  const id = f.dataset.editing;
  if (id) {
    Object.assign(state.vehicles.find((v) => v.id === id), { name, plate, kind, km });
  } else {
    state.vehicles.push({ id: uid(), name, plate, kind, km });
  }
  save(); render();
});

$('form-deadline').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target;
  const isKm = !!TYPES[f.elements.type.value].km;
  const data = {
    vehicleId: f.elements.vehicleId.value,
    type: f.elements.type.value,
    date: f.elements.date.value,
    km: isKm ? numOrNull(f.elements.km.value.trim()) : null,
    kmEvery: isKm ? numOrNull(f.elements.kmEvery.value.trim()) || 0 : 0,
    months: Math.max(0, parseInt(f.elements.months.value, 10) || 0),
    note: f.elements.note.value.trim(),
  };
  if (!data.date && data.km === null) { e.preventDefault(); alert('Indica una data o i chilometri.'); return; }
  const id = f.dataset.editing;
  if (id) Object.assign(state.deadlines.find((d) => d.id === id), data);
  else state.deadlines.push({ id: uid(), ...data });
  save(); render();
});

/* ---------- Dialog: intervento fatto ---------- */

const findDeadline = (vehicleId, type) =>
  state.deadlines.find((d) => d.vehicleId === vehicleId && d.type === type);

// Propone la prossima scadenza (sempre modificabile).
// Assicurazione e bollo: da scadenza a scadenza. Revisione, gomme, altro: dalla data dell'intervento.
function syncMonths(f) {
  const dl = findDeadline(f.elements.vehicleId.value, f.elements.type.value);
  f.elements.months.value = dl ? dl.months : TYPES[f.elements.type.value].months;
  const t = TYPES[f.elements.type.value];
  f.querySelector('.km-only').hidden = !t.km;
  if (t.km) {
    const v = state.vehicles.find((x) => x.id === f.elements.vehicleId.value);
    f.elements.odo.value = v && v.km != null ? v.km : '';
    f.elements.kmEvery.value = dl && dl.kmEvery ? dl.kmEvery : (t.kmEvery || '');
    suggestKm(f);
  }
}

function suggestKm(f) {
  const odo = numOrNull(f.elements.odo.value.trim());
  const every = numOrNull(f.elements.kmEvery.value.trim());
  f.elements.nextKm.value = odo !== null && every ? odo + every : '';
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
    : `Proposta: ${months} mesi dalla data dell'intervento. Puoi cambiarla.`;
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
for (const name of ['odo', 'kmEvery']) {
  $('form-done').elements[name].addEventListener('input', () => suggestKm($('form-done')));
}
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
  const isKm = !!TYPES[type].km;
  const cost = costRaw !== '' && Number.isFinite(+costRaw) ? Math.max(0, +costRaw) : null;

  state.history.push({
    id: uid(), vehicleId, type,
    date: f.elements.doneDate.value,
    cost,
    km: isKm ? numOrNull(f.elements.odo.value.trim()) : null,
    note: f.elements.note.value.trim(),
  });
  if (isKm) {
    const veh = state.vehicles.find((x) => x.id === vehicleId);
    const odo = numOrNull(f.elements.odo.value.trim());
    if (veh && odo !== null) veh.km = odo;
  }

  const next = f.elements.nextDate.value;
  const months = Math.max(0, parseInt(f.elements.months.value, 10) || 0);
  const nextKm = isKm ? numOrNull(f.elements.nextKm.value.trim()) : null;
  const kmEvery = isKm ? numOrNull(f.elements.kmEvery.value.trim()) || 0 : 0;
  if (isISO(next) || nextKm !== null) {
    const dl = findDeadline(vehicleId, type);
    const date = isISO(next) ? next : '';
    if (dl) Object.assign(dl, { date, km: nextKm, kmEvery, months });
    else state.deadlines.push({ id: uid(), vehicleId, type, date, km: nextKm, kmEvery, months, note: '' });
  }
  save(); render();
});

/* ---------- Dialog: modifica intervento ---------- */

function openEditDone(h) {
  if (!h) return;
  const f = $('form-edit-done');
  f.dataset.editing = h.id;
  f.elements.type.innerHTML = Object.entries(TYPES)
    .map(([k, t]) => `<option value="${k}">${esc(t.label)}</option>`).join('');
  f.elements.type.value = h.type;
  f.elements.date.value = h.date;
  f.elements.km.value = h.km != null ? h.km : '';
  f.elements.cost.value = h.cost != null ? String(h.cost).replace('.', ',') : '';
  f.elements.note.value = h.note;
  $('dlg-edit-done').showModal();
}

$('form-edit-done').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target;
  const h = state.history.find((x) => x.id === f.dataset.editing);
  if (!h || !isISO(f.elements.date.value)) return;
  const costRaw = f.elements.cost.value.trim().replace(',', '.');
  Object.assign(h, {
    type: f.elements.type.value,
    date: f.elements.date.value,
    km: numOrNull(f.elements.km.value.trim()),
    cost: costRaw !== '' && Number.isFinite(+costRaw) ? Math.max(0, +costRaw) : null,
    note: f.elements.note.value.trim(),
  });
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
  else if (act === 'edit-done') openEditDone(state.history.find((x) => x.id === hid));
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

/* ---------- Notifiche ---------- */

// Nessun server: gli avvisi partono quando l'app viene aperta (o torna in primo piano),
// al massimo una volta al giorno per ogni scadenza in ritardo o in arrivo.
const NOTIFY_KEY = 'garage-notify';
const notifySupported = () => 'Notification' in window && 'serviceWorker' in navigator;
const notifyOn = () => {
  try { return notifySupported() && Notification.permission === 'granted' && localStorage.getItem(NOTIFY_KEY) === '1'; } catch (e) { return false; }
};

function updateNotifyTile() {
  const t = $('btn-notify');
  if (!notifySupported()) { t.querySelector('small').textContent = 'Non supportate da questo browser'; t.disabled = true; return; }
  t.querySelector('b').textContent = notifyOn() ? 'Disattiva notifiche' : 'Attiva notifiche';
  t.querySelector('small').textContent = Notification.permission === 'denied'
    ? 'Bloccate: abilitale nelle impostazioni del browser'
    : `Avvisi per scadenze entro ${SOON_DAYS} giorni o ritardo (all'apertura dell'app)`;
}

async function checkNotifications() {
  if (!notifyOn()) return;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem('garage-notified') || '{}'); } catch (e) { /* ignora */ }
  const today = todayISO();
  const next = {};
  const byId = new Map(state.vehicles.map((v) => [v.id, v]));
  const reg = await navigator.serviceWorker.ready;
  for (const d of state.deadlines) {
    const v = byId.get(d.vehicleId);
    if (!v) continue;
    const inf = info(d, v);
    if (inf.cls === 'ok') continue;
    const key = d.id;

    if (seen[key] === today) continue;
    next[key] = today;
    reg.showNotification(`${TYPES[d.type].label} · ${v.name}`, {
      body: inf.cls === 'late' ? `In ritardo: ${dueText(d, v)}` : `In scadenza: ${dueText(d, v)}`,
      icon: 'icons/icon-192.png', tag: d.id,
    });
  }
  try { localStorage.setItem('garage-notified', JSON.stringify(next)); } catch (e) { /* ignora */ }
}

$('btn-notify').addEventListener('click', async () => {
  if (notifyOn()) {
    localStorage.setItem(NOTIFY_KEY, '0');
  } else {
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (p === 'granted') { localStorage.setItem(NOTIFY_KEY, '1'); localStorage.removeItem('garage-notified'); }
  }
  updateNotifyTile();
  checkNotifications();
});
$('btn-menu').addEventListener('click', updateNotifyTile);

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
checkNotifications();
// Ricalcola i giorni quando l'app torna in primo piano
document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); checkNotifications(); } });
// Chiede al browser di non cancellare i dati in caso di poco spazio
navigator.storage?.persist?.();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
