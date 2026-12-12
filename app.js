import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, updateProfile, signOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, query, where, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, arrayUnion, arrayRemove } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig } from './config.js';
import { allocate, balances, settle } from './money.js';

const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rm = sen => 'RM ' + (sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const CURRENCIES = ['MYR', 'IDR', 'THB', 'JPY', 'SGD', 'USD', 'EUR', 'KRW', 'VND', 'GBP', 'AUD', 'CNY', 'SAR', 'TRY'];
const randomCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(n => n.toString(16).padStart(2, '0')).join('');
const today = () => new Date().toLocaleDateString('en-CA');
const safeUrl = u => /^https:\/\//i.test(u || '') ? u : '';

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.style.display = 'block';
  clearTimeout(t.timer); t.timer = setTimeout(() => { t.style.display = 'none'; }, 3500);
}
const fail = e => { console.error(e); toast('Tak berjaya: ' + (e.code || e.message)); };

// ---------- Hiasan ----------
const HERO = `<div class="hero"><svg viewBox="0 190 390 270" role="img" aria-label="Ilustrasi kuil di tepi laut waktu senja"><rect y="190" width="390" height="170" fill="#4B5C96"/><circle cx="104" cy="318" r="34" fill="#FFD9A0"/><path d="M0 352l46-44 34 22 52-50 62 72z" fill="#46548A"/><rect y="350" width="390" height="110" fill="#2A4474"/><path d="M134 460c8-64 30-72 36-106 22-16 46-12 66-36 40-18 62-6 82-30 28-2 52-20 72-14v186z" fill="#33426A"/><path d="M170 362c20-18 44-14 66-36 40-16 62-8 82-30 30-2 50-18 72-14v34c-50-8-60 26-108 24-40 0-70 34-112 22z" fill="#2F5C55"/><g fill="#1A2444" stroke="#D9B98A"><path d="M262 304h44v-8h-6v-8h-32v8h-6zM264 288l20-12 20 12zM269 276h30l-15-12zM273 264h22l-11-11zM212 332v-42l6-4v-10l6-3v-12l4-6v77zM242 332v-77l4 6v12l6 3v10l6 4v42z"/></g><path d="M62 428h74l-14 12H76zM98 426v-52l30 46z" fill="#F4F1EA"/><path d="M94 426v-40l-24 36z" fill="#E39A83"/></svg></div>`;

// ---------- Borang pop-up ----------
function sheet(title, body, onSave, saveText = 'Simpan') {
  $sheet.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="warn" id="err" role="alert"></div><button class="main" value="ok">${saveText}</button><button value="cancel" formnovalidate>Batal</button></form>`;
  const form = $sheet.querySelector('form');
  form.onsubmit = ev => {
    if (ev.submitter && ev.submitter.value === 'cancel') return;
    ev.preventDefault();
    const error = onSave(new FormData(form), form);
    if (error) form.querySelector('#err').textContent = error; else $sheet.close();
  };
  $sheet.showModal();
  return form;
}
const field = (label, name, attrs = '', value = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const select = (label, name, options, value) => `<label>${label}<select name="${name}">${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;

// ---------- Mula ----------
if (firebaseConfig.apiKey.startsWith('PASTE')) {
  $app.innerHTML = `${HERO}<div class="card"><h2>Sikit lagi siap</h2><p>Buka fail <b>config.js</b> dan masukkan <b>firebaseConfig</b> daripada Firebase console. Lepas tu refresh page ni.</p></div>`;
} else start();

function start() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

  const S = { user: null, trips: [], tripId: null, tab: 'plan', items: [], expenses: [], loaded: false };
  let stopTrips = null, stopSubs = [], registering = false;

  const join = new URLSearchParams(location.search).get('join');
  if (join) sessionStorage.setItem('join', join);

  const trip = () => S.trips.find(t => t.id === S.tripId);
  const nameOf = id => trip()?.names?.[id] || 'Bekas ahli';
  const sub = name => collection(db, 'trips', S.tripId, name);

  onAuthStateChanged(auth, user => {
    S.user = user; closeTrip(); stopTrips?.(); S.trips = []; S.loaded = false;
    if ($sheet.open) $sheet.close();
    if (!user) return renderAuth('login');
    stopTrips = onSnapshot(query(collection(db, 'trips'), where('memberIds', 'array-contains', user.uid)), snap => {
      S.trips = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
      S.loaded = true;
      if (S.tripId && !trip()) closeTrip();
      render();
    }, fail);
    render(); if (!registering) tryJoin();
  });

  async function tryJoin() {
    const value = sessionStorage.getItem('join');
    if (!value || !S.user) return;
    sessionStorage.removeItem('join');
    history.replaceState(null, '', location.pathname);
    const [id, code] = value.split('.');
    if (!id || !code) return toast('Link jemputan tak lengkap');
    const ref = doc(db, 'trips', id);
    try { if ((await getDoc(ref)).exists()) return openTrip(id); } catch { /* belum jadi ahli */ }
    try {
      const me = S.user.uid;
      await updateDoc(ref, { memberIds: arrayUnion(me), ['names.' + me]: S.user.displayName || S.user.email.split('@')[0], joinAttempt: code + ':' + me });
      toast('Awak dah join trip!'); openTrip(id);
    } catch (e) { console.error(e); toast('Link jemputan tak sah atau dah ditukar'); }
  }

  function openTrip(id) {
    closeTrip(); S.tripId = id; S.tab = 'plan';
    for (const name of ['items', 'expenses']) stopSubs.push(onSnapshot(sub(name), snap => { S[name] = snap.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, fail));
    render(); scrollTo(0, 0);
  }
  function closeTrip() { stopSubs.forEach(f => f()); stopSubs = []; S.tripId = null; S.items = []; S.expenses = []; }

  // ---------- Login ----------
  function renderAuth(mode) {
    const isNew = mode === 'new';
    $app.innerHTML = `${HERO}<h1>Travel Buddyz</h1><div class="mist">Plan Together. Travel Together. Spend Smarter.</div>
      <form class="card" id="auth"><h2>${isNew ? 'Daftar akaun' : 'Log masuk'}</h2>
      ${isNew ? field('Nama', 'name', 'required maxlength="40" autocomplete="name"') : ''}
      ${field('Email', 'email', 'type="email" required autocomplete="email"')}
      ${field('Kata laluan', 'password', `type="password" required minlength="6" autocomplete="${isNew ? 'new-password' : 'current-password'}"`)}
      <button class="main">${isNew ? 'Daftar' : 'Masuk'}</button>
      <button type="button" class="link" id="swap">${isNew ? 'Dah ada akaun? Log masuk' : 'Belum ada akaun? Daftar'}</button>
      ${isNew ? '' : '<button type="button" class="link" id="forgot">Lupa kata laluan?</button>'}</form>`;
    const form = document.getElementById('auth');
    document.getElementById('swap').onclick = () => renderAuth(isNew ? 'login' : 'new');
    const forgot = document.getElementById('forgot');
    if (forgot) forgot.onclick = () => {
      const email = form.email.value.trim();
      if (!email) return toast('Tulis email dulu');
      sendPasswordResetEmail(auth, email).then(() => toast('Kalau email tu berdaftar, link reset dah dihantar. Semak spam juga.')).catch(fail);
    };
    form.onsubmit = async ev => {
      ev.preventDefault();
      const email = form.email.value.trim(), password = form.password.value;
      try {
        if (isNew) {
          const name = form.name.value.trim();
          registering = true;
          const cred = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(cred.user, { displayName: name });
          registering = false; render(); tryJoin();
        } else await signInWithEmailAndPassword(auth, email, password);
      } catch (e) {
        registering = false;
        const msg = { 'auth/email-already-in-use': 'Email ni dah didaftarkan', 'auth/invalid-credential': 'Email atau kata laluan salah', 'auth/weak-password': 'Kata laluan terlalu lemah' }[e.code];
        msg ? toast(msg) : fail(e);
      }
    };
  }

  // ---------- Paparan ----------
  function render() {
    if (!S.user) return;
    if (!S.tripId) return renderTrips();
    const t = trip();
    if (!t) { $app.innerHTML = '<p class="center">Memuatkan trip…</p>'; return; }
    const views = { plan: viewPlan, money: viewMoney, owe: viewOwe, group: viewGroup };
    $app.innerHTML = `<div class="row"><button class="small" data-do="back">← Trips</button><span class="mist">${esc(t.destination)}</span></div>
      <h1>${esc(t.name)}</h1><div class="mist">${esc(t.start)} → ${esc(t.end)} · ${t.memberIds.length} orang</div>
      ${views[S.tab](t)}
      <nav class="tabs">${[['plan', 'Itinerary'], ['money', 'Expenses'], ['owe', 'Settle'], ['group', 'Group']].map(([k, n]) => `<button data-do="tab" data-id="${k}" aria-current="${S.tab === k}">${n}</button>`).join('')}</nav>`;
  }

  function renderTrips() {
    $app.innerHTML = `<div class="row"><span class="mist">Hi ${esc(S.user.displayName || S.user.email)}</span><button class="small" data-do="logout">Log keluar</button></div>
      ${HERO}<h1>Trip saya</h1>
      ${!S.loaded ? '<p class="mist">Memuatkan…</p>' : S.trips.length ? '' : '<div class="card"><p>Belum ada trip. Buat satu, atau buka link jemputan daripada kawan.</p></div>'}
      ${S.trips.map(t => `<button class="card" data-do="open" data-id="${t.id}" style="align-items:flex-start;text-align:left;padding:14px"><h2>${esc(t.name)}</h2><span class="mist">${esc(t.destination)} · ${esc(t.start)} → ${esc(t.end)} · ${t.memberIds.length} orang</span></button>`).join('')}
      <button class="main" data-do="newTrip">+ Trip baru</button>`;
  }

  function viewPlan() {
    const items = [...S.items].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    let last = '', prev = null, html = '';
    for (const i of items) {
      if (i.date !== last) { html += `<div class="day">${esc(new Date(i.date + 'T00:00').toLocaleDateString('ms-MY', { weekday: 'long', day: 'numeric', month: 'long' }))}</div>`; last = i.date; prev = null; }
      const mins = v => +v.slice(0, 2) * 60 + +v.slice(3);
      const short = prev ? mins(prev.time) + (prev.minutes || 0) - mins(i.time) : 0;
      html += `<div class="card"><div class="row" style="justify-content:flex-start;align-items:flex-start"><span class="time">${esc(i.time)}</span><div><b>${esc(i.title)}</b><div class="mist">${esc(i.type)}${i.note ? ' · ' + esc(i.note) : ''}</div>${short > 0 ? `<div class="warn">⚠ Bertindih ${short} minit dengan aktiviti sebelum ini</div>` : ''}</div></div>
        <div class="btns"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(i.title + ' ' + trip().destination)}">Peta</a>
        ${safeUrl(i.photos) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(i.photos)}">Gambar</a>` : ''}
        <button class="small" data-do="item" data-id="${i.id}">Edit</button><button class="small" data-do="delItem" data-id="${i.id}">Padam</button></div></div>`;
      prev = i;
    }
    return `<button class="main" data-do="item">+ Aktiviti</button>${html || '<p class="mist center">Itinerary masih kosong.</p>'}`;
  }

  function viewMoney() {
    const list = [...S.expenses].sort((a, b) => b.date.localeCompare(a.date));
    const spend = list.filter(e => !e.payment);
    const total = spend.reduce((a, e) => a + e.totalSen, 0);
    const mine = spend.reduce((a, e) => a + (e.split[S.user.uid] || 0), 0);
    return `<div class="card"><span class="mist">Jumlah belanja group</span><h1>${rm(total)}</h1><span class="mist">Bahagian awak: ${rm(mine)}</span></div>
      <div class="two"><button class="main" data-do="expense">+ Expense</button><button class="main" data-do="bill">+ Split bill</button></div>
      ${list.map(e => `<div class="card"><div class="row"><b>${esc(e.desc)}</b><b>${rm(e.totalSen)}</b></div>
        <div class="mist">${esc(e.date)} · ${esc(nameOf(e.paidBy))} bayar${e.currency !== 'MYR' ? ` · ${esc(e.currency)} ${(e.amount / 100).toLocaleString('en-US')}` : ''}</div>
        <div class="mist">${Object.entries(e.split).map(([k, v]) => `${esc(nameOf(k))} ${rm(v)}`).join(' · ')}</div>
        <div class="btns"><button class="small" data-do="delExpense" data-id="${e.id}">Padam</button></div></div>`).join('') || '<p class="mist center">Belum ada expense.</p>'}`;
  }

  function viewOwe() {
    const b = balances(S.expenses), moves = settle(b);
    return `<div class="card"><h2>Siapa bayar siapa</h2>${moves.map((m, n) => `<div class="row"><span>${esc(nameOf(m.from))} → ${esc(nameOf(m.to))}<br><b>${rm(m.sen)}</b></span><button class="small" data-do="paid" data-id="${n}">Dah bayar</button></div>`).join('') || '<p class="mist">Semua dah selesai.</p>'}</div>
      <div class="card"><h2>Baki</h2>${Object.entries(b).map(([k, v]) => `<div class="row"><span>${esc(nameOf(k))}</span><b>${v > 0 ? 'terima ' : v < 0 ? 'hutang ' : ''}${rm(Math.abs(v))}</b></div>`).join('') || '<p class="mist">Belum ada data.</p>'}</div>`;
  }

  function viewGroup(t) {
    const owner = t.ownerUid === S.user.uid;
    return `<div class="card"><h2>Ahli</h2>${t.memberIds.map(id => `<div class="row"><span>${esc(nameOf(id))}${id === t.ownerUid ? ' (pemilik)' : ''}</span>${owner && id !== t.ownerUid ? `<button class="small" data-do="kick" data-id="${esc(id)}">Buang</button>` : ''}</div>`).join('')}
      <button class="main" data-do="invite">Jemput kawan</button><span class="mist">Sesiapa yang ada link ni boleh join. Share dengan kawan sahaja.</span></div>
      <div class="card"><h2>Backup</h2><button data-do="csv">Download expenses (CSV)</button><button data-do="json">Download semua data</button></div>
      ${owner ? '<button data-do="delTrip">Padam trip ni</button>' : '<button data-do="leave">Keluar dari trip</button>'}`;
  }

  // ---------- Borang ----------
  function newTrip() {
    sheet('Trip baru', field('Nama trip', 'name', 'required maxlength="60"') + field('Destinasi', 'destination', 'required maxlength="60"') +
      `<div class="two">${field('Mula', 'start', 'type="date" required', today())}${field('Tamat', 'end', 'type="date" required', today())}</div>`, f => {
      if (f.get('end') < f.get('start')) return 'Tarikh tamat sebelum tarikh mula';
      const me = S.user.uid;
      addDoc(collection(db, 'trips'), { name: f.get('name').trim(), destination: f.get('destination').trim(), start: f.get('start'), end: f.get('end'), ownerUid: me, memberIds: [me], names: { [me]: S.user.displayName || S.user.email.split('@')[0] }, inviteCode: randomCode() }).catch(fail);
    });
  }

  function itemForm(id) {
    const i = S.items.find(x => x.id === id) || { date: trip().start, time: '10:00', title: '', type: 'Tempat melawat', note: '', minutes: 60, photos: '' };
    sheet(id ? 'Edit aktiviti' : 'Aktiviti baru',
      select('Jenis', 'type', ['Tempat melawat', 'Makan', 'Flight', 'Hotel', 'Transport', 'Tour / driver'].map(v => [v, v]), i.type) +
      field('Nama tempat / aktiviti', 'title', 'required maxlength="80"', i.title) +
      `<div class="two">${field('Tarikh', 'date', 'type="date" required', i.date)}${field('Masa', 'time', 'type="time" required', i.time)}</div>` +
      field('Berapa lama (minit)', 'minutes', 'type="number" min="0" inputmode="numeric"', i.minutes) +
      field('Nota', 'note', 'maxlength="200"', i.note) +
      field('Link gambar (Google Drive)', 'photos', 'type="url" placeholder="https://…"', i.photos), f => {
      const data = { type: f.get('type'), title: f.get('title').trim(), date: f.get('date'), time: f.get('time'), minutes: Number(f.get('minutes')) || 0, note: f.get('note').trim(), photos: f.get('photos').trim() };
      if (data.photos && !safeUrl(data.photos)) return 'Link mesti bermula dengan https://';
      (id ? setDoc(doc(sub('items'), id), data) : addDoc(sub('items'), data)).catch(fail);
    });
  }

  const memberOptions = () => trip().memberIds.map(id => [id, nameOf(id)]);
  const moneyFields = () => `<div class="two">${select('Mata wang', 'currency', CURRENCIES.map(c => [c, c]), 'MYR')}<label>Kadar: 1 unit = RM<input name="rate" type="number" step="any" min="0" inputmode="decimal" value="1" required></label></div>`;
  function watchCurrency(form) {
    form.currency.onchange = () => {
      const c = form.currency.value;
      const used = [...S.expenses].reverse().find(e => e.currency === c);
      form.rate.value = c === 'MYR' ? 1 : used ? used.rate : '';
      form.rate.placeholder = 'isi kadar sebenar';
    };
  }
  function saveExpense(f, desc, amount, weights) {
    const currency = f.get('currency'), rate = currency === 'MYR' ? 1 : Number(f.get('rate'));
    if (!(rate > 0)) return 'Isi kadar tukaran';
    const totalSen = Math.round(amount * rate * 100);
    if (!(totalSen > 0)) return 'Jumlah mesti lebih daripada 0';
    addDoc(sub('expenses'), { desc, amount: Math.round(amount * 100), currency, rate, totalSen, paidBy: f.get('paidBy'), split: allocate(totalSen, weights), date: f.get('date') }).catch(fail);
  }

  function expenseForm() {
    const form = sheet('Expense baru',
      field('Untuk apa', 'desc', 'required maxlength="80"') + field('Jumlah', 'amount', 'type="number" step="0.01" min="0" inputmode="decimal" required') + moneyFields() +
      `<div class="two">${select('Siapa bayar', 'paidBy', memberOptions(), S.user.uid)}${field('Tarikh', 'date', 'type="date" required', today())}</div>` +
      select('Cara split', 'mode', [['equal', 'Sama rata'], ['exact', 'Jumlah tepat setiap orang']], 'equal') +
      trip().memberIds.map(id => `<div class="row"><label class="check"><input type="checkbox" name="who" value="${esc(id)}" checked>${esc(nameOf(id))}</label><input name="x_${esc(id)}" type="number" step="0.01" min="0" inputmode="decimal" placeholder="jumlah" style="width:120px" hidden></div>`).join(''), f => {
      const amount = Number(f.get('amount')), weights = {};
      if (f.get('mode') === 'equal') f.getAll('who').forEach(id => { weights[id] = 1; });
      else {
        trip().memberIds.forEach(id => { const v = Number(f.get('x_' + id)); if (v > 0) weights[id] = v; });
        const sum = Object.values(weights).reduce((a, v) => a + v, 0);
        if (Math.abs(sum - amount) > 0.005) return `Jumlah bahagian ${sum.toFixed(2)}, tapi bil ${amount.toFixed(2)}`;
      }
      if (!Object.keys(weights).length) return 'Pilih sekurang-kurangnya seorang';
      return saveExpense(f, f.get('desc').trim(), amount, weights);
    });
    watchCurrency(form);
    form.mode.onchange = () => {
      const exact = form.mode.value === 'exact';
      form.querySelectorAll('[name^="x_"]').forEach(el => { el.hidden = !exact; });
      form.querySelectorAll('[name="who"]').forEach(el => { el.hidden = exact; });
    };
  }

  function billForm() {
    const people = memberOptions();
    const row = n => `<div class="card"><div class="two">${field('Item', 'item' + n, 'maxlength="60"')}${field('Harga', 'price' + n, 'type="number" step="0.01" min="0" inputmode="decimal"')}</div>
      <div class="btns">${people.map(([id, name]) => `<label class="check"><input type="checkbox" name="who${n}" value="${esc(id)}">${esc(name)}</label>`).join('')}</div></div>`;
    let rows = 2;
    const form = sheet('Split bill ikut item',
      field('Nama kedai', 'desc', 'required maxlength="80"') + moneyFields() +
      `<div class="two">${select('Siapa bayar', 'paidBy', people, S.user.uid)}${field('Tarikh', 'date', 'type="date" required', today())}</div>
       <div id="rows">${row(0)}${row(1)}</div><button type="button" id="more">+ Item</button>` +
      field('Tax + service (%)', 'extra', 'type="number" step="0.01" min="0" inputmode="decimal"', '0'), f => {
      const weights = {};
      let sum = 0;
      for (let n = 0; n < rows; n++) {
        const price = Number(f.get('price' + n)), who = f.getAll('who' + n);
        if (!price) continue;
        if (!who.length) return `Pilih siapa makan item ${n + 1}`;
        sum += price;
        who.forEach(id => { weights[id] = (weights[id] || 0) + price / who.length; });
      }
      return saveExpense(f, f.get('desc').trim(), sum * (1 + (Number(f.get('extra')) || 0) / 100), weights);
    });
    watchCurrency(form);
    form.querySelector('#more').onclick = () => form.querySelector('#rows').insertAdjacentHTML('beforeend', row(rows++));
  }

  // ---------- Tindakan ----------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const actions = {
    logout: () => signOut(auth),
    newTrip, open: openTrip,
    back: () => { closeTrip(); render(); },
    tab: id => { S.tab = id; render(); scrollTo(0, 0); },
    item: itemForm,
    delItem: id => confirm('Padam aktiviti ni?') && deleteDoc(doc(sub('items'), id)).catch(fail),
    expense: expenseForm, bill: billForm,
    delExpense: id => confirm('Padam expense ni?') && deleteDoc(doc(sub('expenses'), id)).catch(fail),
    paid: n => {
      const m = settle(balances(S.expenses))[Number(n)];
      if (!m || !confirm(`${nameOf(m.from)} dah bayar ${rm(m.sen)} kepada ${nameOf(m.to)}?`)) return;
      addDoc(sub('expenses'), { desc: `Bayaran: ${nameOf(m.from)} → ${nameOf(m.to)}`, amount: m.sen, currency: 'MYR', rate: 1, totalSen: m.sen, paidBy: m.from, split: { [m.to]: m.sen }, date: today(), payment: true }).catch(fail);
    },
    invite: async () => {
      const t = trip(), url = `${location.origin}${location.pathname}?join=${t.id}.${t.inviteCode}`;
      try {
        if (navigator.share) await navigator.share({ title: t.name, text: `Join trip "${t.name}" di Travel Buddyz`, url });
        else { await navigator.clipboard.writeText(url); toast('Link jemputan dah di-copy'); }
      } catch (e) { if (e.name !== 'AbortError') prompt('Copy link ni:', url); }
    },
    kick: id => confirm(`Buang ${nameOf(id)}? Link jemputan lama akan ditukar.`) && updateDoc(doc(db, 'trips', S.tripId), { memberIds: arrayRemove(id), inviteCode: randomCode() }).catch(fail),
    leave: () => confirm('Keluar dari trip ni?') && updateDoc(doc(db, 'trips', S.tripId), { memberIds: arrayRemove(S.user.uid) }).catch(fail),
    delTrip: async () => {
      if (!confirm('Padam trip dan SEMUA data di dalamnya?')) return;
      const id = S.tripId;
      try {
        for (const name of ['items', 'expenses']) for (const d of (await getDocs(sub(name))).docs) await deleteDoc(d.ref);
        closeTrip(); await deleteDoc(doc(db, 'trips', id)); render();
      } catch (e) { fail(e); }
    },
    csv: () => {
      // Tanda ' di depan elak spreadsheet jalankan teks sebagai formula.
      const q = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const rows = [['Tarikh', 'Perkara', 'Dibayar oleh', 'Mata wang', 'Jumlah asal', 'Jumlah RM', 'Split']];
      S.expenses.forEach(e => rows.push([e.date, e.desc, nameOf(e.paidBy), e.currency, (e.amount / 100).toFixed(2), (e.totalSen / 100).toFixed(2), Object.entries(e.split).map(([k, v]) => `${nameOf(k)} ${(v / 100).toFixed(2)}`).join('; ')]));
      download('expenses.csv', '﻿' + rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
    },
    json: () => { const { inviteCode, joinAttempt, ...info } = trip(); download('travel-buddyz-backup.json', JSON.stringify({ trip: info, itinerary: S.items, expenses: S.expenses }, null, 2), 'application/json'); }
  };
  $app.addEventListener('click', ev => {
    const el = ev.target.closest('[data-do]');
    if (el) actions[el.dataset.do](el.dataset.id);
  });
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
