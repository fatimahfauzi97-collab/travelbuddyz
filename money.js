// Pengiraan duit (semua dalam sen supaya tak ada ralat perpuluhan).

// Bahagikan total (sen) ikut pemberat; jumlah bahagian sentiasa sama dengan total.
export function allocate(total, weights) {
  const ids = Object.keys(weights).filter(k => weights[k] > 0);
  const sum = ids.reduce((a, k) => a + weights[k], 0);
  const out = {};
  if (!sum) return out;
  const rest = ids.map(k => {
    const exact = total * weights[k] / sum;
    out[k] = Math.floor(exact);
    return [k, exact - out[k]];
  }).sort((a, b) => b[1] - a[1]);
  let left = total - ids.reduce((a, k) => a + out[k], 0);
  for (let i = 0; left > 0; i++, left--) out[rest[i][0]]++;
  return out;
}

// Baki setiap orang: positif = orang hutang dia, negatif = dia hutang.
export function balances(expenses) {
  const b = {};
  const add = (k, v) => { b[k] = (b[k] || 0) + v; };
  for (const e of expenses) {
    add(e.paidBy, e.totalSen);
    for (const [k, v] of Object.entries(e.split)) add(k, -v);
  }
  return b;
}

// Cadangan bayaran paling ringkas.
export function settle(b) {
  const owe = [], get = [];
  for (const [id, v] of Object.entries(b)) {
    if (v < 0) owe.push([id, -v]);
    if (v > 0) get.push([id, v]);
  }
  owe.sort((a, c) => c[1] - a[1]);
  get.sort((a, c) => c[1] - a[1]);
  const moves = [];
  let i = 0, j = 0;
  while (i < owe.length && j < get.length) {
    const amt = Math.min(owe[i][1], get[j][1]);
    moves.push({ from: owe[i][0], to: get[j][0], sen: amt });
    owe[i][1] -= amt; get[j][1] -= amt;
    if (!owe[i][1]) i++;
    if (!get[j][1]) j++;
  }
  return moves;
}

// ---- Smart bill ----
const toNum = s => {
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ''));
  if (/[.,]\d{1,2}$/.test(s)) return Number(s.replace(/[.,](?=\d{1,2}$)/, '#').replace(/[.,]/g, '').replace('#', '.'));
  return Number(s.replace(/[.,]/g, ''));
};
const SKIP = /total|subtotal|sub total|tax|pajak|ppn|service|svc|cash|tunai|change|kembali|discount|diskon|rounding|tel\b|phone|date|tanggal|kasir|cashier|table|meja|invoice|receipt|bill no|thank|terima kasih|payment|visa|master/i;
// Teks hasil OCR -> senarai item { name, qty, unit } (unit dalam unit mata wang, bukan sen)
export function parseReceipt(text) {
  const out = [];
  for (let line of String(text).split(/\r?\n/)) {
    line = line.trim().replace(/\s{2,}/g, ' ');
    if (!line || SKIP.test(line)) continue;
    const m = line.match(/^(.*?[A-Za-z].*?)\s+(?:(?:Rp|RM|IDR|MYR|THB|USD|SGD)\.?\s?)?((?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?)\s*$/);
    if (!m) continue;
    let name = m[1].replace(/[.\s…_-]+$/, ''), price = toNum(m[2]), qty = 1;
    const q = name.match(/^(\d{1,2})\s*[xX]?\s+(.+)/);
    if (q) { qty = Number(q[1]); name = q[2]; }
    if (!(price > 0) || name.length < 2) continue;
    out.push({ name: name.slice(0, 60), qty, unit: qty > 1 ? Math.round(price / qty * 100) / 100 : price });
  }
  return out;
}

// Kiraan bil. Semua nilai dalam "minor unit" (sen) mata wang bil itu.
export function billCalc(bill, memberIds) {
  const items = bill.items || [], q = bill.q || {};
  let sub = 0, left = 0;
  const food = {};
  items.forEach((it, i) => {
    const price = Math.round(it.qty * it.unit);
    sub += price;
    const units = memberIds.reduce((a, id) => a + (q[i + '_' + id] || 0), 0);
    if (!units) { left += price; return; }
    memberIds.forEach(id => { const c = q[i + '_' + id] || 0; if (c) food[id] = (food[id] || 0) + price * c / units; });
  });
  const service = Math.round(sub * (bill.service || 0) / 100);
  const tax = Math.round((bill.basis === 'foodsvc' ? sub + service : sub) * (bill.tax || 0) / 100);
  const discount = Math.min(bill.discount || 0, sub);
  const grand = sub + service + tax - discount;
  const share = left ? {} : allocate(grand, food);
  return { sub, service, tax, discount, grand, left, food, share, diff: bill.printed ? bill.printed - grand : null };
}
