import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { dataStore } from '../core/data-store.js?v=20261213-p2';
import {
  FACTION_COLORS,
  resolvePlanetEmblemKey,
  createExtrudedFactionMesh,
  getFactionSvgMarkup,
  getMissionIconSvg,
} from './icons.js';

function disposeObjectTree(root) {
  root.traverse((obj) => {
    if (obj.geometry && !obj.userData?.sharedGeometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.map && !m.userData?.sharedTexture) m.map.dispose();
        m.dispose();
      }
    }
  });
}

function createRadialGlowTexture(c0, c1, c2, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const h = size / 2;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, c0);
  g.addColorStop(0.32, c1);
  g.addColorStop(0.68, c2);
  g.addColorStop(1.0, 'rgba(6, 9, 19, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createSaturnRingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(217, 190, 139, 0)');
  grad.addColorStop(0.14, 'rgba(217, 190, 139, 0.35)');
  grad.addColorStop(0.28, 'rgba(240, 215, 158, 0.72)');
  grad.addColorStop(0.42, 'rgba(140, 118, 86, 0.15)');
  grad.addColorStop(0.54, 'rgba(232, 204, 146, 0.65)');
  grad.addColorStop(0.82, 'rgba(195, 168, 120, 0.42)');
  grad.addColorStop(1.0, 'rgba(217, 190, 139, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createPlanetTexture(visual, seed = 1) {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const style = visual.style || 'mercury';

  const fillBase = (top, mid, bot) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(0.5, mid);
    g.addColorStop(1, bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };

  if (style === 'earth') {
    fillBase('#204a85', '#2a6cb8', '#173866');
    ctx.fillStyle = 'rgba(65, 138, 86, 0.78)';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 47 + 23) % w, 20 + ((i * 29) % (h - 40)), 14 + (i % 5) * 8, 9 + (i % 4) * 5, (i * 0.5) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(230, 245, 255, 0.34)';
    for (let i = 0; i < 18; i++) {
      ctx.fillRect((i * 37) % w, (i * 19) % h, 28 + (i % 4) * 14, 3 + (i % 3));
    }
  } else if (style === 'jupiter' || style === 'saturn') {
    const bands =
      style === 'jupiter'
        ? ['#9c653e', '#d6b084', '#b87648', '#e6cca8', '#8c5132', '#c99364']
        : ['#bfa475', '#e8d4aa', '#ceb282', '#f2e0ba', '#a88d61', '#d9be8b'];
    for (let y = 0; y < h; y += 6) {
      ctx.fillStyle = bands[(y / 6) % bands.length];
      ctx.fillRect(0, y, w, 7);
    }
  } else if (style === 'mars' || style === 'sedna') {
    fillBase(style === 'mars' ? '#d98c66' : '#853532', style === 'mars' ? '#b85435' : '#9c3c36', style === 'mars' ? '#6e2c1c' : '#4a1b1b');
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(65, 22, 14, 0.32)' : 'rgba(242, 182, 140, 0.2)';
      ctx.beginPath();
      ctx.arc((i * 41 + seed * 17) % w, (i * 23) % h, 6 + (i % 9), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'venus' || style === 'europa') {
    fillBase('#b7e6ff', '#6cb2db', '#396f9c');
    ctx.strokeStyle = style === 'europa' ? 'rgba(240, 250, 255, 0.65)' : 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = style === 'europa' ? 1.5 : 4;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i * 17) % h);
      ctx.bezierCurveTo(w * 0.3, (i * 29) % h, w * 0.7, ((i + 4) * 19) % h, w, (i * 13) % h);
      ctx.stroke();
    }
  } else if (style === 'lua') {
    fillBase('#d8d0be', '#9f9888', '#6e685c');
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = 'rgba(55, 52, 46, 0.36)';
      ctx.beginPath();
      ctx.arc((i * 39) % w, (i * 27) % h, 4 + (i % 7), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(242, 218, 159, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 30);
    ctx.lineTo(95, 58);
    ctx.lineTo(155, 42);
    ctx.lineTo(230, 88);
    ctx.stroke();
  } else if (style === 'deimos' || style === 'eris') {
    fillBase(style === 'deimos' ? '#6e3124' : '#3d2c4a', style === 'deimos' ? '#8c3d2b' : '#573c69', '#241421');
    ctx.strokeStyle = style === 'deimos' ? 'rgba(240, 148, 68, 0.75)' : 'rgba(136, 201, 87, 0.75)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      const sx = (i * 33) % w;
      const sy = (i * 21) % h;
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 25, sy + 18, sx + 48, sy - 10);
      ctx.stroke();
    }
  } else if (style === 'ceres' || style === 'kuva') {
    fillBase('#3c3534', '#262124', '#171419');
    ctx.strokeStyle = style === 'kuva' ? 'rgba(224, 90, 71, 0.85)' : 'rgba(110, 231, 159, 0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 29) % w, (i * 19) % h);
      ctx.lineTo((i * 29 + 34) % w, (i * 19 + 12) % h);
      ctx.stroke();
    }
  } else {
    fillBase(visual.accent || '#8fd8f5', visual.color || '#50b8e7', '#1a243b');
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(10,16,32,0.22)';
      ctx.fillRect(0, (i * 13 + seed * 7) % h, w, 5 + (i % 6));
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFresnelMaterial(hexColor, intensity = 1.05, power = 2.6) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uIntensity: { value: intensity },
      uPower: { value: power },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float f = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), uPower);
        gl_FragColor = vec4(uColor, clamp(f * uIntensity, 0.0, 0.92));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export class StarChart3DView {
  constructor({ container, onSelectPlanet, onSelectNode, isUiBlocking }) {
    this.container = container;
    this.onSelectPlanet = onSelectPlanet;
    this.onSelectNode = onSelectNode;
    this.isUiBlocking = isUiBlocking;

    this.clock = new THREE.Clock();
    this.active = true;
    this.regionLayer = 'origin';
    this.steelPath = Boolean(dataStore.userState.steelPath);
    this.isOrbiting = true;
    this.showPlanetLabels = true;

    this.planetEntries = new Map();
    this.planetHitMeshes = [];
    this.junctionEntries = [];
    this.planetLabelEls = new Map();

    this.activeNodesGroup = new THREE.Group();
    this.activeMissionNodeEntries = [];
    this.activeMissionHitMeshes = [];
    this.selectedPlanetId = null;
    this.selectedNodeId = null;
    this.hoveredPlanetId = null;
    this.hoveredNodeId = null;

    this.pointer = new THREE.Vector2(-999, -999);
    this.pointerDownPos = { x: 0, y: 0 };
    this.isPointerOverCanvas = false;
    this.raycaster = new THREE.Raycaster();

    this.defaultCamPos = new THREE.Vector3(0, 42, 78);
    this.defaultTarget = new THREE.Vector3(0, 0, 0);
    this.flyState = null;
    this.lastTrackedPos = new THREE.Vector3();

    this.glowTexGold = createRadialGlowTexture('rgba(255,248,224,0.95)', 'rgba(232,201,125,0.45)', 'rgba(217,140,62,0.1)', 128);
    this.glowTexCyan = createRadialGlowTexture('rgba(230,252,255,0.95)', 'rgba(110,231,249,0.42)', 'rgba(56,130,210,0.1)', 128);
    this.pulseTex = createRadialGlowTexture('rgba(255,255,255,1)', 'rgba(242,218,159,0.85)', 'rgba(110,231,249,0.15)', 64);

    this.initScene();
    this.initStarfield();
    this.initSolarCore();
    this.initReticles();
    this.loadRegionLayer('origin');
    this.bindEvents();
    this.animate();
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060913);
    this.scene.fog = new THREE.FogExp2(0x060913, 0.0024);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 480);
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.zoomSpeed = 1.15;
    this.controls.rotateSpeed = 0.72;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 165;
    this.controls.target.copy(this.defaultTarget);
    this.controls.addEventListener('start', () => {
      if (this.flyState) this.flyState = null;
    });

    this.scene.add(new THREE.HemisphereLight(0xd9e8ff, 0x181c2e, 1.0));
    const sunLight = new THREE.PointLight(0xffdfb0, 6.2, 200, 1.0);
    this.scene.add(sunLight);
    const keyDir = new THREE.DirectionalLight(0xcfe8ff, 0.9);
    keyDir.position.set(35, 45, 30);
    this.scene.add(keyDir);
    const goldRim = new THREE.DirectionalLight(0xd9b878, 0.65);
    goldRim.position.set(-40, -20, -35);
    this.scene.add(goldRim);

    this.orbitLinesGroup = new THREE.Group();
    this.planetsGroup = new THREE.Group();
    this.junctionsGroup = new THREE.Group();
    this.scene.add(this.orbitLinesGroup, this.planetsGroup, this.junctionsGroup, this.activeNodesGroup);
  }

  initStarfield() {
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup);

    const count = 2200;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const tints = [new THREE.Color('#ffffff'), new THREE.Color('#cceaff'), new THREE.Color('#f2da9f'), new THREE.Color('#7ca7d9')];
    for (let i = 0; i < count; i++) {
      const r = 85 + Math.random() * 150;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = tints[i % tints.length];
      const b = 0.5 + Math.random() * 0.5;
      col[i * 3] = c.r * b;
      col[i * 3 + 1] = c.g * b;
      col[i * 3 + 2] = c.b * b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starField = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.55,
        map: this.pulseTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.envGroup.add(this.starField);

    this.navGridGroup = new THREE.Group();
    this.navGridGroup.position.y = -2.5;
    this.scene.add(this.navGridGroup);
    [16, 30, 44, 58].forEach((r, idx) => {
      const pts = [];
      for (let i = 0; i <= 128; i++) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      this.navGridGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({
            color: idx % 2 === 0 ? 0xd9b878 : 0x4da8cc,
            transparent: true,
            opacity: 0.1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
    });
  }

  initSolarCore() {
    this.sunGroup = new THREE.Group();
    this.scene.add(this.sunGroup);

    this.sunMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCore: { value: new THREE.Color('#fff8e6') },
        uMid: { value: new THREE.Color('#f0be65') },
        uDeep: { value: new THREE.Color('#c25a24') },
      },
      vertexShader: `
        varying vec3 vNormal; varying vec3 vPos; varying vec3 vViewDir;
        void main() {
          vPos = position;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime; uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uDeep;
        varying vec3 vNormal; varying vec3 vPos; varying vec3 vViewDir;
        void main() {
          vec3 p = normalize(vPos) * 2.6;
          float n = sin(p.x * 2.4 + uTime * 0.9) * cos(p.y * 2.1 - uTime * 0.7) + 0.5 * sin(p.z * 3.2 + uTime * 1.2);
          float w = clamp(n * 0.45 + 0.52, 0.0, 1.0);
          float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 1.8);
          vec3 c = mix(mix(uDeep, uMid, w), uCore, clamp(w * 0.5 + fresnel * 0.9, 0.0, 1.0));
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });

    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(3.6, 48, 48), this.sunMaterial);
    this.sunGroup.add(this.sunMesh);

    const corona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexGold,
        color: 0xffd28a,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    corona.scale.set(22, 22, 1);
    this.sunGroup.add(corona);

    this.sunRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(5.3, 0.032, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0xd9b878, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending })
    );
    this.sunRing1.rotation.set(Math.PI * 0.42, 0.2, 0);
    this.sunGroup.add(this.sunRing1);

    this.sunRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(6.4, 0.02, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x6ee7f9, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending })
    );
    this.sunRing2.rotation.set(-Math.PI * 0.36, -0.35, 0.2);
    this.sunGroup.add(this.sunRing2);

    this.lotusEmblem3D = createExtrudedFactionMesh('FC_TENNO', 3.0, '#f2da9f');
    this.lotusEmblem3D.position.set(0, 5.7, 0);
    this.sunGroup.add(this.lotusEmblem3D);
  }

  initReticles() {
    const makeReticle = (innerR, outerR, colorHex) => {
      const g = new THREE.Group();
      const r1 = new THREE.Mesh(
        new THREE.RingGeometry(innerR, innerR + 0.08, 48),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const dGeo = new THREE.CircleGeometry(0.16, 4);
      const dMat = new THREE.MeshBasicMaterial({
        color: 0xfff6dd,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const d = new THREE.Mesh(dGeo, dMat);
        d.position.set(Math.cos(a) * outerR, Math.sin(a) * outerR, 0);
        g.add(d);
      }
      g.add(r1);
      g.visible = false;
      this.scene.add(g);
      return g;
    };

    this.hoverReticle = makeReticle(1.42, 1.68, 0xf2da9f);
    this.selectedReticle = makeReticle(1.52, 1.85, 0x6ee7f9);
    this.nodeReticle = makeReticle(0.24, 0.34, 0xf2da9f);
  }

  clearScenePlanets() {
    this.clearOnPlanetNodes();
    disposeObjectTree(this.planetsGroup);
    disposeObjectTree(this.orbitLinesGroup);
    disposeObjectTree(this.junctionsGroup);
    this.planetsGroup.clear();
    this.orbitLinesGroup.clear();
    this.junctionsGroup.clear();
    this.planetEntries.clear();
    this.planetHitMeshes = [];
    this.junctionEntries = [];
    const labelsLayer = document.getElementById('labels-layer');
    if (labelsLayer) labelsLayer.innerHTML = '';
    this.planetLabelEls.clear();
  }

  loadRegionLayer(layer = 'origin') {
    this.regionLayer = layer;
    this.selectedPlanetId = null;
    this.selectedNodeId = null;
    this.clearScenePlanets();

    const planets = dataStore.getPlanetsByLayer(layer);
    planets.forEach((p, idx) => this.createPlanetObject(p, idx + 1));
    this.updatePlanetPositions(0, 0);
    this.buildJunctionLines();
  }

  createPlanetObject(planet, seed) {
    const v = planet.visual;
    const group = new THREE.Group();
    const spinGroup = new THREE.Group();
    group.add(spinGroup);

    if (v.style === 'void') {
      const goldMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(v.color || '#f2da9f'),
        emissive: new THREE.Color(v.accent || '#d9b878'),
        emissiveIntensity: 0.45,
        metalness: 0.78,
        roughness: 0.2,
      });
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.8, 4), goldMat);
      top.position.y = 0.9;
      const bot = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.8, 4), goldMat);
      bot.rotation.x = Math.PI;
      bot.position.y = -0.9;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.055, 12, 64), goldMat);
      ring.rotation.x = Math.PI * 0.44;
      spinGroup.add(top, bot, core, ring);
    } else if (v.style === 'zariman') {
      const hullMat = new THREE.MeshStandardMaterial({
        color: 0x9ec4d4,
        emissive: 0x3b728c,
        emissiveIntensity: 0.42,
        metalness: 0.72,
        roughness: 0.28,
      });
      const hull = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.7, 6), hullMat);
      hull.rotation.z = -Math.PI / 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 1.55), hullMat);
      fin.position.x = -0.25;
      const tear = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.075, 14, 64),
        new THREE.MeshBasicMaterial({ color: 0x8fd8f5, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })
      );
      tear.rotation.y = Math.PI * 0.5;
      tear.position.x = -0.7;
      spinGroup.add(hull, fin, tear);
    } else if (v.style === 'kuva' || v.style === 'deimos' || v.style === 'asteroid') {
      const geo = new THREE.IcosahedronGeometry(v.size, 2);
      const posAttr = geo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i), vy = posAttr.getY(i), vz = posAttr.getZ(i);
        const d = 0.85 + 0.24 * Math.sin(vx * 3.1 + vy * 2.4 + vz * 2.9);
        posAttr.setXYZ(i, vx * d, vy * d, vz * d);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          map: createPlanetTexture(v, seed),
          emissive: new THREE.Color(v.color),
          emissiveIntensity: 0.35,
          roughness: 0.62,
          metalness: 0.3,
        })
      );
      spinGroup.add(mesh);
      if (v.style === 'kuva') {
        const armorRing = new THREE.Mesh(
          new THREE.TorusGeometry(v.size * 1.42, 0.11, 8, 24),
          new THREE.MeshStandardMaterial({ color: 0x3b2c2c, emissive: 0xe05a47, emissiveIntensity: 0.5, metalness: 0.8, roughness: 0.3 })
        );
        armorRing.rotation.x = Math.PI * 0.42;
        spinGroup.add(armorRing);
      }
    } else {
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(v.size, 36, 36),
        new THREE.MeshStandardMaterial({
          map: createPlanetTexture(v, seed),
          emissive: new THREE.Color(v.color),
          emissiveIntensity: 0.22,
          roughness: 0.45,
          metalness: 0.12,
        })
      );
      spinGroup.add(sphere);

      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(v.size * 1.12, 24, 24),
        createFresnelMaterial(v.accent || '#6ee7f9', 0.9, 2.7)
      );
      group.add(atmo);

      if (v.hasSaturnRing) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(v.size * 1.38, v.size * 2.35, 72),
          new THREE.MeshBasicMaterial({ map: createSaturnRingTexture(), side: THREE.DoubleSide, transparent: true, opacity: 0.82, depthWrite: false })
        );
        ring.rotation.set(Math.PI * 0.42, 0.18, 0);
        group.add(ring);
      } else if (v.hasVerticalRing) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(v.size * 1.36, v.size * 1.62, 64),
          new THREE.MeshBasicMaterial({ color: 0x6ee7f9, side: THREE.DoubleSide, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        ring.rotation.set(0.12, Math.PI * 0.46, 0);
        group.add(ring);
      }
    }

    const auraMat = new THREE.SpriteMaterial({
      map: planet.factionId === 'FC_OROKIN' ? this.glowTexGold : this.glowTexCyan,
      color: new THREE.Color(v.accent || '#d9b878'),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    auraMat.userData.sharedTexture = true;
    const aura = new THREE.Sprite(auraMat);
    aura.scale.set(v.size * 4.2, v.size * 4.2, 1);
    group.add(aura);

    const emblemSize = planet.bodyType === 'satellite' ? 0.92 : 1.38;
    const emblemKey = resolvePlanetEmblemKey(planet);
    const factionEmblem3D = createExtrudedFactionMesh(emblemKey, emblemSize);
    factionEmblem3D.position.set(0, v.size + 1.35, 0);
    group.add(factionEmblem3D);

    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(v.size * 1.48, 1.35), 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.userData.planetId = planet.id;
    group.add(hitMesh);
    this.planetHitMeshes.push(hitMesh);

    const segs = planet.bodyType === 'satellite' ? 64 : 128;
    const tiltEuler = new THREE.Euler(v.orbitTiltX || 0, 0, v.orbitTiltZ || 0);
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * v.orbitRadius, 0, Math.sin(a) * v.orbitRadius).applyEuler(tiltEuler));
    }
    const orbitLine = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({
        color: planet.bodyType === 'satellite' ? 0xd9b878 : 0x5c7299,
        transparent: true,
        opacity: planet.bodyType === 'satellite' ? 0.24 : 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.orbitLinesGroup.add(orbitLine);
    this.planetsGroup.add(group);

    const labelEl = document.createElement('div');
    labelEl.className = 'planet-float-label';
    labelEl.innerHTML = `<span>${planet.nameTc}</span><span class="en-sub">${planet.nameEn}</span>`;
    document.getElementById('labels-layer').appendChild(labelEl);
    this.planetLabelEls.set(planet.id, labelEl);

    this.planetEntries.set(planet.id, {
      data: planet,
      group,
      spinGroup,
      factionEmblem3D,
      orbitLine,
      tiltEuler,
      currentAngle: v.orbitAngle || 0,
      worldPos: new THREE.Vector3(),
    });
  }

  buildJunctionLines() {
    dataStore.junctionLinks.forEach(([srcId, dstId], idx) => {
      if (!this.planetEntries.has(srcId) || !this.planetEntries.has(dstId)) return;
      const segs = 26;
      const positions = new Float32Array((segs + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0xd9b878,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      this.junctionsGroup.add(line);

      const pulseMat = new THREE.SpriteMaterial({
        map: this.pulseTex,
        color: 0xf2da9f,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      pulseMat.userData.sharedTexture = true;
      const pulse = new THREE.Sprite(pulseMat);
      pulse.scale.set(0.65, 0.65, 1);
      this.junctionsGroup.add(pulse);

      this.junctionEntries.push({
        srcId,
        dstId,
        line,
        mat,
        pulse,
        pulseMat,
        segs,
        t: (idx * 0.19) % 1,
        speed: 0.14 + (idx % 4) * 0.03,
        archSign: idx % 2 === 0 ? 1 : -1,
      });
    });
    this.updateJunctionLines(0);
  }

  clearOnPlanetNodes() {
    disposeObjectTree(this.activeNodesGroup);
    this.activeNodesGroup.clear();
    this.activeMissionNodeEntries = [];
    this.activeMissionHitMeshes = [];
    this.hoveredNodeId = null;
    if (this.nodeReticle) this.nodeReticle.visible = false;
  }

  buildOnPlanetNodes(planetId) {
    this.clearOnPlanetNodes();
    const entry = this.planetEntries.get(planetId);
    const nodes = dataStore.getPlanetNodes(planetId);
    if (!entry || !nodes.length) return;

    this.activeNodesGroup.position.copy(entry.worldPos);
    const size = entry.data.visual.size;
    const shellRadius = size * 1.48 + 0.38;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const localPoints = [];

    nodes.forEach((node, idx) => {
      const yNorm = 0.64 - (idx / Math.max(nodes.length - 1, 1)) * 1.28;
      const radiusAtY = Math.sqrt(Math.max(0.08, 1 - yNorm * yNorm));
      const theta = goldenAngle * idx;
      const localPos = new THREE.Vector3(
        Math.cos(theta) * radiusAtY * shellRadius,
        yNorm * shellRadius,
        Math.sin(theta) * radiusAtY * shellRadius
      );
      localPoints.push(localPos);

      const isCleared = Boolean(dataStore.userState.clearedNodes[node.id]);
      let beaconColor = '#6ee7f9';
      if (node.category === 'boss') beaconColor = '#e05a47';
      else if (node.category === 'openworld' || node.category === 'hub') beaconColor = '#f2da9f';
      else if (node.category === 'junction') beaconColor = '#c4a8ff';
      else if (isCleared) beaconColor = '#d6f4ff';

      const nodeGroup = new THREE.Group();
      nodeGroup.position.copy(localPos);

      let coreGeo;
      if (node.category === 'boss') coreGeo = new THREE.OctahedronGeometry(0.18, 0);
      else if (node.category === 'openworld' || node.category === 'hub') coreGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 6);
      else if (node.category === 'junction') coreGeo = new THREE.ConeGeometry(0.16, 0.28, 4);
      else coreGeo = new THREE.OctahedronGeometry(0.13, 0);

      const coreMesh = new THREE.Mesh(
        coreGeo,
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(beaconColor),
          emissive: new THREE.Color(beaconColor),
          emissiveIntensity: isCleared ? 0.55 : 0.95,
          metalness: 0.4,
          roughness: 0.2,
        })
      );
      nodeGroup.add(coreMesh);

      const surfacePos = localPos.clone().normalize().multiplyScalar(size * 1.02);
      const stemGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), surfacePos.sub(localPos)]);
      nodeGroup.add(
        new THREE.Line(
          stemGeo,
          new THREE.LineBasicMaterial({ color: new THREE.Color(beaconColor), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending })
        )
      );

      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), new THREE.MeshBasicMaterial({ visible: false }));
      hit.userData.nodeId = node.id;
      hit.userData.planetId = planetId;
      nodeGroup.add(hit);
      this.activeMissionHitMeshes.push(hit);

      this.activeNodesGroup.add(nodeGroup);
      this.activeMissionNodeEntries.push({ nodeId: node.id, node, group: nodeGroup, coreMesh, localPos });
    });

    // Surface path web connecting nearest mission nodes
    const pathVerts = [];
    for (let i = 0; i < localPoints.length; i++) {
      const dists = localPoints
        .map((p, j) => ({ j, d: localPoints[i].distanceTo(p) }))
        .filter((x) => x.j > i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      for (const nb of dists) {
        const pA = localPoints[i];
        const pB = localPoints[nb.j];
        const midPt = pA.clone().add(pB).multiplyScalar(0.5).normalize().multiplyScalar(shellRadius * 1.03);
        const pts = new THREE.QuadraticBezierCurve3(pA, midPt, pB).getPoints(8);
        for (let k = 0; k < pts.length - 1; k++) {
          pathVerts.push(pts[k].x, pts[k].y, pts[k].z, pts[k + 1].x, pts[k + 1].y, pts[k + 1].z);
        }
      }
    }
    if (pathVerts.length > 0) {
      const pathGeo = new THREE.BufferGeometry();
      pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(pathVerts, 3));
      this.activeNodesGroup.add(
        new THREE.LineSegments(
          pathGeo,
          new THREE.LineBasicMaterial({
            color: this.steelPath ? 0xe05a47 : 0x6ee7f9,
            transparent: true,
            opacity: 0.4,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
    }
  }

  focusPlanet(planetId, targetNodeId = null) {
    const planet = dataStore.getPlanet(planetId);
    if (!planet) return;
    if (planet.layer !== this.regionLayer) {
      this.loadRegionLayer(planet.layer);
    }

    this.selectedPlanetId = planetId;
    this.selectedNodeId = targetNodeId;
    this.buildOnPlanetNodes(planetId);

    let preferDir = null;
    if (targetNodeId) {
      const mEntry = this.activeMissionNodeEntries.find((m) => m.nodeId === targetNodeId);
      if (mEntry) preferDir = mEntry.localPos.clone().normalize();
    }
    this.flyToPlanet(planetId, preferDir);
  }

  focusNode(nodeId) {
    const node = dataStore.getNode(nodeId);
    if (!node) return;
    if (this.selectedPlanetId !== node.planetId) {
      this.focusPlanet(node.planetId, nodeId);
      return;
    }
    this.selectedNodeId = nodeId;
    const mEntry = this.activeMissionNodeEntries.find((m) => m.nodeId === nodeId);
    if (mEntry) {
      this.flyToPlanet(node.planetId, mEntry.localPos.clone().normalize());
    }
  }

  flyToPlanet(planetId, preferDir = null) {
    const entry = this.planetEntries.get(planetId);
    if (!entry) return;
    const pos = entry.worldPos;
    const size = entry.data.visual.size;

    const dir = preferDir
      ? preferDir.clone().normalize()
      : new THREE.Vector3().subVectors(this.camera.position, pos).normalize();
    if (dir.lengthSq() < 0.01) dir.set(0.3, 0.35, 1).normalize();
    dir.y = Math.max(0.15, Math.min(0.48, dir.y));
    dir.normalize();

    const dist = Math.max(size * 5.2, 6.2);
    const destCam = pos.clone().addScaledVector(dir, dist);
    const rightVec = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const offset = window.innerWidth > 900 ? rightVec.multiplyScalar(dist * 0.16) : new THREE.Vector3();

    this.flyState = {
      planetId,
      elapsed: 0,
      duration: 0.95,
      startCam: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      destCam,
      destTarget: pos.clone().add(offset),
    };
    this.lastTrackedPos.copy(pos);
  }

  resetView() {
    this.selectedPlanetId = null;
    this.selectedNodeId = null;
    this.selectedReticle.visible = false;
    this.clearOnPlanetNodes();
    this.flyState = {
      planetId: null,
      elapsed: 0,
      duration: 0.95,
      startCam: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      destCam: this.defaultCamPos.clone(),
      destTarget: this.defaultTarget.clone(),
    };
  }

  setSteelPath(enabled) {
    this.steelPath = Boolean(enabled);
    if (this.selectedPlanetId) {
      this.buildOnPlanetNodes(this.selectedPlanetId);
    }
  }

  setActive(isActive) {
    this.active = isActive;
    const labelsLayer = document.getElementById('labels-layer');
    if (labelsLayer) {
      labelsLayer.classList.toggle('visible', isActive && this.showPlanetLabels);
    }
    if (!isActive) {
      const tooltip = document.getElementById('hover-tooltip');
      if (tooltip) tooltip.classList.remove('visible');
    }
  }

  updatePlanetPositions(delta, elapsed) {
    for (const entry of this.planetEntries.values()) {
      if (entry.data.bodyType === 'satellite' && entry.data.parentId) continue;
      if (this.isOrbiting) entry.currentAngle += (entry.data.visual.orbitSpeed || 0.01) * delta;
      entry.spinGroup.rotation.y += 0.2 * delta;
      entry.factionEmblem3D.quaternion.copy(this.camera.quaternion);
      entry.factionEmblem3D.rotateY(Math.sin(elapsed * 1.2 + entry.currentAngle * 2) * 0.4);
      const liftY = this.selectedPlanetId === entry.data.id ? entry.data.visual.size + 2.0 : entry.data.visual.size + 1.3;
      entry.factionEmblem3D.position.y = liftY + Math.sin(elapsed * 2.2 + entry.currentAngle) * 0.1;

      const r = entry.data.visual.orbitRadius;
      entry.worldPos.set(Math.cos(entry.currentAngle) * r, 0, Math.sin(entry.currentAngle) * r).applyEuler(entry.tiltEuler);
      entry.group.position.copy(entry.worldPos);
    }

    for (const entry of this.planetEntries.values()) {
      if (entry.data.bodyType !== 'satellite' || !entry.data.parentId) continue;
      if (this.isOrbiting) entry.currentAngle += (entry.data.visual.orbitSpeed || 0.05) * delta;
      entry.spinGroup.rotation.y += 0.3 * delta;
      entry.factionEmblem3D.quaternion.copy(this.camera.quaternion);
      entry.factionEmblem3D.position.y = entry.data.visual.size + 1.1 + Math.sin(elapsed * 2.4) * 0.08;

      const parent = this.planetEntries.get(entry.data.parentId);
      const parentPos = parent ? parent.worldPos : new THREE.Vector3();
      entry.orbitLine.position.copy(parentPos);

      const r = entry.data.visual.orbitRadius;
      const local = new THREE.Vector3(Math.cos(entry.currentAngle) * r, 0, Math.sin(entry.currentAngle) * r).applyEuler(entry.tiltEuler);
      entry.worldPos.copy(parentPos).add(local);
      entry.group.position.copy(entry.worldPos);
    }
  }

  updateJunctionLines(delta) {
    const focusId = this.hoveredPlanetId || this.selectedPlanetId;
    const mid = new THREE.Vector3();
    const baseColor = new THREE.Color(this.steelPath ? '#e05a47' : '#d9b878');
    const hiColor = new THREE.Color(this.steelPath ? '#ff9c87' : '#6ee7f9');

    for (const j of this.junctionEntries) {
      const src = this.planetEntries.get(j.srcId);
      const dst = this.planetEntries.get(j.dstId);
      if (!src || !dst) continue;
      const p0 = src.worldPos;
      const p2 = dst.worldPos;
      mid.addVectors(p0, p2).multiplyScalar(0.5);
      mid.y += Math.min(4.2, p0.distanceTo(p2) * 0.13) * j.archSign;

      const posAttr = j.line.geometry.attributes.position;
      for (let i = 0; i <= j.segs; i++) {
        const t = i / j.segs;
        const inv = 1 - t;
        posAttr.setXYZ(
          i,
          inv * inv * p0.x + 2 * inv * t * mid.x + t * t * p2.x,
          inv * inv * p0.y + 2 * inv * t * mid.y + t * t * p2.y,
          inv * inv * p0.z + 2 * inv * t * mid.z + t * t * p2.z
        );
      }
      posAttr.needsUpdate = true;

      j.t = (j.t + delta * j.speed) % 1;
      const inv = 1 - j.t;
      j.pulse.position.set(
        inv * inv * p0.x + 2 * inv * j.t * mid.x + j.t * j.t * p2.x,
        inv * inv * p0.y + 2 * inv * j.t * mid.y + j.t * j.t * p2.y,
        inv * inv * p0.z + 2 * inv * j.t * mid.z + j.t * j.t * p2.z
      );

      const connected = focusId && (j.srcId === focusId || j.dstId === focusId);
      j.mat.color.copy(connected ? hiColor : baseColor);
      const targetOp = focusId ? (connected ? 0.86 : 0.1) : 0.34;
      j.mat.opacity += (targetOp - j.mat.opacity) * Math.min(1, delta * 9 || 1);
      j.pulseMat.opacity = connected ? 1.0 : focusId ? 0.16 : 0.72;
      j.pulseMat.color.copy(connected ? hiColor : baseColor);
    }
  }

  updateCameraTransition(delta) {
    if (this.selectedPlanetId) {
      const entry = this.planetEntries.get(this.selectedPlanetId);
      if (entry) {
        const moveDelta = new THREE.Vector3().subVectors(entry.worldPos, this.lastTrackedPos);
        if (this.flyState && this.flyState.planetId === this.selectedPlanetId) {
          this.flyState.destCam.add(moveDelta);
          this.flyState.destTarget.add(moveDelta);
        } else {
          this.camera.position.add(moveDelta);
          this.controls.target.add(moveDelta);
        }
        this.activeNodesGroup.position.copy(entry.worldPos);
        this.lastTrackedPos.copy(entry.worldPos);
      }
    }

    if (this.flyState) {
      this.flyState.elapsed += delta;
      const t = Math.min(1, this.flyState.elapsed / this.flyState.duration);
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.camera.position.lerpVectors(this.flyState.startCam, this.flyState.destCam, ease);
      this.controls.target.lerpVectors(this.flyState.startTarget, this.flyState.destTarget, ease);
      if (t >= 1) this.flyState = null;
    }
  }

  formatLevels(levels) {
    const arr = this.steelPath ? levels?.steelPath : levels?.normal;
    if (!arr || (arr[0] === 0 && arr[1] === 0)) return '中繼／聚落';
    return arr[0] === arr[1] ? `Lv. ${arr[0]}` : `Lv. ${arr[0]}–${arr[1]}`;
  }

  updateHoverAndLabels(elapsed) {
    const tooltip = document.getElementById('hover-tooltip');
    let hoveredMission = null;

    if (this.isPointerOverCanvas && !this.isUiBlocking()) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      if (this.activeMissionHitMeshes.length > 0) {
        const hits = this.raycaster.intersectObjects(this.activeMissionHitMeshes, false);
        if (hits.length > 0) {
          this.hoveredNodeId = hits[0].object.userData.nodeId;
          hoveredMission = this.activeMissionNodeEntries.find((m) => m.nodeId === this.hoveredNodeId) || null;
        } else {
          this.hoveredNodeId = null;
        }
      }
      if (!hoveredMission) {
        const pHits = this.raycaster.intersectObjects(this.planetHitMeshes, false);
        this.hoveredPlanetId = pHits.length > 0 ? pHits[0].object.userData.planetId : null;
      } else {
        this.hoveredPlanetId = null;
      }
      this.renderer.domElement.style.cursor = hoveredMission || this.hoveredPlanetId ? 'pointer' : 'grab';
    } else {
      this.hoveredPlanetId = null;
      this.hoveredNodeId = null;
    }

    const activeNodeId = this.hoveredNodeId || this.selectedNodeId;
    const targetMission = activeNodeId ? this.activeMissionNodeEntries.find((m) => m.nodeId === activeNodeId) : null;
    if (targetMission) {
      const wp = new THREE.Vector3();
      targetMission.group.getWorldPosition(wp);
      this.nodeReticle.visible = true;
      this.nodeReticle.position.copy(wp);
      this.nodeReticle.quaternion.copy(this.camera.quaternion);
      this.nodeReticle.rotation.z = elapsed * 1.4;
    } else {
      this.nodeReticle.visible = false;
    }

    if (hoveredMission) {
      const wp = new THREE.Vector3();
      hoveredMission.group.getWorldPosition(wp);
      wp.project(this.camera);
      if (wp.z < 1) {
        tooltip.style.left = `${(wp.x * 0.5 + 0.5) * window.innerWidth}px`;
        tooltip.style.top = `${(-wp.y * 0.5 + 0.5) * window.innerHeight}px`;
        const n = hoveredMission.node;
        const emb = document.getElementById('tooltip-emblem');
        emb.innerHTML = getMissionIconSvg(n.category);
        emb.style.color = '#6ee7f9';
        document.getElementById('tooltip-title').textContent = n.nameTc;
        document.getElementById('tooltip-meta').textContent = `${n.missionTypeTc} · ${n.factionTc} · ${this.formatLevels(n.levels)}`;
        tooltip.classList.add('visible');
      }
      this.hoverReticle.visible = false;
    } else if (this.hoveredPlanetId) {
      const entry = this.planetEntries.get(this.hoveredPlanetId);
      if (entry) {
        const p = entry.data;
        this.hoverReticle.visible = true;
        this.hoverReticle.position.copy(entry.worldPos);
        this.hoverReticle.quaternion.copy(this.camera.quaternion);
        this.hoverReticle.scale.setScalar(p.visual.size * (1 + Math.sin(elapsed * 4) * 0.04));

        const proj = entry.worldPos.clone();
        proj.y += p.visual.size * 1.15;
        proj.project(this.camera);
        if (proj.z < 1) {
          tooltip.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
          tooltip.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight}px`;
          const emb = document.getElementById('tooltip-emblem');
          const embKey = resolvePlanetEmblemKey(p);
          emb.innerHTML = getFactionSvgMarkup(embKey, 22);
          emb.style.color = FACTION_COLORS[embKey] || FACTION_COLORS[p.factionId] || '#f2da9f';
          document.getElementById('tooltip-title').textContent = `${p.nameTc}  ${p.nameEn}`;
          const lvl = this.steelPath ? [p.levelRange[0] + 100, p.levelRange[1] + 100] : p.levelRange;
          document.getElementById('tooltip-meta').textContent = `${p.factionTc} · ${p.nodeIds.length} 個節點 · Lv.${lvl[0]}–${lvl[1]}`;
          tooltip.classList.add('visible');
        }
      }
    } else {
      this.hoverReticle.visible = false;
      tooltip.classList.remove('visible');
    }

    if (this.selectedPlanetId) {
      const entry = this.planetEntries.get(this.selectedPlanetId);
      if (entry) {
        this.selectedReticle.visible = true;
        this.selectedReticle.position.copy(entry.worldPos);
        this.selectedReticle.quaternion.copy(this.camera.quaternion);
        this.selectedReticle.scale.setScalar(entry.data.visual.size * (1 + Math.sin(elapsed * 2.5) * 0.03));
      }
    } else {
      this.selectedReticle.visible = false;
    }

    if (this.showPlanetLabels) {
      const proj = new THREE.Vector3();
      for (const [id, entry] of this.planetEntries.entries()) {
        const el = this.planetLabelEls.get(id);
        if (!el) continue;
        if (id === this.hoveredPlanetId || id === this.selectedPlanetId) {
          el.style.display = 'none';
          continue;
        }
        proj.copy(entry.worldPos);
        proj.y -= entry.data.visual.size * 1.05;
        proj.project(this.camera);
        if (proj.z < 1) {
          el.style.transform = `translate(${(proj.x * 0.5 + 0.5) * window.innerWidth}px, ${(-proj.y * 0.5 + 0.5) * window.innerHeight}px) translate(-50%, 6px)`;
          el.style.display = 'inline-flex';
        } else {
          el.style.display = 'none';
        }
      }
    }
  }

  bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.isPointerOverCanvas = true;
    });
    dom.addEventListener('pointerleave', () => {
      this.isPointerOverCanvas = false;
      this.pointer.set(-999, -999);
    });
    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });
    dom.addEventListener('pointerup', (e) => {
      if (!this.active || this.isUiBlocking()) return;
      if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 6) return;

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.activeMissionHitMeshes.length > 0) {
        const nodeHits = this.raycaster.intersectObjects(this.activeMissionHitMeshes, false);
        if (nodeHits.length > 0) {
          const nodeId = nodeHits[0].object.userData.nodeId;
          this.focusNode(nodeId);
          this.onSelectNode?.(nodeId);
          return;
        }
      }

      const planetHits = this.raycaster.intersectObjects(this.planetHitMeshes, false);
      if (planetHits.length > 0) {
        const planetId = planetHits[0].object.userData.planetId;
        this.focusPlanet(planetId);
        this.onSelectPlanet?.(planetId);
      }
    });

    window.addEventListener('resize', () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
  }

  animate = () => {
    requestAnimationFrame(this.animate);
    if (!this.active) return;

    const delta = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    this.sunMaterial.uniforms.uTime.value = elapsed;
    this.sunMesh.rotation.y += 0.14 * delta;
    this.sunRing1.rotation.z += 0.12 * delta;
    this.sunRing2.rotation.z -= 0.09 * delta;
    this.lotusEmblem3D.quaternion.copy(this.camera.quaternion);
    this.lotusEmblem3D.rotateY(Math.sin(elapsed * 1.1) * 0.45);
    this.lotusEmblem3D.position.y = 5.7 + Math.sin(elapsed * 1.8) * 0.2;

    this.starField.rotation.y -= 0.002 * delta;
    this.navGridGroup.rotation.y += 0.006 * delta;
    for (const m of this.activeMissionNodeEntries) {
      m.coreMesh.rotation.y += 1.15 * delta;
    }

    this.updatePlanetPositions(delta, elapsed);
    this.updateJunctionLines(delta);
    this.updateCameraTransition(delta);
    this.controls.update();
    this.updateHoverAndLabels(elapsed);
    this.renderer.render(this.scene, this.camera);
  };
}
