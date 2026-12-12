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
