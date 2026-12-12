// ===== ISI SATU BARIS INI =====
const API_URL = 'https://script.google.com/macros/s/AKfycbzfz8r8CIJS6nKV2EnDdlD28kFMly3gaRTvn5b6FSngo0MIioae8biwWQjVPohP4JVv/exec';
// ==============================
const KAT = {
  pemasukan: ['Jasa Servis', 'Sparepart & Jasa Servis', 'Maintenance Ringan'],
  modal: ['Sparepart', 'Transportasi'],
  profit: ['Jasa Servis', 'Sparepart']
};
const TYPES = { pemasukan: 'Pemasukan', modal: 'Modal', profit: 'Profit' };

const $ = s => document.querySelector(s);
const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: k => { try { localStorage.removeItem(k); } catch {} }
};
const rp = n => (n < 0 ? '-' : '') + 'Rp ' + Math.abs(Math.round(n)).toLocaleString('id-ID');
const iso = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const day = s => new Date(s + 'T12:00');
const add = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sum = a => a.reduce((t, r) => t + r.amount, 0);
const digits = s => s.replace(/\D/g, '');
const empty = t => `<p class="empty">${t}</p>`;

let token = store.get('token'), rows = [], period = 'bulan', mode = 'auto', form = {};
try { rows = JSON.parse(store.get('rows')) || []; } catch {}

async function api(action, data = {}) {
  $('#bar').hidden = false;
  try {
    const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token, ...data }) });
    const out = await res.json();
    if (!out.ok) {
      if (out.error === 'SESI_HABIS') { signOut(); throw new Error('Sesi habis, silakan masuk lagi'); }
      throw new Error(out.error);
    }
    return out;
  } catch (e) {
    if (e instanceof TypeError || e instanceof SyntaxError) throw new Error('Tidak bisa terhubung. Cek internet.');
    throw e;
  } finally { $('#bar').hidden = true; }
}

function toast(t) {
  $('#toast').textContent = t; $('#toast').classList.add('show');
  setTimeout(() => $('#toast').classList.remove('show'), 2500);
}

function chips(el, items, value, pick) {
  el.innerHTML = '';
  Object.entries(items).forEach(([k, label]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.className = k === value ? 'on' : '';
    b.onclick = () => pick(k);
    el.append(b);
  });
}

function range() {
  const now = iso(new Date());
  if (period === 'hari') return [now, now, add(now, -1), add(now, -1)];
  if (period === 'minggu') {
    const start = add(now, -((day(now).getDay() + 6) % 7));
    return [start, now, add(start, -7), add(now, -7)];
  }
  if (period === 'bulan') {
    const d = day(now), y = d.getFullYear(), m = d.getMonth();
    const last = new Date(y, m, 0).getDate();
    return [now.slice(0, 8) + '01', now, iso(new Date(y, m - 1, 1, 12)), iso(new Date(y, m - 1, Math.min(d.getDate(), last), 12))];
  }
  const a = $('#from').value || now, b = $('#to').value || now;
  const n = Math.round((day(b) - day(a)) / 864e5) + 1;
  return [a, b, add(a, -n), add(a, -1)];
}

const between = (a, b) => rows.filter(r => r.date >= a && r.date <= b);
const of = (list, t) => list.filter(r => r.type === t);
const profitOf = list => mode === 'auto' ? sum(of(list, 'pemasukan')) - sum(of(list, 'modal')) : sum(of(list, 'profit'));
const compare = (now, old) => old ? `${now >= old ? '▲' : '▼'} ${Math.abs(Math.round((now - old) / Math.abs(old) * 100))}% dari periode lalu` : 'Belum ada pembanding';

function group(list, value) {
  const g = {};
  list.forEach(r => { g[r.cat] = (g[r.cat] || 0) + value(r); });
  return Object.entries(g).sort((a, b) => b[1] - a[1]);
}

function meters(items, alt) {
  const max = Math.max(1, ...items.map(i => Math.abs(i[1])));
  return items.map(([k, v]) => `<div class="split"><span>${esc(k)}</span><b>${rp(v)}</b></div><div class="meter ${alt ? 'alt' : ''}" style="width:${Math.abs(v) / max * 100}%"></div>`).join('');
}

function trend(list, a, b) {
  const monthly = (day(b) - day(a)) / 864e5 > 62;
  const g = {};
  list.filter(r => r.type !== 'profit').forEach(r => {
    const k = monthly ? r.date.slice(0, 7) : r.date;
    g[k] = g[k] || { pemasukan: 0, modal: 0 };
    g[k][r.type] += r.amount;
  });
  const keys = Object.keys(g).sort();
  if (!keys.length) return '';
  const max = Math.max(1, ...keys.flatMap(k => [g[k].pemasukan, g[k].modal]));
  return `<h2>Tren ${monthly ? 'bulanan' : 'harian'}</h2><small>Ungu tua: pemasukan, ungu muda: modal</small><div class="trend">` +
    keys.map(k => `<div title="${k}: masuk ${rp(g[k].pemasukan)}, modal ${rp(g[k].modal)}"><i style="height:${g[k].pemasukan / max * 100}%"></i><i style="height:${g[k].modal / max * 100}%"></i><small>${monthly ? k.slice(5) + '/' + k.slice(2, 4) : k.slice(8)}</small></div>`).join('') + '</div>';
}

function renderHome() {
  chips($('#period'), { hari: 'Hari ini', minggu: 'Minggu ini', bulan: 'Bulan ini', custom: 'Custom' }, period, k => { period = k; renderHome(); });
  chips($('#mode'), { auto: 'Otomatis', manual: 'Manual' }, mode, k => { mode = k; renderHome(); });
  $('#custom').hidden = period !== 'custom';
  const [a, b, pa, pb] = range();
  const now = between(a, b), old = between(pa, pb);
  const inc = sum(of(now, 'pemasukan')), exp = sum(of(now, 'modal'));
  $('#profit').textContent = rp(profitOf(now));
  $('#profitCmp').textContent = compare(profitOf(now), profitOf(old));
  $('#inc').textContent = rp(inc); $('#incCmp').textContent = compare(inc, sum(of(old, 'pemasukan')));
  $('#exp').textContent = rp(exp); $('#expCmp').textContent = compare(exp, sum(of(old, 'modal')));
  if (!now.length) { $('#charts').innerHTML = empty('Belum ada transaksi di periode ini. Tekan + Tambah.'); return; }

  // Otomatis: profit per servis (Nominal - Modal sparepart). Manual: dari sheet Profit.
  const best = mode === 'auto'
    ? group(of(now, 'pemasukan').filter(r => r.cost !== ''), r => r.amount - r.cost)
    : group(of(now, 'profit'), r => r.amount);
  const days = Math.max(1, Math.round((day(b) - day(a)) / 864e5) + 1);
  $('#charts').innerHTML =
    `<h2>Insight</h2><p>Rata-rata pemasukan harian <b>${rp(inc / days)}</b></p>` +
    (best.length ? `<p>Kategori profit terbesar: <b>${esc(best[0][0])}</b> (${rp(best[0][1])})</p>${meters(best)}` : '') +
    `<h2>Pemasukan vs modal</h2>${meters([['Pemasukan', inc]])}<div class="split"><span>Modal</span><b>${rp(exp)}</b></div><div class="meter alt" style="width:${exp / Math.max(inc, exp, 1) * 100}%"></div>` +
    (exp ? `<h2>Pengeluaran per kategori</h2>${meters(group(of(now, 'modal'), r => r.amount), true)}` : '') +
    trend(now, a, b);
}

function options(el, all, list) {
  const v = el.value;
  el.innerHTML = `<option value="">${all}</option>` + list.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('');
  el.value = v;
}

function renderList() {
  options($('#ftype'), 'Semua jenis', Object.entries(TYPES));
  options($('#fcat'), 'Semua kategori', [...new Set(rows.map(r => r.cat))].map(c => [c, c]));
  const q = $('#q').value.toLowerCase(), t = $('#ftype').value, c = $('#fcat').value, a = $('#hfrom').value, b = $('#hto').value;
  const found = rows.filter(r => (!t || r.type === t) && (!c || r.cat === c) && (!a || r.date >= a) && (!b || r.date <= b) && (r.note + ' ' + r.cat).toLowerCase().includes(q))
    .sort((x, y) => y.date.localeCompare(x.date));
  $('#list').innerHTML = found.slice(0, 200).map(r => `<button class="item" data-id="${esc(r.id)}"><span>${esc(r.note || r.cat)}<small>${day(r.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}, ${TYPES[r.type]}, ${esc(r.cat)}${r.cost !== '' ? ', untung ' + rp(r.amount - r.cost) : ''}</small></span><b>${r.type === 'modal' ? '-' : '+'}${rp(r.amount)}</b></button>`).join('') || empty('Tidak ada transaksi.');
}

function render() { renderHome(); renderList(); }

async function load() {
  try { rows = (await api('list')).rows; store.set('rows', JSON.stringify(rows)); render(); }
  catch (e) { toast(e.message); }
}

// ---------- Form ----------
const money = el => { const d = digits(el.value); el.value = d ? rp(+d) : ''; };

function drawForm() {
  chips($('#types'), form.edit ? { [form.type]: TYPES[form.type] } : TYPES, form.type, k => { form.type = k; form.cat = KAT[k][0]; form.id = crypto.randomUUID(); drawForm(); });
  const cats = [...new Set([...KAT[form.type], form.cat])];
  chips($('#cats'), Object.fromEntries(cats.map(c => [c, c])), form.cat, k => { form.cat = k; drawForm(); });
  $('#costBox').hidden = form.type !== 'pemasukan';
  $('#notes').innerHTML = [...new Set(rows.filter(r => r.type === form.type).map(r => r.note))].slice(-30).map(n => `<option value="${esc(n)}">`).join('');
}

function openForm(r) {
  $('#form').reset(); $('#err').textContent = '';
  form = r ? { ...r, edit: true } : { type: 'pemasukan', cat: KAT.pemasukan[0], id: crypto.randomUUID() };
  $('#amount').value = r ? rp(r.amount) : '';
  $('#cost').value = r && r.cost !== '' ? rp(r.cost) : '';
  $('#note').value = r ? r.note : '';
  $('#date').value = r ? r.date : iso(new Date());
  $('#del').hidden = !r;
  drawForm(); $('#dlg').showModal(); $('#amount').focus();
}

async function send(action, data, success) {
  $('#saveBtn').disabled = $('#del').disabled = true;
  $('#saveBtn').textContent = 'Memproses…';
  try {
    await api(action, data);
    $('#dlg').close(); toast(success); load();
  } catch (e) { $('#err').textContent = 'Gagal: ' + e.message; }
  finally { $('#saveBtn').disabled = $('#del').disabled = false; $('#saveBtn').textContent = 'Simpan'; }
}

$('#form').onsubmit = e => {
  e.preventDefault();
  const amount = +digits($('#amount').value), note = $('#note').value.trim(), date = $('#date').value;
  const cost = form.type === 'pemasukan' && digits($('#cost').value) ? +digits($('#cost').value) : '';
  const error = !amount ? 'Nominal wajib diisi dan lebih dari 0' : !note ? 'Keterangan wajib diisi' : !date ? 'Tanggal wajib diisi' : '';
  if (error) { $('#err').textContent = error; return; }
  send('save', { isNew: !form.edit, tx: { id: form.id, type: form.type, cat: form.cat, amount, note, date, cost } }, 'Tersimpan ke sheet ' + TYPES[form.type]);
};
$('#del').onclick = () => { if (confirm(`Hapus "${form.note}" (${rp(form.amount)}) dari sheet?`)) send('delete', { id: form.id, type: form.type }, 'Transaksi dihapus'); };
// Nominal negatif tidak mungkin: tanda minus dibuang otomatis
$('#amount').oninput = $('#cost').oninput = e => money(e.target);
$('#close').onclick = () => $('#dlg').close();
$('#add').onclick = () => openForm();
$('#list').onclick = e => { const b = e.target.closest('.item'); if (b) openForm(rows.find(r => r.id === b.dataset.id)); };
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b));
  $('#home').hidden = b.dataset.tab !== 'home'; $('#hist').hidden = b.dataset.tab !== 'hist';
});
['#from', '#to'].forEach(s => $(s).onchange = renderHome);
['#q', '#ftype', '#fcat', '#hfrom', '#hto'].forEach(s => $(s).oninput = renderList);

// ---------- Login ----------
function show() { $('#login').hidden = !!token; $('#app').hidden = $('#out').hidden = !token; }

function signOut() {
  token = null; rows = []; store.del('token'); store.del('rows');
  if ($('#dlg').open) $('#dlg').close();
  show();
}

$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#loginBtn'); btn.disabled = true;
  try { token = (await api('login', { password: $('#pw').value })).token; store.set('token', token); $('#pw').value = ''; show(); load(); }
  catch (err) { toast(err.message); }
  finally { btn.disabled = false; }
};

$('#out').onclick = async () => { try { await api('logout'); } catch {} signOut(); };
show();
if (token) { render(); load(); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
