// Modularized Full-Vault Real WebGL 3D Engine (Three.js r128 bundled locally)
import { disposeObject3D as disposeObj3D } from "./dispose";
import { getSharedToonTextures, setOutlinesVisible } from "./character-style";
import { PortraitCaptureService } from "./portrait-capture";
import { detectSoftwareWebGL, resolveQualityProfile } from "./quality";
import { createCoreRooms } from "./rooms/core-rooms";
import { createLivingRooms } from "./rooms/living-rooms";
import { createFacilityRooms } from "./rooms/facility-rooms";
import { createWorld3D } from "./rooms/world";

export function createVault3DEngine(THREE, deps) {
  const {
    COLS,
    ROWS = 4,
    ROOM_TYPES,
    getState,
    getRoomById,
    getOutfit,
    getLayout,
    getSelectedDwellerId,
    getGlobalT,
    getDoorOpenAnim,
    onSyncModalControls,
    onRefreshModalButtons,
    isFpsOpen,
    toast,
    sfx,
  } = deps;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const state = new Proxy({}, {
    get(_, prop) { return getState()?.[prop]; },
    set(_, prop, val) { const s = getState(); if (s) s[prop] = val; return true; }
  });
  const layout = new Proxy({}, {
    get(_, prop) { return getLayout()?.[prop]; }
  });
  let currentQualityTier = deps.initialQualityTier || "auto";
  let currentCharacterStyle = deps.initialCharacterStyle === "chibi" ? "chibi" : "anime";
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
  const VAULT_OUTER_D = 4.5;     // 4.50m outer depth (4.00 + 0.25*2)
  const DWELLER_STD_HEIGHT_M = 1.60;
  const DWELLER_HEIGHT_RATIO = 0.42; // calibrated to perspective interior wall height so 2D sprites never dwarf 3D furniture
  const ROOM_DEPTHS = {
    door: 4.5,
    power: 4.5,
    water: 4.5,
    diner: 4.5,
    quarters: 4.5,
    medbay: 4.5,
    science: 4.5,
    gym: 4.5,
    radio: 4.5,
    storage: 4.5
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
    customGLBTemplate: null,
    customGLBName: '',
    renderer: null,
    scene: null,
    inlineCam: null,
    modalCam: null,
    orthoMode: true,
    roomsGroup: null,
    mats: null,
    animRefs: [],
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
    inlineH: 0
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
      const qProfile = resolveQualityProfile(currentQualityTier, isSwGl, 4);
      elev3d.qualityProfile = qProfile;
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: qProfile.antialias, preserveDrawingBuffer: false });
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qProfile.pixelRatioCap));
      renderer.shadowMap.enabled = qProfile.shadows;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(640, 360, false);

      const scene = new THREE.Scene();
      const inlineCam = new THREE.PerspectiveCamera(28, 1.8, 0.1, 140);
      const modalCam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 140);

      // Global three-point industrial vault lighting
      scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.38));
      const keyLight = new THREE.DirectionalLight(0xfff7ed, 0.48);
      keyLight.position.set(10, 14, 18);
      keyLight.castShadow = qProfile.shadows;
      elev3d.keyLight = keyLight;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.left = -22;
      keyLight.shadow.camera.right = 22;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -20;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 65;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x4ade80, 0.15);
      rimLight.position.set(-14, 5, -6);
      scene.add(rimLight);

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
        glass: mk(0xfef3c7, 0.1, 0.1, { transparent:true, opacity:0.28, emissive:0x78350f, emissiveIntensity:0.25 }),
        waterGlass: mk(0x38bdf8, 0.12, 0.1, { transparent:true, opacity:0.32, emissive:0x0284c7, emissiveIntensity:0.3 }),
        waterCore: mk(0x0ea5e9, 0.2, 0.18, { transparent:true, opacity:0.75, emissive:0x0369a1, emissiveIntensity:0.45 }),
        glowYellow: mk(0xfef08a, 0.1, 0.2, { emissive:0xfacc15, emissiveIntensity:1.5 }),
        glowGreen: mk(0x86efac, 0.1, 0.2, { emissive:0x22c55e, emissiveIntensity:1.4 }),
        glowRed: mk(0xfca5a5, 0.1, 0.2, { emissive:0xef4444, emissiveIntensity:1.6 }),
        glowCyan: mk(0x67e8f9, 0.1, 0.2, { emissive:0x06b6d4, emissiveIntensity:1.3 }),
        glowWarm: mk(0xfde68a, 0.1, 0.25, { emissive:0xf59e0b, emissiveIntensity:1.25 }),
        clothBlue: mk(0x1d4ed8, 0.08, 0.72),
        clothGreen: mk(0x15803d, 0.08, 0.78),
        clothPurple: mk(0x6b21a8, 0.08, 0.75),
        skin: mk(0xf0cfb0, 0.05, 0.75),
        flame: mk(0xf97316, 0.0, 0.3, { transparent:true, opacity:0.88, emissive:0xea580c, emissiveIntensity:1.9 })
      };

      const roomsGroup = new THREE.Group();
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
    if (elev3d.mats) Object.values(elev3d.mats).forEach(collect);
    if (elev3d.occMat) protectedMats.add(elev3d.occMat);
    for (const k of Object.keys(elev3d)) {
      if (!/Tex$/i.test(k)) continue;
      const pack = elev3d[k];
      if (!pack || typeof pack !== 'object') continue;
      Object.values(pack).forEach(v => {
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          collect(v);
          if (!v.isMaterial && !v.isTexture) Object.values(v).forEach(collect);
        }
      });
    }
    for (const tex of getSharedToonTextures()) {
      if (tex) protectedTex.add(tex);
    }
    return { geos: new Set(), mats: protectedMats, texs: protectedTex };
  }


  function disposeObject3D(root) {
    disposeObj3D(root, getProtected3DAssets());
  }

  function applyQualityTier(tier) {
    currentQualityTier = tier || "auto";
    if (!elev3dReady()) return null;
    const isSwGl = detectSoftwareWebGL();
    const maxAniso = elev3d.renderer.capabilities?.getMaxAnisotropy?.() || 4;
    const profile = resolveQualityProfile(currentQualityTier, isSwGl, maxAniso);
    elev3d.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap));
    elev3d.renderer.shadowMap.enabled = profile.shadows;
    if (elev3d.keyLight) elev3d.keyLight.castShadow = profile.shadows;
    elev3d.renderer.shadowMap.needsUpdate = profile.shadows;
    elev3d.qualityProfile = profile;
    const showOutlines = profile.effectiveTier !== 'low';
    for (const entry of elev3d.dwellerMeshes.values()) {
      setOutlinesVisible(entry.obj, showOutlines);
    }
    return profile;
  }

  function setCharacterStyle(style) {
    const next = style === 'chibi' ? 'chibi' : 'anime';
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
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), backMat);
    back.position.set(0, 0, -d * 0.5 + 0.07);
    back.receiveShadow = true;
    g.add(back);

    // Floor slab + ceiling slab
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), m.darkSteel);
    floor.position.set(0, -h * 0.5 + 0.08, 0);
    floor.receiveShadow = true; floor.castShadow = true;
    g.add(floor);

    const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), m.steel);
    ceil.position.set(0, h * 0.5 - 0.07, 0);
    ceil.castShadow = true;
    g.add(ceil);

    // Left / right side bulkhead walls
    const sideGeo = new THREE.BoxGeometry(0.12, h, d);
    const lW = new THREE.Mesh(sideGeo, m.darkSteel);
    lW.position.set(-w * 0.5 + 0.06, 0, 0);
    const rW = new THREE.Mesh(sideGeo, m.darkSteel);
    rW.position.set(w * 0.5 - 0.06, 0, 0);
    g.add(lW, rW);

    // Subtle yellow front threshold trim strip
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.055, 0.05), m.yellow);
    trim.position.set(0, -h * 0.5 + 0.03, d * 0.5 - 0.02);
    g.add(trim);

    // Upper ceiling light bar
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.45, 1.4), 0.05, 0.18), m.glowWarm);
    lamp.position.set(0, h * 0.5 - 0.17, 0.12);
    g.add(lamp);

    return g;
  }

  function addRoomUpgradeTrim(g, w, h, d, level) {
    if (level < 2) return;
    const m = elev3d.mats;
    const mat = level >= 3 ? m.glowYellow : m.amber;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.04, 0.05), mat);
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
    disposeObject3D,
    onGLBCharacterReady: (charId) => {
      portraitService.clearCache();
      if (typeof deps.onGLBCharacterReady === 'function') deps.onGLBCharacterReady(charId);
    },
    onRefreshModalButtons,
    toast,
    sfx,
  });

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
      if (entry.anims && entry.anims.length) refs.push(...entry.anims);
    }
    elev3d.animRefs = refs;
  }

  function captureAnims(buildFn) {
    const prev = elev3d.animRefs;
    const local = [];
    elev3d.animRefs = local;
    let obj = null;
    try { obj = buildFn(); }
    finally { elev3d.animRefs = prev; }
    return { obj, anims: local };
  }

  function syncVault3DRooms() {
    if (!elev3dReady()) return;
    const adjFlag = r => `${hasAdjacentRoom(r, 'left') ? 1 : 0}${hasAdjacentRoom(r, 'right') ? 1 : 0}`;
    const sig = state.rooms.map(r => `${r.id}:${r.type}:${r.col}:${r.row}:${r.width}:${r.level}:${r.incident ? r.incident.type : ''}:${adjFlag(r)}`).join('|');
    if (sig === elev3d.roomSig) return;
    elev3d.roomSig = sig;

    const rg = elev3d.roomsGroup;
    const { UNIT_W, UNIT_D } = elev3d;
    if (elev3d.dwellersGroup && elev3d.dwellersGroup.parent !== rg) rg.add(elev3d.dwellersGroup);

    // 1. Surface world (built once and kept permanently!)
    if (!elev3d.surfaceEntry) {
      elev3d.surfaceEntry = captureAnims(() => buildSurfaceWorld3D());
      rg.add(elev3d.surfaceEntry.obj);
    }

    // 2. Elevator shaft group (rebuilt & disposed only if shaft layout changes)
    const shaftRooms = state.rooms.filter(r => r.type === 'elevator');
    const shaftSig = shaftRooms.map(r => `${r.id}:${r.col}:${r.row}:${r.width}`).join('|');
    if (shaftSig !== elev3d.shaftSig) {
      if (elev3d.shaftEntry) {
        rg.remove(elev3d.shaftEntry.obj);
        disposeObject3D(elev3d.shaftEntry.obj);
        elev3d.shaftEntry = null;
      }
      elev3d.elevRig = null;
      elev3d.shaftSig = shaftSig;
      if (shaftRooms.length) {
        elev3d.shaftEntry = captureAnims(() => buildElevatorShaftGroup3D(shaftRooms));
        rg.add(elev3d.shaftEntry.obj);
      }
    }

    // 3. Incremental per-room diff: only dispose & rebuild rooms whose key changed!
    const activeIds = new Set();
    for (const room of state.rooms) {
      if (room.type === 'elevator') continue;
      activeIds.add(room.id);
      const rKey = `${room.type}:${room.col}:${room.row}:${room.width}:${room.level}:${room.incident ? room.incident.type : ''}:${adjFlag(room)}`;
      const existing = elev3d.roomEntries.get(room.id);
      if (existing && existing.key === rKey) continue;
      if (existing) {
        rg.remove(existing.obj);
        disposeObject3D(existing.obj);
      }
      const built = captureAnims(() => buildRoomMeshByType3D(room, UNIT_W, UNIT_D));
      built.key = rKey;
      rg.add(built.obj);
      elev3d.roomEntries.set(room.id, built);
    }
    for (const [id, entry] of elev3d.roomEntries) {
      if (!activeIds.has(id)) {
        rg.remove(entry.obj);
        disposeObject3D(entry.obj);
        elev3d.roomEntries.delete(id);
      }
    }

    // 4. Z-buffer-only occluder planes (shared material, rebuilt only if grid occupancy changes)
    const occRows = Math.max(ROWS, Math.max(...state.rooms.map(r => r.row)) + 2);
    const occupied = new Set();
    for (const r of state.rooms) {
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
        for (let cc = 0; cc < COLS; cc++) {
          if (occupied.has(`${rr},${cc}`)) continue;
          const plane = new THREE.Mesh(new THREE.PlaneGeometry(UNIT_W, h), elev3d.occMat);
          plane.position.set((cc + 0.5 - COLS * 0.5) * UNIT_W, yMid, zFront);
          plane.renderOrder = -10;
          og.add(plane);
        }
      }
      rg.add(og);
      elev3d.occGroup = og;
      elev3d.occSig = occSig;
    }

    rebuildAnimRefsCache();
    if (typeof onRefreshModalButtons === 'function') onRefreshModalButtons();
  }

  function stepElev3DRig(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - elev3d.lastRenderT) / 1000));
    elev3d.lastRenderT = nowMs;
    const t = nowMs * 0.001;

    // Live room machinery animations
    for (const a of elev3d.animRefs) {
      if (a.type === 'spinZ') a.mesh.rotation.z += dt * (a.spd || 2);
      else if (a.type === 'gear') a.mesh.rotation.z = Math.sin(t * 0.6) * 0.25;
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
      }
    }

    const rig = elev3d.elevRig;
    if (!rig) return;
    const curRow = clamp(state.elevatorY, rig.minRow, rig.maxRow);
    const velRow = (curRow - elev3d.lastY) / dt;
    elev3d.lastY = curRow;

    const { yMid } = roomCellBounds3D(curRow);
    rig.cab.position.y = yMid;

    const topB = roomCellBounds3D(rig.minRow);
    const botB = roomCellBounds3D(rig.maxRow);
    const span = (topB.yMid - botB.yMid) * 0.5;
    const norm = Math.max(0.01, topB.yMid - botB.yMid);
    const frac = clamp((yMid - botB.yMid) / norm, 0, 1);
    rig.cw.position.y = topB.yMid - 0.5 - frac * Math.max(0.8, span * 1.4);

    if (Math.abs(velRow) > 0.02) {
      rig.motorWheel.rotation.x -= velRow * dt * 4.5;
      rig.cabPulley.rotation.x += velRow * dt * 6.5;
    }

    const cabTopY = yMid + rig.CAB_H * 0.5 + 0.16;
    const len = Math.max(0.2, rig.roofY - cabTopY);
    rig.cableL.scale.y = len; rig.cableR.scale.y = len;
    rig.cableL.position.set(-0.12, cabTopY + len * 0.5, 0);
    rig.cableR.position.set(0.12, cabTopY + len * 0.5, 0);

    const nearFloor = Math.abs(curRow - Math.round(curRow)) < 0.08;
    const stopped = Math.abs(velRow) < 0.22;
    const wantOpen = elev3d.modalOpen ? (nearFloor && stopped && elev3d.modalDoorOpen) : (nearFloor && stopped);
    elev3d.doorProg += ((wantOpen ? 1 : 0) - elev3d.doorProg) * Math.min(1, dt * 4.5);
    const slide = elev3d.doorProg * 0.45;
    const half = rig.CAB_W * 0.24;
    rig.doorL.position.x = -half - slide;
    rig.doorR.position.x = half + slide;

    rig.floorLEDs.forEach(l => {
      l.mat.emissiveIntensity = Math.abs(curRow - l.row) < 0.35 ? 2.2 : 0.2;
    });

    const lbl = document.getElementById('elev3dFloorLabel');
    if (lbl && elev3d.modalOpen) {
      if (elev3d.modalFocusRoomId) {
        const rm = state.rooms.find(r => r.id === elev3d.modalFocusRoomId);
        lbl.textContent = rm ? ROOM_TYPES[rm.type].name : '全景';
      } else {
        lbl.textContent = '避难所全景';
      }
    }
  }



  return {
    elev3d,
    elev3dReady,
    initElev3D,
    applyQualityTier,
    setCharacterStyle,
    getCharacterStyle,
    captureDwellerPortrait,
    clearPortraitCache,
    disposeObject3D,
    roomCellBounds3D,
    getRoomDepth3D,
    hasAdjacentRoom,
    getDwellerVisualHeight,
    getDwellerHeightScale,
    syncVault3DRooms,
    syncVault3DDwellers,
    stepElev3DRig,
    triggerGLBFilePicker,
    loadCustomGLBFromFile,
    loadYuukaGLB,
    isYuukaGLBReady,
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
