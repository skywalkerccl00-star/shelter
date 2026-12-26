// Auto-extracted modular 3D room builders: Quarters, Medbay, Science
export function createLivingRooms(THREE, ctx) {
  const { elev3d, makeVaultShell, addRoomUpgradeTrim, addIncidentEffects3D, hasAdjacentRoom, getRoomDepth3D, VAULT_WALL_THICK, VAULT_FLOOR_THICK, VAULT_CEIL_THICK } = ctx;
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

  return { buildRoomQuarters3D, buildRoomMedbay3D, buildRoomScience3D };
}
