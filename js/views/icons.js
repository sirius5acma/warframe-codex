import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

/**
 * Pure-ID Vector SVG Faction Emblems & 3D Beveled Extruded Meshes
 * Keyed strictly by official factionId (FC_TENNO, FC_GRINEER, FC_CORPUS, etc.)
 */
export const FACTION_SVGS = {
  FC_TENNO: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 8 C56 26 60 40 50 56 C40 40 44 26 50 8 Z"/>
    <path d="M50 58 C39 46 28 32 16 26 C22 44 33 58 47 68 Z"/>
    <path d="M50 58 C61 46 72 32 84 26 C78 44 67 58 53 68 Z"/>
    <path d="M46 70 C30 64 16 58 6 58 C16 74 30 82 46 82 Z"/>
    <path d="M54 70 C70 64 84 58 94 58 C84 74 70 82 54 82 Z"/>
    <path d="M50 66 L57 79 L50 93 L43 79 Z"/>
  </svg>`,

  FC_GRINEER: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 8 L64 18 L56 32 L50 28 L44 32 L36 18 Z"/>
    <path d="M26 22 C13 35 10 56 18 73 L32 65 C27 54 29 41 37 33 Z"/>
    <path d="M74 22 C87 35 90 56 82 73 L68 65 C73 54 71 41 63 33 Z"/>
    <path d="M36 44 L50 36 L64 44 L60 66 L50 74 L40 66 Z"/>
    <path d="M24 80 L44 78 L50 92 L56 78 L76 80 L64 90 L50 96 L36 90 Z"/>
  </svg>`,

  FC_CORPUS: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 8 L78 24 L78 36 L50 20 L22 36 L22 24 Z"/>
    <path d="M16 32 L28 39 L28 65 L42 73 L42 86 L16 71 Z"/>
    <path d="M84 32 L72 39 L72 65 L58 73 L58 86 L84 71 Z"/>
    <path d="M50 32 L64 50 L50 68 L36 50 Z"/>
    <path d="M44 76 L56 76 L50 94 Z"/>
  </svg>`,

  FC_INFESTATION: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 10 C60 22 62 36 54 48 C65 40 78 34 88 26 C84 44 73 56 59 62 C68 69 75 79 74 91 C63 83 56 75 50 66 C44 75 37 83 26 91 C25 79 32 69 41 62 C27 56 16 44 12 26 C22 34 35 40 46 48 C38 36 40 22 50 10 Z"/>
    <path d="M22 64 C13 68 8 76 10 85 C19 82 27 77 32 70 Z"/>
    <path d="M78 64 C87 68 92 76 90 85 C81 82 73 77 68 70 Z"/>
  </svg>`,

  FC_OROKIN: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 6 L59 34 L50 44 L41 34 Z"/>
    <path d="M50 94 L59 66 L50 56 L41 66 Z"/>
    <path d="M28 24 C14 36 14 64 28 76 L36 68 C26 59 26 41 36 32 Z"/>
    <path d="M72 24 C86 36 86 64 72 76 L64 68 C74 59 74 41 64 32 Z"/>
    <path d="M50 40 L60 50 L50 60 L40 50 Z"/>
  </svg>`,

  FC_ZARIMAN: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 8 L66 36 L50 28 L34 36 Z"/>
    <path d="M12 48 L42 40 L34 50 L42 60 Z"/>
    <path d="M88 48 L58 40 L66 50 L58 60 Z"/>
    <path d="M50 36 L60 50 L50 64 L40 50 Z"/>
    <path d="M32 68 L50 76 L68 68 L50 92 Z"/>
  </svg>`,
};

export const FACTION_COLORS = {
  FC_TENNO: '#e8c97d',
  FC_GRINEER: '#d96248',
  FC_CORPUS: '#50b8e7',
  FC_INFESTATION: '#88c957',
  FC_OROKIN: '#f0d79e',
  FC_ZARIMAN: '#8fd8f5',
  FC_SENTIENT: '#f43f5e',
  FC_MITW: '#c084fc',
  FC_SCALDRA: '#4ade80',
  FC_TECHROT: '#a3e635',
  FC_CROSSFIRE: '#f59e0b',
};

const svgLoader = new SVGLoader();
const extrudedCache = new Map();

function resolveFactionKey(factionId) {
  if (FACTION_SVGS[factionId]) return factionId;
  if (factionId === 'FC_SCALDRA') return 'FC_GRINEER';
  if (factionId === 'FC_TECHROT') return 'FC_INFESTATION';
  if (factionId === 'FC_MITW' || factionId === 'FC_SENTIENT') return 'FC_ZARIMAN';
  return 'FC_OROKIN';
}

export function createExtrudedFactionMesh(factionId, targetSize = 1.15, overrideColor = null) {
  const key = resolveFactionKey(factionId);
  const colorHex = overrideColor || FACTION_COLORS[factionId] || FACTION_COLORS[key] || '#e8c97d';

  let cachedGeos = extrudedCache.get(key);
  if (!cachedGeos) {
    const svgData = svgLoader.parse(FACTION_SVGS[key]);
    cachedGeos = [];
    for (const p of svgData.paths) {
      const shapes = SVGLoader.createShapes(p);
      for (const shape of shapes) {
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: 12,
          bevelEnabled: true,
          bevelThickness: 2.6,
          bevelSize: 1.6,
          bevelSegments: 2,
          curveSegments: 10,
        });
        geo.translate(-50, -50, -6);
        geo.scale(1, -1, 1);
        geo.computeVertexNormals();
        cachedGeos.push(geo);
      }
    }
    extrudedCache.set(key, cachedGeos);
  }

  const group = new THREE.Group();
  const baseColor = new THREE.Color(colorHex);

  const solidMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: baseColor,
    emissiveIntensity: 0.58,
    metalness: 0.65,
    roughness: 0.24,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xfff5dc,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
  });

  const scale = targetSize / 92;
  for (const geo of cachedGeos) {
    const mesh = new THREE.Mesh(geo, solidMat);
    mesh.scale.setScalar(scale);
    mesh.userData.sharedGeometry = true;
    group.add(mesh);

    const edges = new THREE.EdgesGeometry(geo, 32);
    const wire = new THREE.LineSegments(edges, edgeMat);
    wire.scale.setScalar(scale * 1.004);
    group.add(wire);
  }

  return group;
}

export function getFactionSvgMarkup(factionId, size = 18) {
  const key = resolveFactionKey(factionId);
  return FACTION_SVGS[key].replace(
    '<svg ',
    `<svg width="${size}" height="${size}" fill="currentColor" aria-hidden="true" `
  );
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
