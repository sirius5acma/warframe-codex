/**
 * 100% Traditional Chinese Dynamic Warframe MOD & Arcane Card Renderer
 * Combines official textless artwork (cdn.warframestat.us/img/) with authentic
 * rarity frames (Common/Uncommon/Rare/Legendary/Umbra), polarity SVGs, live drain cost,
 * Traditional Chinese name & effect text, and glowing rank pips.
 */

export const POLARITY_LABELS = {
  none: '無極性',
  madurai: 'Madurai (V)',
  vazarin: 'Vazarin (D)',
  naramon: 'Naramon (—)',
  zenurik: 'Zenurik (=)',
  unairu: 'Unairu (R)',
  penjaga: 'Penjaga (Y)',
  umbra: 'Umbra (U)',
  universal: '萬用 (○)',
  aura: '萬用光環',
};

export const POLARITY_CYCLE = ['none', 'madurai', 'vazarin', 'naramon', 'zenurik', 'umbra'];

export function getPolaritySvg(polarityId, size = 15) {
  const p = (polarityId || 'none').toLowerCase();
  const base = (path) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${path}</svg>`;

  switch (p) {
    case 'madurai':
      return base(`<path d="M5 4h4l4 11 4-11h3l-5.8 16h-2.6L5 4z"/>`);
    case 'vazarin':
      return base(`<path d="M5 4h7c5 0 8 3.2 8 8s-3 8-8 8H5V4zm3.4 3.2v9.6H12c3 0 4.6-1.9 4.6-4.8S15 7.2 12 7.2H8.4z"/>`);
    case 'naramon':
      return base(`<path d="M4 10h16v3.5H4z"/>`);
    case 'zenurik':
      return base(`<path d="M4 7.5h16v2.6H4zm0 6.4h16v2.6H4z"/>`);
    case 'unairu':
      return base(`<path d="M6 4h7c3.6 0 6 2 6 5.2 0 2.3-1.3 4-3.4 4.7L19.5 20h-3.8l-3.4-5.5H9.4V20H6V4zm3.4 3v4.8h3.4c1.7 0 2.8-.9 2.8-2.4S14.5 7 12.8 7H9.4z"/>`);
    case 'penjaga':
      return base(`<path d="M4 4h3.8l4.2 6.8L16.2 4H20l-6.2 9.8V20h-3.6v-6.2L4 4z"/>`);
    case 'umbra':
      return base(`<path d="M12 3l7 4v10l-7 4-7-4V7l7-4zm0 3.2L8 8.5v7l4 2.3 4-2.3v-7L12 6.2z"/>`);
    case 'universal':
    case 'aura':
      return base(`<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.6"/>`);
    default:
      return '';
  }
}

/**
 * Calculates effective Mod capacity drain (or bonus for Aura/Stance).
 * Returns { value, matchState: 'match' | 'mismatch' | 'neutral' | 'bonus' }
 */
export function computeEffectiveDrain(mod, rank, slotPolarity = 'none', isBonusSlot = false) {
  const safeRank = Math.max(0, Math.min(mod.maxRank || 0, rank ?? mod.maxRank ?? 0));
  const rawDrain = (mod.baseDrain || 0) + safeRank;
  const modPol = (mod.polarityId || 'none').toLowerCase();
  const slotPol = (slotPolarity || 'none').toLowerCase();

  const isMatch =
    slotPol !== 'none' &&
    modPol !== 'none' &&
    (slotPol === modPol || slotPol === 'universal' || slotPol === 'aura' || modPol === 'universal');
  const isMismatch = slotPol !== 'none' && modPol !== 'none' && !isMatch;

  if (isBonusSlot) {
    // Aura & Stance slots ADD capacity! Matched polarity doubles bonus!
    if (isMatch) return { value: rawDrain * 2, matchState: 'match', isBonus: true };
    if (isMismatch) return { value: Math.round(rawDrain * 0.8), matchState: 'mismatch', isBonus: true };
    return { value: rawDrain, matchState: 'neutral', isBonus: true };
  }

  if (isMatch) return { value: Math.ceil(rawDrain / 2), matchState: 'match', isBonus: false };
  if (isMismatch) return { value: Math.round(rawDrain * 1.25), matchState: 'mismatch', isBonus: false };
  return { value: rawDrain, matchState: 'neutral', isBonus: false };
}

/**
 * Renders a 100% Traditional Chinese Dynamic Warframe MOD Card element.
 */
export function createModCardElement(
  mod,
  {
    rank = mod.maxRank,
    slotPolarity = 'none',
    isBonusSlot = false,
    compact = false,
    interactiveRank = false,
    onRankChange = null,
    onRemove = null,
    onInspectSource = null,
    onClick = null,
  } = {}
) {
  const safeRank = Math.max(0, Math.min(mod.maxRank || 0, rank));
  const drainInfo = computeEffectiveDrain(mod, safeRank, slotPolarity, isBonusSlot);
  const stats = mod.rankStatsTc?.[safeRank] || mod.statsMaxTc || [];
  const isUmbra = mod.polarityId === 'umbra' || (mod.nameEn || '').toLowerCase().includes('umbral');
  const rarityClass = isUmbra ? 'rarity-umbra' : `rarity-${mod.rarityId || 'common'}`;

  const card = document.createElement('div');
  card.className = `wf-mod-card ${rarityClass}${compact ? ' compact' : ''}`;
  card.dataset.modId = mod.id;

  const imgUrl = mod.imageName ? `https://cdn.warframestat.us/img/${mod.imageName}` : '';
  const drainPrefix = drainInfo.isBonus ? '+' : '';
  const drainClass = `drain-${drainInfo.matchState}`;

  const pipsCount = Math.min(mod.maxRank || 0, 10);
  let pipsHtml = '';
  for (let i = 0; i < pipsCount; i++) {
    pipsHtml += `<span class="mod-pip${i < safeRank ? ' filled' : ''}"></span>`;
  }

  card.innerHTML = `
    <div class="mod-card-art-wrap">
      ${imgUrl ? `<img class="mod-card-art" src="${imgUrl}" alt="${mod.nameEn}" loading="lazy" onerror="this.style.display='none'" />` : ''}
      <div class="mod-card-art-fade"></div>
      <div class="mod-drain-badge ${drainClass}" title="容量消耗與極性">
        <span class="mod-drain-num">${drainPrefix}${drainInfo.value}</span>
        <span class="mod-drain-pol">${getPolaritySvg(mod.polarityId, 14)}</span>
      </div>
      ${mod.isExilus ? `<span class="mod-exilus-tag" title="可安裝於特殊功能槽">特殊</span>` : ''}
      ${onRemove ? `<button type="button" class="mod-card-remove" title="卸下此 MOD">✕</button>` : ''}
    </div>

    <div class="mod-card-body">
      <div class="mod-card-name" title="${mod.nameTc} (${mod.nameEn})">${mod.nameTc}</div>
      <div class="mod-card-stats">${stats.slice(0, 3).map((s) => `<div>${s}</div>`).join('') || `<div style="opacity:.65">${mod.compatName || 'MOD'}</div>`}</div>
    </div>

    <div class="mod-card-footer">
      <div class="mod-pips-row">
        ${interactiveRank && mod.maxRank > 0 ? `<button type="button" class="mod-rank-btn btn-rank-dec" title="降級">−</button>` : ''}
        <div class="mod-pips">${pipsHtml || `<span style="font-size:10px;opacity:.55;">滿級</span>`}</div>
        ${interactiveRank && mod.maxRank > 0 ? `<button type="button" class="mod-rank-btn btn-rank-inc" title="升級">+</button>` : ''}
      </div>
      ${onInspectSource ? `<button type="button" class="mod-source-btn" title="在關聯星雲中查詢此 MOD 掉落出處">查出處</button>` : ''}
    </div>
  `;

  if (onRemove) {
    card.querySelector('.mod-card-remove')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onRemove();
    });
  }
  if (interactiveRank && onRankChange) {
    card.querySelector('.btn-rank-dec')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (safeRank > 0) onRankChange(safeRank - 1);
    });
    card.querySelector('.btn-rank-inc')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (safeRank < mod.maxRank) onRankChange(safeRank + 1);
    });
  }
  if (onInspectSource) {
    card.querySelector('.mod-source-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onInspectSource(mod);
    });
  }
  if (onClick) {
    card.addEventListener('click', () => onClick(mod));
  }

  return card;
}

/**
 * Renders a 100% Traditional Chinese Arcane Card element.
 */
export function createArcaneCardElement(
  arcane,
  { rank = arcane.maxRank, onRemove = null, onInspectSource = null, onClick = null } = {}
) {
  const safeRank = Math.max(0, Math.min(arcane.maxRank || 0, rank));
  const stats = arcane.rankStatsTc?.[safeRank] || arcane.statsMaxTc || [];
  const card = document.createElement('div');
  card.className = `wf-arcane-card rarity-${arcane.rarityId || 'rare'}`;
  const imgUrl = arcane.imageName ? `https://cdn.warframestat.us/img/${arcane.imageName}` : '';

  card.innerHTML = `
    <div class="arcane-card-top">
      ${imgUrl ? `<img class="arcane-card-img" src="${imgUrl}" alt="${arcane.nameEn}" loading="lazy" onerror="this.style.display='none'" />` : `<span class="arcane-fallback">✦</span>`}
      <div style="min-width:0;flex:1;">
        <div class="arcane-card-name">${arcane.nameTc}</div>
        <div class="arcane-card-sub">等級 ${safeRank} / ${arcane.maxRank}</div>
      </div>
      ${onRemove ? `<button type="button" class="mod-card-remove static-remove" title="卸下賦能">✕</button>` : ''}
    </div>
    <div class="arcane-card-stats">${stats.slice(0, 2).join(' · ') || arcane.nameEn}</div>
    ${onInspectSource ? `<button type="button" class="mod-source-btn" style="margin-top:6px;">追蹤賦能出處</button>` : ''}
  `;

  if (onRemove) {
    card.querySelector('.mod-card-remove')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onRemove();
    });
  }
  if (onInspectSource) {
    card.querySelector('.mod-source-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onInspectSource(arcane);
    });
  }
  if (onClick) {
    card.addEventListener('click', () => onClick(arcane));
  }
  return card;
}
