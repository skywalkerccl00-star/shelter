// Auto-extracted modular 3D room builders: Gym, Radio, Storage
export function createFacilityRooms(THREE, ctx) {
  const { elev3d, makeVaultShell, addRoomUpgradeTrim, addIncidentEffects3D, hasAdjacentRoom, getRoomDepth3D, VAULT_WALL_THICK, VAULT_FLOOR_THICK, VAULT_CEIL_THICK } = ctx;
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

  return { buildRoomGym3D, buildRoomRadio3D, buildRoomStorage3D };
}
