// Modularized Full-Vault Real WebGL 3D Engine (Three.js r128 bundled locally)
import { disposeObject3D as disposeObj3D } from "./dispose";
import { getSharedToonTextures, getSharedCharacterAssets, setOutlinesVisible } from "./character-style";
import { PortraitCaptureService } from "./portrait-capture";
import { detectMobileDevice, detectSoftwareWebGL, resolveQualityProfile } from "./quality";
import { createCoreRooms } from "./rooms/core-rooms";
import { createLivingRooms } from "./rooms/living-rooms";
import { createFacilityRooms } from "./rooms/facility-rooms";
import { createPrison3D } from "./rooms/exp-prison";
import { createBathhouse3D } from "./rooms/exp-bathhouse";
import { createFarm3D } from "./rooms/exp-farm";
import { createArmory3D } from "./rooms/exp-armory";
import { createRecycling3D } from "./rooms/exp-recycling";
import { createWorkshop3D } from "./rooms/exp-workshop";
import { createDataCenter3D } from "./rooms/exp-datacenter";
import { createMining3D } from "./rooms/exp-mining";
import { createOpsRooms3D } from "./rooms/exp-ops";
import { createWorld3D } from "./rooms/world";
import { ROOM_SPEC, getSharedAdapterMats, getSharedBoxGeo, getSharedPlaneGeo } from "./rooms/room-adapter";
import {
  DOOR_CENTER_Z_GAME,
  doorKeyFor,
  canDwellerOpenDoors,
  isNearDoorway,
} from "./door-logic";

export function createVault3DEngine(THREE, deps) {
  const {
    COLS,
    ROWS = 12,
    ROOM_TYPES,
    getState,
    getRoomById,
    getOutfit,
    getLayout,
    getSelectedDwellerId,
    getGlobalT,
    getDoorOpenAnim,
    getFpsActor,
    onSyncModalControls,
    onRefreshModalButtons,
    isFpsOpen,
    isRoomPowered,
    getRoomPowerStatus,
    toast,
    sfx,
  } = deps;
  const checkRoomPowerStatus = (r) => {
    if (!r) return 'on';
    if (r.manualOff) return 'manualOff';
    if (typeof getRoomPowerStatus === 'function') return getRoomPowerStatus(r) || 'on';
    if (typeof isRoomPowered === 'function') return isRoomPowered(r) ? 'on' : 'shed';
    return 'on';
  };
  const checkRoomPowered = (r) => checkRoomPowerStatus(r) === 'on';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const state = new Proxy({}, {
    get(_, prop) { return getState()?.[prop]; },
    set(_, prop, val) { const s = getState(); if (s) s[prop] = val; return true; }
  });
  const layout = new Proxy({}, {
    get(_, prop) { return getLayout()?.[prop]; }
  });
  let currentQualityTier = deps.initialQualityTier || "auto";
  let currentCharacterStyle = deps.initialCharacterStyle === "anime" ? "anime" : "chibi";
  const portraitService = new PortraitCaptureService(THREE);
  const shouldShowOutlines = () => (elev3d.qualityProfile?.effectiveTier || "high") !== "low";

  // ==================== UNIFIED FULL-VAULT REAL WEBGL 3D ENGINE (Three.js) ====================
  // === UNIFIED ARCHITECTURAL & CHARACTER SCALE STANDARD (1 unit = 1 meter) ===
  const VAULT_FLOOR_THICK = 0.10;
  const VAULT_CEIL_THICK = 0.10; // 0.10 + 0.10 = 0.20m slab -> exact 2.80m clear height in 3.00m total height
  const VAULT_WALL_THICK = 0.25; // 25cm single wall thickness (merged shared wall between adjacent rooms = 0.25m total)
  const VAULT_CLEAR_W = 4.0;     // 4.00m clear interior width per cell
  const VAULT_CLEAR_D = 4.0;     // 4.00m clear interior depth
  const VAULT_OUTER_W = 4.5;     // 4.50m outer width standalone (4.00 + 0.25*2)
  const VAULT_OUTER_D = 4.25;     // 4.25m outer depth (4.00 clear + 0.25 back wall)
  const DWELLER_STD_HEIGHT_M = 1.60;
  const DWELLER_HEIGHT_RATIO = 0.42; // calibrated to perspective interior wall height so 2D sprites never dwarf 3D furniture
  const ROOM_DEPTHS = {
    door: 4.25,
    power: 4.25,
    water: 4.25,
    diner: 4.25,
    quarters: 4.25,
    medbay: 4.25,
    science: 4.25,
    gym: 4.25,
    radio: 4.25,
    storage: 4.25
  };
  function getRoomDepth3D(room, d) {
    if (room && typeof room.depth === 'number' && room.depth > 1.5) return room.depth;
    if (room && room.type && ROOM_DEPTHS[room.type]) return ROOM_DEPTHS[room.type];
    return VAULT_OUTER_D;
  }
  function hasAdjacentRoom(room, side) {
    if (!room || typeof state === 'undefined' || !state.rooms) return false;
    const targetCol = side === 'left' ? (room.col - 1) : (room.col + (room.width || 1));
    return state.rooms.some(other =>
      other.id !== room.id &&
      other.row === room.row &&
      targetCol >= other.col &&
      targetCol < other.col + (other.width || 1)
    );
  }
  function getDwellerVisualHeight() {
    return layout.cellH * DWELLER_HEIGHT_RATIO;
  }
  function getDwellerHeightScale(d) {
    if (!d) return 1;
    if (d.uniqueLook === 'ellen' || d.name === '艾莲' || d.uniqueLook === 'yuuka' || d.name === '优香') return 1;
    // Subtle deterministic adult height variance (1.68m - 1.86m -> 0.96 - 1.06)
    const seed = ((d.id || 1) * 37) % 11;
    return 0.96 + (seed / 10) * 0.10;
  }

  const elev3d = {
    available: false,
    dwellersGroup: null,
    dwellerMeshes: new Map(),
    monsterMeshes: new Map(),
    customGLBTemplate: null,
    customGLBName: '',
    renderer: null,
    scene: null,
    inlineCam: null,
    modalCam: null,
    orthoMode: false,
    roomsGroup: null,
    mats: null,
    animRefs: [],
    doorRegistry: new Map(),
    _activeDoorHandles: null,
    elevRig: null,
    roomSig: '',
    roomEntries: new Map(),
    surfaceEntry: null,
    shaftEntry: null,
    shaftSig: '',
    occGroup: null,
    occMat: null,
    occSig: '',
    minRow: 0,
    maxRow: 2,
    UNIT_W: 4.5,
    UNIT_H: 3.0,
    UNIT_D: 2.4,
    lastY: 1,
    doorProg: 0.5,
    modalDoorOpen: true,
    modalOpen: false,
    modalFocusRoomId: null, // null = full vault panorama
    theta: 0.34,
    phi: 0.14,
    radius: 18,
    targetX: 0,
    targetY: -3.39,
    lastRenderT: performance.now(),
    inlineW: 0,
    inlineH: 0,
    fpsW: 0,
    fpsH: 0,
    modalW: 0,
    modalH: 0,
    lightPool: [],
    _interiorLights: [],
    _lastShadowMs: 0,
    _shadowDirty: true,
    _compiledOnce: false,
    _openDoorSet: new Set(),
    _lastRigRow: NaN,
    _lastRigDoorProg: NaN,
    _floorLabelEl: null,
    _lastFloorLabel: '',
    _roomsScaleX: 1,
    _baseAmbientIntensity: 0.14,
    _inlineAmbientBoost: 0,
    _lastSkyKey: '',
    _fastRoomState: null
  };

  function elev3dReady() {
    return elev3d.available && elev3d.renderer && elev3d.scene;
  }

  function roomCellBounds3D(row) {
    const H = elev3d.UNIT_H;
    if (row === 0) return { h: H * 0.88, yMid: H * 0.44, yTop: H * 0.88, yBot: 0 };
    return { h: H, yMid: -(row - 0.5) * H, yTop: -(row - 1) * H, yBot: -row * H };
  }


  function initElev3D() {
    if (typeof THREE === 'undefined') return;
    try {
      const isSwGl = detectSoftwareWebGL();
      const isMobile = detectMobileDevice();
      const qProfileInit = resolveQualityProfile(currentQualityTier, isSwGl, 4, isMobile);
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: qProfileInit.antialias, preserveDrawingBuffer: false });
      const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 4;
      const qProfile = resolveQualityProfile(currentQualityTier, isSwGl, maxAniso, isMobile);
      elev3d.qualityProfile = qProfile;
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qProfile.pixelRatioCap));
      renderer.shadowMap.enabled = qProfile.shadows;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.localClippingEnabled = true;
      renderer.setSize(640, 360, false);

      const scene = new THREE.Scene();
      const inlineCam = new THREE.PerspectiveCamera(28, 1.8, 0.1, 140);
      const modalCam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 140);

      // Global three-point industrial vault lighting (calibrated for sRGB + NoToneMapping)
      const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.14);
      scene.add(hemiLight);
      elev3d.hemiLight = hemiLight;
      const keyLight = new THREE.DirectionalLight(0xfff7ed, 0.24);
      keyLight.position.set(10, 14, 18);
      keyLight.castShadow = qProfile.shadows;
      elev3d.keyLight = keyLight;
      keyLight.shadow.mapSize.width = qProfile.shadowMapSize || 512;
      keyLight.shadow.mapSize.height = qProfile.shadowMapSize || 512;
      keyLight.shadow.camera.left = -22;
      keyLight.shadow.camera.right = 22;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -20;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 65;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x4ade80, 0.08);
      rimLight.position.set(-14, 5, -6);
      scene.add(rimLight);
      elev3d.rimLight = rimLight;

      // Fixed-count PointLight pool so adding/removing rooms never triggers WebGL shader recompiles
      const lightPool = [];
      for (let i = 0; i < 4; i++) {
        const pl = new THREE.PointLight(0xfff1d6, 0, 10, 1.2);
        pl.visible = i < qProfile.maxLights;
        scene.add(pl);
        lightPool.push(pl);
      }
      elev3d.lightPool = lightPool;

      const mk = (c, m=0.35, r=0.55, extra={}) => new THREE.MeshStandardMaterial(Object.assign({ color:c, metalness:m, roughness:r }, extra));
      elev3d.mats = {
        steel: mk(0x475569, 0.72, 0.35),
        darkSteel: mk(0x1f2933, 0.65, 0.45),
        lightSteel: mk(0x64748b, 0.75, 0.3),
        rail: mk(0x94a3b8, 0.88, 0.22),
        yellow: mk(0xeab308, 0.35, 0.42),
        amber: mk(0xf59e0b, 0.3, 0.45),
        copper: mk(0xb45309, 0.72, 0.32),
        concrete: mk(0x1a2228, 0.1, 0.88),
        cable: mk(0xcbd5e1, 0.9, 0.2),
        cabWall: mk(0x6b5b3e, 0.45, 0.5),
        wood: mk(0x7c4a21, 0.08, 0.78),
        crate: mk(0x926234, 0.08, 0.8),
        military: mk(0x3f4f32, 0.25, 0.68),
        bluePipe: mk(0x0284c7, 0.55, 0.32),
        redLeather: mk(0x991b1b, 0.15, 0.55),
        whiteTile: mk(0xdcebe6, 0.08, 0.4),
        mintBack: mk(0x12322b, 0.12, 0.75),
        dinerBack: mk(0x3b2619, 0.12, 0.75),
        powerBack: mk(0x2d2712, 0.15, 0.75),
        waterBack: mk(0x0e2838, 0.15, 0.72),
        quarterBack: mk(0x2b1d38, 0.1, 0.82),
        gymBack: mk(0x2d1828, 0.15, 0.75),
        radioBack: mk(0x112d33, 0.2, 0.72),
        storageBack: mk(0x292016, 0.15, 0.82),
        doorBack: mk(0x26313a, 0.3, 0.68),
        rubber: mk(0x14171a, 0.05, 0.95),
        glass: mk(0xfef3c7, 0.1, 0.1, { transparent:true, opacity:0.28, emissive:0x78350f, emissiveIntensity:0.1 }),
        waterGlass: mk(0x38bdf8, 0.12, 0.1, { transparent:true, opacity:0.32, emissive:0x0284c7, emissiveIntensity:0.12 }),
        waterCore: mk(0x0ea5e9, 0.2, 0.18, { transparent:true, opacity:0.75, emissive:0x0369a1, emissiveIntensity:0.18 }),
        glowYellow: mk(0xfef08a, 0.1, 0.2, { emissive:0xfacc15, emissiveIntensity:0.7 }),
        glowGreen: mk(0x86efac, 0.1, 0.2, { emissive:0x22c55e, emissiveIntensity:0.65 }),
        glowRed: mk(0xfca5a5, 0.1, 0.2, { emissive:0xef4444, emissiveIntensity:0.78 }),
        glowCyan: mk(0x67e8f9, 0.1, 0.2, { emissive:0x06b6d4, emissiveIntensity:0.6 }),
        glowWarm: mk(0xfde68a, 0.1, 0.25, { emissive:0xf59e0b, emissiveIntensity:0.55 }),
        clothBlue: mk(0x1d4ed8, 0.08, 0.72),
        clothGreen: mk(0x15803d, 0.08, 0.78),
        clothPurple: mk(0x6b21a8, 0.08, 0.75),
        skin: mk(0xf0cfb0, 0.05, 0.75),
        flame: mk(0xf97316, 0.0, 0.3, { transparent:true, opacity:0.88, emissive:0xea580c, emissiveIntensity:0.9 })
      };

      const roomsGroup = new THREE.Group();
      roomsGroup.matrixAutoUpdate = false;
      roomsGroup.updateMatrix();
      scene.add(roomsGroup);
      const dwellersGroup = new THREE.Group();
      roomsGroup.add(dwellersGroup);
      elev3d.dwellersGroup = dwellersGroup;

      elev3d.renderer = renderer;
      elev3d.scene = scene;
      elev3d.inlineCam = inlineCam;
      elev3d.modalCam = modalCam;
      elev3d.roomsGroup = roomsGroup;
      elev3d.available = true;

      const inlineHost = document.getElementById('inline3dLayer');
      if (inlineHost) {
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        inlineHost.appendChild(renderer.domElement);
      }

      if (typeof onSyncModalControls === 'function') onSyncModalControls();
    } catch (err) {
      console.error('[Vault3D] initElev3D failed:', err);
      elev3d.available = false;
    }
  }


  function getProtected3DAssets() {
    const protectedGeos = new Set();
    const protectedMats = new Set();
    const protectedTex = new Set();
    const collect = obj => {
      if (!obj || typeof obj !== 'object') return;
      if (obj.isMaterial) {
        protectedMats.add(obj);
        ['map','bumpMap','roughnessMap','metalnessMap','normalMap','emissiveMap','alphaMap'].forEach(k => {
          if (obj[k] && obj[k].isTexture) protectedTex.add(obj[k]);
        });
      } else if (obj.isTexture) {
        protectedTex.add(obj);
      }
    };
    if (elev3d._sharedGeos) {
      for (const g of elev3d._sharedGeos.values()) {
        if (g) protectedGeos.add(g);
      }
    }
    const charShared = getSharedCharacterAssets();
    for (const g of charShared.geos) protectedGeos.add(g);
    for (const m of charShared.mats) protectedMats.add(m);
    for (const t of charShared.texs) protectedTex.add(t);

    if (elev3d.mats) Object.values(elev3d.mats).forEach(collect);
    if (elev3d.occMat) protectedMats.add(elev3d.occMat);
    for (const mk of ['_blackoutMatShed', '_blackoutMatManual', '_blackoutMatAuto', '_sleepStripMat', '_emergMatRed', '_emergMatAmber', '_agedStripMat', '_trashBagMat', '_trashBoxMat']) {
      if (elev3d[mk]) protectedMats.add(elev3d[mk]);
    }
    for (const k of Object.keys(elev3d)) {
      if (!/Tex$/i.test(k)) continue;
      const pack = elev3d[k];
      if (!pack || typeof pack !== 'object') continue;
      Object.values(pack).forEach(v => {
        if (!v || typeof v !== 'object') return;
        if (Array.isArray(v)) {
          v.forEach(collect);
        } else {
          collect(v);
          if (!v.isMaterial && !v.isTexture) Object.values(v).forEach(collect);
        }
      });
    }
    for (const tex of getSharedToonTextures()) {
      if (tex) protectedTex.add(tex);
    }
    return { geos: protectedGeos, mats: protectedMats, texs: protectedTex };
  }


  function disposeObject3D(root) {
    disposeObj3D(root, getProtected3DAssets());
  }

  function applyQualityTier(tier) {
    currentQualityTier = tier || "auto";
    if (!elev3dReady()) return null;
    const isSwGl = detectSoftwareWebGL();
    const isMobile = detectMobileDevice();
    const maxAniso = elev3d.renderer.capabilities?.getMaxAnisotropy?.() || 4;
    const profile = resolveQualityProfile(currentQualityTier, isSwGl, maxAniso, isMobile);
    elev3d.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap));
    elev3d.renderer.shadowMap.enabled = profile.shadows;
    if (elev3d.keyLight) {
      elev3d.keyLight.castShadow = profile.shadows;
      const targetSz = profile.shadowMapSize || 512;
      if (elev3d.keyLight.shadow.mapSize.width !== targetSz) {
        elev3d.keyLight.shadow.mapSize.width = targetSz;
        elev3d.keyLight.shadow.mapSize.height = targetSz;
        if (elev3d.keyLight.shadow.map) {
          elev3d.keyLight.shadow.map.dispose();
          elev3d.keyLight.shadow.map = null;
        }
      }
    }
    if (Array.isArray(elev3d.lightPool)) {
      elev3d.lightPool.forEach((pl, idx) => {
        pl.visible = idx < profile.maxLights;
        if (!pl.visible) pl.intensity = 0;
      });
    }
    elev3d._shadowDirty = true;
    elev3d.renderer.shadowMap.needsUpdate = profile.shadows;
    elev3d.qualityProfile = profile;
    const showOutlines = profile.effectiveTier !== 'low';
    for (const entry of elev3d.dwellerMeshes.values()) {
      setOutlinesVisible(entry.obj, showOutlines);
    }
    return profile;
  }

  function setCharacterStyle(style) {
    const next = style === 'anime' ? 'anime' : 'chibi';
    if (next === currentCharacterStyle) return currentCharacterStyle;
    currentCharacterStyle = next;
    portraitService.clearCache();
    syncVault3DDwellers();
    return currentCharacterStyle;
  }

  function getCharacterStyle() {
    return currentCharacterStyle;
  }

  function captureDwellerPortrait(dweller) {
    if (!dweller) return null;
    const outfit = getOutfit(dweller.outfit || 'vault');
    const isYuuka = dweller.uniqueLook === 'yuuka' || dweller.name === '优香';
    const glbClone = (isYuuka && typeof createYuukaPortraitClone === 'function') ? createYuukaPortraitClone() : null;
    return portraitService.captureDwellerPortrait(dweller, currentCharacterStyle, outfit, shouldShowOutlines(), glbClone);
  }

  function clearPortraitCache() {
    portraitService.clearCache();
  }

  function makeVaultShell(w, h, d, backMat) {
    const m = elev3d.mats;
    const g = new THREE.Group();
    // Recessed back wall
    const back = new THREE.Mesh(getSharedBoxGeo(THREE, elev3d, w, h, 0.14), backMat);
    back.position.set(0, 0, -d * 0.5 + 0.07);
    back.receiveShadow = true;
    g.add(back);

    // Floor slab + ceiling slab
    const floor = new THREE.Mesh(getSharedBoxGeo(THREE, elev3d, w, 0.16, d), m.darkSteel);
    floor.position.set(0, -h * 0.5 + 0.08, 0);
    floor.receiveShadow = true; floor.castShadow = true;
    g.add(floor);

    const ceil = new THREE.Mesh(getSharedBoxGeo(THREE, elev3d, w, 0.14, d), m.steel);
    ceil.position.set(0, h * 0.5 - 0.07, 0);
    ceil.castShadow = true;
    g.add(ceil);

    // Left / right side bulkhead walls
    const sideGeo = getSharedBoxGeo(THREE, elev3d, 0.12, h, d);
    const lW = new THREE.Mesh(sideGeo, m.darkSteel);
    lW.position.set(-w * 0.5 + 0.06, 0, 0);
    const rW = new THREE.Mesh(sideGeo, m.darkSteel);
    rW.position.set(w * 0.5 - 0.06, 0, 0);
    g.add(lW, rW);

    // Subtle yellow front threshold trim strip
    const trim = new THREE.Mesh(getSharedBoxGeo(THREE, elev3d, w - 0.06, 0.055, 0.05), m.yellow);
    trim.position.set(0, -h * 0.5 + 0.03, d * 0.5 - 0.02);
    g.add(trim);

    // Upper ceiling light bar
    const lamp = new THREE.Mesh(getSharedBoxGeo(THREE, elev3d, Math.min(w * 0.45, 1.4), 0.05, 0.18), m.glowWarm);
    lamp.position.set(0, h * 0.5 - 0.17, 0.12);
    g.add(lamp);

    return g;
  }

  function addRoomUpgradeTrim(g, w, h, d, level) {
    if (level < 2) return;
    const m = elev3d.mats;
    const mat = level >= 3 ? m.glowYellow : m.amber;
    const strip = new THREE.Mesh(getSharedBoxGeo(THREE, elev3d, w - 0.12, 0.04, 0.05), mat);
    strip.position.set(0, h * 0.5 - 0.16, d * 0.5 - 0.02);
    g.add(strip);
  }

  function addIncidentEffects3D(g, w, h, d, incident) {
    if (!incident) return;
    const m = elev3d.mats;
    if (incident === 'fire') {
      const flames = [];
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22 + (i % 2) * 0.08, 0.85, 7), m.flame);
        cone.position.set((i - 1) * (w * 0.25), -h * 0.5 + 0.55, 0.25);
        g.add(cone);
        flames.push(cone);
      }
      elev3d.animRefs.push({ type: 'fire', flames });
    } else {
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), m.glowRed);
      beacon.position.set(0, h * 0.5 - 0.28, d * 0.35);
      g.add(beacon);
      elev3d.animRefs.push({ type: 'alarm', mesh: beacon });
    }
  }


  const roomCtx = {
    elev3d,
    makeVaultShell,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
    getRoomDepth3D,
    VAULT_WALL_THICK,
    VAULT_FLOOR_THICK,
    VAULT_CEIL_THICK,
  };

  const coreRooms = createCoreRooms(THREE, roomCtx);
  const livingRooms = createLivingRooms(THREE, roomCtx);
  const facilityRooms = createFacilityRooms(THREE, roomCtx);
  const world3d = createWorld3D(THREE, {
    elev3d,
    COLS,
    ROOM_TYPES,
    getState,
    getRoomById,
    getOutfit,
    getLayout,
    getSelectedDwellerId,
    getGlobalT,
    getCharacterStyle: () => currentCharacterStyle,
    getShowOutlines: shouldShowOutlines,
    isFpsOpen,
    roomCellBounds3D,
    getDwellerHeightScale,
    hasAdjacentRoom,
    disposeObject3D,
    onGLBCharacterReady: (charId) => {
      portraitService.clearCache();
      if (typeof deps.onGLBCharacterReady === 'function') deps.onGLBCharacterReady(charId);
    },
    onRefreshModalButtons,
    toast,
    sfx,
  });

  const buildRoomPrison3D = createPrison3D(THREE, roomCtx);
  const buildRoomBathhouse3D = createBathhouse3D(THREE, roomCtx);
  const buildRoomFarm3D = createFarm3D(THREE, roomCtx);
  const buildRoomArmory3D = createArmory3D(THREE, roomCtx);
  const buildRoomRecycling3D = createRecycling3D(THREE, roomCtx);
  const buildRoomWorkshop3D = createWorkshop3D(THREE, roomCtx);
  const buildRoomDataCenter3D = createDataCenter3D(THREE, roomCtx);
  const buildRoomMining3D = createMining3D(THREE, roomCtx);
  const { buildRoomEmergency3D, buildRoomRepair3D, buildRoomHvac3D } = createOpsRooms3D(THREE, roomCtx);

  const ROOM_BUILDER_REGISTRY = {
    door: coreRooms.buildRoomDoor3D,
    power: coreRooms.buildRoomPower3D,
    water: coreRooms.buildRoomWater3D,
    diner: coreRooms.buildRoomDiner3D,
    quarters: livingRooms.buildRoomQuarters3D,
    medbay: livingRooms.buildRoomMedbay3D,
    science: livingRooms.buildRoomScience3D,
    gym: facilityRooms.buildRoomGym3D,
    radio: facilityRooms.buildRoomRadio3D,
    storage: facilityRooms.buildRoomStorage3D,
    prison: buildRoomPrison3D,
    bathhouse: buildRoomBathhouse3D,
    farm: buildRoomFarm3D,
    armory: buildRoomArmory3D,
    recycling: buildRoomRecycling3D,
    workshop: buildRoomWorkshop3D,
    datacenter: buildRoomDataCenter3D,
    mining: buildRoomMining3D,
    emergency: buildRoomEmergency3D,
    repair: buildRoomRepair3D,
    hvac: buildRoomHvac3D,
  };

  const {
    buildElevatorShaftGroup3D,
    buildSurfaceWorld3D,
    makeProceduralDweller3D,
    makeCustomGLBDweller3D,
    loadCustomGLBFromFile,
    triggerGLBFilePicker,
    syncVault3DDwellers,
    loadYuukaGLB,
    isYuukaGLBReady,
    loadZombieGLB,
    isZombieGLBReady,
    createYuukaPortraitClone,
  } = world3d;

  function buildRoomMeshByType3D(room, UNIT_W, UNIT_D) {
    const { h, yMid } = roomCellBounds3D(room.row);
    const w = room.width * UNIT_W;
    const builder = ROOM_BUILDER_REGISTRY[room.type];
    const g = builder ? builder(room, w, h, UNIT_D) : makeVaultShell(w, h, UNIT_D, elev3d.mats.concrete);
    const cx = (room.col + room.width * 0.5 - COLS * 0.5) * UNIT_W;
    g.position.set(cx, yMid, 0);
    return g;
  }

  function rebuildAnimRefsCache() {
    const refs = [];
    if (elev3d.surfaceEntry && elev3d.surfaceEntry.anims) refs.push(...elev3d.surfaceEntry.anims);
    if (elev3d.shaftEntry && elev3d.shaftEntry.anims) refs.push(...elev3d.shaftEntry.anims);
    for (const entry of elev3d.roomEntries.values()) {
      if (entry.anims && entry.anims.length) {
        const cx = entry.obj ? entry.obj.position.x : 0;
        const cy = entry.obj ? entry.obj.position.y : 0;
        const halfW = entry.roomMeta ? ((entry.roomMeta.width || 1) * elev3d.UNIT_W * 0.5) : 3;
        for (const a of entry.anims) {
          a._cx = cx;
          a._cy = cy;
          a._halfW = halfW;
          refs.push(a);
        }
      }
    }
    elev3d.animRefs = refs;

    // Rebuild canonical automatic-door registry keyed by door:${row}:${colBoundary}
    const prevProg = new Map();
    for (const [k, d] of elev3d.doorRegistry.entries()) {
      prevProg.set(k, d.prog || 0);
    }
    const nextReg = new Map();
    const { UNIT_W } = elev3d;
    const registerDoor = (key, row, colBoundary, canOpen, handle) => {
      let rec = nextReg.get(key);
      if (!rec) {
        rec = {
          key,
          row,
          colBoundary,
          x: (colBoundary - COLS * 0.5) * UNIT_W,
          z: DOOR_CENTER_Z_GAME,
          canOpen: Boolean(canOpen),
          prog: prevProg.get(key) || 0,
          settled: false,
          handles: [],
        };
        nextReg.set(key, rec);
      } else if (canOpen) {
        rec.canOpen = true;
      }
      rec.handles.push(handle);
    };

    if (elev3d.shaftEntry && elev3d.shaftEntry.doors) {
      for (const h of elev3d.shaftEntry.doors) {
        if (!h.doorKey) continue;
        const parts = String(h.doorKey).split(':');
        const row = Number(parts[1]) || 0;
        const colB = Number(parts[2]) || 0;
        registerDoor(h.doorKey, row, colB, h.canOpen, h);
      }
    }
    for (const entry of elev3d.roomEntries.values()) {
      if (!entry.doors || !entry.doors.length || !entry.roomMeta) continue;
      const rm = entry.roomMeta;
      for (const h of entry.doors) {
        const colB = h.side === 'left' ? rm.col : (rm.col + (rm.width || 1));
        const key = h.doorKey || doorKeyFor(rm.row, colB);
        const canOpen = h.canOpen !== null && typeof h.canOpen === 'boolean'
          ? h.canOpen
          : hasAdjacentRoom(rm, h.side);
        registerDoor(key, rm.row, colB, canOpen, h);
      }
    }
    elev3d.doorRegistry = nextReg;
  }

  function getDoorOpenProgress(row, colBoundary) {
    const rec = elev3d.doorRegistry.get(doorKeyFor(row, colBoundary));
    if (!rec || !rec.canOpen) return 0;
    return rec.prog || 0;
  }

  function captureAnims(buildFn) {
    const prev = elev3d.animRefs;
    const prevDoors = elev3d._activeDoorHandles;
    const local = [];
    const localDoors = [];
    elev3d.animRefs = local;
    elev3d._activeDoorHandles = localDoors;
    let obj = null;
    try { obj = buildFn(); }
    finally {
      elev3d.animRefs = prev;
      elev3d._activeDoorHandles = prevDoors;
    }
    return { obj, anims: local, doors: localDoors };
  }

  function extractAndOptimizeSubtree(entry, factor = 0.42, rig = null) {
    const root = entry && entry.obj;
    if (!root) return [];

    // 1. Mark dynamic animation nodes + ancestors so static furniture/walls skip per-frame matrix math
    const dynamicSet = new Set();
    const markDyn = obj => {
      let cur = obj;
      while (cur && !dynamicSet.has(cur)) {
        dynamicSet.add(cur);
        if (cur === root) break;
        cur = cur.parent;
      }
    };
    if (Array.isArray(entry.anims)) {
      for (const a of entry.anims) {
        if (a.mesh) markDyn(a.mesh);
        if (a.rotPivot) markDyn(a.rotPivot);
        if (a.slidePivot) markDyn(a.slidePivot);
        if (Array.isArray(a.flames)) a.flames.forEach(markDyn);
        if (Array.isArray(a.arms)) {
          a.arms.forEach(arm => {
            if (arm.pivot) markDyn(arm.pivot);
            if (arm.piston) markDyn(arm.piston);
          });
        }
      }
    }
    if (Array.isArray(entry.doors)) {
      for (const h of entry.doors) {
        if (h.leafRear) markDyn(h.leafRear);
        if (h.leafFront) markDyn(h.leafFront);
        if (h.ledMesh) markDyn(h.ledMesh);
      }
    }
    if (rig) {
      markDyn(rig.cab);
      markDyn(rig.cw);
      markDyn(rig.sheavePivot);
      markDyn(rig.deflectorPivot);
      if (Array.isArray(rig.cables)) rig.cables.forEach(c => markDyn(c.mesh));
      if (Array.isArray(rig.carDoors)) rig.carDoors.forEach(d => { markDyn(d.leafRear); markDyn(d.leafFront); });
      if (Array.isArray(rig.shaftDoors)) rig.shaftDoors.forEach(sd => { markDyn(sd.leafRear); markDyn(sd.leafFront); });
    }

    root.updateMatrixWorld(true);
    const extractedLights = [];
    const rawLights = [];

    root.traverse(node => {
      if (!node) return;
      if (node.isPointLight) {
        const isCab = Boolean(rig && node.parent === rig.cab);
        let lx = 0, ly = 0, lz = 0;
        if (isCab) {
          lx = rig.shaftX || 0;
          ly = node.position.y;
          lz = node.position.z;
        } else {
          // Compute position in roomsGroup space once while world matrix is at current roomsGroup scale
          const invScale = 1 / Math.max(1e-4, elev3d.roomsGroup?.scale?.x || 1);
          const wp = new THREE.Vector3();
          node.getWorldPosition(wp);
          lx = wp.x * invScale;
          ly = wp.y;
          lz = wp.z;
        }
        extractedLights.push({
          x: lx,
          y: ly,
          z: lz,
          color: node.color ? node.color.getHex() : 0xfff1d6,
          intensity: node.userData?.srgbLightScaled ? node.intensity : node.intensity * factor,
          distance: node.distance || 10,
          decay: typeof node.decay === 'number' ? node.decay : 1,
          isCab,
          roomId: entry.roomMeta?.id ?? null,
        });
        rawLights.push(node);
        return;
      }
      if (node.isMesh && node.castShadow) {
        const mat = Array.isArray(node.material) ? node.material[0] : node.material;
        const isEmissive = mat && typeof mat.emissiveIntensity === 'number' && mat.emissiveIntensity > 0.25 && mat.emissive && mat.emissive.getHex() !== 0;
        let small = false;
        if (node.geometry) {
          if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere();
          if (node.geometry.boundingSphere && node.geometry.boundingSphere.radius < 0.28) small = true;
        }
        if ((mat && mat.transparent) || isEmissive || small) {
          node.castShadow = false;
        }
      }
      if (!dynamicSet.has(node)) {
        node.matrixAutoUpdate = false;
      }
    });

    for (const pl of rawLights) {
      if (pl.parent) pl.parent.remove(pl);
    }
    entry.lights = extractedLights;
    return extractedLights;
  }

  function rebuildInteriorLightsCache() {
    const all = [];
    if (elev3d.surfaceEntry && Array.isArray(elev3d.surfaceEntry.lights)) {
      all.push(...elev3d.surfaceEntry.lights);
    }
    if (elev3d.shaftEntry && Array.isArray(elev3d.shaftEntry.lights)) {
      all.push(...elev3d.shaftEntry.lights);
    }
    for (const entry of elev3d.roomEntries.values()) {
      if (Array.isArray(entry.lights)) all.push(...entry.lights);
    }
    elev3d._interiorLights = all;
  }

  function updateInteriorLightPool(focusX, focusY, focusZ, isInlineView = true, extraLight = null) {
    const pool = elev3d.lightPool;
    if (!Array.isArray(pool) || pool.length === 0) return;
    const maxActive = Math.min(pool.length, elev3d.qualityProfile?.maxLights ?? 2);
    const list = elev3d._interiorLights;
    const sx = elev3d._roomsScaleX || 1;
    const cabY = elev3d.elevRig?.cab ? elev3d.elevRig.cab.position.y : 0;

    // Top-K closest selection without sorting/array allocations
    const bestIdx = [-1, -1, -1, -1];
    const bestDist = [Infinity, Infinity, Infinity, Infinity];
    for (let i = 0; i < list.length; i++) {
      const desc = list[i];
      let roomLightLvl = 1;
      if (desc.roomId != null && typeof getRoomById === 'function') {
        const rm = getRoomById(desc.roomId);
        if (rm && typeof rm.lightLevel === 'number') {
          roomLightLvl = Math.max(0, Math.min(1, rm.lightLevel));
        }
      }
      if (roomLightLvl < 0.04) continue;
      const wx = desc.x * sx;
      const wy = desc.isCab ? (cabY + desc.y) : desc.y;
      const wz = desc.z;
      const dx = wx - focusX;
      const dy = wy - focusY;
      const dz = (wz - focusZ) * 0.6;
      const d2 = dx * dx + dy * dy + dz * dz;
      for (let k = 0; k < maxActive; k++) {
        if (d2 < bestDist[k]) {
          for (let m = maxActive - 1; m > k; m--) {
            bestDist[m] = bestDist[m - 1];
            bestIdx[m] = bestIdx[m - 1];
          }
          bestDist[k] = d2;
          bestIdx[k] = i;
          break;
        }
      }
    }

    let slotStart = 0;
    if (extraLight && maxActive > 0 && pool[0] && pool[0].visible) {
      const pl0 = pool[0];
      pl0.position.set(extraLight.x, extraLight.y, extraLight.z);
      if (pl0.color.getHex() !== extraLight.color) pl0.color.setHex(extraLight.color);
      pl0.intensity = extraLight.intensity;
      pl0.distance = extraLight.distance;
      pl0.decay = extraLight.decay;
      slotStart = 1;
    }

    for (let k = slotStart; k < pool.length; k++) {
      const pl = pool[k];
      const srcSlot = k - slotStart;
      const idx = k < maxActive ? bestIdx[srcSlot] : -1;
      if (idx < 0 || !pl.visible) {
        pl.intensity = 0;
        continue;
      }
      const desc = list[idx];
      let roomLightLvl = 1;
      if (desc.roomId != null && typeof getRoomById === 'function') {
        const rm = getRoomById(desc.roomId);
        if (rm && typeof rm.lightLevel === 'number') {
          roomLightLvl = Math.max(0, Math.min(1, rm.lightLevel));
        }
      }
      const wy = desc.isCab ? (cabY + desc.y) : desc.y;
      pl.position.set(desc.x * sx, wy, desc.z);
      if (pl.color.getHex() !== desc.color) pl.color.setHex(desc.color);
      pl.intensity = desc.intensity * roomLightLvl;
      pl.distance = desc.distance;
      pl.decay = desc.decay;
    }

    // In inline overview when many rooms share fewer dynamic point lights, lift ambient slightly for clarity
    const nextBoost = (isInlineView && list.length > maxActive) ? 0.075 : 0;
    if (nextBoost !== elev3d._inlineAmbientBoost && elev3d.hemiLight) {
      elev3d._inlineAmbientBoost = nextBoost;
      elev3d.hemiLight.intensity = elev3d._baseAmbientIntensity + nextBoost;
    }
  }

  function requestShadowUpdate(force = false) {
    if (!elev3dReady() || !elev3d.qualityProfile?.shadows) return;
    elev3d._shadowDirty = true;
    if (force) {
      elev3d._lastShadowMs = 0;
    }
  }

  function stepShadowRefresh(nowMs) {
    if (!elev3dReady() || !elev3d.qualityProfile?.shadows) return;
    const interval = elev3d.qualityProfile.shadowUpdateIntervalMs || 66;
    if (elev3d._shadowDirty || (nowMs - elev3d._lastShadowMs) >= interval) {
      elev3d.renderer.shadowMap.needsUpdate = true;
      elev3d._shadowDirty = false;
      elev3d._lastShadowMs = nowMs;
    }
  }

  function setRoomsScaleX(sx) {
    const rg = elev3d.roomsGroup;
    if (!rg) return;
    if (Math.abs(elev3d._roomsScaleX - sx) > 1e-5) {
      elev3d._roomsScaleX = sx;
      rg.scale.set(sx, 1, 1);
      rg.updateMatrix();
      rg.updateMatrixWorld(true);
    }
  }

  function attachRoomBlackoutOverlay3D(built, room, unitW, unitD, powerState) {
    const isManual = powerState === 'manualOff';
    const isAutoOff = powerState === 'autoOff';
    const rw = (room.width || 1) * unitW;
    const { h } = roomCellBounds3D(room.row);
    if (!elev3d._blackoutMatShed) {
      elev3d._blackoutMatShed = new THREE.MeshBasicMaterial({
        color: 0x100509,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      });
    }
    if (!elev3d._blackoutMatManual) {
      elev3d._blackoutMatManual = new THREE.MeshBasicMaterial({
        color: 0x060a12,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      });
    }
    if (!elev3d._blackoutMatAuto) {
      elev3d._blackoutMatAuto = new THREE.MeshBasicMaterial({
        color: 0x0b1526,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      });
    }
    if (!elev3d._sleepStripMat) {
      elev3d._sleepStripMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
    }
    if (!elev3d._emergMatRed) {
      elev3d._emergMatRed = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
    }
    if (!elev3d._emergMatAmber) {
      elev3d._emergMatAmber = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      });
    }
    // Note: built.obj is already positioned at (cx, yMid, 0), so use local coordinates!
    const zFront = unitD * 0.5 - 0.015;
    const innerW = Math.max(0.5, rw - 0.06);
    const innerH = Math.max(0.5, h - 0.20);
    const innerY = 0.02; // matches floorTop (+0.12) .. ceilBot (-0.08) midpoint
    const dimGeo = getSharedPlaneGeo(THREE, elev3d, innerW, innerH);
    const dimMat = isAutoOff
      ? elev3d._blackoutMatAuto
      : (isManual ? elev3d._blackoutMatManual : elev3d._blackoutMatShed);
    const dimMesh = new THREE.Mesh(dimGeo, dimMat);
    dimMesh.position.set(0, innerY, zFront);
    dimMesh.renderOrder = 6;
    dimMesh.matrixAutoUpdate = false;
    dimMesh.updateMatrix();
    built.obj.add(dimMesh);

    if (isAutoOff) {
      // Subtle calm slate-blue sleep strip at top edge (non-blinking) to distinguish autoOff
      const sleepW = Math.min(Math.max(0.7, rw * 0.44), rw - 0.5);
      const sleepGeo = getSharedBoxGeo(THREE, elev3d, sleepW, 0.045, 0.03);
      const sleepMesh = new THREE.Mesh(sleepGeo, elev3d._sleepStripMat);
      sleepMesh.position.set(0, h * 0.5 - 0.14, zFront + 0.01);
      sleepMesh.renderOrder = 7;
      sleepMesh.matrixAutoUpdate = false;
      sleepMesh.updateMatrix();
      built.obj.add(sleepMesh);
      return;
    }

    const barW = Math.min(Math.max(0.8, rw * 0.54), rw - 0.45);
    const barGeo = getSharedBoxGeo(THREE, elev3d, barW, 0.075, 0.06);
    const barMesh = new THREE.Mesh(barGeo, isManual ? elev3d._emergMatAmber : elev3d._emergMatRed);
    barMesh.position.set(0, h * 0.5 - 0.18, zFront + 0.02);
    barMesh.renderOrder = 7;
    built.obj.add(barMesh);
    built.anims.push({
      type: 'emergencyPulse',
      mesh: barMesh,
      phase: (room.id || 0) * 1.37,
      isManual,
    });
  }

  function attachRoomDynamicOverlays3D(built, room, unitW, unitD) {
    if (!room || room.type === 'elevator') return;
    const rw = (room.width || 1) * unitW;
    const { h } = roomCellBounds3D(room.row);
    const zFront = unitD * 0.5 - 0.022;
    const innerW = Math.max(0.5, rw - 0.08);
    const innerH = Math.max(0.5, h - 0.22);

    // 1. Calm standby motion-sensor dim overlay (distinct from blackout warnings)
    const sensorMat = new THREE.MeshBasicMaterial({
      color: 0x09111e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sensorGeo = getSharedPlaneGeo(THREE, elev3d, innerW, innerH);
    const sensorDimMesh = new THREE.Mesh(sensorGeo, sensorMat);
    sensorDimMesh.position.set(0, 0.02, zFront);
    sensorDimMesh.renderOrder = 5;
    sensorDimMesh.visible = false;
    sensorDimMesh.matrixAutoUpdate = false;
    sensorDimMesh.updateMatrix();
    built.obj.add(sensorDimMesh);

    // 2. Pale-yellow calm aging strip (distinct from flashing orange/red damaged)
    if (!elev3d._agedStripMat) {
      elev3d._agedStripMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
    }
    const stripW = Math.min(0.65, rw * 0.26);
    const agedGeo = getSharedBoxGeo(THREE, elev3d, stripW, 0.055, 0.035);
    const agedStripMesh = new THREE.Mesh(agedGeo, elev3d._agedStripMat);
    agedStripMesh.position.set(-rw * 0.5 + stripW * 0.5 + 0.16, h * 0.5 - 0.14, zFront + 0.014);
    agedStripMesh.renderOrder = 7;
    agedStripMesh.visible = false;
    agedStripMesh.matrixAutoUpdate = false;
    agedStripMesh.updateMatrix();
    built.obj.add(agedStripMesh);

    // 3. Household trash floor props (1..3 small bags/boxes)
    if (!elev3d._trashBagMat) {
      elev3d._trashBagMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.05 });
    }
    if (!elev3d._trashBoxMat) {
      elev3d._trashBoxMat = new THREE.MeshStandardMaterial({ color: 0xb48a5a, roughness: 0.9, metalness: 0.0 });
    }
    const bagGeo = getSharedBoxGeo(THREE, elev3d, 0.24, 0.20, 0.22);
    const boxGeo = getSharedBoxGeo(THREE, elev3d, 0.28, 0.18, 0.22);
    const baseY = -h * 0.5 + 0.22;
    const offsets = [
      { x: -rw * 0.32, z: unitD * 0.22, box: false, rotY: 0.3 },
      { x: -rw * 0.32 + 0.28, z: unitD * 0.26, box: true, rotY: -0.25 },
      { x: rw * 0.30, z: unitD * 0.22, box: false, rotY: -0.4 },
    ];
    const trashMeshes = offsets.map(cfg => {
      const m = new THREE.Mesh(cfg.box ? boxGeo : bagGeo, cfg.box ? elev3d._trashBoxMat : elev3d._trashBagMat);
      m.position.set(cfg.x, baseY, cfg.z);
      m.rotation.y = cfg.rotY;
      m.visible = false;
      m.castShadow = false;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      built.obj.add(m);
      return m;
    });

    built.dynOverlay = {
      sensorDimMesh,
      sensorMat,
      agedStripMesh,
      trashMeshes,
    };
  }

  function syncVault3DRoomStates() {
    if (!elev3dReady()) return;
    for (const [id, entry] of elev3d.roomEntries) {
      const dyn = entry?.dynOverlay;
      if (!dyn) continue;
      const room = typeof getRoomById === 'function' ? getRoomById(id) : null;
      if (!room) continue;

      const pwrState = checkRoomPowerStatus(room);
      const isPowered = pwrState === 'on' || room.type === 'power' || room.type === 'door';
      const hasIncident = Boolean(room.incident);
      const lightLvl = (typeof room.lightLevel === 'number' && Number.isFinite(room.lightLevel))
        ? Math.max(0, Math.min(1, room.lightLevel))
        : 1;

      // Soft sensor-off dim only for powered, non-incident rooms
      const dimAmt = (isPowered && !hasIncident && lightLvl < 0.98) ? (1 - lightLvl) * 0.28 : 0;
      if (dimAmt > 0.006) {
        dyn.sensorDimMesh.visible = true;
        if (Math.abs(dyn.sensorMat.opacity - dimAmt) > 0.004) {
          dyn.sensorMat.opacity = dimAmt;
        }
      } else {
        dyn.sensorDimMesh.visible = false;
      }

      // Aging bar (only when aged and NOT post-incident damaged or active incident)
      dyn.agedStripMesh.visible = Boolean(room.aged && !room.damaged && !hasIncident);

      // Floor trash bags/boxes (0..3)
      const cnt = Math.max(0, Math.min(3, Math.floor(room.trashCount || 0)));
      for (let i = 0; i < dyn.trashMeshes.length; i++) {
        dyn.trashMeshes[i].visible = i < cnt;
      }
    }
  }

  function isFastTopologyUnchanged(rooms) {
    const prev = elev3d._fastRoomState;
    if (!Array.isArray(prev) || prev.length !== rooms.length) return false;
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      const p = prev[i];
      const incType = r.incident ? r.incident.type : '';
      const pwrState = checkRoomPowerStatus(r);
      const manFlag = r.manualOff ? 1 : 0;
      const dmgFlag = r.damaged ? 1 : 0;
      const dw = Array.isArray(r.doorWeapons) ? r.doorWeapons.join(',') : '';
      if (
        p.id !== r.id ||
        p.type !== r.type ||
        p.col !== r.col ||
        p.row !== r.row ||
        p.width !== r.width ||
        p.level !== r.level ||
        p.inc !== incType ||
        p.pwr !== pwrState ||
        p.man !== manFlag ||
        p.dmg !== dmgFlag ||
        p.mode !== (r.mode || '') ||
        p.dw !== dw
      ) {
        return false;
      }
    }
    return true;
  }

  function syncVault3DRooms() {
    if (!elev3dReady()) return;
    const rooms = state.rooms || [];
    if (isFastTopologyUnchanged(rooms)) return;
    elev3d._fastRoomState = rooms.map(r => ({
      id: r.id,
      type: r.type,
      col: r.col,
      row: r.row,
      width: r.width,
      level: r.level,
      inc: r.incident ? r.incident.type : '',
      pwr: checkRoomPowerStatus(r),
      man: r.manualOff ? 1 : 0,
      dmg: r.damaged ? 1 : 0,
      mode: r.mode || '',
      dw: Array.isArray(r.doorWeapons) ? r.doorWeapons.join(',') : '',
    }));

    const adjFlag = r => `${hasAdjacentRoom(r, 'left') ? 1 : 0}${hasAdjacentRoom(r, 'right') ? 1 : 0}`;
    const sig = rooms.map(r => `${r.id}:${r.type}:${r.col}:${r.row}:${r.width}:${r.level}:${r.incident ? r.incident.type : ''}:${checkRoomPowerStatus(r)}:${r.manualOff ? 1 : 0}:${r.damaged ? 1 : 0}:${r.mode || ''}:${Array.isArray(r.doorWeapons) ? r.doorWeapons.join(',') : ''}:${adjFlag(r)}`).join('|');
    if (sig === elev3d.roomSig) return;
    elev3d.roomSig = sig;

    const rg = elev3d.roomsGroup;
    const { UNIT_W, UNIT_H, UNIT_D } = elev3d;
    if (elev3d.dwellersGroup && elev3d.dwellersGroup.parent !== rg) rg.add(elev3d.dwellersGroup);

    // 1. Surface world (built once and kept permanently!)
    if (!elev3d.surfaceEntry) {
      elev3d.surfaceEntry = captureAnims(() => buildSurfaceWorld3D());
      rg.add(elev3d.surfaceEntry.obj);
      extractAndOptimizeSubtree(elev3d.surfaceEntry, 0.42);
      if (elev3d.forecourtRigGroup) {
        rg.add(elev3d.forecourtRigGroup);
      }
    }

    // 2. Elevator shaft group (rebuilt & disposed only if shaft layout or adjacent connections change)
    const shaftRooms = rooms.filter(r => r.type === 'elevator');
    const shaftSig = shaftRooms.map(r => `${r.id}:${r.col}:${r.row}:${r.width}:${adjFlag(r)}`).join('|');
    if (shaftSig !== elev3d.shaftSig) {
      if (elev3d.shaftEntry) {
        rg.remove(elev3d.shaftEntry.obj);
        disposeObject3D(elev3d.shaftEntry.obj);
        elev3d.shaftEntry = null;
      }
      elev3d.elevRig = null;
      elev3d._lastRigRow = NaN;
      elev3d._lastRigDoorProg = NaN;
      elev3d.shaftSig = shaftSig;
      if (shaftRooms.length) {
        elev3d.shaftEntry = captureAnims(() => buildElevatorShaftGroup3D(shaftRooms));
        rg.add(elev3d.shaftEntry.obj);
        extractAndOptimizeSubtree(elev3d.shaftEntry, 0.45, elev3d.elevRig);
      }
    }

    // 3. Incremental per-room diff: only dispose & rebuild rooms whose key changed!
    const activeIds = new Set();
    for (const room of rooms) {
      if (room.type === 'elevator') continue;
      activeIds.add(room.id);
      const pwrState = checkRoomPowerStatus(room);
      const manFlag = room.manualOff ? 1 : 0;
      const dmgFlag = room.damaged ? 1 : 0;
      const dwFlag = Array.isArray(room.doorWeapons) ? room.doorWeapons.join(',') : '';
      const rKey = `${room.type}:${room.col}:${room.row}:${room.width}:${room.level}:${room.incident ? room.incident.type : ''}:${pwrState}:${manFlag}:${dmgFlag}:${room.mode || ''}:${dwFlag}:${adjFlag(room)}`;
      const existing = elev3d.roomEntries.get(room.id);
      if (existing && existing.key === rKey) continue;
      if (existing) {
        rg.remove(existing.obj);
        disposeObject3D(existing.obj);
      }
      const built = captureAnims(() => buildRoomMeshByType3D(room, UNIT_W, UNIT_D));
      built.key = rKey;
      built.roomMeta = { id: room.id, row: room.row, col: room.col, width: room.width || 1, type: room.type };
      if (pwrState !== 'on' && room.type !== 'power' && room.type !== 'door') {
        attachRoomBlackoutOverlay3D(built, room, UNIT_W, UNIT_D, pwrState);
      }
      attachRoomDynamicOverlays3D(built, room, UNIT_W, UNIT_D);
      rg.add(built.obj);
      extractAndOptimizeSubtree(built, 0.42);
      elev3d.roomEntries.set(room.id, built);
    }
    for (const [id, entry] of elev3d.roomEntries) {
      if (!activeIds.has(id)) {
        rg.remove(entry.obj);
        disposeObject3D(entry.obj);
        elev3d.roomEntries.delete(id);
      }
    }

    // 4. Z-buffer-only occluder planes (shared geometry & material, rebuilt only if grid occupancy changes)
    const maxBuiltR = rooms.length ? Math.max(1, ...rooms.map(r => r.row)) : 1;
    const occRows = Math.min(ROWS + 1, Math.max(4, maxBuiltR + 2));
    const occupied = new Set();
    for (const r of rooms) {
      for (let c = r.col; c < r.col + r.width; c++) occupied.add(`${r.row},${c}`);
    }
    const occSig = `${occRows}|${[...occupied].sort().join(';')}`;
    if (occSig !== elev3d.occSig) {
      if (elev3d.occGroup) {
        rg.remove(elev3d.occGroup);
        disposeObject3D(elev3d.occGroup);
      }
      if (!elev3d.occMat) {
        elev3d.occMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });
      }
      const og = new THREE.Group();
      const zFront = UNIT_D * 0.5 + 0.02;
      for (let rr = 1; rr < occRows; rr++) {
        const { h, yMid } = roomCellBounds3D(rr);
        const cellPlaneGeo = getSharedPlaneGeo(THREE, elev3d, UNIT_W, h);
        for (let cc = 0; cc < COLS; cc++) {
          if (occupied.has(`${rr},${cc}`)) continue;
          const plane = new THREE.Mesh(cellPlaneGeo, elev3d.occMat);
          plane.position.set((cc + 0.5 - COLS * 0.5) * UNIT_W, yMid, zFront);
          plane.renderOrder = -10;
          plane.matrixAutoUpdate = false;
          plane.updateMatrix();
          og.add(plane);
        }
      }
      const leftMarginGeo = getSharedPlaneGeo(THREE, elev3d, 240, 140);
      const leftMargin = new THREE.Mesh(leftMarginGeo, elev3d.occMat);
      leftMargin.position.set(-COLS * 0.5 * UNIT_W - 120, -70.005, zFront);
      leftMargin.renderOrder = -10;
      leftMargin.matrixAutoUpdate = false;
      leftMargin.updateMatrix();
      og.add(leftMargin);

      const rightMargin = new THREE.Mesh(leftMarginGeo, elev3d.occMat);
      rightMargin.position.set(COLS * 0.5 * UNIT_W + 120, -70.005, zFront);
      rightMargin.renderOrder = -10;
      rightMargin.matrixAutoUpdate = false;
      rightMargin.updateMatrix();
      og.add(rightMargin);

      const botMarginGeo = getSharedPlaneGeo(THREE, elev3d, COLS * UNIT_W, 120);
      const botMargin = new THREE.Mesh(botMarginGeo, elev3d.occMat);
      botMargin.position.set(0, -(occRows - 1) * UNIT_H - 60, zFront);
      botMargin.renderOrder = -10;
      botMargin.matrixAutoUpdate = false;
      botMargin.updateMatrix();
      og.add(botMargin);

      og.matrixAutoUpdate = false;
      og.updateMatrix();
      rg.add(og);
      elev3d.occGroup = og;
      elev3d.occSig = occSig;
    }

    rebuildAnimRefsCache();
    rebuildInteriorLightsCache();
    rg.updateMatrixWorld(true);
    requestShadowUpdate(true);

    if (!elev3d._compiledOnce && !detectSoftwareWebGL() && elev3d.inlineCam) {
      elev3d._compiledOnce = true;
      try {
        elev3d.renderer.compile(elev3d.scene, elev3d.inlineCam);
      } catch (e) {}
    }

    if (typeof onRefreshModalButtons === 'function') onRefreshModalButtons();
  }

  function stepElev3DRig(nowMs, visBounds = null) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - elev3d.lastRenderT) / 1000));
    elev3d.lastRenderT = nowMs;
    const t = nowMs * 0.001;
    const sx = elev3d._roomsScaleX || 1;
    syncVault3DRoomStates();

    // Live room machinery animations (frustum-culled in inline view)
    const doorOpenVal = Math.max(
      elev3d.modalOpen ? (elev3d.modalDoorOpen ? 1 : 0) : 0,
      typeof getDoorOpenAnim === 'function' ? (getDoorOpenAnim() || 0) : 0
    );
    for (const a of elev3d.animRefs) {
      if (visBounds && typeof a._cx === 'number') {
        const wx = a._cx * sx;
        const padX = (a._halfW || 3) + 2.5;
        if (wx + padX < visBounds.minX || wx - padX > visBounds.maxX || a._cy + 3.5 < visBounds.minY || a._cy - 3.5 > visBounds.maxY) {
          continue;
        }
      }
      if (a.type === 'spinZ') a.mesh.rotation.z += dt * (a.spd || 2);
      else if (a.type === 'spinY') a.mesh.rotation.y += dt * (a.spd || 2);
      else if (a.type === 'holo') {
        a.mesh.rotation.y += dt * (a.spd || 0.6);
        a.mesh.position.y = a.baseY + Math.sin(t * 2.1) * 0.03;
      } else if (a.type === 'vaultDoor') {
        a.prog = typeof a.prog === 'number' ? a.prog : 0;
        if (Math.abs(doorOpenVal - a.prog) < 0.0005 && a._settled) continue;
        a.prog += (doorOpenVal - a.prog) * Math.min(1, dt * 5.0);
        if (Math.abs(doorOpenVal - a.prog) < 0.0005) {
          a.prog = doorOpenVal;
          a._settled = true;
        } else {
          a._settled = false;
        }
        const p = clamp(a.prog, 0, 1);
        const rotPhase = Math.min(1, p / 0.38);
        const slidePhase = Math.max(0, (p - 0.25) / 0.75);
        const easeSlide = slidePhase * slidePhase * (3 - 2 * slidePhase);
        if (a.rotPivot) a.rotPivot.rotation.z = rotPhase * (a.rotMax || Math.PI * 0.45);
        if (a.slidePivot) a.slidePivot.position.x = easeSlide * (a.slideMax || 1.4);
        if (Array.isArray(a.arms)) {
          a.arms.forEach(arm => {
            if (arm.pivot) arm.pivot.rotation.z = -arm.sideSign * easeSlide * 0.28;
            if (arm.piston) arm.piston.scale.y = 1 + easeSlide * 0.35;
          });
        }
      } else if (a.type === 'gear') a.mesh.rotation.z = Math.sin(t * 0.6) * 0.25;
      else if (a.type === 'bob') a.mesh.position.y = a.baseY + Math.sin(t * 2.2 + a.phase) * a.amp;
      else if (a.type === 'swing') a.mesh.rotation.z = Math.sin(t * 2.1 + a.phase) * 0.12;
      else if (a.type === 'fire') {
        a.flames.forEach((f, idx) => { f.scale.y = 0.78 + Math.sin(t * 14 + idx * 2.1) * 0.28; });
      } else if (a.type === 'bubble') {
        const span = a.maxY - a.minY;
        const p = ((t * a.spd + a.phase) % 1 + 1) % 1;
        a.mesh.position.y = a.minY + p * span;
        a.mesh.scale.setScalar(0.65 + p * 0.5);
      } else if (a.type === 'waterGlow') {
        a.mat.emissiveIntensity = 0.34 + 0.14 * Math.sin(t * 2.8 + a.phase);
      } else if (a.type === 'teslaPulse') {
        a.mat.emissiveIntensity = 0.28 + 0.28 * Math.abs(Math.sin(t * 7.5));
      } else if (a.type === 'alarm') {
        a.mesh.visible = Math.sin(t * 10) > -0.2;
      } else if (a.type === 'emergencyPulse') {
        if (a.isManual) {
          a.mesh.visible = Math.sin(t * 2.4 + (a.phase || 0)) > -0.55;
        } else {
          const wave = Math.sin(t * 5.8 + (a.phase || 0));
          const glitch = Math.sin(t * 17.3 + (a.phase || 0)) > 0.72;
          a.mesh.visible = wave > -0.35 || glitch;
        }
      } else if (a.type === 'beaconBreath') {
        if (a.mat) {
          a.mat.emissiveIntensity = (a.base ?? 0.42) + (a.amp ?? 0.34) * (0.5 + 0.5 * Math.sin(t * (a.spd || 2.0) + (a.phase || 0)));
        }
      }
    }

    // Automatic sliding airlock doors: default CLOSED, open only for FPS player,
    // traveling/reassigned dwellers, and non-task (free-roaming) dwellers.
    if (elev3d.doorRegistry && elev3d.doorRegistry.size > 0) {
      const am = getSharedAdapterMats(THREE, elev3d);
      const fpsActor = typeof getFpsActor === 'function' ? getFpsActor() : null;
      const openDoors = elev3d._openDoorSet;
      openDoors.clear();

      if (fpsActor && fpsActor.open) {
        for (const [key, rec] of elev3d.doorRegistry.entries()) {
          if (!rec.canOpen || rec.row !== fpsActor.row) continue;
          if (isNearDoorway(fpsActor.x, fpsActor.z, rec.x, rec.z)) {
            openDoors.add(key);
          }
        }
      }

      if (state && Array.isArray(state.dwellers)) {
        for (const d of state.dwellers) {
          if (!d || d.status !== 'vault' || d.downed) continue;
          const rm = getRoomById(d.roomId);
          const rmType = rm ? rm.type : null;
          if (!canDwellerOpenDoors(d, rmType)) continue;
          const dwRow = typeof d.worldRow === 'number' ? Math.round(d.worldRow) : (rm ? rm.row : (d.row || 0));
          const dwX = typeof d.wx === 'number'
            ? d.wx
            : (layout && layout.cellW > 0 && d.x ? ((d.x - layout.x0) / layout.cellW - COLS * 0.5) * elev3d.UNIT_W : NaN);
          const dwZ = typeof d.wz === 'number' ? d.wz : DOOR_CENTER_Z_GAME;
          if (!Number.isFinite(dwX)) continue;
          for (const [key, rec] of elev3d.doorRegistry.entries()) {
            if (!rec.canOpen || rec.row !== dwRow) continue;
            if (isNearDoorway(dwX, dwZ, rec.x, rec.z)) {
              openDoors.add(key);
            }
          }
        }
      }

      const lerpK = Math.min(1, dt * 7.5);
      for (const [key, rec] of elev3d.doorRegistry.entries()) {
        const want = rec.canOpen && openDoors.has(key) ? 1 : 0;
        if (rec.settled && Math.abs(want - rec.prog) < 1e-4) continue;
        rec.prog += (want - rec.prog) * lerpK;
        if (Math.abs(want - rec.prog) < 0.002) {
          rec.prog = want;
          rec.settled = true;
        } else {
          rec.settled = false;
        }
        const ledMat = !rec.canOpen ? am.ledLocked : (rec.prog > 0.12 ? am.ledOpen : am.ledClosed);
        for (const h of rec.handles) {
          const travel = rec.prog * (h.leafW * 0.85);
          h.leafRear.position.z = h.centerZ - h.leafW * 0.5 - travel;
          h.leafFront.position.z = h.centerZ + h.leafW * 0.5 + travel;
          if (h.ledMesh && h.ledMesh.material !== ledMat) {
            h.ledMesh.material = ledMat;
          }
        }
      }
    }

    const fRig = elev3d.forecourtRig;
    const fState = elev3d.forecourtState;
    if (fRig && fState) {
      const targetTruck = fState.caravanDocked ? 1 : 0;
      fRig.truckProg += (targetTruck - fRig.truckProg) * Math.min(1, dt * 1.4);
      if (Math.abs(targetTruck - fRig.truckProg) < 0.002) fRig.truckProg = targetTruck;
      const p = fRig.truckProg;
      const ease = p * p * (3 - 2 * p);
      if (fRig.caravanTruck) {
        fRig.caravanTruck.position.x = fRig.transitTruckX + (fRig.dockedTruckX - fRig.transitTruckX) * ease;
        fRig.caravanTruck.position.z = fRig.transitTruckZ + (fRig.dockedTruckZ - fRig.transitTruckZ) * ease;
        fRig.caravanTruck.visible = ease > 0.015;
      }
      if (fRig.hoistRig) {
        const sway = fState.caravanDocked ? Math.sin(t * 1.1) * 1.15 : -0.65;
        fRig.hoistRig.position.x = fRig.dockedTruckX + sway;
        const lift = fState.caravanDocked ? Math.sin(t * 1.8) * 0.18 : 0.25;
        if (fRig.hoistCrate) {
          fRig.hoistCrate.position.y = -1.16 + lift;
          fRig.hoistCrate.visible = fState.caravanDocked;
        }
        if (fRig.hoistCable) {
          fRig.hoistCable.position.y = -0.52 + lift * 0.4;
        }
      }
      if (fRig.loadBeaconMat) {
        if (fState.caravanDocked) {
          fRig.loadBeaconMat.color.setHex(0x4ade80);
          fRig.loadBeaconMat.emissive.setHex(0x22c55e);
          fRig.loadBeaconMat.emissiveIntensity = 1.1 + Math.sin(t * 3.5) * 0.35;
        } else {
          fRig.loadBeaconMat.color.setHex(0xfacc15);
          fRig.loadBeaconMat.emissive.setHex(0xd97706);
          fRig.loadBeaconMat.emissiveIntensity = 0.65 + Math.sin(t * 2.0) * 0.25;
        }
      }
      if (fRig.parkedRover) {
        const vLv = fState.vehicleLevel || 1;
        fRig.parkedRover.visible = !fState.wasteActive;
        if (fRig.roverRack) fRig.roverRack.visible = vLv >= 2;
        if (fRig.roverArmor) fRig.roverArmor.visible = vLv >= 2;
        if (fRig.roverLightbar) fRig.roverLightbar.visible = vLv >= 3;
      }
      if (fRig.defBeaconMat) {
        if (fState.doorAlert) {
          fRig.defBeaconMat.color.setHex(0xf87171);
          fRig.defBeaconMat.emissive.setHex(0xef4444);
          fRig.defBeaconMat.emissiveIntensity = 1.8 + Math.sin(t * 9.5) * 0.8;
        } else {
          fRig.defBeaconMat.color.setHex(0x38bdf8);
          fRig.defBeaconMat.emissive.setHex(0x0ea5e9);
          fRig.defBeaconMat.emissiveIntensity = 0.95 + Math.sin(t * 2.2) * 0.2;
        }
      }
    }

    // PRD8-03: Helicopter arrival/landed/depart event animation
    const hRig = elev3d.heliRig;
    if (hRig && hRig.group) {
      if (hRig.phase === 'idle') {
        hRig.group.visible = false;
      } else {
        hRig.group.visible = true;
        hRig.timer += dt;
        let rotorSpeed = 22;
        if (hRig.phase === 'approach') {
          const p = clamp(hRig.timer / 3.2, 0, 1);
          const ease = 1 - Math.pow(1 - p, 3);
          hRig.group.position.set(14 * (1 - ease), 0.12 + 7.5 * (1 - ease), -3.5 * (1 - ease));
          hRig.group.rotation.set(0.06 * (1 - ease), 0.25 * (1 - ease), -0.14 * (1 - ease));
          rotorSpeed = 26 - ease * 8;
          if (p >= 1) {
            hRig.phase = 'landed';
            hRig.timer = 0;
          }
        } else if (hRig.phase === 'landed') {
          const p = clamp(hRig.timer / 7.0, 0, 1);
          hRig.group.position.set(0, 0.12, 0);
          hRig.group.rotation.set(0, 0, 0);
          rotorSpeed = 6 + Math.sin(p * Math.PI) * 1.5;
          if (p >= 1) {
            hRig.phase = 'depart';
            hRig.timer = 0;
          }
        } else if (hRig.phase === 'depart') {
          const p = clamp(hRig.timer / 3.4, 0, 1);
          const ease = p * p;
          hRig.group.position.set(-16 * ease, 0.12 + 8.5 * ease, -4.0 * ease);
          hRig.group.rotation.set(-0.08 * ease, -0.18 * ease, 0.18 * ease);
          rotorSpeed = 14 + ease * 14;
          if (p >= 1) {
            hRig.phase = 'idle';
            hRig.timer = 0;
            hRig.group.visible = false;
          }
        }
        if (hRig.mainRotor) hRig.mainRotor.rotation.y += dt * rotorSpeed;
        if (hRig.tailRotor) hRig.tailRotor.rotation.z += dt * rotorSpeed * 1.8;
        if (hRig.navMat) {
          hRig.navMat.emissiveIntensity = 0.6 + Math.abs(Math.sin(t * 6.5)) * 1.2;
        }
      }
    }

    const rig = elev3d.elevRig;
    if (!rig) return;
    const curRow = clamp(state.elevatorY, rig.minRow, rig.maxRow);
    const velRow = (curRow - elev3d.lastY) / dt;
    elev3d.lastY = curRow;

    const nearestRow = Math.round(curRow);
    const nearFloor = Math.abs(curRow - nearestRow) < 0.08;
    const stopped = Math.abs(velRow) < 0.22;
    const wantOpen = elev3d.modalOpen ? (nearFloor && stopped && elev3d.modalDoorOpen) : (nearFloor && stopped);
    const targetDoorProg = wantOpen ? 1 : 0;
    const prevDoorProg = elev3d.doorProg;
    elev3d.doorProg += (targetDoorProg - elev3d.doorProg) * Math.min(1, dt * 4.5);
    if (Math.abs(targetDoorProg - elev3d.doorProg) < 0.001) elev3d.doorProg = targetDoorProg;

    const rowMoved = Number.isNaN(elev3d._lastRigRow) || Math.abs(curRow - elev3d._lastRigRow) > 1e-4;
    const doorMoved = Number.isNaN(elev3d._lastRigDoorProg) || Math.abs(elev3d.doorProg - elev3d._lastRigDoorProg) > 1e-4 || Math.abs(elev3d.doorProg - prevDoorProg) > 1e-4;

    if (rowMoved) {
      elev3d._lastRigRow = curRow;
      const curBounds = roomCellBounds3D(curRow);
      const cabFloorY = curBounds.yBot + 0.12;
      rig.cab.position.y = cabFloorY;

      const topFloorY = roomCellBounds3D(rig.minRow).yBot + 0.12;
      const botFloorY = roomCellBounds3D(rig.maxRow).yBot + 0.12;
      const cwMinY = botFloorY + 0.78;
      const cwMaxY = Math.max(cwMinY + 0.30, Math.min(rig.deflectorWorldY - (rig.cwH || 1) * 0.5 - 0.38, topFloorY + 0.65));
      const norm = Math.max(0.01, topFloorY - botFloorY);
      const frac = clamp((cabFloorY - botFloorY) / norm, 0, 1);
      const cwY = rig.minRow === rig.maxRow ? (cwMinY + 0.45) : (cwMaxY - frac * (cwMaxY - cwMinY));
      if (rig.cw) rig.cw.position.y = cwY;

      const rotAngle = (cabFloorY - topFloorY) / 0.42;
      if (rig.sheavePivot) rig.sheavePivot.rotation.x = rotAngle;
      if (rig.deflectorPivot) rig.deflectorPivot.rotation.x = -rotAngle * (0.42 / 0.24);

      if (Array.isArray(rig.cables)) {
        const carRoofAnchorY = cabFloorY + (rig.carRoofAnchorRelY || 2.34);
        const cwAnchorY = cwY + (rig.cwH || 1.0) * 0.5 + 0.12;
        rig.cables.forEach(c => {
          const topY = c.isCW ? rig.deflectorWorldY : rig.sheaveWorldY;
          const botY = c.isCW ? cwAnchorY : carRoofAnchorY;
          const len = Math.max(0.05, topY - botY);
          c.mesh.scale.set(1, len, 1);
          c.mesh.position.set(c.x, botY + len * 0.5, c.z);
        });
      }

      if (Array.isArray(rig.floorLEDs)) {
        rig.floorLEDs.forEach(l => {
          l.mat.emissiveIntensity = Math.abs(curRow - l.row) < 0.35 ? 1.15 : 0.25;
        });
      }
      requestShadowUpdate(false);
    }

    if (rowMoved || doorMoved) {
      elev3d._lastRigDoorProg = elev3d.doorProg;
      if (Array.isArray(rig.carDoors)) {
        rig.carDoors.forEach(d => {
          const slide = elev3d.doorProg * (d.leafW - 0.05);
          d.leafRear.position.z = (d.centerZ - d.leafW * 0.5) - slide;
          d.leafFront.position.z = (d.centerZ + d.leafW * 0.5) + slide;
        });
      }

      if (Array.isArray(rig.shaftDoors)) {
        rig.shaftDoors.forEach(sd => {
          const active = nearFloor && sd.row === nearestRow;
          const ratio = active ? elev3d.doorProg : 0;
          const slide = ratio * (sd.leafW - 0.05);
          sd.leafRear.position.z = (ROOM_SPEC.doorCenterZ - sd.leafW * 0.5) - slide;
          sd.leafFront.position.z = (ROOM_SPEC.doorCenterZ + sd.leafW * 0.5) + slide;
          if (sd.lampMat) {
            const isGreen = active && elev3d.doorProg > 0.12;
            const hex = isGreen ? 0x34d399 : 0xf59e0b;
            sd.lampMat.color.setHex(hex);
            sd.lampMat.emissive.setHex(hex);
            sd.lampMat.emissiveIntensity = isGreen ? 0.85 : 0.35;
          }
        });
      }
    }

    if (typeof rig.drawCarDisplay === 'function' && elev3d.elevTex) {
      const lblTxt = nearestRow === 0 ? 'G' : `B${nearestRow}`;
      const dir = Math.abs(velRow) < 0.05 ? 0 : (velRow < 0 ? 1 : -1);
      const phase = stopped ? 'idle' : 'moving';
      const dispKey = `${lblTxt}|${dir}|${phase}`;
      if (elev3d.elevTex.lastDisplayKey !== dispKey) {
        elev3d.elevTex.lastDisplayKey = dispKey;
        rig.drawCarDisplay(lblTxt, dir, phase);
      }
    }

    if (elev3d.modalOpen) {
      if (!elev3d._floorLabelEl) elev3d._floorLabelEl = document.getElementById('elev3dFloorLabel');
      const lbl = elev3d._floorLabelEl;
      if (lbl) {
        let nextTxt = '避难所全景';
        if (elev3d.modalFocusRoomId) {
          const rm = getRoomById(elev3d.modalFocusRoomId);
          nextTxt = rm ? ROOM_TYPES[rm.type].name : '全景';
        }
        if (elev3d._lastFloorLabel !== nextTxt) {
          elev3d._lastFloorLabel = nextTxt;
          lbl.textContent = nextTxt;
        }
      }
    }
  }



  function applySkyLighting(skyState) {
    if (!skyState || !elev3d.available) return;
    const ng = typeof skyState.nightGlowFactor === 'number' ? skyState.nightGlowFactor : (skyState.isDay ? 0.1 : 0.9);
    const skyKey = `${skyState.ambientSkyHex}|${skyState.ambientGroundHex}|${skyState.ambientIntensity.toFixed(3)}|${skyState.keyLightHex}|${skyState.keyLightIntensity.toFixed(3)}|${skyState.rimLightIntensity.toFixed(3)}|${ng.toFixed(2)}`;
    if (elev3d._lastSkyKey === skyKey) return;
    elev3d._lastSkyKey = skyKey;

    elev3d._baseAmbientIntensity = skyState.ambientIntensity;
    if (elev3d.hemiLight) {
      elev3d.hemiLight.color.setHex(skyState.ambientSkyHex);
      elev3d.hemiLight.groundColor.setHex(skyState.ambientGroundHex);
      elev3d.hemiLight.intensity = skyState.ambientIntensity + elev3d._inlineAmbientBoost;
    }
    if (elev3d.keyLight) {
      elev3d.keyLight.color.setHex(skyState.keyLightHex);
      elev3d.keyLight.intensity = skyState.keyLightIntensity;
    }
    if (elev3d.rimLight) {
      elev3d.rimLight.intensity = skyState.rimLightIntensity;
    }
    if (elev3d.surfaceLights) {
      if (elev3d.surfaceLights.streetLampMat) {
        elev3d.surfaceLights.streetLampMat.emissiveIntensity = 0.08 + ng * 0.72;
      }
      if (elev3d.surfaceLights.lampPoolMat) {
        elev3d.surfaceLights.lampPoolMat.opacity = 0.02 + ng * 0.24;
      }
      if (elev3d.surfaceLights.billboardMat) {
        elev3d.surfaceLights.billboardMat.emissiveIntensity = 0.04 + ng * 0.22;
      }
    }
  }

  return {
    elev3d,
    elev3dReady,
    initElev3D,
    applySkyLighting,
    applyQualityTier,
    setCharacterStyle,
    getCharacterStyle,
    captureDwellerPortrait,
    clearPortraitCache,
    disposeObject3D,
    roomCellBounds3D,
    getRoomDepth3D,
    hasAdjacentRoom,
    getDoorOpenProgress,
    getDwellerVisualHeight,
    getDwellerHeightScale,
    syncVault3DRooms,
    syncVault3DDwellers,
    stepElev3DRig,
    updateInteriorLightPool,
    stepShadowRefresh,
    requestShadowUpdate,
    setRoomsScaleX,
    triggerGLBFilePicker,
    loadCustomGLBFromFile,
    loadYuukaGLB,
    isYuukaGLBReady,
    loadZombieGLB,
    isZombieGLBReady,
    triggerHelicopterEvent(reason = 'delivery', force = false) {
      const hRig = elev3d.heliRig;
      if (!hRig) return false;
      const nowSec = performance.now() / 1000;
      if (!force && (hRig.phase !== 'idle' || nowSec - (hRig.lastTriggerAt || -999) < 20)) {
        return false;
      }
      hRig.phase = 'approach';
      hRig.timer = 0;
      hRig.lastTriggerAt = nowSec;
      hRig.reason = reason;
      if (hRig.group) hRig.group.visible = true;
      return true;
    },
    getHelicopterState() {
      const hRig = elev3d.heliRig;
      if (!hRig) return { phase: 'idle', timer: 0, reason: '' };
      return { phase: hRig.phase, timer: hRig.timer, reason: hRig.reason || '' };
    },
    ROOM_BUILDER_REGISTRY,
    VAULT_FLOOR_THICK,
    VAULT_CEIL_THICK,
    VAULT_WALL_THICK,
    VAULT_CLEAR_W,
    VAULT_CLEAR_D,
    VAULT_OUTER_W,
    VAULT_OUTER_D,
    DWELLER_STD_HEIGHT_M,
    DWELLER_HEIGHT_RATIO,
    ROOM_DEPTHS,
  };
}
