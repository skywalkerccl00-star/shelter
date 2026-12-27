// Auto-extracted modular 3D world, elevator shaft, procedural dwellers & GLB loader
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildStylizedDweller3D } from '../character-style';
import { createGLBCharacterManager, createRoomWanderState3D, stepRoomWander3D } from '../glb-character';

export function createWorld3D(THREE, ctx) {
  const { elev3d, COLS, ROOM_TYPES, getState, getRoomById, getOutfit, getLayout, getSelectedDwellerId, getGlobalT, getCharacterStyle, getShowOutlines, isFpsOpen, roomCellBounds3D, getDwellerHeightScale, disposeObject3D, onRefreshModalButtons, toast, sfx } = ctx;
  const glbChars = createGLBCharacterManager(THREE, {
    onReady: () => {
      if (typeof ctx.onGLBCharacterReady === 'function') ctx.onGLBCharacterReady('yuuka');
      syncVault3DDwellers();
    },
  });
  let lastAnimT = 0;
  const getStateProxy = () => getState();
  const state = new Proxy({}, {
    get(_, prop) { return getStateProxy()?.[prop]; },
    set(_, prop, val) { const s = getStateProxy(); if (s) s[prop] = val; return true; }
  });
  const layout = new Proxy({}, {
    get(_, prop) { return getLayout()?.[prop]; }
  });
  const getSel = () => getSelectedDwellerId();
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
    const style = typeof getCharacterStyle === 'function' ? getCharacterStyle() : 'anime';
    const showOutlines = typeof getShowOutlines === 'function' ? getShowOutlines() : true;
    return buildStylizedDweller3D(THREE, d, {
      style,
      outfit,
      showOutlines,
      weaponId: d.weapon || 'fist',
    });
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
        // Expand along vertex normals so animated skinned limbs stay seamlessly outlined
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
    const clone = template.userData.hasSkinned
      ? SkeletonUtils.clone(template)
      : template.clone(true);
    let customMixer = null;
    if (template.userData.hasSkinned) {
      clone.traverse(n => {
        if (n.isSkinnedMesh) n.frustumCulled = false;
      });
      if (template.userData.idleClip) {
        customMixer = new THREE.AnimationMixer(clone);
        customMixer.clipAction(template.userData.idleClip).play();
        customMixer.update(0.05);
      }
    }
    g.add(clone);
    g.add(ensureCustomContactShadow());
    g.userData = {
      isCustomGLB: true,
      baseScale: template.userData.baseScale || 1,
      customMixer,
      customClone: clone,
    };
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
          const hasSkinned = (() => {
            let found = false;
            model.traverse(n => { if (n.isSkinnedMesh) found = true; });
            return found;
          })();
          let idleClip = null;
          if (hasSkinned && gltf.animations && gltf.animations.length > 0) {
            idleClip = gltf.animations.find(c => /idle/i.test(c.name || '')) || gltf.animations[0];
            if (idleClip) {
              const tm = new THREE.AnimationMixer(model);
              tm.clipAction(idleClip).play();
              tm.update(0.05);
              tm.stopAllAction();
              tm.uncacheRoot(model);
            }
          }
          model.updateMatrixWorld(true);
          let box = new THREE.Box3();
          if (hasSkinned) {
            const v = new THREE.Vector3();
            const s = new THREE.Vector3();
            const w4 = new THREE.Vector4();
            const idx4 = new THREE.Vector4();
            const bMat = new THREE.Matrix4();
            const sk = new THREE.Vector3();
            model.traverse(n => {
              if (!n.isMesh || !n.visible) return;
              const nm = String(n.name || '');
              if (/^(Mouth_|.*_outline)/i.test(nm) || /weapon|calculator/i.test(nm)) return;
              const pos = n.geometry && n.geometry.attributes && n.geometry.attributes.position;
              if (!pos) return;
              if (n.isSkinnedMesh && n.skeleton && n.geometry.attributes.skinIndex && n.geometry.attributes.skinWeight) {
                n.skeleton.update();
                const si = n.geometry.attributes.skinIndex;
                const sw = n.geometry.attributes.skinWeight;
                const bones = n.skeleton.bones;
                const invs = n.skeleton.boneInverses;
                const step = Math.max(1, Math.floor(pos.count / 1500));
                for (let i = 0; i < pos.count; i += step) {
                  v.fromBufferAttribute(pos, i).applyMatrix4(n.bindMatrix);
                  idx4.fromBufferAttribute(si, i);
                  w4.fromBufferAttribute(sw, i);
                  sk.set(0, 0, 0);
                  for (let k = 0; k < 4; k++) {
                    const wt = w4.getComponent(k);
                    if (wt <= 0.0001) continue;
                    const bi = Math.round(idx4.getComponent(k));
                    const b = bones[bi];
                    if (!b) continue;
                    bMat.multiplyMatrices(b.matrixWorld, invs[bi]);
                    s.copy(v).applyMatrix4(bMat).multiplyScalar(wt);
                    sk.add(s);
                  }
                  sk.applyMatrix4(n.bindMatrixInverse);
                  box.expandByPoint(sk);
                }
              } else {
                n.geometry.computeBoundingBox();
                if (n.geometry.boundingBox) {
                  box.union(n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld));
                }
              }
            });
          }
          if (box.isEmpty()) box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3(); box.getSize(size);
          const center = new THREE.Vector3(); box.getCenter(center);
          // Auto-normalize ANY GLB (cm or m) to exact 1.60m Vault adult height, feet at y = 0!
          const targetH = 1.60;
          const sc = targetH / Math.max(0.001, size.y);
          model.scale.setScalar(sc);
          model.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
          model.userData.baseScale = sc;
          model.userData.hasSkinned = hasSkinned;
          model.userData.idleClip = idleClip;

          // Hide stacked duplicate Mouth_* expression overlays (keep Mouth_401 or first mouth)
          const mouthMeshes = [];
          model.traverse(node => {
            if (node.isMesh && typeof node.name === 'string' && /^Mouth_/i.test(node.name)) {
              mouthMeshes.push(node);
            }
          });
          if (mouthMeshes.length > 1) {
            const keepMouth = mouthMeshes.find(m => m.name === 'Mouth_401') || mouthMeshes[0];
            for (const mm of mouthMeshes) {
              if (mm !== keepMouth) mm.visible = false;
            }
          }

          const outlineTargets = [];
          model.traverse(node => {
            if (!node.isMesh) return;
            node.castShadow = false;
            node.receiveShadow = false;
            node.material = convertToUnlitAnimeMaterial(node.material, Boolean(node.isSkinnedMesh));
            if (node.isSkinnedMesh) node.frustumCulled = false;
            if (node.visible && shouldAddAnimeOutline(node)) outlineTargets.push(node);
          });

          const showOutlines = typeof getShowOutlines === 'function' ? getShowOutlines() : true;
          if (showOutlines && outlineTargets.length > 0) {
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
          if (typeof onRefreshModalButtons === 'function') onRefreshModalButtons();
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

    const fpsActive = typeof isFpsOpen === 'function' ? isFpsOpen() : false;
    const activeStyle = typeof getCharacterStyle === 'function' ? getCharacterStyle() : 'anime';
    const nowT = typeof getGlobalT === 'function' ? getGlobalT() : 0;
    const animDt = Math.min(0.08, Math.max(0.001, lastAnimT > 0 ? (nowT - lastAnimT) : 0.016));
    lastAnimT = nowT;

    for (const d of state.dwellers) {
      if (d.status !== 'vault' || !d.x) continue;
      const isEllen = (d.uniqueLook === 'ellen' || d.name === '艾莲');
      const isDarkSeele = (d.uniqueLook === 'dark_seele' || d.name === '黑希儿');
      const isSeele = !isDarkSeele && (d.uniqueLook === 'seele' || d.name === '希儿');
      const isYuuka = (d.uniqueLook === 'yuuka' || d.name === '优香');
      // In cross-section view, Spine/2D overlays render Seele, Dark Seele & Ellen;
      // Yuuka renders natively as a live animated 3D GLB model in BOTH views!
      if (!fpsActive && (isSeele || isDarkSeele)) continue;
      if (!fpsActive && isEllen && !(elev3d.customGLBTemplate && d.id === heroId)) continue;
      activeIds.add(d.id);
      const wantCustom = !!(elev3d.customGLBTemplate && d.id === heroId);
      const wantYuuka = !wantCustom && isYuuka && glbChars.isYuukaReady();
      const outfitKey = d.outfit || 'vault';
      const weaponKey = d.weapon || 'fist';
      const formKey = String(d.seeleForm || '');
      let entry = elev3d.dwellerMeshes.get(d.id);
      if (
        !entry ||
        entry.wantCustom !== wantCustom ||
        entry.wantYuuka !== wantYuuka ||
        (!wantCustom && !wantYuuka && (entry.outfitKey !== outfitKey || entry.weaponKey !== weaponKey || entry.styleKey !== activeStyle || entry.formKey !== formKey))
      ) {
        if (entry) {
          dg.remove(entry.obj);
          if (entry.glbActor) entry.glbActor.dispose();
          else if (entry.obj.userData && entry.obj.userData.customMixer) {
            entry.obj.userData.customMixer.stopAllAction();
            entry.obj.userData.customMixer.uncacheRoot(entry.obj.userData.customClone);
          } else if (!entry.wantCustom) disposeObject3D(entry.obj);
        }
        let glbActor = null;
        let wander = null;
        let obj;
        if (wantCustom) {
          obj = makeCustomGLBDweller3D(elev3d.customGLBTemplate);
        } else if (wantYuuka) {
          glbActor = glbChars.spawnYuukaActor();
          wander = createRoomWanderState3D(d.roomId ?? null);
          obj = glbActor ? glbActor.root : makeProceduralDweller3D(d);
        } else {
          obj = makeProceduralDweller3D(d);
        }
        dg.add(obj);
        entry = { obj, glbActor, wander, wantCustom, wantYuuka, outfitKey, weaponKey, styleKey: activeStyle, formKey };
        elev3d.dwellerMeshes.set(d.id, entry);
      }
      const rm = getRoomById(d.roomId);
      const yFloorExact = rm ? (roomCellBounds3D(rm.row).yBot + 0.12) : (-(d.row || 0) * elev3d.UNIT_H - elev3d.UNIT_H * 0.5 + 0.12);
      const hs = getDwellerHeightScale(d);
      const _hsEff = hs * (wantYuuka ? 1.0 : 1.0);
      entry.obj.scale.set(_hsEff, _hsEff, _hsEff);

      if (entry.glbActor && entry.wander && rm) {
        // True 3D floor-plane wandering inside the room's clear walkable area (both X and Z)
        const roomCx = (rm.col + (rm.width || 1) * 0.5 - COLS * 0.5) * elev3d.UNIT_W;
        const halfW = Math.max(0.55, (rm.width || 1) * elev3d.UNIT_W * 0.5 - 0.68);
        const zFrontMax = elev3d.UNIT_D * 0.5 - 0.34;
        const zBackMin = rm.type === 'radio' ? -0.78 : (rm.type === 'diner' || rm.type === 'quarters' ? -0.95 : -0.82);
        const action = stepRoomWander3D(
          entry.wander,
          rm.id,
          { minX: roomCx - halfW, maxX: roomCx + halfW, minZ: zBackMin, maxZ: zFrontMax },
          animDt,
          { downed: Boolean(d.downed), incident: Boolean(rm.incident) }
        );
        entry.obj.position.set(entry.wander.x, yFloorExact, entry.wander.z);
        entry.obj.rotation.z = 0;
        entry.obj.rotation.y = entry.wander.yaw;
        // Keep 2D screen badge / speech bubble / click hit-test synced to live 3D position
        if (layout && layout.cellW > 0) {
          d.x = layout.x0 + (entry.wander.x / elev3d.UNIT_W + COLS * 0.5) * layout.cellW;
          d.targetX = layout.x0 + (entry.wander.targetX / elev3d.UNIT_W + COLS * 0.5) * layout.cellW;
          d.dir = Math.sin(entry.wander.yaw) >= 0 ? 1 : -1;
        }
        glbChars.updateActorAnimation(entry.glbActor, action, animDt);
        continue;
      }

      const cellX = (d.x - layout.x0) / Math.max(1, layout.cellW);
      const wx = (cellX - COLS * 0.5) * elev3d.UNIT_W;
      const floorPad = wantCustom ? 0.12 : 0.14;
      const yFloor = rm ? (roomCellBounds3D(rm.row).yBot + floorPad) : (-(d.row || 0) * elev3d.UNIT_H - elev3d.UNIT_H * 0.5 + floorPad);
      const bob = (d.downed || wantYuuka) ? 0 : Math.abs(Math.sin(d.walkPhase || 0)) * (wantCustom ? 0.035 : 0.055);
      // Split residents into two distinct depth activity lanes (front walkway vs back workspace)
      const isBackLane = !wantCustom && !wantYuuka && ((d.id || 0) % 2 === 1);
      const laneOffset = (((d.id || 0) >> 1) % 3 - 1) * 0.12;
      const wz = wantCustom ? 0.74 : (wantYuuka ? 0.62 : (isBackLane ? (-0.62 + laneOffset) : (0.62 + laneOffset)));
      entry.obj.position.set(wx, yFloor + bob + ((d.downed && !wantYuuka) ? 0.11 : 0), wz);
      const targetRoll = (d.downed && !wantYuuka) ? Math.PI * 0.48 : 0;
      entry.obj.rotation.z += (targetRoll - entry.obj.rotation.z) * 0.22;
      const isMovingNow = !d.downed && Math.abs((d.targetX || d.x) - d.x) > 1.5;
      const targetYaw = wantCustom
        ? (isMovingNow
            ? ((d.dir && d.dir < 0) ? -Math.PI * 0.35 : (d.dir && d.dir > 0) ? Math.PI * 0.35 : 0)
            : ((d.dir && d.dir < 0) ? -0.22 : (d.dir && d.dir > 0) ? 0.22 : 0))
        : ((d.dir && d.dir < 0) ? -Math.PI * 0.42 : (d.dir && d.dir > 0) ? Math.PI * 0.42 : 0);
      entry.obj.rotation.y += (targetYaw - entry.obj.rotation.y) * 0.18;

      if (entry.glbActor) {
        const action = d.downed
          ? 'downed'
          : (rm && rm.incident ? 'attack' : (isMovingNow ? 'walk' : 'idle'));
        glbChars.updateActorAnimation(entry.glbActor, action, animDt);
      } else if (wantCustom && entry.obj.userData && entry.obj.userData.customMixer) {
        entry.obj.userData.customMixer.update(animDt);
      } else if (!wantCustom && entry.obj.userData.legLPivot) {
        const swing = d.downed ? 0 : (isMovingNow ? Math.sin(d.walkPhase || 0) * 0.55 : Math.sin(getGlobalT() * 1.8 + d.id) * 0.04);
        entry.obj.userData.legLPivot.rotation.x = swing;
        entry.obj.userData.legRPivot.rotation.x = -swing;
        entry.obj.userData.armLPivot.rotation.x = -swing * 0.7;
        entry.obj.userData.armRPivot.rotation.x = swing * 0.7;
        if (entry.obj.userData.headGroup && !d.downed) {
          entry.obj.userData.headGroup.rotation.z = Math.sin(getGlobalT() * 1.4 + d.id * 1.7) * 0.035;
        }
      }
    }
    // Clean up departed dwellers
    for (const [id, entry] of elev3d.dwellerMeshes) {
      if (!activeIds.has(id)) {
        dg.remove(entry.obj);
        if (entry.glbActor) entry.glbActor.dispose();
        else if (entry.obj.userData && entry.obj.userData.customMixer) {
          entry.obj.userData.customMixer.stopAllAction();
          entry.obj.userData.customMixer.uncacheRoot(entry.obj.userData.customClone);
        } else if (!entry.wantCustom) disposeObject3D(entry.obj);
        elev3d.dwellerMeshes.delete(id);
      }
    }
  }

  return {
    buildElevatorShaftGroup3D,
    buildSurfaceWorld3D,
    makeProceduralDweller3D,
    makeCustomGLBDweller3D,
    loadCustomGLBFromFile,
    triggerGLBFilePicker,
    syncVault3DDwellers,
    loadYuukaGLB: () => glbChars.loadYuuka(),
    isYuukaGLBReady: () => glbChars.isYuukaReady(),
    createYuukaPortraitClone: () => glbChars.createPortraitClone(),
  };
}
