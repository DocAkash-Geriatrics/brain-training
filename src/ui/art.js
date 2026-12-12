/* Original flat illustrations (64×64), drawn for this project so pictures look the same on every device
   instead of depending on emoji fonts (Section 12). Adult, plain style. */
const S = '#2B3A40';                      // outline
const sw = 'stroke="' + S + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
const P = {
  apple: `<path d="M32 20c-8-6-20-2-20 12 0 12 9 22 15 22 3 0 3-1 5-1s2 1 5 1c6 0 15-10 15-22 0-14-12-18-20-12z" fill="#D9473B" ${sw}/><path d="M32 20c0-5 2-9 6-11" fill="none" ${sw}/><path d="M34 15c4-4 9-3 10-1-3 3-7 3-10 1z" fill="#5E9E48" ${sw}/>`,
  banana: `<path d="M12 18c2 22 22 34 42 26-2 4-8 8-16 8C22 52 10 38 9 20z" fill="#F2C94C" ${sw}/><path d="M12 18l-3-6 5 2" fill="#8A6D2B" ${sw}/>`,
  mango: `<path d="M20 14c14-6 34 6 30 26-3 14-20 18-30 10C8 41 8 19 20 14z" fill="#F5A623" ${sw}/><path d="M24 14c0-4 2-6 5-7" fill="none" ${sw}/><path d="M27 10c6-4 12-2 13 1-5 3-9 2-13-1z" fill="#5E9E48" ${sw}/>`,
  orange: `<circle cx="32" cy="35" r="18" fill="#F39237" ${sw}/><path d="M32 17c2-4 6-6 10-5-2 4-6 6-10 5z" fill="#5E9E48" ${sw}/>`,
  grapes: `<g fill="#7D5BA6" ${sw}><circle cx="26" cy="24" r="6"/><circle cx="38" cy="24" r="6"/><circle cx="32" cy="33" r="6"/><circle cx="20" cy="33" r="6"/><circle cx="44" cy="33" r="6"/><circle cx="26" cy="42" r="6"/><circle cx="38" cy="42" r="6"/><circle cx="32" cy="51" r="6"/></g><path d="M32 18V9" ${sw}/>`,
  lemon: `<ellipse cx="32" cy="34" rx="20" ry="14" fill="#F4E04D" ${sw}/><path d="M12 34l-4-2M52 34l4-2" ${sw}/>`,
  tomato: `<circle cx="32" cy="36" r="18" fill="#E2483D" ${sw}/><path d="M24 20l8 5 8-5-4 8h-8z" fill="#5E9E48" ${sw}/>`,
  potato: `<path d="M14 30c0-10 12-16 24-14s14 10 12 20-14 14-24 12-12-8-12-18z" fill="#C9A26B" ${sw}/><g fill="${S}"><circle cx="26" cy="28" r="1.6"/><circle cx="38" cy="34" r="1.6"/><circle cx="30" cy="42" r="1.6"/></g>`,
  onion: `<path d="M32 12c4 8 18 14 16 28-1 8-8 14-16 14s-15-6-16-14c-2-14 12-20 16-28z" fill="#B85C8C" ${sw}/><path d="M32 22c-6 8-8 20-4 30M32 22c6 8 8 20 4 30" fill="none" ${sw}/>`,
  carrot: `<path d="M18 26l26-6c4 2 4 6 2 8L20 50c-4 2-8-2-6-6z" fill="#F08A24" ${sw}/><path d="M44 20c2-6 8-8 12-6M46 22c6-2 10 0 12 4" fill="none" stroke="#5E9E48" stroke-width="3" stroke-linecap="round"/>`,
  chilli: `<path d="M18 16c0 20 10 34 32 38-14-10-20-22-24-36z" fill="#3E9A4A" ${sw}/><path d="M18 16c-2-4 0-8 4-8" fill="none" ${sw}/>`,
  cucumber: `<rect x="10" y="24" width="44" height="16" rx="8" fill="#5E9E48" ${sw}/><g fill="#CFE3B9"><circle cx="20" cy="30" r="1.5"/><circle cx="30" cy="34" r="1.5"/><circle cx="40" cy="30" r="1.5"/></g>`,
  key: `<circle cx="20" cy="32" r="10" fill="#E2B64A" ${sw}/><circle cx="20" cy="32" r="4" fill="#fff" ${sw}/><path d="M30 32h24v8M46 32v6" fill="none" ${sw}/>`,
  spectacles: `<circle cx="20" cy="34" r="10" fill="#DDEFF2" ${sw}/><circle cx="44" cy="34" r="10" fill="#DDEFF2" ${sw}/><path d="M30 33c1-2 3-2 4 0M10 32L6 24M54 32l4-8" fill="none" ${sw}/>`,
  phone: `<rect x="20" y="8" width="24" height="48" rx="5" fill="#3D4E57" ${sw}/><rect x="23" y="14" width="18" height="32" fill="#9FD0D6"/><circle cx="32" cy="51" r="2" fill="#fff"/>`,
  umbrella: `<path d="M8 32C10 18 20 12 32 12s22 6 24 20c-4-3-8-3-12 0-4-3-8-3-12 0-4-3-8-3-12 0-4-3-8-3-12 0z" fill="#2F7FB5" ${sw}/><path d="M32 12V50c0 4-6 4-6 0" fill="none" ${sw}/>`,
  watch: `<rect x="24" y="6" width="16" height="12" fill="#8A6D4B" ${sw}/><rect x="24" y="46" width="16" height="12" fill="#8A6D4B" ${sw}/><circle cx="32" cy="32" r="15" fill="#F7F3E8" ${sw}/><path d="M32 24v8l6 4" fill="none" ${sw}/>`,
  purse: `<path d="M12 26h40l-4 26H16z" fill="#B5543B" ${sw}/><path d="M22 26c0-10 20-10 20 0" fill="none" ${sw}/><rect x="28" y="32" width="8" height="5" fill="#E2B64A" ${sw}/>`,
  cup: `<path d="M16 22h28l-3 26c0 4-22 4-22 0z" fill="#F4F1EA" ${sw}/><path d="M44 28c8 0 8 12-2 12" fill="none" ${sw}/><path d="M24 12c-2 3 2 5 0 8M32 10c-2 3 2 5 0 8" fill="none" stroke="#9AA" stroke-width="2"/>`,
  kettle: `<path d="M16 54h32c2-14-2-26-16-26S14 40 16 54z" fill="#9EB3BC" ${sw}/><path d="M16 38l-8-8M26 28c0-6 12-6 12 0" fill="none" ${sw}/><path d="M48 34c8 0 8 14 0 16" fill="none" ${sw}/>`,
  glass: `<path d="M20 12h24l-4 42H24z" fill="#E3F2F5" ${sw}/><path d="M22 30h20l-2 24H24z" fill="#9FD0D6"/>`,
  plate: `<ellipse cx="32" cy="34" rx="26" ry="16" fill="#F4F1EA" ${sw}/><ellipse cx="32" cy="34" rx="16" ry="9" fill="none" ${sw}/>`,
  spoon: `<ellipse cx="22" cy="20" rx="9" ry="12" transform="rotate(-35 22 20)" fill="#C8D0D4" ${sw}/><path d="M28 28l22 26" fill="none" stroke="${S}" stroke-width="5" stroke-linecap="round"/>`,
  bucket: `<path d="M14 22h36l-5 32H19z" fill="#3E8FC4" ${sw}/><path d="M14 22c0-14 36-14 36 0" fill="none" ${sw}/>`,
  chair: `<path d="M20 8v48M44 8v48M20 32h24M20 12h24M20 20h24" fill="none" ${sw}/><rect x="16" y="30" width="32" height="6" fill="#A0703F" ${sw}/>`,
  bed: `<rect x="6" y="30" width="52" height="14" fill="#C98F5A" ${sw}/><rect x="10" y="22" width="16" height="10" rx="3" fill="#F4F1EA" ${sw}/><path d="M6 44v8M58 44v8M6 30V18" fill="none" ${sw}/>`,
  diya: `<path d="M10 40c4 10 40 10 44 0z" fill="#C9763C" ${sw}/><path d="M32 38c-6-6-2-14 0-20 2 6 6 14 0 20z" fill="#F5B83D" ${sw}/>`,
  clock: `<circle cx="32" cy="32" r="22" fill="#F7F3E8" ${sw}/><path d="M32 18v14l10 6" fill="none" ${sw}/>`,
  book: `<path d="M8 14h20c3 0 4 2 4 4v34c0-2-1-4-4-4H8zM56 14H36c-3 0-4 2-4 4v34c0-2 1-4 4-4h20z" fill="#3E7D6E" ${sw}/>`,
  envelope: `<rect x="8" y="16" width="48" height="32" rx="3" fill="#F4F1EA" ${sw}/><path d="M8 18l24 18 24-18" fill="none" ${sw}/>`,
  bag: `<rect x="12" y="22" width="40" height="32" rx="4" fill="#6B8F3C" ${sw}/><path d="M24 22v-6c0-6 16-6 16 0v6" fill="none" ${sw}/>`,
  door: `<rect x="16" y="6" width="32" height="52" fill="#9C6B3E" ${sw}/><circle cx="41" cy="34" r="2.5" fill="#E2B64A" ${sw}/>`,
  bell: `<path d="M18 44c4-4 4-10 4-16 0-6 4-10 10-10s10 4 10 10c0 6 0 12 4 16z" fill="#E2B64A" ${sw}/><circle cx="32" cy="50" r="4" fill="#E2B64A" ${sw}/><path d="M32 12v6" ${sw}/>`,
  comb: `<rect x="8" y="22" width="48" height="10" rx="3" fill="#C25B7A" ${sw}/><path d="M14 32v14M20 32v14M26 32v14M32 32v14M38 32v14M44 32v14M50 32v14" ${sw}/>`,
  toothbrush: `<path d="M10 48l36-28" stroke="${S}" stroke-width="6" stroke-linecap="round"/><path d="M42 12h14v10H42z" fill="#2F7FB5" ${sw}/><path d="M44 12V6M48 12V6M52 12V6" ${sw}/>`,
  slipper: `<path d="M12 46c0-14 8-26 18-26s14 10 14 18 8 8 10 12c0 4-40 4-42-4z" fill="#4F7BB0" ${sw}/>`,
  scissors: `<circle cx="18" cy="46" r="7" fill="none" ${sw}/><circle cx="34" cy="50" r="7" fill="none" ${sw}/><path d="M22 41L48 10M30 45L40 12" fill="none" ${sw}/>`,
  broom: `<path d="M44 6L28 34" stroke="#8A6D4B" stroke-width="5" stroke-linecap="round"/><path d="M28 34l-14 18 12 6 10-18z" fill="#E1C16E" ${sw}/>`,
  cow: `<ellipse cx="30" cy="36" rx="18" ry="12" fill="#F4F1EA" ${sw}/><circle cx="50" cy="28" r="7" fill="#F4F1EA" ${sw}/><path d="M16 46v10M24 46v10M36 46v10M42 46v10M46 22l-2-5M54 22l2-5" fill="none" ${sw}/><circle cx="26" cy="32" r="4" fill="${S}"/>`,
  dog: `<ellipse cx="28" cy="38" rx="16" ry="10" fill="#C98F5A" ${sw}/><circle cx="46" cy="26" r="8" fill="#C98F5A" ${sw}/><path d="M42 20l-2-8 6 4M16 46v10M38 46v10M12 34l-6-6" fill="none" ${sw}/>`,
  cat: `<ellipse cx="28" cy="42" rx="14" ry="10" fill="#9AA5AB" ${sw}/><circle cx="44" cy="28" r="9" fill="#9AA5AB" ${sw}/><path d="M37 22l1-9 5 6M51 22l-1-9-5 6M14 40c-6-2-8-10-4-14" fill="none" ${sw}/>`,
  bird: `<path d="M12 36c4-12 20-18 32-10l10-4-6 8c2 12-10 20-22 16-6-2-12-4-14-10z" fill="#4FA3C7" ${sw}/><circle cx="44" cy="28" r="1.8" fill="${S}"/><path d="M24 32c6-2 12 2 14 8" fill="none" ${sw}/>`,
  fish: `<path d="M8 32c10-12 30-14 40 0-10 14-30 12-40 0z" fill="#F0A35E" ${sw}/><path d="M48 32l10-10v20z" fill="#F0A35E" ${sw}/><circle cx="18" cy="30" r="2" fill="${S}"/>`,
  tree: `<rect x="28" y="38" width="8" height="18" fill="#8A6D4B" ${sw}/><circle cx="32" cy="26" r="16" fill="#5E9E48" ${sw}/>`,
  house: `<path d="M10 30L32 12l22 18" fill="none" ${sw}/><rect x="16" y="28" width="32" height="26" fill="#F2D3A5" ${sw}/><rect x="28" y="38" width="8" height="16" fill="#9C6B3E" ${sw}/>`,
  sun: `<circle cx="32" cy="32" r="11" fill="#F5B83D" ${sw}/><path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M15 49l6-6M43 21l6-6" ${sw}/>`,
  moon: `<path d="M40 10a22 22 0 1 0 14 36A18 18 0 0 1 40 10z" fill="#F2E3A0" ${sw}/>`,
  car: `<path d="M8 40l6-12c2-4 4-6 8-6h20c4 0 6 2 8 6l6 12v8H8z" fill="#D9473B" ${sw}/><circle cx="20" cy="48" r="6" fill="#3D4E57" ${sw}/><circle cx="44" cy="48" r="6" fill="#3D4E57" ${sw}/>`,
  bus: `<rect x="8" y="14" width="48" height="34" rx="5" fill="#F2B33D" ${sw}/><rect x="12" y="20" width="40" height="12" fill="#DDEFF2" ${sw}/><circle cx="20" cy="50" r="5" fill="#3D4E57" ${sw}/><circle cx="44" cy="50" r="5" fill="#3D4E57" ${sw}/>`,
  cycle: `<circle cx="16" cy="42" r="10" fill="none" ${sw}/><circle cx="48" cy="42" r="10" fill="none" ${sw}/><path d="M16 42l10-16h16l6 16M26 26l8 16 8-16M40 18h6" fill="none" ${sw}/>`,
  flower: `<path d="M32 34v22" stroke="#5E9E48" stroke-width="3"/><g fill="#E66A8D" ${sw}><circle cx="32" cy="18" r="7"/><circle cx="22" cy="26" r="7"/><circle cx="42" cy="26" r="7"/><circle cx="26" cy="36" r="7"/><circle cx="38" cy="36" r="7"/></g><circle cx="32" cy="28" r="5" fill="#F5B83D" ${sw}/>`,
  bread: `<path d="M12 30c0-12 40-12 40 0v20H12z" fill="#D9A45B" ${sw}/>`,
  milk: `<path d="M20 20l6-8h12l6 8v36H20z" fill="#F4F1EA" ${sw}/><rect x="20" y="30" width="24" height="12" fill="#3E8FC4"/>`,
  rice: `<path d="M16 22h32v32H16z" fill="#F4F1EA" ${sw}/><path d="M16 22l6-8h20l6 8" fill="#DCCFB6" ${sw}/><path d="M22 34h20M22 42h20" ${sw}/>`,
  pillbox: `<rect x="6" y="20" width="52" height="26" rx="4" fill="#E6EEF0" ${sw}/><path d="M23 20v26M41 20v26" ${sw}/>`,
  calendar: `<rect x="10" y="14" width="44" height="40" rx="4" fill="#F7F3E8" ${sw}/><path d="M10 24h44M20 10v8M44 10v8" fill="none" ${sw}/><g fill="${S}"><rect x="18" y="30" width="6" height="5"/><rect x="29" y="30" width="6" height="5"/><rect x="40" y="30" width="6" height="5"/><rect x="18" y="40" width="6" height="5"/></g>`,
  notebook: `<rect x="14" y="8" width="38" height="48" rx="3" fill="#E8C77A" ${sw}/><path d="M22 20h22M22 28h22M22 36h16M10 14h8M10 24h8M10 34h8M10 44h8" fill="none" ${sw}/>`,
  shoe: `<path d="M8 40c6 0 10-6 12-14l8 2c4 6 14 8 24 10 4 1 4 10 0 10H8z" fill="#7A4E2D" ${sw}/>`,
  tablet_a: `<circle cx="32" cy="32" r="18" fill="#FFFFFF" ${sw}/><path d="M32 18v28" ${sw}/><text x="32" y="38" font-size="14" text-anchor="middle" font-family="sans-serif" font-weight="700" fill="${S}">A</text>`,
  shirt: `<path d="M22 10l-14 8 6 10 6-3v29h24V25l6 3 6-10-14-8c-2 4-6 6-10 6s-8-2-10-6z" fill="#5C8DC9" ${sw}/>`,
  sari: `<path d="M18 8h28l6 48H12z" fill="#C94F6D" ${sw}/><path d="M18 8l34 26" fill="none" stroke="#F5B83D" stroke-width="4"/>`,
  mat: `<rect x="6" y="20" width="52" height="24" rx="3" fill="#C9A26B" ${sw}/><path d="M14 20v24M22 20v24M30 20v24M38 20v24M46 20v24" fill="none" stroke="#A07A44" stroke-width="2"/>`,
  ball: `<circle cx="32" cy="32" r="18" fill="#E2483D" ${sw}/><path d="M16 26c10 6 22 6 32 0" fill="none" ${sw}/>`
};
export const ART_NAMES = Object.keys(P);
export function art(name, { size = 64, label = null } = {}) {
  const body = P[name] || P.ball;
  const aria = label ? `role="img" aria-label="${String(label).replace(/"/g, '&quot;')}"` : 'aria-hidden="true"';
  return `<svg class="art" width="${size}" height="${size}" viewBox="0 0 64 64" ${aria}>${body}</svg>`;
}

/* Simple, respectful generated faces for the face–name exercise (fictional people). */
const SKIN = ['#F1C9A5', '#E0AC7E', '#C68A5A', '#9C6A44', '#7A5032'];
const HAIR = ['#2B2420', '#5A4632', '#9A9A9A', '#D9D9D9', '#3B2E2A'];
export function face(seed, { size = 120, label = null } = {}) {
  const r = n => { seed = (seed * 9301 + 49297) % 233280; return Math.floor(seed / 233280 * n); };
  const skin = SKIN[r(SKIN.length)], hair = HAIR[r(HAIR.length)], style = r(5), glasses = r(3) === 0, mous = r(3) === 0, bindi = style === 1 || style === 2 ? r(2) === 0 : false, beard = style === 0 && r(4) === 0;
  const hairPath = [
    `<path d="M20 34c0-16 10-22 20-22s20 6 20 22c-4-8-10-10-20-10s-16 2-20 10z" fill="${hair}"/>`,                 // short
    `<path d="M18 40c0-20 10-28 22-28s22 8 22 28c-2 10-4 18-6 22h-4c2-10 2-20-2-26-8 0-16 0-20 0-4 6-4 16-2 26h-4c-2-4-4-12-6-22z" fill="${hair}"/>`, // long
    `<path d="M20 36c0-16 10-22 20-22s20 6 20 22c-4-8-10-12-20-12s-16 4-20 12z" fill="${hair}"/><circle cx="40" cy="12" r="7" fill="${hair}"/>`, // bun
    `<path d="M22 30c2-10 10-14 18-14s16 4 18 14c-6-4-12-5-18-5s-12 1-18 5z" fill="${hair}"/>`,                       // receding
    `<path d="M16 30c2-14 12-20 24-20s22 6 24 20c-6-3-14-4-24-4s-18 1-24 4z" fill="#C8553D"/><path d="M18 30c6-2 14-3 22-3s16 1 22 3" fill="none" stroke="#9E3F2D" stroke-width="2"/>` // turban
  ][style];
  return `<svg class="face" width="${size}" height="${size}" viewBox="0 0 80 80" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
  <rect width="80" height="80" rx="16" fill="#EAF2F0"/><path d="M14 80c2-14 12-20 26-20s24 6 26 20z" fill="${['#5C8DC9', '#3E7D6E', '#B5543B', '#7D5BA6', '#D9A45B'][r(5)]}"/>
  <ellipse cx="40" cy="38" rx="17" ry="20" fill="${skin}" stroke="${S}" stroke-width="1.6"/>${hairPath}
  <circle cx="33" cy="38" r="2" fill="${S}"/><circle cx="47" cy="38" r="2" fill="${S}"/><path d="M35 50c3 2 7 2 10 0" fill="none" stroke="${S}" stroke-width="1.8" stroke-linecap="round"/>
  ${glasses ? `<circle cx="33" cy="38" r="5.5" fill="none" stroke="${S}" stroke-width="1.6"/><circle cx="47" cy="38" r="5.5" fill="none" stroke="${S}" stroke-width="1.6"/><path d="M38.5 38h3" stroke="${S}" stroke-width="1.6"/>` : ''}
  ${mous ? `<path d="M34 46c3-2 9-2 12 0" fill="none" stroke="${hair}" stroke-width="3" stroke-linecap="round"/>` : ''}
  ${beard ? `<path d="M24 44c2 12 8 16 16 16s14-4 16-16c-4 6-10 8-16 8s-12-2-16-8z" fill="${hair}"/>` : ''}
  ${bindi ? `<circle cx="40" cy="30" r="1.6" fill="#C8303F"/>` : ''}</svg>`;
}
