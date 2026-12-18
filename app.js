'use strict';

const KEY = 'garage-tracker-v1';
const SOON_DAYS = 30;

const TYPES = {
  assicurazione: { label: 'Assicurazione', icon: '🛡️', months: 12, from: 'deadline' },
  bollo:         { label: 'Bollo',         icon: '🧾', months: 12, from: 'deadline' },
  revisione:     { label: 'Revisione',     icon: '🔧', months: 24, from: 'done' },
  gomme:         { label: 'Cambio gomme',  icon: '🛞', months: 24, from: 'done' },
  altro:         { label: 'Altro',         icon: '📌', months: 12, from: 'done' },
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

function deadlineRow(d, vehicle) {
  const st = status(daysUntil(d.date));
  const t = TYPES[d.type];
  return `
    <div class="deadline ${st.cls}" data-id="${esc(d.id)}">
      <span class="ico">${t.icon}</span>
      <div>
        <div class="what">${esc(t.label)}${d.note ? ` <span class="when">· ${esc(d.note)}</span>` : ''}</div>
        <div class="when">${esc(fmtDate(d.date))}${vehicle ? ` · ${esc(vehicle.name)}` : ''}</div>
      </div>
      <span class="badge">${esc(st.text)}</span>
      <div class="row-actions">
        <button data-act="done" class="primary">✓ Fatto</button>
        <button data-act="edit-deadline">Modifica</button>
        <button data-act="del-deadline" class="danger">Elimina</button>
      </div>
    </div>`;
}

function historyBlock(v) {
  const hist = state.history
    .filter((h) => h.vehicleId === v.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!hist.length) return '';
  const total = hist.reduce((s, h) => s + (h.cost || 0), 0);
  const rows = hist.map((h) => {
    const t = TYPES[h.type];
    return `
      <div class="done" data-id="${esc(h.id)}">
        <span class="ico">${t.icon}</span>
        <div>
          <div class="what">${esc(t.label)}${h.note ? ` <span class="when">· ${esc(h.note)}</span>` : ''}</div>
          <div class="when">${esc(fmtDate(h.date))}${h.cost != null ? ` · ${esc(eur(h.cost))}` : ''}</div>
        </div>
        <button data-act="del-done" class="danger" aria-label="Elimina">✕</button>
      </div>`;
  }).join('');
  return `
    <details class="history">
      <summary>Storico (${hist.length})${total ? ` · ${esc(eur(total))}` : ''}</summary>
      ${rows}
    </details>`;
}

function render() {
  const box = $('vehicles');
  box.innerHTML = '';
  $('empty').hidden = state.vehicles.length > 0;

  const view = getView();
  for (const b of document.querySelectorAll('#view-switch button')) {
    b.classList.toggle('active', b.dataset.view === view);
  }

  const byId = new Map(state.vehicles.map((v) => [v.id, v]));
  const all = state.deadlines
    .filter((d) => byId.has(d.vehicleId))
    .sort((a, b) => a.date.localeCompare(b.date));

  let late = 0, soon = 0;
  for (const d of all) {
    const days = daysUntil(d.date);
    if (days < 0) late++; else if (days <= SOON_DAYS) soon++;
  }

  if (view === 'list') {
    if (state.vehicles.length) {
      const el = document.createElement('section');
      el.className = 'vehicle';
      el.innerHTML = all.length
        ? all.map((d) => deadlineRow(d, byId.get(d.vehicleId))).join('')
        : '<div class="none">Nessuna scadenza.</div>';
      box.appendChild(el);
    }
  } else {
    for (const v of state.vehicles) {
      const rows = all.filter((d) => d.vehicleId === v.id).map((d) => deadlineRow(d)).join('');
      const el = document.createElement('section');
      el.className = 'vehicle';
      el.dataset.vid = v.id;
      el.innerHTML = `
        <div class="vehicle-head">
          <div>
            <h2>${esc(v.name)}</h2>
            ${v.plate ? `<div class="plate">${esc(v.plate)}</div>` : ''}
          </div>
          <div class="tools">
            <button data-act="edit-vehicle">Modifica</button>
            <button data-act="del-vehicle" class="danger">Elimina</button>
          </div>
        </div>
        ${rows || '<div class="none">Nessuna scadenza.</div>'}
        ${historyBlock(v)}`;
      box.appendChild(el);
    }
  }

  const parts = [];
  if (late) parts.push(`<b class="late">${late} scadut${late === 1 ? 'a' : 'e'}</b>`);
  if (soon) parts.push(`<b class="soon">${soon} entro ${SOON_DAYS} giorni</b>`);
  $('summary').innerHTML = parts.length ? parts.join(' · ') : 'Tutto in regola 👍';
}

$('view-switch').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-view]');
  if (!b) return;
  setView(b.dataset.view);
  render();
});

/* ---------- Dialog: veicolo e scadenza ---------- */

function fillSelects(f) {
  f.elements.vehicleId.innerHTML = state.vehicles
    .map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');
  f.elements.type.innerHTML = Object.entries(TYPES)
    .map(([k, t]) => `<option value="${k}">${t.icon} ${esc(t.label)}</option>`).join('');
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
  const did = btn.closest('.deadline')?.dataset.id;
  const hid = btn.closest('.done')?.dataset.id;
  const v = state.vehicles.find((x) => x.id === vid);
  const d = state.deadlines.find((x) => x.id === did);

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

$('btn-add-vehicle').addEventListener('click', () => openVehicleDialog());
$('btn-add-deadline').addEventListener('click', () => openDeadlineDialog());
$('btn-add-done').addEventListener('click', () => openDoneDialog());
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

render();
// Ricalcola i giorni quando l'app torna in primo piano
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
// Chiede al browser di non cancellare i dati in caso di poco spazio
navigator.storage?.persist?.();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
