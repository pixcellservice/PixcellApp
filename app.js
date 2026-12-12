// ===== ISI SATU BARIS INI =====
const API_URL = 'https://script.google.com/macros/s/AKfycbwteIdNNrBRlqcQz-5AaXb7wavLLJz7CqpulXDA8lNyelpU7EWvhJcuz4ewXvvz_pNA/exec';
// ==============================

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
const sum = (a, f) => a.reduce((t, r) => t + f(r), 0);
const digits = s => s.replace(/\D/g, '');
const empty = t => `<p class="empty">${t}</p>`;

let token = store.get('token'), rows = [], period = 'bulan', form = {};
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
const compare = (now, old) => old ? `${now >= old ? '▲' : '▼'} ${Math.abs(Math.round((now - old) / Math.abs(old) * 100))}% dari periode lalu` : 'Belum ada pembanding';

function group(list, key, val) {
  const g = {};
  list.forEach(r => {
    const label = (key(r) || '').trim() || 'Tanpa data', k = label.toLowerCase();
    g[k] = g[k] || [label, 0];
    g[k][1] += val(r);
  });
  return Object.values(g).sort((a, b) => b[1] - a[1]).slice(0, 6);
}

function meters(items, alt) {
  const max = Math.max(1, ...items.map(i => Math.abs(i[1])));
  return items.map(([k, v]) => `<div class="split"><span>${esc(k)}</span><b>${rp(v)}</b></div><div class="meter ${alt ? 'alt' : ''}" style="width:${Math.abs(v) / max * 100}%"></div>`).join('');
}

function trend(list, a, b) {
  const monthly = (day(b) - day(a)) / 864e5 > 62;
  const g = {};
  list.forEach(r => {
    const k = monthly ? r.date.slice(0, 7) : r.date;
    g[k] = g[k] || { rev: 0, pr: 0 };
    g[k].rev += r.amount; g[k].pr += r.profit;
  });
  const keys = Object.keys(g).sort();
  const max = Math.max(1, ...keys.map(k => g[k].rev));
  return `<h2>Tren ${monthly ? 'bulanan' : 'harian'}</h2><small>Ungu tua: omzet, ungu muda: profit</small><div class="trend">` +
    keys.map(k => `<div title="${k}: omzet ${rp(g[k].rev)}, profit ${rp(g[k].pr)}"><i style="height:${g[k].rev / max * 100}%"></i><i style="height:${Math.max(0, g[k].pr) / max * 100}%"></i><small>${monthly ? k.slice(5) + '/' + k.slice(2, 4) : k.slice(8)}</small></div>`).join('') + '</div>';
}

function renderHome() {
  chips($('#period'), { hari: 'Hari ini', minggu: 'Minggu ini', bulan: 'Bulan ini', custom: 'Custom' }, period, k => { period = k; renderHome(); });
  $('#custom').hidden = period !== 'custom';
  const [a, b, pa, pb] = range();
  const now = between(a, b), old = between(pa, pb);
  const rev = sum(now, r => r.amount), cost = sum(now, r => r.cost), pr = sum(now, r => r.profit);
  $('#profit').textContent = rp(pr);
  $('#profitCmp').textContent = compare(pr, sum(old, r => r.profit));
  $('#inc').textContent = rp(rev); $('#incCmp').textContent = compare(rev, sum(old, r => r.amount));
  $('#exp').textContent = rp(cost); $('#expCmp').textContent = compare(cost, sum(old, r => r.cost));
  if (!now.length) { $('#charts').innerHTML = empty('Belum ada transaksi di periode ini. Tekan + Transaksi.'); return; }

  const days = Math.max(1, Math.round((day(b) - day(a)) / 864e5) + 1);
  const best = group(now, r => r.note, r => r.profit);
  $('#charts').innerHTML =
    `<h2>Insight</h2><p><b>${now.length}</b> transaksi, rata-rata profit <b>${rp(pr / now.length)}</b> per transaksi</p>` +
    `<p>Rata-rata omzet harian <b>${rp(rev / days)}</b></p>` +
    `<p>Pekerjaan paling menguntungkan: <b>${esc(best[0][0])}</b> (${rp(best[0][1])})</p>` +
    `<h2>Profit per jenis kerusakan</h2>${meters(best)}` +
    `<h2>Metode bayar</h2>${meters(group(now, r => r.pay, r => r.amount), true)}` +
    `<h2>Tipe HP terbanyak (omzet)</h2>${meters(group(now, r => r.phone, r => r.amount), true)}` +
    trend(now, a, b);
}

function renderList() {
  const q = $('#q').value.toLowerCase(), p = $('#fpay').value, a = $('#hfrom').value, b = $('#hto').value;
  const found = rows.filter(r => (!p || r.pay === p) && (!a || r.date >= a) && (!b || r.date <= b) && [r.note, r.cust, r.phone].join(' ').toLowerCase().includes(q))
    .sort((x, y) => y.date.localeCompare(x.date));
  $('#list').innerHTML = found.slice(0, 200).map(r => `<button class="item" data-id="${esc(r.id)}"><span>${esc(r.note)}<small>${day(r.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}${[r.cust, r.phone, r.pay].filter(Boolean).map(x => ', ' + esc(x)).join('')}</small></span><b>${rp(r.amount)}<small>untung ${rp(r.profit)}</small></b></button>`).join('') || empty('Tidak ada transaksi.');
}

function render() { renderHome(); renderList(); }

async function load() {
  try { rows = (await api('list')).rows; store.set('rows', JSON.stringify(rows)); render(); }
  catch (e) { toast(e.message); }
}

// ---------- Form ----------
const money = el => { const d = digits(el.value); el.value = d ? rp(+d) : ''; };
const preview = () => { $('#pp').textContent = 'Profit: ' + rp(+digits($('#amount').value) - +digits($('#cost').value)); };
const opts = k => [...new Set(rows.map(r => r[k]).filter(Boolean))].slice(-40).map(n => `<option value="${esc(n)}">`).join('');

function drawForm() {
  chips($('#pay'), { Tunai: 'Tunai', Transfer: 'Transfer' }, form.pay, k => { form.pay = k; drawForm(); });
  $('#notes').innerHTML = opts('note'); $('#phones').innerHTML = opts('phone');
}

function openForm(r) {
  $('#form').reset(); $('#err').textContent = '';
  form = r ? { ...r, edit: true } : { id: crypto.randomUUID(), pay: 'Tunai' };
  $('#note').value = r ? r.note : '';
  $('#amount').value = r ? rp(r.amount) : '';
  $('#cost').value = r ? rp(r.cost) : '';
  $('#cust').value = r ? r.cust : '';
  $('#phone').value = r ? r.phone : '';
  $('#date').value = r ? r.date : iso(new Date());
  $('#del').hidden = !r;
  drawForm(); preview(); $('#dlg').showModal(); $('#note').focus();
}

async function send(action, data, success) {
  $('#saveBtn').disabled = $('#del').disabled = true;
  $('#saveBtn').textContent = 'Memproses…';
  try { await api(action, data); $('#dlg').close(); toast(success); load(); }
  catch (e) { $('#err').textContent = 'Gagal: ' + e.message; }
  finally { $('#saveBtn').disabled = $('#del').disabled = false; $('#saveBtn').textContent = 'Simpan'; }
}

$('#form').onsubmit = e => {
  e.preventDefault();
  const amount = +digits($('#amount').value), cost = +digits($('#cost').value) || 0, note = $('#note').value.trim(), date = $('#date').value;
  const error = !note ? 'Jenis kerusakan wajib diisi' : !amount ? 'Harga jasa wajib diisi dan lebih dari 0' : !date ? 'Tanggal wajib diisi' : '';
  if (error) { $('#err').textContent = error; return; }
  send('save', { isNew: !form.edit, tx: { id: form.id, note, amount, cost, date, pay: form.pay, cust: $('#cust').value.trim(), phone: $('#phone').value.trim() } }, 'Transaksi tersimpan');
};
$('#del').onclick = () => { if (confirm(`Hapus "${form.note}" (${rp(form.amount)}) dari sheet?`)) send('delete', { id: form.id }, 'Transaksi dihapus'); };
// Isi otomatis harga & modal dari transaksi terakhir dengan pekerjaan yang sama
$('#note').onchange = () => {
  if (form.edit || $('#amount').value) return;
  const n = $('#note').value.trim().toLowerCase();
  const m = [...rows].sort((x, y) => x.date.localeCompare(y.date)).filter(r => r.note.toLowerCase() === n).pop();
  if (m) { $('#amount').value = rp(m.amount); $('#cost').value = rp(m.cost); preview(); }
};
$('#amount').oninput = $('#cost').oninput = e => { money(e.target); preview(); };
$('#close').onclick = () => $('#dlg').close();
$('#add').onclick = () => openForm();
$('#list').onclick = e => { const b = e.target.closest('.item'); if (b) openForm(rows.find(r => r.id === b.dataset.id)); };
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b));
  $('#home').hidden = b.dataset.tab !== 'home'; $('#hist').hidden = b.dataset.tab !== 'hist';
});
['#from', '#to'].forEach(s => $(s).onchange = renderHome);
['#q', '#fpay', '#hfrom', '#hto'].forEach(s => $(s).oninput = renderList);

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
