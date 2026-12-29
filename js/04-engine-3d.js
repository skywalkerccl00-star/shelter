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
    if (d.uniqueLook === 'ellen' || d.name === '艾莲') return 1;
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
    orthoMode: false,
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
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(640, 360, false);

      const scene = new THREE.Scene();
      const inlineCam = new THREE.PerspectiveCamera(28, 1.8, 0.1, 140);
      const modalCam = new THREE.PerspectiveCamera(40, 1.5, 0.1, 140);

      // Global three-point industrial vault lighting
      scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.38));
      const keyLight = new THREE.DirectionalLight(0xfff7ed, 0.48);
      keyLight.position.set(10, 14, 18);
      keyLight.castShadow = true;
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

      syncElev3DModalControls();
    } catch (err) {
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
    return { protectedMats, protectedTex };
  }

  function disposeObject3D(root) {
    if (!root) return;
    const { protectedMats, protectedTex } = getProtected3DAssets();
    const seenGeo = new Set();
    const seenMat = new Set();
    const seenTex = new Set();
    root.traverse(node => {
      if (node.geometry && !seenGeo.has(node.geometry) && typeof node.geometry.dispose === 'function') {
        seenGeo.add(node.geometry);
        node.geometry.dispose();
      }
      if (!node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (!mat || seenMat.has(mat) || protectedMats.has(mat)) continue;
        seenMat.add(mat);
        ['map','bumpMap','roughnessMap','metalnessMap','normalMap','emissiveMap','alphaMap'].forEach(k => {
          const t = mat[k];
          if (t && t.isTexture && !protectedTex.has(t) && !seenTex.has(t) && typeof t.dispose === 'function') {
            seenTex.add(t);
            t.dispose();
          }
        });
        if (typeof mat.dispose === 'function') mat.dispose();
      }
    });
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

  function getDoorTextures3D() {
    if (elev3d.doorTex) return elev3d.doorTex;

    // Cool steel-blue brushed concrete entrance wall
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wx = wc.getContext('2d');
    const wg = wx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#4d6573');
    wg.addColorStop(0.65, '#425967');
    wg.addColorStop(1, '#314450');
    wx.fillStyle = wg;
    wx.fillRect(0, 0, 256, 256);
    wx.strokeStyle = 'rgba(18,28,36,0.28)';
    wx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 64) {
      wx.beginPath(); wx.moveTo(x, 0); wx.lineTo(x, 256); wx.stroke();
    }
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(2.4, 1);

    // Cool concrete slab floor with expansion joints
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fx = fc.getContext('2d');
    fx.fillStyle = '#5c7585';
    fx.fillRect(0, 0, 256, 256);
    fx.strokeStyle = 'rgba(20,30,38,0.34)';
    fx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      fx.beginPath(); fx.moveTo(i, 0); fx.lineTo(i, 256); fx.stroke();
      fx.beginPath(); fx.moveTo(0, i); fx.lineTo(256, i); fx.stroke();
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3.2, 2.2);

    // Recessed concrete ceiling texture
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 256;
    const cx = cc.getContext('2d');
    cx.fillStyle = '#475c68';
    cx.fillRect(0, 0, 256, 256);
    cx.strokeStyle = 'rgba(18,26,34,0.36)';
    cx.lineWidth = 4;
    cx.strokeRect(12, 12, 232, 232);
    const ceilTex = new THREE.CanvasTexture(cc);
    ceilTex.wrapS = THREE.RepeatWrapping; ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set(2.2, 1.8);

    elev3d.doorTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.16 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7, metalness: 0.12 }),
      ceilMat: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.78, metalness: 0.12 }),
      platformMat: new THREE.MeshStandardMaterial({ color: 0x526b7a, roughness: 0.68, metalness: 0.18 }),
      pillarMat: new THREE.MeshStandardMaterial({ color: 0x4b6a72, roughness: 0.58, metalness: 0.28 }),
      steelRingMat: new THREE.MeshStandardMaterial({ color: 0x3b4852, roughness: 0.44, metalness: 0.72 }),
      gearCoreMat: new THREE.MeshStandardMaterial({ color: 0x52606a, roughness: 0.38, metalness: 0.78 }),
      gearDarkMat: new THREE.MeshStandardMaterial({ color: 0x262f36, roughness: 0.52, metalness: 0.68 }),
      ochrePipeMat: new THREE.MeshStandardMaterial({ color: 0x9c7f34, roughness: 0.48, metalness: 0.5 }),
      mintRailMat: new THREE.MeshStandardMaterial({ color: 0x6f946c, roughness: 0.52, metalness: 0.3 }),
      termBodyMat: new THREE.MeshStandardMaterial({ color: 0x5f7d58, roughness: 0.54, metalness: 0.28 }),
      termScreenMat: new THREE.MeshStandardMaterial({ color: 0x86efac, emissive: 0x22c55e, emissiveIntensity: 0.75 }),
      lampMat: new THREE.MeshStandardMaterial({ color: 0xe6f9fc, emissive: 0xa5f3fc, emissiveIntensity: 1.05 }),
      darkSteelMat: new THREE.MeshStandardMaterial({ color: 0x1a2024, roughness: 0.54, metalness: 0.65 }),
      bagMat: new THREE.MeshStandardMaterial({ color: 0x22272a, roughness: 0.88 })
    };
    return elev3d.doorTex;
  }

  function buildRoomDoor3D(room, w, h, d) {
    const m = elev3d.mats;
    const dt = getDoorTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;
    const wallH = yCeil - yFloor;

    // 1. Single-sided upward cool steel-blue concrete floor + flush front fascia
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), dt.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Single-sided downward recessed ceiling + flush top fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), dt.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);

    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Cool steel-blue concrete back & side walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), dt.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), dt.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), dt.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Ochre-yellow overhead conduit pipes spanning the upper back bulkhead
    const pipeGeo = new THREE.CylinderGeometry(0.068, 0.068, w - 0.3, 8);
    pipeGeo.rotateZ(Math.PI / 2);
    const topPipe = new THREE.Mesh(pipeGeo, dt.ochrePipeMat);
    topPipe.position.set(0, yCeil - 0.28, zBack + 0.24);
    g.add(topPipe);

    // Cool cyan-white angled ceiling lamps + moody PointLight per bay
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 0.16, 4), dt.platformMat);
      housing.rotation.y = Math.PI / 4;
      housing.position.set(bx, yCeil - 0.08, zMid + 0.28);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.3), dt.lampMat);
      lens.position.set(bx, yCeil - 0.16, zMid + 0.28);
      g.add(housing, lens);

      const pLight = new THREE.PointLight(0xcbe8f0, 0.56, 8.2);
      pLight.position.set(bx, yCeil - 0.56, zMid + 0.35);
      g.add(pLight);
    }

    // Iconic massive recessed Vault Gear Blast Door mounted on the left entrance wall!
    const doorX = -w * 0.5 + 0.34;
    const doorZ = zBack + 1.65;
    const doorRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.17, 10, 20), dt.steelRingMat);
    doorRing.rotation.y = Math.PI / 2;
    doorRing.position.set(doorX, yFloor + 1.08, doorZ);
    g.add(doorRing);

    const doorGroup = new THREE.Group();
    doorGroup.position.set(doorX + 0.08, yFloor + 1.08, doorZ);
    doorGroup.rotation.y = Math.PI / 2;
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.24, 20), dt.gearDarkMat);
    slab.rotation.x = Math.PI / 2;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.28, 18), dt.gearCoreMat);
    core.rotation.x = Math.PI / 2;
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 16), dt.steelRingMat);
    innerRing.position.z = 0.14;
    doorGroup.add(slab, core, innerRing);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.2), dt.gearCoreMat);
      tooth.position.set(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0);
      tooth.rotation.z = a;
      doorGroup.add(tooth);
    }
    g.add(doorGroup);
    elev3d.animRefs.push({ type: 'gear', mesh: doorGroup });

    // Dark steel foreground safety railing in front of the blast door pit
    const railX = -w * 0.5 + 1.08;
    [0, 0.65, 1.3].forEach(rzOff => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.04, 0.05), dt.darkSteelMat);
      post.position.set(railX, yFloor + 0.52, zBack + 1.5 + rzOff);
      g.add(post);
    });
    [0.52, 1.02].forEach(ry => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.35), dt.darkSteelMat);
      bar.position.set(railX, yFloor + ry, zBack + 2.15);
      g.add(bar);
    });

    // Raised concrete mezzanine platform spanning the back wall + 4 concrete steps on right
    const platW = w - 1.55;
    const platX = 0.45;
    const platH = 0.42;
    const platD = 1.48;
    const platZ = zBack + platD * 0.5 + 0.08;
    const plat = new THREE.Mesh(new THREE.BoxGeometry(platW, platH, platD), dt.platformMat);
    plat.position.set(platX, yFloor + platH * 0.5, platZ);
    plat.receiveShadow = true;
    g.add(plat);

    // 4 concrete stairs descending from mezzanine on the right side
    const stairX = platX + platW * 0.3;
    for (let s = 0; s < 4; s++) {
      const sh = platH * ((4 - s) / 4);
      const step = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.1, platW * 0.3), sh, 0.22), dt.platformMat);
      step.position.set(stairX, yFloor + sh * 0.5, platZ + platD * 0.5 + 0.11 + s * 0.2);
      g.add(step);
    }

    // Three monumental cylindrical pressure pistons along the back wall (or 2 on compact 1-wide room)
    const pCount = room.width >= 2 ? 3 : 2;
    for (let p = 0; p < pCount; p++) {
      const px = platX + (p - (pCount - 1) * 0.5) * (platW * (pCount === 3 ? 0.36 : 0.46));
      const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.18, 12), dt.gearDarkMat);
      pBase.position.set(px, yFloor + platH + 0.09, zBack + 0.48);
      const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.86, 12), dt.pillarMat);
      pBody.position.set(px, yFloor + platH + 0.58, zBack + 0.48);
      const pPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, wallH - platH - 0.9, 8), dt.pillarMat);
      pPipe.position.set(px, yCeil - (wallH - platH - 0.9) * 0.5, zBack + 0.48);
      g.add(pBase, pBody, pPipe);
    }

    // Iconic retro green Vault security terminal + pale-green guardrail on mezzanine left corner
    const termX = platX - platW * 0.38;
    const termZ = platZ + platD * 0.25;
    const termBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.36), dt.termBodyMat);
    termBase.position.set(termX, yFloor + platH + 0.31, termZ);
    const termHead = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.32), dt.termBodyMat);
    termHead.position.set(termX, yFloor + platH + 0.72, termZ - 0.04);
    const termScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), dt.termScreenMat);
    termScreen.position.set(termX + 0.02, yFloor + platH + 0.72, termZ + 0.125);
    g.add(termBase, termHead, termScreen);

    // Pale-green tubular guardrail wrapping beside the terminal
    const grBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.045), dt.mintRailMat);
    grBar.position.set(termX - 0.16, yFloor + platH + 0.52, termZ + 0.24);
    const grBar2 = grBar.clone(); grBar2.position.y = yFloor + platH + 0.28;
    g.add(grBar, grBar2);

    // Foreground low concrete curb + dark steel supply table with gear bags (right side)
    const curb = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.6, platW * 0.42), 0.22, 0.28), dt.platformMat);
    curb.position.set(platX - platW * 0.12, yFloor + 0.11, platZ + platD * 0.5 + 0.2);
    g.add(curb);

    const tblX = w * 0.5 - 1.35;
    const tblTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.56), dt.darkSteelMat);
    tblTop.position.set(tblX, yFloor + 0.34, zBack + 2.38);
    const bag1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.24), dt.bagMat);
    bag1.position.set(tblX - 0.16, yFloor + 0.48, zBack + 2.38);
    const bag2 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), dt.bagMat);
    bag2.position.set(tblX + 0.18, yFloor + 0.46, zBack + 2.38);
    g.add(tblTop, bag1, bag2);

    // Recessed right-side steel doorway + cool-white overhead exit lamp
    const rDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.20, 1.08), dt.steelRingMat);
    rDoorFrame.position.set(w * 0.5 - 0.16, yFloor + 1.10, zBack + 1.8);
    const rDoorInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.02, 0.90), dt.darkSteelMat);
    rDoorInner.position.set(w * 0.5 - 0.15, yFloor + 1.01, zBack + 1.8);
    const exitLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.48), dt.lampMat);
    exitLamp.position.set(w * 0.5 - 0.2, yFloor + 2.30, zBack + 1.8);
    g.add(rDoorFrame, rDoorInner, exitLamp);

    return g;
  }

  function getPowerTextures3D() {
    if (elev3d.powerTex) return elev3d.powerTex;
    // Steel grate diamond-plate floor texture converging cleanly in 3D perspective
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fctx = fc.getContext('2d');
    fctx.fillStyle = '#5c7c71'; fctx.fillRect(0, 0, 256, 256);
    const cells = 2, cs = 128;
    for (let cy = 0; cy < cells; cy++) {
      for (let cx = 0; cx < cells; cx++) {
        const ox = cx * cs, oy = cy * cs;
        fctx.fillStyle = '#314941';
        fctx.fillRect(ox + 12, oy + 12, cs - 24, cs - 24);
        // Subtle metallic grate mesh lines
        fctx.strokeStyle = 'rgba(130, 178, 160, 0.42)';
        fctx.lineWidth = 1.5;
        for (let k = 16; k < cs - 12; k += 10) {
          fctx.beginPath(); fctx.moveTo(ox + k, oy + 14); fctx.lineTo(ox + k + 18, oy + cs - 14); fctx.stroke();
          fctx.beginPath(); fctx.moveTo(ox + k, oy + cs - 14); fctx.lineTo(ox + k + 18, oy + 14); fctx.stroke();
        }
        // Thick riveted steel frame seams
        fctx.strokeStyle = '#73988b'; fctx.lineWidth = 6;
        fctx.strokeRect(ox + 5, oy + 5, cs - 10, cs - 10);
        fctx.strokeStyle = '#1f332c'; fctx.lineWidth = 2;
        fctx.strokeRect(ox + 12, oy + 12, cs - 24, cs - 24);
      }
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3, 2);
    floorTex.anisotropy = 4;

    // Industrial sage-green concrete wall texture
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wctx = wc.getContext('2d');
    const wg = wctx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0.0, '#1f362f');
    wg.addColorStop(0.25, '#315247');
    wg.addColorStop(0.75, '#3a6053');
    wg.addColorStop(1.0, '#223831');
    wctx.fillStyle = wg; wctx.fillRect(0, 0, 256, 256);
    // Faint vertical panel seams
    wctx.strokeStyle = 'rgba(15,28,24,0.35)'; wctx.lineWidth = 2;
    for (let x = 64; x < 256; x += 64) {
      wctx.beginPath(); wctx.moveTo(x, 0); wctx.lineTo(x, 256); wctx.stroke();
    }
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.ClampToEdgeWrapping;

    // Recessed Tesla coil observation window texture
    const tc = document.createElement('canvas');
    tc.width = 256; tc.height = 128;
    const tctx = tc.getContext('2d');
    const tg = tctx.createLinearGradient(0, 0, 0, 128);
    tg.addColorStop(0, '#3a5f7a'); tg.addColorStop(0.65, '#6893b0'); tg.addColorStop(1, '#2d4a5e');
    tctx.fillStyle = tg; tctx.fillRect(0, 0, 256, 128);
    // Background chamber piping
    tctx.strokeStyle = 'rgba(30,50,65,0.45)'; tctx.lineWidth = 3;
    for (let x = 28; x < 256; x += 48) { tctx.beginPath(); tctx.moveTo(x, 0); tctx.lineTo(x, 128); tctx.stroke(); }
    // Twin Tesla coil towers inside chamber
    [82, 168].forEach((tx, idx) => {
      const s = idx === 0 ? 1.0 : 0.78;
      const baseY = 118;
      tctx.fillStyle = '#475f70';
      tctx.fillRect(tx - 24 * s, baseY - 26 * s, 48 * s, 26 * s);
      // Stacked insulator rings
      for (let k = 0; k < 6; k++) {
        tctx.fillStyle = k % 2 === 0 ? '#cbd5e1' : '#64748b';
        tctx.fillRect(tx - (15 - k * 1.4) * s, baseY - (34 + k * 9) * s, (30 - k * 2.8) * s, 6 * s);
      }
      // Top finial spike
      tctx.fillStyle = '#e2e8f0';
      tctx.beginPath();
      tctx.moveTo(tx - 5 * s, baseY - 88 * s);
      tctx.lineTo(tx, baseY - 110 * s);
      tctx.lineTo(tx + 5 * s, baseY - 88 * s);
      tctx.closePath(); tctx.fill();
    });
    // Crackling blue-white electric arcs
    tctx.strokeStyle = '#e0f2fe'; tctx.lineWidth = 2.4;
    tctx.beginPath();
    tctx.moveTo(82, 30); tctx.lineTo(106, 44); tctx.lineTo(122, 35); tctx.lineTo(144, 52); tctx.lineTo(168, 42);
    tctx.stroke();
    tctx.strokeStyle = 'rgba(125,211,252,0.7)'; tctx.lineWidth = 1.4;
    tctx.beginPath();
    tctx.moveTo(82, 38); tctx.lineTo(118, 62); tctx.lineTo(138, 48); tctx.lineTo(168, 56);
    tctx.stroke();
    const teslaTex = new THREE.CanvasTexture(tc);

    // Control console CRT screen texture
    const sc = document.createElement('canvas');
    sc.width = 96; sc.height = 64;
    const sctx = sc.getContext('2d');
    sctx.fillStyle = '#0c1f17'; sctx.fillRect(0, 0, 96, 64);
    sctx.strokeStyle = '#4ade80'; sctx.lineWidth = 2;
    sctx.strokeRect(3, 3, 90, 58);
    sctx.beginPath();
    for (let x = 8; x < 88; x += 4) {
      const y = 32 + Math.sin(x * 0.22) * 14;
      if (x === 8) sctx.moveTo(x, y); else sctx.lineTo(x, y);
    }
    sctx.stroke();
    const screenTex = new THREE.CanvasTexture(sc);

    elev3d.powerTex = {
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.45, metalness: 0.35 }),
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.14 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x2f5347, roughness: 0.78, metalness: 0.12 }),
      teslaMat: new THREE.MeshStandardMaterial({ map: teslaTex, emissive: 0x38bdf8, emissiveIntensity: 0.38, roughness: 0.2 }),
      screenMat: new THREE.MeshStandardMaterial({ map: screenTex, emissive: 0x22c55e, emissiveIntensity: 0.55 }),
      pipeMat: new THREE.MeshStandardMaterial({ color: 0x5c6d66, roughness: 0.45, metalness: 0.6 }),
      railMat: new THREE.MeshStandardMaterial({ color: 0x7c7450, roughness: 0.42, metalness: 0.65 }),
      platformMat: new THREE.MeshStandardMaterial({ color: 0x334740, roughness: 0.62, metalness: 0.25 }),
      consoleMat: new THREE.MeshStandardMaterial({ color: 0x28322f, roughness: 0.52, metalness: 0.45 }),
      hexGlow: new THREE.MeshStandardMaterial({ color: 0xd1fae5, emissive: 0xa7f3d0, emissiveIntensity: 0.95 })
    };
    return elev3d.powerTex;
  }

  function buildRoomPower3D(room, w, h, d) {
    const m = elev3d.mats;
    const pt = getPowerTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;

    // 1. Single-sided upward-facing steel-grate diamond-plate floor
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), pt.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    // Solid front floor bulkhead flush to -h*0.5
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Single-sided downward-facing industrial green ceiling plane + front fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), pt.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);
    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Sage-green industrial back wall & converging left/right side walls
    const wallH = yCeil - yFloor;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), pt.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), pt.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), pt.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Horizontal parallel conduit pipe bundles along BOTH left & right upper walls (strong perspective lines!)
    for (let k = 0; k < 3; k++) {
      const py = yCeil - 0.34 - k * 0.2;
      const pGeo = new THREE.CylinderGeometry(0.065, 0.065, deepD - 0.2, 8);
      pGeo.rotateX(Math.PI / 2);
      const pL = new THREE.Mesh(pGeo, pt.pipeMat);
      pL.position.set(-w * 0.5 + 0.2, py, zMid);
      const pR = new THREE.Mesh(pGeo, pt.pipeMat);
      pR.position.set(w * 0.5 - 0.2, py, zMid);
      g.add(pL, pR);
    }

    // Far-left vertical steel truss rack
    const rackX = -w * 0.5 + 0.34;
    for (let k = 0; k < 2; k++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.55, 0.06), pt.pipeMat);
      post.position.set(rackX + k * 0.28, yFloor + 0.78, zFront - 1.2);
      g.add(post);
    }
    for (let s = 0; s < 4; s++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), pt.pipeMat);
      rung.position.set(rackX + 0.14, yFloor + 0.25 + s * 0.36, zFront - 1.2);
      g.add(rung);
    }

    // Hexagonal glowing ceiling lights + mint-green PointLight per bay
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;
      const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.09, 6), pt.hexGlow);
      hex.position.set(bx, yCeil - 0.05, zMid + 0.15);
      g.add(hex);

      const pLight = new THREE.PointLight(0xd1fae5, 0.52, 7.5);
      pLight.position.set(bx, yCeil - 0.65, zMid + 0.3);
      g.add(pLight);
    }

    // Build iconic layout: Left side = Tesla observation window + control console; Right side = Raised mezzanine + stairs + railing!
    const splitX = room.width >= 2 ? 0.15 : 0;

    // --- LEFT BAY: Massive bolted Tesla Coil observation window + control console ---
    const winW = room.width >= 2 ? Math.min(w * 0.44, 4.4) : w * 0.72;
    const winX = room.width >= 2 ? -w * 0.22 : 0;
    const winY = (yCeil + yFloor) * 0.5 + 0.18;
    // Outer bolted steel frame
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.26, 1.38, 0.14), m.steel);
    winFrame.position.set(winX, winY, zBack + 0.17);
    const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(winW, 1.14), pt.teslaMat);
    winGlass.position.set(winX, winY, zBack + 0.25);
    g.add(winFrame, winGlass);
    elev3d.animRefs.push({ type: 'teslaPulse', mat: pt.teslaMat });

    // Dark steel control console desk with glowing green oscilloscope CRT
    const deskW = Math.min(winW * 0.7, 2.2);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.72, 0.65), pt.consoleMat);
    desk.position.set(winX - winW * 0.16, yFloor + 0.36, zBack + 1.05);
    desk.castShadow = true; desk.receiveShadow = true;
    const crt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.4, 0.34), pt.consoleMat);
    crt.position.set(winX - winW * 0.24, yFloor + 0.9, zBack + 0.98);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), pt.screenMat);
    scr.position.set(winX - winW * 0.24, yFloor + 0.9, zBack + 1.16);
    const ledR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), m.glowRed);
    ledR.position.set(winX - winW * 0.02, yFloor + 0.62, zBack + 1.38);
    g.add(desk, crt, scr, ledR);

    // --- RIGHT BAY (full mezzanine for 2+ wide rooms, compact stepped platform for 1-wide!) ---
    if (room.width >= 2) {
      const platW = w * 0.44;
      const platD = 2.4;
      const platH = 0.62;
      const platX = w * 0.5 - platW * 0.5 - 0.15;
      const platZ = zBack + platD * 0.5 + 0.14;
      const plat = new THREE.Mesh(new THREE.BoxGeometry(platW, platH, platD), pt.platformMat);
      plat.position.set(platX, yFloor + platH * 0.5, platZ);
      plat.castShadow = true; plat.receiveShadow = true;
      g.add(plat);

      // Stepped concrete staircase leading from right front up onto mezzanine
      for (let st = 0; st < 4; st++) {
        const sh = (st + 1) * (platH / 4);
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.95, sh, 0.26), pt.platformMat);
        step.position.set(platX + platW * 0.5 - 0.52, yFloor + sh * 0.5, platZ + platD * 0.5 + 0.98 - st * 0.25);
        g.add(step);
      }

      // Bronze/olive industrial safety handrail across front of mezzanine
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(platW * 0.72, 0.06, 0.06), pt.railMat);
      railTop.position.set(platX - platW * 0.12, yFloor + platH + 0.72, platZ + platD * 0.5 - 0.06);
      const railMid = new THREE.Mesh(new THREE.BoxGeometry(platW * 0.72, 0.04, 0.04), pt.railMat);
      railMid.position.set(platX - platW * 0.12, yFloor + platH + 0.38, platZ + platD * 0.5 - 0.06);
      g.add(railTop, railMid);
      for (let p = 0; p < 4; p++) {
        const rx = platX - platW * 0.45 + p * (platW * 0.22);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.74, 0.05), pt.railMat);
        post.position.set(rx, yFloor + platH + 0.37, platZ + platD * 0.5 - 0.06);
        g.add(post);
      }

      // Upright generator terminal box standing on top of mezzanine
      const term = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.96, 0.56), pt.consoleMat);
      term.position.set(platX + platW * 0.24, yFloor + platH + 0.48, platZ - 0.15);
      const termLed = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.05), m.glowYellow);
      termLed.position.set(platX + platW * 0.24, yFloor + platH + 0.76, platZ + 0.14);
      g.add(term, termLed);

      // Vertical pipe alcove behind mezzanine
      for (let vp = 0; vp < 4; vp++) {
        const vPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, wallH - 0.4, 8), pt.pipeMat);
        vPipe.position.set(platX - platW * 0.32 + vp * 0.32, (yCeil + yFloor) * 0.5, zBack + 0.22);
        g.add(vPipe);
      }
    }

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function getWaterTextures3D() {
    if (elev3d.waterTex) return elev3d.waterTex;
    // Bright cool blue-gray steel grate floor converging into vanishing point
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fctx = fc.getContext('2d');
    fctx.fillStyle = '#7da5b2'; fctx.fillRect(0, 0, 256, 256);
    for (let cy = 0; cy < 2; cy++) {
      for (let cx = 0; cx < 2; cx++) {
        const ox = cx * 128, oy = cy * 128;
        fctx.fillStyle = '#4f7382';
        fctx.fillRect(ox + 12, oy + 12, 104, 104);
        fctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        fctx.lineWidth = 1.6;
        for (let k = 16; k < 114; k += 10) {
          fctx.beginPath(); fctx.moveTo(ox + k, oy + 14); fctx.lineTo(ox + k + 18, oy + 114); fctx.stroke();
          fctx.beginPath(); fctx.moveTo(ox + k, oy + 114); fctx.lineTo(ox + k + 18, oy + 14); fctx.stroke();
        }
        fctx.strokeStyle = '#a5cbd6'; fctx.lineWidth = 6;
        fctx.strokeRect(ox + 5, oy + 5, 118, 118);
        fctx.strokeStyle = '#335361'; fctx.lineWidth = 2;
        fctx.strokeRect(ox + 12, oy + 12, 104, 104);
      }
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3, 2);
    floorTex.anisotropy = 4;

    // Bright clean aqua-teal industrial concrete wall with louvered vent grates
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wctx = wc.getContext('2d');
    const wg = wctx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0.00, '#4f7f8f');
    wg.addColorStop(0.32, '#78b0c0');
    wg.addColorStop(0.75, '#8ac4d0');
    wg.addColorStop(1.00, '#5a8f9e');
    wctx.fillStyle = wg; wctx.fillRect(0, 0, 256, 256);
    // Horizontal upper seam band
    wctx.fillStyle = '#3a6675'; wctx.fillRect(0, 62, 256, 5);
    // Louvered filtration grates along lower back wall
    for (let x = 24; x < 236; x += 68) {
      wctx.fillStyle = '#406a78';
      wctx.fillRect(x, 148, 48, 66);
      wctx.fillStyle = '#a7dce6';
      for (let y = 154; y < 210; y += 8) {
        wctx.fillRect(x + 4, y, 40, 3);
      }
    }
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.ClampToEdgeWrapping;

    // Ribbed bright steel ceiling texture
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 128;
    const cctx = cc.getContext('2d');
    cctx.fillStyle = '#6c98a6'; cctx.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 256; x += 64) {
      cctx.fillStyle = '#4c7380'; cctx.fillRect(x, 0, 5, 128);
      cctx.fillStyle = '#9ac8d4'; cctx.fillRect(x + 5, 0, 3, 128);
    }
    const ceilTex = new THREE.CanvasTexture(cc);
    ceilTex.wrapS = THREE.RepeatWrapping; ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set(2, 2);

    elev3d.waterTex = {
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.36, metalness: 0.25 }),
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.56, metalness: 0.12 }),
      ceilMat: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.62, metalness: 0.14 }),
      glassMat: new THREE.MeshStandardMaterial({
        color: 0xbae6fd, transparent: true, opacity: 0.32, metalness: 0.15, roughness: 0.08,
        emissive: 0x06b6d4, emissiveIntensity: 0.28
      }),
      waterCoreMat: new THREE.MeshStandardMaterial({
        color: 0x22d3ee, transparent: true, opacity: 0.72, metalness: 0.18, roughness: 0.16,
        emissive: 0x0891b2, emissiveIntensity: 0.55
      }),
      poolSurfaceMat: new THREE.MeshStandardMaterial({
        color: 0x67e8f9, transparent: true, opacity: 0.85, metalness: 0.22, roughness: 0.12,
        emissive: 0x06b6d4, emissiveIntensity: 0.62
      }),
      pipeMat: new THREE.MeshStandardMaterial({ color: 0x4b6e7a, roughness: 0.4, metalness: 0.62 }),
      tankCapMat: new THREE.MeshStandardMaterial({ color: 0x385966, roughness: 0.42, metalness: 0.58 }),
      lampMat: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 1.05 }),
      valveMat: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.45 }),
      bubbleMat: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 0.6 })
    };
    return elev3d.waterTex;
  }

  function buildRoomWater3D(room, w, h, d) {
    const m = elev3d.mats;
    const wt = getWaterTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;

    // 1. Bright upward-facing blue-gray steel grate floor + flush front fascia
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), wt.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Ribbed bright aqua ceiling plane + flush top fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), wt.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);
    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Bright teal-blue concrete back wall & converging side walls
    const wallH = yCeil - yFloor;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), wt.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), wt.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), wt.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Horizontal overhead filtration pipes along back wall
    for (let k = 0; k < 2; k++) {
      const pGeo = new THREE.CylinderGeometry(0.068, 0.068, w - 0.3, 8);
      pGeo.rotateZ(Math.PI / 2);
      const hp = new THREE.Mesh(pGeo, wt.pipeMat);
      hp.position.set(0, yCeil - 0.38 - k * 0.22, zBack + 0.24);
      g.add(hp);
    }

    // Per-bay bright eco-industrial fixtures: linear LED lights, transparent water tanks, pools, pipes & rising bubbles!
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;

      // Bright white-cyan linear fluorescent ceiling tube light (brighter than Power Generator!)
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.28), wt.lampMat);
      lamp.position.set(bx, yCeil - 0.06, zMid + 0.2);
      g.add(lamp);

      const pLight = new THREE.PointLight(0xe0f7fa, 0.68, 8.2);
      pLight.position.set(bx, yCeil - 0.55, zMid + 0.35);
      g.add(pLight);

      // Vertical steel structural pillar along bay seam
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, 0.18), wt.tankCapMat);
      pillar.position.set(bx - elev3d.UNIT_W * 0.48, (yCeil + yFloor) * 0.5, zBack + 0.85);
      g.add(pillar);

      // Large transparent glass water purification tank with circulating water & rising bubbles!
      const tx = bx - 0.82;
      const tz = zBack + 1.18;
      const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.22, 16), wt.tankCapMat);
      capB.position.set(tx, yFloor + 0.11, tz);
      const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.18, 16), wt.tankCapMat);
      capT.position.set(tx, yFloor + 2.02, tz);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.76, 16), wt.glassMat);
      glass.position.set(tx, yFloor + 1.08, tz);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 1.32, 14), wt.waterCoreMat);
      core.position.set(tx, yFloor + 0.86, tz);
      g.add(capB, capT, glass, core);
      elev3d.animRefs.push({ type: 'bob', mesh: core, baseY: yFloor + 0.86, amp: 0.09, phase: i * 1.4 });

      // Animated rising bubbles inside the transparent water tank!
      for (let b = 0; b < 3; b++) {
        const bub = new THREE.Mesh(new THREE.SphereGeometry(0.065 + (b % 2) * 0.025, 8, 8), wt.bubbleMat);
        const angle = (b / 3) * Math.PI * 2 + i;
        bub.position.set(tx + Math.cos(angle) * 0.24, yFloor + 0.45 + b * 0.45, tz + Math.sin(angle) * 0.24);
        g.add(bub);
        elev3d.animRefs.push({
          type: 'bubble',
          mesh: bub,
          minY: yFloor + 0.35,
          maxY: yFloor + 1.75,
          spd: 0.55 + b * 0.18,
          phase: i * 0.9 + b * 1.3
        });
      }

      // Open glowing teal filtration basin / pool beside the tank
      const poolX = bx + 0.72;
      const poolZ = zBack + 1.05;
      const rim = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.36, 1.18), wt.tankCapMat);
      rim.position.set(poolX, yFloor + 0.18, poolZ);
      const waterTop = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.98), wt.poolSurfaceMat);
      waterTop.rotation.x = -Math.PI / 2;
      waterTop.position.set(poolX, yFloor + 0.37, poolZ);
      g.add(rim, waterTop);
      elev3d.animRefs.push({ type: 'waterGlow', mat: wt.poolSurfaceMat, phase: i * 1.1 });

      // Interconnecting filtration pipe curving from tank top into overhead pipe & down to pool
      const vPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.65, 8), wt.pipeMat);
      vPipe.position.set(tx, yFloor + 2.38, tz);
      const connH = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.55, 8), wt.pipeMat);
      connH.rotation.z = Math.PI / 2;
      connH.position.set(tx + 0.78, yFloor + 1.05, poolZ);
      // Glowing cyan flow valve wheel on pipe
      const valve = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.038, 6, 14), wt.valveMat);
      valve.position.set(tx + 0.85, yFloor + 1.05, poolZ + 0.14);
      g.add(vPipe, connH, valve);
      elev3d.animRefs.push({ type: 'spinZ', mesh: valve, spd: 1.4 });
    }

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function getDinerTextures3D() {
    if (elev3d.dinerTex) return elev3d.dinerTex;
    // Checkered perspective diner floor
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fctx = fc.getContext('2d');
    const tiles = 8;
    const ts = fc.width / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        fctx.fillStyle = (x + y) % 2 === 0 ? '#cbd5e1' : '#3a4654';
        fctx.fillRect(x * ts, y * ts, ts, ts);
        fctx.strokeStyle = 'rgba(15,23,42,0.18)';
        fctx.lineWidth = 1;
        fctx.strokeRect(x * ts + 0.5, y * ts + 0.5, ts - 1, ts - 1);
      }
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.anisotropy = 4;

    // Retro blue upper wall + 2-row black/white checker band + aqua vertical wainscoting
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wctx = wc.getContext('2d');
    const upG = wctx.createLinearGradient(0, 0, 0, 148);
    upG.addColorStop(0, '#3a6285');
    upG.addColorStop(0.45, '#5f90b8');
    upG.addColorStop(1, '#79accf');
    wctx.fillStyle = upG;
    wctx.fillRect(0, 0, 256, 152);
    // Subtle plaster shading vignette
    const cs = 16;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 16; c++) {
        wctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#111827';
        wctx.fillRect(c * cs, 152 + r * 11, cs, 11);
      }
    }
    // Thin stainless divider strip below checker band
    wctx.fillStyle = '#cbd5e1'; wctx.fillRect(0, 174, 256, 3);
    // Lower pale aqua vertical paneled wainscoting
    const lwG = wctx.createLinearGradient(0, 177, 0, 256);
    lwG.addColorStop(0, '#9bd8e8'); lwG.addColorStop(1, '#68acc4');
    wctx.fillStyle = lwG;
    wctx.fillRect(0, 177, 256, 79);
    for (let x = 0; x < 256; x += 24) {
      wctx.fillStyle = 'rgba(255,255,255,0.22)'; wctx.fillRect(x, 177, 2, 79);
      wctx.fillStyle = 'rgba(15,45,65,0.25)'; wctx.fillRect(x + 2, 177, 1.5, 79);
      // Small rivet dots
      wctx.fillStyle = '#366882';
      wctx.fillRect(x + 11, 186, 3, 3);
      wctx.fillRect(x + 11, 240, 3, 3);
    }
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.ClampToEdgeWrapping;
    wallTex.anisotropy = 4;

    // Retro framed diner poster texture
    const pc = document.createElement('canvas');
    pc.width = 96; pc.height = 128;
    const pctx = pc.getContext('2d');
    pctx.fillStyle = '#f8fafc'; pctx.fillRect(0, 0, 96, 128);
    pctx.fillStyle = '#dbeafe'; pctx.fillRect(6, 6, 84, 116);
    pctx.fillStyle = '#1d4ed8'; pctx.beginPath(); pctx.arc(48, 72, 22, 0, Math.PI * 2); pctx.fill();
    pctx.fillStyle = '#facc15'; pctx.fillRect(43, 56, 10, 30);
    pctx.fillStyle = '#f6d5b8'; pctx.beginPath(); pctx.arc(48, 42, 14, 0, Math.PI * 2); pctx.fill();
    pctx.fillStyle = '#0f172a'; pctx.fillRect(42, 39, 3, 3); pctx.fillRect(51, 39, 3, 3);
    pctx.fillStyle = '#b45309'; pctx.font = 'bold 12px sans-serif'; pctx.textAlign = 'center';
    pctx.fillText('VAULT 42', 48, 112);
    const posterTex = new THREE.CanvasTexture(pc);

    elev3d.dinerTex = {
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.34, metalness: 0.12 }),
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.62, metalness: 0.08 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x5c8ab2, roughness: 0.72, metalness: 0.08 }),
      boothMat: new THREE.MeshStandardMaterial({ color: 0xd97d82, roughness: 0.5, metalness: 0.08 }),
      boothSideMat: new THREE.MeshStandardMaterial({ color: 0xb96469, roughness: 0.58, metalness: 0.06 }),
      tableTopMat: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.35 }),
      pipeMat: new THREE.MeshStandardMaterial({ color: 0x8a825c, roughness: 0.38, metalness: 0.68 }),
      doorFrameMat: new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.45, metalness: 0.55 }),
      doorInnerMat: new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.85, metalness: 0.15 }),
      posterMat: new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.5 }),
      fruitColors: [0xef4444, 0xf97316, 0x22c55e, 0xeab308, 0x16a34a]
    };
    return elev3d.dinerTex;
  }

  function makeDinerBooth3D(dt, facingRight) {
    const bg = new THREE.Group();
    const dir = facingRight ? 1 : -1;
    // Solid pedestal base resting flush on floor (y=0 in local booth coords)
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.92), dt.boothSideMat);
    base.position.set(0, 0.14, 0);
    base.castShadow = true; base.receiveShadow = true;
    bg.add(base);
    // Thick padded seat cushion
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.96), dt.boothMat);
    seat.position.set(dir * 0.04, 0.35, 0);
    seat.castShadow = true; seat.receiveShadow = true;
    bg.add(seat);
    // Tall angled backrest slab with rounded top cap
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.88, 0.96), dt.boothMat);
    back.position.set(-dir * 0.24, 0.72, 0);
    back.rotation.z = dir * 0.08;
    back.castShadow = true; back.receiveShadow = true;
    bg.add(back);
    // 3 vertical quilted upholstery ribs on backrest
    for (let r = -1; r <= 1; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.2), dt.boothSideMat);
      rib.position.set(-dir * 0.13, 0.72, r * 0.28);
      rib.rotation.z = dir * 0.08;
      bg.add(rib);
    }
    return bg;
  }

  function makeSideArchDoor3D(dt) {
    const dg = new THREE.Group();
    // Recessed dark doorway cavity
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.56, 0.92), dt.doorInnerMat);
    inner.position.set(0, 0.78, 0);
    dg.add(inner);
    // Thick metallic doorway jambs & top lintel
    const jambGeo = new THREE.BoxGeometry(0.16, 1.62, 0.11);
    const j1 = new THREE.Mesh(jambGeo, dt.doorFrameMat); j1.position.set(0.04, 0.81, -0.49);
    const j2 = new THREE.Mesh(jambGeo, dt.doorFrameMat); j2.position.set(0.04, 0.81, 0.49);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 1.09), dt.doorFrameMat);
    top.position.set(0.04, 1.62, 0);
    dg.add(j1, j2, top);
    return dg;
  }

  function buildRoomDiner3D(room, w, h, d) {
    const m = elev3d.mats;
    const dt = getDinerTextures3D();
    const g = new THREE.Group();

    // Extra deep interior cavity extending backward while locking front edge at z = +d*0.5!
    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;

    // 1. Checkered floor converging cleanly into the vanishing point (upward-facing plane so underside never pokes out!)
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), dt.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    // Solid front floor bulkhead closing the entire lower edge flush to -h*0.5
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Retro matte blue ceiling plane (faces DOWN only so outside top NEVER pokes into the road above!)
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), dt.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);
    // Solid front ceiling fascia flush with top of room cell
    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Back wall (wrapped with blue upper + B/W checker stripe + aqua wainscoting!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, yCeil - yFloor, 0.14), dt.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    // 4. Left & right converging side walls (matching continuous checker band!)
    const sideGeo = new THREE.BoxGeometry(0.14, yCeil - yFloor, deepD);
    const leftWall = new THREE.Mesh(sideGeo, dt.wallMat);
    leftWall.position.set(-w * 0.5 + VAULT_WALL_THICK * 0.5, (yCeil + yFloor) * 0.5, zMid);
    leftWall.receiveShadow = true;
    const rightWall = new THREE.Mesh(sideGeo, dt.wallMat);
    rightWall.position.set(w * 0.5 - VAULT_WALL_THICK * 0.5, (yCeil + yFloor) * 0.5, zMid);
    rightWall.receiveShadow = true;
    g.add(leftWall, rightWall);

    // 5. Recessed 3D arched steel doorways on BOTH side walls
    const lDoor = makeSideArchDoor3D(dt);
    lDoor.position.set(-w * 0.5 + 0.15, yFloor, zFront - 1.15);
    const rDoor = makeSideArchDoor3D(dt);
    rDoor.rotation.y = Math.PI;
    rDoor.position.set(w * 0.5 - 0.15, yFloor, zFront - 1.15);
    g.add(lDoor, rDoor);

    // 6. Per-bay thick 3D furniture & overhead details
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;

      // Industrial bent brass pipe along upper-left back wall rising into ceiling
      const pHoriz = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.85, 10), dt.pipeMat);
      pHoriz.rotation.z = Math.PI / 2;
      pHoriz.position.set(bx - 0.85, yCeil - 0.42, zBack + 0.24);
      const pVert = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 10), dt.pipeMat);
      pVert.position.set(bx + 0.05, yCeil - 0.21, zBack + 0.24);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), dt.pipeMat);
      elbow.position.set(bx + 0.05, yCeil - 0.42, zBack + 0.24);
      g.add(pHoriz, pVert, elbow);

      // Framed retro Vault 42 poster on back wall
      const poster = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.05), dt.posterMat);
      poster.position.set(bx + 0.72, yCeil - 0.92, zBack + 0.17);
      g.add(poster);

      // Hanging central pendant dome lamp + real warm point light illuminating the 3D space!
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 6), m.rail);
      cord.position.set(bx, yCeil - 0.28, zMid + 0.15);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 12), m.rail);
      shade.position.set(bx, yCeil - 0.58, zMid + 0.15);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), m.glowWarm);
      bulb.position.set(bx, yCeil - 0.68, zMid + 0.15);
      g.add(cord, shade, bulb);

      const pLight = new THREE.PointLight(0xeef6ff, 0.54, 6.8);
      pLight.position.set(bx, yCeil - 0.85, zMid + 0.25);
      g.add(pLight);

      // REAL 3D DINER BOOTH PAIR facing each other with thick cushions & steel table!
      const zBooth = zMid - 0.35;
      const boothL = makeDinerBooth3D(dt, true);
      boothL.position.set(bx - 0.88, yFloor, zBooth);
      const boothR = makeDinerBooth3D(dt, false);
      boothR.position.set(bx + 0.88, yFloor, zBooth);
      g.add(boothL, boothR);

      // Thick beveled steel diner table between the booths
      const tblTop = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.085, 0.94), dt.tableTopMat);
      tblTop.position.set(bx, yFloor + 0.62, zBooth);
      tblTop.castShadow = true; tblTop.receiveShadow = true;
      const tblEdge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.045, 0.98), m.steel);
      tblEdge.position.set(bx, yFloor + 0.59, zBooth);
      const legGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.64, 8);
      const legL = new THREE.Mesh(legGeo, m.rail); legL.position.set(bx - 0.38, yFloor + 0.31, zBooth + 0.24); legL.rotation.z = -0.14;
      const legR = new THREE.Mesh(legGeo, m.rail); legR.position.set(bx + 0.38, yFloor + 0.31, zBooth + 0.24); legR.rotation.z = 0.14;
      const legBL = new THREE.Mesh(legGeo, m.rail); legBL.position.set(bx - 0.38, yFloor + 0.31, zBooth - 0.24); legBL.rotation.z = -0.14;
      const legBR = new THREE.Mesh(legGeo, m.rail); legBR.position.set(bx + 0.38, yFloor + 0.31, zBooth - 0.24); legBR.rotation.z = 0.14;
      g.add(tblTop, tblEdge, legL, legR, legBL, legBR);

      // Left back-corner gray cabinet + colorful stacked fruit crate (only on leftmost bay)
      if (i === 0) {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.56), m.steel);
        cab.position.set(bx - 1.56, yFloor + 0.32, zBack + 0.65);
        cab.castShadow = true; cab.receiveShadow = true;
        const bin = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.52), dt.tableTopMat);
        bin.position.set(bx - 1.56, yFloor + 0.72, zBack + 0.65);
        g.add(cab, bin);
        dt.fruitColors.forEach((col, fi) => {
          const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }));
          fruit.position.set(bx - 1.72 + (fi % 3) * 0.16, yFloor + 0.88 + Math.floor(fi / 3) * 0.08, zBack + 0.58 + (fi % 2) * 0.14);
          g.add(fruit);
        });
      }
    }

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function getQuartersTextures3D() {
    if (elev3d.quartersTex) return elev3d.quartersTex;

    // Warm olive-beige checkered living quarters floor
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fx = fc.getContext('2d');
    const tile = 64;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        fx.fillStyle = (r + c) % 2 === 0 ? '#786c54' : '#5e5441';
        fx.fillRect(c * tile, r * tile, tile, tile);
        fx.strokeStyle = 'rgba(30,24,18,0.22)';
        fx.lineWidth = 2;
        fx.strokeRect(c * tile + 1, r * tile + 1, tile - 2, tile - 2);
      }
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3.2, 2.2);

    // Gray-green (sage) paneled walls with cozy baseboard & horizontal molding
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wx = wc.getContext('2d');
    const wg = wx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#627266');
    wg.addColorStop(0.55, '#546458');
    wg.addColorStop(1, '#445247');
    wx.fillStyle = wg;
    wx.fillRect(0, 0, 256, 256);
    // Vertical panel seams
    wx.strokeStyle = 'rgba(30,40,34,0.34)';
    wx.lineWidth = 2;
    for (let x = 0; x < 256; x += 64) {
      wx.beginPath(); wx.moveTo(x, 0); wx.lineTo(x, 256); wx.stroke();
      wx.fillStyle = 'rgba(220,235,218,0.06)';
      wx.fillRect(x + 3, 22, 58, 178);
    }
    // Upper frieze & warm wood-beige wainscoting rail
    wx.fillStyle = '#3f4b41';
    wx.fillRect(0, 0, 256, 16);
    wx.fillStyle = '#73654e';
    wx.fillRect(0, 186, 256, 8);
    wx.fillStyle = '#39433b';
    wx.fillRect(0, 238, 256, 18);
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(2.4, 1);

    // Warm cream-beige ceiling panels
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 256;
    const cx = cc.getContext('2d');
    cx.fillStyle = '#7b6b56';
    cx.fillRect(0, 0, 256, 256);
    cx.strokeStyle = 'rgba(42,33,24,0.28)';
    cx.lineWidth = 3;
    for (let x = 0; x < 256; x += 64) {
      cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, 256); cx.stroke();
    }
    for (let y = 0; y < 256; y += 64) {
      cx.beginPath(); cx.moveTo(0, y); cx.lineTo(256, y); cx.stroke();
    }
    const ceilTex = new THREE.CanvasTexture(cc);
    ceilTex.wrapS = THREE.RepeatWrapping; ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set(2.8, 2);

    // Personal metal locker front texture (louvered vents + seam + handle)
    const lc = document.createElement('canvas');
    lc.width = 128; lc.height = 256;
    const lx = lc.getContext('2d');
    lx.fillStyle = '#4c4e52';
    lx.fillRect(0, 0, 128, 256);
    lx.strokeStyle = '#2b2d30';
    lx.lineWidth = 4;
    lx.strokeRect(4, 4, 120, 248);
    lx.beginPath(); lx.moveTo(64, 4); lx.lineTo(64, 252); lx.stroke();
    [22, 86].forEach(ox => {
      lx.fillStyle = '#2e3034';
      for (let v = 0; v < 4; v++) lx.fillRect(ox, 28 + v * 10, 24, 5);
      lx.fillRect(ox, 206, 24, 4);
      lx.fillRect(ox, 216, 24, 4);
      lx.fillStyle = '#9ca3af';
      lx.fillRect(ox + (ox < 64 ? 30 : -10), 118, 5, 22);
    });
    const lockerTex = new THREE.CanvasTexture(lc);

    // Striped muted blue-sage retro sofa fabric
    const sc = document.createElement('canvas');
    sc.width = 128; sc.height = 64;
    const sx = sc.getContext('2d');
    for (let x = 0; x < 128; x += 16) {
      sx.fillStyle = (x / 16) % 2 === 0 ? '#7fa0a8' : '#96b4b8';
      sx.fillRect(x, 0, 16, 64);
    }
    const sofaTex = new THREE.CanvasTexture(sc);

    elev3d.quartersTex = {
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.08 }),
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.82, metalness: 0.05 }),
      ceilMat: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.85, metalness: 0.05 }),
      lockerFrontMat: new THREE.MeshStandardMaterial({ map: lockerTex, roughness: 0.55, metalness: 0.35 }),
      lockerSideMat: new THREE.MeshStandardMaterial({ color: 0x3f4146, roughness: 0.58, metalness: 0.38 }),
      metalFrameMat: new THREE.MeshStandardMaterial({ color: 0x5c5247, roughness: 0.42, metalness: 0.72 }),
      blanketMat: new THREE.MeshStandardMaterial({ color: 0x526b80, roughness: 0.86, metalness: 0.02 }),
      blanketEdgeMat: new THREE.MeshStandardMaterial({ color: 0x6c869c, roughness: 0.84, metalness: 0.02 }),
      sheetMat: new THREE.MeshStandardMaterial({ color: 0xded7c8, roughness: 0.9, metalness: 0.0 }),
      rugMat: new THREE.MeshStandardMaterial({ color: 0x5d4b63, roughness: 0.96, metalness: 0.0 }),
      chestMat: new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.72, metalness: 0.06 }),
      sofaMat: new THREE.MeshStandardMaterial({ map: sofaTex, roughness: 0.85, metalness: 0.02 }),
      chairMat: new THREE.MeshStandardMaterial({ color: 0x566439, roughness: 0.82, metalness: 0.04 }),
      tableMat: new THREE.MeshStandardMaterial({ color: 0x6c7a49, roughness: 0.75, metalness: 0.05 }),
      lampStripMat: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.92 }),
      shadeMat: new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xb45309, emissiveIntensity: 0.58, roughness: 0.6 }),
      ventMat: new THREE.MeshStandardMaterial({ color: 0x9c8c74, roughness: 0.62, metalness: 0.2 }),
      rustPipeMat: new THREE.MeshStandardMaterial({ color: 0x875133, roughness: 0.55, metalness: 0.42 }),
      crtMat: new THREE.MeshStandardMaterial({ color: 0x99f6e4, emissive: 0x2dd4bf, emissiveIntensity: 0.42 }),
      suitBlueMat: new THREE.MeshStandardMaterial({ color: 0x25428f, roughness: 0.78 }),
      suitGoldMat: new THREE.MeshStandardMaterial({ color: 0xd4a020, roughness: 0.55 })
    };
    return elev3d.quartersTex;
  }

  function makeBunkBed3D(qt) {
    const bg = new THREE.Group();
    const bw = 1.48, bd = 0.78, bh = 1.66;
    const postGeo = new THREE.CylinderGeometry(0.032, 0.032, bh, 8);
    // 4 tubular metal corner posts
    [[-bw * 0.5, -bd * 0.5], [bw * 0.5, -bd * 0.5], [-bw * 0.5, bd * 0.5], [bw * 0.5, bd * 0.5]].forEach(([px, pz]) => {
      const p = new THREE.Mesh(postGeo, qt.metalFrameMat);
      p.position.set(px, bh * 0.5, pz);
      bg.add(p);
    });
    // Headboard & footboard crossbars
    [-bw * 0.5, bw * 0.5].forEach(px => {
      [0.36, 1.18, 1.62].forEach(ry => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, bd), qt.metalFrameMat);
        bar.position.set(px, ry, 0);
        bg.add(bar);
      });
    });
    // Side ladder rungs on the right front edge
    for (let k = 0; k < 4; k++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 6), qt.metalFrameMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(bw * 0.5 - 0.19, 0.38 + k * 0.28, bd * 0.5 + 0.01);
      bg.add(rung);
    }
    // Lower & upper beds with metal frame rails, cream sheets, pillow & blue-gray blankets
    [0.36, 1.14].forEach(by => {
      const railF = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.045, 0.038), qt.metalFrameMat);
      railF.position.set(0, by - 0.03, bd * 0.5);
      const railB = railF.clone(); railB.position.z = -bd * 0.5;
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.08, 0.13, bd - 0.08), qt.sheetMat);
      mattress.position.set(0, by + 0.05, 0);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry((bw - 0.08) * 0.68, 0.148, bd - 0.05), qt.blanketMat);
      blanket.position.set(0.21, by + 0.06, 0);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.152, bd - 0.04), qt.blanketEdgeMat);
      cuff.position.set(-0.24, by + 0.062, 0);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, bd - 0.22), qt.sheetMat);
      pillow.position.set(-bw * 0.5 + 0.24, by + 0.145, 0);
      bg.add(railF, railB, mattress, blanket, cuff, pillow);
    });
    return bg;
  }

  function makeLockerPair3D(qt) {
    const lg = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.78, 0.52), [
      qt.lockerSideMat, qt.lockerSideMat, qt.lockerSideMat, qt.lockerSideMat, qt.lockerFrontMat, qt.lockerSideMat
    ]);
    box.position.y = 0.89;
    lg.add(box);
    return lg;
  }

  function buildRoomQuarters3D(room, w, h, d) {
    const m = elev3d.mats;
    const qt = getQuartersTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;
    const wallH = yCeil - yFloor;

    // 1. Single-sided upward warm olive-beige checkered floor + flush front fascia
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), qt.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Single-sided downward warm cream ceiling + flush top fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), qt.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);

    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Gray-green (sage) paneled back & side walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), qt.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), qt.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), qt.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Subtle overhead warm ventilation duct & rust pipe along the back upper bulkhead
    const pipeGeo = new THREE.CylinderGeometry(0.065, 0.065, w * 0.72, 8);
    pipeGeo.rotateZ(Math.PI / 2);
    const backPipe = new THREE.Mesh(pipeGeo, qt.rustPipeMat);
    backPipe.position.set(-w * 0.05, yCeil - 0.34, zBack + 0.24);
    g.add(backPipe);
    const ventBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.16), qt.ventMat);
    ventBox.position.set(-w * 0.08, yCeil - 0.36, zBack + 0.28);
    g.add(ventBox);

    // Warm cream-beige ceiling lights + PointLight per bay (calibrated cozy underground warmth)
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 0.24), qt.lampStripMat);
      strip.position.set(bx, yCeil - 0.05, zMid + 0.32);
      g.add(strip);

      const pLight = new THREE.PointLight(0xffe4b5, 0.56, 7.6);
      pLight.position.set(bx, yCeil - 0.55, zMid + 0.42);
      g.add(pLight);
    }

    // Soft hanging dome pendant lamp near center for homier living quarters vibe
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.55, 6), qt.metalFrameMat);
    cord.position.set(room.width >= 2 ? 0.5 : 0, yCeil - 0.28, zMid + 0.1);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.14, 12), qt.sheetMat);
    shade.position.set(room.width >= 2 ? 0.5 : 0, yCeil - 0.58, zMid + 0.1);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), qt.lampStripMat);
    bulb.position.set(room.width >= 2 ? 0.5 : 0, yCeil - 0.65, zMid + 0.1);
    g.add(cord, shade, bulb);

    if (room.width === 1) {
      // Compact cozy single-bay barracks: rug, bunk bed, personal locker & warm bedside lamp
      const rug = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.025, 1.8), qt.rugMat);
      rug.position.set(-0.35, yFloor + 0.013, zBack + 1.55);
      g.add(rug);

      const bunk = makeBunkBed3D(qt);
      bunk.position.set(-0.55, yFloor, zBack + 1.0);
      g.add(bunk);

      const lockers = makeLockerPair3D(qt);
      lockers.position.set(1.1, yFloor, zBack + 0.62);
      g.add(lockers);

      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.44), qt.chestMat);
      chest.position.set(-0.55, yFloor + 0.21, zBack + 2.0);
      g.add(chest);

      const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.16, 10), qt.shadeMat);
      lampShade.position.set(1.1, yFloor + 1.88, zBack + 0.62);
      g.add(lampShade);
    } else {
      // Wide Fallout Shelter horizontal layout: Left = bunk cluster + rug + chest; Mid = lockers; Right = cozy lounge & jumpsuit wardrobe!
      const leftZoneX = -w * 0.28;
      const rug = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.42, 3.8), 0.026, 2.35), qt.rugMat);
      rug.position.set(leftZoneX, yFloor + 0.013, zBack + 1.75);
      g.add(rug);

      // Pair of metal-frame blue-gray bunk beds in perspective depth
      const bunk1 = makeBunkBed3D(qt);
      bunk1.position.set(leftZoneX - 0.88, yFloor, zBack + 1.05);
      bunk1.rotation.y = 0.08;
      const bunk2 = makeBunkBed3D(qt);
      bunk2.position.set(leftZoneX + 0.72, yFloor, zBack + 1.05);
      const bunkBack = makeBunkBed3D(qt);
      bunkBack.position.set(leftZoneX - 0.12, yFloor, zBack + 2.1);
      bunkBack.scale.set(0.92, 0.92, 0.92);
      g.add(bunk1, bunk2);
      if (room.width >= 3) {
        bunkBack.position.set(leftZoneX + 2.35, yFloor, zBack + 0.95);
        g.add(bunkBack);
      }

      // Warm wooden footlocker chest in front of bunks
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.46, 0.5), qt.chestMat);
      chest.position.set(leftZoneX + 0.1, yFloor + 0.23, zBack + 2.42);
      g.add(chest);

      // Mid-room personal metal double locker bank (iconic divider!)
      const lockers = makeLockerPair3D(qt);
      lockers.position.set(0.15, yFloor, zBack + 1.95);
      g.add(lockers);

      // Right lounge zone: striped blue-sage sofa + olive lounge chairs + coffee table with warm amber lamp
      const loungeX = w * 0.23;
      const sofa = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.34, 0.68), qt.sofaMat);
      seat.position.set(0, 0.24, 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.52, 0.18), qt.sofaMat);
      back.position.set(0, 0.58, -0.25);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.66), qt.sofaMat);
      armL.position.set(-0.74, 0.36, 0);
      const armR = armL.clone(); armR.position.x = 0.74;
      sofa.add(seat, back, armL, armR);
      sofa.position.set(loungeX, yFloor, zBack + 0.95);
      g.add(sofa);

      // Two retro olive-green chairs flanking the coffee table
      [-0.96, 0.96].forEach((ox, idx) => {
        const chair = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), qt.chairMat);
        chair.scale.set(1.05, 0.92, 0.95);
        chair.position.set(loungeX + ox, yFloor + 0.32, zBack + 1.85);
        chair.rotation.y = idx === 0 ? 0.55 : -0.55;
        g.add(chair);
      });

      // Low curved olive coffee table + warm glowing orange table lamp
      const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.54, 0.055, 16), qt.tableMat);
      tableTop.scale.set(1.22, 1, 0.68);
      tableTop.position.set(loungeX, yFloor + 0.3, zBack + 2.25);
      const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.28, 8), qt.metalFrameMat);
      tableLeg.position.set(loungeX, yFloor + 0.14, zBack + 2.25);
      const tLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.14, 8), qt.metalFrameMat);
      tLampBase.position.set(loungeX - 0.18, yFloor + 0.39, zBack + 2.25);
      const tLampShade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 10), qt.shadeMat);
      tLampShade.position.set(loungeX - 0.18, yFloor + 0.54, zBack + 2.25);
      g.add(tableTop, tableLeg, tLampBase, tLampShade);

      // Right wall wooden wardrobe rack hanging blue-and-gold Vault jumpsuits
      const wrack = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.72, 1.55), qt.chestMat);
      frame.position.set(0, 0.86, 0);
      wrack.add(frame);
      for (let s = 0; s < 4; s++) {
        const suit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.22), qt.suitBlueMat);
        suit.position.set(-0.22, 1.12, -0.45 + s * 0.3);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.23), qt.suitGoldMat);
        stripe.position.set(-0.22, 1.24, -0.45 + s * 0.3);
        wrack.add(suit, stripe);
      }
      wrack.position.set(w * 0.5 - 0.32, yFloor, zBack + 1.15);
      g.add(wrack);

      // Subtle hanging cyan-tinted retro CRT wall monitor in upper corner
      const tvMount = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 6), qt.metalFrameMat);
      tvMount.position.set(w * 0.5 - 0.55, yCeil - 0.2, zMid + 0.55);
      const tvBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.32), qt.lockerSideMat);
      tvBody.position.set(w * 0.5 - 0.55, yCeil - 0.48, zMid + 0.55);
      tvBody.rotation.y = -0.35;
      const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.32), qt.crtMat);
      tvScreen.position.set(0, 0, 0.165);
      tvBody.add(tvScreen);
      g.add(tvMount, tvBody);
    }

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function getMedbayTextures3D() {
    if (elev3d.medbayTex) return elev3d.medbayTex;

    // Pale seafoam-green clinical square tile walls with muted slate-purple baseboard
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wx = wc.getContext('2d');
    const wg = wx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#5f8b80');
    wg.addColorStop(0.65, '#4f7a70');
    wg.addColorStop(1, '#3f635b');
    wx.fillStyle = wg;
    wx.fillRect(0, 0, 256, 256);
    const ts = 32;
    wx.strokeStyle = 'rgba(20,38,34,0.34)';
    wx.lineWidth = 2;
    for (let x = 0; x <= 256; x += ts) {
      wx.beginPath(); wx.moveTo(x, 0); wx.lineTo(x, 224); wx.stroke();
    }
    for (let y = 0; y <= 224; y += ts) {
      wx.beginPath(); wx.moveTo(0, y); wx.lineTo(256, y); wx.stroke();
    }
    // Clean medical tile sheen
    wx.fillStyle = 'rgba(230,255,248,0.06)';
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 8; c++) {
        if ((r + c) % 3 === 0) wx.fillRect(c * ts + 2, r * ts + 2, ts - 4, ts - 4);
      }
    }
    // Muted plum-slate hospital baseboard (echoes Fallout Shelter Medbay)
    wx.fillStyle = '#4c465e';
    wx.fillRect(0, 224, 256, 32);
    wx.fillStyle = '#625a75';
    wx.fillRect(0, 224, 256, 4);
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(2.5, 1);

    // Crisp pale mint-gray tiled floor
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fx = fc.getContext('2d');
    fx.fillStyle = '#6b8586';
    fx.fillRect(0, 0, 256, 256);
    fx.strokeStyle = 'rgba(25,40,42,0.32)';
    fx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      fx.beginPath(); fx.moveTo(i, 0); fx.lineTo(i, 256); fx.stroke();
      fx.beginPath(); fx.moveTo(0, i); fx.lineTo(256, i); fx.stroke();
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3.2, 2.2);

    // Clean pale clinical ceiling panels
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 256;
    const cx = cc.getContext('2d');
    cx.fillStyle = '#738d86';
    cx.fillRect(0, 0, 256, 256);
    cx.strokeStyle = 'rgba(30,46,42,0.28)';
    cx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      cx.beginPath(); cx.moveTo(i, 0); cx.lineTo(i, 256); cx.stroke();
      cx.beginPath(); cx.moveTo(0, i); cx.lineTo(256, i); cx.stroke();
    }
    const ceilTex = new THREE.CanvasTexture(cc);
    ceilTex.wrapS = THREE.RepeatWrapping; ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set(2.4, 1.8);

    // Retro Stimpak poster texture
    const pc = document.createElement('canvas');
    pc.width = 128; pc.height = 192;
    const px = pc.getContext('2d');
    px.fillStyle = '#8db39d';
    px.fillRect(0, 0, 128, 192);
    px.strokeStyle = '#334c43';
    px.lineWidth = 6;
    px.strokeRect(6, 6, 116, 180);
    // Stylized syringe icon
    px.save();
    px.translate(64, 96);
    px.rotate(-0.42);
    px.fillStyle = '#263430';
    px.fillRect(-16, -42, 32, 68);
    px.fillStyle = '#b91c1c';
    px.fillRect(-10, -24, 20, 36);
    px.fillStyle = '#263430';
    px.fillRect(-3, 26, 6, 36);
    px.fillRect(-12, -52, 24, 10);
    px.restore();
    const posterTex = new THREE.CanvasTexture(pc);

    elev3d.medbayTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.42, metalness: 0.08 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.48, metalness: 0.12 }),
      ceilMat: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.6, metalness: 0.08 }),
      posterMat: new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.72 }),
      lampMat: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf8fafc, emissiveIntensity: 0.96 }),
      frameMat: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.42, metalness: 0.68 }),
      darkTrimMat: new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.55, metalness: 0.45 }),
      whiteSteelMat: new THREE.MeshStandardMaterial({ color: 0xcbd5d6, roughness: 0.38, metalness: 0.42 }),
      bedSheetMat: new THREE.MeshStandardMaterial({ color: 0x6f998f, roughness: 0.85, metalness: 0.02 }),
      pillowMat: new THREE.MeshStandardMaterial({ color: 0xdce7e4, roughness: 0.88 }),
      glassMat: new THREE.MeshStandardMaterial({ color: 0xe2f7f5, transparent: true, opacity: 0.36, roughness: 0.08, metalness: 0.15 }),
      elixirRedMat: new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.48, transparent: true, opacity: 0.86, roughness: 0.15 }),
      elixirMintMat: new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.45, transparent: true, opacity: 0.82, roughness: 0.15 }),
      medPackMat: new THREE.MeshStandardMaterial({ color: 0x4f7d5b, roughness: 0.68 }),
      crossWhiteMat: new THREE.MeshStandardMaterial({ color: 0xe5f0ec, roughness: 0.5 }),
      crossRedMat: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.55 }),
      pipeMat: new THREE.MeshStandardMaterial({ color: 0x2a3136, roughness: 0.46, metalness: 0.68 })
    };
    return elev3d.medbayTex;
  }

  function makeReagentBottle3D(mt, liquidMat, scale = 1.0) {
    const bg = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.24, 10), mt.glassMat);
    glass.position.y = 0.12;
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.15, 10), liquidMat);
    liquid.position.y = 0.095;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.08, 8), mt.frameMat);
    cap.position.y = 0.27;
    bg.add(glass, liquid, cap);
    bg.scale.setScalar(scale);
    return bg;
  }

  function makeMedicalBed3D(mt) {
    const bg = new THREE.Group();
    const bw = 1.62, bd = 0.78;
    // 4 steel tubular bed legs
    [[-bw * 0.46, -bd * 0.42], [bw * 0.46, -bd * 0.42], [-bw * 0.46, bd * 0.42], [bw * 0.46, bd * 0.42]].forEach(([px, pz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.56, 6), mt.frameMat);
      leg.position.set(px, 0.28, pz);
      bg.add(leg);
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.07, bd), mt.frameMat);
    frame.position.y = 0.52;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.08, 0.14, bd - 0.08), mt.bedSheetMat);
    mattress.position.y = 0.61;
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, bd - 0.24), mt.pillowMat);
    pillow.position.set(bw * 0.5 - 0.24, 0.70, 0);
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, bd), mt.frameMat);
    headboard.position.set(-bw * 0.5 + 0.03, 0.68, 0);
    bg.add(frame, mattress, pillow, headboard);
    return bg;
  }

  function makePharmaUnit3D(mt, phase = 0) {
    const ug = new THREE.Group();
    // Base cabinet housing
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.72, 0.76), mt.whiteSteelMat);
    base.position.y = 0.36;
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 0.82), mt.frameMat);
    topCap.position.y = 0.76;
    // Upper manifold header
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 0.62), mt.whiteSteelMat);
    header.position.y = 1.92;
    ug.add(base, topCap, header);

    // Subtle red cross emblem on base cabinet front
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.03), mt.crossRedMat);
    ch.position.set(0, 0.38, 0.39);
    const cv = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.03), mt.crossRedMat);
    cv.position.set(0, 0.38, 0.39);
    ug.add(ch, cv);

    // Twin tall transparent pharmaceutical synthesis cylinders with oscillating serum levels
    [-0.36, 0.36].forEach((cx, idx) => {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.04, 14), mt.glassMat);
      glass.position.set(cx, 1.33, 0.02);
      const liqMat = idx === 0 ? mt.elixirRedMat : mt.elixirMintMat;
      const serum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.76, 12), liqMat);
      serum.position.set(cx, 1.24, 0.02);
      elev3d.animRefs.push({ type: 'bob', mesh: serum, baseY: 1.24, amp: 0.06, phase: phase + idx * 1.6 });

      const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), mt.frameMat);
      capB.position.set(cx, 0.84, 0.02);
      const capT = capB.clone(); capT.position.y = 1.82;
      ug.add(glass, serum, capB, capT);
    });

    // Overhead connecting chrome synthesis tube
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), mt.frameMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(0, 2.08, 0.02);
    ug.add(tube);
    return ug;
  }

  function buildRoomMedbay3D(room, w, h, d) {
    const m = elev3d.mats;
    const mt = getMedbayTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;
    const wallH = yCeil - yFloor;

    // 1. Single-sided upward mint-gray tiled floor + flush front fascia
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), mt.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Single-sided downward pale clinical ceiling + flush top fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), mt.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);

    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Pale seafoam-green ceramic tiled walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), mt.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), mt.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), mt.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Curved upper dark steel conduit ribs along left & right ceiling corners (signature Medbay detail)
    [-1, 1].forEach(side => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, deepD - 0.3), mt.pipeMat);
      rib.position.set(side * (w * 0.5 - 0.52), yCeil - 0.24, zMid);
      g.add(rib);
    });

    // Clean crisp white medical ceiling light + neutral white PointLight per bay
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.12, 4), mt.frameMat);
      housing.rotation.y = Math.PI / 4;
      housing.position.set(bx, yCeil - 0.06, zMid + 0.28);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.36), mt.lampMat);
      lens.position.set(bx, yCeil - 0.12, zMid + 0.28);
      g.add(housing, lens);

      const pLight = new THREE.PointLight(0xf1f5f9, 0.62, 7.8);
      pLight.position.set(bx, yCeil - 0.55, zMid + 0.35);
      g.add(pLight);

      // Stimpak poster on back wall
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.96), mt.posterMat);
      poster.position.set(bx - 1.15, (yCeil + yFloor) * 0.5 + 0.12, zBack + 0.16);
      g.add(poster);
    }

    if (room.width === 1) {
      // Compact 1-bay Medbay: medical bed, reagent shelf, locked safe & small Stimpak synthesis stand
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.34), mt.frameMat);
      shelf.position.set(-0.15, yFloor + 1.56, zBack + 0.32);
      g.add(shelf);
      [-0.5, -0.15, 0.2, 0.48].forEach((ox, idx) => {
        const btl = makeReagentBottle3D(mt, idx % 2 === 0 ? mt.elixirRedMat : mt.elixirMintMat, 1.0);
        btl.position.set(ox, yFloor + 1.6, zBack + 0.32);
        g.add(btl);
      });

      const safe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.52), mt.frameMat);
      safe.position.set(-0.35, yFloor + 0.36, zBack + 0.45);
      g.add(safe);

      const bed = makeMedicalBed3D(mt);
      bed.position.set(0.85, yFloor, zBack + 0.95);
      g.add(bed);

      const unit = makePharmaUnit3D(mt, 0);
      unit.scale.setScalar(0.82);
      unit.position.set(-1.35, yFloor, zBack + 0.65);
      g.add(unit);
    } else {
      // Wide Medbay layout: Left = large Pharma Synthesis Unit + reagent table; Mid = shelf + safe; Right = medical beds!
      const synthX = -w * 0.29;
      const pharma = makePharmaUnit3D(mt, 0.5);
      pharma.position.set(synthX, yFloor, zBack + 0.68);
      g.add(pharma);

      // Round medical pedestal table with transparent reagent bottle & first-aid pack
      const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.36, 0.62, 10), mt.frameMat);
      pedBase.position.set(synthX + 1.35, yFloor + 0.31, zBack + 1.35);
      const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.44, 0.06, 14), mt.whiteSteelMat);
      pedTop.position.set(synthX + 1.35, yFloor + 0.64, zBack + 1.35);
      const tableBtl = makeReagentBottle3D(mt, mt.elixirRedMat, 1.3);
      tableBtl.position.set(synthX + 1.48, yFloor + 0.67, zBack + 1.38);
      const kit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.24), mt.medPackMat);
      kit.position.set(synthX + 1.18, yFloor + 0.75, zBack + 1.32);
      g.add(pedBase, pedTop, tableBtl, kit);

      // Center wall shelf loaded with transparent red/mint reagent bottles & first-aid packs + gray safe below
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.36), mt.frameMat);
      shelf.position.set(0.1, yFloor + 1.62, zBack + 0.32);
      g.add(shelf);
      for (let k = 0; k < 5; k++) {
        const btl = makeReagentBottle3D(mt, k % 2 === 0 ? mt.elixirRedMat : mt.elixirMintMat, 1.15);
        btl.position.set(-0.56 + k * 0.33, yFloor + 1.66, zBack + 0.32);
        g.add(btl);
      }
      const safe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.56), mt.frameMat);
      safe.position.set(0.1, yFloor + 0.39, zBack + 0.46);
      const safeKit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.24), mt.medPackMat);
      safeKit.position.set(0.1, yFloor + 0.9, zBack + 0.46);
      g.add(safe, safeKit);

      // Right bay: clinical medical bed(s) with steel frames + reagent shelf overhead
      const bed1 = makeMedicalBed3D(mt);
      bed1.position.set(w * 0.24, yFloor, zBack + 0.78);
      g.add(bed1);
      if (room.width >= 3) {
        const bed2 = makeMedicalBed3D(mt);
        bed2.position.set(w * 0.24, yFloor, zBack + 1.85);
        g.add(bed2);
      }

      const rShelf = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.32), mt.frameMat);
      rShelf.position.set(w * 0.26, yFloor + 1.56, zBack + 0.32);
      g.add(rShelf);
      for (let k = 0; k < 4; k++) {
        const btl = makeReagentBottle3D(mt, mt.elixirRedMat, 1.05);
        btl.position.set(w * 0.26 - 0.42 + k * 0.28, yFloor + 1.6, zBack + 0.32);
        g.add(btl);
      }
    }

    // Recessed arched dark steel doorways framing left & right walls
    [-1, 1].forEach(side => {
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.20, 1.08), mt.darkTrimMat);
      doorFrame.position.set(side * (w * 0.5 - 0.16), yFloor + 1.10, zBack + 1.75);
      const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.02, 0.90), m.darkSteel);
      doorInner.position.set(side * (w * 0.5 - 0.15), yFloor + 1.01, zBack + 1.75);
      g.add(doorFrame, doorInner);
    });

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function getScienceTextures3D() {
    if (elev3d.scienceTex) return elev3d.scienceTex;

    // Cool blue-gray steel panel walls with muted slate wainscot
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wx = wc.getContext('2d');
    const wg = wx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#4f6073');
    wg.addColorStop(0.62, '#415061');
    wg.addColorStop(1, '#313d4b');
    wx.fillStyle = wg;
    wx.fillRect(0, 0, 256, 256);
    wx.strokeStyle = 'rgba(20,28,38,0.36)';
    wx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 64) {
      wx.beginPath(); wx.moveTo(x, 0); wx.lineTo(x, 256); wx.stroke();
    }
    wx.fillStyle = '#364352';
    wx.fillRect(0, 178, 256, 12);
    wx.fillStyle = '#293340';
    wx.fillRect(0, 224, 256, 32);
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(2.4, 1);

    // Cool pale blue-gray laboratory grid tile floor
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fx = fc.getContext('2d');
    fx.fillStyle = '#7c8c9c';
    fx.fillRect(0, 0, 256, 256);
    fx.strokeStyle = 'rgba(30,42,56,0.28)';
    fx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      fx.beginPath(); fx.moveTo(i, 0); fx.lineTo(i, 256); fx.stroke();
      fx.beginPath(); fx.moveTo(0, i); fx.lineTo(256, i); fx.stroke();
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3.2, 2.2);

    // Cool slate ribbed ceiling
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 256;
    const cx = cc.getContext('2d');
    cx.fillStyle = '#485666';
    cx.fillRect(0, 0, 256, 256);
    cx.strokeStyle = 'rgba(20,28,38,0.34)';
    cx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      cx.beginPath(); cx.moveTo(i, 0); cx.lineTo(i, 256); cx.stroke();
      cx.beginPath(); cx.moveTo(0, i); cx.lineTo(256, i); cx.stroke();
    }
    const ceilTex = new THREE.CanvasTexture(cc);
    ceilTex.wrapS = THREE.RepeatWrapping; ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set(2.4, 1.8);

    // Backlit laboratory observation window backdrop (cool mint-white lab shelves silhouette)
    const bc = document.createElement('canvas');
    bc.width = 256; bc.height = 128;
    const bx = bc.getContext('2d');
    const bg = bx.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, '#9fbdb7');
    bg.addColorStop(0.6, '#7b9c96');
    bg.addColorStop(1, '#587470');
    bx.fillStyle = bg;
    bx.fillRect(0, 0, 256, 128);
    // Faint locker/shelf silhouettes inside adjacent lab bay
    bx.fillStyle = 'rgba(210,235,230,0.45)';
    bx.fillRect(24, 18, 42, 92);
    bx.fillRect(74, 18, 42, 92);
    bx.fillStyle = 'rgba(42,60,58,0.22)';
    for (let sy = 36; sy < 100; sy += 22) {
      bx.fillRect(156, sy, 68, 4);
    }
    bx.strokeStyle = 'rgba(40,56,56,0.28)';
    bx.lineWidth = 3;
    bx.strokeRect(154, 20, 72, 88);
    const obsTex = new THREE.CanvasTexture(bc);

    elev3d.scienceTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.48, metalness: 0.18 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, metalness: 0.16 }),
      ceilMat: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.56, metalness: 0.16 }),
      obsMat: new THREE.MeshStandardMaterial({ map: obsTex, emissive: 0x6b908b, emissiveIntensity: 0.32, roughness: 0.28 }),
      steelMat: new THREE.MeshStandardMaterial({ color: 0x5c6d80, roughness: 0.38, metalness: 0.65 }),
      darkSteelMat: new THREE.MeshStandardMaterial({ color: 0x2c3642, roughness: 0.48, metalness: 0.68 }),
      tableTopMat: new THREE.MeshStandardMaterial({ color: 0x6d7d8e, roughness: 0.34, metalness: 0.52 }),
      greenPipeMat: new THREE.MeshStandardMaterial({ color: 0x4b6355, roughness: 0.52, metalness: 0.45 }),
      limePanelMat: new THREE.MeshStandardMaterial({ color: 0x65a30d, emissive: 0x365314, emissiveIntensity: 0.35, roughness: 0.45 }),
      glassMat: new THREE.MeshStandardMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.18 }),
      elixirGreenMat: new THREE.MeshStandardMaterial({ color: 0x84cc16, emissive: 0x4ade80, emissiveIntensity: 0.62, transparent: true, opacity: 0.86, roughness: 0.14 }),
      elixirGlowMat: new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.58, transparent: true, opacity: 0.82, roughness: 0.16 }),
      lampMat: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, emissive: 0xdbeafe, emissiveIntensity: 0.94 }),
      ledCyanMat: new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.8 })
    };
    return elev3d.scienceTex;
  }

  function makeLabFlask3D(st, liqMat, scale = 1.0) {
    const fg = new THREE.Group();
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.115, 0.16, 10), st.glassMat);
    bulb.position.y = 0.08;
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.098, 0.09, 10), liqMat);
    liq.position.y = 0.055;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.14, 8), st.glassMat);
    neck.position.y = 0.21;
    fg.add(bulb, liq, neck);
    fg.scale.setScalar(scale);
    return fg;
  }

  function makeLargeMicroscope3D(st) {
    const mg = new THREE.Group();
    // Heavy steel pedestal base
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 0.86), st.darkSteelMat);
    base.position.y = 0.09;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.92, 10), st.steelMat);
    pillar.position.set(0.32, 0.62, 0);
    // Curved support arm
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.2), st.steelMat);
    arm.position.set(0.06, 1.04, 0);
    // Huge iconic tilted cylindrical microscope barrel (matches reference screenshot!)
    const barrelGroup = new THREE.Group();
    barrelGroup.position.set(-0.22, 1.32, 0);
    barrelGroup.rotation.z = -0.68;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.92, 14), st.steelMat);
    const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.26, 10), st.darkSteelMat);
    lensRing.position.set(0, -0.52, 0);
    const eyePiece = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.3, 8), st.darkSteelMat);
    eyePiece.position.set(-0.18, 0.56, 0);
    const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), st.ledCyanMat);
    indicator.position.set(0, 0.05, 0.34);
    barrelGroup.add(barrel, lensRing, eyePiece, indicator);
    // Specimen stage directly beneath the objective lens
    const stagePed = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.52, 8), st.darkSteelMat);
    stagePed.position.set(-0.48, 0.36, 0);
    const stagePlate = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.055, 0.52), st.tableTopMat);
    stagePlate.position.set(-0.48, 0.64, 0);
    const sampleDish = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), st.elixirGreenMat);
    sampleDish.position.set(-0.48, 0.69, 0);
    mg.add(base, pillar, arm, barrelGroup, stagePed, stagePlate, sampleDish);
    return mg;
  }

  function buildRoomScience3D(room, w, h, d) {
    const m = elev3d.mats;
    const st = getScienceTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;
    const wallH = yCeil - yFloor;

    // 1. Single-sided upward cool blue-gray lab grid floor + flush front fascia
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), st.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Single-sided downward cool slate ceiling + flush top fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), st.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);

    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Cool blue-gray steel panel walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), st.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), st.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), st.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Overhead dark ventilation ducts & green-slate chemical pipe
    const duct = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.22, 0.42), st.darkSteelMat);
    duct.position.set(0, yCeil - 0.12, zBack + 0.65);
    const pipeGeo = new THREE.CylinderGeometry(0.055, 0.055, w - 0.4, 8);
    pipeGeo.rotateZ(Math.PI / 2);
    const topPipe = new THREE.Mesh(pipeGeo, st.greenPipeMat);
    topPipe.position.set(0, yCeil - 0.3, zBack + 0.24);
    g.add(duct, topPipe);

    // Cool blue-white ceiling dome lights + PointLight per bay
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.08, 12), st.lampMat);
      dome.position.set(bx, yCeil - 0.05, zMid + 0.32);
      g.add(dome);

      const pLight = new THREE.PointLight(0xdce8f8, 0.58, 7.8);
      pLight.position.set(bx, yCeil - 0.55, zMid + 0.42);
      g.add(pLight);
    }

    // Backlit laboratory observation window along back wall
    const obsW = room.width >= 2 ? Math.min(w * 0.48, 3.8) : w * 0.62;
    const obsWin = new THREE.Mesh(new THREE.PlaneGeometry(obsW, 1.38), st.obsMat);
    obsWin.position.set(0, yFloor + 1.48, zBack + 0.16);
    const obsFrame = new THREE.Mesh(new THREE.BoxGeometry(obsW + 0.18, 1.54, 0.06), st.darkSteelMat);
    obsFrame.position.set(0, yFloor + 1.48, zBack + 0.12);
    g.add(obsFrame, obsWin);

    if (room.width === 1) {
      // Compact 1-bay Science Lab: workbench with green RadAway flasks + glass reaction column + tilted microscope
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.72), st.tableTopMat);
      bench.position.set(-0.65, yFloor + 0.68, zBack + 0.92);
      const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.66, 0.6), st.darkSteelMat);
      bLeg.position.set(-1.15, yFloor + 0.33, zBack + 0.92);
      const bLegR = bLeg.clone(); bLegR.position.x = -0.15;
      g.add(bench, bLeg, bLegR);

      [-0.95, -0.58, -0.25].forEach((fx, idx) => {
        const fl = makeLabFlask3D(st, idx === 1 ? st.elixirGlowMat : st.elixirGreenMat, 1.15);
        fl.position.set(fx, yFloor + 0.73, zBack + 0.92);
        g.add(fl);
      });

      const micro = makeLargeMicroscope3D(st);
      micro.scale.setScalar(0.82);
      micro.position.set(0.85, yFloor, zBack + 1.05);
      g.add(micro);
    } else {
      // Wide Fallout Shelter Science Lab: Left = lab bench & fume hood; Center = RadAway synthesis box + green glass reaction tubes; Right = giant tilted microscope!
      const leftX = -w * 0.3;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, 0.78), st.tableTopMat);
      bench.position.set(leftX, yFloor + 0.88, zBack + 1.02);
      const benchLegL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 0.64), st.darkSteelMat);
      benchLegL.position.set(leftX - 0.85, yFloor + 0.43, zBack + 1.02);
      const benchLegR = benchLegL.clone(); benchLegR.position.x = leftX + 0.85;
      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.88, 0.68), st.darkSteelMat);
      hood.position.set(leftX - 0.35, yFloor + 1.62, zBack + 0.65);
      const hoodLed = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), st.ledCyanMat);
      hoodLed.position.set(leftX + 0.18, yFloor + 1.92, zBack + 1.0);
      g.add(bench, benchLegL, benchLegR, hood, hoodLed);

      // Transparent glass flasks & glowing green RadAway reagents on left workbench
      [-0.68, -0.25, 0.22, 0.65].forEach((ox, idx) => {
        const fl = makeLabFlask3D(st, idx % 2 === 0 ? st.elixirGreenMat : st.elixirGlowMat, 1.05 + (idx % 2) * 0.2);
        fl.position.set(leftX + ox, yFloor + 0.93, zBack + 1.05);
        g.add(fl);
      });

      // Center RadAway reactor console with green front louver + transparent glass reaction cylinder
      const rxBox = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.88, 0.72), st.steelMat);
      rxBox.position.set(-0.08, yFloor + 0.44, zBack + 1.38);
      const limeGrill = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.06), st.limePanelMat);
      limeGrill.position.set(0.08, yFloor + 0.38, zBack + 1.75);
      const rGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.02, 12), st.glassMat);
      rGlass.position.set(-0.42, yFloor + 1.38, zBack + 1.38);
      const rCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.74, 12), st.elixirGreenMat);
      rCore.position.set(-0.42, yFloor + 1.28, zBack + 1.38);
      elev3d.animRefs.push({ type: 'bob', mesh: rCore, baseY: yFloor + 1.28, amp: 0.07, phase: 0.6 });

      const vPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.3, 8), st.greenPipeMat);
      vPipe.position.set(0.28, yFloor + 1.5, zBack + 1.35);
      g.add(rxBox, limeGrill, rGlass, rCore, vPipe);

      // Right centerpiece: Giant tilted microscope!
      const micro = makeLargeMicroscope3D(st);
      micro.position.set(w * 0.25, yFloor, zBack + 1.15);
      g.add(micro);

      // Extra transparent green glass tubes along right edge
      const sideCab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.56), st.darkSteelMat);
      sideCab.position.set(w * 0.5 - 0.72, yFloor + 0.34, zBack + 0.86);
      const scFlask = makeLabFlask3D(st, st.elixirGreenMat, 1.25);
      scFlask.position.set(w * 0.5 - 0.72, yFloor + 0.68, zBack + 0.86);
      g.add(sideCab, scFlask);
    }

    // Recessed arched dark steel doorways framing left & right walls
    [-1, 1].forEach(side => {
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.20, 1.08), st.darkSteelMat);
      doorFrame.position.set(side * (w * 0.5 - 0.16), yFloor + 1.10, zBack + 1.75);
      const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.02, 0.90), m.darkSteel);
      doorInner.position.set(side * (w * 0.5 - 0.15), yFloor + 1.01, zBack + 1.75);
      g.add(doorFrame, doorInner);
    });

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function getGymTextures3D() {
    if (elev3d.gymTex) return elev3d.gymTex;

    // Warm brick-maroon & charcoal athletic wall with bold cream/amber racing stripe
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wx = wc.getContext('2d');
    const wg = wx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#4a3539');
    wg.addColorStop(0.65, '#3b2b2f');
    wg.addColorStop(1, '#2a2225');
    wx.fillStyle = wg;
    wx.fillRect(0, 0, 256, 256);
    // Subtle concrete block seams
    wx.strokeStyle = 'rgba(15,12,14,0.34)';
    wx.lineWidth = 2;
    for (let y = 0; y < 224; y += 32) {
      wx.beginPath(); wx.moveTo(0, y); wx.lineTo(256, y); wx.stroke();
    }
    for (let x = 0; x < 256; x += 64) {
      wx.beginPath(); wx.moveTo(x, 0); wx.lineTo(x, 224); wx.stroke();
    }
    // Athletic horizontal Vault stripe
    wx.fillStyle = '#991b1b';
    wx.fillRect(0, 178, 256, 14);
    wx.fillStyle = '#d4a020';
    wx.fillRect(0, 192, 256, 5);
    wx.fillStyle = '#252124';
    wx.fillRect(0, 228, 256, 28);
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(2.4, 1);

    // Dark speckled rubber gym flooring with crisp border lines
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fx = fc.getContext('2d');
    fx.fillStyle = '#2c2e33';
    fx.fillRect(0, 0, 256, 256);
    fx.strokeStyle = 'rgba(15,16,20,0.5)';
    fx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      fx.beginPath(); fx.moveTo(i, 0); fx.lineTo(i, 256); fx.stroke();
      fx.beginPath(); fx.moveTo(0, i); fx.lineTo(256, i); fx.stroke();
    }
    fx.fillStyle = 'rgba(180,185,195,0.08)';
    for (let k = 0; k < 48; k++) {
      fx.fillRect((k * 53) % 250, (k * 97) % 250, 3, 3);
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3.2, 2.2);

    // Dark matte industrial gym ceiling
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 256;
    const cx = cc.getContext('2d');
    cx.fillStyle = '#2b282b';
    cx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      cx.fillStyle = 'rgba(0,0,0,0.28)';
      cx.fillRect(0, y, 256, 5);
    }
    const ceilTex = new THREE.CanvasTexture(cc);
    ceilTex.wrapS = THREE.RepeatWrapping; ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set(2.4, 1.8);

    // Retro gym poster texture
    const pc = document.createElement('canvas');
    pc.width = 128; pc.height = 176;
    const px = pc.getContext('2d');
    px.fillStyle = '#7f1d1d';
    px.fillRect(0, 0, 128, 176);
    px.strokeStyle = '#fde047';
    px.lineWidth = 6;
    px.strokeRect(6, 6, 116, 164);
    px.fillStyle = '#fef08a';
    px.font = 'bold 20px sans-serif';
    px.textAlign = 'center';
    px.fillText('STRENGTH', 64, 40);
    // Barbell icon
    px.fillStyle = '#e2e8f0';
    px.fillRect(28, 92, 72, 8);
    px.fillStyle = '#1f2937';
    px.fillRect(24, 72, 12, 48);
    px.fillRect(92, 72, 12, 48);
    const posterTex = new THREE.CanvasTexture(pc);

    elev3d.gymTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.14 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.08 }),
      ceilMat: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.78, metalness: 0.25 }),
      posterMat: new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.7 }),
      mirrorMat: new THREE.MeshStandardMaterial({ color: 0x8ea3ad, roughness: 0.12, metalness: 0.88 }),
      frameMat: new THREE.MeshStandardMaterial({ color: 0x3f4752, roughness: 0.42, metalness: 0.72 }),
      darkSteelMat: new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.48, metalness: 0.75 }),
      chromeMat: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.9 }),
      redLeatherMat: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.52, metalness: 0.08 }),
      goldMat: new THREE.MeshStandardMaterial({ color: 0xd4a020, roughness: 0.42, metalness: 0.68 }),
      beltMat: new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.92 }),
      lampMat: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.9 })
    };
    return elev3d.gymTex;
  }

  function makePowerRack3D(gt) {
    const rg = new THREE.Group();
    const rw = 1.48, rd = 0.88, rh = 2.04;
    // 4 heavy steel uprights
    [[-rw * 0.5, -rd * 0.5], [rw * 0.5, -rd * 0.5], [-rw * 0.5, rd * 0.5], [rw * 0.5, rd * 0.5]].forEach(([px, pz]) => {
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.08, rh, 0.08), gt.frameMat);
      up.position.set(px, rh * 0.5, pz);
      rg.add(up);
    });
    // Pull-up top crossbars
    [-rd * 0.5, rd * 0.5].forEach(pz => {
      const top = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.08, 0.07, 0.07), gt.frameMat);
      top.position.set(0, rh, pz);
      rg.add(top);
    });
    // Olympic barbell with dual iron plates
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.06, 8), gt.chromeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.12, rd * 0.5);
    rg.add(bar);
    [-0.86, 0.86].forEach(wx => {
      const pBig = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), gt.darkSteelMat);
      pBig.rotation.z = Math.PI / 2;
      pBig.position.set(wx, 1.12, rd * 0.5);
      const pSm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), gt.redLeatherMat);
      pSm.rotation.z = Math.PI / 2;
      pSm.position.set(wx + (wx > 0 ? 0.06 : -0.06), 1.12, rd * 0.5);
      rg.add(pBig, pSm);
    });
    // Padded red-leather weight bench
    const bPad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 1.18), gt.redLeatherMat);
    bPad.position.set(0, 0.44, 0.22);
    const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.88), gt.darkSteelMat);
    bLeg.position.set(0, 0.21, 0.22);
    rg.add(bPad, bLeg);
    return rg;
  }

  function makeDumbbellRack3D(gt) {
    const dg = new THREE.Group();
    [-0.62, 0.62].forEach(px => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.42), gt.darkSteelMat);
      side.position.set(px, 0.39, 0);
      dg.add(side);
    });
    [0.36, 0.7].forEach(sy => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.05, 0.34), gt.frameMat);
      shelf.position.y = sy;
      dg.add(shelf);
      [-0.42, -0.14, 0.14, 0.42].forEach(dx => {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 6), gt.chromeMat);
        handle.rotation.x = Math.PI / 2;
        handle.position.set(dx, sy + 0.09, 0);
        const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 8), gt.darkSteelMat);
        w1.rotation.x = Math.PI / 2;
        w1.position.set(dx, sy + 0.09, -0.1);
        const w2 = w1.clone(); w2.position.z = 0.1;
        dg.add(handle, w1, w2);
      });
    });
    return dg;
  }

  function makeTreadmill3D(gt) {
    const tg = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 1.48), gt.darkSteelMat);
    deck.position.set(0, 0.07, 0);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 1.32), gt.beltMat);
    belt.position.set(0, 0.15, 0);
    [-0.34, 0.34].forEach(px => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.15, 6), gt.frameMat);
      post.position.set(px, 0.68, -0.62);
      post.rotation.x = 0.16;
      tg.add(post);
    });
    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.26, 0.22), gt.darkSteelMat);
    consoleBox.position.set(0, 1.24, -0.54);
    consoleBox.rotation.x = -0.35;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.04), gt.goldMat);
    screen.position.set(0, 1.28, -0.44);
    screen.rotation.x = -0.35;
    tg.add(deck, belt, consoleBox, screen);
    return tg;
  }

  function buildRoomGym3D(room, w, h, d) {
    const m = elev3d.mats;
    const gt = getGymTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;
    const wallH = yCeil - yFloor;

    // 1. Single-sided upward speckled rubber gym floor + flush front fascia
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), gt.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Single-sided downward dark ceiling + flush top fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), gt.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);

    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Brick-maroon & charcoal athletic walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), gt.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), gt.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), gt.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Overhead warm-neutral athletic lights + PointLight per bay
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.28), gt.darkSteelMat);
      housing.position.set(bx, yCeil - 0.05, zMid + 0.32);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.2), gt.lampMat);
      lens.position.set(bx, yCeil - 0.09, zMid + 0.32);
      g.add(housing, lens);

      const pLight = new THREE.PointLight(0xffe9dc, 0.56, 7.6);
      pLight.position.set(bx, yCeil - 0.56, zMid + 0.42);
      g.add(pLight);

      // Large framed wall mirror panel along the back wall
      const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.38, 0.06), gt.darkSteelMat);
      mirrorFrame.position.set(bx - 0.45, yFloor + 1.48, zBack + 0.14);
      const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 1.24), gt.mirrorMat);
      mirror.position.set(bx - 0.45, yFloor + 1.48, zBack + 0.18);
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.94), gt.posterMat);
      poster.position.set(bx + 1.15, yFloor + 1.56, zBack + 0.16);
      g.add(mirrorFrame, mirror, poster);
    }

    // Swinging heavy red leather punching bag helper
    const addBag = (px, pz, phase) => {
      const pivot = new THREE.Group();
      pivot.position.set(px, yCeil - 0.12, pz);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.58, 6), gt.chromeMat);
      chain.position.set(0, -0.29, 0);
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 1.08, 12), gt.redLeatherMat);
      bag.position.set(0, -1.06, 0);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.08, 12), gt.goldMat);
      band.position.set(0, -0.62, 0);
      pivot.add(chain, bag, band);
      g.add(pivot);
      elev3d.animRefs.push({ type: 'swing', mesh: pivot, phase });
    };

    if (room.width === 1) {
      const rack = makePowerRack3D(gt);
      rack.position.set(-0.55, yFloor, zBack + 1.05);
      g.add(rack);
      addBag(1.18, zBack + 1.55, 0.4);
    } else {
      // Wide Fallout Shelter Gym: Left = power rack + bench; Center = dumbbell rack + punching bag; Right = treadmill(s) + extra bag!
      const rack = makePowerRack3D(gt);
      rack.position.set(-w * 0.28, yFloor, zBack + 1.05);
      const dRack = makeDumbbellRack3D(gt);
      dRack.position.set(0.05, yFloor, zBack + 0.65);
      const tread1 = makeTreadmill3D(gt);
      tread1.position.set(w * 0.24, yFloor, zBack + 1.28);
      g.add(rack, dRack, tread1);
      addBag(0.15, zBack + 1.95, 0.2);

      if (room.width >= 3) {
        const tread2 = makeTreadmill3D(gt);
        tread2.position.set(w * 0.24 + 1.15, yFloor, zBack + 1.28);
        g.add(tread2);
        addBag(-w * 0.28 + 1.65, zBack + 1.95, 1.8);
      }
    }

    // Recessed arched dark steel doorways framing left & right walls
    [-1, 1].forEach(side => {
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.20, 1.08), gt.darkSteelMat);
      doorFrame.position.set(side * (w * 0.5 - 0.16), yFloor + 1.10, zBack + 1.75);
      const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.02, 0.90), m.darkSteel);
      doorInner.position.set(side * (w * 0.5 - 0.15), yFloor + 1.01, zBack + 1.75);
      g.add(doorFrame, doorInner);
    });

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function getRadioTextures3D() {
    if (elev3d.radioTex) return elev3d.radioTex;

    // Dark gray acoustic soundproof wall panels with subtle warm-brown lower tile trim
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wx = wc.getContext('2d');
    wx.fillStyle = '#363a3d';
    wx.fillRect(0, 0, 256, 256);
    // Sound-absorption perforated/grooved acoustic foam grid
    for (let y = 0; y < 200; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        wx.fillStyle = ((x + y) / 32) % 2 === 0 ? '#3f4447' : '#2f3437';
        wx.fillRect(x + 2, y + 2, 28, 28);
        wx.fillStyle = 'rgba(20,24,24,0.45)';
        for (let r = 0; r < 3; r++) {
          wx.fillRect(x + 6, y + 8 + r * 7, 20, 3);
        }
      }
    }
    // Lower dark-green wainscot trim
    wx.fillStyle = '#2e3d33';
    wx.fillRect(0, 200, 256, 56);
    wx.fillStyle = '#5c4d2e';
    wx.fillRect(0, 198, 256, 5);
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(2.4, 1);

    // Warm dark slate-brown tiled broadcast floor
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fx = fc.getContext('2d');
    fx.fillStyle = '#47433c';
    fx.fillRect(0, 0, 256, 256);
    fx.strokeStyle = 'rgba(22,20,18,0.4)';
    fx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      fx.beginPath(); fx.moveTo(i, 0); fx.lineTo(i, 256); fx.stroke();
      fx.beginPath(); fx.moveTo(0, i); fx.lineTo(256, i); fx.stroke();
    }
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3.2, 2.2);

    // Warm amber-gray acoustic ceiling
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 256;
    const cx = cc.getContext('2d');
    cx.fillStyle = '#464136';
    cx.fillRect(0, 0, 256, 256);
    cx.strokeStyle = 'rgba(20,18,14,0.36)';
    cx.lineWidth = 3;
    for (let y = 0; y <= 256; y += 64) {
      cx.beginPath(); cx.moveTo(0, y); cx.lineTo(256, y); cx.stroke();
    }
    const ceilTex = new THREE.CanvasTexture(cc);
    ceilTex.wrapS = THREE.RepeatWrapping; ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set(2.4, 1.8);

    // Spectrum analyzer CRT screen texture (green + warm yellow audio bars)
    const sc = document.createElement('canvas');
    sc.width = 256; sc.height = 128;
    const sx = sc.getContext('2d');
    sx.fillStyle = '#0e1914';
    sx.fillRect(0, 0, 256, 128);
    sx.strokeStyle = 'rgba(74,222,128,0.18)';
    sx.lineWidth = 1;
    for (let y = 16; y < 128; y += 22) {
      sx.beginPath(); sx.moveTo(0, y); sx.lineTo(256, y); sx.stroke();
    }
    const bars = [26, 48, 72, 92, 66, 84, 54, 98, 78, 44, 62, 88, 52, 34, 58, 42];
    bars.forEach((bh, idx) => {
      const bx = 12 + idx * 15;
      sx.fillStyle = bh > 80 ? '#facc15' : '#22c55e';
      sx.fillRect(bx, 114 - bh, 10, bh);
    });
    const specTex = new THREE.CanvasTexture(sc);

    // Glowing red ON AIR sign texture
    const oc = document.createElement('canvas');
    oc.width = 256; oc.height = 80;
    const ox = oc.getContext('2d');
    ox.fillStyle = '#7f1d1d';
    ox.fillRect(0, 0, 256, 80);
    ox.strokeStyle = '#fca5a5';
    ox.lineWidth = 6;
    ox.strokeRect(5, 5, 246, 70);
    ox.fillStyle = '#fee2e2';
    ox.font = 'bold 42px monospace';
    ox.textAlign = 'center';
    ox.textBaseline = 'middle';
    ox.fillText('ON AIR', 128, 42);
    const onAirTex = new THREE.CanvasTexture(oc);

    elev3d.radioTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.08 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.12 }),
      ceilMat: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.85, metalness: 0.1 }),
      specMat: new THREE.MeshStandardMaterial({ map: specTex, emissive: 0x22c55e, emissiveIntensity: 0.65 }),
      onAirMat: new THREE.MeshStandardMaterial({ map: onAirTex, emissive: 0xdc2626, emissiveIntensity: 0.78 }),
      darkGreenMat: new THREE.MeshStandardMaterial({ color: 0x2f4438, roughness: 0.56, metalness: 0.34 }),
      consoleBodyMat: new THREE.MeshStandardMaterial({ color: 0x3b493f, roughness: 0.48, metalness: 0.45 }),
      warmYellowMat: new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.92 }),
      signalGreenMat: new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.85 }),
      signalRedMat: new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xdc2626, emissiveIntensity: 0.88 }),
      darkSteelMat: new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.48, metalness: 0.7 }),
      brassMat: new THREE.MeshStandardMaterial({ color: 0xb0842c, roughness: 0.36, metalness: 0.75 }),
      glassMat: new THREE.MeshStandardMaterial({ color: 0xd6e2d8, transparent: true, opacity: 0.24, roughness: 0.12, metalness: 0.12 }),
      speakerConeMat: new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.78, metalness: 0.25 }),
      woodMat: new THREE.MeshStandardMaterial({ color: 0x6b4728, roughness: 0.76 })
    };
    return elev3d.radioTex;
  }

  function makeStudioSpeaker3D(rt, scale = 1.0) {
    const sg = new THREE.Group();
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.38), rt.darkSteelMat);
    cab.position.y = 0.39;
    const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 14), rt.speakerConeMat);
    woofer.rotation.x = Math.PI / 2;
    woofer.position.set(0, 0.28, 0.19);
    const tweeter = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), rt.brassMat);
    tweeter.rotation.x = Math.PI / 2;
    tweeter.position.set(0, 0.56, 0.19);
    sg.add(cab, woofer, tweeter);
    sg.scale.setScalar(scale);
    return sg;
  }

  function makeBroadcastConsole3D(rt) {
    const cg = new THREE.Group();
    // Main beveled dark-green analog console body
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.68, 0.88), rt.consoleBodyMat);
    base.position.y = 0.34;
    // Slanted control deck with warm amber slider strips
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.12, 0.72), rt.darkSteelMat);
    deck.position.set(0, 0.72, 0.06);
    deck.rotation.x = 0.22;
    // Built-in woofer grille on console front
    const frontSpk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 14), rt.speakerConeMat);
    frontSpk.rotation.x = Math.PI / 2;
    frontSpk.position.set(-0.58, 0.34, 0.44);
    // Glowing amber fader / VU meter bar
    const vuBar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.14), rt.warmYellowMat);
    vuBar.position.set(0.32, 0.82, -0.05);
    // Spectrum analyzer CRT screen mounted on console upper bridge
    const monFrame = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.46, 0.26), rt.darkSteelMat);
    monFrame.position.set(-0.42, 1.0, -0.22);
    const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.36), rt.specMat);
    monScreen.position.set(-0.42, 1.0, -0.085);
    // Indicator signal LEDs (green & red)
    const ledG = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), rt.signalGreenMat);
    ledG.position.set(0.78, 0.82, -0.18);
    const ledR = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), rt.signalRedMat);
    ledR.position.set(0.9, 0.82, -0.18);
    // Desk microphone stand
    const micStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.38, 6), rt.brassMat);
    micStem.position.set(0.35, 0.94, 0.2);
    const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), rt.darkSteelMat);
    micHead.position.set(0.35, 1.15, 0.22);
    // Small wooden broadcaster stool in front
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), rt.woodMat);
    stoolTop.position.set(0.18, 0.46, 0.72);
    const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.14, 0.44, 8), rt.darkSteelMat);
    stoolLeg.position.set(0.18, 0.22, 0.72);
    cg.add(base, deck, frontSpk, vuBar, monFrame, monScreen, ledG, ledR, micStem, micHead, stoolTop, stoolLeg);
    return cg;
  }

  function buildRoomRadio3D(room, w, h, d) {
    const m = elev3d.mats;
    const rt = getRadioTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;
    const wallH = yCeil - yFloor;

    // 1. Single-sided upward broadcast floor + flush front fascia
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), rt.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Single-sided downward warm-gray acoustic ceiling + flush top fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), rt.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);

    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Dark gray acoustic soundproof paneled walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), rt.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), rt.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), rt.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Warm yellow recessed studio ceiling light + warm amber PointLight per bay
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.36), rt.darkSteelMat);
      frame.position.set(bx, yCeil - 0.05, zMid + 0.3);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.24), rt.warmYellowMat);
      lens.position.set(bx, yCeil - 0.09, zMid + 0.3);
      g.add(frame, lens);

      const pLight = new THREE.PointLight(0xffd27a, 0.52, 7.2);
      pLight.position.set(bx, yCeil - 0.56, zMid + 0.4);
      g.add(pLight);
    }

    // Glowing ON AIR sign above the broadcast window / console
    const onAirSign = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.1), [
      rt.darkSteelMat, rt.darkSteelMat, rt.darkSteelMat, rt.darkSteelMat, rt.onAirMat, rt.darkSteelMat
    ]);
    onAirSign.position.set(room.width >= 2 ? -w * 0.22 : -0.85, yCeil - 0.48, zBack + 0.22);
    g.add(onAirSign);

    // Inner glass booth window showing background dark-green transmission equipment & spinning reel-to-reel tape deck!
    const winW = room.width >= 2 ? Math.min(w * 0.48, 3.6) : 1.75;
    const winX = room.width >= 2 ? 0.25 : 0;
    const boothBack = new THREE.Mesh(new THREE.BoxGeometry(winW, 1.38, 0.06), rt.darkGreenMat);
    boothBack.position.set(winX, yFloor + 1.48, zBack + 0.12);
    const boothGlass = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.1, 1.28), rt.glassMat);
    boothGlass.position.set(winX, yFloor + 1.48, zBack + 0.46);
    const boothFrame = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.14, 1.5, 0.08), rt.darkSteelMat);
    boothFrame.position.set(winX, yFloor + 1.48, zBack + 0.16);
    g.add(boothBack, boothFrame, boothGlass);

    // Spinning reel-to-reel tape machine mounted inside the booth backdrop
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.18), rt.darkSteelMat);
    deck.position.set(winX - winW * 0.24, yFloor + 1.56, zBack + 0.24);
    g.add(deck);
    [-0.19, 0.19].forEach(rx => {
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 12), rt.brassMat);
      reel.rotation.x = Math.PI / 2;
      reel.position.set(winX - winW * 0.24 + rx, yFloor + 1.58, zBack + 0.35);
      g.add(reel);
      elev3d.animRefs.push({ type: 'spinZ', mesh: reel, spd: 2.8 });
    });

    // Hanging boom studio microphone inside the broadcast window
    const boomArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 6), rt.darkSteelMat);
    boomArm.rotation.z = 0.45;
    boomArm.position.set(winX + 0.15, yFloor + 1.88, zBack + 0.34);
    const boomMic = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), rt.brassMat);
    boomMic.position.set(winX + 0.28, yFloor + 1.62, zBack + 0.34);
    g.add(boomArm, boomMic);

    // Core centerpiece: Large beveled dark-green radio broadcast console with spectrum analyzer & mic
    const consoleDesk = makeBroadcastConsole3D(rt);
    consoleDesk.position.set(room.width >= 2 ? 0.12 : 0, yFloor, zBack + 1.32);
    g.add(consoleDesk);

    // Flanking studio monitor loudspeakers
    const spkL = makeStudioSpeaker3D(rt, 1.0);
    spkL.position.set(room.width >= 2 ? -w * 0.32 : -1.35, yFloor, zBack + 0.72);
    const spkR = makeStudioSpeaker3D(rt, 1.0);
    spkR.position.set(room.width >= 2 ? w * 0.28 : 1.32, yFloor, zBack + 0.72);
    g.add(spkL, spkR);

    // Background communication antenna mast & signal transmission rack (with blinking amber/green beacons)
    const antX = room.width >= 2 ? w * 0.38 : 1.38;
    const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, wallH - 0.3, 8), rt.brassMat);
    antMast.position.set(antX, (yCeil + yFloor) * 0.5, zBack + 0.45);
    const antDish = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.16, 10, 1, true), rt.darkSteelMat);
    antDish.rotation.z = -Math.PI * 0.4;
    antDish.position.set(antX - 0.16, yCeil - 0.72, zBack + 0.48);
    const sigTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), rt.signalGreenMat);
    sigTop.position.set(antX, yCeil - 0.36, zBack + 0.45);
    g.add(antMast, antDish, sigTop);

    if (room.width >= 2) {
      const txRack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.68, 0.56), rt.darkGreenMat);
      txRack.position.set(-w * 0.4 + 0.35, yFloor + 0.84, zBack + 0.62);
      const txPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), rt.specMat);
      txPanel.position.set(-w * 0.4 + 0.35, yFloor + 1.24, zBack + 0.91);
      const txLed = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), rt.warmYellowMat);
      txLed.position.set(-w * 0.4 + 0.52, yFloor + 1.54, zBack + 0.91);
      g.add(txRack, txPanel, txLed);
    }

    // Recessed arched dark steel doorways framing left & right walls
    [-1, 1].forEach(side => {
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.20, 1.08), rt.darkSteelMat);
      doorFrame.position.set(side * (w * 0.5 - 0.16), yFloor + 1.10, zBack + 1.75);
      const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.02, 0.90), m.darkSteel);
      doorInner.position.set(side * (w * 0.5 - 0.15), yFloor + 1.01, zBack + 1.75);
      g.add(doorFrame, doorInner);
    });

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function getStorageTextures3D() {
    if (elev3d.storageTex) return elev3d.storageTex;

    // Gray-green corrugated metal warehouse walls with hazard stripe baseboard
    const wc = document.createElement('canvas');
    wc.width = 256; wc.height = 256;
    const wx = wc.getContext('2d');
    const wg = wx.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#465249');
    wg.addColorStop(0.65, '#3b463e');
    wg.addColorStop(1, '#2b332d');
    wx.fillStyle = wg;
    wx.fillRect(0, 0, 256, 256);
    // Subtle vertical metal corrugation ribs
    for (let x = 0; x < 256; x += 16) {
      wx.fillStyle = 'rgba(0,0,0,0.16)';
      wx.fillRect(x, 0, 5, 224);
      wx.fillStyle = 'rgba(200,220,205,0.05)';
      wx.fillRect(x + 6, 0, 4, 224);
    }
    // Horizontal rivet band
    wx.fillStyle = '#2e3731';
    wx.fillRect(0, 118, 256, 10);
    // Muted amber-black hazard baseboard stripe
    wx.fillStyle = '#262925';
    wx.fillRect(0, 232, 256, 24);
    wx.fillStyle = '#a17a1a';
    for (let x = -24; x < 280; x += 28) {
      wx.beginPath();
      wx.moveTo(x, 256); wx.lineTo(x + 12, 256);
      wx.lineTo(x + 24, 232); wx.lineTo(x + 12, 232);
      wx.closePath(); wx.fill();
    }
    const wallTex = new THREE.CanvasTexture(wc);
    wallTex.wrapS = THREE.RepeatWrapping; wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(2.4, 1);

    // Scuffed dark industrial concrete floor plates
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 256;
    const fx = fc.getContext('2d');
    fx.fillStyle = '#404540';
    fx.fillRect(0, 0, 256, 256);
    fx.strokeStyle = 'rgba(18,22,18,0.45)';
    fx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      fx.beginPath(); fx.moveTo(i, 0); fx.lineTo(i, 256); fx.stroke();
      fx.beginPath(); fx.moveTo(0, i); fx.lineTo(256, i); fx.stroke();
    }
    fx.fillStyle = 'rgba(180,190,175,0.06)';
    fx.fillRect(18, 30, 42, 34); fx.fillRect(142, 118, 48, 36);
    const floorTex = new THREE.CanvasTexture(fc);
    floorTex.wrapS = THREE.RepeatWrapping; floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3.2, 2.2);

    // Dark ribbed steel ceiling
    const cc = document.createElement('canvas');
    cc.width = 256; cc.height = 256;
    const cx = cc.getContext('2d');
    cx.fillStyle = '#2d3530';
    cx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      cx.fillStyle = 'rgba(0,0,0,0.28)';
      cx.fillRect(0, y, 256, 6);
    }
    const ceilTex = new THREE.CanvasTexture(cc);
    ceilTex.wrapS = THREE.RepeatWrapping; ceilTex.wrapT = THREE.RepeatWrapping;
    ceilTex.repeat.set(2.4, 1.8);

    // Heavy metal double locker front
    const lc = document.createElement('canvas');
    lc.width = 128; lc.height = 256;
    const lx = lc.getContext('2d');
    lx.fillStyle = '#3f4b43';
    lx.fillRect(0, 0, 128, 256);
    lx.strokeStyle = '#1f2621';
    lx.lineWidth = 4;
    lx.strokeRect(4, 4, 120, 248);
    lx.beginPath(); lx.moveTo(64, 4); lx.lineTo(64, 252); lx.stroke();
    [22, 86].forEach(ox => {
      lx.fillStyle = '#222824';
      for (let v = 0; v < 4; v++) lx.fillRect(ox, 28 + v * 10, 24, 5);
      lx.fillStyle = '#c49b2c';
      lx.fillRect(ox + (ox < 64 ? 30 : -10), 116, 5, 24);
    });
    const lockerTex = new THREE.CanvasTexture(lc);

    elev3d.storageTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.68, metalness: 0.34 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.82, metalness: 0.14 }),
      ceilMat: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.72, metalness: 0.3 }),
      lockerFrontMat: new THREE.MeshStandardMaterial({ map: lockerTex, roughness: 0.58, metalness: 0.42 }),
      lockerSideMat: new THREE.MeshStandardMaterial({ color: 0x303933, roughness: 0.62, metalness: 0.4 }),
      rackMat: new THREE.MeshStandardMaterial({ color: 0x8f6b24, roughness: 0.54, metalness: 0.52 }),
      darkSteelMat: new THREE.MeshStandardMaterial({ color: 0x252c28, roughness: 0.52, metalness: 0.68 }),
      gunMetalMat: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.36, metalness: 0.82 }),
      crateMat: new THREE.MeshStandardMaterial({ color: 0x7c552e, roughness: 0.86, metalness: 0.04 }),
      militaryMat: new THREE.MeshStandardMaterial({ color: 0x425036, roughness: 0.72, metalness: 0.2 }),
      drumMat: new THREE.MeshStandardMaterial({ color: 0x3d5566, roughness: 0.54, metalness: 0.48 }),
      toolboxMat: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.46, metalness: 0.45 }),
      brassPartMat: new THREE.MeshStandardMaterial({ color: 0xb0842c, roughness: 0.38, metalness: 0.74 }),
      glassMat: new THREE.MeshStandardMaterial({ color: 0xd9e3da, transparent: true, opacity: 0.28, roughness: 0.12, metalness: 0.15 }),
      gearSuitMat: new THREE.MeshStandardMaterial({ color: 0x2b4b8c, roughness: 0.75 }),
      gearTrimMat: new THREE.MeshStandardMaterial({ color: 0xd4a020, roughness: 0.5 }),
      warnLampMat: new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.05 })
    };
    return elev3d.storageTex;
  }

  function makePalletRack3D(st, rw = 1.86) {
    const rg = new THREE.Group();
    // 4 heavy uprights
    [[-rw * 0.5, -0.34], [rw * 0.5, -0.34], [-rw * 0.5, 0.34], [rw * 0.5, 0.34]].forEach(([px, pz]) => {
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.065, 2.18, 0.065), st.rackMat);
      up.position.set(px, 1.09, pz);
      rg.add(up);
    });
    // 3 dense shelving tiers packed with crates, ammo cases, drums & spare parts
    [0.14, 0.88, 1.6].forEach((sy, ti) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.06, 0.06, 0.74), st.rackMat);
      shelf.position.y = sy;
      rg.add(shelf);
      if (ti === 0) {
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.54), st.crateMat);
        c1.position.set(-0.52, sy + 0.29, 0);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.5), st.militaryMat);
        c2.position.set(0.1, sy + 0.25, 0.02);
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.58, 10), st.drumMat);
        drum.position.set(0.62, sy + 0.32, 0);
        rg.add(c1, c2, drum);
      } else if (ti === 1) {
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.48), st.militaryMat);
        c1.position.set(-0.54, sy + 0.26, 0);
        const tb = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.34), st.toolboxMat);
        tb.position.set(0.02, sy + 0.15, 0.06);
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.48), st.crateMat);
        c2.position.set(0.54, sy + 0.29, -0.02);
        rg.add(c1, tb, c2);
      } else {
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.48), st.crateMat);
        c1.position.set(-0.46, sy + 0.24, 0);
        const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.44, 8), st.drumMat);
        p1.position.set(0.14, sy + 0.25, 0);
        const spare = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 12), st.brassPartMat);
        spare.rotation.x = Math.PI / 2;
        spare.position.set(0.56, sy + 0.08, 0.04);
        rg.add(c1, p1, spare);
      }
    });
    return rg;
  }

  function makeWeaponRack3D(st) {
    const wg = new THREE.Group();
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.56, 0.08), st.crateMat);
    back.position.set(0, 0.86, -0.1);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 0.34), st.darkSteelMat);
    base.position.y = 0.07;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.07, 0.16), st.darkSteelMat);
    bar.position.set(0, 0.96, 0.02);
    wg.add(back, base, bar);
    // 4 upright rifles/shotguns slotted cleanly on the weapon rack
    [-0.39, -0.13, 0.13, 0.39].forEach(wx => {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.08), st.crateMat);
      stock.position.set(wx, 0.35, 0.03);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.88, 6), st.gunMetalMat);
      barrel.position.set(wx, 0.92, 0.03);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6), st.brassPartMat);
      scope.position.set(wx, 0.78, 0.08);
      wg.add(stock, barrel, scope);
    });
    return wg;
  }

  function makeGearDisplayCase3D(st) {
    const dg = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.62), st.darkSteelMat);
    plinth.position.y = 0.26;
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.66), st.darkSteelMat);
    topCap.position.y = 1.72;
    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.14, 0.54), st.glassMat);
    glassBox.position.y = 1.1;
    // Armored Vault chestplate + brass shoulder pads & helmet inside display case
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.24), st.gearSuitMat);
    torso.position.y = 1.04;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.09, 0.25), st.gearTrimMat);
    stripe.position.y = 1.12;
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), st.darkSteelMat);
    helm.position.y = 1.46;
    dg.add(plinth, topCap, glassBox, torso, stripe, helm);
    return dg;
  }

  function makeHeavyLocker3D(st) {
    const lg = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.88, 0.58), [
      st.lockerSideMat, st.lockerSideMat, st.lockerSideMat, st.lockerSideMat, st.lockerFrontMat, st.lockerSideMat
    ]);
    box.position.y = 0.94;
    lg.add(box);
    return lg;
  }

  function makeSupplyCluster3D(st) {
    const sg = new THREE.Group();
    const bigCrate = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.52, 0.54), st.crateMat);
    bigCrate.position.set(0, 0.26, 0);
    const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.28), st.toolboxMat);
    toolbox.position.set(0.05, 0.63, 0.04);
    const gear = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.036, 6, 12), st.brassPartMat);
    gear.position.set(-0.22, 0.61, 0.08);
    gear.rotation.x = 0.55;
    const sparePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.58, 8), st.darkSteelMat);
    sparePipe.rotation.z = Math.PI / 2;
    sparePipe.position.set(0.46, 0.04, 0.2);
    sg.add(bigCrate, toolbox, gear, sparePipe);
    return sg;
  }

  function buildRoomStorage3D(room, w, h, d) {
    const m = elev3d.mats;
    const st = getStorageTextures3D();
    const g = new THREE.Group();

    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const zMid = (zFront + zBack) * 0.5;
    const yFloor = -h * 0.5 + 0.12;
    const yCeil = h * 0.5 - 0.1;
    const wallH = yCeil - yFloor;

    // 1. Single-sided upward industrial concrete floor + flush front fascia
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), st.floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, yFloor, zMid);
    floorMesh.receiveShadow = true;
    g.add(floorMesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.14), m.darkSteel);
    trim.position.set(0, -h * 0.5 + 0.08, zFront - 0.04);
    g.add(trim);

    // 2. Single-sided downward dark ribbed ceiling + flush top fascia
    const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, deepD), st.ceilMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(0, yCeil, zMid);
    g.add(ceilMesh);

    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.14), m.darkSteel);
    topTrim.position.set(0, h * 0.5 - 0.07, zFront - 0.04);
    g.add(topTrim);

    // 3. Gray-green corrugated metal walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, VAULT_WALL_THICK), st.wallMat);
    backWall.position.set(0, (yCeil + yFloor) * 0.5, zBack + VAULT_WALL_THICK * 0.5);
    backWall.receiveShadow = true;
    g.add(backWall);

    const _lShared = hasAdjacentRoom(room, 'left');
    const _rShared = hasAdjacentRoom(room, 'right');
    const _lThick = _lShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const _rThick = _rShared ? (VAULT_WALL_THICK * 0.5) : VAULT_WALL_THICK;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(_lThick, wallH, deepD), st.wallMat);
    leftWall.position.set(-w * 0.5 + _lThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(_rThick, wallH, deepD), st.wallMat);
    rightWall.position.set(w * 0.5 - _rThick * 0.5, (yCeil + yFloor) * 0.5, zMid);
    g.add(leftWall, rightWall);

    // Localized yellow hazard warning lamps + intentionally dimmer PointLight (0.42 < Science Lab 0.58)
    for (let i = 0; i < room.width; i++) {
      const bx = (i - (room.width - 1) * 0.5) * elev3d.UNIT_W;
      const cage = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.2), st.darkSteelMat);
      cage.position.set(bx, yCeil - 0.06, zMid + 0.35);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.11, 10), st.warnLampMat);
      beacon.position.set(bx, yCeil - 0.14, zMid + 0.35);
      g.add(cage, beacon);

      const pLight = new THREE.PointLight(0xffcf70, 0.42, 6.8);
      pLight.position.set(bx, yCeil - 0.58, zMid + 0.45);
      g.add(pLight);
    }

    if (room.width === 1) {
      // Dense 1-bay armory/warehouse: multi-tier rack + weapon rack + crates/tools
      const rack = makePalletRack3D(st, 1.72);
      rack.position.set(-0.78, yFloor, zBack + 0.62);
      const wRack = makeWeaponRack3D(st);
      wRack.position.set(0.82, yFloor, zBack + 0.36);
      const cluster = makeSupplyCluster3D(st);
      cluster.position.set(-0.48, yFloor, zBack + 1.92);
      g.add(rack, wRack, cluster);
    } else {
      // Deep multi-layer warehouse: back racks + lockers + weapon rack + gear showcase + foreground supply clusters
      const backLeftRack = makePalletRack3D(st, 1.92);
      backLeftRack.position.set(-w * 0.31, yFloor, zBack + 0.58);
      const backMidLocker = makeHeavyLocker3D(st);
      backMidLocker.position.set(-0.55, yFloor, zBack + 0.48);
      const wRack = makeWeaponRack3D(st);
      wRack.position.set(0.68, yFloor, zBack + 0.34);
      const backRightCase = makeGearDisplayCase3D(st);
      backRightCase.position.set(w * 0.28, yFloor, zBack + 0.58);
      g.add(backLeftRack, backMidLocker, wRack, backRightCase);

      // Extra mid-depth shelving / locker for 3-wide vaults to amplify spatial depth
      if (room.width >= 3) {
        const extraRack = makePalletRack3D(st, 1.76);
        extraRack.position.set(w * 0.41 - 0.45, yFloor, zBack + 1.65);
        extraRack.rotation.y = -0.35;
        g.add(extraRack);
      }

      // Foreground supply crates, red toolboxes, brass spare gears & steel pipes
      const clusterL = makeSupplyCluster3D(st);
      clusterL.position.set(-w * 0.22, yFloor, zBack + 2.15);
      const clusterR = makeSupplyCluster3D(st);
      clusterR.rotation.y = 0.42;
      clusterR.position.set(w * 0.16, yFloor, zBack + 2.22);
      g.add(clusterL, clusterR);

      // Yellow stanchion warning light pole mid-room
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.65, 6), st.darkSteelMat);
      pole.position.set(0.1, yFloor + 0.82, zBack + 1.52);
      const topWarn = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), st.warnLampMat);
      topWarn.position.set(0.1, yFloor + 1.68, zBack + 1.52);
      g.add(pole, topWarn);
    }

    // Recessed dark steel doorways with small yellow hazard beacons overhead
    [-1, 1].forEach(side => {
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.20, 1.08), st.darkSteelMat);
      doorFrame.position.set(side * (w * 0.5 - 0.16), yFloor + 1.10, zBack + 1.75);
      const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.02, 0.90), m.darkSteel);
      doorInner.position.set(side * (w * 0.5 - 0.15), yFloor + 1.01, zBack + 1.75);
      const dWarn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.16), st.warnLampMat);
      dWarn.position.set(side * (w * 0.5 - 0.18), yFloor + 2.28, zBack + 1.75);
      g.add(doorFrame, doorInner, dWarn);
    });

    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  function buildElevatorShaftGroup3D(shaftRooms) {
    const m = elev3d.mats;
    const { UNIT_W, UNIT_H, UNIT_D } = elev3d;
    const col = shaftRooms[0].col;
    const minRow = Math.min(...shaftRooms.map(r => r.row));
    const maxRow = Math.max(...shaftRooms.map(r => r.row));
    elev3d.minRow = minRow;
    elev3d.maxRow = maxRow;

    const sg = new THREE.Group();
    const shaftX = (col + 0.5 - COLS * 0.5) * UNIT_W;
    sg.position.set(shaftX, 0, 0);

    const floorLEDs = [];
    for (let r = minRow; r <= maxRow; r++) {
      const { h, yMid } = roomCellBounds3D(r);
      const fg = new THREE.Group();
      fg.position.y = yMid;

      const back = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W, h, 0.18), m.concrete);
      back.position.set(0, 0, -UNIT_D * 0.5 + 0.09);
      back.receiveShadow = true;
      fg.add(back);

      const sideGeo = new THREE.BoxGeometry(0.14, h, UNIT_D * 0.72);
      const lW = new THREE.Mesh(sideGeo, m.darkSteel);
      lW.position.set(-UNIT_W * 0.5 + 0.07, 0, -UNIT_D * 0.14);
      const rW = new THREE.Mesh(sideGeo, m.darkSteel);
      rW.position.set(UNIT_W * 0.5 - 0.07, 0, -UNIT_D * 0.14);
      fg.add(lW, rW);

      const slab = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W, 0.15, UNIT_D), m.steel);
      slab.position.set(0, -h * 0.5 + 0.075, 0);
      slab.receiveShadow = true;
      fg.add(slab);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W - 0.12, 0.06, 0.06), m.yellow);
      strip.position.set(0, -h * 0.5 + 0.05, UNIT_D * 0.5 - 0.02);
      fg.add(strip);

      // Diagonal X-bracing
      const braceLen = Math.hypot(UNIT_W - 0.35, h - 0.35);
      const braceGeo = new THREE.BoxGeometry(braceLen, 0.065, 0.065);
      const ang = Math.atan2(h - 0.35, UNIT_W - 0.35);
      const b1 = new THREE.Mesh(braceGeo, m.steel);
      b1.position.set(0, 0, -UNIT_D * 0.5 + 0.22); b1.rotation.z = ang;
      const b2 = new THREE.Mesh(braceGeo, m.steel);
      b2.position.set(0, 0, -UNIT_D * 0.5 + 0.22); b2.rotation.z = -ang;
      fg.add(b1, b2);

      // Vertical rails
      const railGeo = new THREE.BoxGeometry(0.09, h, 0.12);
      const rl = new THREE.Mesh(railGeo, m.rail);
      rl.position.set(-UNIT_W * 0.5 + 0.22, 0, 0);
      const rr = new THREE.Mesh(railGeo, m.rail);
      rr.position.set(UNIT_W * 0.5 - 0.22, 0, 0);
      fg.add(rl, rr);

      // Side call button & arrival LED
      const ledColor = r === 0 ? 0xfacc15 : (r % 2 === 1 ? 0x4ade80 : 0xf59e0b);
      const ledMat = new THREE.MeshStandardMaterial({ color: ledColor, emissive: ledColor, emissiveIntensity: 0.25 });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), ledMat);
      led.position.set(UNIT_W * 0.5 - 0.16, 0.05, UNIT_D * 0.5 - 0.05);
      fg.add(led);
      floorLEDs.push({ mat: ledMat, row: r });

      sg.add(fg);
    }

    const topBounds = roomCellBounds3D(minRow);
    const roofY = topBounds.yTop;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(UNIT_W, 0.2, UNIT_D), m.steel);
    roof.position.set(0, roofY - 0.08, 0);
    sg.add(roof);

    const motorWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 18), m.yellow);
    motorWheel.rotation.z = Math.PI / 2;
    motorWheel.position.set(0, roofY + 0.24, 0);
    sg.add(motorWheel);

    // Moving 3D Cab
    const CAB_W = 3.1, CAB_H = 2.38, CAB_D = 1.68;
    const cab = new THREE.Group();
    const cFloor = new THREE.Mesh(new THREE.BoxGeometry(CAB_W, 0.12, CAB_D), m.darkSteel);
    cFloor.position.set(0, -CAB_H * 0.5 + 0.06, 0);
    const cCeil = new THREE.Mesh(new THREE.BoxGeometry(CAB_W, 0.14, CAB_D), m.steel);
    cCeil.position.set(0, CAB_H * 0.5 - 0.07, 0);
    const cLightBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.35), m.glowYellow);
    cLightBar.position.set(0, CAB_H * 0.5 - 0.16, 0);
    const cabPoint = new THREE.PointLight(0xffe8a3, 2.35, 7.8);
    cabPoint.position.set(0, 0.4, 0.2);
    const cBack = new THREE.Mesh(new THREE.BoxGeometry(CAB_W, CAB_H - 0.2, 0.08), m.cabWall);
    cBack.position.set(0, 0, -CAB_D * 0.5 + 0.04);
    const cSideGeo = new THREE.BoxGeometry(0.08, CAB_H - 0.2, CAB_D);
    const cL = new THREE.Mesh(cSideGeo, m.cabWall); cL.position.set(-CAB_W * 0.5 + 0.04, 0, 0);
    const cR = new THREE.Mesh(cSideGeo, m.cabWall); cR.position.set(CAB_W * 0.5 - 0.04, 0, 0);
    const cabPulley = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 14), m.yellow);
    cabPulley.rotation.z = Math.PI / 2;
    cabPulley.position.set(0, CAB_H * 0.5 + 0.16, 0);
    cab.add(cFloor, cCeil, cLightBar, cabPoint, cBack, cL, cR, cabPulley);

    function makeDoor(side) {
      const dg = new THREE.Group();
      const dw = CAB_W * 0.48;
      dg.add(new THREE.Mesh(new THREE.BoxGeometry(dw, CAB_H - 0.26, 0.07), m.steel));
      const win = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.46, 0.62, 0.09), m.glass);
      win.position.set(side * -0.05, 0.3, 0);
      dg.add(win);
      dg.position.set(side * (dw * 0.5), 0, CAB_D * 0.5 - 0.035);
      return dg;
    }
    const doorL = makeDoor(-1);
    const doorR = makeDoor(1);
    cab.add(doorL, doorR);

    // Empty elevator cab (no fake mannequin)
    sg.add(cab);

    const cableGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
    const cableL = new THREE.Mesh(cableGeo, m.cable);
    const cableR = new THREE.Mesh(cableGeo, m.cable);
    const cw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.98, 0.2), m.darkSteel);
    cw.position.set(-0.68, 0, -UNIT_D * 0.5 + 0.36);
    sg.add(cableL, cableR, cw);

    elev3d.elevRig = { cab, doorL, doorR, motorWheel, cabPulley, cableL, cableR, cw, floorLEDs, roofY, CAB_W, CAB_H, minRow, maxRow };
    return sg;
  }

  function getSurfaceTextures3D() {
    if (elev3d.surfTex) return elev3d.surfTex;
    // Asphalt road texture with tire tracks, gravel shoulders & crisp yellow dashed lane line
    const rc = document.createElement('canvas');
    rc.width = 512; rc.height = 128;
    const rctx = rc.getContext('2d');
    const ag = rctx.createLinearGradient(0, 0, 0, 128);
    ag.addColorStop(0.00, '#6e5b42'); // far desert shoulder
    ag.addColorStop(0.16, '#4f4638');
    ag.addColorStop(0.24, '#363432'); // asphalt edge
    ag.addColorStop(0.50, '#44413c'); // road center
    ag.addColorStop(0.78, '#33312e');
    ag.addColorStop(0.86, '#4c4335');
    ag.addColorStop(1.00, '#5a4b36'); // near concrete/dirt shoulder
    rctx.fillStyle = ag; rctx.fillRect(0, 0, 512, 128);
    // Subtle asphalt aggregate grain
    for (let i = 0; i < 650; i++) {
      const gx = (i * 73) % 512, gy = 26 + ((i * 37) % 74);
      rctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
      rctx.fillRect(gx, gy, 2, 1.5);
    }
    // Faint worn edge lines
    rctx.fillStyle = 'rgba(226,232,240,0.28)';
    rctx.fillRect(0, 29, 512, 2.5);
    rctx.fillRect(0, 96, 512, 2.5);
    // Crisp yellow dashed highway centerline
    rctx.fillStyle = '#eab308';
    for (let x = 14; x < 512; x += 64) {
      rctx.fillRect(x, 61, 34, 5.5);
    }
    const roadTex = new THREE.CanvasTexture(rc);
    roadTex.wrapS = THREE.RepeatWrapping; roadTex.wrapT = THREE.ClampToEdgeWrapping;
    roadTex.repeat.set(20, 1);
    roadTex.anisotropy = 4;

    // 3D VAULT-TEC billboard canvas texture
    const bc = document.createElement('canvas');
    bc.width = 256; bc.height = 96;
    const bctx = bc.getContext('2d');
    bctx.fillStyle = '#14261c'; bctx.fillRect(0, 0, 256, 96);
    bctx.strokeStyle = '#facc15'; bctx.lineWidth = 6; bctx.strokeRect(5, 5, 246, 86);
    bctx.fillStyle = '#facc15'; bctx.font = 'bold 34px sans-serif'; bctx.textAlign = 'center'; bctx.textBaseline = 'middle';
    bctx.fillText('VAULT-TEC', 128, 42);
    bctx.fillStyle = '#94a3b8'; bctx.font = 'bold 14px sans-serif';
    bctx.fillText('SECTOR 42 · WELCOME HOME', 128, 72);
    const boardTex = new THREE.CanvasTexture(bc);

    elev3d.surfTex = {
      roadMat: new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78, metalness: 0.08 }),
      sandMat: new THREE.MeshStandardMaterial({ color: 0x6b563a, roughness: 0.95, metalness: 0.02 }),
      mesaNearMat: new THREE.MeshStandardMaterial({ color: 0x4f3f2b, roughness: 0.92, metalness: 0.02 }),
      mesaFarMat: new THREE.MeshStandardMaterial({ color: 0x3b3529, roughness: 0.95, metalness: 0.02 }),
      boardMat: new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.45, metalness: 0.2 }),
      postMat: new THREE.MeshStandardMaterial({ color: 0x2c2926, roughness: 0.65, metalness: 0.5 })
    };
    return elev3d.surfTex;
  }

  function buildSurfaceWorld3D() {
    const st = getSurfaceTextures3D();
    const g = new THREE.Group();
    const zFront = elev3d.UNIT_D * 0.5;

    // 1. Real 3D receding asphalt highway road along y = 0 stretching left & right to the horizon!
    const roadDepth = 7.4;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(360, roadDepth), st.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.01, zFront - roadDepth * 0.5);
    road.receiveShadow = true;
    g.add(road);

    // 2. Vast sandy desert ground extending deep behind the highway (pushed far back!)
    const sandDepth = 30;
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(420, sandDepth), st.sandMat);
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(0, -0.02, zFront - roadDepth - sandDepth * 0.5);
    g.add(sand);

    // 3. Real 3D VAULT-TEC billboard standing across the highway at z = -7.2
    const bbX = (5.4 - COLS * 0.5) * elev3d.UNIT_W;
    const bbZ = -7.2;
    const postGeo = new THREE.BoxGeometry(0.24, 3.0, 0.24);
    const p1 = new THREE.Mesh(postGeo, st.postMat); p1.position.set(bbX - 1.6, 1.5, bbZ);
    const p2 = new THREE.Mesh(postGeo, st.postMat); p2.position.set(bbX + 1.6, 1.5, bbZ);
    const board = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.95, 0.22), st.boardMat);
    board.position.set(bbX, 2.75, bbZ + 0.12);
    g.add(p1, p2, board);

    // 4. Roadside 3D utility poles along the far edge of the highway for strong speed/parallax depth!
    [-68, -56, -44, -32, -20, -8, 4, 16, 28, 40, 52, 64].forEach(px => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), st.postMat);
      pole.position.set(px, 1.8, -5.8);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), st.postMat);
      arm.position.set(px, 3.35, -5.8);
      g.add(pole, arm);
    });

    // 5. Real organic undulating 3D mountain ridges (layered harmonic noise, zero flat ruler tops!)
    function makeMountainRidge3D(width, depth, segsX, segsZ, zPos, mat, seed, minH, maxH, sharp) {
      const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        // Smooth bell profile from front edge (0) to ridge crest (1) to back edge (0)
        const zn = (z + depth * 0.5) / depth;
        const env = Math.sin(zn * Math.PI);
        // Multi-octave organic waveform for varied peaks, saddles & valleys
        const n1 = Math.sin(x * 0.055 + seed) * 0.5 + 0.5;
        const n2 = Math.sin(x * 0.135 + seed * 2.1 + z * 0.08) * 0.5 + 0.5;
        const n3 = Math.sin(x * 0.27 + seed * 3.7 - z * 0.14) * 0.5 + 0.5;
        const n4 = Math.abs(Math.sin(x * 0.028 + seed * 0.7));
        let hNorm = n1 * 0.46 + n2 * 0.30 + n3 * 0.14 + n4 * 0.10;
        if (sharp) hNorm = Math.pow(hNorm, 1.38); // crisper jagged mountain peaks
        const h = (minH + hNorm * (maxH - minH)) * Math.pow(env, 0.72);
        pos.setY(i, h - 0.35);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 0, zPos);
      mesh.receiveShadow = true;
      return mesh;
    }

    const midMat = new THREE.MeshStandardMaterial({ color: 0x45392a, roughness: 0.94, metalness: 0.02 });
    const mistFarMat = new THREE.MeshStandardMaterial({ color: 0x363b38, roughness: 0.96, metalness: 0.02 });

    // Near rolling desert dunes / foothills
    g.add(makeMountainRidge3D(260, 12, 120, 8, -16.5, st.mesaNearMat, 1.2, 0.4, 3.8, false));
    // Mid dramatic jagged canyon range
    g.add(makeMountainRidge3D(280, 14, 130, 8, -24.5, midMat, 4.7, 0.9, 6.2, true));
    // Far sweeping atmospheric mountain silhouette
    g.add(makeMountainRidge3D(320, 16, 130, 8, -33.5, mistFarMat, 8.9, 1.4, 8.4, true));

    return g;
  }

  function makeProceduralDweller3D(d) {
    const outfit = getOutfit(d.outfit || 'vault');
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: d.skin || '#f0cfb0', roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: d.hair || '#4a3222', roughness: 0.78 });
    const suitMat = new THREE.MeshStandardMaterial({ color: outfit.color || '#1d4ed8', roughness: 0.62, metalness: 0.08 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: outfit.stripe || '#facc15', roughness: 0.52 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 });
    const jointMat = new THREE.MeshStandardMaterial({ color: outfit.color || '#1e3a8a', roughness: 0.55, metalness: 0.14 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

    // Natural 7.5-head-proportion 1.70m human silhouette (feet at y = 0, crown at y = 1.70m)
    const addPart = (parent, geo, mat, x, y, z, sx=1, sy=1, sz=1) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
      parent.add(m);
      return m;
    };

    // Sculpted legs with hip pivots (y = 0.87m -> feet bottom exact y = 0.00m)
    const buildLeg = (hipX) => {
      const pivot = new THREE.Group();
      pivot.position.set(hipX, 0.87, 0);
      addPart(pivot, new THREE.SphereGeometry(0.056, 12, 10), jointMat, 0, 0, 0);
      addPart(pivot, new THREE.CylinderGeometry(0.068, 0.051, 0.39, 14), suitMat, 0, -0.195, 0); // thigh
      addPart(pivot, new THREE.SphereGeometry(0.047, 12, 10), jointMat, 0, -0.40, 0);           // knee
      addPart(pivot, new THREE.CylinderGeometry(0.049, 0.038, 0.41, 14), suitMat, 0, -0.605, 0); // calf
      addPart(pivot, new THREE.BoxGeometry(0.082, 0.058, 0.21), bootMat, 0, -0.841, 0.04);       // flat boot
      return pivot;
    };
    const legLPivot = buildLeg(-0.092);
    const legRPivot = buildLeg(0.092);

    // Tapered athletic torso: pelvis + abdomen + chest + Vault jumpsuit stripe & collar
    const pelvis = addPart(g, new THREE.CylinderGeometry(0.124, 0.112, 0.14, 16), suitMat, 0, 0.92, 0, 1.14, 1, 0.72);
    const abdomen = addPart(g, new THREE.CylinderGeometry(0.114, 0.120, 0.16, 16), suitMat, 0, 1.06, 0, 1.06, 1, 0.68);
    const torso = addPart(g, new THREE.CylinderGeometry(0.146, 0.115, 0.29, 18), suitMat, 0, 1.27, 0, 1.12, 1, 0.68);
    const stripe = addPart(g, new THREE.BoxGeometry(0.052, 0.49, 0.175), stripeMat, 0, 1.17, 0.02);
    const belt = addPart(g, new THREE.CylinderGeometry(0.122, 0.122, 0.045, 16), bootMat, 0, 0.98, 0, 1.12, 1, 0.73);
    const collar = addPart(g, new THREE.TorusGeometry(0.082, 0.018, 8, 18), stripeMat, 0, 1.41, 0, 1.12, 0.9, 1);
    collar.rotation.x = Math.PI * 0.5;

    // Slender articulated arms with shoulder pivots (y = 1.37m)
    const buildArm = (shX, side) => {
      const pivot = new THREE.Group();
      pivot.position.set(shX, 1.37, 0);
      addPart(pivot, new THREE.SphereGeometry(0.047, 12, 10), jointMat, 0, 0, 0);
      addPart(pivot, new THREE.CylinderGeometry(0.042, 0.035, 0.28, 12), suitMat, side * 0.015, -0.14, 0);
      addPart(pivot, new THREE.SphereGeometry(0.033, 10, 8), jointMat, side * 0.022, -0.29, 0);
      addPart(pivot, new THREE.CylinderGeometry(0.033, 0.026, 0.26, 12), suitMat, side * 0.028, -0.43, 0);
      addPart(pivot, new THREE.SphereGeometry(0.032, 10, 8), skinMat, side * 0.030, -0.58, 0, 0.82, 1.22, 0.62);
      return pivot;
    };
    const armLPivot = buildArm(-0.20, -1);
    const armRPivot = buildArm(0.20, 1);

    // Neck + sculpted oval head + hair cap (crown exact y = 1.70m)
    addPart(g, new THREE.CylinderGeometry(0.048, 0.056, 0.09, 14), skinMat, 0, 1.445, 0);
    const head = addPart(g, new THREE.SphereGeometry(0.105, 18, 16), skinMat, 0, 1.585, 0, 0.88, 1.09, 0.96);
    const hair = addPart(g, new THREE.SphereGeometry(0.112, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, 0, 1.592, -0.008, 0.91, 1.06, 0.99);
    const eyeL = addPart(g, new THREE.SphereGeometry(0.014, 8, 8), eyeMat, -0.036, 1.588, 0.092, 0.9, 1.15, 0.5);
    const eyeR = addPart(g, new THREE.SphereGeometry(0.014, 8, 8), eyeMat, 0.036, 1.588, 0.092, 0.9, 1.15, 0.5);

    // Subtle Ellen red ribbon accent if uniqueLook === 'ellen'
    if (d.uniqueLook === 'ellen' || d.name === '艾莲') {
      const ribMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
      addPart(g, new THREE.BoxGeometry(0.14, 0.045, 0.05), ribMat, 0, 1.69, 0.04);
    }

    g.add(legLPivot, legRPivot, armLPivot, armRPivot);
    g.traverse(node => {
      if (node.isMesh && node.material !== eyeMat) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    g.userData = { legLPivot, legRPivot, armLPivot, armRPivot, isCustomGLB: false, outfitKey: d.outfit || 'vault' };
    return g;
  }

  let customContactShadowTex = null;
  let customContactShadowGeo = null;
  let customContactShadowMat = null;

  function ensureCustomContactShadow() {
    if (!customContactShadowTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      if (g) {
        const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
        grad.addColorStop(0, 'rgba(0,0,0,0.48)');
        grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
      }
      customContactShadowTex = new THREE.CanvasTexture(c);
      customContactShadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
      customContactShadowMat = new THREE.MeshBasicMaterial({
        map: customContactShadowTex,
        transparent: true,
        depthWrite: false,
      });
    }
    const shadow = new THREE.Mesh(customContactShadowGeo, customContactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.015, 0);
    shadow.renderOrder = 2;
    shadow.userData = { isContactShadow: true, isSharedGLBAsset: true };
    return shadow;
  }

  function convertToUnlitAnimeMaterial(orig, isSkinned) {
    if (!orig) return orig;
    if (Array.isArray(orig)) {
      return orig.map(m => convertToUnlitAnimeMaterial(m, isSkinned));
    }
    const hasMap = Boolean(orig.map);
    if (hasMap && typeof THREE.sRGBEncoding !== 'undefined') {
      orig.map.encoding = THREE.sRGBEncoding;
      orig.map.needsUpdate = true;
    }
    const baseColor = hasMap
      ? new THREE.Color(0xe6ecf0)
      : (orig.color && typeof orig.color.clone === 'function'
          ? orig.color.clone().multiplyScalar(0.92)
          : new THREE.Color(0xe6ecf0));
    const mat = new THREE.MeshBasicMaterial({
      color: baseColor,
      map: hasMap ? orig.map : null,
      transparent: Boolean(orig.transparent),
      opacity: typeof orig.opacity === 'number' ? orig.opacity : 1,
      alphaTest: typeof orig.alphaTest === 'number' ? orig.alphaTest : 0,
      depthWrite: typeof orig.depthWrite === 'boolean' ? orig.depthWrite : !orig.transparent,
      side: typeof orig.side !== 'undefined' ? orig.side : THREE.FrontSide,
      skinning: Boolean(isSkinned || orig.skinning),
      morphTargets: Boolean(orig.morphTargets),
    });
    if (orig.name) mat.name = orig.name;
    mat.userData = { isSharedGLBAsset: true };
    return mat;
  }

  function shouldAddAnimeOutline(node) {
    if (!node || !node.isMesh || !node.geometry) return false;
    const name = String(node.name || '');
    if (/(eye|iris|pupil|brow|lash|mouth|glass|halo|alpha|fx|effect|shadow|glow|outline)/i.test(name)) {
      return false;
    }
    const pos = node.geometry.attributes && node.geometry.attributes.position;
    if (!pos || pos.count === 0 || pos.count > 40000) return false;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.transparent || (typeof m.alphaTest === 'number' && m.alphaTest > 0.05)) return false;
    }
    return true;
  }

  function makeCustomOutlineMesh(node, outlineMat, outlineSkinMat, modelScale) {
    const isSkinned = Boolean(node.isSkinnedMesh && node.skeleton);
    const mat = isSkinned ? outlineSkinMat : outlineMat;
    let outMesh;
    if (isSkinned) {
      const geo = node.geometry.clone();
      const pos = geo.attributes.position;
      const norm = geo.attributes.normal;
      if (pos && norm) {
        const thick = 0.007 / Math.max(0.0001, modelScale || 1);
        for (let i = 0; i < pos.count; i++) {
          pos.setXYZ(
            i,
            pos.getX(i) + norm.getX(i) * thick,
            pos.getY(i) + norm.getY(i) * thick,
            pos.getZ(i) + norm.getZ(i) * thick
          );
        }
        pos.needsUpdate = true;
      }
      outMesh = new THREE.SkinnedMesh(geo, mat);
      outMesh.bind(node.skeleton, node.bindMatrix);
      outMesh.frustumCulled = false;
    } else {
      outMesh = new THREE.Mesh(node.geometry, mat);
      outMesh.scale.setScalar(1.015);
    }
    outMesh.name = `${node.name || 'mesh'}_outline`;
    outMesh.castShadow = false;
    outMesh.receiveShadow = false;
    outMesh.renderOrder = 0;
    outMesh.userData = { isOutlineHull: true, isSharedGLBAsset: true };
    return outMesh;
  }

  function makeCustomGLBDweller3D(template) {
    const g = new THREE.Group();
    const clone = template.clone(true);
    g.add(clone);
    g.add(ensureCustomContactShadow());
    g.userData = { isCustomGLB: true, baseScale: template.userData.baseScale || 1 };
    return g;
  }

  function loadCustomGLBFromFile(file) {
    if (!file) return;
    if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader === 'undefined') {
      toast('GLTFLoader 尚未加载，请检查网络', 'danger');
      return;
    }
    toast(`正在解析 3D 模型：${file.name}…`);
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const loader = new THREE.GLTFLoader();
        loader.parse(ev.target.result, '', gltf => {
          const model = gltf.scene;
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3(); box.getSize(size);
          const center = new THREE.Vector3(); box.getCenter(center);
          // Auto-normalize ANY GLB (cm or m) to exact 1.60m Vault adult height, feet at y = 0!
          const targetH = 1.60;
          const sc = targetH / Math.max(0.001, size.y);
          model.scale.setScalar(sc);
          model.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
          model.userData.baseScale = sc;

          const outlineTargets = [];
          model.traverse(node => {
            if (!node.isMesh) return;
            node.castShadow = false;
            node.receiveShadow = false;
            node.material = convertToUnlitAnimeMaterial(node.material, Boolean(node.isSkinnedMesh));
            if (node.isSkinnedMesh) node.frustumCulled = false;
            if (shouldAddAnimeOutline(node)) outlineTargets.push(node);
          });

          if (outlineTargets.length > 0) {
            const outlineMat = new THREE.MeshBasicMaterial({
              color: 0x1b2028,
              side: THREE.BackSide,
              transparent: true,
              opacity: 0.72,
            });
            const outlineSkinMat = new THREE.MeshBasicMaterial({
              color: 0x1b2028,
              side: THREE.BackSide,
              transparent: true,
              opacity: 0.72,
              skinning: true,
            });
            outlineMat.userData = { isSharedGLBAsset: true };
            outlineSkinMat.userData = { isSharedGLBAsset: true };
            for (const target of outlineTargets) {
              if (!target.parent) continue;
              const outMesh = makeCustomOutlineMesh(target, outlineMat, outlineSkinMat, sc);
              outMesh.position.copy(target.position);
              outMesh.quaternion.copy(target.quaternion);
              if (!target.isSkinnedMesh) {
                outMesh.scale.copy(target.scale).multiplyScalar(1.015);
              } else {
                outMesh.scale.copy(target.scale);
              }
              target.parent.add(outMesh);
            }
          }

          elev3d.customGLBTemplate = model;
          elev3d.customGLBName = file.name.replace(/\.glb$|\.gltf$/i, '');
          // Clear cached meshes so hero dweller (Ellen or first resident) swaps instantly!
          for (const [, entry] of elev3d.dwellerMeshes) {
            if (elev3d.dwellersGroup) elev3d.dwellersGroup.remove(entry.obj);
          }
          elev3d.dwellerMeshes.clear();
          toast(`✅ 已载入 3D 角色模型：${elev3d.customGLBName}`, 'ok');
          refreshElev3DModalButtons();
        }, err => {
          toast('GLB 解析失败：' + (err && err.message ? err.message : '格式不支持'), 'danger');
        });
      } catch (err) {
        toast('加载 GLB 出错：' + err.message, 'danger');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function triggerGLBFilePicker() {
    let inp = document.getElementById('glbFileInput');
    if (!inp) {
      inp = document.createElement('input');
      inp.id = 'glbFileInput';
      inp.type = 'file';
      inp.accept = '.glb,.gltf';
      inp.style.display = 'none';
      inp.onchange = e => {
        if (e.target.files && e.target.files[0]) loadCustomGLBFromFile(e.target.files[0]);
        e.target.value = '';
      };
      document.body.appendChild(inp);
    }
    inp.click();
  }

  function syncVault3DDwellers() {
    if (!elev3d.dwellersGroup) return;
    const dg = elev3d.dwellersGroup;
    const activeIds = new Set();
    const heroDweller = state.dwellers.find(d => d.status === 'vault' && (d.uniqueLook === 'ellen' || d.name === '艾莲'))
                     || state.dwellers.find(d => d.status === 'vault');
    const heroId = heroDweller ? heroDweller.id : -1;

    for (const d of state.dwellers) {
      if (d.status !== 'vault' || !d.x) continue;
      const isEllen = (d.uniqueLook === 'ellen' || d.name === '艾莲');
      const isSeele = (d.uniqueLook === 'seele' || d.name === '希儿');
      if (isSeele) continue;
      if (isEllen && !(elev3d.customGLBTemplate && d.id === heroId)) continue;
      activeIds.add(d.id);
      const wantCustom = !!(elev3d.customGLBTemplate && d.id === heroId);
      let entry = elev3d.dwellerMeshes.get(d.id);
      if (!entry || entry.wantCustom !== wantCustom || (!wantCustom && entry.outfitKey !== (d.outfit || 'vault'))) {
        if (entry) {
          dg.remove(entry.obj);
          if (!entry.wantCustom) disposeObject3D(entry.obj);
        }
        const obj = wantCustom ? makeCustomGLBDweller3D(elev3d.customGLBTemplate) : makeProceduralDweller3D(d);
        dg.add(obj);
        entry = { obj, wantCustom, outfitKey: d.outfit || 'vault' };
        elev3d.dwellerMeshes.set(d.id, entry);
      }
      const rm = getRoomById(d.roomId);
      const cellX = (d.x - layout.x0) / Math.max(1, layout.cellW);
      const wx = (cellX - COLS * 0.5) * elev3d.UNIT_W;
      const floorPad = wantCustom ? 0.12 : 0.14;
      const yFloor = rm ? (roomCellBounds3D(rm.row).yBot + floorPad) : (-(d.row || 0) * elev3d.UNIT_H - elev3d.UNIT_H * 0.5 + floorPad);
      const bob = Math.abs(Math.sin(d.walkPhase || 0)) * (wantCustom ? 0.035 : 0.06);
      const hs = getDwellerHeightScale(d);
      const _hsEff = hs * (wantCustom ? 1.0 : (1.60 / 1.70));
      entry.obj.scale.set(_hsEff, _hsEff, _hsEff);
      // Split residents into two distinct depth activity lanes (front walkway vs back workspace)
      const isBackLane = !wantCustom && ((d.id || 0) % 2 === 1);
      const laneOffset = (((d.id || 0) >> 1) % 3 - 1) * 0.12;
      const wz = wantCustom ? 0.74 : (isBackLane ? (-0.62 + laneOffset) : (0.62 + laneOffset));
      entry.obj.position.set(wx, yFloor + bob, wz);
      const moving = Math.abs((d.targetX || d.x) - d.x) > 1.5;
      const targetYaw = wantCustom
        ? (moving
            ? ((d.dir && d.dir < 0) ? -Math.PI * 0.35 : (d.dir && d.dir > 0) ? Math.PI * 0.35 : 0)
            : ((d.dir && d.dir < 0) ? -0.22 : (d.dir && d.dir > 0) ? 0.22 : 0))
        : ((d.dir && d.dir < 0) ? -Math.PI * 0.45 : (d.dir && d.dir > 0) ? Math.PI * 0.45 : 0);
      entry.obj.rotation.y += (targetYaw - entry.obj.rotation.y) * 0.18;

      if (!wantCustom && entry.obj.userData.legLPivot) {
        const swing = moving ? Math.sin(d.walkPhase || 0) * 0.55 : Math.sin(globalT * 1.8 + d.id) * 0.04;
        entry.obj.userData.legLPivot.rotation.x = swing;
        entry.obj.userData.legRPivot.rotation.x = -swing;
        entry.obj.userData.armLPivot.rotation.x = -swing * 0.7;
        entry.obj.userData.armRPivot.rotation.x = swing * 0.7;
      }
    }
    // Clean up departed dwellers
    for (const [id, entry] of elev3d.dwellerMeshes) {
      if (!activeIds.has(id)) {
        dg.remove(entry.obj);
        if (!entry.wantCustom) disposeObject3D(entry.obj);
        elev3d.dwellerMeshes.delete(id);
      }
    }
  }

  function buildRoomMeshByType3D(room, UNIT_W, UNIT_D) {
    const { h, yMid } = roomCellBounds3D(room.row);
    const w = room.width * UNIT_W;
    let g = null;
    if (room.type === 'door') g = buildRoomDoor3D(room, w, h, UNIT_D);
    else if (room.type === 'power') g = buildRoomPower3D(room, w, h, UNIT_D);
    else if (room.type === 'water') g = buildRoomWater3D(room, w, h, UNIT_D);
    else if (room.type === 'diner') g = buildRoomDiner3D(room, w, h, UNIT_D);
    else if (room.type === 'quarters') g = buildRoomQuarters3D(room, w, h, UNIT_D);
    else if (room.type === 'medbay') g = buildRoomMedbay3D(room, w, h, UNIT_D);
    else if (room.type === 'science') g = buildRoomScience3D(room, w, h, UNIT_D);
    else if (room.type === 'gym') g = buildRoomGym3D(room, w, h, UNIT_D);
    else if (room.type === 'radio') g = buildRoomRadio3D(room, w, h, UNIT_D);
    else if (room.type === 'storage') g = buildRoomStorage3D(room, w, h, UNIT_D);
    else g = makeVaultShell(w, h, UNIT_D, elev3d.mats.concrete);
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
    refreshElev3DModalButtons();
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


