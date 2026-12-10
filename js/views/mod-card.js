/**
 * 100% Traditional Chinese Dynamic Warframe MOD & Arcane Card Renderer
 * - Authentic vertical portrait Warframe MOD card proportions
 * - Official Warframe Polarity symbols (extracted from game assets ./assets/images/polarities/*.png)
 *   rendered via CSS mask so they inherit live match/mismatch/neutral colors cleanly
 * - Official textless illustration artwork + rarity frames + glowing rank pips
 */

export const POLARITY_LABELS = {
  none: '無極性',
  madurai: 'Madurai（攻擊）',
  vazarin: 'Vazarin（防禦）',
  naramon: 'Naramon（戰術）',
  zenurik: 'Zenurik（能力）',
  unairu: 'Unairu（護衛）',
  penjaga: 'Penjaga（指令）',
  umbra: 'Umbra（暗影）',
  universal: '萬用極性',
  aura: '萬用光環',
};

const VALID_POLARITY_ICONS = new Set([
  'madurai',
  'vazarin',
  'naramon',
  'zenurik',
  'unairu',
  'penjaga',
  'umbra',
  'universal',
  'aura',
]);

export const POLARITY_CYCLE = ['none', 'madurai', 'vazarin', 'naramon', 'zenurik', 'umbra', 'universal'];

/**
 * Returns an official Warframe Polarity glyph using CSS mask-image on the genuine game asset PNG,
 * inheriting `currentColor` cleanly (white / match green / mismatch red / cyan).
 */
export function getPolaritySvg(polarityId, size = 16) {
  const p = (polarityId || 'none').toLowerCase();
  if (!VALID_POLARITY_ICONS.has(p)) return '';
  return `<span class="wf-pol-icon pol-${p}" style="width:${size}px;height:${size}px;" aria-hidden="true"></span>`;
}

/**
 * Calculates effective Mod capacity drain (or bonus for Aura/Stance).
 * Returns { value, matchState: 'match' | 'mismatch' | 'neutral', isBonus }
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
    if (isMatch) return { value: rawDrain * 2, matchState: 'match', isBonus: true };
    if (isMismatch) return { value: Math.round(rawDrain * 0.8), matchState: 'mismatch', isBonus: true };
    return { value: rawDrain, matchState: 'neutral', isBonus: true };
  }

  if (isMatch) return { value: Math.ceil(rawDrain / 2), matchState: 'match', isBonus: false };
  if (isMismatch) return { value: Math.round(rawDrain * 1.25), matchState: 'mismatch', isBonus: false };
  return { value: rawDrain, matchState: 'neutral', isBonus: false };
}

/**
 * Renders an authentic vertical portrait Traditional Chinese Warframe MOD Card element.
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
  const polIcon = getPolaritySvg(mod.polarityId, compact ? 14 : 16);
  const compatLabel = mod.compatNameTc || mod.compatName || 'MOD';

  const pipsCount = Math.min(mod.maxRank || 0, 10);
  let pipsHtml = '';
  for (let i = 0; i < pipsCount; i++) {
    pipsHtml += `<span class="mod-pip${i < safeRank ? ' filled' : ''}"></span>`;
  }

  const fullStatsText = stats.join('\n');

  card.innerHTML = `
    <div class="mod-card-art-wrap">
      ${imgUrl ? `<img class="mod-card-art" src="${imgUrl}" alt="${mod.nameTc}" loading="lazy" onerror="this.style.display='none'" />` : ''}
      <div class="mod-card-art-fade"></div>
      <div class="mod-drain-badge ${drainClass}" title="容量消耗與極性：${POLARITY_LABELS[mod.polarityId] || mod.polarityId}">
        <span class="mod-drain-num">${drainPrefix}${drainInfo.value}</span>
        ${polIcon ? `<span class="mod-drain-pol">${polIcon}</span>` : ''}
      </div>
      ${mod.isExilus ? `<span class="mod-exilus-tag" title="可安裝於特殊功能槽">特殊</span>` : ''}
      ${onRemove ? `<button type="button" class="mod-card-remove" title="卸下此 MOD">✕</button>` : ''}
    </div>

    <div class="mod-card-body">
      <div class="mod-card-name" title="${mod.nameTc} (${mod.nameEn})">${mod.nameTc}</div>
      <div class="mod-card-stats" title="${fullStatsText.replace(/"/g, '&quot;')}">${
        stats.slice(0, 4).map((s) => `<div>${s}</div>`).join('') || `<div style="opacity:.7">${compatLabel}</div>`
      }</div>
    </div>

    <div class="mod-card-footer">
      <div class="mod-card-compat">${compatLabel}</div>
      <div class="mod-pips-row">
        ${interactiveRank && mod.maxRank > 0 ? `<button type="button" class="mod-rank-btn btn-rank-dec" title="降級">−</button>` : ''}
        <div class="mod-pips">${pipsHtml || `<span style="font-size:10px;opacity:.6;">滿級</span>`}</div>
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
      ${imgUrl ? `<img class="arcane-card-img" src="${imgUrl}" alt="${arcane.nameTc}" loading="lazy" onerror="this.style.display='none'" />` : `<span class="arcane-fallback">✦</span>`}
      <div style="min-width:0;flex:1;">
        <div class="arcane-card-name" title="${arcane.nameTc} (${arcane.nameEn})">${arcane.nameTc}</div>
        <div class="arcane-card-sub">${arcane.typeTc || '賦能'} · 等級 ${safeRank} / ${arcane.maxRank}</div>
      </div>
      ${onRemove ? `<button type="button" class="mod-card-remove static-remove" title="卸下賦能">✕</button>` : ''}
    </div>
    <div class="arcane-card-stats" title="${stats.join('\n').replace(/"/g, '&quot;')}">${stats.slice(0, 3).join(' ') || arcane.nameTc}</div>
    ${onInspectSource ? `<button type="button" class="mod-source-btn" style="margin-top:4px;">追蹤賦能出處</button>` : ''}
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
