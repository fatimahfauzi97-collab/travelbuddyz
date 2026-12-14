import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, updateProfile, signOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, query, where, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, arrayUnion, arrayRemove } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig } from './config.js';
import { allocate, balances, settle, parseReceipt, billCalc } from './money.js';
import { SCENES } from './scenes.js';
import { D } from './i18n.js';

const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rm = sen => 'RM ' + (sen / 100).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (minor, cur) => cur + ' ' + (minor / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const CURRENCIES = ['MYR', 'IDR', 'THB', 'JPY', 'SGD', 'USD', 'EUR', 'KRW', 'VND', 'GBP', 'AUD', 'CNY', 'SAR', 'TRY'];
const randomCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(n => n.toString(16).padStart(2, '0')).join('');
const today = () => new Date().toLocaleDateString('en-CA');
const safeUrl = u => /^https:\/\//i.test(u || '') ? u : '';
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } } };

let lang = store.get('lang') === 'en' ? 'en' : 'ms';
const T = (k, ...a) => (D[k]?.[lang === 'en' ? 1 : 0] ?? k).replace(/\{(\d)\}/g, (_, i) => a[i]);
const locale = () => lang === 'en' ? 'en-GB' : 'ms-MY';

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.style.display = 'block';
  clearTimeout(t.timer); t.timer = setTimeout(() => { t.style.display = 'none'; }, 3500);
}
const fail = e => { console.error(e); toast(T('failed') + (e.code || e.message)); };

// ---------- Hiasan ----------
const DESTS = [
  { name: 'Bali', tag: { ms: 'Pantai & kuil', en: 'Temples & tides' }, kicker: { ms: 'BALI MENANTI', en: 'BALI IS NEXT' }, l1: { ms: 'Di mana kuil', en: 'Where temples' }, l2: { ms: 'bertemu ombak', en: 'meet the tide' }, sub: { ms: 'Matahari terbenam di tebing, sawah padi dan hari santai bersama kawan.', en: 'Cliff sunsets, rice terraces and slow days with your buddies.' }, sky: '#7A6C9E', ink: '#2F5C55', shape: 'M0 33l10-12h6v-8l3-4 3 4v8h8l10 12z' },
  { name: 'Cyclades', tag: { ms: 'Pulau putih', en: 'Island hopping' }, kicker: { ms: 'TEROKA CYCLADES', en: 'EXPLORE THE CYCLADES' }, l1: { ms: 'Hari putih', en: 'Whitewashed' }, l2: { ms: 'tepi laut', en: 'days by the sea' }, sub: { ms: 'Melompat pulau, kubah biru dan teluk yang tenang.', en: 'Island hopping, blue domes and quiet coves.' }, sky: '#5877B5', ink: '#F5F2EC', shape: 'M4 33V22h8v-6a7 7 0 0 1 14 0v4h8v13z' },
  { name: 'Japan', tag: { ms: 'Gunung & kuil', en: 'Peaks & shrines' }, kicker: { ms: 'TEROKA JEPUN', en: 'EXPLORE JAPAN' }, l1: { ms: 'Puncak sunyi,', en: 'Quiet peaks,' }, l2: { ms: 'malam terang', en: 'bright nights' }, sub: { ms: 'Pemandangan gunung, kuil dan lorong makan lewat malam.', en: 'Mountain views, shrines and late-night food streets.' }, sky: '#8A6C9E', ink: '#F4F1F6', shape: 'M0 33l19-20h8l19 20z' }
];
const sceneFor = text => { const s = String(text || '').toLowerCase(); return /bali|indo|lombok|jawa/.test(s) ? 0 : /jepun|japan|tokyo|kyoto|osaka/.test(s) ? 2 : /greece|yunani|santorini|cyclades|naxos|mykonos/.test(s) ? 1 : [...s].reduce((n, c) => n + c.charCodeAt(0), 0) % 3; };
const LOGO = '<svg width="72" height="72" viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="108" fill="#9CC3FF"/><path d="M42 152C70 176 88 118 112 124s30 36 54 4" fill="none" stroke="#F3E9DC" stroke-width="9" stroke-dasharray="6 18" stroke-linecap="round"/><path d="M110 38c-23 0-39 16-39 37 0 27 39 56 39 56s39-29 39-56c0-21-16-37-39-37z" fill="#C7785C"/><circle cx="110" cy="76" r="14" fill="#F3E9DC"/></svg>';
const langBar = () => `<div class="langbar"><button type="button" class="small" data-do="lang" data-id="en" aria-pressed="${lang === 'en'}">English</button><button type="button" class="small" data-do="lang" data-id="ms" aria-pressed="${lang === 'ms'}">Bahasa Melayu</button></div>`;
const KINDS = [['flight', '✈️'], ['hotel', '🏨'], ['food', '🍽️'], ['place', '📍'], ['transport', '🚗'], ['tour', '🧭']];
const ICON = Object.fromEntries(KINDS);

// ---------- Borang pop-up ----------
function sheet(title, body, onSave, saveText = T('save')) {
  $sheet.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="warn" id="err" role="alert"></div><button class="main" value="ok">${saveText}</button><button value="cancel" formnovalidate>${T('cancel')}</button></form>`;
  const form = $sheet.querySelector('form');
  form.onsubmit = ev => {
    if (ev.submitter && ev.submitter.value === 'cancel') return;
    ev.preventDefault();
    const error = onSave(new FormData(form), form);
    if (error) form.querySelector('#err').textContent = error; else $sheet.close();
  };
  if (!$sheet.open) $sheet.showModal();
  return form;
}
const field = (label, name, attrs = '', value = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const select = (label, name, options, value, attrs = '') => `<label>${label}<select name="${name}" ${attrs}>${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const timeToMin = v => +String(v || '0:0').slice(0, 2) * 60 + +String(v || '0:0').slice(3, 5);

// ---------- Mula ----------
if (firebaseConfig.apiKey.startsWith('PASTE')) {
  $app.innerHTML = `<div class="card"><h2>${T('configMissing')}</h2><p>Edit <b>config.js</b> with your firebaseConfig.</p></div>`;
} else start();

function start() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

  const S = { dest: 0, planDate: today(), view: 'home', user: null, trips: [], tripId: null, tab: 'plan', items: [], expenses: [], bills: [], messages: [], files: [], chatView: 'chat', loaded: false, billId: null, billStep: 1, draft: null };
  let stopTrips = null, stopSubs = [], registering = false, authMode = 'login';

  const join = new URLSearchParams(location.search).get('join');
  if (join) sessionStorage.setItem('join', join);

  const trip = () => S.trips.find(t => t.id === S.tripId);
  const isSolo = () => trip()?.type === 'solo';
  const nameOf = id => trip()?.names?.[id] || T('formerMember');
  const sub = name => collection(db, 'trips', S.tripId, name);
  const me = () => S.user.uid;
  const myName = () => S.user.displayName || S.user.email.split('@')[0];

  onAuthStateChanged(auth, user => {
    S.user = user; closeTrip(); stopTrips?.(); S.trips = []; S.loaded = false; S.view = 'home';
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
    if (!id || !code) return toast(T('shortInvite'));
    const ref = doc(db, 'trips', id);
    try { if ((await getDoc(ref)).exists()) return openTrip(id); } catch { /* belum jadi ahli */ }
    try {
      await updateDoc(ref, { memberIds: arrayUnion(me()), ['names.' + me()]: myName(), joinAttempt: code + ':' + me() });
      toast(T('joined')); openTrip(id);
    } catch (e) { console.error(e); toast(T('badInvite')); }
  }

  function openTrip(id) {
    closeTrip(); S.tripId = id; S.tab = 'plan'; S.chatView = 'chat';
    for (const name of ['items', 'expenses', 'bills', 'messages', 'files']) stopSubs.push(onSnapshot(sub(name), snap => {
      S[name] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (name === 'messages') { if (S.tab === 'chat' && !S.billId) renderChatList(); return; }
      if (name === 'files') { if (!$sheet.open) render(); return; }
      if (name === 'bills' && S.billId && S.billStep === 1 && S.draft) return; // jangan ganggu taipan
      render();
    }, fail));
    render(); scrollTo(0, 0);
  }
  function closeTrip() { stopSubs.forEach(f => f()); stopSubs = []; S.tripId = null; S.items = []; S.expenses = []; S.bills = []; S.messages = []; S.files = []; S.billId = null; S.draft = null; }

  // ---------- Login ----------
  function renderAuth(mode = authMode) {
    authMode = mode;
    const isNew = mode === 'new';
    $app.innerHTML = `<div class="auth">${langBar()}<div class="brand">${LOGO}<h1>Travel Buddyz</h1><div class="mist">${T('tag')}</div></div>
      <form id="auth">
      ${isNew ? field(T('name'), 'name', 'required maxlength="40" autocomplete="name"') : ''}
      ${field(T('email'), 'email', 'type="email" required autocomplete="email" placeholder="aina@example.com"')}
      <label>${T('pass')}<span class="pw"><input name="password" type="password" required minlength="6" autocomplete="${isNew ? 'new-password' : 'current-password'}" placeholder="••••••••"><button type="button" id="showpw" class="small">${T('show')}</button></span></label>
      ${isNew ? '' : `<button type="button" class="link" id="forgot" style="align-self:flex-end">${T('forgot')}</button>`}
      <button class="main">${isNew ? T('create') : T('signin')}</button></form>
      <p class="center">${isNew ? T('hasacc') : T('noacc')} <button type="button" class="link" id="swap" style="min-height:44px;padding:0 4px">${isNew ? T('signin') : T('create')}</button></p></div>`;
    document.getElementById('showpw').onclick = ev => { const i = document.getElementById('auth').password; i.type = i.type === 'password' ? 'text' : 'password'; ev.target.textContent = i.type === 'password' ? T('show') : T('hide'); };
    const form = document.getElementById('auth');
    document.getElementById('swap').onclick = () => renderAuth(isNew ? 'login' : 'new');
    const forgot = document.getElementById('forgot');
    if (forgot) forgot.onclick = () => {
      const email = form.email.value.trim();
      if (!email) return toast(T('typeEmail'));
      sendPasswordResetEmail(auth, email).then(() => toast(T('resetSent'))).catch(fail);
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
        const msg = { 'auth/email-already-in-use': T('emailUsed'), 'auth/invalid-credential': T('badLogin'), 'auth/weak-password': T('weak') }[e.code];
        msg ? toast(msg) : fail(e);
      }
    };
  }

  // ---------- Paparan ----------
  const TABS = () => isSolo() ? [['plan', T('itin')], ['money', T('exp')], ['group', T('group')]] : [['plan', T('itin')], ['money', T('exp')], ['owe', T('settle')], ['chat', T('chat')], ['group', T('group')]];
  function render() {
    if (!S.user) return renderAuth();
    if (S.tripId && S.billId) return renderBill();
    if (!S.tripId) return S.view === 'profile' ? renderProfile() : renderHome();
    const t = trip();
    if (!t) { $app.innerHTML = `<p class="center">${T('loading')}</p>`; return; }
    if (!TABS().some(([k]) => k === S.tab)) S.tab = 'plan';
    const views = { plan: viewPlan, money: viewMoney, owe: viewOwe, group: viewGroup, chat: viewChat };
    $app.innerHTML = `<section class="banner">${SCENES[sceneFor(t.destination + t.name)].replace('xMidYMax', 'xMidYMid')}<div class="shade"></div>
      <div class="over top"><button class="glass small" data-do="back">${T('back')}</button><span class="row" style="gap:6px;flex:0 0 auto">${isSolo() ? '' : `<button class="glass small" data-do="invite">${T('inviteShort')}</button>`}<span class="glass chip">${esc(t.destination)}</span></span></div>
      <div class="over bot"><h1>${esc(t.name)}</h1><div class="mist">${esc(t.start)} → ${esc(t.end)} · ${t.memberIds.length} ${T('people')}</div></div></section>
      ${views[S.tab](t)}
      <nav class="tabs" style="grid-template-columns:repeat(${TABS().length},1fr)">${TABS().map(([k, n]) => `<button data-do="tab" data-id="${k}" aria-current="${S.tab === k}">${n}</button>`).join('')}</nav>`;
    if (S.tab === 'chat') chatScroll();
  }

  const mainNav = cur => `<nav class="tabs home5">${[['home', T('home')], ['trips', T('trips')], ['finance', T('finance')], ['groups', T('groups')], ['profile', T('profile')]].map(([k, n]) => `<button data-do="nav" data-id="${k}" aria-current="${k === cur}">${n}</button>`).join('')}</nav>`;
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 86400000);
  const nextTrip = () => S.trips.find(t => t.end >= today()) || null;

  function renderHome() {
    const d = DESTS[S.dest], photo = store.get('photo' + S.dest);
    const nt = nextTrip(), t0 = today();
    let phase = T('notrip'), big = '—', unit = '', title = '', when = '';
    if (nt) {
      title = nt.name; when = `${nt.start} → ${nt.end}`;
      if (nt.start > t0) { phase = T('upcoming'); big = daysBetween(t0, nt.start); unit = T('daysgo'); }
      else { phase = T('ongoing'); big = `${daysBetween(nt.start, t0) + 1}/${daysBetween(nt.start, nt.end) + 1}`; unit = T('dayof'); }
    }
    const quick = [['plan', T('itin'), 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5'], ['money', T('exp'), 'M3 7h18v12H3zM3 7l13-3v3M16 13h2'], ['owe', T('settle'), 'M7 7h11l-3-3M17 17H6l3 3'], ['chat', T('chat'), 'M4 5h16v11H9l-5 4z']];
    $app.innerHTML = `<section class="banner home">${photo ? `<img src="${esc(photo)}" alt="">` : SCENES[S.dest]}<div class="shade"></div>
      <div class="over top"><b class="logo">TRAVEL BUDDYZ</b><button class="glass small" data-do="logout">${T('logout')}</button></div>
      <div class="over copy"><div class="kicker">${d.kicker[lang]}</div><h1>${d.l1[lang]}<br>${d.l2[lang]}</h1><div class="sub">${d.sub[lang]}</div>
        <button class="main go" data-do="nav" data-id="trips">${T('start')}</button></div>
      <label class="glass photo">${T('myphoto')}<input type="file" accept="image/*" id="photoIn" hidden></label>
      <div class="dests">${DESTS.map((x, i) => `<button class="glass dest" data-do="dest" data-id="${i}" aria-pressed="${S.dest === i}"><svg width="40" height="44" viewBox="3 0 40 44" aria-hidden="true"><rect width="46" height="44" fill="${x.sky}"/><circle cx="34" cy="12" r="6" fill="#FFD9A0"/><path d="${x.shape}" fill="${x.ink}"/><rect y="33" width="46" height="11" fill="#2A4A78"/></svg><span>${x.name}<small>${x.tag[lang]}</small></span></button>`).join('')}</div></section>
      <div class="mist center">${T('hi')} ${esc(myName())}</div>
      <section class="card countdown"><div><div class="phase">${phase}</div><h2>${esc(title)}</h2><div class="mist">${esc(when)}</div></div><div class="big"><b>${big}</b><span>${unit}</span></div></section>
      <section class="quick">${quick.map(([k, n, p]) => `<button class="q" ${nt ? '' : 'disabled'} data-do="quick" data-id="${k}"><span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><path d="${p}"/></svg></span>${n}</button>`).join('')}</section>
      <h2 id="mytrips">${T('mytrips')}</h2>
      ${!S.loaded ? `<p class="mist">${T('loading')}</p>` : S.trips.length ? '' : `<div class="card"><p>${T('empty')}</p></div>`}
      ${S.trips.map(t => `<button class="card tripcard" data-do="open" data-id="${t.id}"><h2>${esc(t.name)}</h2><span class="mist">${esc(t.destination)} · ${esc(t.start)} → ${esc(t.end)} · ${t.memberIds.length} ${T('people')}</span></button>`).join('')}
      <div class="planbar"><label class="glass when">${T('when')}<input type="date" id="planDate" value="${S.planDate}"></label><button class="main" data-do="newTrip">${T('plan')}</button></div>
      ${mainNav('home')}`;
    const pi = document.getElementById('photoIn');
    pi.onchange = () => readPhoto(pi.files[0]);
    document.getElementById('planDate').onchange = ev => { S.planDate = ev.target.value || today(); };
  }
  function readPhoto(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      if (store.set('photo' + S.dest, c.toDataURL('image/jpeg', 0.78))) render(); else toast(T('photoBig'));
    };
    img.src = url;
  }

  // ---------- Profil ----------
  function renderProfile() {
    const name = myName();
    $app.innerHTML = `<div class="row"><div class="avatar">${esc(name[0] || '?').toUpperCase()}</div><div style="flex:1"><h1>${esc(name)}</h1><div class="mist">${esc(S.user.email)}</div></div></div>
      <div class="card"><div class="row"><span>${T('myTrips')}</span><b>${S.trips.length}</b></div><button data-do="editName">${T('editName')}</button></div>
      <div class="card"><b>${T('langLbl')}</b>${langBar()}</div>
      <div class="card"><b>${T('settings')}</b><button data-do="changePw">${T('changePw')}</button><button data-do="backupAll">${T('backupAll')}</button></div>
      <div class="card"><b>${T('privacy')}</b><span class="mist">${T('privacyText')}</span></div>
      <button data-do="logout" style="color:#F6C9A8">${T('signOut')}</button>
      ${mainNav('profile')}`;
  }

  // ---------- Itinerary ----------
  function itemDur(i) {
    if (i.kind === 'flight') return Math.max(0, timeToMin(i.endTime) - timeToMin(i.time));
    if (i.kind === 'hotel') return 0;
    return Number(i.minutes) || 0;
  }
  const halalLabel = h => ({ verified: T('hVerified'), friendly: T('hFriendly'), non: T('hNon') }[h] || T('hUnknown'));
  const modeLabel = m => T(m) !== m ? T(m) : m;
  const serviceLabel = s => ({ driver: T('pDriver'), dtour: T('dTour'), ftour: T('fTour') }[s] || s);

  function viewPlan() {
    const entries = [];
    for (const i of S.items) {
      const kind = i.kind || 'place';
      entries.push({ ...i, kind, key: i.date + (i.time || ''), when: i.date });
      if (kind === 'hotel' && i.endDate) entries.push({ ...i, kind, checkout: true, key: i.endDate + (i.endTime || ''), when: i.endDate, time: i.endTime || '' });
    }
    entries.sort((a, b) => a.key.localeCompare(b.key));
    let last = '', prev = null, html = '';
    const t = trip();
    for (const i of entries) {
      if (i.when !== last) { html += `<div class="day">${esc(new Date(i.when + 'T00:00').toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }))}</div>`; last = i.when; prev = null; }
      const short = prev && !i.checkout ? timeToMin(prev.time) + itemDur(prev) - timeToMin(i.time) : 0;
      let line = '';
      if (i.kind === 'flight') line = `${esc(i.route || '')} · ${esc(i.time)} → ${esc(i.endTime || '')}`;
      else if (i.kind === 'hotel') line = `${esc(i.area || '')} · ${i.checkout ? T('coLabel') : T('ciLabel')} ${esc(i.time || '')}${!i.checkout && i.endDate ? ` → ${esc(i.endDate)}` : ''}`;
      else if (i.kind === 'food') line = `${halalLabel(i.halal)}`;
      else if (i.kind === 'transport') line = `${modeLabel(i.mode)}${i.minutes ? ` · ${i.minutes} min` : ''}`;
      else if (i.kind === 'tour') line = `${serviceLabel(i.service)}${i.phone ? ` · ${esc(i.phone)}` : ''}${i.minutes ? ` · ${Math.round(i.minutes / 6) / 10} h` : ''}`;
      else line = i.minutes ? `${i.minutes} min` : '';
      const cost = i.cost ? `<div class="costline">💰 ${esc(i.currency)} ${Number(i.cost).toLocaleString('en-US')} <span class="mist">· ${T('linkedCost')}</span></div>` : '';
      html += `<div class="card"><div class="row" style="justify-content:flex-start;align-items:flex-start"><span class="time">${esc(i.time || '')}</span><div style="flex:1"><b>${ICON[i.kind] || '📍'} ${esc(i.title)}</b><div class="mist">${line}${i.note ? ' · ' + esc(i.note) : ''}</div>${cost}${short > 0 ? `<div class="warn">${T('overlap', short)}</div>` : ''}</div></div>
        <div class="btns"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(i.title + ' ' + t.destination)}">${T('map')}</a>
        ${safeUrl(i.photos) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(i.photos)}">${T('photos')}</a>` : ''}
        ${i.checkout ? '' : `<button class="small" data-do="files" data-id="${i.id}">📎 ${S.files.filter(f => f.itemId === i.id).length || ''}</button>`}
        ${i.kind === 'food' && !isSolo() && !i.checkout ? `<button class="small" data-do="billFor" data-id="${i.id}">${T('smartBill')}</button>` : ''}
        ${i.checkout ? '' : `<button class="small" data-do="item" data-id="${i.id}">${T('edit')}</button><button class="small" data-do="delItem" data-id="${i.id}">${T('del')}</button>`}</div></div>`;
      if (!i.checkout) prev = i;
    }
    return `<button class="main" data-do="item">${T('addAct')}</button>${html || `<p class="mist center">${T('emptyPlan')}</p>`}`;
  }

  function itemForm(id, preset = {}) {
    const t = trip();
    const base = { kind: 'place', title: '', date: t.start, time: '10:00', endDate: t.end, endTime: '12:00', minutes: 60, route: '', area: '', mode: 'car', service: 'driver', phone: '', halal: 'unknown', note: '', photos: '', cost: '', currency: 'MYR', rate: 1, paidBy: me(), who: t.memberIds };
    paint({ ...base, ...(S.items.find(x => x.id === id) || {}), ...preset });
    function paint(d) {
      const k = d.kind;
      const kindBar = `<div class="kinds">${KINDS.map(([key, ic]) => `<button type="button" data-k="${key}" aria-pressed="${k === key}">${ic}<span>${T(key)}</span></button>`).join('')}</div>`;
      let f = '';
      if (k === 'flight') f = field(T('flightNo'), 'title', 'required maxlength="20" placeholder="AK 123"', d.title) + field(T('route'), 'route', 'required maxlength="40"', d.route) + `<div class="two">${field(T('date'), 'date', 'type="date" required', d.date)}${field(T('depart'), 'time', 'type="time" required', d.time)}</div>${field(T('arrive'), 'endTime', 'type="time" required', d.endTime)}`;
      else if (k === 'hotel') f = field(T('hotelName'), 'title', 'required maxlength="80"', d.title) + field(T('area'), 'area', 'maxlength="80"', d.area) + `<div class="two">${field(T('checkin'), 'date', 'type="date" required', d.date)}${field(T('checkinT'), 'time', 'type="time" required', d.time)}</div><div class="two">${field(T('checkout'), 'endDate', 'type="date" required', d.endDate)}${field(T('checkoutT'), 'endTime', 'type="time" required', d.endTime)}</div>`;
      else if (k === 'food') f = field(T('restaurant'), 'title', 'required maxlength="80"', d.title) + select(T('halal'), 'halal', [['verified', T('hVerified')], ['friendly', T('hFriendly')], ['non', T('hNon')], ['unknown', T('hUnknown')]], d.halal) + `<div class="two">${field(T('date'), 'date', 'type="date" required', d.date)}${field(T('time'), 'time', 'type="time" required', d.time)}</div>` + field(T('howLong'), 'minutes', 'type="number" min="0" inputmode="numeric"', d.minutes);
      else if (k === 'transport') f = select(T('mode'), 'mode', ['car', 'grab', 'train', 'bus', 'ferry', 'walk'].map(m => [m, T(m)]), d.mode) + field(T('fromTo'), 'route', 'required maxlength="60"', d.route) + `<div class="two">${field(T('date'), 'date', 'type="date" required', d.date)}${field(T('time'), 'time', 'type="time" required', d.time)}</div>` + field(T('howLong'), 'minutes', 'type="number" min="0" inputmode="numeric"', d.minutes);
      else if (k === 'tour') f = select(T('service'), 'service', [['driver', T('pDriver')], ['dtour', T('dTour')], ['ftour', T('fTour')]], d.service) + field(T('tourName'), 'title', 'required maxlength="80"', d.title) + field(T('phone'), 'phone', 'type="tel" maxlength="30"', d.phone) + `<div class="two">${field(T('date'), 'date', 'type="date" required', d.date)}${field(T('time'), 'time', 'type="time" required', d.time)}</div>` + field(T('hours'), 'hours', 'type="number" min="0" step="0.5" inputmode="decimal"', (Number(d.minutes) || 0) / 60);
      else f = field(T('placeName'), 'title', 'required maxlength="80"', d.title) + `<div class="two">${field(T('date'), 'date', 'type="date" required', d.date)}${field(T('time'), 'time', 'type="time" required', d.time)}</div>` + field(T('howLong'), 'minutes', 'type="number" min="0" inputmode="numeric"', d.minutes);
      const members = t.memberIds;
      const cost = `<div class="card"><b>${T('costBlock')}</b>
        <div class="two">${field(T('price'), 'cost', 'type="number" step="0.01" min="0" inputmode="decimal"', d.cost)}${select(T('currency'), 'currency', CURRENCIES.map(c => [c, c]), d.currency)}</div>
        <label>${T('rateLbl')}<input name="rate" type="number" step="any" min="0" inputmode="decimal" value="${esc(d.rate)}"></label>
        ${isSolo() ? '' : select(T('paidBy'), 'paidBy', members.map(id => [id, nameOf(id)]), d.paidBy) + `<div><span class="mist">${T('splitWith')}</span><div class="btns">${members.map(id => `<label class="check"><input type="checkbox" name="who" value="${esc(id)}" ${(d.who || members).includes(id) ? 'checked' : ''}>${esc(nameOf(id))}</label>`).join('')}</div></div>`}</div>`;
      const form = sheet(id ? T('editAct') : T('newAct'), kindBar + f + field(T('note'), 'note', 'maxlength="200"', d.note) + field(T('photoLink'), 'photos', 'type="url" placeholder="https://…"', d.photos) + cost, () => saveItem(d, id));
      form.currency.onchange = () => { if (form.currency.value === 'MYR') form.rate.value = 1; else { const used = [...S.expenses].reverse().find(e => e.currency === form.currency.value); form.rate.value = used ? used.rate : ''; form.rate.placeholder = T('rateHint'); } };
      form.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => paint({ ...d, ...readForm(form), kind: b.dataset.k }); });
    }
    function readForm(form) {
      const o = {};
      for (const el of form.elements) {
        if (!el.name || el.type === 'checkbox' || el.type === 'submit' || el.tagName === 'BUTTON') continue;
        o[el.name] = el.value;
      }
      if (o.hours !== undefined) { o.minutes = Math.round((Number(o.hours) || 0) * 60); delete o.hours; }
      const who = form.querySelectorAll('[name=who]');
      if (who.length) o.who = [...who].filter(c => c.checked).map(c => c.value);
      return o;
    }
    function saveItem(d0, id) {
      const form = $sheet.querySelector('form');
      const d = { ...d0, ...readForm(form) };
      const kind = d0.kind, iid = id || randomCode().slice(0, 20);
      if (kind === 'transport') d.title = `${modeLabel(d.mode)} · ${d.route}`;
      if (d.photos && !safeUrl(d.photos)) return T('httpsOnly');
      const cost = Number(d.cost) || 0, currency = d.currency || 'MYR', rate = currency === 'MYR' ? 1 : Number(d.rate);
      const who = isSolo() ? [me()] : (d.who || []);
      if (cost > 0) { if (!(rate > 0)) return T('rateNeeded'); if (!who.length) return T('pickOne'); }
      const item = { kind, title: String(d.title || '').trim(), date: d.date, time: d.time || '', note: String(d.note || '').trim(), photos: String(d.photos || '').trim(), cost, currency, rate: rate || 1, paidBy: d.paidBy || me(), who };
      if (kind === 'flight') Object.assign(item, { route: d.route.trim(), endTime: d.endTime });
      if (kind === 'hotel') Object.assign(item, { area: (d.area || '').trim(), endDate: d.endDate, endTime: d.endTime });
      if (kind === 'food') Object.assign(item, { halal: d.halal, minutes: Number(d.minutes) || 0 });
      if (kind === 'transport') Object.assign(item, { mode: d.mode, route: d.route.trim(), minutes: Number(d.minutes) || 0 });
      if (kind === 'tour') Object.assign(item, { service: d.service, phone: (d.phone || '').trim(), minutes: Number(d.minutes) || 0 });
      if (kind === 'place') Object.assign(item, { minutes: Number(d.minutes) || 0 });
      if (kind === 'hotel' && item.endDate < item.date) return T('endBefore');
      const jobs = [setDoc(doc(sub('items'), iid), item)];
      const eref = doc(sub('expenses'), 'it_' + iid);
      if (cost > 0) {
        const totalSen = Math.round(cost * rate * 100);
        if (!(totalSen > 0)) return T('amtPos');
        const weights = Object.fromEntries(who.map(w => [w, 1]));
        jobs.push(setDoc(eref, { desc: item.title, amount: Math.round(cost * 100), currency, rate, totalSen, paidBy: item.paidBy, split: allocate(totalSen, weights), date: item.date, itemId: iid, kind }));
      } else if (id) jobs.push(deleteDoc(eref).catch(() => {}));
      Promise.all(jobs).catch(fail);
    }
  }

  // ---------- Lampiran ----------
  async function fileToData(file) {
    if (file.type.startsWith('image/')) {
      const bmp = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      for (const q of [0.8, 0.65, 0.5]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 900000) return { data: d, type: 'image/jpeg' }; }
      throw new Error('big');
    }
    if (file.type === 'application/pdf' && file.size < 650000) {
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
      return { data, type: 'application/pdf' };
    }
    throw new Error('big');
  }
  function filesSheet(itemId) {
    const item = S.items.find(x => x.id === itemId); if (!item) return;
    const list = S.files.filter(f => f.itemId === itemId).sort((a, b) => a.ts - b.ts);
    sheet(`📎 ${item.title}`, `<div id="flist">${list.map(f => `<div class="card" data-fid="${f.id}"><div class="row"><span>${f.type === 'application/pdf' ? '📄' : '🖼️'} ${esc(f.name)}<br><span class="mist">${Math.round(f.size / 1024)} KB · ${esc(nameOf(f.uid))}</span></span></div>
        <div class="btns"><button type="button" class="small" data-fv="${f.id}">${T('view')}</button><button type="button" class="small" data-fd="${f.id}">${T('del')}</button></div><div class="fprev"></div></div>`).join('') || `<p class="mist">${T('noFiles')}</p>`}</div>
      <label class="btn scan">${T('upload')}<input type="file" accept="image/*,application/pdf" id="fileIn" hidden></label><span class="mist">${T('fileHint')}</span>`, () => {}, T('ok'));
    const root = $sheet.querySelector('form');
    root.querySelector('#fileIn').onchange = async ev => {
      const file = ev.target.files[0]; if (!file) return;
      try {
        toast(T('uploading'));
        const { data, type } = await fileToData(file), id = randomCode().slice(0, 20);
        await setDoc(doc(sub('filedata'), id), { data });
        await setDoc(doc(sub('files'), id), { itemId, name: file.name.slice(0, 60), type, size: Math.round(data.length * 0.75), uid: me(), ts: Date.now() });
        $sheet.close(); setTimeout(() => filesSheet(itemId), 400);
      } catch (e) { console.error(e); toast(e.message === 'big' ? T('fileBig') : T('failed') + (e.code || e.message)); }
    };
    root.querySelectorAll('[data-fv]').forEach(b => { b.onclick = async () => {
      const prev = b.closest('.card').querySelector('.fprev');
      try {
        const snap = await getDoc(doc(sub('filedata'), b.dataset.fv)), data = snap.data().data;
        const blobUrl = URL.createObjectURL(await (await fetch(data)).blob());
        prev.innerHTML = data.startsWith('data:image') ? `<img src="${blobUrl}" alt="" style="width:100%;border-radius:12px;margin-top:8px">` : `<a class="btn" href="${blobUrl}" target="_blank" rel="noopener" style="margin-top:8px">${T('openPdf')}</a>`;
      } catch (e) { fail(e); }
    }; });
    root.querySelectorAll('[data-fd]').forEach(b => { b.onclick = () => { if (confirm(T('confirmDelFile'))) { $sheet.close(); Promise.all([deleteDoc(doc(sub('files'), b.dataset.fd)), deleteDoc(doc(sub('filedata'), b.dataset.fd))]).catch(fail); } }; });
  }

  // ---------- Expenses ----------
  function viewMoney() {
    const list = [...S.expenses].sort((a, b) => b.date.localeCompare(a.date));
    const spend = list.filter(e => !e.payment);
    const total = spend.reduce((a, e) => a + e.totalSen, 0);
    const mine = spend.reduce((a, e) => a + (e.split[me()] || 0), 0);
    const open = S.bills.filter(b => b.status !== 'final');
    return `<div class="card"><span class="mist">${T('totalSpend')}</span><h1>${rm(total)}</h1>${isSolo() ? '' : `<span class="mist">${T('myShare')}: ${rm(mine)}</span>`}</div>
      <div class="two"><button class="main" data-do="expense">${T('addExp')}</button>${isSolo() ? '' : `<button class="main" data-do="newBill">${T('smartBill')}</button>`}</div>
      ${open.length ? `<div class="card"><b>${T('openBills')}</b>${open.map(b => `<div class="row"><span>🧾 ${esc(b.title)}</span><button class="small" data-do="openBill" data-id="${b.id}">${T('openBill')}</button></div>`).join('')}</div>` : ''}
      ${list.map(e => `<div class="card"><div class="row"><b>${esc(e.desc)}</b><b>${rm(e.totalSen)}</b></div>
        <div class="mist">${esc(e.date)} · ${esc(nameOf(e.paidBy))} ${T('paid')}${e.currency !== 'MYR' ? ` · ${esc(e.currency)} ${(e.amount / 100).toLocaleString('en-US')}` : ''}</div>
        <div class="mist">${Object.entries(e.split).map(([k, v]) => `${esc(nameOf(k))} ${rm(v)}`).join(' · ')}</div>
        ${e.itemId ? `<div class="mist">${T('fromItin')}</div>` : e.billId ? `<div class="mist">${T('fromBill')}</div>` : `<div class="btns"><button class="small" data-do="delExpense" data-id="${e.id}">${T('del')}</button></div>`}</div>`).join('') || `<p class="mist center">${T('noExp')}</p>`}`;
  }

  function viewOwe() {
    const b = balances(S.expenses), moves = settle(b);
    return `<div class="card"><h2>${T('whoPays')}</h2>${moves.map((m, n) => `<div class="row"><span>${esc(nameOf(m.from))} → ${esc(nameOf(m.to))}<br><b>${rm(m.sen)}</b></span><button class="small" data-do="paid" data-id="${n}">${T('paidBtn')}</button></div>`).join('') || `<p class="mist">${T('allSettled')}</p>`}</div>
      <div class="card"><h2>${T('balances')}</h2>${Object.entries(b).map(([k, v]) => `<div class="row"><span>${esc(nameOf(k))}</span><b>${v > 0 ? T('gets') : v < 0 ? T('owes') : ''}${rm(Math.abs(v))}</b></div>`).join('') || `<p class="mist">${T('noData')}</p>`}</div>`;
  }

  function viewGroup(t) {
    const owner = t.ownerUid === me();
    return `<div class="card"><h2>${T('members')}</h2>${t.memberIds.map(id => `<div class="row"><span>${esc(nameOf(id))}${id === t.ownerUid ? ` (${T('owner')})` : ''}</span>${owner && id !== t.ownerUid ? `<button class="small" data-do="kick" data-id="${esc(id)}">${T('kick')}</button>` : ''}</div>`).join('')}
      ${isSolo() ? (owner ? `<button class="main" data-do="unsolo">${T('toGroup')}</button>` : '') : `<button class="main" data-do="invite">${T('invite')}</button><span class="mist">${T('inviteNote')}</span>`}</div>
      <div class="card"><h2>${T('backup')}</h2><button data-do="csv">${T('dlCsv')}</button><button data-do="json">${T('dlJson')}</button></div>
      ${owner ? `<button data-do="delTrip">${T('delTrip')}</button>` : `<button data-do="leave">${T('leave')}</button>`}`;
  }

  // ---------- Chat ----------
  function viewChat() {
    return `<div class="row"><div class="btns"><button class="small" data-do="chatView" data-id="chat" aria-pressed="${S.chatView === 'chat'}">${T('chatTitle')}</button><button class="small" data-do="chatView" data-id="saved" aria-pressed="${S.chatView === 'saved'}">📌 ${T('saved')}</button></div></div>
      <div id="msgs" class="msgs">${chatHtml()}</div>
      <form id="composer" class="composer"><button type="button" class="small" data-do="attach" aria-label="+">+</button><input name="text" maxlength="1000" placeholder="${T('msg')}" autocomplete="off"><button class="main small">${T('send')}</button></form>`;
  }
  function chatHtml() {
    const msgs = [...S.messages].sort((a, b) => a.ts - b.ts);
    if (S.chatView === 'saved') {
      const list = msgs.filter(m => m.type === 'place' && (m.savedBy || []).length);
      return list.map(m => `<div class="card"><b>📍 ${esc(m.text)}</b><div class="btns"><a class="btn" target="_blank" rel="noopener" href="${esc(safeUrl(m.link))}">${T('map')}</a><button class="small" data-do="planPlace" data-id="${m.id}">${T('planIt')}</button></div></div>`).join('') || `<p class="mist center">${T('noSaved')}</p>`;
    }
    return msgs.map(m => {
      const mine = m.uid === me();
      let body = `<span style="overflow-wrap:anywhere">${esc(m.text)}</span>`;
      if (m.type === 'poll') {
        const votes = m.votes || {}, mineVote = votes[me()];
        body = `<b>📊 ${esc(m.text)}</b>${(m.options || []).map((o, i) => `<button type="button" class="small vote" data-do="vote" data-id="${m.id}:${i}" aria-pressed="${mineVote === i}"><span>${esc(o)}</span><span>${Object.values(votes).filter(v => v === i).length}</span></button>`).join('')}`;
      } else if (m.type === 'place') {
        const saved = (m.savedBy || []).includes(me());
        body = `<b>📍 ${esc(m.text)}</b><div class="btns">${safeUrl(m.link) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(m.link)}">${T('map')}</a>` : ''}<button type="button" class="small" data-do="savePlace" data-id="${m.id}" aria-pressed="${saved}">${saved ? T('savedOk') : T('savePlace')}</button></div>`;
      } else if (m.type === 'link') {
        body = `<span>${esc(m.text)}</span>${safeUrl(m.link) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(m.link)}">${T('openLink')}</a>` : ''}`;
      }
      return `<div class="bubble ${mine ? 'mine' : ''}"><small>${esc(m.name || '')}</small>${body}${mine ? `<button type="button" class="link tiny" data-do="delMsg" data-id="${m.id}">${T('delMsg')}</button>` : ''}</div>`;
    }).join('') || `<p class="mist center">${T('noMsgs')}</p>`;
  }
  function renderChatList() { const el = document.getElementById('msgs'); if (el) { el.innerHTML = chatHtml(); chatScroll(); } }
  function chatScroll() { const el = document.getElementById('msgs'); if (el && S.chatView === 'chat') el.scrollTop = el.scrollHeight; }
  function sendMsg(m) { return addDoc(sub('messages'), { uid: me(), name: myName(), ts: Date.now(), savedBy: [], ...m }).catch(fail); }
  function attachMenu() {
    sheet(T('chat'), `<div class="btns"><button type="button" data-a="poll">📊 ${T('poll')}</button><button type="button" data-a="link">🖼️ ${T('link')}</button><button type="button" data-a="place">📍 ${T('placeMsg')}</button></div>`, () => {}, T('ok'));
    $sheet.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { $sheet.close(); ({ poll: pollForm, link: linkForm, place: placeForm })[b.dataset.a](); }; });
  }
  function pollForm() {
    sheet(T('poll'), field(T('pollQ'), 'q', 'required maxlength="120"') + `<label>${T('pollOpts')}<textarea name="opts" rows="4" required maxlength="400"></textarea></label>`, f => {
      const opts = f.get('opts').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8);
      if (!f.get('q').trim() || opts.length < 2) return T('pollMin');
      sendMsg({ type: 'poll', text: f.get('q').trim(), options: opts, votes: {} });
    });
  }
  function linkForm() {
    sheet(T('link'), field(T('caption'), 'text', 'required maxlength="200"') + field(T('photoLink'), 'link', 'type="url" required placeholder="https://…"'), f => {
      if (!safeUrl(f.get('link').trim())) return T('httpsOnly');
      sendMsg({ type: 'link', text: f.get('text').trim(), link: f.get('link').trim() });
    });
  }
  function placeForm() {
    sheet(T('placeMsg'), field(T('placeName'), 'text', 'required maxlength="100"') + field(T('placeLink'), 'link', 'type="url" placeholder="https://…"'), f => {
      let link = f.get('link').trim();
      if (link && !safeUrl(link)) return T('httpsOnly');
      const text = f.get('text').trim();
      if (!link) link = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text + ' ' + trip().destination)}`;
      sendMsg({ type: 'place', text, link });
    });
  }

  // ---------- Smart bill ----------
  function newBill(preset = {}) {
    const t = trip();
    const form = sheet(T('billTitle'), field(T('shop'), 'title', 'required maxlength="80"', preset.title || '') + `<div class="two">${select(T('currency'), 'currency', CURRENCIES.map(c => [c, c]), 'MYR')}<label>${T('rateLbl')}<input name="rate" type="number" step="any" min="0" inputmode="decimal" value="1"></label></div>` +
      select(T('paidBy'), 'paidBy', t.memberIds.map(id => [id, nameOf(id)]), me()) + field(T('date'), 'date', 'type="date" required', today()), f => {
      const currency = f.get('currency'), rate = currency === 'MYR' ? 1 : Number(f.get('rate'));
      if (!(rate > 0)) return T('rateNeeded');
      const b = { title: f.get('title').trim(), currency, rate, paidBy: f.get('paidBy'), date: f.get('date'), items: [{ name: '', qty: 1, unit: 0 }], q: {}, ok: {}, tax: 0, service: 0, discount: 0, printed: 0, basis: 'food', status: 'open', by: me() };
      const id = randomCode().slice(0, 20);
      setDoc(doc(sub('bills'), id), b).then(() => { if (!S.bills.some(x => x.id === id)) S.bills.push({ id, ...b }); openBill(id); }).catch(fail);
    }, T('next'));
    form.currency.onchange = () => { form.rate.value = form.currency.value === 'MYR' ? 1 : ([...S.expenses].reverse().find(e => e.currency === form.currency.value)?.rate || ''); };
  }
  const bill = () => S.bills.find(b => b.id === S.billId);
  const draftOf = b => structuredClone({ items: b.items, tax: b.tax, service: b.service, discount: b.discount, printed: b.printed, basis: b.basis });
  function openBill(id) {
    const b = S.bills.find(x => x.id === id); if (!b) return;
    S.billId = id;
    S.billStep = b.status === 'final' ? 3 : b.by === me() ? 1 : 2;
    S.draft = S.billStep === 1 ? draftOf(b) : null;
    render(); scrollTo(0, 0);
  }
  function renderBill() {
    const b = bill(); if (!b) { S.billId = null; return render(); }
    const t = trip(), cur = b.currency, creator = b.by === me(), step = S.billStep;
    const titles = { 1: T('billStep1'), 2: T('billStep2'), 3: T('billStep3') };
    let body = '';
    if (step === 1) {
      const d = S.draft, calc = billCalc({ ...b, ...d }, t.memberIds);
      body = `<label class="btn scan">${T('scan')}<input type="file" accept="image/*" capture="environment" id="scanIn" hidden></label>
        ${d.items.map((it, i) => `<div class="card"><div class="row"><input data-f="name:${i}" aria-label="${T('item')}" value="${esc(it.name)}" placeholder="${T('item')}" maxlength="60"><button class="small" data-do="rmItem" data-id="${i}" aria-label="${T('del')}">×</button></div>
          <div class="two"><label>${T('qty')}<input data-f="qty:${i}" type="number" min="1" inputmode="numeric" value="${it.qty}"></label><label>${T('unit')} (${esc(cur)})<input data-f="unit:${i}" type="number" step="any" min="0" inputmode="decimal" value="${it.unit ? it.unit / 100 : ''}"></label></div></div>`).join('')}
        <button data-do="addBillItem">${T('addItem')}</button>
        <div class="card"><div class="two"><label>${T('taxP')}<input data-f="tax" type="number" step="any" min="0" inputmode="decimal" value="${d.tax}"></label><label>${T('svcP')}<input data-f="service" type="number" step="any" min="0" inputmode="decimal" value="${d.service}"></label>
          <label>${T('disc')}<input data-f="discount" type="number" step="any" min="0" inputmode="decimal" value="${d.discount ? d.discount / 100 : 0}"></label><label>${T('printed')}<input data-f="printed" type="number" step="any" min="0" inputmode="decimal" value="${d.printed ? d.printed / 100 : ''}"></label></div>
          <label>${T('taxOn')}<select data-f="basis"><option value="food" ${d.basis === 'food' ? 'selected' : ''}>${T('onFood')}</option><option value="foodsvc" ${d.basis === 'foodsvc' ? 'selected' : ''}>${T('onFoodSvc')}</option></select></label>
          <b class="${calc.diff === null || calc.diff === 0 ? '' : 'warn'}" id="billcheck">${billCheck(calc, cur)}</b></div>`;
    } else if (step === 2) {
      const members = isSolo() ? [me()] : t.memberIds;
      body = `<div class="card">${members.map(id => `<div class="row"><span>${esc(nameOf(id))}</span><b>${b.ok?.[id] ? '✓ ' + T('confirmed') : T('pending')}</b></div>`).join('')}</div><span class="mist">${T('tapHint')}</span>
        ${b.items.map((it, i) => `<div class="card"><div class="row"><b>${it.qty} × ${esc(it.name)}</b><b>${money(it.qty * it.unit, cur)}</b></div><div class="btns">${members.filter(id => creator || id === me()).map(id => { const c = b.q?.[i + '_' + id] || 0; return `<button class="small chipbtn" data-do="tap" data-id="${i}:${id}" aria-pressed="${c > 0}">${creator ? esc(nameOf(id).split(' ')[0]) : T('iHad')}${c > 1 ? ' ×' + c : c ? ' ✓' : ''}</button>`; }).join('')}</div></div>`).join('')}
        <button class="main" data-do="confirmMine">${T('confirmMine')}</button>`;
    } else {
      const calc = billCalc(b, t.memberIds), tot = Math.round(calc.grand * b.rate);
      const split = allocate(tot, calc.food);
      body = Object.keys(calc.share).map(id => `<div class="card"><div class="row"><b>${esc(nameOf(id))}</b><b>${money(calc.share[id], cur)}</b></div>${cur !== 'MYR' ? `<div class="mist">≈ ${rm(split[id] || 0)}</div>` : ''}</div>`).join('') +
        `<div class="card"><div class="row"><span>${T('total')}</span><b>${money(calc.grand, cur)}</b></div><div class="mist">${money(calc.sub, cur)} + service ${money(calc.service, cur)} + tax ${money(calc.tax, cur)} − ${money(calc.discount, cur)}</div></div>` +
        (calc.left ? `<p class="warn">${T('unassigned')}</p>` : '') + (b.status === 'final' ? `<p class="mist center">🔒 ${T('billFinal')}</p>` : '');
    }
    const nav = step === 1 ? `<button class="main" data-do="billNext">${T('next')}</button>` : step === 2 ? (creator ? `<button data-do="billPrev">${T('prev')}</button><button class="main" data-do="billNext">${T('next')}</button>` : '') : (b.status !== 'final' && creator ? `<button data-do="billPrev">${T('prev')}</button><button class="main" data-do="billFinal">${T('saveToExp')}</button>` : '');
    $app.innerHTML = `<div class="row"><button class="glass small" data-do="billClose">${T('billsBack')}</button><b>${esc(b.title)}</b></div><h1>${titles[step]}</h1>${body}<div class="btns" style="margin-top:6px">${nav}</div>`;
    const scanIn = document.getElementById('scanIn'); if (scanIn) scanIn.onchange = () => scanReceipt(scanIn.files[0]);
  }
  const billCheck = (c, cur) => c.diff === null ? T('noPrinted', money(c.grand, cur)) : c.diff === 0 ? T('matches', money(c.grand, cur)) : T('differs', money(c.grand, cur), money(c.diff, cur));
  function draftField(el) {
    const [k, i] = el.dataset.f.split(':'), d = S.draft, v = el.value;
    if (k === 'name') d.items[i].name = v;
    else if (k === 'qty') d.items[i].qty = Math.max(1, Math.round(Number(v)) || 1);
    else if (k === 'unit') d.items[i].unit = Math.round((Number(v) || 0) * 100);
    else if (k === 'basis') d.basis = v;
    else if (k === 'discount' || k === 'printed') d[k] = Math.round((Number(v) || 0) * 100);
    else d[k] = Number(v) || 0;
    const chk = document.getElementById('billcheck');
    if (chk) { const c = billCalc({ ...bill(), ...d }, trip().memberIds); chk.textContent = billCheck(c, bill().currency); chk.className = c.diff && c.diff !== 0 ? 'warn' : ''; }
  }
  async function scanReceipt(file) {
    if (!file) return;
    toast(T('scanning'));
    try {
      if (!window.Tesseract) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = bmp.width * k; c.height = bmp.height * k; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const { data } = await window.Tesseract.recognize(c, 'eng');
      const found = parseReceipt(data.text);
      if (!found.length) return toast(T('scanNone'));
      S.draft.items = S.draft.items.filter(i => i.name || i.unit).concat(found.map(f => ({ name: f.name, qty: f.qty, unit: Math.round(f.unit * 100) })));
      render(); toast(T('scanDone', found.length));
    } catch (e) { console.error(e); toast(T('scanFail')); }
  }
  async function saveDraft() {
    const d = S.draft, items = d.items.filter(i => i.name.trim() && i.unit > 0).map(i => ({ ...i, name: i.name.trim() }));
    if (!items.length) { toast(T('noItems')); return false; }
    const changed = JSON.stringify(items) !== JSON.stringify(bill().items);
    const patch = { items, tax: d.tax, service: d.service, discount: d.discount, printed: d.printed, basis: d.basis, ...(changed ? { q: {}, ok: {} } : {}) };
    try { await updateDoc(doc(sub('bills'), S.billId), patch); } catch (e) { fail(e); return false; }
    Object.assign(bill(), patch);
    return true;
  }

  // ---------- Borang trip & expense ----------
  function newTrip() {
    sheet(T('newTrip'), field(T('tripName'), 'name', 'required maxlength="60"') + field(T('dest'), 'destination', 'required maxlength="60"', DESTS[S.dest].name) +
      select(T('tripType'), 'type', [['friends', T('friends')], ['solo', T('solo')], ['couple', T('couple')], ['family', T('family')], ['group', T('groupT')]], 'friends') +
      `<div class="two">${field(T('from'), 'start', 'type="date" required', S.planDate)}${field(T('to'), 'end', 'type="date" required', S.planDate)}</div>`, f => {
      if (f.get('end') < f.get('start')) return T('endBefore');
      addDoc(collection(db, 'trips'), { name: f.get('name').trim(), destination: f.get('destination').trim(), type: f.get('type'), start: f.get('start'), end: f.get('end'), ownerUid: me(), memberIds: [me()], names: { [me()]: myName() }, inviteCode: randomCode() }).catch(fail);
    });
  }
  function expenseForm() {
    const members = trip().memberIds;
    const form = sheet(T('newExp'),
      field(T('forWhat'), 'desc', 'required maxlength="80"') + field(T('amount'), 'amount', 'type="number" step="0.01" min="0" inputmode="decimal" required') +
      `<div class="two">${select(T('currency'), 'currency', CURRENCIES.map(c => [c, c]), 'MYR')}<label>${T('rateLbl')}<input name="rate" type="number" step="any" min="0" inputmode="decimal" value="1"></label></div>` +
      `<div class="two">${select(T('paidBy'), 'paidBy', members.map(id => [id, nameOf(id)]), me())}${field(T('date'), 'date', 'type="date" required', today())}</div>` +
      select(T('splitMode'), 'mode', [['equal', T('equal')], ['exact', T('exact')]], 'equal') +
      members.map(id => `<div class="row"><label class="check"><input type="checkbox" name="who" value="${esc(id)}" checked>${esc(nameOf(id))}</label><input name="x_${esc(id)}" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0.00" hidden></div>`).join(''), f => {
      const amount = Number(f.get('amount')), weights = {};
      const currency = f.get('currency'), rate = currency === 'MYR' ? 1 : Number(f.get('rate'));
      if (!(rate > 0)) return T('rateNeeded');
      if (f.get('mode') === 'equal') f.getAll('who').forEach(id => { weights[id] = 1; });
      else {
        members.forEach(id => { const v = Number(f.get('x_' + id)); if (v > 0) weights[id] = v; });
        const sum = Object.values(weights).reduce((a, v) => a + v, 0);
        if (Math.abs(sum - amount) > 0.005) return T('mismatch', sum.toFixed(2), amount.toFixed(2));
      }
      if (!Object.keys(weights).length) return T('pickOne');
      const totalSen = Math.round(amount * rate * 100);
      if (!(totalSen > 0)) return T('amtPos');
      addDoc(sub('expenses'), { desc: f.get('desc').trim(), amount: Math.round(amount * 100), currency, rate, totalSen, paidBy: f.get('paidBy'), split: allocate(totalSen, weights), date: f.get('date') }).catch(fail);
    });
    form.currency.onchange = () => { form.rate.value = form.currency.value === 'MYR' ? 1 : ([...S.expenses].reverse().find(e => e.currency === form.currency.value)?.rate || ''); };
    form.mode.onchange = () => {
      const exact = form.mode.value === 'exact';
      form.querySelectorAll('[name^="x_"]').forEach(el => { el.hidden = !exact; });
      form.querySelectorAll('[name="who"]').forEach(el => { el.hidden = exact; });
    };
  }

  // ---------- Tindakan ----------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const goTab = tab => { const t = nextTrip() || S.trips[0]; if (!t) return toast(T('needTrip')); openTrip(t.id); S.tab = tab; render(); };
  const actions = {
    logout: () => signOut(auth),
    lang: id => { lang = id === 'en' ? 'en' : 'ms'; store.set('lang', lang); if ($sheet.open) $sheet.close(); render(); },
    dest: id => { S.dest = Number(id); render(); },
    nav: id => {
      if (id === 'finance') return goTab('money');
      if (id === 'groups') return goTab('chat');
      S.view = id === 'profile' ? 'profile' : 'home'; render();
      if (id === 'trips') document.getElementById('mytrips')?.scrollIntoView({ behavior: 'smooth' }); else scrollTo(0, 0);
    },
    quick: id => goTab(id),
    newTrip, open: openTrip,
    back: () => { closeTrip(); render(); },
    tab: id => { S.tab = id; render(); scrollTo(0, 0); },
    item: id => itemForm(id),
    delItem: id => confirm(T('confirmDelAct')) && Promise.all([deleteDoc(doc(sub('items'), id)), deleteDoc(doc(sub('expenses'), 'it_' + id)).catch(() => {}), ...S.files.filter(f => f.itemId === id).flatMap(f => [deleteDoc(doc(sub('files'), f.id)), deleteDoc(doc(sub('filedata'), f.id)).catch(() => {})])]).catch(fail),
    files: id => filesSheet(id),
    unsolo: () => updateDoc(doc(db, 'trips', S.tripId), { type: 'friends' }).catch(fail),
    expense: expenseForm,
    delExpense: id => confirm(T('confirmDelExp')) && deleteDoc(doc(sub('expenses'), id)).catch(fail),
    paid: n => {
      const m = settle(balances(S.expenses))[Number(n)];
      if (!m || !confirm(T('confirmPaid', nameOf(m.from), rm(m.sen), nameOf(m.to)))) return;
      addDoc(sub('expenses'), { desc: `${T('payment')}: ${nameOf(m.from)} → ${nameOf(m.to)}`, amount: m.sen, currency: 'MYR', rate: 1, totalSen: m.sen, paidBy: m.from, split: { [m.to]: m.sen }, date: today(), payment: true }).catch(fail);
    },
    invite: async () => {
      const t = trip(), url = `${location.origin}${location.pathname}?join=${t.id}.${t.inviteCode}`;
      try {
        if (navigator.share) await navigator.share({ title: t.name, text: T('inviteText', t.name), url });
        else { await navigator.clipboard.writeText(url); toast(T('linkCopied')); }
      } catch (e) { if (e.name !== 'AbortError') prompt(T('copyLink'), url); }
    },
    kick: id => confirm(T('confirmKick', nameOf(id))) && updateDoc(doc(db, 'trips', S.tripId), { memberIds: arrayRemove(id), inviteCode: randomCode() }).catch(fail),
    leave: () => confirm(T('confirmLeave')) && updateDoc(doc(db, 'trips', S.tripId), { memberIds: arrayRemove(me()) }).catch(fail),
    delTrip: async () => {
      if (!confirm(T('confirmDelTrip'))) return;
      const id = S.tripId;
      try {
        for (const name of ['items', 'expenses', 'bills', 'messages', 'files', 'filedata']) for (const d of (await getDocs(sub(name))).docs) await deleteDoc(d.ref);
        closeTrip(); await deleteDoc(doc(db, 'trips', id)); render();
      } catch (e) { fail(e); }
    },
    csv: () => {
      const q = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const rows = [['Date', 'Description', 'Paid by', 'Currency', 'Original', 'RM', 'Split']];
      S.expenses.forEach(e => rows.push([e.date, e.desc, nameOf(e.paidBy), e.currency, (e.amount / 100).toFixed(2), (e.totalSen / 100).toFixed(2), Object.entries(e.split).map(([k, v]) => `${nameOf(k)} ${(v / 100).toFixed(2)}`).join('; ')]));
      download('expenses.csv', '﻿' + rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
    },
    json: () => { const { inviteCode, joinAttempt, ...info } = trip(); download('travel-buddyz-backup.json', JSON.stringify({ trip: info, itinerary: S.items, expenses: S.expenses, bills: S.bills, chat: S.messages }, null, 2), 'application/json'); },
    backupAll: async () => {
      try {
        const out = [];
        for (const t of S.trips) {
          const { inviteCode, joinAttempt, ...info } = t;
          const get = async n => (await getDocs(collection(db, 'trips', t.id, n))).docs.map(d => ({ id: d.id, ...d.data() }));
          out.push({ trip: info, itinerary: await get('items'), expenses: await get('expenses'), bills: await get('bills') });
        }
        download('travel-buddyz-all.json', JSON.stringify(out, null, 2), 'application/json');
      } catch (e) { fail(e); }
    },
    changePw: () => sendPasswordResetEmail(auth, S.user.email).then(() => toast(T('pwSent'))).catch(fail),
    editName: () => sheet(T('editName'), field(T('name'), 'name', 'required maxlength="40"', myName()), f => {
      const n = f.get('name').trim();
      updateProfile(S.user, { displayName: n }).then(() => Promise.all(S.trips.map(t => updateDoc(doc(db, 'trips', t.id), { ['names.' + me()]: n }).catch(() => {})))).then(() => { toast(T('nameSaved')); render(); }).catch(fail);
    }),
    // chat
    chatView: id => { S.chatView = id; render(); },
    attach: attachMenu,
    vote: v => { const [id, i] = v.split(':'); updateDoc(doc(sub('messages'), id), { ['votes.' + me()]: Number(i) }).catch(fail); },
    savePlace: id => { const m = S.messages.find(x => x.id === id); if (!m) return; updateDoc(doc(sub('messages'), id), { savedBy: (m.savedBy || []).includes(me()) ? arrayRemove(me()) : arrayUnion(me()) }).catch(fail); },
    delMsg: id => deleteDoc(doc(sub('messages'), id)).catch(fail),
    planPlace: id => { const m = S.messages.find(x => x.id === id); if (m) { S.tab = 'plan'; render(); itemForm(null, { kind: 'place', title: m.text }); } },
    // bill
    newBill: () => newBill(),
    billFor: id => { const i = S.items.find(x => x.id === id); newBill({ title: i?.title }); },
    openBill,
    billClose: () => { S.billId = null; S.draft = null; render(); },
    addBillItem: () => { S.draft.items.push({ name: '', qty: 1, unit: 0 }); render(); },
    rmItem: i => { S.draft.items.splice(Number(i), 1); if (!S.draft.items.length) S.draft.items.push({ name: '', qty: 1, unit: 0 }); render(); },
    billNext: async () => {
      if (S.billStep === 1) { if (!(await saveDraft())) return; S.draft = null; S.billStep = 2; }
      else if (S.billStep === 2) S.billStep = 3;
      render(); scrollTo(0, 0);
    },
    billPrev: () => { if (S.billStep === 3) S.billStep = 2; else if (S.billStep === 2) { S.draft = draftOf(bill()); S.billStep = 1; } render(); },
    tap: v => {
      const [i, id] = v.split(':'), b = bill(), key = i + '_' + id, c = b.q?.[key] || 0, n = c >= 3 ? 0 : c + 1;
      b.q = { ...(b.q || {}), [key]: n }; b.ok = { ...(b.ok || {}), [id]: false };
      updateDoc(doc(sub('bills'), S.billId), { ['q.' + key]: n, ['ok.' + id]: false }).catch(fail);
      render();
    },
    confirmMine: () => { updateDoc(doc(sub('bills'), S.billId), { ['ok.' + me()]: true }).catch(fail); const b = bill(); b.ok = { ...(b.ok || {}), [me()]: true }; render(); toast(T('confirmed')); },
    billFinal: async () => {
      const b = bill(), t = trip(), calc = billCalc(b, t.memberIds);
      if (calc.left) return toast(T('unassigned'));
      const pending = Object.keys(calc.food).some(id => !b.ok?.[id]);
      if (pending && !confirm(T('someUnconfirmed'))) return;
      const totalSen = Math.round(calc.grand * b.rate);
      try {
        await setDoc(doc(sub('expenses'), 'bill_' + b.id), { desc: '🧾 ' + b.title, amount: calc.grand, currency: b.currency, rate: b.rate, totalSen, paidBy: b.paidBy, split: allocate(totalSen, calc.food), date: b.date, billId: b.id });
        await updateDoc(doc(sub('bills'), b.id), { status: 'final' });
        b.status = 'final'; render();
      } catch (e) { fail(e); }
    }
  };
  $sheet.addEventListener('click', ev => {
    const el = ev.target.closest('[data-do="lang"]');
    if (el) actions.lang(el.dataset.id);
  });
  $app.addEventListener('click', ev => {
    const el = ev.target.closest('[data-do]');
    if (el && !el.disabled) actions[el.dataset.do]?.(el.dataset.id);
  });
  $app.addEventListener('change', ev => { const el = ev.target.closest('[data-f]'); if (el && S.draft) draftField(el); });
  $app.addEventListener('submit', ev => {
    if (ev.target.id !== 'composer') return;
    ev.preventDefault();
    const v = ev.target.text.value.trim(); if (!v) return;
    ev.target.text.value = ''; sendMsg({ type: 'text', text: v });
  });
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
