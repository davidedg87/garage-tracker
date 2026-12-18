'use strict';

const KEY = 'garage-tracker-v1';
const SOON_DAYS = 30;

const TYPES = {
  assicurazione: { label: 'Assicurazione', icon: '🛡️', months: 12 },
  bollo:         { label: 'Bollo',         icon: '🧾', months: 12 },
  revisione:     { label: 'Revisione',     icon: '🔧', months: 24 },
  gomme:         { label: 'Cambio gomme',  icon: '🛞', months: 6 },
  altro:         { label: 'Altro',         icon: '📌', months: 12 },
};

const $ = (id) => document.getElementById(id);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Stato ---------- */

function defaultState() {
  return {
    vehicles: [
      { id: uid(), name: 'Auto', plate: '' },
      { id: uid(), name: 'Scooter', plate: '' },
    ],
    deadlines: [],
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return sanitize(JSON.parse(raw));
  } catch (e) { /* dati corrotti o storage non disponibile */ }
  return defaultState();
}

function sanitize(d) {
  if (!d || !Array.isArray(d.vehicles) || !Array.isArray(d.deadlines)) {
    throw new Error('Formato non valido');
  }
  return {
    vehicles: d.vehicles.map((v) => ({
      id: String(v.id || uid()), name: String(v.name || 'Veicolo'), plate: String(v.plate || ''),
    })),
    deadlines: d.deadlines
      .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date))
      .map((x) => ({
        id: String(x.id || uid()),
        vehicleId: String(x.vehicleId),
        type: TYPES[x.type] ? x.type : 'altro',
        date: x.date,
        months: Math.max(0, parseInt(x.months, 10) || 0),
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

function render() {
  const box = $('vehicles');
  box.innerHTML = '';
  $('empty').hidden = state.vehicles.length > 0;

  let late = 0, soon = 0;

  for (const v of state.vehicles) {
    const list = state.deadlines
      .filter((d) => d.vehicleId === v.id)
      .sort((a, b) => a.date.localeCompare(b.date));

    const rows = list.map((d) => {
      const days = daysUntil(d.date);
      const st = status(days);
      if (days < 0) late++; else if (days <= SOON_DAYS) soon++;
      const t = TYPES[d.type];
      return `
        <div class="deadline ${st.cls}" data-id="${esc(d.id)}">
          <span class="ico">${t.icon}</span>
          <div>
            <div class="what">${esc(t.label)}${d.note ? ` <span class="when">· ${esc(d.note)}</span>` : ''}</div>
            <div class="when">${esc(fmtDate(d.date))}</div>
          </div>
          <span class="badge">${esc(st.text)}</span>
          <div class="row-actions">
            ${d.months ? `<button data-act="renew">Rinnova +${d.months} m</button>` : ''}
            <button data-act="edit-deadline">Modifica</button>
            <button data-act="del-deadline" class="danger">Elimina</button>
          </div>
        </div>`;
    }).join('');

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
      ${rows || '<div class="none">Nessuna scadenza.</div>'}`;
    box.appendChild(el);
  }

  const parts = [];
  if (late) parts.push(`<b class="late">${late} scadut${late === 1 ? 'a' : 'e'}</b>`);
  if (soon) parts.push(`<b class="soon">${soon} entro ${SOON_DAYS} giorni</b>`);
  $('summary').innerHTML = parts.length ? parts.join(' · ') : 'Tutto in regola 👍';
}

/* ---------- Dialog ---------- */

function openVehicleDialog(v) {
  const f = $('form-vehicle');
  f.dataset.editing = v ? v.id : '';
  $('vehicle-title').textContent = v ? 'Modifica veicolo' : 'Nuovo veicolo';
  f.elements.name.value = v ? v.name : '';
  f.elements.plate.value = v ? v.plate : '';
  $('dlg-vehicle').showModal();
}

function openDeadlineDialog(d, vehicleId) {
  if (!state.vehicles.length) { openVehicleDialog(); return; }
  const f = $('form-deadline');
  f.dataset.editing = d ? d.id : '';
  $('deadline-title').textContent = d ? 'Modifica scadenza' : 'Nuova scadenza';

  f.elements.vehicleId.innerHTML = state.vehicles
    .map((v) => `<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');
  f.elements.type.innerHTML = Object.entries(TYPES)
    .map(([k, t]) => `<option value="${k}">${t.icon} ${esc(t.label)}</option>`).join('');

  f.elements.vehicleId.value = d ? d.vehicleId : (vehicleId || state.vehicles[0].id);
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

/* ---------- Azioni ---------- */

$('vehicles').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const vid = btn.closest('.vehicle')?.dataset.vid;
  const did = btn.closest('.deadline')?.dataset.id;
  const v = state.vehicles.find((x) => x.id === vid);
  const d = state.deadlines.find((x) => x.id === did);

  if (act === 'edit-vehicle') openVehicleDialog(v);
  else if (act === 'del-vehicle') {
    if (confirm(`Eliminare "${v.name}" e tutte le sue scadenze?`)) {
      state.vehicles = state.vehicles.filter((x) => x.id !== vid);
      state.deadlines = state.deadlines.filter((x) => x.vehicleId !== vid);
      save(); render();
    }
  } else if (act === 'edit-deadline') openDeadlineDialog(d);
  else if (act === 'del-deadline') {
    if (confirm('Eliminare questa scadenza?')) {
      state.deadlines = state.deadlines.filter((x) => x.id !== did);
      save(); render();
    }
  } else if (act === 'renew') {
    d.date = addMonths(d.date, d.months);
    save(); render();
  }
});

$('btn-add-vehicle').addEventListener('click', () => openVehicleDialog());
$('btn-add-deadline').addEventListener('click', () => openDeadlineDialog());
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
