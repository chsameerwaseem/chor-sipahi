// All game art is drawn in code as SVG, so the game stays tiny and sharp on every screen.

let n = 0;
const uid = (p = 'g') => `${p}${(++n).toString(36)}`;
const OUT = '#3a2216';

export const ROLES = {
  badshah: { name: 'Badshah', en: 'The King', pts: 1000, color: '#ffb400', dark: '#9a5d00',
    tip: 'You get 1000 points for free. Sit back and enjoy the show!' },
  wazir: { name: 'Wazir', en: 'The Minister', pts: 800, color: '#2f8cff', dark: '#1550a8',
    tip: 'Find the Chor! Guess right to keep your 800 points.' },
  sipahi: { name: 'Sipahi', en: 'The Soldier', pts: 500, color: '#1fb455', dark: '#137a3a',
    tip: 'Stay calm and look honest. You keep your 500 points.' },
  chor: { name: 'Chor', en: 'The Thief', pts: 0, color: '#ff3b55', dark: '#a3142a',
    tip: 'Fool the Wazir! If the Wazir picks wrong, you steal 800 points.' },
};
export const ROLE_ORDER = ['badshah', 'wazir', 'sipahi', 'chor'];

const svg = (vb, body, cls = '') =>
  `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" class="${cls}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;

const skinDefs = (u, s0, s1) =>
  `<radialGradient id="${u}s" cx="42%" cy="36%" r="70%"><stop offset="0" stop-color="${s0}"/><stop offset="1" stop-color="${s1}"/></radialGradient>`;
const goldDefs = (u) =>
  `<linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4b0"/><stop offset=".45" stop-color="#ffd23f"/><stop offset="1" stop-color="#c47f06"/></linearGradient>`;
const lin = (id, a, b) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

const BODY = 'M28 212 C30 172 60 156 100 154 C140 156 170 172 172 212 Z';

function head(u, s1) {
  return `
  <ellipse cx="57" cy="104" rx="9" ry="12" fill="${s1}" stroke="${OUT}" stroke-width="3"/>
  <path d="M55 99 Q60 104 56 110" fill="none" stroke="${OUT}" stroke-width="1.6" opacity=".5"/>
  <ellipse cx="143" cy="104" rx="9" ry="12" fill="${s1}" stroke="${OUT}" stroke-width="3"/>
  <path d="M145 99 Q140 104 144 110" fill="none" stroke="${OUT}" stroke-width="1.6" opacity=".5"/>
  <ellipse cx="100" cy="100" rx="44" ry="48" fill="url(#${u}s)" stroke="${OUT}" stroke-width="3"/>
  <circle cx="72" cy="118" r="7" fill="#ff6f6f" opacity=".28"/>
  <circle cx="128" cy="118" r="7" fill="#ff6f6f" opacity=".28"/>`;
}

function eyes(y = 98, look = 1) {
  return `
  <ellipse cx="82" cy="${y}" rx="6.5" ry="7.5" fill="#fff" stroke="${OUT}" stroke-width="2"/>
  <ellipse cx="118" cy="${y}" rx="6.5" ry="7.5" fill="#fff" stroke="${OUT}" stroke-width="2"/>
  <circle cx="${82 + look}" cy="${y + 1}" r="4" fill="#24150c"/>
  <circle cx="${118 + look}" cy="${y + 1}" r="4" fill="#24150c"/>
  <circle cx="${83.6 + look}" cy="${y - 0.6}" r="1.5" fill="#fff"/>
  <circle cx="${119.6 + look}" cy="${y - 0.6}" r="1.5" fill="#fff"/>`;
}

const NOSE = `<path d="M100 101 Q95 113 100 116 Q104 117 107 114" fill="none" stroke="#a5603b" stroke-width="2.6" stroke-linecap="round"/>`;

function pearls(x0, y0, cx, cy, x1, y1, count) {
  let s = '';
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1;
    s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#fffaf0" stroke="#b9ab94" stroke-width="1"/>`;
  }
  return s;
}

// ---------- The four characters ----------

function badshah(u) {
  const s0 = '#f8d2aa', s1 = '#d99a6a';
  return `
  <defs>${skinDefs(u, s0, s1)}${goldDefs(u)}${lin(u + 'r', '#d0304f', '#6e0d22')}${lin(u + 'c', '#6a24b8', '#2c0b55')}</defs>
  <path d="M8 212 C12 168 50 148 100 148 C150 148 188 168 192 212 Z" fill="url(#${u}c)" stroke="${OUT}" stroke-width="3"/>
  <path d="M14 212 C18 176 52 156 100 156 C148 156 182 176 186 212" fill="none" stroke="url(#${u}g)" stroke-width="3" opacity=".8"/>
  <path d="M84 134 L84 160 Q100 168 116 160 L116 134 Z" fill="${s1}" stroke="${OUT}" stroke-width="3"/>
  <path d="${BODY}" fill="url(#${u}r)" stroke="${OUT}" stroke-width="3"/>
  <path d="M100 166 L100 212" stroke="url(#${u}g)" stroke-width="7"/>
  <circle cx="100" cy="184" r="4" fill="#fff3b0" stroke="#a86a00" stroke-width="1.5"/>
  <circle cx="100" cy="200" r="4" fill="#fff3b0" stroke="#a86a00" stroke-width="1.5"/>
  <path d="M44 186 Q58 174 74 176 M156 186 Q142 174 126 176" fill="none" stroke="url(#${u}g)" stroke-width="3"/>
  <path d="M77 156 Q100 171 123 156 L125 165 Q100 182 75 165 Z" fill="url(#${u}g)" stroke="#8a5600" stroke-width="2"/>
  ${pearls(74, 166, 100, 214, 126, 166, 13)}
  ${head(u, s1)}
  ${eyes(98, 0)}
  <path d="M71 86 Q82 77 93 84" fill="none" stroke="#2b1a12" stroke-width="5" stroke-linecap="round"/>
  <path d="M107 84 Q118 77 129 86" fill="none" stroke="#2b1a12" stroke-width="5" stroke-linecap="round"/>
  ${NOSE}
  <path d="M60 110 C60 150 80 163 100 163 C120 163 140 150 140 110 C135 134 121 143 100 143 C79 143 65 134 60 110 Z" fill="#2b1a12" stroke="${OUT}" stroke-width="2"/>
  <path d="M88 130 Q100 141 112 130 Z" fill="#7a2a2a" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M92 131 Q100 135 108 131" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>
  <path d="M100 119 C92 113 80 113 72 119 C68 122 64 121 63 116 C61 123 66 128 74 127 C84 126 93 124 100 123 Z" fill="#2b1a12"/>
  <path d="M100 119 C108 113 120 113 128 119 C132 122 136 121 137 116 C139 123 134 128 126 127 C116 126 107 124 100 123 Z" fill="#2b1a12"/>
  <path d="M66 58 C66 32 134 32 134 58 Z" fill="#b0102b" stroke="${OUT}" stroke-width="2"/>
  <path d="M63 58 L55 22 L80 44 L100 10 L120 44 L145 22 L137 58 Z" fill="url(#${u}g)" stroke="#7a4a00" stroke-width="3" stroke-linejoin="round"/>
  <path d="M66 76 L63 58 L137 58 L134 76 Z" fill="url(#${u}g)" stroke="#7a4a00" stroke-width="3" stroke-linejoin="round"/>
  <path d="M68 62 L132 62" stroke="#fff7c8" stroke-width="2" opacity=".8"/>
  <circle cx="55" cy="22" r="5" fill="#fff3b0" stroke="#7a4a00" stroke-width="2"/>
  <circle cx="145" cy="22" r="5" fill="#fff3b0" stroke="#7a4a00" stroke-width="2"/>
  <circle cx="100" cy="10" r="6" fill="#fff3b0" stroke="#7a4a00" stroke-width="2"/>
  <path d="M100 30 L106 38 L100 46 L94 38 Z" fill="#3a8bff" stroke="#123f8a" stroke-width="1.5"/>
  <ellipse cx="100" cy="67" rx="7" ry="6" fill="#e0193a" stroke="#7a0010" stroke-width="1.5"/>
  <ellipse cx="98" cy="65" rx="2.2" ry="1.6" fill="#fff" opacity=".8"/>
  <circle cx="81" cy="67" r="4.2" fill="#19b36b" stroke="#0b5a34" stroke-width="1.2"/>
  <circle cx="119" cy="67" r="4.2" fill="#19b36b" stroke="#0b5a34" stroke-width="1.2"/>`;
}

function wazir(u) {
  const s0 = '#f6cfa4', s1 = '#d29366';
  const turban = 'M52 98 C44 58 62 26 100 24 C138 26 156 58 148 98 C140 84 124 74 100 74 C76 74 60 84 52 98 Z';
  return `
  <defs>${skinDefs(u, s0, s1)}${goldDefs(u)}${lin(u + 'r', '#2f8fe0', '#123f78')}${lin(u + 't', '#fffbf2', '#e2d4b4')}${lin(u + 'b', '#ffffff', '#cfc8bb')}
    <clipPath id="${u}k"><path d="${turban}"/></clipPath></defs>
  <path d="M84 134 L84 160 Q100 168 116 160 L116 134 Z" fill="${s1}" stroke="${OUT}" stroke-width="3"/>
  <path d="${BODY}" fill="url(#${u}r)" stroke="${OUT}" stroke-width="3"/>
  <path d="M80 156 L100 190 L120 156 Z" fill="#f3efe4" stroke="${OUT}" stroke-width="2"/>
  <path d="M80 156 L100 190 L120 156" fill="none" stroke="url(#${u}g)" stroke-width="5" stroke-linejoin="round"/>
  <path d="M42 186 Q58 172 76 174 M158 186 Q142 172 124 174" fill="none" stroke="url(#${u}g)" stroke-width="3"/>
  <path d="M36 204 Q60 196 80 200 M164 204 Q140 196 120 200" fill="none" stroke="url(#${u}g)" stroke-width="2.5" opacity=".7"/>
  ${head(u, s1)}
  ${eyes(98, 0)}
  <path d="M70 84 Q81 75 93 81" fill="none" stroke="#9a9184" stroke-width="8" stroke-linecap="round"/>
  <path d="M70 84 Q81 75 93 81" fill="none" stroke="#efece6" stroke-width="5" stroke-linecap="round"/>
  <path d="M107 85 Q118 81 130 87" fill="none" stroke="#9a9184" stroke-width="8" stroke-linecap="round"/>
  <path d="M107 85 Q118 81 130 87" fill="none" stroke="#efece6" stroke-width="5" stroke-linecap="round"/>
  ${NOSE}
  <path d="M58 108 C56 160 80 192 100 198 C120 192 144 160 142 108 C138 136 122 148 100 148 C78 148 62 136 58 108 Z" fill="url(#${u}b)" stroke="#9a9184" stroke-width="2.5"/>
  <path d="M80 160 Q86 176 92 188 M100 156 L100 192 M120 160 Q114 176 108 188 M68 140 Q72 156 78 166 M132 140 Q128 156 122 166" fill="none" stroke="#bdb5a6" stroke-width="2" stroke-linecap="round"/>
  <path d="M94 134 Q100 138 106 134" fill="none" stroke="#6a3a2a" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M100 121 C92 115 78 116 70 126 C67 131 72 133 76 129 C83 124 92 124 100 126 Z" fill="#f4f1ea" stroke="#9a9184" stroke-width="2"/>
  <path d="M100 121 C108 115 122 116 130 126 C133 131 128 133 124 129 C117 124 108 124 100 126 Z" fill="#f4f1ea" stroke="#9a9184" stroke-width="2"/>
  <circle cx="82" cy="98" r="10.5" fill="rgba(210,235,255,.22)" stroke="#6b4421" stroke-width="2.5"/>
  <circle cx="118" cy="98" r="10.5" fill="rgba(210,235,255,.22)" stroke="#6b4421" stroke-width="2.5"/>
  <path d="M92.5 97 Q100 93 107.5 97 M71.5 96 L58 93 M128.5 96 L142 93" fill="none" stroke="#6b4421" stroke-width="2.5"/>
  <path d="M77 93 Q80 91 83 92" stroke="#fff" stroke-width="1.6" fill="none" opacity=".7"/>
  <path d="${turban}" fill="url(#${u}t)" stroke="#8a7a5a" stroke-width="3"/>
  <g clip-path="url(#${u}k)" fill="none" stroke="#cdbf9f" stroke-width="3" stroke-linecap="round">
    <path d="M50 86 C74 60 122 52 150 76"/><path d="M50 68 C78 44 126 40 150 60"/><path d="M58 48 C82 32 118 30 142 44"/>
  </g>
  <path d="M54 92 C66 80 84 76 100 76 C116 76 134 80 146 92" fill="none" stroke="#d8c9a5" stroke-width="5"/>
  <path d="M100 54 C90 36 92 16 106 4 C103 22 110 36 108 54 Z" fill="#fff" stroke="#c9b98f" stroke-width="2"/>
  <path d="M104 52 C100 36 100 20 106 8" fill="none" stroke="#e0cfa4" stroke-width="1.5"/>
  <ellipse cx="102" cy="62" rx="8" ry="10" fill="#12b26a" stroke="url(#${u}g)" stroke-width="3.5"/>
  <ellipse cx="99.5" cy="58.5" rx="2.4" ry="3" fill="#fff" opacity=".7"/>`;
}

function sipahi(u) {
  const s0 = '#efc08f', s1 = '#c98a56';
  return `
  <defs>${skinDefs(u, s0, s1)}${goldDefs(u)}${lin(u + 'k', '#d8b86e', '#94753a')}${lin(u + 'c', '#33467e', '#141d3a')}</defs>
  <g transform="rotate(24 150 160)">
    <rect x="143" y="70" width="14" height="150" rx="7" fill="#9a5f2c" stroke="${OUT}" stroke-width="3"/>
    <path d="M143 88 h14 M143 95 h14" stroke="#f0c27a" stroke-width="3"/>
  </g>
  <path d="M84 134 L84 160 Q100 168 116 160 L116 134 Z" fill="${s1}" stroke="${OUT}" stroke-width="3"/>
  <path d="${BODY}" fill="url(#${u}k)" stroke="${OUT}" stroke-width="3"/>
  <path d="M100 170 L100 212" stroke="#7d6229" stroke-width="2"/>
  <circle cx="100" cy="188" r="3" fill="url(#${u}g)" stroke="#7a4a00" stroke-width="1"/>
  <circle cx="100" cy="203" r="3" fill="url(#${u}g)" stroke="#7a4a00" stroke-width="1"/>
  <path d="M58 166 L72 160 L156 212 L136 212 Z" fill="#6b4320" stroke="${OUT}" stroke-width="2"/>
  <rect x="62" y="182" width="24" height="18" rx="3" fill="#c7a55e" stroke="#7a5f28" stroke-width="2"/>
  <path d="M62 188 L86 188" stroke="#7a5f28" stroke-width="2"/>
  <path d="M86 164 C84 182 76 190 70 188" fill="none" stroke="#d63031" stroke-width="2.5"/>
  <rect x="60" y="184" width="13" height="7" rx="3" fill="#dfe5ec" stroke="#55606e" stroke-width="1.5"/>
  <path d="M132 176 l3.2 6.6 7.2 1 -5.2 5 1.2 7.2 -6.4 -3.4 -6.4 3.4 1.2 -7.2 -5.2 -5 7.2 -1 z" fill="url(#${u}g)" stroke="#7a4a00" stroke-width="1.5"/>
  <rect x="38" y="164" width="30" height="9" rx="4" fill="#20305a" stroke="${OUT}" stroke-width="2" transform="rotate(-20 53 168)"/>
  <rect x="132" y="164" width="30" height="9" rx="4" fill="#20305a" stroke="${OUT}" stroke-width="2" transform="rotate(20 147 168)"/>
  <path d="M84 156 L100 171 L92 183 L77 162 Z" fill="#e6c886" stroke="${OUT}" stroke-width="2"/>
  <path d="M116 156 L100 171 L108 183 L123 162 Z" fill="#e6c886" stroke="${OUT}" stroke-width="2"/>
  ${head(u, s1)}
  ${eyes(102, 0)}
  <path d="M73 85 L93 90" fill="none" stroke="#1d120b" stroke-width="5.5" stroke-linecap="round"/>
  <path d="M107 90 L127 85" fill="none" stroke="#1d120b" stroke-width="5.5" stroke-linecap="round"/>
  ${NOSE}
  <path d="M91 132 Q100 129 109 132" fill="none" stroke="#5a2a1a" stroke-width="3" stroke-linecap="round"/>
  <path d="M100 117 C92 112 80 113 74 120 C72 124 74 127 78 126 C86 123 94 122 100 122 Z" fill="#1a110b"/>
  <path d="M100 117 C108 112 120 113 126 120 C128 124 126 127 122 126 C114 123 106 122 100 122 Z" fill="#1a110b"/>
  <path d="M46 64 C48 30 152 30 154 64 L146 74 L54 74 Z" fill="url(#${u}c)" stroke="${OUT}" stroke-width="3" stroke-linejoin="round"/>
  <path d="M60 46 C76 38 124 38 140 46" fill="none" stroke="#fff" stroke-width="2" opacity=".18"/>
  <path d="M54 64 L146 64 L146 78 L54 78 Z" fill="#0f1730" stroke="${OUT}" stroke-width="2.5"/>
  <path d="M54 70 L146 70" stroke="url(#${u}g)" stroke-width="2.4"/>
  <path d="M52 78 L148 78 Q100 98 52 78 Z" fill="#0a0d16" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M68 81 Q100 90 132 81" fill="none" stroke="#fff" stroke-width="2" opacity=".25"/>
  <circle cx="100" cy="50" r="10" fill="url(#${u}g)" stroke="#7a4a00" stroke-width="2"/>
  <path d="M100 43.5 l2 4.2 4.6 .6 -3.3 3.2 .8 4.6 -4.1 -2.2 -4.1 2.2 .8 -4.6 -3.3 -3.2 4.6 -.6 z" fill="#c0392b"/>`;
}

function chor(u) {
  const s0 = '#eab98a', s1 = '#c58552';
  let stubble = '';
  for (let i = 0; i < 30; i++) {
    const th = (22 + (i * 137.5) % 136) * Math.PI / 180;
    const f = 0.8 + ((i * 53) % 17) / 100;
    const x = 100 + 44 * f * Math.cos(th), y = 100 + 48 * f * Math.sin(th);
    if (y < 116) continue;
    stubble += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.3"/>`;
  }
  let ribs = '';
  for (let x = 60; x <= 140; x += 8) ribs += `M${x} 65 L${x} 75 `;
  return `
  <defs>${skinDefs(u, s0, s1)}${goldDefs(u)}${lin(u + 'h', '#454b66', '#1f2333')}
    <pattern id="${u}p" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="7" fill="#20222c"/><rect y="7" width="14" height="7" fill="#eef0f4"/></pattern></defs>
  <path d="M126 152 C140 118 186 124 186 164 C186 198 150 208 132 192 Z" fill="#b5874f" stroke="${OUT}" stroke-width="3"/>
  <circle cx="146" cy="130" r="9" fill="url(#${u}g)" stroke="#a86a00" stroke-width="2"/>
  <text x="146" y="134.5" text-anchor="middle" font-size="12" font-weight="800" fill="#8a5600" font-family="sans-serif">$</text>
  <path d="M132 142 C140 148 148 150 156 146" fill="none" stroke="#6b4a24" stroke-width="4" stroke-linecap="round"/>
  <rect x="150" y="166" width="16" height="13" rx="2" fill="#9a6e3a" stroke="#6b4a24" stroke-width="1.5" transform="rotate(-12 158 172)"/>
  <path d="M84 134 L84 160 Q100 168 116 160 L116 134 Z" fill="${s1}" stroke="${OUT}" stroke-width="3"/>
  <path d="${BODY}" fill="url(#${u}p)" stroke="${OUT}" stroke-width="3"/>
  <path d="M80 157 Q100 171 120 157" fill="none" stroke="#16171d" stroke-width="6" stroke-linecap="round"/>
  ${head(u, s1)}
  <g fill="#5b4334" opacity=".55">${stubble}</g>
  ${NOSE}
  <path d="M84 123 Q102 141 120 121 Q102 130 84 123 Z" fill="#5a1f1f" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/>
  <rect x="99" y="126.2" width="6" height="4.6" rx="1" fill="#fff"/>
  <path d="M55 96 L42 88 M55 99 L43 108" stroke="#17171f" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M54 94 C68 80 132 80 146 94 C148 109 135 115 123 113 C112 111 106 104 100 104 C94 104 88 111 77 113 C65 115 52 109 54 94 Z" fill="#17171f" stroke="#000" stroke-width="2"/>
  <path d="M64 90 C80 84 104 83 126 86" fill="none" stroke="#fff" stroke-width="2" opacity=".18"/>
  <ellipse cx="82" cy="97" rx="7.5" ry="5.8" fill="#fff"/>
  <ellipse cx="118" cy="97" rx="7.5" ry="5.8" fill="#fff"/>
  <circle cx="86" cy="97.5" r="3.6" fill="#24150c"/><circle cx="122" cy="97.5" r="3.6" fill="#24150c"/>
  <circle cx="87.2" cy="96.3" r="1.2" fill="#fff"/><circle cx="123.2" cy="96.3" r="1.2" fill="#fff"/>
  <path d="M72 86 Q82 80 92 85" fill="none" stroke="#2a1a10" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M108 84 Q118 76 128 81" fill="none" stroke="#2a1a10" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M56 70 C54 32 146 32 144 70 Z" fill="url(#${u}h)" stroke="${OUT}" stroke-width="3"/>
  <path d="M70 52 C84 44 112 42 128 48" fill="none" stroke="#fff" stroke-width="2" opacity=".15"/>
  <rect x="52" y="62" width="96" height="16" rx="7" fill="#2a2f42" stroke="${OUT}" stroke-width="3"/>
  <path d="${ribs}" stroke="#1b1f2c" stroke-width="2"/>
  <circle cx="100" cy="32" r="9" fill="#e0403a" stroke="${OUT}" stroke-width="2.5"/>
  <circle cx="97" cy="29" r="2.6" fill="#fff" opacity=".45"/>`;
}

const ROLE_DRAW = { badshah, wazir, sipahi, chor };

// crop: 'full' (whole bust) or 'head' (for chits and small cards)
export function roleArt(role, crop = 'full', cls = '') {
  const u = uid(role[0]);
  const vb = crop === 'head' ? '30 0 140 160' : '0 0 200 212';
  return svg(vb, ROLE_DRAW[role](u), `role-art ${cls}`);
}

export function roleIcon(role) {
  const i = {
    badshah: `<path d="M3 18 L2 7 L7.5 11 L12 4 L16.5 11 L22 7 L21 18 Z" fill="#ffd23f" stroke="#a86a00" stroke-width="1.5" stroke-linejoin="round"/><rect x="3" y="17.5" width="18" height="3.5" rx="1" fill="#f0a818" stroke="#a86a00" stroke-width="1.2"/><circle cx="12" cy="13.5" r="1.9" fill="#e0193a"/>`,
    wazir: `<rect x="5" y="3.5" width="14" height="17" rx="2" fill="#fff3d6" stroke="#8a6a3a" stroke-width="1.5"/><path d="M8 8.5h8M8 11.5h8M8 14.5h5" stroke="#8a6a3a" stroke-width="1.4" stroke-linecap="round"/><circle cx="16.5" cy="17.5" r="3.2" fill="#d63031" stroke="#8a1c1c" stroke-width="1"/>`,
    sipahi: `<path d="M12 2 L20 5 V11 C20 16.5 16.5 20.5 12 22 C7.5 20.5 4 16.5 4 11 V5 Z" fill="#2f6fe0" stroke="#163a80" stroke-width="1.5"/><path d="M12 7 l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#ffd23f"/>`,
    chor: `<path d="M2 9 C5 6 19 6 22 9 C22.5 13 20 15 17 14.5 C14.5 14 13.5 12.5 12 12.5 C10.5 12.5 9.5 14 7 14.5 C4 15 1.5 13 2 9 Z" fill="#1b1b22"/><ellipse cx="7.5" cy="10.3" rx="2.3" ry="1.7" fill="#fff"/><ellipse cx="16.5" cy="10.3" rx="2.3" ry="1.7" fill="#fff"/>`,
    suspect: `<circle cx="12" cy="12" r="10" fill="#ff3b55" stroke="#9a1028" stroke-width="1.5"/><text x="12" y="17" text-anchor="middle" font-size="15" font-weight="800" fill="#fff" font-family="sans-serif">?</text>`,
  }[role];
  return svg('0 0 24 24', i, 'role-icon');
}

// ---------- Player avatars ----------

export const AVATARS = [
  { g: 'm', skin: 1, hair: 'short', hc: '#1d1410', shirt: '#2f80ed', bg: '#5fb0ff' },
  { g: 'm', skin: 0, hair: 'spiky', hc: '#20140e', shirt: '#e74c3c', bg: '#ff9a6b' },
  { g: 'm', skin: 2, hair: 'side', hc: '#5a3618', shirt: '#27ae60', bg: '#6fe39f', glasses: 1 },
  { g: 'm', skin: 3, hair: 'short', hc: '#120c08', shirt: '#8e44ad', bg: '#bb8cff', facial: 'beard' },
  { g: 'm', skin: 1, hair: 'cap', hc: '#20140e', cap: '#e53935', shirt: '#222831', bg: '#ffd166', facial: 'stubble' },
  { g: 'm', skin: 2, hair: 'bald', hc: '#8a8a8a', shirt: '#8d1b3d', bg: '#ff8fb1', facial: 'beard' },
  { g: 'm', skin: 0, hair: 'side', hc: '#120c08', shirt: '#1f3a93', bg: '#86e3ff', facial: 'mustache' },
  { g: 'm', skin: 3, hair: 'spiky', hc: '#3a2414', shirt: '#f39c12', bg: '#a6e86b', glasses: 1 },
  { g: 'f', skin: 0, hair: 'long', hc: '#1a120d', shirt: '#ff5fa2', bg: '#ffa8d9' },
  { g: 'f', skin: 1, hair: 'hijab', hc: '#1a120d', scarf: '#9c1d4a', shirt: '#f5e6c8', bg: '#ffd27a' },
  { g: 'f', skin: 2, hair: 'bun', hc: '#4a2c16', shirt: '#16a085', bg: '#7debd2' },
  { g: 'f', skin: 1, hair: 'long', hc: '#5a3618', shirt: '#f1c40f', bg: '#9dbcff', glasses: 1 },
  { g: 'f', skin: 0, hair: 'hijab', hc: '#1a120d', scarf: '#24346e', shirt: '#ffffff', bg: '#ffab8f' },
  { g: 'f', skin: 3, hair: 'long', hc: '#120c08', shirt: '#7d3cff', bg: '#ffd8b0' },
  { g: 'f', skin: 2, hair: 'hijab', hc: '#1a120d', scarf: '#138a5e', shirt: '#ffcfb0', bg: '#cdb3ff' },
  { g: 'f', skin: 0, hair: 'bun', hc: '#120c08', shirt: '#e53935', bg: '#8fdcff' },
];
const SKINS = [['#fbdcc0', '#e7b48f'], ['#f2c497', '#d39a6a'], ['#dca06d', '#b5743f'], ['#a96d44', '#7d4a28']];

export function avatarSvg(idx, cls = '') {
  const a = AVATARS[idx % AVATARS.length];
  const u = uid('v');
  const [s0, s1] = SKINS[a.skin];
  const hc = a.hc;
  let back = '', front = '', face = '';
  const hijab = a.hair === 'hijab';
  if (a.hair === 'long') back = `<path d="M26 50 C22 22 40 15 50 15 C60 15 78 22 74 50 L78 80 C70 87 30 87 22 80 Z" fill="${hc}"/>`;
  if (a.hair === 'bun') back = `<circle cx="50" cy="17" r="9.5" fill="${hc}"/>`;
  const shoulders = `<path d="M13 100 C15 80 31 71 50 71 C69 71 85 80 87 100 Z" fill="${a.shirt}"/>
    <path d="M42 72 L50 82 L58 72" fill="none" stroke="rgba(0,0,0,.22)" stroke-width="2.2"/>`;
  const neck = `<path d="M43 60 L43 74 Q50 79 57 74 L57 60 Z" fill="${s1}"/>`;
  if (hijab) {
    back += `<path d="M21 54 C19 26 35 13 50 13 C65 13 81 26 79 54 C81 70 77 80 71 88 L29 88 C23 80 19 70 21 54 Z" fill="${a.scarf}"/>`;
  }
  const ears = hijab ? '' : `<ellipse cx="30" cy="48" rx="4" ry="5.5" fill="${s1}"/><ellipse cx="70" cy="48" rx="4" ry="5.5" fill="${s1}"/>`;
  const headE = hijab
    ? `<ellipse cx="50" cy="48" rx="18" ry="20.5" fill="url(#${u}s)"/>`
    : `<ellipse cx="50" cy="46" rx="20" ry="22.5" fill="url(#${u}s)"/>`;
  const ey = hijab ? 49 : 47;
  face = `
    <circle cx="38" cy="${ey + 8}" r="3.6" fill="#ff7a7a" opacity=".3"/><circle cx="62" cy="${ey + 8}" r="3.6" fill="#ff7a7a" opacity=".3"/>
    <ellipse cx="42" cy="${ey}" rx="2.7" ry="3.3" fill="#23150c"/><ellipse cx="58" cy="${ey}" rx="2.7" ry="3.3" fill="#23150c"/>
    <circle cx="43" cy="${ey - 1.2}" r="1" fill="#fff"/><circle cx="59" cy="${ey - 1.2}" r="1" fill="#fff"/>
    <path d="M37 ${ey - 7} Q42 ${ey - 10} 47 ${ey - 8}" fill="none" stroke="${a.hair === 'bald' ? '#555' : hc}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M53 ${ey - 8} Q58 ${ey - 10} 63 ${ey - 7}" fill="none" stroke="${a.hair === 'bald' ? '#555' : hc}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M50 ${ey + 2} Q48 ${ey + 7} 51 ${ey + 8}" fill="none" stroke="${s1}" stroke-width="1.8" stroke-linecap="round" filter="brightness(.8)"/>
    ${a.g === 'f'
      ? `<path d="M45 ${ey + 12} Q50 ${ey + 16.5} 55 ${ey + 12} Q50 ${ey + 13.5} 45 ${ey + 12} Z" fill="#d6455d" stroke="#a52a3f" stroke-width="1"/>`
      : `<path d="M44 ${ey + 12} Q50 ${ey + 16} 56 ${ey + 12}" fill="none" stroke="#7a3a2a" stroke-width="2" stroke-linecap="round"/>`}`;
  if (a.g === 'f' && !hijab) face += `<path d="M38.5 ${ey - 3} l-2 -1.6 M61.5 ${ey - 3} l2 -1.6" stroke="#23150c" stroke-width="1.2" stroke-linecap="round"/>`;
  const H = {
    short: `<path d="M29 46 C27 25 40 19 50 19 C62 19 73 25 71 46 C69 36 62 30 50 30 C40 30 32 36 29 46 Z" fill="${hc}"/>`,
    spiky: `<path d="M29 45 L30 28 L37 31 L40 19 L46 27 L52 16 L56 26 L63 20 L64 30 L71 28 L71 45 C67 35 60 30 50 30 C40 30 33 35 29 45 Z" fill="${hc}"/>`,
    side: `<path d="M28 47 C25 24 44 15 59 20 C71 24 75 34 72 47 C70 38 66 33 58 32 C48 31 40 35 34 40 C31 42 29 44 28 47 Z" fill="${hc}"/>`,
    long: `<path d="M29 46 C28 26 40 20 50 20 C62 20 72 26 71 46 C64 34 56 30 47 31 C40 33 34 38 29 46 Z" fill="${hc}"/>`,
    bun: `<path d="M29 46 C28 27 40 21 50 21 C61 21 72 27 71 46 C67 35 60 31 50 31 C40 31 33 35 29 46 Z" fill="${hc}"/>`,
    cap: `<path d="M29 41 C29 21 71 21 71 41 Z" fill="${a.cap}"/><path d="M27 41 C42 36 70 36 82 43 C70 46 42 45 27 43 Z" fill="${a.cap}" filter="brightness(.8)"/><circle cx="50" cy="23" r="2" fill="${a.cap}" filter="brightness(.7)"/><path d="M30 41 L30 50 M70 41 L70 50" stroke="${hc}" stroke-width="3"/>`,
    bald: `<path d="M34 34 Q42 28 50 28" fill="none" stroke="#fff" stroke-width="2.5" opacity=".25" stroke-linecap="round"/>`,
    hijab: `<ellipse cx="50" cy="48" rx="19.5" ry="22" fill="none" stroke="${a.scarf}" stroke-width="3.5" filter="brightness(.8)"/><path d="M33 34 C40 28 60 28 67 34" fill="none" stroke="#fff" stroke-width="1.6" opacity=".25"/>`,
  };
  front = H[a.hair] || '';
  let facial = '';
  if (a.facial === 'beard') facial = `<path d="M30 48 C30 66 40 72 50 72 C60 72 70 66 70 48 C67 60 60 64 50 64 C40 64 33 60 30 48 Z" fill="${hc}"/><path d="M43 57 C46 55 49 56 50 57 C51 56 54 55 57 57 C55 59 52 59 50 58 C48 59 45 59 43 57 Z" fill="${hc}"/>`;
  if (a.facial === 'mustache') facial = `<path d="M42.5 57 C46 54.5 49 55.5 50 57 C51 55.5 54 54.5 57.5 57 C55 59.5 52 59 50 58 C48 59 45 59.5 42.5 57 Z" fill="${hc}"/>`;
  if (a.facial === 'stubble') facial = `<path d="M31 50 C32 64 40 69 50 69 C60 69 68 64 69 50 C66 60 60 63 50 63 C40 63 34 60 31 50 Z" fill="${hc}" opacity=".28"/>`;
  const glasses = a.glasses ? `<g fill="rgba(255,255,255,.18)" stroke="#1d1d1d" stroke-width="1.8"><circle cx="42" cy="${ey}" r="5.6"/><circle cx="58" cy="${ey}" r="5.6"/></g><path d="M47.6 ${ey} L52.4 ${ey}" stroke="#1d1d1d" stroke-width="1.8"/>` : '';
  return svg('0 0 100 100', `
    <defs>${skinDefs(u, s0, s1)}<radialGradient id="${u}b" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <circle cx="50" cy="50" r="50" fill="${a.bg}"/><circle cx="50" cy="50" r="50" fill="url(#${u}b)"/>
    ${back}${neck}${shoulders}${hijab ? `<path d="M24 66 C30 84 70 84 76 66 C72 80 28 80 24 66 Z" fill="${a.scarf}"/>` : ''}
    ${ears}${headE}${face}${facial}${glasses}${front}`, `avatar ${cls}`);
}

// ---------- Board pieces ----------

export function carpet() {
  const u = uid('t');
  let dots = '', scallop = '', diamonds = '';
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    dots += `<circle cx="${(150 + Math.cos(a) * 132).toFixed(1)}" cy="${(150 + Math.sin(a) * 132).toFixed(1)}" r="2.7"/>`;
  }
  const N = 24;
  let d = '';
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
    const p = (r, a) => `${(150 + Math.cos(a) * r).toFixed(1)} ${(150 + Math.sin(a) * r).toFixed(1)}`;
    d += `${i ? '' : `M${p(122, a0)} `}Q${p(104, am)} ${p(122, a1)} `;
  }
  scallop = `<path d="${d}" fill="none" stroke="url(#${u}g)" stroke-width="2.2"/>`;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 360;
    diamonds += `<path d="M150 58 l5 8 -5 8 -5 -8 z" transform="rotate(${a} 150 150)"/>`;
  }
  let star = '';
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 30 : 48, a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    star += `${i ? 'L' : 'M'}${(150 + Math.cos(a) * r).toFixed(1)} ${(150 + Math.sin(a) * r).toFixed(1)} `;
  }
  let petals = '';
  for (let i = 0; i < 8; i++) petals += `<ellipse cx="150" cy="88" rx="7" ry="13" transform="rotate(${i * 45 + 22.5} 150 150)"/>`;
  return svg('0 0 300 300', `
    <defs>${goldDefs(u)}
      <radialGradient id="${u}r" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#c22748"/><stop offset=".7" stop-color="#8e1532"/><stop offset="1" stop-color="#5e0a20"/></radialGradient>
      <radialGradient id="${u}i" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#b01f40"/><stop offset="1" stop-color="#7a1029"/></radialGradient>
      <linearGradient id="${u}o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe680"/><stop offset=".5" stop-color="#d79a14"/><stop offset="1" stop-color="#8a5a00"/></linearGradient>
    </defs>
    <circle cx="150" cy="150" r="148" fill="url(#${u}o)"/>
    <circle cx="150" cy="150" r="141" fill="url(#${u}r)" stroke="#4a0716" stroke-width="2"/>
    <g fill="url(#${u}g)">${dots}</g>
    <circle cx="150" cy="150" r="124" fill="none" stroke="url(#${u}g)" stroke-width="2"/>
    ${scallop}
    <circle cx="150" cy="150" r="100" fill="url(#${u}i)" stroke="url(#${u}g)" stroke-width="1.6"/>
    <g fill="#f5c542" opacity=".55">${diamonds}</g>
    <g fill="#5e0a20" stroke="#f5c542" stroke-width="1.4" opacity=".9">${petals}</g>
    <path d="${star}Z" fill="#6d0f24" stroke="url(#${u}g)" stroke-width="2.4"/>
    <circle cx="150" cy="150" r="17" fill="url(#${u}g)"/>
    <circle cx="150" cy="150" r="8" fill="#b01f40"/>`, 'carpet');
}

export function handcuffs() {
  return svg('0 0 64 40', `
    <g fill="none" stroke-linecap="round">
      <circle cx="15" cy="22" r="10" stroke="#59606b" stroke-width="7"/>
      <circle cx="49" cy="22" r="10" stroke="#59606b" stroke-width="7"/>
      <circle cx="15" cy="22" r="10" stroke="#d9dee6" stroke-width="4"/>
      <circle cx="49" cy="22" r="10" stroke="#d9dee6" stroke-width="4"/>
      <path d="M25 18 h4 M35 18 h4" stroke="#59606b" stroke-width="5"/>
      <ellipse cx="32" cy="18" rx="3.5" ry="2.6" stroke="#d9dee6" stroke-width="2.4"/>
      <path d="M9 15 Q13 12 17 13 M43 15 Q47 12 51 13" stroke="#fff" stroke-width="1.6"/>
    </g>`, 'cuffs-svg');
}

export function logoCrown() {
  const u = uid('l');
  return svg('0 0 120 70', `
    <defs>${goldDefs(u)}</defs>
    <path d="M22 40 C22 18 98 18 98 40 Z" fill="#b0102b"/>
    <path d="M18 58 L10 18 L36 36 L60 6 L84 36 L110 18 L102 58 Z" fill="url(#${u}g)" stroke="#6b3d00" stroke-width="3.5" stroke-linejoin="round"/>
    <rect x="16" y="52" width="88" height="14" rx="4" fill="url(#${u}g)" stroke="#6b3d00" stroke-width="3.5"/>
    <circle cx="10" cy="18" r="5" fill="#fff3b0" stroke="#6b3d00" stroke-width="2.5"/>
    <circle cx="110" cy="18" r="5" fill="#fff3b0" stroke="#6b3d00" stroke-width="2.5"/>
    <circle cx="60" cy="6" r="5.5" fill="#fff3b0" stroke="#6b3d00" stroke-width="2.5"/>
    <ellipse cx="60" cy="59" rx="7" ry="5" fill="#e0193a" stroke="#7a0010" stroke-width="1.5"/>
    <circle cx="38" cy="59" r="3.8" fill="#19b36b"/><circle cx="82" cy="59" r="3.8" fill="#19b36b"/>
    <path d="M60 26 L66 34 L60 42 L54 34 Z" fill="#3a8bff" stroke="#123f8a" stroke-width="1.5"/>`, 'logo-crown');
}

// ---------- Table scenes for the lobby ----------

export function tableArt(kind) {
  const u = uid('s');
  const scenes = {
    village: `
      <ellipse cx="50" cy="86" rx="44" ry="9" fill="#000" opacity=".18"/>
      <rect x="68" y="44" width="7" height="40" rx="2" fill="#7a4a24"/>
      <circle cx="72" cy="38" r="17" fill="#2fbf5a"/><circle cx="62" cy="44" r="11" fill="#27a64e"/><circle cx="82" cy="45" r="10" fill="#38cc66"/>
      <rect x="18" y="52" width="40" height="32" rx="3" fill="#d79a5a" stroke="#7a4a24" stroke-width="2.5"/>
      <rect x="32" y="64" width="12" height="20" rx="2" fill="#7a4a24"/>
      <path d="M12 54 L38 30 L64 54 Z" fill="#f2c94c" stroke="#a87a1a" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M24 46 L38 34 M32 50 L44 38 M44 50 L52 44" stroke="#c9a038" stroke-width="2"/>`,
    bazaar: `
      <ellipse cx="50" cy="86" rx="44" ry="9" fill="#000" opacity=".18"/>
      <rect x="16" y="40" width="5" height="44" fill="#7a4a24"/><rect x="79" y="40" width="5" height="44" fill="#7a4a24"/>
      <rect x="14" y="60" width="72" height="24" rx="3" fill="#c98a4a" stroke="#7a4a24" stroke-width="2.5"/>
      <path d="M10 28 L90 28 L86 44 L14 44 Z" fill="#fff"/>
      <path d="M10 28 L22 28 L20 44 L14 44 Z M34 28 L46 28 L44 44 L36 44 Z M58 28 L70 28 L68 44 L60 44 Z M82 28 L90 28 L86 44 L84 44 Z" fill="#e74c3c"/>
      <path d="M14 44 Q20 50 26 44 Q32 50 38 44 Q44 50 50 44 Q56 50 62 44 Q68 50 74 44 Q80 50 86 44" fill="#e74c3c" stroke="#a8261a" stroke-width="1.5"/>
      <circle cx="28" cy="57" r="6" fill="#ff7a1a"/><circle cx="40" cy="57" r="6" fill="#ffd23f"/><circle cx="52" cy="57" r="6" fill="#e0193a"/><circle cx="64" cy="57" r="6" fill="#7ed957"/><circle cx="74" cy="57" r="5" fill="#ff7a1a"/>`,
    court: `
      <defs>${goldDefs(u)}</defs>
      <ellipse cx="50" cy="88" rx="44" ry="8" fill="#000" opacity=".18"/>
      <rect x="12" y="38" width="9" height="48" fill="#f7efe0" stroke="#b8a27a" stroke-width="2"/><path d="M10 38 Q16.5 26 23 38 Z" fill="url(#${u}g)"/>
      <rect x="79" y="38" width="9" height="48" fill="#f7efe0" stroke="#b8a27a" stroke-width="2"/><path d="M77 38 Q83.5 26 90 38 Z" fill="url(#${u}g)"/>
      <rect x="24" y="52" width="52" height="34" fill="#fffaf0" stroke="#b8a27a" stroke-width="2"/>
      <path d="M30 52 C30 30 50 18 50 12 C50 18 70 30 70 52 Z" fill="url(#${u}g)" stroke="#a86a00" stroke-width="2"/>
      <path d="M42 86 L42 70 Q50 60 58 70 L58 86 Z" fill="#7a3fd6"/>
      <circle cx="50" cy="11" r="2.5" fill="#ffd23f"/>`,
    darbar: `
      <defs>${goldDefs(u)}</defs>
      <ellipse cx="50" cy="88" rx="40" ry="8" fill="#000" opacity=".2"/>
      <path d="M24 86 L24 30 C24 14 76 14 76 30 L76 86 Z" fill="url(#${u}g)" stroke="#8a5600" stroke-width="2.5"/>
      <path d="M32 62 L32 34 C32 24 68 24 68 34 L68 62 Z" fill="#b0102b" stroke="#6e0d22" stroke-width="2"/>
      <rect x="18" y="60" width="64" height="12" rx="5" fill="#d0304f" stroke="#6e0d22" stroke-width="2"/>
      <rect x="22" y="72" width="8" height="15" fill="url(#${u}g)" stroke="#8a5600" stroke-width="1.5"/><rect x="70" y="72" width="8" height="15" fill="url(#${u}g)" stroke="#8a5600" stroke-width="1.5"/>
      <path d="M40 22 L38 10 L45 15 L50 6 L55 15 L62 10 L60 22 Z" fill="url(#${u}g)" stroke="#8a5600" stroke-width="1.5"/>
      <circle cx="50" cy="44" r="5" fill="#ffd23f" stroke="#8a5600" stroke-width="1.5"/>`,
  };
  return svg('0 0 100 100', scenes[kind], 'scene');
}

// ---------- Daily spin wheel ----------

export function wheelSvg(segments) {
  const u = uid('w');
  const N = segments.length, R = 140, C = 150;
  let s = '';
  segments.forEach((seg, i) => {
    const a0 = (i / N) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 1) / N) * Math.PI * 2 - Math.PI / 2;
    const x0 = C + Math.cos(a0) * R, y0 = C + Math.sin(a0) * R, x1 = C + Math.cos(a1) * R, y1 = C + Math.sin(a1) * R;
    s += `<path d="M${C} ${C} L${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z" fill="${seg.color}" stroke="#fff6d0" stroke-width="2"/>`;
    const am = ((i + 0.5) / N) * 360;
    s += `<g transform="rotate(${am} ${C} ${C})">
      <text x="${C}" y="${C - R + 40}" text-anchor="middle" font-family="'Baloo 2', sans-serif" font-weight="800" font-size="${seg.amount >= 1000 ? 22 : 24}" fill="#fff" stroke="rgba(0,0,0,.35)" stroke-width="3" paint-order="stroke">${seg.amount >= 1000 ? (seg.amount / 1000) + 'K' : seg.amount}</text>
      <circle cx="${C}" cy="${C - R + 62}" r="9" fill="url(#${u}g)" stroke="#a86a00" stroke-width="2"/>
      <text x="${C}" y="${C - R + 66.5}" text-anchor="middle" font-size="11" font-weight="800" fill="#a86a00" font-family="sans-serif">★</text>
    </g>`;
  });
  let bulbs = '';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    bulbs += `<circle class="bulb ${i % 2 ? 'b2' : 'b1'}" cx="${(C + Math.cos(a) * 146).toFixed(1)}" cy="${(C + Math.sin(a) * 146).toFixed(1)}" r="4"/>`;
  }
  return svg('0 0 300 300', `
    <defs>${goldDefs(u)}</defs>
    <circle cx="${C}" cy="${C}" r="150" fill="url(#${u}g)" stroke="#8a5600" stroke-width="2"/>
    <circle cx="${C}" cy="${C}" r="${R + 2}" fill="#5a1aa0"/>
    ${s}
    ${bulbs}`, 'wheel');
}
