// Auto-extracted modular 3D room builders: Door, Power, Water, Diner
export function createCoreRooms(THREE, ctx) {
  const { elev3d, makeVaultShell, addRoomUpgradeTrim, addIncidentEffects3D, hasAdjacentRoom, getRoomDepth3D, VAULT_WALL_THICK, VAULT_FLOOR_THICK, VAULT_CEIL_THICK } = ctx;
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

  return { buildRoomDoor3D, buildRoomPower3D, buildRoomWater3D, buildRoomDiner3D };
}
