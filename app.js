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
const KINDS = [['flight', '✈️'], ['hotel', '🏨'], ['food', '🍽️'], ['place', '📍'], ['tour', '🧭']];
const ICON = { ...Object.fromEntries(KINDS), transport: '🚗' };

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

  const S = { dest: 0, planDate: today(), view: 'home', user: null, trips: [], tripId: null, tab: 'plan', items: [], expenses: [], bills: [], messages: [], files: [], legs: [], services: [], share: [], meta: {}, myDocs: [], chatView: 'chat', loaded: false, billId: null, billStep: 1, draft: null, day: null, itab: 'tl', prayer: false, prayerData: {}, reorder: false, openLeg: null, sub: null, fin: 'ov', openWho: null, openExp: null, openSvc: null, bk: 'flight', vault: null, payd: null, tripTab: 'upcoming' };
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
    closeTrip(); S.tripId = id; S.tab = 'dash'; S.chatView = 'chat'; S.sub = null; S.day = null; S.openLeg = null;
    for (const name of ['items', 'expenses', 'bills', 'messages', 'files', 'legs', 'services', 'share', 'meta']) stopSubs.push(onSnapshot(sub(name), snap => {
      if (name === 'meta') S.meta = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
      else S[name] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (name === 'messages') { if (S.tab === 'chat' && !S.billId) renderChatList(); return; }
      if (name === 'files') { if (!$sheet.open) render(); return; }
      if (name === 'bills' && S.billId && S.billStep === 1 && S.draft) return; // jangan ganggu taipan
      render();
    }, fail));
    render(); scrollTo(0, 0);
  }
  function closeTrip() { stopSubs.forEach(f => f()); stopSubs = []; S.tripId = null; S.items = []; S.expenses = []; S.bills = []; S.messages = []; S.files = []; S.legs = []; S.services = []; S.share = []; S.meta = {}; S.myDocs = []; S.billId = null; S.draft = null; S.sub = null; }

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
  const TABS = () => isSolo() ? [['dash', T('dash')], ['plan', T('itin')], ['money', T('finance')], ['group', T('group')]] : [['dash', T('dash')], ['plan', T('itin')], ['money', T('finance')], ['chat', T('chat')], ['group', T('group')]];
  function render() {
    if (!S.user) return renderAuth();
    if (S.tripId && S.billId) return renderBill();
    if (S.user && store.get('pin') && !unlocked) return renderLock();
    if (!S.tripId) return ({ profile: renderProfile, trips: renderTrips, vault: renderVault, payments: renderPayments, settings: renderSettings }[S.view] || renderHome)();
    const t = trip();
    if (!t) { $app.innerHTML = `<p class="center">${T('loading')}</p>`; return; }
    if (!TABS().some(([k]) => k === S.tab)) S.tab = 'dash';
    const views = { dash: viewDash, plan: viewPlan, money: viewMoney, group: viewGroup, chat: viewChat };
    $app.innerHTML = `<section class="banner">${SCENES[sceneFor(t.destination + t.name)].replace('xMidYMax', 'xMidYMid')}<div class="shade"></div>
      <div class="over top"><button class="glass small" data-do="back">${T('back')}</button><span class="row" style="gap:6px;flex:0 0 auto">${isSolo() ? '' : `<button class="glass small" data-do="invite">${T('inviteShort')}</button>`}<span class="glass chip">${esc(t.destination)}</span></span></div>
      <div class="over bot"><h1>${esc(t.name)}</h1><div class="mist">${esc(t.start)} → ${esc(t.end)} · ${t.memberIds.length} ${T('people')}</div></div></section>
      ${S.sub ? `<div class="row"><button class="small" data-do="sub" data-id="">← ${T('dash')}</button><h2>${subTitle()}</h2></div>${subViews[S.sub](t)}` : views[S.tab](t)}
      <nav class="tabs" style="grid-template-columns:repeat(${TABS().length},1fr)">${TABS().map(([k, n]) => `<button data-do="tab" data-id="${k}" aria-current="${S.tab === k}">${n}</button>`).join('')}</nav>`;
    if (S.tab === 'chat' && !S.sub) chatScroll();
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
      ${store.get('welcomed') ? '' : welcomeCard()}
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
      <div class="card"><button data-do="nav" data-id="vault">🪪 ${T('vault')}</button><button data-do="nav" data-id="payments">💳 ${T('payments')}</button><button data-do="nav" data-id="settings">⚙️ ${T('settings')}</button></div>
      <div class="card"><b>${T('langLbl')}</b>${langBar()}</div>
      <div class="card"><button data-do="changePw">${T('changePw')}</button><button data-do="backupAll">${T('backupAll')}</button></div>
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

  // ---------- Pecahan kos (dikongsi borang aktiviti & expense) ----------
  const MODES = ['car', 'grab', 'train', 'bus', 'walk'];
  const SPLITS = () => [['equal', T('equal')], ['exact', T('exact')], ['pct', T('pct')], ['ratio', T('ratio')], ['none', T('notShared')]];
  const formObj = form => {
    const o = {};
    for (const el of form.elements) {
      if (!el.name || el.type === 'checkbox' || el.type === 'submit' || el.tagName === 'BUTTON') continue;
      o[el.name] = el.value;
    }
    const who = form.querySelectorAll('[name=who]');
    if (who.length) o.who = [...who].filter(c => c.checked).map(c => c.value);
    return o;
  };
  const lastCur = () => { const e = [...S.expenses].reverse().find(x => x.currency && x.currency !== 'MYR'); return e ? e.currency : 'MYR'; };
  const lastRate = cur => cur === 'MYR' ? 1 : ([...S.expenses].reverse().find(x => x.currency === cur)?.rate || '');
  function splitHtml(d, members) {
    const mode = d.smode || 'equal', who = d.who || members;
    const part = (pre, id, m, dflt) => d[pre + id] ?? (d.smode === m && d.parts?.[id] != null ? d.parts[id] : dflt);
    return select(T('splitMode'), 'smode', SPLITS(), mode) +
      `<div class="sp sp-equal"><span class="mist">${T('splitWith')}</span><div class="btns">${members.map(id => `<label class="check"><input type="checkbox" name="who" value="${esc(id)}" ${who.includes(id) ? 'checked' : ''}>${esc(nameOf(id))}</label>`).join('')}</div></div>
      <div class="sp sp-exact"><span class="mist">${T('exactHint')}</span>${members.map(id => `<label>${esc(nameOf(id))}<input name="x_${esc(id)}" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(part('x_', id, 'exact', ''))}"></label>`).join('')}</div>
      <div class="sp sp-pct"><span class="mist">${T('pctHint')}</span>${members.map(id => `<label>${esc(nameOf(id))} (%)<input name="pc_${esc(id)}" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(part('pc_', id, 'pct', ''))}"></label>`).join('')}</div>
      <div class="sp sp-ratio"><span class="mist">${T('ratioHint')}</span><div class="btns">${members.map(id => { const r = Number(part('r_', id, 'ratio', 1)); return `<button type="button" class="chipbtn" data-r="${esc(id)}" aria-pressed="${r > 0}">${esc(nameOf(id))} <b>${r > 0 ? '×' + r : T('off')}</b></button><input type="hidden" name="r_${esc(id)}" value="${r}">`; }).join('')}</div></div>`;
  }
  function bindSplit(form) {
    if (!form.elements.smode) return;
    const show = () => form.querySelectorAll('.sp').forEach(el => { el.hidden = !el.classList.contains('sp-' + form.elements.smode.value); });
    form.elements.smode.onchange = show; show();
    form.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => {
      const i = form.elements['r_' + b.dataset.r], n = (Number(i.value) + 1) % 4;
      i.value = n; b.setAttribute('aria-pressed', n > 0); b.querySelector('b').textContent = n ? '×' + n : T('off');
    }; });
  }
  function readSplit(d, members, cost, payer) {
    const mode = d.smode || 'equal', w = {};
    if (mode === 'none') return { mode, w: { [payer]: 1 }, parts: null };
    let parts = null;
    if (mode === 'equal') (d.who || []).forEach(id => { w[id] = 1; });
    else {
      parts = {};
      const pre = mode === 'exact' ? 'x_' : mode === 'pct' ? 'pc_' : 'r_';
      members.forEach(id => { const v = Number(d[pre + id]); if (v > 0) { w[id] = v; parts[id] = v; } });
      const sum = Object.values(w).reduce((a, v) => a + v, 0);
      if (mode === 'exact' && Math.abs(sum - cost) > 0.005) return { err: T('mismatch', sum.toFixed(2), cost.toFixed(2)) };
      if (mode === 'pct' && Math.abs(sum - 100) > 0.01) return { err: T('pctSum', sum.toFixed(2)) };
    }
    if (!Object.keys(w).length) return { err: T('pickOne') };
    return { mode, w, parts };
  }
  function parseEmail(txt, kind) {
    const t = String(txt || ''), r = {}, M = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    const dates = [...t.matchAll(/\b(20\d\d-\d\d-\d\d)\b|\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(20\d\d)\b/gi)]
      .map(m => m[1] || `${m[4]}-${String(M.indexOf(m[3].toLowerCase()) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`);
    const times = [...t.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)].map(m => m[1].padStart(2, '0') + ':' + m[2]);
    if (dates[0]) r.date = dates[0];
    if (times[0]) r.time = times[0];
    if (kind === 'flight') {
      const fn = t.match(/\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{2,4})\b/), rt = t.match(/\b([A-Z]{3})\s*(?:-|–|→|>|to)\s*([A-Z]{3})\b/);
      if (fn) r.title = fn[1] + ' ' + fn[2];
      if (rt) r.route = rt[1] + ' → ' + rt[2];
      if (times[1]) r.endTime = times[1];
    } else if (kind === 'hotel') {
      if (dates[1]) r.endDate = dates[1];
      if (times[1]) r.endTime = times[1];
      const nm = t.split('\n').map(x => x.trim()).find(x => /hotel|villa|resort|inn|hostel|homestay/i.test(x) && x.length < 80);
      if (nm) r.title = nm;
    }
    return r;
  }

  // ---------- Itinerary ----------
  const dayList = t => { const out = []; const d = new Date(t.start + 'T00:00'); for (let i = 0; i < 45; i++) { const s = d.toLocaleDateString('en-CA'); out.push(s); if (s >= t.end) break; d.setDate(d.getDate() + 1); } return out; };
  function curDay(t) { const days = dayList(t); if (!S.day || !days.includes(S.day)) S.day = days.includes(today()) ? today() : days[0]; return days; }
  const mapsLink = q => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  const legOf = id => S.legs.find(x => x.id === id) || {};
  const PRAYERS = () => lang === 'en' ? [['Fajr', 'Fajr'], ['Dhuhr', 'Dhuhr'], ['Asr', 'Asr'], ['Maghrib', 'Maghrib'], ['Isha', 'Isha']] : [['Fajr', 'Subuh'], ['Dhuhr', 'Zohor'], ['Asr', 'Asar'], ['Maghrib', 'Maghrib'], ['Isha', 'Isyak']];
  async function fetchPrayer(day) {
    const key = day + lang;
    if (S.prayerData[key]) return;
    try {
      const [y, m, d] = day.split('-');
      const j = await (await fetch(`https://api.aladhan.com/v1/timingsByAddress/${d}-${m}-${y}?address=${encodeURIComponent(trip().destination)}`)).json();
      S.prayerData[key] = PRAYERS().map(([k, n]) => `${n} ${String(j.data.timings[k]).slice(0, 5)}`).join(' · ');
    } catch { S.prayerData[key] = T('prayerFail'); }
    render();
  }

  function legHtml(from, to) {
    const l = legOf(from.id), open = S.openLeg === from.id, mode = l.mode || 'car', cur = l.currency || lastCur();
    const label = `${modeLabel(mode)} ${T('toNext')} · ${l.fare > 0 ? esc(cur) + ' ' + Number(l.fare).toLocaleString('en-US') : T('fareNone')} ${open ? '▴' : '▾'}`;
    let body = '';
    if (open) {
      const nf = S.files.filter(f => f.itemId === 'leg_' + from.id).length;
      body = `<div class="card legbox" id="legbox">
        <div class="two">${select(T('mode'), 'mode', MODES.map(m => [m, T(m)]), mode)}${field(T('fare'), 'fare', 'type="number" step="0.01" min="0" inputmode="decimal"', l.fare || '')}</div>
        <div class="two">${select(T('currency'), 'currency', CURRENCIES.map(c => [c, c]), cur)}${field(T('rateLbl'), 'rate', 'type="number" step="any" min="0" inputmode="decimal"', l.rate || lastRate(cur))}</div>
        ${isSolo() ? '' : select(T('payBy'), 'pay', [['group', T('payGroup')], ['me', T('payMe')]], l.pay || 'group')}
        <button class="main" data-do="legSave" data-id="${from.id}" data-to="${to.id}">${T('save')}</button>
        <div class="row"><span class="mist">${T('receiptDay')}</span><button class="small" data-do="files" data-id="leg_${from.id}">📎 ${nf || T('upload')}</button></div>
        <div class="two"><button data-do="routeSteps" data-id="${from.id}" data-to="${to.id}">${T('routeSteps')}</button><button data-do="costRec" data-id="${from.id}" data-to="${to.id}">${T('costRecord')}</button></div>
        ${l.steps ? `<ol class="steps">${String(l.steps).split('\n').filter(Boolean).map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}</div>`;
    }
    return `<div class="leg"><button class="legbtn" data-do="leg" data-id="${from.id}" aria-expanded="${open}">${label}</button></div>${body}`;
  }

  function viewPlan(t) {
    const days = curDay(t), day = S.day;
    const dayBar = `<div class="days">${days.map((d, i) => `<button class="small" data-do="day" data-id="${d}" aria-pressed="${day === d}">${T('dayN', i + 1)} · ${new Date(d + 'T00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}</button>`).join('')}${t.ownerUid === me() ? `<button class="small dashed" data-do="addDay">${T('addDayBtn')}</button>` : ''}</div>`;
    const itabs = `<div class="days">${[['tl', 'Timeline'], ['sv', T('services')], ['dc', T('docs')], ['fn', T('finance')], ['mm', T('memories')]].map(([k, n]) => `<button class="small" data-do="itab" data-id="${k}" aria-pressed="${S.itab === k}">${n}</button>`).join('')}</div>`;
    const tools = `<div class="two"><button class="small" data-do="prayer" aria-pressed="${S.prayer}">${T('prayerT')}${S.prayer ? ' ✓' : ''}</button><button class="small" data-do="svcNew">${T('addSvc')}</button></div>`;
    const head = `<div class="row"><b>${esc(new Date(day + 'T00:00').toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }))}</b><button class="small" data-do="reorder" aria-pressed="${S.reorder}">${T('reorder')}</button></div>`;
    let body = '';
    const dayItems = S.items.filter(i => i.date === day || (i.kind === 'hotel' && i.endDate === day));
    if (S.itab === 'sv') {
      const list = svcVisible().filter(s => s.date === day);
      body = list.map(svcCard).join('') || `<p class="mist center">${T('noSvcDay')}</p>`;
    } else if (S.itab === 'dc') {
      const ids = new Set(dayItems.map(i => i.id));
      const fs = S.files.filter(f => ids.has(f.itemId));
      body = fs.map(f => `<div class="card"><div class="row"><span>${f.type === 'application/pdf' ? '📄' : '🖼️'} ${esc(f.name)}<br><span class="mist">${esc(S.items.find(i => i.id === f.itemId)?.title || '')}</span></span><button class="small" data-do="files" data-id="${f.itemId}">${T('view')}</button></div></div>`).join('') || `<p class="mist center">${T('noFiles')}</p>`;
    } else if (S.itab === 'fn') {
      const ex = S.expenses.filter(e => e.date === day && !e.payment), tot = ex.reduce((a, e) => a + e.totalSen, 0);
      body = `<div class="card"><span class="mist">${T('totalSpend')}</span><h2>${rm(tot)}</h2></div>` + (ex.map(e => `<div class="card"><div class="row"><b>${esc(e.desc)}</b><b>${rm(e.totalSen)}</b></div></div>`).join('') || `<p class="mist center">${T('noExp')}</p>`);
    } else if (S.itab === 'mm') {
      const ph = dayItems.filter(i => safeUrl(i.photos));
      body = ph.map(i => `<div class="card"><div class="row"><b>${ICON[i.kind] || '📍'} ${esc(i.title)}</b><a class="btn" target="_blank" rel="noopener" href="${esc(i.photos)}">${T('photos')}</a></div></div>`).join('') || `<p class="mist center">${T('noPhotos')}</p>`;
      body += `<button data-do="sub" data-id="memories">${T('memories')} →</button>`;
    } else {
      const entries = [];
      for (const i of S.items) {
        const kind = i.kind || 'place';
        if (i.date === day) entries.push({ ...i, kind, key: i.date + (i.time || ''), when: i.date });
        if (kind === 'hotel' && i.endDate === day) entries.push({ ...i, kind, checkout: true, key: i.endDate + (i.endTime || ''), when: i.endDate, time: i.endTime || '' });
      }
      entries.sort((a, b) => a.key.localeCompare(b.key));
      if (S.prayer) { fetchPrayer(day); body += `<div class="card prayer">🌙 ${esc(S.prayerData[day + lang] || T('loading'))}<div class="mist">aladhan.com · ${esc(t.destination)}</div></div>`; }
      body += svcVisible().filter(s => s.date === day).map(svcCard).join('');
      let prev = null;
      entries.forEach((i, idx) => {
        const short = prev && !i.checkout ? timeToMin(prev.time) + itemDur(prev) - timeToMin(i.time) : 0;
        let line = '';
        if (i.kind === 'flight') line = `${esc(i.route || '')} · ${esc(i.time)} → ${esc(i.endTime || '')}`;
        else if (i.kind === 'hotel') line = `${esc(i.area || '')} · ${i.checkout ? T('coLabel') : T('ciLabel')} ${esc(i.time || '')}${!i.checkout && i.endDate ? ` → ${esc(i.endDate)}` : ''}`;
        else if (i.kind === 'food') line = `${halalLabel(i.halal)}`;
        else if (i.kind === 'transport') line = `${modeLabel(i.mode)}${i.minutes ? ` · ${i.minutes} min` : ''}`;
        else if (i.kind === 'tour') line = `${i.bookedWith ? esc(i.bookedWith) + ' · ' : ''}${serviceLabel(i.service)}${i.phone ? ` · ${esc(i.phone)}` : ''}${i.minutes ? ` · ${Math.round(i.minutes / 6) / 10} h` : ''}`;
        else line = i.minutes ? `${i.minutes} min` : '';
        const cost = i.cost ? `<div class="costline">💰 ${esc(i.currency)} ${Number(i.cost).toLocaleString('en-US')} <span class="mist">· ${T('linkedCost')}</span></div>` : '';
        const nf = S.files.filter(f => f.itemId === i.id).length;
        const mapQ = safeUrl(i.location) || mapsLink(i.title + ' ' + t.destination);
        body += `<div class="card"><div class="row" style="justify-content:flex-start;align-items:flex-start"><span class="time">${esc(i.time || '')}</span><div style="flex:1"><b>${ICON[i.kind] || '📍'} ${esc(i.title)}</b><div class="mist">${line}${i.note ? ' · ' + esc(i.note) : ''}</div>${cost}${short > 0 ? `<div class="warn">${T('overlap', short)}</div>` : ''}</div>
          ${S.reorder && !i.checkout ? `<div class="mv"><button class="small" data-do="mv" data-id="${i.id}" data-d="-1" aria-label="up">↑</button><button class="small" data-do="mv" data-id="${i.id}" data-d="1" aria-label="down">↓</button></div>` : ''}</div>
          <div class="btns"><a class="btn" target="_blank" rel="noopener" href="${esc(mapQ)}">${T('map')}</a>
          ${safeUrl(i.bookingLink) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(i.bookingLink)}">${T('booking')}</a>` : ''}
          ${safeUrl(i.photos) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(i.photos)}">${T('photos')}</a>` : ''}
          ${i.checkout ? '' : `<button class="small" data-do="files" data-id="${i.id}">📎 ${nf || ''}</button>`}
          ${i.kind === 'food' && !isSolo() && !i.checkout ? `<button class="small" data-do="billFor" data-id="${i.id}">${T('smartBill')}</button>` : ''}
          ${i.checkout ? '' : `<button class="small" data-do="item" data-id="${i.id}">${T('edit')}</button><button class="small" data-do="delItem" data-id="${i.id}">${T('del')}</button>`}</div></div>`;
        const nx = entries[idx + 1];
        if (!i.checkout) prev = i;
        if (nx && !i.checkout && !nx.checkout) body += legHtml(i, nx);
      });
      if (!entries.length) body += `<p class="mist center">${T('emptyPlan')}</p>`;
    }
    return `<div class="row"><b>${T('itin')}</b><span class="mist">${esc(t.name)}</span></div>${dayBar}${itabs}${tools}${head}${body}<button class="main" data-do="item">${T('addAct')}</button>`;
  }

  // Perjalanan antara tempat: simpan tambang -> expense leg_<id>
  async function saveLeg(fromId, toId, box) {
    const get = n => box.querySelector(`[name=${n}]`)?.value;
    const from = S.items.find(i => i.id === fromId), to = S.items.find(i => i.id === toId);
    if (!from || !to) return;
    const fare = Number(get('fare')) || 0, currency = get('currency') || 'MYR', rate = currency === 'MYR' ? 1 : Number(get('rate'));
    const pay = isSolo() ? 'me' : (get('pay') || 'group'), mode = get('mode') || 'car';
    if (fare > 0 && !(rate > 0)) return toast(T('rateNeeded'));
    const old = legOf(fromId);
    const leg = { mode, fare, currency, rate: rate || 1, pay, toId };
    const eref = doc(sub('expenses'), 'leg_' + fromId);
    try {
      const jobs = [setDoc(doc(sub('legs'), fromId), leg, { merge: true })];
      if (fare > 0) {
        const est = Math.round(fare * rate * 100), totalSen = old.bank > 0 ? Math.round(old.bank * 100) : est;
        const weights = pay === 'group' ? Object.fromEntries(trip().memberIds.map(m => [m, 1])) : { [me()]: 1 };
        jobs.push(setDoc(eref, { desc: `${modeLabel(mode)} · ${from.title} → ${to.title}`, amount: Math.round(fare * 100), currency, rate, totalSen, paidBy: me(), split: allocate(totalSen, weights), date: from.date, legId: fromId, cat: 'transport', smode: pay === 'group' ? 'equal' : 'none' }));
      } else jobs.push(deleteDoc(eref).catch(() => {}));
      await Promise.all(jobs); toast(T('saved2'));
    } catch (e) { fail(e); }
  }
  const stamp = what => `${new Date().toLocaleString('en-GB').slice(0, 17)} · ${myName()} · ${what}`;
  function costRec(fromId, toId) {
    const l = legOf(fromId), from = S.items.find(i => i.id === fromId), to = S.items.find(i => i.id === toId);
    if (!from || !to) return;
    const cur = l.currency || 'MYR';
    const body = `<div class="card"><b>${T('origPlan')}</b>${select(T('mode'), 'pmode', MODES.map(m => [m, T(m)]), l.planMode || l.mode || 'car')}
        <div class="two">${field(T('estMin') + ' (' + cur + ')', 'estMin', 'type="number" step="0.01" min="0" inputmode="decimal"', l.estMin ?? '')}${field(T('estMax') + ' (' + cur + ')', 'estMax', 'type="number" step="0.01" min="0" inputmode="decimal"', l.estMax ?? '')}</div></div>
      <div class="card"><b>${T('actualFare')}</b><div class="row"><span>${esc(modeLabel(l.mode || 'car'))}</span><b>${esc(cur)} ${Number(l.fare || 0).toLocaleString('en-US')}</b></div>
        <span class="mist">${T('rateSaved')}: 1 ${esc(cur)} = RM ${l.rate || 1}</span></div>
      <div class="card">${select(T('payMethod'), 'method', [['', '—'], ['credit', T('mCredit')], ['debit', T('mDebit')], ['ewallet', T('mEwallet')], ['cash', T('mCash')]], l.method || '')}
        ${field(T('bankFinal'), 'bank', 'type="number" step="0.01" min="0" inputmode="decimal"', l.bank ?? '')}<span class="mist">${T('bankHint')}</span>
        <div class="row"><span class="mist">${T('status')}</span><b class="badge ${l.bank > 0 ? 'ok' : ''}">${l.bank > 0 ? T('finalised') : T('estimated')}</b></div></div>
      <div class="card"><b>${T('audit')}</b>${(l.hist || []).slice().reverse().map(h => `<div class="mist">${esc(h)}</div>`).join('') || `<span class="mist">—</span>`}</div>`;
    sheet(T('costRecord'), body, f => {
      const bank = f.get('bank') === '' ? null : Number(f.get('bank'));
      if (bank !== null && !(bank >= 0)) return T('amtPos');
      const upd = { planMode: f.get('pmode'), method: f.get('method') || '', estMin: f.get('estMin') === '' ? null : Number(f.get('estMin')), estMax: f.get('estMax') === '' ? null : Number(f.get('estMax')), bank: bank || null };
      const note = [];
      if ((l.bank || null) !== upd.bank) note.push(upd.bank ? `${T('bankFinal')} RM ${upd.bank.toFixed(2)}` : T('bankCleared'));
      if ((l.method || '') !== upd.method && upd.method) note.push(T('payMethod') + ': ' + upd.method);
      if (note.length) upd.hist = arrayUnion(stamp(note.join(', ')));
      const jobs = [setDoc(doc(sub('legs'), fromId), upd, { merge: true })];
      const ex = S.expenses.find(e => e.id === 'leg_' + fromId);
      if (ex) {
        const total = upd.bank ? Math.round(upd.bank * 100) : Math.round(ex.amount * ex.rate);
        jobs.push(updateDoc(doc(sub('expenses'), ex.id), { totalSen: total, split: allocate(total, ex.split), finalSen: upd.bank ? total : null }));
      }
      Promise.all(jobs).catch(fail);
    });
  }
  function routeSteps(fromId, toId) {
    const l = legOf(fromId), from = S.items.find(i => i.id === fromId), to = S.items.find(i => i.id === toId), t = trip();
    if (!from || !to) return;
    const tm = { car: 'driving', grab: 'driving', train: 'transit', bus: 'transit', walk: 'walking' }[l.mode || 'car'];
    const url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from.title + ' ' + t.destination)}&destination=${encodeURIComponent(to.title + ' ' + t.destination)}&travelmode=${tm}`;
    sheet(T('routeSteps'), `<div class="card"><b>${esc(from.title)} → ${esc(to.title)}</b><div class="mist">${esc(modeLabel(l.mode || 'car'))}</div><a class="btn" target="_blank" rel="noopener" href="${esc(url)}">${T('openDir')}</a></div>
      <label>${T('stepsLbl')}<textarea name="steps" rows="6" maxlength="800" placeholder="${T('stepsHint')}">${esc(l.steps || '')}</textarea></label>`, f => {
      setDoc(doc(sub('legs'), fromId), { steps: f.get('steps').trim() }, { merge: true }).catch(fail);
    });
  }

  function itemForm(id, preset = {}) {
    const t = trip();
    const base = { kind: 'place', title: '', date: S.day || t.start, time: '10:00', endDate: t.end, endTime: '12:00', minutes: 60, route: '', area: '', service: 'driver', phone: '', halal: 'unknown', note: '', photos: '', bookingLink: '', location: '', bookedWith: '', cost: '', currency: 'MYR', rate: 1, paidBy: me(), who: t.memberIds, smode: 'equal' };
    const cur = S.items.find(x => x.id === id);
    paint({ ...base, ...(cur || {}), ...preset });
    function paint(d) {
      const k = d.kind === 'transport' ? 'place' : d.kind;
      const kindBar = `<div class="kinds">${KINDS.map(([key, ic]) => `<button type="button" data-k="${key}" aria-pressed="${k === key}">${ic}<span>${T(key)}</span></button>`).join('')}</div>`;
      const dt = `<div class="two">${field(T('date'), 'date', 'type="date" required', d.date)}${field(T('time'), 'time', 'type="time" required', d.time)}</div>`;
      const link = (name, label) => field(label, name, 'type="url" maxlength="400" placeholder="https://…"', d[name]);
      const email = `<details class="card"><summary>${T('fromEmail')}</summary><textarea name="emailtxt" rows="4" maxlength="3000" placeholder="${T('emailHint')}">${esc(d.emailtxt || '')}</textarea><button type="button" data-email>${T('fillEmail')}</button></details>`;
      let f = '';
      if (k === 'flight') f = email + field(T('flightNo'), 'title', 'required maxlength="20" placeholder="AK 123"', d.title) + field(T('route'), 'route', 'required maxlength="40"', d.route) + `<div class="two">${field(T('date'), 'date', 'type="date" required', d.date)}${field(T('depart'), 'time', 'type="time" required', d.time)}</div>${field(T('arrive'), 'endTime', 'type="time" required', d.endTime)}` + link('bookingLink', T('bookingLink'));
      else if (k === 'hotel') f = email + field(T('hotelName'), 'title', 'required maxlength="80"', d.title) + field(T('area'), 'area', 'maxlength="80"', d.area) + `<div class="two">${field(T('checkin'), 'date', 'type="date" required', d.date)}${field(T('checkinT'), 'time', 'type="time" required', d.time)}</div><div class="two">${field(T('checkout'), 'endDate', 'type="date" required', d.endDate)}${field(T('checkoutT'), 'endTime', 'type="time" required', d.endTime)}</div>` + link('location', T('mapLink')) + link('bookingLink', T('bookingLink'));
      else if (k === 'food') f = field(T('restaurant'), 'title', 'required maxlength="80"', d.title) + `<button type="button" data-find>🔎 ${T('findHalal')}</button>` + select(T('halal'), 'halal', [['verified', T('hVerified')], ['friendly', T('hFriendly')], ['non', T('hNon')], ['veg', T('hVeg')], ['unknown', T('hUnknown')]], d.halal) + dt + field(T('howLong'), 'minutes', 'type="number" min="0" inputmode="numeric"', d.minutes) + link('location', T('mapLink'));
      else if (k === 'tour') f = select(T('bookedWith'), 'bookedWith', [['', '—'], ['Klook', 'Klook'], ['Trip.com', 'Trip.com'], ['GetYourGuide', 'GetYourGuide'], ['Agent', T('agent')]], d.bookedWith) + select(T('service'), 'service', [['driver', T('pDriver')], ['dtour', T('dTour')], ['ftour', T('fTour')]], d.service) + field(T('tourName'), 'title', 'required maxlength="80"', d.title) + field(T('phone'), 'phone', 'type="tel" maxlength="30"', d.phone) + dt + field(T('hours'), 'hours', 'type="number" min="0" step="0.5" inputmode="decimal"', (Number(d.minutes) || 0) / 60) + link('bookingLink', T('bookingLink'));
      else f = field(T('placeName'), 'title', 'required maxlength="80"', d.title) + dt + field(T('howLong'), 'minutes', 'type="number" min="0" inputmode="numeric"', d.minutes) + link('location', T('mapLink')) + link('bookingLink', T('bookingLink'));
      const members = t.memberIds;
      const cost = `<div class="card"><b>${T('costBlock')}</b>
        <div class="two">${field(T('price'), 'cost', 'type="number" step="0.01" min="0" inputmode="decimal"', d.cost)}${select(T('currency'), 'currency', CURRENCIES.map(c => [c, c]), d.currency)}</div>
        <label>${T('rateLbl')}<input name="rate" type="number" step="any" min="0" inputmode="decimal" value="${esc(d.rate)}"></label>
        ${isSolo() ? '' : select(T('paidBy'), 'paidBy', members.map(m => [m, nameOf(m)]), d.paidBy) + splitHtml(d, members)}</div>`;
      const form = sheet(id ? T('editAct') : T('newAct'), kindBar + f + field(T('note'), 'note', 'maxlength="200"', d.note) + field(T('photoLink'), 'photos', 'type="url" placeholder="https://…"', d.photos) + cost + `<span class="mist">${T('attachNote')}</span>`, () => saveItem({ ...d, kind: k }, id));
      form.currency.onchange = () => { if (form.currency.value === 'MYR') form.rate.value = 1; else { form.rate.value = lastRate(form.currency.value); form.rate.placeholder = T('rateHint'); } };
      bindSplit(form);
      form.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => paint({ ...d, ...readForm(form), kind: b.dataset.k }); });
      form.querySelector('[data-email]')?.addEventListener('click', () => { const c = readForm(form); paint({ ...d, ...c, ...parseEmail(c.emailtxt, k), kind: k }); toast(T('emailFilled')); });
      form.querySelector('[data-find]')?.addEventListener('click', () => { const c = readForm(form); window.open(mapsLink('halal ' + (c.title || 'restaurant') + ' ' + t.destination), '_blank', 'noopener'); });
    }
    function readForm(form) {
      const o = formObj(form);
      if (o.hours !== undefined) { o.minutes = Math.round((Number(o.hours) || 0) * 60); delete o.hours; }
      return o;
    }
    function saveItem(d0, id) {
      const form = $sheet.querySelector('form');
      const d = { ...d0, ...readForm(form) };
      const kind = d0.kind, iid = id || randomCode().slice(0, 20);
      if (d.photos && !safeUrl(d.photos)) return T('httpsOnly');
      for (const n of ['bookingLink', 'location']) if (d[n] && !safeUrl(d[n])) return T('httpsOnly');
      const cost = Number(d.cost) || 0, currency = d.currency || 'MYR', rate = currency === 'MYR' ? 1 : Number(d.rate);
      const payer = isSolo() ? me() : (d.paidBy || me());
      const sp = isSolo() ? { mode: 'equal', w: { [me()]: 1 }, parts: null } : readSplit(d, t.memberIds, cost, payer);
      if (cost > 0) { if (!(rate > 0)) return T('rateNeeded'); if (sp.err) return sp.err; }
      const item = { kind, title: String(d.title || '').trim(), date: d.date, time: d.time || '', note: String(d.note || '').trim(), photos: String(d.photos || '').trim(), bookingLink: String(d.bookingLink || '').trim(), location: String(d.location || '').trim(), cost, currency, rate: rate || 1, paidBy: payer, who: Object.keys(sp.w || {}), smode: sp.mode || 'equal', parts: sp.parts || null };
      if (kind === 'flight') Object.assign(item, { route: d.route.trim(), endTime: d.endTime });
      if (kind === 'hotel') Object.assign(item, { area: (d.area || '').trim(), endDate: d.endDate, endTime: d.endTime });
      if (kind === 'food') Object.assign(item, { halal: d.halal, minutes: Number(d.minutes) || 0 });
      if (kind === 'tour') Object.assign(item, { service: d.service, bookedWith: d.bookedWith || '', phone: (d.phone || '').trim(), minutes: Number(d.minutes) || 0 });
      if (kind === 'place') Object.assign(item, { minutes: Number(d.minutes) || 0 });
      if (kind === 'hotel' && item.endDate < item.date) return T('endBefore');
      const jobs = [setDoc(doc(sub('items'), iid), item)];
      const eref = doc(sub('expenses'), 'it_' + iid);
      if (cost > 0) {
        const totalSen = Math.round(cost * rate * 100);
        if (!(totalSen > 0)) return T('amtPos');
        jobs.push(setDoc(eref, { desc: item.title, amount: Math.round(cost * 100), currency, rate, totalSen, paidBy: payer, split: allocate(totalSen, sp.w), date: item.date, itemId: iid, kind, smode: item.smode, parts: item.parts, cat: { flight: 'flight', hotel: 'hotel', food: 'food', tour: 'driver', place: 'tickets' }[kind] }));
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
    const item = S.items.find(x => x.id === itemId) || (itemId === 'trip' ? { title: T('docs') } : itemId.startsWith('leg_') ? { title: T('receiptDay') } : null); if (!item) return;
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
  // ---------- Kewangan ----------
  const CATS = () => [['food', T('cFood')], ['shop', T('cShop')], ['tickets', T('cTickets')], ['transport', T('cTransport')], ['ehail', T('cEhail')], ['driver', T('cDriver')], ['flight', T('cFlight')], ['hotel', T('cHotel')], ['personal', T('cPersonal')]];
  const catName = c => CATS().find(([k]) => k === c)?.[1] || '—';
  function viewMoney(t) {
    const spend = S.expenses.filter(e => !e.payment), total = spend.reduce((a, e) => a + e.totalSen, 0);
    const mine = spend.reduce((a, e) => a + (e.split[me()] || 0), 0), budget = Number(t.budget) || 0;
    const fins = isSolo() ? [['ov', T('overview')], ['ex', T('exp')]] : [['ov', T('overview')], ['ex', T('exp')], ['st', T('settle')]];
    if (!fins.some(([k]) => k === S.fin)) S.fin = 'ov';
    const tabs = `<div class="days">${fins.map(([k, n]) => `<button class="small" data-do="fin" data-id="${k}" aria-pressed="${S.fin === k}">${n}</button>`).join('')}</div>`;
    if (S.fin === 'st') return tabs + viewOwe();
    if (S.fin === 'ov') {
      const pct = budget > 0 ? Math.min(100, Math.round(total / (budget * 100) * 100)) : 0;
      const byP = {}; spend.forEach(e => { byP[e.paidBy] = (byP[e.paidBy] || 0) + e.totalSen; });
      return `<h2>${T('finance')} · ${esc(t.name)}</h2>${tabs}
        <div class="card"><div class="row"><span class="mist">${T('sharedSpend')}</span><h2>${rm(total)}</h2></div>
        ${budget > 0 ? `<div class="bar" role="img" aria-label="${pct}%"><i style="width:${pct}%"></i></div><div class="row"><span class="mist">${T('budget')} ${rm(budget * 100)}</span><span class="mist">${pct}%</span></div>` : `<span class="mist">${T('noBudget')}</span>`}
        ${t.ownerUid === me() ? `<button class="small" data-do="budget">${T('setBudget')}</button>` : ''}
        ${isSolo() ? '' : `<div class="row"><span class="mist">${T('myShare')}</span><b>${rm(mine)}</b></div>`}</div>
        <div class="card"><b>${T('whoSpent')}</b>${Object.entries(byP).sort((a, b) => b[1] - a[1]).map(([id, v]) => `<button class="rowbtn" data-do="who" data-id="${esc(id)}" aria-expanded="${S.openWho === id}"><span>${esc(nameOf(id))}</span><span>${rm(v)} · ${total ? Math.round(v / total * 100) : 0}%</span></button>
          ${S.openWho === id ? spend.filter(e => e.paidBy === id).map(e => `<div class="row sub"><span>${esc(e.desc)}<br><span class="mist">${esc(catName(e.cat))}</span></span><b>${rm(e.totalSen)}</b></div>`).join('') : ''}`).join('') || `<span class="mist">${T('noData')}</span>`}</div>`;
    }
    const list = [...S.expenses].sort((a, b) => b.date.localeCompare(a.date));
    const open = S.bills.filter(b => b.status !== 'final');
    return `<h2>${T('finance')} · ${esc(t.name)}</h2>${tabs}
      <div class="two"><button class="main" data-do="expense">${T('addExp')}</button>${isSolo() ? '' : `<button class="main" data-do="newBill">${T('smartBill')}</button>`}</div>
      ${open.length ? `<div class="card"><b>${T('openBills')}</b>${open.map(b => `<div class="row"><span>🧾 ${esc(b.title)}</span><button class="small" data-do="openBill" data-id="${b.id}">${T('openBill')}</button></div>`).join('')}</div>` : ''}
      ${list.map(e => `<div class="card"><button class="rowbtn" data-do="expOpen" data-id="${e.id}" aria-expanded="${S.openExp === e.id}"><span><b>${esc(e.desc)}</b><br><span class="mist">${esc(e.date)} · ${esc(nameOf(e.paidBy))} ${T('paid')}</span></span><span><b>${rm(e.totalSen)}</b><br><span class="mist">${e.finalSen ? T('finalised') : T('estimated')}</span></span></button>
        <div class="mist">${Object.entries(e.split).map(([k, v]) => `${esc(nameOf(k))} ${rm(v)}`).join(' · ')}</div>
        ${S.openExp === e.id ? `<div class="detail"><div class="row"><span>${T('category')}</span><b>${esc(catName(e.cat))}</b></div><div class="row"><span>${T('original')}</span><b>${esc(e.currency)} ${(e.amount / 100).toLocaleString('en-US')}</b></div><div class="row"><span>${T('rateSaved')}</span><b>1 ${esc(e.currency)} = RM ${e.rate}</b></div><div class="row"><span>${T('estMyr')}</span><b>${rm(Math.round(e.amount * e.rate))}</b></div><div class="row"><span>${T('bankFinal')}</span><b>${e.finalSen ? rm(e.finalSen) : '—'}</b></div>
          <div class="btns"><button class="small" data-do="finalAmt" data-id="${e.id}">${T('setFinal')}</button>${e.itemId ? `<span class="mist">${T('fromItin')}</span>` : e.billId ? `<span class="mist">${T('fromBill')}</span>` : e.legId ? `<span class="mist">${T('fromLeg')}</span>` : `<button class="small" data-do="delExpense" data-id="${e.id}">${T('del')}</button>`}</div></div>` : ''}</div>`).join('') || `<p class="mist center">${T('noExp')}</p>`}`;
  }
  function finalAmt(id) {
    const e = S.expenses.find(x => x.id === id); if (!e) return;
    sheet(T('setFinal'), `<span class="mist">${T('estMyr')}: ${rm(Math.round(e.amount * e.rate))}</span>` + field(T('bankFinal'), 'bank', 'type="number" step="0.01" min="0" inputmode="decimal" required', e.finalSen ? e.finalSen / 100 : ''), f => {
      const v = Number(f.get('bank')); if (!(v > 0)) return T('amtPos');
      const total = Math.round(v * 100), jobs = [updateDoc(doc(sub('expenses'), id), { totalSen: total, finalSen: total, split: allocate(total, e.split) })];
      if (e.legId) jobs.push(setDoc(doc(sub('legs'), e.legId), { bank: v, hist: arrayUnion(stamp(`${T('bankFinal')} RM ${v.toFixed(2)}`)) }, { merge: true }));
      Promise.all(jobs).catch(fail);
    });
  }
  function expenseForm() {
    const members = trip().memberIds;
    const d = { smode: 'equal', who: members };
    const form = sheet(T('newExp'),
      field(T('forWhat'), 'desc', 'required maxlength="80"') + select(T('category'), 'cat', CATS(), 'food') + field(T('amount'), 'amount', 'type="number" step="0.01" min="0" inputmode="decimal" required') +
      `<div class="two">${select(T('currency'), 'currency', CURRENCIES.map(c => [c, c]), lastCur())}<label>${T('rateLbl')}<input name="rate" type="number" step="any" min="0" inputmode="decimal" value="${esc(lastRate(lastCur()))}"></label></div>` +
      `<div class="two">${select(T('paidBy'), 'paidBy', members.map(id => [id, nameOf(id)]), me())}${field(T('date'), 'date', 'type="date" required', today())}</div>` + (isSolo() ? '' : splitHtml(d, members)), () => {
      const o = formObj(form), amount = Number(o.amount), currency = o.currency, rate = currency === 'MYR' ? 1 : Number(o.rate);
      if (!(rate > 0)) return T('rateNeeded');
      const payer = o.paidBy, sp = isSolo() ? { mode: 'equal', w: { [me()]: 1 }, parts: null } : readSplit(o, members, amount, payer);
      if (sp.err) return sp.err;
      const totalSen = Math.round(amount * rate * 100);
      if (!(totalSen > 0)) return T('amtPos');
      addDoc(sub('expenses'), { desc: o.desc.trim(), amount: Math.round(amount * 100), currency, rate, totalSen, paidBy: payer, split: allocate(totalSen, sp.w), date: o.date, cat: o.cat, smode: sp.mode, parts: sp.parts }).catch(fail);
    });
    form.currency.onchange = () => { form.rate.value = lastRate(form.currency.value); };
    bindSplit(form);
  }

  function viewOwe() {
    const b = balances(S.expenses), moves = settle(b);
    const payInfo = id => { const p = S.share.find(x => x.id === id)?.pay; if (!p || p.vis === 'hidden') return ''; return `<div class="mist">${T('payTo')}: ${(p.methods || []).map(m => esc(m.name + (m.last4 ? ' ··' + m.last4 : ''))).join(', ') || '—'}${p.qr ? ` <button class="small" data-do="showQr" data-id="${esc(id)}">DuitNow QR</button>` : ''}</div>`; };
    return `<div class="card"><h2>${T('whoPays')}</h2>${moves.map((m, n) => `<div class="card"><div class="row"><span>${esc(nameOf(m.from))} → ${esc(nameOf(m.to))}<br><b>${rm(m.sen)}</b></span><button class="small" data-do="paid" data-id="${n}">${T('paidBtn')}</button></div>${m.from === me() ? payInfo(m.to) : ''}</div>`).join('') || `<p class="mist">${T('allSettled')}</p>`}</div>
      <div class="card"><h2>${T('balances')}</h2>${Object.entries(b).map(([k, v]) => `<div class="row"><span>${esc(nameOf(k))}</span><b>${v > 0 ? T('gets') : v < 0 ? T('owes') : ''}${rm(Math.abs(v))}</b></div>`).join('') || `<p class="mist">${T('noData')}</p>`}</div>`;
  }
  function payForm(n) {
    const m = settle(balances(S.expenses))[Number(n)]; if (!m) return;
    sheet(T('recordPay'), `<div class="mist">${esc(nameOf(m.from))} → ${esc(nameOf(m.to))} · ${rm(m.sen)}</div>` + field(T('amtReceived') + ' (RM)', 'amt', 'type="number" step="0.01" min="0.01" inputmode="decimal" required', (m.sen / 100).toFixed(2)) +
      select(T('repayBy'), 'how', [['duitnow', 'DuitNow QR'], ['bank', T('mBank')], ['cash', T('mCash')], ['ewallet', T('mEwallet')]], 'duitnow'), f => {
      const sen = Math.round(Number(f.get('amt')) * 100); if (!(sen > 0)) return T('amtPos');
      addDoc(sub('expenses'), { desc: `${T('payment')}: ${nameOf(m.from)} → ${nameOf(m.to)}`, amount: sen, currency: 'MYR', rate: 1, totalSen: sen, paidBy: m.from, split: { [m.to]: sen }, date: today(), payment: true, method: f.get('how') }).catch(fail);
    });
  }

  // ---------- Dashboard trip ----------
  const EMB = [
    { re: /indo|bali|jakarta|lombok|jawa|yogya|bandung|surabaya/i, name: 'Embassy of Malaysia, Jakarta', addr: 'Jl. H.R. Rasuna Said Kav. X/6, No. 1-3, Kuningan, Jakarta Selatan 12950', tel: '+62 21 522 4947', emg: '+62 813 8081 3036', mail: 'mwjakarta@kln.gov.my', url: 'https://www.kln.gov.my/web/idn_jakarta/home' },
    { re: /jepun|japan|tokyo|osaka|kyoto|hokkaido|fukuoka/i, name: 'Embassy of Malaysia, Tokyo', addr: '20-16 Nanpeidai-cho, Shibuya-ku, Tokyo 150-0036', tel: '+81 3 3476 3840', emg: '+81 70 1877 5946', mail: 'mwtokyo@kln.gov.my', url: 'https://www.kln.gov.my/web/jpn_tokyo/home' },
    { re: /thai|bangkok|phuket|chiang|krabi|pattaya/i, name: 'Embassy of Malaysia, Bangkok', addr: '33-35 South Sathorn Road, Tungmahamek, Sathorn, 10120 Bangkok', tel: '+66 2340 5720', emg: '+66 87 028 4659', mail: 'mwbangkok@kln.gov.my', url: 'https://www.kln.gov.my/web/tha_bangkok/home' }
  ];
  const tel = v => `<a href="tel:${esc(v.replace(/\s/g, ''))}">${esc(v)}</a>`;
  function embassyNote(t) {
    const e = EMB.find(x => x.re.test(t.destination + ' ' + t.name));
    if (!e) return `<div class="card note"><b>${T('embTitle')}</b><span class="mist">${T('embNone')}</span><a class="btn" target="_blank" rel="noopener" href="https://www.kln.gov.my/">kln.gov.my</a></div>`;
    return `<div class="card note"><b>${T('embTitle')}</b><div><b>${esc(e.name)}</b></div><div class="mist">${esc(e.addr)}</div>
      <div class="row"><span>${T('embTel')}</span>${tel(e.tel)}</div><div class="row"><span>${T('embEmg')}</span>${tel(e.emg)}</div><div class="row"><span>Email</span><a href="mailto:${esc(e.mail)}">${esc(e.mail)}</a></div>
      <div class="mist">${T('embSrc')} <a href="${esc(e.url)}" target="_blank" rel="noopener">kln.gov.my</a></div></div>`;
  }
  function viewDash(t) {
    const t0 = today(), spend = S.expenses.filter(e => !e.payment).reduce((a, e) => a + e.totalSen, 0), budget = Number(t.budget) || 0;
    const big = t.start > t0 ? `${daysBetween(t0, t.start)} ${T('daysgo')}` : t.end >= t0 ? `${T('dayN', daysBetween(t.start, t0) + 1)}/${daysBetween(t.start, t.end) + 1}` : T('done');
    const links = [['tab:plan', T('itin'), 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5'], ['sub:map', T('map2'), 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'], ['sub:bookings', T('bookings'), 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v12'], ['sub:services', T('services'), 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6'], ['sub:req', T('requirements'), 'M9 12l2 2 4-4M5 4h14v16H5z'], ['sub:docs', T('docs'), 'M6 3h9l4 4v14H6zM14 3v5h5'], ['sub:memories', T('memories'), 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4'], ['tab:money', T('finance'), 'M3 7h18v12H3zM3 7l13-3v3M16 13h2']];
    return `<div class="card"><div class="row"><div><div class="mist">${T('overview')}</div><h2>${esc(t.name)}</h2><span class="mist">${esc(t.destination)} · ${esc(t.start)} → ${esc(t.end)}</span></div><div class="big"><b>${big}</b></div></div>
        <div class="row"><span class="mist">${t.memberIds.length} ${T('people')}</span><span class="mist">${rm(spend)}${budget > 0 ? ' / ' + rm(budget * 100) : ''}</span></div></div>
      ${embassyNote(t)}
      <div class="grid4">${links.map(([k, n, p]) => `<button class="q" data-do="dashGo" data-id="${k}"><span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><path d="${p}"/></svg></span>${n}</button>`).join('')}</div>`;
  }
  const subTitle = () => ({ map: T('map2'), bookings: T('bookings'), services: T('services'), req: T('requirements'), docs: T('docs'), memories: T('memories') })[S.sub];

  // Requirements
  const REQS = () => [['passport', T('rPassport')], ['visa', T('rVisa')], ['arrival', T('rArrival')], ['insurance', T('rInsurance')]];
  function viewReq(t) {
    const r = S.meta.req || {}, c = r.checks || {}, done = REQS().filter(([k]) => c[k]).length;
    return `<div class="card"><div class="row"><b>${T('checklist')}</b><span class="mist">${T('nOf', done, REQS().length)}</span></div>
      ${REQS().map(([k, n]) => `<div class="row"><span>${n}</span><button class="small" data-do="reqTog" data-id="${k}" aria-pressed="${!!c[k]}">${c[k] ? T('doneB') : T('pending')}</button></div>`).join('')}</div>
      <div class="card"><b>${T('visaDetails')}</b><div class="mist">${T('dest')}: ${esc(t.destination)} · ${T('passportOf')}: Malaysia</div>
        <div class="mist">${c.visa ? T('visaOk') : T('visaNo')}</div>
        <label>${T('visaNote')}<input id="visaNote" maxlength="300" value="${esc(r.visaNote || '')}" placeholder="https://…"></label><button class="small" data-do="reqNote" data-id="visaNote">${T('save')}</button></div>
      <div class="card"><b>${T('arrivalCard')}</b><div class="mist">${T('arrivalText')}</div>
        <label>${T('arrivalLink')}<input id="arrivalNote" maxlength="300" value="${esc(r.arrivalNote || '')}" placeholder="https://…"></label><button class="small" data-do="reqNote" data-id="arrivalNote">${T('save')}</button></div>
      <button data-do="sub" data-id="docs">${T('uploadDocs')} →</button>${embassyNote(t)}`;
  }

  // Bookings
  function viewBookings() {
    const tabs = [['flight', T('flight')], ['hotel', T('hotel')], ['activity', T('activity')]];
    const list = S.items.filter(i => S.bk === 'activity' ? ['tour', 'place'].includes(i.kind) : i.kind === S.bk).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    return `<div class="days">${tabs.map(([k, n]) => `<button class="small" data-do="bk" data-id="${k}" aria-pressed="${S.bk === k}">${n}</button>`).join('')}</div>
      ${list.map(i => { const ok = S.files.some(f => f.itemId === i.id) || safeUrl(i.bookingLink); return `<div class="card"><div class="row"><b>${ICON[i.kind]} ${esc(i.title)}</b><span class="badge ${ok ? 'ok' : 'warn'}">${ok ? T('confirmed') : T('needsReview')}</span></div><div class="mist">${esc(i.date)} ${esc(i.time || '')}${i.route ? ' · ' + esc(i.route) : ''}</div>
        <div class="btns"><button class="small" data-do="files" data-id="${i.id}">${T('viewDoc')}</button>${safeUrl(i.bookingLink) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(i.bookingLink)}">${T('booking')}</a>` : ''}<button class="small" data-do="item" data-id="${i.id}">${T('edit')}</button></div></div>`; }).join('') || `<p class="mist center">${T('noBookings')}</p>`}
      <button class="main" data-do="importBooking">${T('importBooking')}</button><span class="mist">${T('confirmedHint')}</span>`;
  }

  // Documents
  const fileRow = (f, priv) => `<div class="card"><div class="row"><span>${f.type === 'application/pdf' ? '📄' : '🖼️'} ${esc(f.name)}<br><span class="mist">${priv ? T('onlyMe') : T('groupVis')} · ${Math.round((f.size || 0) / 1024)} KB</span></span><button class="small" data-do="openFile" data-id="${f.id}" data-p="${priv ? 1 : ''}">${T('view')}</button></div></div>`;
  function viewDocs() {
    return `<div class="two"><label class="btn scan">${T('upGroup')}<input type="file" accept="image/*,application/pdf" data-up="group" hidden></label><label class="btn scan">${T('upMe')}<input type="file" accept="image/*,application/pdf" data-up="me" hidden></label></div><span class="mist">${T('fileHint')}</span>
      ${S.files.map(f => fileRow(f, false)).join('')}${S.myDocs.map(f => fileRow(f, true)).join('') || ''}${!S.files.length && !S.myDocs.length ? `<p class="mist center">${T('noFiles')}</p>` : ''}`;
  }
  async function loadMyDocs() {
    try { S.myDocs = (await getDocs(query(collection(db, 'users', me(), 'docs'), where('tripId', '==', S.tripId)))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.ts - b.ts); } catch (e) { console.error(e); S.myDocs = []; }
    if (S.sub === 'docs') render();
  }
  async function uploadDoc(file, where) {
    try {
      toast(T('uploading'));
      const { data, type } = await fileToData(file), id = randomCode().slice(0, 20);
      if (where === 'me') { await setDoc(doc(db, 'users', me(), 'docs', id), { tripId: S.tripId, name: file.name.slice(0, 60), type, size: Math.round(data.length * 0.75), ts: Date.now(), data }); loadMyDocs(); }
      else { await setDoc(doc(sub('filedata'), id), { data }); await setDoc(doc(sub('files'), id), { itemId: 'trip', name: file.name.slice(0, 60), type, size: Math.round(data.length * 0.75), uid: me(), ts: Date.now() }); }
    } catch (e) { console.error(e); toast(e.message === 'big' ? T('fileBig') : T('failed') + (e.code || e.message)); }
  }
  async function openFile(id, priv) {
    try {
      const data = priv ? S.myDocs.find(x => x.id === id).data : (await getDoc(doc(sub('filedata'), id))).data().data;
      const name = (priv ? S.myDocs : S.files).find(x => x.id === id)?.name || '';
      const url = URL.createObjectURL(await (await fetch(data)).blob());
      sheet(name, data.startsWith('data:image') ? `<img src="${url}" alt="" style="width:100%;border-radius:12px">` : `<a class="btn" href="${url}" target="_blank" rel="noopener">${T('openPdf')}</a>`, () => {}, T('ok'));
    } catch (e) { fail(e); }
  }

  // Penyedia perkhidmatan
  const svcVisible = () => S.services.filter(s => s.shared !== false || s.by === me());
  const svcCard = s => `<div class="card svc"><button class="rowbtn" data-do="svcOpen" data-id="${s.id}" aria-expanded="${S.openSvc === s.id}"><span><b>${esc(s.name)}</b><br><span class="mist">${esc(s.agency || '')}${s.duration ? ` · ${esc(s.duration)} h` : ''}${s.time ? ` · ${T('from')} ${esc(s.time)}` : ''}${s.phone ? ` · ${esc(s.phone)}` : ''}</span></span><span>▾</span></button>
    ${S.openSvc === s.id ? `<div class="detail">${[['app', T('sApp')], ['country', T('sCountry')], ['lang', T('sLang')], ['date', T('date')], ['ttype', T('sTType')], ['source', T('sSource')], ['pay', T('sPayStatus')], ['notes', T('note')]].map(([k, n]) => s[k] ? `<div class="row"><span>${n}</span><b>${esc(s[k])}</b></div>` : '').join('')}${s.price ? `<div class="row"><span>${T('price')}</span><b>${esc(s.cur || '')} ${esc(s.price)}</b></div>` : ''}${s.rating ? `<div class="row"><span>${T('sRating')}</span><b>${'★'.repeat(Number(s.rating))}</b></div>` : ''}${s.recommend ? `<div class="row"><span>${T('sRecommend')}</span><b>${s.recommend === 'yes' ? T('yes') : T('no')}</b></div>` : ''}${safeUrl(s.invoice) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(s.invoice)}">${T('sInvoice')}</a>` : ''}
      ${s.by === me() ? `<div class="btns"><button class="small" data-do="svcEdit" data-id="${s.id}">${T('edit')}</button><button class="small" data-do="svcDel" data-id="${s.id}">${T('del')}</button></div>` : `<span class="mist">${T('by')} ${esc(nameOf(s.by))}</span>`}</div>` : ''}</div>`;
  function viewServices() {
    return `<button class="main" data-do="svcNew">${T('addSvc')}</button><span class="mist">${T('svcNote')}</span>${svcVisible().sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(svcCard).join('') || `<p class="mist center">${T('noSvc')}</p>`}`;
  }
  function svcForm(id, preset = {}) {
    const s = { name: '', agency: '', phone: '', app: 'WhatsApp', country: trip().destination, lang: '', date: S.day || trip().start, time: '08:00', ttype: 'car', duration: '10', source: '', price: '', cur: lastCur(), invoice: '', pay: 'unpaid', notes: '', rating: '', recommend: '', shared: true, ...(S.services.find(x => x.id === id) || {}), ...preset };
    sheet(id ? T('editAct') : T('addSvc'), field(T('sName'), 'name', 'required maxlength="80"', s.name) + field(T('sAgency'), 'agency', 'maxlength="80"', s.agency) + field(T('phone'), 'phone', 'type="tel" maxlength="30"', s.phone) +
      select(T('sApp'), 'app', ['WhatsApp', 'Telegram', 'Line', 'WeChat', 'Email', 'Other'].map(x => [x, x]), s.app) + `<div class="two">${field(T('sCountry'), 'country', 'maxlength="60"', s.country)}${field(T('sLang'), 'lang', 'maxlength="40"', s.lang)}</div>` +
      `<div class="two">${field(T('date'), 'date', 'type="date"', s.date)}${field(T('from'), 'time', 'type="time"', s.time)}</div><div class="two">${select(T('sTType'), 'ttype', [['car', T('car')], ['van', 'Van'], ['boat', T('boat')], ['bike', T('bike')], ['other', T('other')]], s.ttype)}${field(T('hours'), 'duration', 'type="number" min="0" step="0.5" inputmode="decimal"', s.duration)}</div>` +
      field(T('sSource'), 'source', 'maxlength="80"', s.source) + `<div class="two">${field(T('price'), 'price', 'type="number" min="0" step="0.01" inputmode="decimal"', s.price)}${select(T('currency'), 'cur', CURRENCIES.map(c => [c, c]), s.cur)}</div>` +
      field(T('sInvoice'), 'invoice', 'type="url" placeholder="https://…"', s.invoice) + select(T('sPayStatus'), 'pay', [['unpaid', T('unpaid')], ['deposit', T('deposit')], ['paid', T('paidS')]], s.pay) + field(T('note'), 'notes', 'maxlength="200"', s.notes) +
      `<div class="two">${select(T('sRating'), 'rating', [['', '—'], ...[1, 2, 3, 4, 5].map(n => [String(n), '★'.repeat(n)])], String(s.rating))}${select(T('sRecommend'), 'recommend', [['', '—'], ['yes', T('yes')], ['no', T('no')]], s.recommend)}</div>` +
      select(T('shareTrip'), 'shared', [['1', T('yes')], ['0', T('no')]], s.shared === false ? '0' : '1') + `<span class="mist">${T('svcNote')}</span>`, f => {
      if (f.get('invoice') && !safeUrl(f.get('invoice'))) return T('httpsOnly');
      const o = Object.fromEntries(['name', 'agency', 'phone', 'app', 'country', 'lang', 'date', 'time', 'ttype', 'duration', 'source', 'price', 'cur', 'invoice', 'pay', 'notes', 'rating', 'recommend'].map(k => [k, String(f.get(k) || '').trim()]));
      setDoc(doc(sub('services'), id || randomCode().slice(0, 20)), { ...o, shared: f.get('shared') === '1', by: s.by || me() }).catch(fail);
    });
  }

  // Memori
  function viewMemories(t) {
    const m = S.meta.mem || {}, albums = m.albums || [], spend = S.expenses.filter(e => !e.payment).reduce((a, e) => a + e.totalSen, 0);
    const ph = S.items.filter(i => safeUrl(i.photos));
    return `<div class="card"><b>${T('albums')}</b>${albums.map((a, n) => `<div class="row"><a class="btn" target="_blank" rel="noopener" href="${esc(a.url)}">${esc(a.title)}</a><button class="small" data-do="albumDel" data-id="${n}">${T('del')}</button></div>`).join('') || `<span class="mist">${T('noAlbums')}</span>`}<button class="small" data-do="albumAdd">${T('addAlbum')}</button><span class="mist">${T('albumHint')}</span></div>
      <div class="card"><b>${T('placeAlbums')}</b>${ph.map(i => `<div class="row"><span>${ICON[i.kind] || '📍'} ${esc(i.title)}</span><a class="btn" target="_blank" rel="noopener" href="${esc(i.photos)}">${T('photos')}</a></div>`).join('') || `<span class="mist">${T('noPhotos')}</span>`}</div>
      <div class="card"><b>${T('report')}</b><div class="row"><span>${T('dest')}</span><b>${esc(t.destination)}</b></div><div class="row"><span>${T('dates')}</span><b>${esc(t.start)} → ${esc(t.end)}</b></div><div class="row"><span>${T('travellers')}</span><b>${t.memberIds.map(nameOf).map(esc).join(', ')}</b></div><div class="row"><span>${T('activities')}</span><b>${S.items.length}</b></div><div class="row"><span>${T('totalSpend')}</span><b>${rm(spend)}</b></div><button class="small" data-do="shareReport">${T('shareReport')}</button></div>`;
  }

  // Peta (senarai tempat; buka dalam Google Maps)
  function viewMap(t) {
    const saved = S.messages.filter(m => m.type === 'place' && (m.savedBy || []).includes(me()));
    const places = [...S.items.filter(i => i.kind !== 'flight').map(i => ({ n: `${ICON[i.kind] || '📍'} ${i.title}`, u: safeUrl(i.location) || mapsLink(i.title + ' ' + t.destination) })), ...saved.map(m => ({ n: '📌 ' + m.text, u: safeUrl(m.link) || mapsLink(m.text + ' ' + t.destination) }))];
    return `<div class="card"><span class="mist">${T('mapNote')}</span><div class="btns"><a class="btn" target="_blank" rel="noopener" href="${esc(mapsLink('halal food near ' + t.destination))}">🍽️ ${T('halalNear')}</a><a class="btn" target="_blank" rel="noopener" href="${esc(mapsLink('musolla prayer room near ' + t.destination))}">🕌 ${T('prayerNear')}</a></div></div>
      ${places.map(p => `<div class="card"><div class="row"><b>${esc(p.n)}</b><a class="btn" target="_blank" rel="noopener" href="${esc(p.u)}">${T('map')}</a></div></div>`).join('') || `<p class="mist center">${T('noPlaces')}</p>`}`;
  }
  const subViews = { map: viewMap, bookings: viewBookings, services: viewServices, req: viewReq, docs: viewDocs, memories: viewMemories };

  function viewGroup(t) {
    const owner = t.ownerUid === me();
    return `<div class="card"><h2>${T('members')}</h2>${t.memberIds.map(id => `<div class="row"><span>${esc(nameOf(id))}${id === t.ownerUid ? ` (${T('owner')})` : ''}</span>${owner && id !== t.ownerUid ? `<button class="small" data-do="kick" data-id="${esc(id)}">${T('kick')}</button>` : ''}</div>`).join('')}
      ${isSolo() ? (owner ? `<button class="main" data-do="unsolo">${T('toGroup')}</button>` : '') : `<button class="main" data-do="invite">${T('invite')}</button><span class="mist">${T('inviteNote')}</span>`}</div>
      ${owner && S.share.some(x => x.profile) ? `<div class="card"><b>${T('travInfo')}</b>${S.share.filter(x => x.profile).map(x => `<div class="row sub"><span>${esc(nameOf(x.id))}<br><span class="mist">${esc(x.profile.nationality || '')} · ${T('v_passExpiry')} ${esc(x.profile.passExpiry || '—')}${x.profile.diet ? ' · ' + esc(x.profile.diet) : ''}</span></span></div>`).join('')}</div>` : ''}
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

  // ---------- Trips, Vault, Payments, Settings ----------
  const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tb:' + s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  let unlocked = false;
  function renderLock() {
    $app.innerHTML = `<div class="card center"><h2>${T('lockTitle')}</h2><input id="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" style="text-align:center;font-size:24px"><button class="main" data-do="unlock">${T('unlock')}</button><div class="warn" id="lockErr" role="alert"></div></div>`;
  }
  const welcomeCard = () => `<div class="card"><h2>${T('welcome')}</h2><span class="mist">${T('welcomeSub')}</span>${[['1', T('w1'), T('w1d')], ['2', T('w2'), T('w2d')], ['3', T('w3'), T('w3d')]].map(([n, a, b]) => `<div class="row" style="justify-content:flex-start;align-items:flex-start"><span class="avatar" style="width:32px;height:32px;font-size:14px">${n}</span><div><b>${a}</b><div class="mist">${b}</div></div></div>`).join('')}<button class="small" data-do="welcomed">${T('gotIt')}</button></div>`;

  function renderTrips() {
    const t0 = today(), f = S.tripTab;
    const match = t => f === 'upcoming' ? t.start > t0 : f === 'ongoing' ? t.start <= t0 && t.end >= t0 : f === 'past' ? t.end < t0 : t.ownerUid !== me();
    const list = S.trips.filter(match);
    $app.innerHTML = `<h1>${T('trips')}</h1><div class="days">${[['upcoming', T('tUp')], ['ongoing', T('tOn')], ['past', T('past')], ['shared', T('shared')]].map(([k, n]) => `<button class="small" data-do="tripTab" data-id="${k}" aria-pressed="${f === k}">${n}</button>`).join('')}</div>
      ${list.map(t => `<div class="card"><h2>${esc(t.name)}</h2><span class="mist">${esc(t.destination)} · ${esc(t.start)} → ${esc(t.end)} · ${t.memberIds.length} ${T('people')}</span>
        <div class="grid4 small4">${[['plan', T('itin')], ['map', T('map2')], ['bookings', T('bookings')], ['money', T('finance')]].map(([k, n]) => `<button class="q" data-do="tripGo" data-id="${t.id}|${k}">${n}</button>`).join('')}</div>
        <div class="btns"><button class="main" data-do="tripGo" data-id="${t.id}|dash">${T('openDash')}</button>${t.type === 'solo' ? '' : `<button class="small" data-do="inviteId" data-id="${t.id}">${T('inviteShort')}</button>`}</div>${f === 'past' ? '' : embassyNote(t)}</div>`).join('') || `<p class="mist center">${T('noTripsTab')}</p>`}
      <button class="main" data-do="newTrip">${T('plan')}</button>${mainNav('trips')}`;
  }

  const VAULT = [['personal', ['fullName', 'dob', 'nationality']], ['ic', ['icNo']], ['passport', ['passNo', 'passIssue', 'passExpiry', 'passNat']], ['contact', ['phone', 'address']], ['emergency', ['ecName', 'ecPhone', 'ecRel']], ['prefs', ['seat', 'diet']], ['agent', ['agentNote']]];
  const VTYPE = { dob: 'date', passIssue: 'date', passExpiry: 'date', phone: 'tel', ecPhone: 'tel' };
  async function loadVault() { try { const s = await getDoc(doc(db, 'users', me(), 'vault', 'profile')); S.vault = s.exists() ? s.data() : {}; } catch (e) { console.error(e); S.vault = {}; } render(); }
  function renderVault() {
    const v = S.vault;
    if (!v) { loadVault(); $app.innerHTML = `<p class="center">${T('loading')}</p>`; return; }
    const done = VAULT.filter(([, fs]) => fs.every(k => v[k])).length;
    const m = v.passExpiry ? Math.floor((new Date(v.passExpiry) - new Date()) / (30.44 * 86400000)) : null;
    const ppMsg = m === null ? '' : m <= 3 ? T('pp3') : m <= 6 ? T('pp6') : m <= 12 ? T('pp12') : T('ppOk', m);
    $app.innerHTML = `<div class="row"><button class="small" data-do="nav" data-id="profile">← ${T('profile')}</button><h2>${T('vault')}</h2></div>
      <div class="card"><div class="row"><span>${T('nOf', done, VAULT.length)}</span></div><div class="bar"><i style="width:${Math.round(done / VAULT.length * 100)}%"></i></div><span class="mist">${T('vaultNote')}</span></div>
      ${ppMsg ? `<div class="card ${m <= 6 ? 'note' : ''}"><b>${T('v_passExpiry')}</b><div>${ppMsg}</div></div>` : ''}
      ${VAULT.map(([sec, fs]) => `<div class="card" data-sec="${sec}"><b>${T('vs_' + sec)}</b>${fs.map(k => k === 'seat' ? select(T('v_' + k), k, [['', '—'], ['window', T('window')], ['aisle', T('aisle')], ['any', T('anySeat')]], v[k] || '') : k === 'agentNote' ? `<label>${T('v_' + k)}<textarea name="${k}" rows="3" maxlength="400">${esc(v[k] || '')}</textarea></label>` : field(T('v_' + k), k, `type="${VTYPE[k] || 'text'}" maxlength="120" autocomplete="off"`, v[k] || '')).join('')}<button class="small" data-do="vaultSave" data-id="${sec}">${T('save')}</button></div>`).join('')}
      <div class="card"><div class="row"><b>${T('shareOrg')}</b><button class="small" data-do="vaultShare" aria-pressed="${!!v.share}">${v.share ? T('on') : T('off')}</button></div><span class="mist">${T('shareOrgNote')}</span></div>${mainNav('profile')}`;
  }
  async function syncShare() {
    const v = S.vault || {}, p = S.payd;
    const data = {};
    if (S.vault) data.profile = v.share ? { name: v.fullName || myName(), nationality: v.nationality || '', passExpiry: v.passExpiry || '', diet: v.diet || '', seat: v.seat || '' } : null;
    if (p) data.pay = p.vis === 'hidden' ? null : { vis: p.vis, methods: (p.methods || []).map(x => ({ name: x.name, last4: x.last4 || '', type: x.type })), qr: p.qr || '' };
    await Promise.all(S.trips.map(t => setDoc(doc(db, 'trips', t.id, 'share', me()), data, { merge: true }).catch(() => {})));
  }
  async function loadPay() { try { const s = await getDoc(doc(db, 'users', me(), 'pay', 'main')); S.payd = s.exists() ? s.data() : { methods: [], vis: 'owe' }; } catch (e) { console.error(e); S.payd = { methods: [], vis: 'owe' }; } render(); }
  const savePay = () => setDoc(doc(db, 'users', me(), 'pay', 'main'), S.payd).then(() => syncShare()).then(() => render()).catch(fail);
  function renderPayments() {
    const p = S.payd;
    if (!p) { loadPay(); $app.innerHTML = `<p class="center">${T('loading')}</p>`; return; }
    $app.innerHTML = `<div class="row"><button class="small" data-do="nav" data-id="profile">← ${T('profile')}</button><h2>${T('payments')}</h2></div>
      <div class="card"><b>${T('myQr')}</b>${p.qr ? `<img src="${esc(p.qr)}" alt="DuitNow QR" style="width:100%;max-width:260px;border-radius:12px;background:#fff">` : `<span class="mist">${T('noQr')}</span>`}<label class="btn scan">${T('upQr')}<input type="file" accept="image/*" data-up="qr" hidden></label>${p.qr ? `<button class="small" data-do="qrDel">${T('del')}</button>` : ''}</div>
      <div class="card"><b>${T('methods')}</b>${(p.methods || []).map((m, n) => `<div class="card"><div class="row"><span><b>${esc(m.name)}</b>${m.def ? ` <span class="badge ok">${T('default')}</span>` : ''}<br><span class="mist">${esc(m.type)}${m.last4 ? ' · ··' + esc(m.last4) : ''}</span></span></div><div class="btns">${m.def ? '' : `<button class="small" data-do="payDef" data-id="${n}">${T('setDefault')}</button>`}<button class="small" data-do="payEdit" data-id="${n}">${T('edit')}</button><button class="small" data-do="payDel" data-id="${n}">${T('del')}</button></div></div>`).join('') || `<span class="mist">${T('noMethods')}</span>`}<button class="main" data-do="payEdit" data-id="">${T('addMethod')}</button></div>
      <div class="card"><label>${T('payVis')}<select data-vis>${[['owe', T('visOwe')], ['trip', T('visTrip')], ['hidden', T('visHidden')]].map(([k, n]) => `<option value="${k}"${p.vis === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label><span class="mist">${T('payVisNote')}</span></div>
      <div class="card"><span class="mist">${T('neverAsk')}</span></div>${mainNav('profile')}`;
  }
  function methodForm(n) {
    const p = S.payd, m = n === '' ? { type: 'bank', name: '', last4: '' } : p.methods[Number(n)];
    sheet(n === '' ? T('addMethod') : T('edit'), select(T('mType'), 'type', [['bank', T('mBank')], ['ewallet', T('mEwallet')], ['card', T('mCardT')], ['other', T('other')]], m.type) + field(T('mName'), 'name', 'required maxlength="40" placeholder="Maybank / Touch \'n Go / Wise"', m.name) + field(T('last4'), 'last4', 'inputmode="numeric" maxlength="4" pattern="\\d{4}" placeholder="1234"', m.last4), f => {
      const last4 = f.get('last4').trim(); if (last4 && !/^\d{4}$/.test(last4)) return T('last4Err');
      const row = { type: f.get('type'), name: f.get('name').trim(), last4, def: m.def || !(p.methods || []).length };
      p.methods = p.methods || []; if (n === '') p.methods.push(row); else p.methods[Number(n)] = row;
      savePay();
    });
  }
  function renderSettings() {
    const pin = !!store.get('pin');
    $app.innerHTML = `<div class="row"><button class="small" data-do="nav" data-id="profile">← ${T('profile')}</button><h2>${T('settings')}</h2></div>
      <div class="card"><b>${T('notif')}</b>${['nTrip', 'nPay', 'nCheck'].map(k => `<div class="row"><span>${T(k)}</span><button class="small" disabled>${T('soon')}</button></div>`).join('')}<span class="mist">${T('notifNote')}</span></div>
      <div class="card"><b>${T('security')}</b><div class="row"><span>${T('pinLock')}</span><button class="small" data-do="${pin ? 'pinOff' : 'pinSet'}" aria-pressed="${pin}">${pin ? T('on') : T('off')}</button></div><span class="mist">${T('pinNote')}</span><div class="row"><span>${T('twoStep')}</span><button class="small" disabled>${T('soon')}</button></div></div>
      <div class="card"><b>${T('offline')}</b><span class="mist">${T('offlineNote')}</span></div>
      <div class="card"><b>${T('backup')}</b><span class="mist">${T('cloudNote')}</span><button data-do="backupAll">${T('backupNow')}</button></div>
      <div class="card"><b>${T('langLbl')}</b>${langBar()}</div>${mainNav('profile')}`;
  }

  // ---------- Borang trip & expense ----------
  const TYPES = [['solo', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6'], ['friends', 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-5 7-5s7 1.5 7 5M17 4.5a3 3 0 0 1 0 6M19 15c2 .6 3 2 3 5'], ['couple', 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z'], ['family', 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6'], ['group', 'M5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM1 19c0-2.5 2-4 4-4M8 20c0-3 2-5 4-5s4 2 4 5M23 19c0-2.5-2-4-4-4']];
  function newTrip() {
    const form = sheet(T('newTrip'), field(T('tripName'), 'name', 'required maxlength="60"') + field(T('dest'), 'destination', 'required maxlength="60"', DESTS[S.dest].name) +
      `<b>${T('whoTravel')}</b><div class="types">${TYPES.map(([k, p]) => `<button type="button" data-ty="${k}" aria-pressed="${k === 'friends'}"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg><span>${T(k === 'group' ? 'groupT' : k)}</span></button>`).join('')}</div><input type="hidden" name="type" value="friends"><div class="mist" id="tyhint">${T('tHint_friends')}</div>` +
      `<div class="two">${field(T('from'), 'start', 'type="date" required', S.planDate)}${field(T('to'), 'end', 'type="date" required', S.planDate)}</div>` + field(T('budget') + ' (RM)', 'budget', 'type="number" min="0" step="1" inputmode="decimal"'), f => {
      if (f.get('end') < f.get('start')) return T('endBefore');
      addDoc(collection(db, 'trips'), { name: f.get('name').trim(), destination: f.get('destination').trim(), type: f.get('type'), start: f.get('start'), end: f.get('end'), budget: Number(f.get('budget')) || 0, ownerUid: me(), memberIds: [me()], names: { [me()]: myName() }, inviteCode: randomCode() }).catch(fail);
    });
    form.querySelectorAll('[data-ty]').forEach(b => { b.onclick = () => {
      form.elements.type.value = b.dataset.ty;
      form.querySelectorAll('[data-ty]').forEach(x => x.setAttribute('aria-pressed', x === b));
      form.querySelector('#tyhint').textContent = T('tHint_' + b.dataset.ty);
    }; });
  }

  // ---------- Tindakan ----------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function shareInvite(t) {
    if (!t) return;
    const url = `${location.origin}${location.pathname}?join=${t.id}.${t.inviteCode}`;
    try {
      if (navigator.share) await navigator.share({ title: t.name, text: T('inviteText', t.name), url });
      else { await navigator.clipboard.writeText(url); toast(T('linkCopied')); }
    } catch (e) { if (e.name !== 'AbortError') prompt(T('copyLink'), url); }
  }
  const goTab = tab => { const t = nextTrip() || S.trips[0]; if (!t) return toast(T('needTrip')); openTrip(t.id); if (tab === 'owe') { tab = 'money'; S.fin = 'st'; } S.tab = tab; render(); };
  const actions = {
    logout: () => signOut(auth),
    lang: id => { lang = id === 'en' ? 'en' : 'ms'; store.set('lang', lang); if ($sheet.open) $sheet.close(); render(); },
    dest: id => { S.dest = Number(id); render(); },
    nav: id => {
      if (id === 'finance') return goTab('money');
      if (id === 'groups') return goTab('chat');
      S.view = ['profile', 'trips', 'vault', 'payments', 'settings'].includes(id) ? id : 'home'; if (id === 'vault') S.vault = null; if (id === 'payments') S.payd = null; render(); scrollTo(0, 0);
    },
    quick: id => goTab(id),
    newTrip, open: openTrip,
    back: () => { closeTrip(); render(); },
    tab: id => { S.tab = id; S.sub = null; render(); scrollTo(0, 0); },
    item: id => itemForm(id),
    delItem: id => confirm(T('confirmDelAct')) && Promise.all([deleteDoc(doc(sub('items'), id)), deleteDoc(doc(sub('expenses'), 'it_' + id)).catch(() => {}), ...S.files.filter(f => f.itemId === id).flatMap(f => [deleteDoc(doc(sub('files'), f.id)), deleteDoc(doc(sub('filedata'), f.id)).catch(() => {})])]).catch(fail),
    files: id => filesSheet(id),
    unsolo: () => updateDoc(doc(db, 'trips', S.tripId), { type: 'friends' }).catch(fail),
    expense: expenseForm,
    delExpense: id => confirm(T('confirmDelExp')) && deleteDoc(doc(sub('expenses'), id)).catch(fail),
    paid: payForm,
    invite: () => shareInvite(trip()),
    inviteId: id => shareInvite(S.trips.find(x => x.id === id)),
    _unused: async () => {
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
        for (const name of ['items', 'expenses', 'bills', 'messages', 'files', 'filedata', 'legs', 'services', 'meta']) for (const d of (await getDocs(sub(name))).docs) await deleteDoc(d.ref);
        closeTrip(); await deleteDoc(doc(db, 'trips', id)); render();
      } catch (e) { fail(e); }
    },
    csv: () => {
      const q = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const rows = [['Date', 'Description', 'Paid by', 'Currency', 'Original', 'RM', 'Split']];
      S.expenses.forEach(e => rows.push([e.date, e.desc, nameOf(e.paidBy), e.currency, (e.amount / 100).toFixed(2), (e.totalSen / 100).toFixed(2), Object.entries(e.split).map(([k, v]) => `${nameOf(k)} ${(v / 100).toFixed(2)}`).join('; ')]));
      download('expenses.csv', '﻿' + rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
    },
    json: () => { const { inviteCode, joinAttempt, ...info } = trip(); download('travel-buddyz-backup.json', JSON.stringify({ trip: info, itinerary: S.items, expenses: S.expenses, legs: S.legs, services: S.services, bills: S.bills, chat: S.messages }, null, 2), 'application/json'); },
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
    // dashboard & sub-paparan
    sub: id => { S.sub = id || null; if (id === 'docs') loadMyDocs(); render(); scrollTo(0, 0); },
    dashGo: k => { const [kind, v] = k.split(':'); if (kind === 'tab') { S.tab = v; S.sub = null; } else { S.sub = v; if (v === 'docs') loadMyDocs(); } render(); scrollTo(0, 0); },
    tripGo: id => { const [tid, d] = id.split('|'); openTrip(tid); S.sub = ['map', 'bookings'].includes(d) ? d : null; S.tab = ['plan', 'money'].includes(d) ? d : 'dash'; render(); scrollTo(0, 0); },
    tripTab: id => { S.tripTab = id; render(); },
    welcomed: () => { store.set('welcomed', '1'); render(); },
    // itinerary
    day: id => { S.day = id; S.openLeg = null; render(); },
    addDay: () => { const t = trip(), d = new Date(t.end + 'T00:00'); d.setDate(d.getDate() + 1); const s = d.toLocaleDateString('en-CA'); updateDoc(doc(db, 'trips', t.id), { end: s }).then(() => { S.day = s; }).catch(fail); },
    itab: id => { S.itab = id; render(); },
    prayer: () => { S.prayer = !S.prayer; render(); },
    reorder: () => { S.reorder = !S.reorder; render(); },
    mv: (id, el) => {
      const dir = Number(el.dataset.d), day = S.items.filter(i => i.date === S.day).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
      const k = day.findIndex(i => i.id === id), o = day[k + dir]; if (k < 0 || !o) return;
      Promise.all([updateDoc(doc(sub('items'), day[k].id), { time: o.time }), updateDoc(doc(sub('items'), o.id), { time: day[k].time })]).catch(fail);
    },
    leg: id => { S.openLeg = S.openLeg === id ? null : id; render(); },
    legSave: (id, el) => saveLeg(id, el.dataset.to, document.getElementById('legbox')),
    routeSteps: (id, el) => routeSteps(id, el.dataset.to),
    costRec: (id, el) => costRec(id, el.dataset.to),
    // kewangan
    fin: id => { S.fin = id; render(); },
    who: id => { S.openWho = S.openWho === id ? null : id; render(); },
    expOpen: id => { S.openExp = S.openExp === id ? null : id; render(); },
    finalAmt,
    budget: () => sheet(T('setBudget'), field(T('budget') + ' (RM)', 'b', 'type="number" min="0" step="1" inputmode="decimal" required', trip().budget || ''), f => { updateDoc(doc(db, 'trips', S.tripId), { budget: Number(f.get('b')) || 0 }).catch(fail); }),
    showQr: id => { const q = S.share.find(x => x.id === id)?.pay?.qr; if (q && q.startsWith('data:image/')) sheet('DuitNow QR', `<img src="${esc(q)}" alt="QR" style="width:100%;border-radius:12px;background:#fff">`, () => {}, T('ok')); },
    // requirements
    reqTog: id => { setDoc(doc(sub('meta'), 'req'), { checks: { [id]: !S.meta.req?.checks?.[id] } }, { merge: true }).catch(fail); },
    reqNote: id => { const v = document.getElementById(id).value.trim().slice(0, 300); setDoc(doc(sub('meta'), 'req'), { [id]: v }, { merge: true }).then(() => toast(T('saved2'))).catch(fail); },
    // bookings & docs
    bk: id => { S.bk = id; render(); },
    importBooking: () => itemForm(null, { kind: S.bk === 'hotel' ? 'hotel' : S.bk === 'activity' ? 'tour' : 'flight' }),
    openFile: (id, el) => openFile(id, !!el.dataset.p),
    // perkhidmatan
    svcNew: () => svcForm(null),
    svcOpen: id => { S.openSvc = S.openSvc === id ? null : id; render(); },
    svcEdit: id => svcForm(id),
    svcDel: id => confirm(T('confirmDel')) && deleteDoc(doc(sub('services'), id)).catch(fail),
    // memori
    albumAdd: () => sheet(T('addAlbum'), field(T('caption'), 'title', 'required maxlength="60"') + field('Link (https)', 'url', 'type="url" required placeholder="https://…"'), f => {
      if (!safeUrl(f.get('url').trim())) return T('httpsOnly');
      setDoc(doc(sub('meta'), 'mem'), { albums: arrayUnion({ title: f.get('title').trim(), url: f.get('url').trim() }) }, { merge: true }).catch(fail);
    }),
    albumDel: n => { const a = (S.meta.mem?.albums || []).filter((_, i) => i !== Number(n)); setDoc(doc(sub('meta'), 'mem'), { albums: a }, { merge: true }).catch(fail); },
    shareReport: async () => {
      const t = trip(), spend = S.expenses.filter(e => !e.payment).reduce((a, e) => a + e.totalSen, 0);
      const text = `${t.name} · ${t.destination}\n${t.start} → ${t.end}\n${t.memberIds.map(nameOf).join(', ')}\n${T('totalSpend')}: ${rm(spend)}`;
      try { if (navigator.share) await navigator.share({ title: t.name, text }); else { await navigator.clipboard.writeText(text); toast(T('linkCopied')); } } catch (e) { if (e.name !== 'AbortError') prompt(T('copyLink'), text); }
    },
    // vault & payments & settings
    vaultSave: (sec, el) => {
      const box = el.closest('.card'), data = {};
      box.querySelectorAll('[name]').forEach(i => { data[i.name] = i.value.trim().slice(0, 400); });
      Object.assign(S.vault, data);
      setDoc(doc(db, 'users', me(), 'vault', 'profile'), data, { merge: true }).then(() => syncShare()).then(() => { toast(T('saved2')); render(); }).catch(fail);
    },
    vaultShare: () => { S.vault.share = !S.vault.share; setDoc(doc(db, 'users', me(), 'vault', 'profile'), { share: S.vault.share }, { merge: true }).then(() => syncShare()).then(render).catch(fail); },
    payEdit: n => methodForm(n),
    payDef: n => { S.payd.methods.forEach((m, i) => { m.def = i === Number(n); }); savePay(); },
    payDel: n => { if (!confirm(T('confirmDel'))) return; const was = S.payd.methods[Number(n)]; S.payd.methods.splice(Number(n), 1); if (was.def && S.payd.methods[0]) S.payd.methods[0].def = true; savePay(); },
    qrDel: () => { S.payd.qr = ''; savePay(); },
    pinSet: () => { const v = prompt(T('pinAsk')); if (v === null) return; if (!/^\d{4}$/.test(v)) return toast(T('pinBad')); sha(v).then(h => { store.set('pin', h); unlocked = true; render(); }); },
    pinOff: () => { if (confirm(T('pinOffAsk'))) { try { localStorage.removeItem('pin'); } catch { /* abaikan */ } render(); } },
    unlock: async () => { const v = document.getElementById('pin').value; if (await sha(v) === store.get('pin')) { unlocked = true; render(); } else document.getElementById('lockErr').textContent = T('wrongPin'); },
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
    if (el && !el.disabled) actions[el.dataset.do]?.(el.dataset.id, el);
  });
  $app.addEventListener('change', async ev => {
    const el = ev.target.closest('[data-f]'); if (el && S.draft) return draftField(el);
    const up = ev.target.closest('[data-up]');
    if (up && up.files[0]) {
      const file = up.files[0]; up.value = '';
      if (up.dataset.up === 'qr') { try { const { data } = await fileToData(file); if (!file.type.startsWith('image/')) throw new Error('big'); S.payd.qr = data; savePay(); } catch (e) { toast(T('fileBig')); } }
      else uploadDoc(file, up.dataset.up);
    }
    if (ev.target.closest('[data-vis]')) { S.payd.vis = ev.target.value; savePay(); }
  });
  $app.addEventListener('submit', ev => {
    if (ev.target.id !== 'composer') return;
    ev.preventDefault();
    const v = ev.target.text.value.trim(); if (!v) return;
    ev.target.text.value = ''; sendMsg({ type: 'text', text: v });
  });
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
