import * as THREE from 'three';

/**
 * Official Warframe Faction Emblems — Both 2D UI & True 3D Volumetric Extruded Meshes
 * - All artwork extracted directly from official DE game assets (./assets/images/factions/*.png)
 * - 3D floating planet emblems build true solid-thickness volumetric relief extrusions
 *   (11 alpha-tested Z-slices: full-color official artwork on front & back caps + metallic
 *   beveled sidewalls along the exact official emblem silhouette so cutouts stay hollow in 3D!)
 */

export const FACTION_COLORS = {
  FC_TENNO: '#f2da9f',
  FC_GRINEER: '#d96248',
  FC_CORPUS: '#50b8e7',
  FC_INFESTATION: '#88c957',
  FC_OROKIN: '#f0d79e',
  FC_ZARIMAN: '#8fd8f5',
  FC_DUVIRI: '#d8b4fe',
  FC_SENTIENT: '#f43f5e',
  FC_NARMER: '#fbbf24',
  FC_MITW: '#c4b5a0',
  FC_SCALDRA: '#a3e635',
  FC_TECHROT: '#fb923c',
  FC_KUVA: '#dc2626',
  FC_DEIMOS: '#c084fc',
  FC_CROSSFIRE: '#f59e0b',
};

// Official game PNGs that are white monochrome silhouettes (tinted via currentColor / faction color)
const MONOCHROME_FACTIONS = new Set(['FC_TENNO', 'FC_SENTIENT', 'FC_ZARIMAN', 'FC_DUVIRI']);

const AVAILABLE_FACTION_ASSETS = new Set([
  'FC_TENNO',
  'FC_GRINEER',
  'FC_CORPUS',
  'FC_INFESTATION',
  'FC_OROKIN',
  'FC_SENTIENT',
  'FC_MITW',
  'FC_SCALDRA',
  'FC_TECHROT',
  'FC_ZARIMAN',
  'FC_DUVIRI',
  'FC_KUVA',
  'FC_DEIMOS',
]);

export function resolvePlanetEmblemKey(planet) {
  if (planet?.id === 'kuva_fortress') return 'FC_KUVA';
  if (planet?.id === 'deimos') return 'FC_DEIMOS';
  return resolveFactionKey(planet?.factionId);
}

function resolveFactionKey(factionId) {
  if (AVAILABLE_FACTION_ASSETS.has(factionId)) return factionId;
  if (factionId === 'FC_NARMER') return 'FC_SENTIENT';
  if (factionId === 'FC_CROSSFIRE') return 'FC_TENNO';
  return 'FC_OROKIN';
}

const textureLoader = new THREE.TextureLoader();
const textureCache = new Map();
const planeGeoCache = new Map();

function getFactionTexture(key) {
  if (!textureCache.has(key)) {
    const tex = textureLoader.load(`./assets/images/factions/${key}.png`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    textureCache.set(key, tex);
  }
  return textureCache.get(key);
}

function getSharedPlane(size) {
  const k = size.toFixed(3);
  if (!planeGeoCache.has(k)) {
    planeGeoCache.set(k, new THREE.PlaneGeometry(size, size));
  }
  return planeGeoCache.get(k);
}

/**
 * Creates a true 3D volumetric extruded Warframe official faction emblem in Three.js.
 * Uses 11 alpha-clipped Z-slices along the exact official emblem silhouette:
 * - Front & back faces: crisp official DE artwork (full-color for shaded emblems, metallic gold/faction tint for monochrome emblems)
 * - 9 inner slices: solid metallic beveled 3D thickness matching the exact emblem contours & inner cutouts!
 */
export function createExtrudedFactionMesh(factionId, targetSize = 1.2, overrideColor = null) {
  const key = resolveFactionKey(factionId);
  const isMono = MONOCHROME_FACTIONS.has(key);
  const colorHex = overrideColor || FACTION_COLORS[factionId] || FACTION_COLORS[key] || '#f2da9f';
  const accentColor = new THREE.Color(colorHex);
  const sideColor = accentColor.clone().multiplyScalar(0.58);

  const tex = getFactionTexture(key);
  const geo = getSharedPlane(targetSize);
  const group = new THREE.Group();

  const totalDepth = targetSize * 0.14;
  const innerSlices = 9;
  const halfDepth = totalDepth / 2;

  // 1. Front & back official emblem caps (full detail, subtle self-illumination so clearly visible in deep space)
  const capMat = isMono
    ? new THREE.MeshStandardMaterial({
        map: tex,
        color: accentColor,
        emissive: accentColor,
        emissiveMap: tex,
        emissiveIntensity: 0.65,
        metalness: 0.65,
        roughness: 0.22,
        alphaTest: 0.42,
        side: THREE.FrontSide,
      })
    : new THREE.MeshStandardMaterial({
        map: tex,
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.36,
        metalness: 0.28,
        roughness: 0.34,
        alphaTest: 0.42,
        side: THREE.FrontSide,
      });

  capMat.userData.sharedTexture = true;

  const frontMesh = new THREE.Mesh(geo, capMat);
  frontMesh.position.z = halfDepth;
  frontMesh.userData.sharedGeometry = true;
  group.add(frontMesh);

  const backMesh = new THREE.Mesh(geo, capMat);
  backMesh.position.z = -halfDepth;
  backMesh.rotation.y = Math.PI;
  backMesh.userData.sharedGeometry = true;
  group.add(backMesh);

  // 2. Inner volumetric extrusion slices forming solid metallic 3D thickness & beveled rim
  const sideMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: sideColor,
    emissive: accentColor,
    emissiveIntensity: isMono ? 0.32 : 0.18,
    metalness: 0.82,
    roughness: 0.24,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  sideMat.userData.sharedTexture = true;

  for (let i = 0; i < innerSlices; i++) {
    const t = (i + 1) / (innerSlices + 1); // 0..1 excluding caps
    const z = -halfDepth + t * totalDepth;
    // Slight convex bevel swell in the middle for crisp metallic catch-light along edges
    const swell = 1.0 + Math.sin(t * Math.PI) * 0.022;
    const slice = new THREE.Mesh(geo, sideMat);
    slice.position.z = z;
    slice.scale.set(swell, swell, 1);
    slice.userData.sharedGeometry = true;
    group.add(slice);
  }

  return group;
}

/**
 * Returns crisp 2D official Warframe faction emblem markup for HUD, Tooltip & Inspector.
 * - Full-color official crests render via <img>
 * - Monochrome official crests (Tenno Lotus / Sentient / Zariman / Duviri) render via CSS mask inheriting currentColor
 */
export function getFactionSvgMarkup(factionId, size = 20) {
  const key = resolveFactionKey(factionId);
  if (MONOCHROME_FACTIONS.has(key)) {
    return `<span class="wf-faction-mask fac-${key}" style="width:${size}px;height:${size}px;" aria-hidden="true"></span>`;
  }
  return `<img class="wf-faction-img" src="./assets/images/factions/${key}.png" width="${size}" height="${size}" alt="" aria-hidden="true" />`;
}

export function getMissionIconSvg(category) {
  switch (category) {
    case 'boss':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"/></svg>`;
    case 'openworld':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2"/><circle cx="12" cy="12" r="3"/></svg>`;
    case 'junction':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"/></svg>`;
    case 'endless':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>`;
    case 'hub':
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/></svg>`;
    default:
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)"/></svg>`;
  }
}
