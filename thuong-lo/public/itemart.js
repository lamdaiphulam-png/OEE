'use strict';
// Hình trang bị vẽ bằng SVG: mỗi nghề một kiểu vũ khí, áo, mũ; màu chính theo độ hiếm, đồ tím và cam có hào quang.
(function () {
  const RAR = window.TLGame.RARITIES;
  const DARK = '#2a1b2e', METAL = '#d8dee6', STEEL = '#9aa5b1', WOOD = '#8a5a2b', LEATHER = '#a8743f', GOLD = '#e7b04a';

  const art = {
    // ---------- Vũ khí ----------
    'weapon:kiem': (c) => `
      <path d="M33 6l5 0-1 6-16 17-4-4L34 8z" fill="${METAL}" stroke="${DARK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M35 8L19 24" stroke="#fff" stroke-width="1" opacity=".7"/>
      <path d="M13 23l12 12-3 3-12-12z" fill="${c}" stroke="${DARK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M17 31l-7 7" stroke="${WOOD}" stroke-width="5" stroke-linecap="round"/>
      <path d="M17 31l-7 7" stroke="${DARK}" stroke-width="5" stroke-linecap="round" stroke-dasharray="1.5 2.5" opacity=".5"/>
      <circle cx="9" cy="39" r="3.2" fill="${c}" stroke="${DARK}" stroke-width="1.5"/>`,
    'weapon:cung': (c) => `
      <path d="M14 6c18 4 26 18 22 36" fill="none" stroke="${DARK}" stroke-width="6" stroke-linecap="round"/>
      <path d="M14 6c18 4 26 18 22 36" fill="none" stroke="${c}" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M17 12c9 3 14 11 13 20" fill="none" stroke="#fff" stroke-width="1" opacity=".5"/>
      <path d="M14 6L36 42" stroke="#f4ead8" stroke-width="1.2"/>
      <path d="M8 30l26-14" stroke="${WOOD}" stroke-width="2"/>
      <path d="M34 16l5-4-1 6z" fill="${METAL}" stroke="${DARK}" stroke-width="1.2"/>
      <path d="M8 30l-3 0 2 3M8 30l1 3" stroke="${c}" stroke-width="1.6" fill="none"/>`,
    'weapon:dao': (c) => `
      <path d="M12 42L30 16" stroke="${DARK}" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M12 42L30 16" stroke="${WOOD}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M27 20c-3-5 0-11 6-12" fill="none" stroke="${GOLD}" stroke-width="2"/>
      <circle cx="34" cy="12" r="7" fill="${c}" stroke="${DARK}" stroke-width="1.5"/>
      <circle cx="32" cy="10" r="2.4" fill="#fff" opacity=".8"/>
      <path d="M41 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM24 6l.7 1.4 1.4.6-1.4.6L24 10l-.7-1.4-1.4-.6 1.4-.6z" fill="${c}"/>`,
    // ---------- Áo giáp ----------
    'armor:kiem': (c) => `
      <path d="M12 12l8-4h8l8 4 5 9-6 3v16H13V24l-6-3z" fill="${STEEL}" stroke="${DARK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M17 16h14v22H17z" fill="${c}" stroke="${DARK}" stroke-width="1.4"/>
      <path d="M17 24h14M17 31h14M24 16v22" stroke="${DARK}" stroke-width="1" opacity=".55"/>
      <path d="M7 21l5-9 6 3-4 8zM41 21l-5-9-6 3 4 8z" fill="${METAL}" stroke="${DARK}" stroke-width="1.4" stroke-linejoin="round"/>
      <circle cx="24" cy="12" r="2" fill="${GOLD}"/>`,
    'armor:cung': (c) => `
      <path d="M14 10l6-3 4 4 4-4 6 3 4 10-5 2v18H15V22l-5-2z" fill="${LEATHER}" stroke="${DARK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M20 7l4 6 4-6" fill="none" stroke="${DARK}" stroke-width="1.2"/>
      <path d="M24 13v27" stroke="${DARK}" stroke-width="1.2"/>
      <path d="M21 17l6 2M21 22l6 2M21 27l6 2" stroke="#f4ead8" stroke-width="1.2"/>
      <path d="M15 30h18v4H15z" fill="${c}" stroke="${DARK}" stroke-width="1.2"/>
      <path d="M33 12l6-4 1 10" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,
    'armor:dao': (c) => `
      <path d="M17 8h14l4 8 5 26H8l5-26z" fill="${c}" stroke="${DARK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M19 8l5 10 5-10" fill="#f4ead8" stroke="${DARK}" stroke-width="1.2"/>
      <path d="M13 24h22v4H13z" fill="${GOLD}" stroke="${DARK}" stroke-width="1.2"/>
      <path d="M24 28v14" stroke="${DARK}" stroke-width="1" opacity=".5"/>
      <path d="M15 34l.9 1.8 1.8.9-1.8.9L15 39.4l-.9-1.8-1.8-.9 1.8-.9zM33 33l.9 1.8 1.8.9-1.8.9-.9 1.8-.9-1.8-1.8-.9 1.8-.9z" fill="#fff" opacity=".85"/>`,
    // ---------- Mũ ----------
    'helm:kiem': (c) => `
      <path d="M10 28c0-11 6-19 14-19s14 8 14 19v8H10z" fill="${STEEL}" stroke="${DARK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M14 26h20v5H14z" fill="${DARK}"/>
      <path d="M22 26h4v12h-4z" fill="${METAL}" stroke="${DARK}" stroke-width="1.2"/>
      <path d="M24 9c2-5 7-6 9-3-4 0-6 2-7 5" fill="${c}" stroke="${DARK}" stroke-width="1.3"/>
      <path d="M10 22h28" stroke="${c}" stroke-width="2.5"/>`,
    'helm:cung': (c) => `
      <path d="M8 38c0-17 7-29 16-29s16 12 16 29l-6-2-2-12c-2-5-5-7-8-7s-6 2-8 7l-2 12z" fill="${c}" stroke="${DARK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M16 24c2-5 5-7 8-7s6 2 8 7l1 12H15z" fill="${DARK}" opacity=".75"/>
      <circle cx="20.5" cy="27" r="1.4" fill="#ffe9a8"/><circle cx="27.5" cy="27" r="1.4" fill="#ffe9a8"/>
      <path d="M33 13l7-6-2 9" fill="#f4ead8" stroke="${DARK}" stroke-width="1.2"/>`,
    'helm:dao': (c) => `
      <path d="M24 4l9 26H15z" fill="${c}" stroke="${DARK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M24 4c4 2 9 1 12-2-1 6-6 8-10 7" fill="${c}" stroke="${DARK}" stroke-width="1.3"/>
      <ellipse cx="24" cy="32" rx="18" ry="5" fill="${c}" stroke="${DARK}" stroke-width="1.6"/>
      <path d="M15 28h18" stroke="${GOLD}" stroke-width="3"/>
      <path d="M22 16l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="#fff"/>`,
    // ---------- Dùng chung ----------
    'boots': (c) => `
      <path d="M14 6h12v22l12 6c3 1 3 6 0 6H12c-2 0-3-2-3-4l3-8z" fill="${LEATHER}" stroke="${DARK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M14 6h12v6H14z" fill="${c}" stroke="${DARK}" stroke-width="1.3"/>
      <path d="M9 36h31" stroke="${DARK}" stroke-width="3"/>
      <path d="M17 18h7M17 23h7" stroke="#f4ead8" stroke-width="1.2"/>`,
    'ring': (c) => `
      <circle cx="24" cy="29" r="12" fill="none" stroke="${DARK}" stroke-width="7"/>
      <circle cx="24" cy="29" r="12" fill="none" stroke="${GOLD}" stroke-width="4"/>
      <path d="M16 12l8-7 8 7-8 9z" fill="${c}" stroke="${DARK}" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M20 12l4-4 2 3" fill="none" stroke="#fff" stroke-width="1.2" opacity=".8"/>`,
    'amulet': (c) => `
      <path d="M10 6c0 14 6 20 14 22 8-2 14-8 14-22" fill="none" stroke="${GOLD}" stroke-width="2" stroke-dasharray="2.5 1.5"/>
      <path d="M24 26l9 7-9 11-9-11z" fill="${c}" stroke="${DARK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M24 26v18M15 33h18" stroke="${DARK}" stroke-width=".8" opacity=".5"/>
      <circle cx="21" cy="31" r="1.8" fill="#fff" opacity=".8"/>`,
  };
  art['weapon:'] = art['weapon:kiem']; art['armor:'] = art['armor:kiem']; art['helm:'] = art['helm:kiem'];

  // cls: nghề của món đồ; món cũ chưa có nghề thì vẽ theo nghề người chơi.
  function svg(item, fallbackCls = 'kiem', size = 40) {
    const R = RAR[item.rarity] || RAR[0];
    const cls = item.cls || fallbackCls;
    const draw = art[`${item.slot}:${cls}`] || art[item.slot] || art['weapon:kiem'];
    const id = 'g' + Math.random().toString(36).slice(2, 8);
    const halo = item.rarity >= 3
      ? `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${R.color}" stop-opacity=".75"/><stop offset="1" stop-color="${R.color}" stop-opacity="0"/></radialGradient></defs><circle cx="24" cy="24" r="23" fill="url(#${id})"/>`
      : '';
    return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" class="iart${item.rarity >= 4 ? ' legend' : ''}">${halo}${draw(R.color)}</svg>`;
  }
  // Ô trống: bóng mờ của món đồ theo nghề người chơi.
  function ghost(slot, cls, size = 34) {
    const draw = art[`${slot}:${cls}`] || art[slot];
    return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" class="iart ghost">${draw('#ffffff')}</svg>`;
  }
  window.TLItemArt = { svg, ghost };
})();
