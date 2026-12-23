// Ilustrasi asli Travel Buddyz: maskot kucing "Buddy" + 3 pemandangan pastel gaya pelekat.
const K = '#1B1F2A';
const S = `stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

// Maskot (kotak 100x100). wave = lambai tangan kanan
export const cat = (x = 0, y = 0, s = 1, wave = false) => `<g transform="translate(${x} ${y}) scale(${s})" ${S}>
  <path d="M80 80C106 78 110 50 94 46" fill="none" stroke-width="15"/><path d="M80 80C106 78 110 50 94 46" fill="none" stroke="#F7B267" stroke-width="9"/>
  <ellipse cx="50" cy="74" rx="26" ry="23" fill="#F7B267"/>
  <ellipse cx="50" cy="80" rx="15" ry="13" fill="#FFF1DC" stroke="none"/>
  <rect x="18" y="60" width="14" height="26" rx="6" fill="#4A90E2"/>
  <path d="M22 66h6" stroke="#fff" stroke-width="2"/>
  <path d="M24 30L22 6l21 13z" fill="#F7B267"/><path d="M76 30l2-24-21 13z" fill="#F7B267"/>
  <path d="M27 24l-1-11 9 6zM73 24l1-11-9 6z" fill="#F4A8BE" stroke="none"/>
  <ellipse cx="50" cy="42" rx="30" ry="25" fill="#F7B267"/>
  <path d="M44 20v6M50 18v7M56 20v6" stroke-width="2.5" fill="none"/>
  <circle cx="38" cy="42" r="3.4" fill="${K}" stroke="none"/><circle cx="62" cy="42" r="3.4" fill="${K}" stroke="none"/>
  <circle cx="39" cy="40.8" r="1.1" fill="#fff" stroke="none"/><circle cx="63" cy="40.8" r="1.1" fill="#fff" stroke="none"/>
  <ellipse cx="50" cy="52" rx="10" ry="7" fill="#FFF1DC" stroke="none"/>
  <path d="M47 48h6l-3 3.5z" fill="#E8708F" stroke-width="1.5"/>
  <path d="M50 51.5v2.5M50 54q-4 4-7 1M50 54q4 4 7 1" fill="none" stroke-width="2"/>
  <circle cx="29" cy="51" r="4.5" fill="#F4A8BE" stroke="none" opacity=".85"/><circle cx="71" cy="51" r="4.5" fill="#F4A8BE" stroke="none" opacity=".85"/>
  <path d="M24 46l-9-2M24 50l-9 2M76 46l9-2M76 50l9 2" stroke-width="1.8" fill="none"/>
  <ellipse cx="31" cy="78" rx="6" ry="8" fill="#F7B267"/>
  ${wave ? '<path d="M68 80C80 78 84 62 82 54" fill="none" stroke-width="13"/><path d="M68 80C80 78 84 62 82 54" fill="none" stroke="#F7B267" stroke-width="7"/>' : '<ellipse cx="69" cy="78" rx="6" ry="8" fill="#F7B267"/>'}
  <ellipse cx="39" cy="96" rx="9" ry="5" fill="#F7B267"/><ellipse cx="61" cy="96" rx="9" ry="5" fill="#F7B267"/>
</g>`;

export const MASCOT = (size = 64, wave = false) => `<svg width="${size}" height="${size}" viewBox="-4 0 116 104" role="img" aria-label="Buddy the cat">${cat(0, 0, 1, wave)}</svg>`;

const cloud = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" ${S}><path d="M0 24a14 14 0 0 1 8-13 18 18 0 0 1 34 0 12 12 0 0 1 8 13z"/></g>`;
const wrap = (label, body, bg) => `<svg viewBox="0 0 390 540" preserveAspectRatio="xMidYMax slice" role="img" aria-label="${label}"><rect width="390" height="540" fill="${bg}"/>${body}</svg>`;

// 1. Bali: pantai, gerbang kuil, pokok kelapa, Buddy menyelar
const bali = wrap('Cute illustration of a cat surfing near a Balinese temple gate', `
  <circle cx="322" cy="176" r="34" fill="#F8D56B" ${S}/>
  ${cloud(250, 118, 1)}${cloud(40, 300, .8)}
  <rect y="352" width="390" height="188" fill="#5BA8E8"/>
  <path d="M0 352h390" stroke="${K}" stroke-width="3"/>
  <path d="M20 390q18-12 36 0t36 0M250 372q18-12 36 0t36 0M120 420q18-12 36 0t36 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
  <path d="M0 488q90-26 200-8t190-14V540H0z" fill="#FFDDB8" ${S}/>
  <g transform="translate(0 40)"><g ${S}>
    <path d="M26 400v-62h16v-26h16v-26h16v26h-0v88z" fill="#E7B58A"/><path d="M176 400v-62h-16v-26h-16v-26h-16v26h0v88z" fill="#E7B58A"/>
    <path d="M26 340h16M42 312h16M58 286h16M176 340h-16M160 312h-16M144 286h-16" stroke-width="2" fill="none"/>
    <circle cx="66" cy="278" r="5" fill="#F8D56B"/><circle cx="136" cy="278" r="5" fill="#F8D56B"/>
  </g></g>
  <path d="M212 432c8-50 0-80 14-122" fill="none" stroke="${K}" stroke-width="18" stroke-linecap="round"/><path d="M212 432c8-50 0-80 14-122" fill="none" stroke="#C98A4B" stroke-width="12" stroke-linecap="round"/>
  <g fill="#6CCB86" ${S}><ellipse cx="200" cy="304" rx="30" ry="9" transform="rotate(-28 200 304)"/><ellipse cx="252" cy="304" rx="30" ry="9" transform="rotate(28 252 304)"/><ellipse cx="216" cy="288" rx="28" ry="9" transform="rotate(-70 216 288)"/><ellipse cx="238" cy="288" rx="28" ry="9" transform="rotate(70 238 288)"/><ellipse cx="226" cy="298" rx="26" ry="8"/></g>
  <g transform="rotate(-8 290 420)"><ellipse cx="290" cy="428" rx="62" ry="12" fill="#F2762E" ${S}/><path d="M246 428h88" stroke="#fff" stroke-width="3"/></g>
  ${cat(246, 326, 1.02, true)}
  <path d="M236 446q14-8 28 0t28 0t28 0t28 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
`, '#CDEAFB');

// 2. Cyclades: rumah putih, kubah biru, bunga
const cyclades = wrap('Cute illustration of a cat on a white island terrace with a blue dome', `
  ${cloud(236, 110, 1.1)}${cloud(30, 330, .7)}
  <circle cx="330" cy="176" r="30" fill="#F8D56B" ${S}/>
  <rect y="398" width="390" height="142" fill="#4FA3E0"/><path d="M0 398h390" stroke="${K}" stroke-width="3"/>
  <path d="M20 440q18-12 36 0t36 0M280 430q18-12 36 0t36 0M120 480q18-12 36 0t36 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
  <g ${S}>
    <rect x="150" y="300" width="96" height="98" fill="#fff"/><path d="M162 300v-18a36 36 0 0 1 72 0v18z" fill="#3E7BD9"/><path d="M198 246v-14M192 236h12" stroke-width="3" fill="none"/>
    <rect x="262" y="332" width="104" height="66" fill="#fff"/><rect x="278" y="352" width="18" height="46" rx="9" fill="#3E7BD9"/><rect x="316" y="348" width="26" height="22" rx="3" fill="#CDEAFB"/>
    <rect x="170" y="330" width="22" height="68" rx="11" fill="#3E7BD9"/><rect x="206" y="324" width="26" height="24" rx="3" fill="#CDEAFB"/>
    <rect x="40" y="350" width="96" height="48" fill="#fff"/><rect x="58" y="364" width="22" height="34" rx="11" fill="#F4A8BE"/>
  </g>
  <g fill="#F06EA0" ${S}><circle cx="140" cy="352" r="13"/><circle cx="126" cy="366" r="12"/><circle cx="148" cy="372" r="11"/><circle cx="250" cy="336" r="10"/></g>
  <path d="M0 500q90-28 200-6t190-12V540H0z" fill="#FFF1DC" ${S}/>
  <rect x="196" y="408" width="150" height="16" rx="7" fill="#fff" ${S}/>
  ${cat(222, 318, 1.05, true)}
`, '#D9ECFA');

// 3. Jepun: Gunung Fuji, torii, sakura
const japan = wrap('Cute illustration of a cat under a torii gate with Mount Fuji and cherry blossoms', `
  <circle cx="300" cy="196" r="34" fill="#F2762E" ${S}/>
  ${cloud(230, 120, 1)}
  <path d="M60 400L214 236h34l144 164z" fill="#8FB4E8" ${S}/>
  <path d="M200 252l14-16h34l14 18-14-6-10 12-12-10-12 12-10-10z" fill="#fff" ${S}/>
  <path d="M0 420q120-40 250-10t140-6V540H0z" fill="#BEE3B5" ${S}/>
  <g ${S}><rect x="236" y="326" width="11" height="92" fill="#E2503A"/><rect x="316" y="326" width="11" height="92" fill="#E2503A"/>
  <path d="M222 322q60 14 120 0v-14q-60 14-120 0z" fill="#E2503A"/><rect x="236" y="342" width="91" height="9" fill="#E2503A"/></g>
  <g ${S}><path d="M60 440c4-40 0-60 4-88" fill="none" stroke-width="14"/><path d="M60 440c4-40 0-60 4-88" fill="none" stroke="#B07A55" stroke-width="8"/>
  <circle cx="56" cy="338" r="30" fill="#F9B8CD"/><circle cx="92" cy="352" r="24" fill="#F4A8BE"/><circle cx="30" cy="360" r="22" fill="#F4A8BE"/></g>
  <path d="M0 500q110-24 210-6t180-10V540H0z" fill="#FFE3CF" ${S}/>
  <g fill="#F9B8CD"><circle cx="150" cy="300" r="4"/><circle cx="178" cy="330" r="3.5"/><circle cx="120" cy="260" r="3"/><circle cx="336" cy="280" r="3.5"/></g>
  ${cat(246, 340, 1.0, true)}
`, '#F9DCE6');

export const SCENES = [bali, cyclades, japan];
