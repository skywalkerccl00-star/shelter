// Modular 3D room builders: Gym (retained & airlock-aligned), Radio, Storage
// Aligned to Vault 42's 8-column grid and calibrated for THREE.sRGBEncoding + THREE.NoToneMapping.
import {
  ROOM_SPEC,
  srgbTex,
  makeCanvasTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createFacilityRooms(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  // ==================== 8. GYM (健身房 — 保留经典器材并对齐标准气密滑门) ====================
  function getGymPack3D() {
    if (elev3d.gymTex) return elev3d.gymTex;

    const wallTex = makeCanvasTex(THREE, 256, 256, (wx) => {
      const wg = wx.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#4a3539');
      wg.addColorStop(0.65, '#3b2b2f');
      wg.addColorStop(1, '#2a2225');
      wx.fillStyle = wg;
      wx.fillRect(0, 0, 256, 256);
      wx.strokeStyle = 'rgba(15,12,14,0.34)';
      wx.lineWidth = 2;
      for (let y = 0; y < 224; y += 32) { wx.beginPath(); wx.moveTo(0, y); wx.lineTo(256, y); wx.stroke(); }
      for (let x = 0; x < 256; x += 64) { wx.beginPath(); wx.moveTo(x, 0); wx.lineTo(x, 224); wx.stroke(); }
      wx.fillStyle = '#991b1b';
      wx.fillRect(0, 178, 256, 14);
      wx.fillStyle = '#d4a020';
      wx.fillRect(0, 192, 256, 5);
      wx.fillStyle = '#252124';
      wx.fillRect(0, 228, 256, 28);
    }, { repeatX: 2.4, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 256, 256, (fx) => {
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
    }, { repeatX: 3.2, repeatY: 2.2 });

    const posterTex = makeCanvasTex(THREE, 128, 176, (px) => {
      px.fillStyle = '#7f1d1d';
      px.fillRect(0, 0, 128, 176);
      px.strokeStyle = '#fde047';
      px.lineWidth = 6;
      px.strokeRect(6, 6, 116, 164);
      px.fillStyle = '#fef08a';
      px.font = 'bold 20px sans-serif';
      px.textAlign = 'center';
      px.fillText('STRENGTH', 64, 40);
      px.fillStyle = '#e2e8f0';
      px.fillRect(28, 92, 72, 8);
      px.fillStyle = '#1f2937';
      px.fillRect(24, 72, 12, 48);
      px.fillRect(92, 72, 12, 48);
    });
    srgbTex(THREE, posterTex);

    elev3d.gymTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.14 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.08 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x262428, roughness: 0.78, metalness: 0.25 }),
      posterMat: new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.7 }),
      mirrorMat: new THREE.MeshStandardMaterial({ color: 0x8ea3ad, roughness: 0.12, metalness: 0.88 }),
      frameMat: new THREE.MeshStandardMaterial({ color: 0x3f4752, roughness: 0.42, metalness: 0.72 }),
      darkSteelMat: new THREE.MeshStandardMaterial({ color: 0x202428, roughness: 0.48, metalness: 0.75 }),
      chromeMat: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.9 }),
      redLeatherMat: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.52, metalness: 0.08 }),
      goldMat: new THREE.MeshStandardMaterial({ color: 0xd4a020, roughness: 0.42, metalness: 0.68 }),
      beltMat: new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.92 }),
      lampMat: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: calEmissive(0.75) }),
    };
    return elev3d.gymTex;
  }

  function makePowerRack3D(gt) {
    const rg = new THREE.Group();
    const rw = 1.48, rd = 0.88, rh = 2.04;
    [[-rw * 0.5, -rd * 0.5], [rw * 0.5, -rd * 0.5], [-rw * 0.5, rd * 0.5], [rw * 0.5, rd * 0.5]].forEach(([px, pz]) => {
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.08, rh, 0.08), gt.frameMat);
      up.position.set(px, rh * 0.5, pz);
      rg.add(up);
    });
    [-rd * 0.5, rd * 0.5].forEach(pz => {
      const top = new THREE.Mesh(new THREE.BoxGeometry(rw + 0.08, 0.07, 0.07), gt.frameMat);
      top.position.set(0, rh, pz);
      rg.add(top);
    });
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 2.06, 8), gt.chromeMat);
    bar.rotation.z = Math.PI * 0.5;
    bar.position.set(0, 1.12, rd * 0.5);
    rg.add(bar);
    [-0.86, 0.86].forEach(wx => {
      const pBig = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), gt.darkSteelMat);
      pBig.rotation.z = Math.PI * 0.5;
      pBig.position.set(wx, 1.12, rd * 0.5);
      const pSm = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12), gt.redLeatherMat);
      pSm.rotation.z = Math.PI * 0.5;
      pSm.position.set(wx + (wx > 0 ? 0.06 : -0.06), 1.12, rd * 0.5);
      rg.add(pBig, pSm);
    });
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
        handle.rotation.x = Math.PI * 0.5;
        handle.position.set(dx, sy + 0.09, 0);
        const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 8), gt.darkSteelMat);
        w1.rotation.x = Math.PI * 0.5;
        w1.position.set(dx, sy + 0.09, -0.1);
        const w2 = w1.clone();
        w2.position.z = 0.1;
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
    const gt = getGymPack3D();
    const g = new THREE.Group();
    const cells = Math.min(3, Math.max(1, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.75);
    const outerW = innerW + ROOM_SPEC.wallThick * 2;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;
    const t = ROOM_SPEC.wallThick;

    const root = new THREE.Group();

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, t), gt.wallMat);
    backWall.position.set(innerW * 0.5, clearH * 0.5, -t * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -t * 0.5,
      wallMat: gt.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW + t * 0.5,
      wallMat: gt.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'corner',
      innerW,
      outerW,
      floorMat: gt.floorMat,
      ceilMat: gt.ceilMat,
    });

    for (let i = 0; i < cells; i++) {
      const bx = i * 4.25 + 2.00;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.28), gt.darkSteelMat);
      housing.position.set(bx, clearH - 0.04, 1.85);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.20), gt.lampMat);
      lens.position.set(bx, clearH - 0.08, 1.85);
      root.add(housing, lens);

      const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.38, 0.06), gt.darkSteelMat);
      mirrorFrame.position.set(bx - 0.45, 1.48, 0.04);
      const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 1.24), gt.mirrorMat);
      mirror.position.set(bx - 0.45, 1.48, 0.08);
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.94), gt.posterMat);
      poster.position.set(bx + 1.15, 1.56, 0.06);
      root.add(mirrorFrame, mirror, poster);
    }

    const addBag = (px, pz, phase) => {
      const pivot = new THREE.Group();
      pivot.position.set(px, clearH - 0.08, pz);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.58, 6), gt.chromeMat);
      chain.position.set(0, -0.29, 0);
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 1.08, 12), gt.redLeatherMat);
      bag.position.set(0, -1.06, 0);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.08, 12), gt.goldMat);
      band.position.set(0, -0.62, 0);
      pivot.add(chain, bag, band);
      root.add(pivot);
      elev3d.animRefs.push({ type: 'swing', mesh: pivot, phase });
    };

    if (cells === 1) {
      const rack = makePowerRack3D(gt);
      rack.position.set(1.45, 0, 1.05);
      root.add(rack);
      addBag(3.18, 1.65, 0.4);
    } else if (cells === 2) {
      const rack = makePowerRack3D(gt);
      rack.position.set(1.75, 0, 1.05);
      const dRack = makeDumbbellRack3D(gt);
      dRack.position.set(4.125, 0, 0.68);
      const tread1 = makeTreadmill3D(gt);
      tread1.position.set(6.45, 0, 1.35);
      root.add(rack, dRack, tread1);
      addBag(4.25, 2.05, 0.2);
    } else {
      const rack = makePowerRack3D(gt);
      rack.position.set(1.95, 0, 1.05);
      const dRack = makeDumbbellRack3D(gt);
      dRack.position.set(6.375, 0, 0.68);
      const tread1 = makeTreadmill3D(gt);
      tread1.position.set(9.85, 0, 1.35);
      const tread2 = makeTreadmill3D(gt);
      tread2.position.set(11.35, 0, 1.35);
      root.add(rack, dRack, tread1, tread2);
      addBag(4.20, 2.05, 0.2);
      addBag(8.45, 2.05, 1.8);
    }

    const pLight = new THREE.PointLight(0xffe9dc, 0.90, 8.8 + (cells - 1) * 3.5);
    pLight.position.set(innerW * 0.5, clearH - 0.55, depth * 0.52);
    root.add(pLight);

    mountRoomModel3D(THREE, g, root, {
      originMode: 'corner',
      modelInnerW: innerW,
      modelOuterW: outerW,
      gameW: w,
      gameH: h,
      gameD: d,
    });
    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  // ==================== 9. RADIO STUDIO (无线电室) ====================
  function getRadioPack3D() {
    if (elev3d.radioTex) return elev3d.radioTex;

    const wallTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#334036';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#3a493e';
      c.fillRect(0, 0, w, h * 0.56);
      c.strokeStyle = 'rgba(20,26,22,0.28)';
      c.lineWidth = 2;
      for (let x = 0; x < w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h * 0.56); c.stroke(); }
      c.fillStyle = '#5c4d2e';
      c.fillRect(0, h * 0.56 - 6, w, 10);
      c.fillStyle = '#27322a';
      c.fillRect(0, h * 0.56 + 4, w, h * 0.44 - 4);
      c.fillStyle = '#18201a';
      c.fillRect(0, h - 26, w, 26);
    }, { repeatX: 2, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#3b3730';
      c.fillRect(0, 0, w, h);
      const step = 128;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          c.fillStyle = ((x / step + y / step) % 2 === 0) ? '#433f37' : '#35312b';
          c.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
      }
      c.strokeStyle = 'rgba(16,14,12,0.4)';
      c.lineWidth = 3;
      for (let i = 0; i <= w; i += step) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke();
      }
    }, { repeatX: 2, repeatY: 2 });

    const scopeTex = makeCanvasTex(THREE, 512, 256, (c, w, h) => {
      c.fillStyle = '#06120b';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(74, 222, 128, 0.16)';
      c.lineWidth = 1;
      for (let x = 16; x < 260; x += 24) { c.beginPath(); c.moveTo(x, 16); c.lineTo(x, h - 16); c.stroke(); }
      for (let y = 16; y < h - 16; y += 24) { c.beginPath(); c.moveTo(16, y); c.lineTo(256, y); c.stroke(); }
      c.strokeStyle = '#4ade80';
      c.lineWidth = 3.5;
      c.beginPath();
      for (let x = 20; x < 252; x += 4) {
        const amp = 48 * (0.4 + 0.6 * Math.abs(Math.sin(x * 0.028)));
        const y = h * 0.5 + Math.sin(x * 0.14) * amp;
        if (x === 20) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
      c.fillStyle = '#1b1408';
      c.fillRect(274, 20, 218, 216);
      c.strokeStyle = '#f59e0b';
      c.lineWidth = 3;
      c.strokeRect(274, 20, 218, 216);
      c.fillStyle = '#fbbf24';
      c.font = 'bold 20px Inter, sans-serif';
      c.fillText('FM / SW TUNER', 298, 52);
      for (let i = 0; i <= 10; i++) {
        const tx = 294 + i * 18;
        c.fillStyle = '#f59e0b';
        c.fillRect(tx, 92, 2, i % 2 === 0 ? 28 : 16);
      }
      c.fillStyle = '#ef4444';
      c.fillRect(388, 76, 4, 58);
      c.fillStyle = '#fde68a';
      c.font = 'bold 28px Inter, sans-serif';
      c.fillText('104.7 MHz', 308, 178);
      c.fillStyle = '#4ade80';
      c.font = 'bold 14px Inter, sans-serif';
      c.fillText('SIGNAL: LOCKED · 92dB', 298, 214);
    });

    const onAirTex = makeCanvasTex(THREE, 512, 160, (c, w, h) => {
      c.fillStyle = '#2a0808';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#ef4444';
      c.lineWidth = 10;
      c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#ffffff';
      c.font = 'bold 92px Inter, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('ON AIR', w * 0.5, h * 0.5 + 4);
    });

    const clockBoardTex = makeCanvasTex(THREE, 512, 384, (c, w) => {
      c.fillStyle = '#1f2621';
      c.fillRect(0, 0, w, 384);
      c.strokeStyle = '#a16207';
      c.lineWidth = 6;
      c.strokeRect(8, 8, w - 16, 368);
      [[140, 128, 'LOCAL', 2.1, -0.7], [372, 128, 'WASTELAND', 4.6, 1.2]].forEach(([cx, cy, lbl, hA, mA]) => {
        c.fillStyle = '#0f1411';
        c.beginPath(); c.arc(cx, cy, 78, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#d97706';
        c.lineWidth = 5;
        c.stroke();
        c.strokeStyle = '#fde68a';
        c.lineWidth = 5;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(hA) * 40, cy + Math.sin(hA) * 40); c.stroke();
        c.strokeStyle = '#4ade80';
        c.lineWidth = 3;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(mA) * 58, cy + Math.sin(mA) * 58); c.stroke();
        c.fillStyle = '#f8fafc';
        c.font = 'bold 18px Inter, sans-serif';
        c.textAlign = 'center';
        c.fillText(lbl, cx, cy + 104);
      });
      c.textAlign = 'left';
      c.fillStyle = '#141a16';
      c.fillRect(28, 258, w - 56, 102);
      c.fillStyle = '#4ade80';
      c.font = 'bold 18px Inter, sans-serif';
      c.fillText('EMERGENCY FREQ LIST', 46, 286);
      c.fillStyle = '#fde68a';
      c.font = 'bold 17px Inter, sans-serif';
      c.fillText('SOS-01:  121.5 MHz  [OPEN]', 46, 318);
      c.fillText('SHELTER: 433.9 MHz  [STANDBY]', 46, 346);
    });

    const radarScreenTex = makeCanvasTex(THREE, 768, 360, (c, w, h) => {
      c.fillStyle = '#040f08';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(74, 222, 128, 0.22)';
      c.lineWidth = 2;
      c.strokeRect(8, 8, w - 16, h - 16);
      const rx = 205, ry = 180;
      [45, 90, 135].forEach(r => {
        c.strokeStyle = 'rgba(74, 222, 128, 0.35)';
        c.lineWidth = 2;
        c.beginPath(); c.arc(rx, ry, r, 0, Math.PI * 2); c.stroke();
      });
      c.beginPath();
      c.moveTo(rx - 140, ry); c.lineTo(rx + 140, ry);
      c.moveTo(rx, ry - 140); c.lineTo(rx, ry + 140);
      c.stroke();
      const grad = c.createRadialGradient(rx, ry, 5, rx, ry, 135);
      grad.addColorStop(0, 'rgba(74, 222, 128, 0.48)');
      grad.addColorStop(1, 'rgba(74, 222, 128, 0.05)');
      c.fillStyle = grad;
      c.beginPath(); c.moveTo(rx, ry); c.arc(rx, ry, 135, -0.8, 0.0); c.closePath(); c.fill();
      [[160, 140], [260, 120], [220, 240], [140, 220]].forEach(([px, py]) => {
        c.fillStyle = '#fbbf24';
        c.beginPath(); c.arc(px, py, 6, 0, Math.PI * 2); c.fill();
      });
      c.fillStyle = '#4ade80';
      c.font = 'bold 22px Inter, sans-serif';
      c.fillText('GLOBAL SIGNAL COVERAGE', 385, 52);
      const bars = [0.45, 0.72, 0.90, 0.62, 0.84, 0.95, 0.56, 0.78, 0.68, 0.88, 0.50, 0.82];
      bars.forEach((v, i) => {
        const bx = 385 + i * 28;
        const bh = v * 130;
        c.fillStyle = i % 3 === 0 ? '#f59e0b' : '#4ade80';
        c.fillRect(bx, 220 - bh, 18, bh);
      });
      c.strokeStyle = '#34d399';
      c.lineWidth = 3;
      c.beginPath();
      for (let x = 385; x < w - 32; x += 6) {
        const y = 292 + Math.sin(x * 0.055) * 24 + Math.cos(x * 0.13) * 10;
        if (x === 385) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    });

    const em = (hex, factor = 0.85) => new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: calEmissive(factor),
      roughness: 0.25,
      metalness: 0.1,
    });

    elev3d.radioTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, metalness: 0.05 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.08 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x202722, roughness: 0.88 }),
      consoleMat: new THREE.MeshStandardMaterial({ color: 0x4b443b, roughness: 0.52, metalness: 0.42 }),
      rackGreenMat: new THREE.MeshStandardMaterial({ color: 0x2c3b30, roughness: 0.48, metalness: 0.48 }),
      woodSlatMat: new THREE.MeshStandardMaterial({ color: 0x8b6540, roughness: 0.80, metalness: 0.02 }),
      metalDarkMat: new THREE.MeshStandardMaterial({ color: 0x1c211e, roughness: 0.45, metalness: 0.65 }),
      steelMat: new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.30, metalness: 0.78 }),
      hubRedMat: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
      clockBoardMat: new THREE.MeshStandardMaterial({ map: clockBoardTex, roughness: 0.38 }),
      scopeMat: new THREE.MeshStandardMaterial({ map: scopeTex, emissive: 0xffffff, emissiveMap: scopeTex, emissiveIntensity: calEmissive(0.72), roughness: 0.2 }),
      onAirMat: new THREE.MeshStandardMaterial({ map: onAirTex, emissive: 0xef4444, emissiveMap: onAirTex, emissiveIntensity: calEmissive(0.70), roughness: 0.25 }),
      radarMat: new THREE.MeshStandardMaterial({ map: radarScreenTex, emissive: 0xffffff, emissiveMap: radarScreenTex, emissiveIntensity: calEmissive(0.70), roughness: 0.2 }),
      micLedMat: em(0xef4444, 0.65),
      vuMat: em(0xfbbf24, 0.82),
      ledGreenMat: em(0x4ade80, 0.80),
      ledAmberMat: em(0xf59e0b, 0.80),
      ledRedMat: em(0xef4444, 0.80),
    };
    return elev3d.radioTex;
  }

  function buildRoomRadio3D(room, w, h, d) {
    const rt = getRadioPack3D();
    const g = new THREE.Group();
    const cells = Math.min(3, Math.max(1, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.50);
    const outerW = innerW + ROOM_SPEC.wallThick * 2;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;
    const t = ROOM_SPEC.wallThick;

    const root = new THREE.Group();

    const addMesh = (parent, geo, mat, x, y, z, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (shadow) { m.castShadow = true; m.receiveShadow = true; }
      parent.add(m);
      return m;
    };

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, t), rt.wallMat);
    backWall.position.set(innerW * 0.5, clearH * 0.5, -t * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -t * 0.5,
      wallMat: rt.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW + t * 0.5,
      wallMat: rt.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'corner',
      innerW,
      outerW,
      floorMat: rt.floorMat,
      ceilMat: rt.ceilMat,
    });

    const buildRadioConsole = (cw = 1.88, cd = 0.72) => {
      const cg = new THREE.Group();
      addMesh(cg, new THREE.BoxGeometry(cw, 0.78, cd), rt.consoleMat, 0, 0.39, 0);
      addMesh(cg, new THREE.BoxGeometry(cw + 0.06, 0.045, cd + 0.08), rt.metalDarkMat, 0, 0.80, 0.02);
      const panel = addMesh(cg, new THREE.BoxGeometry(cw - 0.08, 0.46, 0.28), rt.metalDarkMat, 0, 1.04, -cd * 0.26);
      panel.rotation.x = 0.24;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.86, cw * 0.48), 0.34), rt.scopeMat);
      scr.position.set(-cw * 0.14, 1.05, -cd * 0.26 + 0.146);
      scr.rotation.x = 0.24;
      cg.add(scr);
      for (let r = 0; r < 2; r++) {
        for (let col = 0; col < 3; col++) {
          const knob = addMesh(cg, new THREE.CylinderGeometry(0.022, 0.026, 0.032, 10), rt.steelMat,
            cw * 0.20 + col * 0.09, 0.96 + r * 0.11, -cd * 0.26 + 0.15, false);
          knob.rotation.x = Math.PI * 0.5 + 0.24;
        }
      }
      for (let i = 0; i < 6; i++) {
        addMesh(cg, new THREE.BoxGeometry(0.022, 0.025, 0.11), rt.steelMat, -0.35 + i * 0.12, 0.835, 0.18, false);
      }
      const arm = new THREE.Group();
      arm.position.set(cw * 0.34, 0.82, 0.08);
      addMesh(arm, new THREE.CylinderGeometry(0.012, 0.012, 0.38, 8), rt.metalDarkMat, 0, 0.19, 0, false).rotation.z = 0.28;
      addMesh(arm, new THREE.CylinderGeometry(0.010, 0.010, 0.34, 8), rt.metalDarkMat, -0.18, 0.34, 0.08, false).rotation.z = 1.4;
      addMesh(arm, new THREE.CylinderGeometry(0.026, 0.022, 0.10, 12), rt.steelMat, -0.34, 0.32, 0.10, false);
      addMesh(arm, new THREE.SphereGeometry(0.016, 8, 8), rt.micLedMat, -0.34, 0.39, 0.10, false);
      cg.add(arm);
      return cg;
    };

    const buildTransmitterRack = (rw = 0.78, rh = 2.08, rd = 0.56) => {
      const rg = new THREE.Group();
      addMesh(rg, new THREE.BoxGeometry(rw, rh, rd), rt.rackGreenMat, 0, rh * 0.5, 0);
      addMesh(rg, new THREE.BoxGeometry(rw + 0.04, 0.06, rd + 0.04), rt.metalDarkMat, 0, rh + 0.03, 0);
      for (let i = 0; i < 6; i++) {
        addMesh(rg, new THREE.BoxGeometry(rw - 0.14, 0.024, 0.02), rt.metalDarkMat, 0, 0.22 + i * 0.085, rd * 0.5 + 0.008, false);
      }
      [-rw * 0.22, rw * 0.22].forEach((rx, idx) => {
        const reel = new THREE.Group();
        reel.position.set(rx, 1.56, rd * 0.5 + 0.028);
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 20), rt.steelMat);
        disc.rotation.x = Math.PI * 0.5;
        reel.add(disc);
        for (let s = 0; s < 3; s++) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.032), rt.metalDarkMat);
          spoke.rotation.z = (s * 120 * Math.PI) / 180;
          reel.add(spoke);
        }
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.038, 12), rt.hubRedMat);
        hub.rotation.x = Math.PI * 0.5;
        reel.add(hub);
        rg.add(reel);
        elev3d.animRefs.push({ type: 'spinZ', mesh: reel, spd: idx === 0 ? 1.4 : -1.4 });
      });
      addMesh(rg, new THREE.BoxGeometry(rw - 0.18, 0.14, 0.018), rt.vuMat, 0, 1.12, rd * 0.5 + 0.008, false);
      [rt.ledGreenMat, rt.ledAmberMat, rt.ledRedMat].forEach((lm, i) => {
        addMesh(rg, new THREE.SphereGeometry(0.022, 8, 8), lm, -0.14 + i * 0.14, 0.94, rd * 0.5 + 0.012, false);
      });
      return rg;
    };

    const buildOnAirSign = (sw = 0.78, sh = 0.26) => {
      const sg = new THREE.Group();
      addMesh(sg, new THREE.BoxGeometry(sw + 0.06, sh + 0.06, 0.10), rt.metalDarkMat, 0, 0, 0);
      addMesh(sg, new THREE.PlaneGeometry(sw, sh), rt.onAirMat, 0, 0, 0.054, false);
      return sg;
    };

    const buildWallClockBoard = () => {
      const cg = new THREE.Group();
      addMesh(cg, new THREE.BoxGeometry(0.05, 0.62, 0.82), rt.metalDarkMat, 0, 0, 0);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.56), rt.clockBoardMat);
      face.rotation.y = Math.PI * 0.5;
      face.position.set(0.028, 0, 0);
      cg.add(face);
      return cg;
    };

    const buildAntennaFeedTray = (len = 3.2) => {
      const tg = new THREE.Group();
      addMesh(tg, new THREE.BoxGeometry(len, 0.05, 0.34), rt.metalDarkMat, 0, 0, 0, false);
      [-0.08, 0.0, 0.08].forEach(oz => {
        addMesh(tg, new THREE.CylinderGeometry(0.022, 0.022, len, 8), rt.steelMat, 0, 0.04, oz, false).rotation.z = Math.PI * 0.5;
      });
      return tg;
    };

    const buildSwivelChair = () => {
      const cg = new THREE.Group();
      addMesh(cg, new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), rt.metalDarkMat, 0, 0.46, 0);
      addMesh(cg, new THREE.BoxGeometry(0.42, 0.46, 0.06), rt.consoleMat, 0, 0.72, 0.20);
      addMesh(cg, new THREE.CylinderGeometry(0.032, 0.032, 0.38, 10), rt.steelMat, 0, 0.24, 0);
      for (let i = 0; i < 5; i++) {
        const ang = (i * 72 * Math.PI) / 180;
        addMesh(cg, new THREE.BoxGeometry(0.28, 0.032, 0.04), rt.metalDarkMat, Math.cos(ang) * 0.14, 0.04, Math.sin(ang) * 0.14).rotation.y = -ang;
      }
      return cg;
    };

    const buildAcousticPanel = (aw = 2.6, ah = 1.6) => {
      const ag = new THREE.Group();
      addMesh(ag, new THREE.BoxGeometry(aw, ah, 0.04), rt.metalDarkMat, 0, 0, 0);
      const slats = Math.floor(aw / 0.14);
      for (let i = 0; i < slats; i++) {
        const sx = -aw * 0.5 + 0.07 + i * (aw / slats);
        addMesh(ag, new THREE.BoxGeometry(0.06, ah - 0.08, 0.03), rt.woodSlatMat, sx, 0, 0.025, false);
      }
      return ag;
    };

    const clockBoard = buildWallClockBoard();
    clockBoard.position.set(0.025, 1.56, 1.25);
    const tray = buildAntennaFeedTray(innerW - 0.6);
    tray.position.set(innerW * 0.5, 2.52, 0.42);
    root.add(clockBoard, tray);

    if (cells === 1) {
      const con = buildRadioConsole(1.88, 0.72);
      con.position.set(1.65, 0, 0.44);
      const ch = buildSwivelChair();
      ch.position.set(1.65, 0, 1.38);
      const rack = buildTransmitterRack(0.78, 2.08, 0.56);
      rack.position.set(3.36, 0, 0.34);
      const sign = buildOnAirSign(0.78, 0.26);
      sign.position.set(1.65, 2.18, 0.08);
      root.add(con, ch, rack, sign);
    } else if (cells === 2) {
      const ac = buildAcousticPanel(3.15, 1.55);
      ac.position.set(2.00, 1.56, 0.04);
      const con = buildRadioConsole(2.85, 0.74);
      con.position.set(2.00, 0, 0.44);
      const c1 = buildSwivelChair(); c1.position.set(1.32, 0, 1.42);
      const c2 = buildSwivelChair(); c2.position.set(2.68, 0, 1.42);
      const sign = buildOnAirSign(0.88, 0.28);
      sign.position.set(2.00, 2.26, 0.09);
      const r1 = buildTransmitterRack(0.82, 2.12, 0.58); r1.position.set(4.95, 0, 0.34);
      const r2 = buildTransmitterRack(0.82, 2.12, 0.58); r2.position.set(5.95, 0, 0.34);
      const amp = buildTransmitterRack(0.72, 1.88, 0.52); amp.position.set(7.15, 0, 0.34);
      addMesh(root, new THREE.BoxGeometry(1.65, 0.80, 0.68), rt.consoleMat, 6.25, 0.40, 2.25);
      root.add(ac, con, c1, c2, sign, r1, r2, amp);
    } else {
      const ac = buildAcousticPanel(3.25, 1.62);
      ac.position.set(2.00, 1.56, 0.04);
      const con = buildRadioConsole(2.45, 0.74);
      con.position.set(1.88, 0, 0.44);
      const ch1 = buildSwivelChair(); ch1.position.set(1.25, 0, 1.42);
      const ch2 = buildSwivelChair(); ch2.position.set(2.55, 0, 1.42);
      const sign = buildOnAirSign(0.96, 0.30);
      sign.position.set(2.00, 2.28, 0.09);
      addMesh(root, new THREE.BoxGeometry(3.46, 1.54, 0.06), rt.metalDarkMat, 6.375, 1.66, 0.09);
      addMesh(root, new THREE.PlaneGeometry(3.34, 1.42), rt.radarMat, 6.375, 1.66, 0.125, false);
      const disp = buildRadioConsole(3.20, 0.68);
      disp.position.set(6.375, 0, 2.05);
      root.add(ac, con, ch1, ch2, sign, disp);
      [5.35, 6.375, 7.40].forEach(cx => {
        const sc = buildSwivelChair();
        sc.position.set(cx, 0, 2.95);
        root.add(sc);
      });
      [9.45, 10.45, 11.45].forEach(rx => {
        const rk = buildTransmitterRack(0.84, 2.26, 0.60);
        rk.position.set(rx, 0, 0.36);
        root.add(rk);
      });
      addMesh(root, new THREE.BoxGeometry(1.12, 1.10, 0.56), rt.rackGreenMat, 11.2, 0.55, 2.25);
      addMesh(root, new THREE.BoxGeometry(0.88, 0.12, 0.04), rt.ledAmberMat, 11.2, 0.92, 2.54, false);
    }

    const rLight = new THREE.PointLight(0xfde68a, cells === 3 ? 0.90 : 0.78, 9.5 + (cells - 1) * 3.0);
    rLight.position.set(innerW * 0.5, 2.34, depth * 0.44);
    root.add(rLight);

    mountRoomModel3D(THREE, g, root, {
      originMode: 'corner',
      modelInnerW: innerW,
      modelOuterW: outerW,
      gameW: w,
      gameH: h,
      gameD: d,
    });
    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  // ==================== 10. STORAGE (仓储室) ====================
  function getStoragePack3D() {
    if (elev3d.storageTex) return elev3d.storageTex;

    const wallTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#474c52';
      c.fillRect(0, 0, w, h * 0.56);
      c.strokeStyle = 'rgba(15, 20, 26, 0.25)';
      c.lineWidth = 2;
      for (let x = 0; x < w; x += 128) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h * 0.56); c.stroke(); }
      for (let y = 0; y < h * 0.56; y += 128) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.fillStyle = '#ea580c';
      c.fillRect(0, h * 0.56 - 6, w, 12);
      c.fillStyle = '#6f6552';
      c.fillRect(0, h * 0.56 + 6, w, h * 0.44 - 6);
      c.fillStyle = '#252930';
      c.fillRect(0, h - 28, w, 28);
    }, { repeatX: 2, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#333840';
      c.fillRect(0, 0, w, h);
      const step = 128;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          c.fillStyle = ((x / step + y / step) % 2 === 0) ? '#383e47' : '#31363e';
          c.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
      }
      c.strokeStyle = 'rgba(15, 18, 22, 0.45)';
      c.lineWidth = 3;
      for (let i = 0; i <= w; i += step) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke();
      }
    }, { repeatX: 2, repeatY: 2 });

    const hazardTex = makeCanvasTex(THREE, 256, 64, (c, w, h) => {
      c.fillStyle = '#eab308';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#18181b';
      for (let x = -64; x < w + 64; x += 40) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 20, 0); c.lineTo(x + 4, h); c.lineTo(x - 16, h); c.closePath(); c.fill();
      }
    });

    const inventoryTex = makeCanvasTex(THREE, 512, 320, (c, w, h) => {
      c.fillStyle = '#0d1117';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#f59e0b';
      c.fillRect(14, 14, w - 28, 36);
      c.fillStyle = '#111827';
      c.font = 'bold 20px Inter, sans-serif';
      c.fillText('INVENTORY · 战备库存看板', 26, 39);
      const rows = [
        ['口粮 / 净水', 0.86, '#34d399'],
        ['建材 / 钢材', 0.72, '#38bdf8'],
        ['燃油 / 化工', 0.58, '#f59e0b'],
        ['医疗 / 零件', 0.91, '#a78bfa'],
      ];
      rows.forEach(([label, pct, col], i) => {
        const y = 84 + i * 44;
        c.fillStyle = '#e2e8f0';
        c.font = 'bold 16px Inter, sans-serif';
        c.fillText(label, 24, y);
        c.fillStyle = '#1f2937';
        c.fillRect(156, y - 16, 250, 20);
        c.fillStyle = col;
        c.fillRect(156, y - 16, 250 * pct, 20);
        c.fillStyle = '#fef3c7';
        c.fillText(`${Math.round(pct * 100)}%`, 420, y);
      });
      c.fillStyle = '#f8fafc';
      c.fillRect(24, 260, w - 48, 42);
      c.fillStyle = '#111827';
      for (let x = 36; x < w - 40; x += (x % 3 === 0 ? 11 : 7)) {
        c.fillRect(x, 266, x % 5 === 0 ? 4 : 2, 30);
      }
    });

    const masterBoardTex = makeCanvasTex(THREE, 768, 320, (c, w, h) => {
      c.fillStyle = '#090d14';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#ea580c';
      c.lineWidth = 6;
      c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = '#f59e0b';
      c.font = 'bold 26px Inter, sans-serif';
      c.fillText('CENTRAL DEPOT · TOTAL CAPACITY 78.4%', 28, 48);
      const zones = [
        ['ZONE A · 干货', '88%', '#34d399'],
        ['ZONE B · 装备', '74%', '#38bdf8'],
        ['ZONE C · 危化', '62%', '#f59e0b'],
        ['ZONE D · 冷链', '89%', '#a78bfa'],
      ];
      zones.forEach(([name, pct, col], i) => {
        const x = 30 + i * 182;
        c.fillStyle = '#161b24';
        c.fillRect(x, 76, 166, 206);
        c.fillStyle = col;
        c.fillRect(x, 76, 166, 8);
        c.fillStyle = '#e2e8f0';
        c.font = 'bold 16px Inter, sans-serif';
        c.fillText(name, x + 14, 114);
        c.fillStyle = col;
        c.font = 'bold 42px Inter, sans-serif';
        c.fillText(pct, x + 22, 186);
        c.fillStyle = '#272f3d';
        c.fillRect(x + 14, 224, 138, 16);
        c.fillStyle = col;
        c.fillRect(x + 14, 224, 138 * (parseInt(pct, 10) / 100), 16);
      });
    });

    const em = (hex, factor = 0.85) => new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: calEmissive(factor),
      roughness: 0.25,
      metalness: 0.1,
    });

    elev3d.storageTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, metalness: 0.05 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.10 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x262a31, roughness: 0.88, metalness: 0.05 }),
      rackSteelMat: new THREE.MeshStandardMaterial({ color: 0x2b313a, roughness: 0.48, metalness: 0.62 }),
      safetyOrangeMat: new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.35 }),
      woodMat: new THREE.MeshStandardMaterial({ color: 0xb0895a, roughness: 0.85, metalness: 0.02 }),
      oliveCrateMat: new THREE.MeshStandardMaterial({ color: 0x556b47, roughness: 0.68, metalness: 0.15 }),
      cardboardMat: new THREE.MeshStandardMaterial({ color: 0xc29b6f, roughness: 0.92, metalness: 0.0 }),
      tapeMat: new THREE.MeshStandardMaterial({ color: 0x9c7b56, roughness: 0.7 }),
      toteBlueMat: new THREE.MeshStandardMaterial({ color: 0x3b6e9c, roughness: 0.55, metalness: 0.12 }),
      drumBlueMat: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38, metalness: 0.38 }),
      drumGreenMat: new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.38, metalness: 0.38 }),
      metalDarkMat: new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.45, metalness: 0.65 }),
      metalLightMat: new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.35, metalness: 0.72 }),
      yellowMat: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.25 }),
      paperMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 }),
      cageMat: new THREE.MeshBasicMaterial({ color: 0x6b7280, wireframe: true }),
      hazardMat: new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.65, metalness: 0.10, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      bayLineMat: new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      invPanelMat: new THREE.MeshStandardMaterial({ map: inventoryTex, emissive: 0xffffff, emissiveMap: inventoryTex, emissiveIntensity: calEmissive(0.65), roughness: 0.25 }),
      masterBoardMat: new THREE.MeshStandardMaterial({ map: masterBoardTex, emissive: 0xffffff, emissiveMap: masterBoardTex, emissiveIntensity: calEmissive(0.68), roughness: 0.2 }),
      bulbMat: em(0xfbbf24, 0.78),
      beaconAmberMat: em(0xf59e0b, 0.85),
      readyMintMat: em(0x34d399, 0.80),
    };
    return elev3d.storageTex;
  }

  function buildRoomStorage3D(room, w, h, d) {
    const st = getStoragePack3D();
    const g = new THREE.Group();
    const cells = Math.min(3, Math.max(1, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.50);
    const outerW = innerW + ROOM_SPEC.wallThick * 2;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;
    const t = ROOM_SPEC.wallThick;

    const root = new THREE.Group();

    const addMesh = (parent, geo, mat, x, y, z, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (shadow) { m.castShadow = true; m.receiveShadow = true; }
      parent.add(m);
      return m;
    };

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, t), st.wallMat);
    backWall.position.set(innerW * 0.5, clearH * 0.5, -t * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -t * 0.5,
      wallMat: st.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW + t * 0.5,
      wallMat: st.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'corner',
      innerW,
      outerW,
      floorMat: st.floorMat,
      ceilMat: st.ceilMat,
    });

    const buildStorageCrate = (cw = 0.46, ch = 0.30, cd = 0.36, type = 'olive') => {
      const cg = new THREE.Group();
      const mat = type === 'olive' ? st.oliveCrateMat : (type === 'cardboard' ? st.cardboardMat : st.toteBlueMat);
      addMesh(cg, new THREE.BoxGeometry(cw, ch, cd), mat, 0, ch * 0.5, 0);
      if (type === 'olive') {
        addMesh(cg, new THREE.BoxGeometry(cw + 0.018, 0.035, cd + 0.018), mat, 0, ch - 0.025, 0);
        [-cw * 0.28, cw * 0.28].forEach(cx => {
          addMesh(cg, new THREE.BoxGeometry(0.032, 0.065, 0.018), st.metalLightMat, cx, ch - 0.055, cd * 0.5 + 0.01, false);
        });
      } else if (type === 'cardboard') {
        addMesh(cg, new THREE.BoxGeometry(cw + 0.004, 0.006, 0.055), st.tapeMat, 0, ch + 0.002, 0, false);
      } else {
        addMesh(cg, new THREE.BoxGeometry(cw + 0.02, 0.028, cd + 0.02), st.metalDarkMat, 0, ch - 0.015, 0);
      }
      return cg;
    };

    const buildStorageDrum = (r = 0.19, ch = 0.56, color = 'blue') => {
      const dg = new THREE.Group();
      const mat = color === 'blue' ? st.drumBlueMat : st.drumGreenMat;
      addMesh(dg, new THREE.CylinderGeometry(r, r, ch, 20), mat, 0, ch * 0.5, 0);
      [ch * 0.28, ch * 0.72, ch * 0.96].forEach(ry => {
        addMesh(dg, new THREE.TorusGeometry(r + 0.006, 0.010, 8, 22), mat, 0, ry, 0, false).rotation.x = Math.PI * 0.5;
      });
      addMesh(dg, new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10), st.metalDarkMat, r * 0.42, ch + 0.012, 0, false);
      return dg;
    };

    const buildHeavyRack = (rw = 1.68, rh = 2.18, rd = 0.68) => {
      const rg = new THREE.Group();
      [-rw * 0.5 + 0.03, rw * 0.5 - 0.03].forEach(px => {
        [-rd * 0.5 + 0.03, rd * 0.5 - 0.03].forEach(pz => {
          addMesh(rg, new THREE.BoxGeometry(0.06, rh, 0.06), st.rackSteelMat, px, rh * 0.5, pz);
        });
      });
      [0.22, 0.96, 1.68].forEach((ly, idx) => {
        addMesh(rg, new THREE.BoxGeometry(rw, 0.055, 0.045), st.safetyOrangeMat, 0, ly, rd * 0.5 - 0.02);
        addMesh(rg, new THREE.BoxGeometry(rw, 0.055, 0.045), st.safetyOrangeMat, 0, ly, -rd * 0.5 + 0.02);
        addMesh(rg, new THREE.BoxGeometry(rw - 0.08, 0.025, rd - 0.06), st.rackSteelMat, 0, ly + 0.015, 0);
        const topY = ly + 0.028;
        if (idx === 0) {
          const c1 = buildStorageCrate(0.46, 0.32, 0.42, 'olive'); c1.position.set(-0.48, topY, 0.02);
          const d1 = buildStorageDrum(0.18, 0.52, 'blue'); d1.position.set(0.10, topY, 0.0);
          const c2 = buildStorageCrate(0.44, 0.30, 0.40, 'tote'); c2.position.set(0.56, topY, 0.02);
          rg.add(c1, d1, c2);
        } else if (idx === 1) {
          const c1 = buildStorageCrate(0.48, 0.34, 0.42, 'cardboard'); c1.position.set(-0.46, topY, 0.02);
          const c2 = buildStorageCrate(0.44, 0.28, 0.38, 'cardboard'); c2.position.set(-0.44, topY + 0.34, 0.0);
          const c3 = buildStorageCrate(0.48, 0.30, 0.40, 'olive'); c3.position.set(0.12, topY, 0.02);
          const c4 = buildStorageCrate(0.42, 0.28, 0.38, 'tote'); c4.position.set(0.58, topY, 0.02);
          rg.add(c1, c2, c3, c4);
        } else {
          const c1 = buildStorageCrate(0.46, 0.28, 0.40, 'tote'); c1.position.set(-0.48, topY, 0.02);
          const c2 = buildStorageCrate(0.48, 0.32, 0.40, 'cardboard'); c2.position.set(0.08, topY, 0.0);
          const c3 = buildStorageCrate(0.42, 0.28, 0.38, 'olive'); c3.position.set(0.56, topY, 0.02);
          rg.add(c1, c2, c3);
        }
      });
      return rg;
    };

    const buildPalletStack = (withDrums = true) => {
      const pg = new THREE.Group();
      const pw = 1.16, pd = 0.94, ph = 0.12;
      const bw = pw + 0.18, bd = pd + 0.18;
      [[0, -bd * 0.5, bw, 0.04], [0, bd * 0.5, bw, 0.04], [-bw * 0.5, 0, 0.04, bd], [bw * 0.5, 0, 0.04, bd]].forEach(([x, z, sx, sz]) => {
        const ln = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), st.bayLineMat);
        ln.rotation.x = -Math.PI * 0.5;
        ln.position.set(x, 0.006, z);
        pg.add(ln);
      });
      [-pd * 0.38, 0, pd * 0.38].forEach(lz => addMesh(pg, new THREE.BoxGeometry(pw, 0.08, 0.09), st.woodMat, 0, 0.04, lz));
      for (let i = 0; i < 6; i++) {
        const sz = -pd * 0.5 + 0.08 + i * ((pd - 0.16) / 5);
        addMesh(pg, new THREE.BoxGeometry(pw, 0.032, 0.11), st.woodMat, 0, 0.096, sz);
      }
      const c1 = buildStorageCrate(0.52, 0.34, 0.42, 'olive'); c1.position.set(-0.26, ph, -0.18);
      const c2 = buildStorageCrate(0.46, 0.30, 0.38, 'olive'); c2.position.set(-0.24, ph + 0.34, -0.16);
      const c3 = buildStorageCrate(0.48, 0.30, 0.40, 'cardboard'); c3.position.set(-0.26, ph, 0.24);
      pg.add(c1, c2, c3);
      if (withDrums) {
        const d1 = buildStorageDrum(0.18, 0.56, 'blue'); d1.position.set(0.30, ph, -0.18);
        const d2 = buildStorageDrum(0.18, 0.56, 'blue'); d2.position.set(0.30, ph, 0.22);
        pg.add(d1, d2);
      } else {
        const c4 = buildStorageCrate(0.48, 0.32, 0.42, 'cardboard'); c4.position.set(0.28, ph, -0.16);
        const c5 = buildStorageCrate(0.44, 0.30, 0.38, 'tote'); c5.position.set(0.28, ph + 0.32, -0.14);
        pg.add(c4, c5);
      }
      return pg;
    };

    const buildHandTruck = (withBoxes = true) => {
      const hg = new THREE.Group();
      const hw = 0.62, hd = 0.92;
      [[-hw * 0.5 + 0.08, -hd * 0.5 + 0.12], [hw * 0.5 - 0.08, -hd * 0.5 + 0.12], [-hw * 0.5 + 0.08, hd * 0.5 - 0.12], [hw * 0.5 - 0.08, hd * 0.5 - 0.12]].forEach(([wx, wz]) => {
        const wheel = addMesh(hg, new THREE.CylinderGeometry(0.055, 0.055, 0.036, 12), st.metalDarkMat, wx, 0.055, wz);
        wheel.rotation.z = Math.PI * 0.5;
      });
      addMesh(hg, new THREE.BoxGeometry(hw, 0.045, hd), st.toteBlueMat, 0, 0.125, 0);
      [-hw * 0.5 + 0.05, hw * 0.5 - 0.05].forEach(hx => {
        addMesh(hg, new THREE.CylinderGeometry(0.018, 0.018, 0.78, 10), st.metalLightMat, hx, 0.52, -hd * 0.5 + 0.05);
      });
      addMesh(hg, new THREE.CylinderGeometry(0.018, 0.018, hw - 0.10, 10), st.metalLightMat, 0, 0.90, -hd * 0.5 + 0.05).rotation.z = Math.PI * 0.5;
      if (withBoxes) {
        const b1 = buildStorageCrate(0.44, 0.30, 0.42, 'cardboard'); b1.position.set(0, 0.148, 0.10);
        const b2 = buildStorageCrate(0.36, 0.24, 0.34, 'cardboard'); b2.position.set(0, 0.448, 0.10);
        hg.add(b1, b2);
      }
      return hg;
    };

    const buildInventoryPanel = () => {
      const pg = new THREE.Group();
      addMesh(pg, new THREE.BoxGeometry(0.05, 0.58, 0.86), st.metalDarkMat, 0, 0, 0);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.50), st.invPanelMat);
      face.rotation.y = Math.PI * 0.5;
      face.position.set(0.028, 0, 0);
      pg.add(face);
      addMesh(pg, new THREE.BoxGeometry(0.03, 0.04, 0.18), st.readyMintMat, 0.025, 0.31, 0, false);
      return pg;
    };

    const buildCageLamp = () => {
      const lg = new THREE.Group();
      addMesh(lg, new THREE.CylinderGeometry(0.014, 0.014, 0.28, 8), st.metalDarkMat, 0, -0.14, 0, false);
      addMesh(lg, new THREE.CylinderGeometry(0.09, 0.22, 0.12, 16), st.metalDarkMat, 0, -0.32, 0, false);
      addMesh(lg, new THREE.SphereGeometry(0.095, 14, 12), st.bulbMat, 0, -0.44, 0, false);
      const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.20, 8, 1, true), st.cageMat);
      cage.position.set(0, -0.44, 0);
      lg.add(cage);
      return lg;
    };

    const buildForklift = () => {
      const fg = new THREE.Group();
      [[-0.44, 0.48], [0.44, 0.48], [-0.40, -0.56], [0.40, -0.56]].forEach(([wx, wz], i) => {
        const r = i < 2 ? 0.22 : 0.16;
        const wh = addMesh(fg, new THREE.CylinderGeometry(r, r, 0.14, 16), st.metalDarkMat, wx, r, wz);
        wh.rotation.z = Math.PI * 0.5;
      });
      addMesh(fg, new THREE.BoxGeometry(0.92, 0.56, 1.38), st.yellowMat, 0, 0.52, -0.08);
      addMesh(fg, new THREE.BoxGeometry(0.94, 0.22, 0.48), st.metalDarkMat, 0, 0.42, -0.58);
      addMesh(fg, new THREE.BoxGeometry(0.46, 0.34, 0.42), st.metalDarkMat, 0, 0.96, -0.22);
      [[-0.40, 0.36], [0.40, 0.36], [-0.40, -0.48], [0.40, -0.48]].forEach(([px, pz]) => {
        addMesh(fg, new THREE.BoxGeometry(0.05, 1.12, 0.05), st.metalDarkMat, px, 1.32, pz);
      });
      addMesh(fg, new THREE.BoxGeometry(0.86, 0.06, 0.92), st.metalDarkMat, 0, 1.88, -0.06);
      [-0.24, 0.24].forEach(mx => addMesh(fg, new THREE.BoxGeometry(0.07, 1.86, 0.08), st.metalDarkMat, mx, 1.02, 0.72));
      addMesh(fg, new THREE.BoxGeometry(0.68, 0.44, 0.06), st.metalDarkMat, 0, 0.34, 0.78);
      [-0.22, 0.22].forEach(fx => addMesh(fg, new THREE.BoxGeometry(0.09, 0.04, 0.94), st.metalLightMat, fx, 0.14, 1.24));
      addMesh(fg, new THREE.CylinderGeometry(0.055, 0.065, 0.09, 12), st.beaconAmberMat, 0, 1.95, -0.35, false);
      return fg;
    };

    const buildHazmatCabinet = () => {
      const hg = new THREE.Group();
      addMesh(hg, new THREE.BoxGeometry(1.12, 1.86, 0.56), st.yellowMat, 0, 0.93, 0);
      addMesh(hg, new THREE.BoxGeometry(0.50, 1.66, 0.03), st.metalDarkMat, -0.27, 0.93, 0.285);
      addMesh(hg, new THREE.BoxGeometry(0.50, 1.66, 0.03), st.metalDarkMat, 0.27, 0.93, 0.285);
      addMesh(hg, new THREE.BoxGeometry(0.92, 0.22, 0.02), st.hazardMat, 0, 1.56, 0.302, false);
      return hg;
    };

    const buildToolCabinet = () => {
      const tg = new THREE.Group();
      addMesh(tg, new THREE.BoxGeometry(1.12, 1.92, 0.58), st.rackSteelMat, 0, 0.96, 0);
      addMesh(tg, new THREE.BoxGeometry(0.98, 1.58, 0.03), st.metalLightMat, 0, 0.94, 0.295);
      for (let y = 0.28; y < 1.65; y += 0.14) {
        addMesh(tg, new THREE.BoxGeometry(0.98, 0.015, 0.04), st.metalDarkMat, 0, y, 0.30, false);
      }
      return tg;
    };

    const buildTallyDesk = () => {
      const dg = new THREE.Group();
      addMesh(dg, new THREE.BoxGeometry(1.18, 0.05, 0.62), st.woodMat, 0, 0.82, 0);
      [[-0.52, -0.24], [0.52, -0.24], [-0.52, 0.24], [0.52, 0.24]].forEach(([lx, lz]) => {
        addMesh(dg, new THREE.BoxGeometry(0.05, 0.80, 0.05), st.rackSteelMat, lx, 0.40, lz);
      });
      addMesh(dg, new THREE.BoxGeometry(0.28, 0.015, 0.36), st.paperMat, -0.22, 0.855, 0.04);
      addMesh(dg, new THREE.BoxGeometry(0.07, 0.12, 0.14), st.yellowMat, 0.24, 0.90, 0.02);
      return dg;
    };

    const invPanel = buildInventoryPanel();
    invPanel.position.set(0.025, 1.48, 1.25);
    root.add(invPanel);

    if (cells === 1) {
      const r1 = buildHeavyRack(1.68, 2.18, 0.68); r1.position.set(1.06, 0, 0.42);
      const r2 = buildHeavyRack(1.68, 2.18, 0.68); r2.position.set(2.94, 0, 0.42);
      const pStack = buildPalletStack(true); pStack.position.set(1.18, 0, 2.25);
      const truck = buildHandTruck(true); truck.position.set(2.85, 0, 2.25);
      const lamp = buildCageLamp(); lamp.position.set(2.00, clearH, 1.85);
      root.add(r1, r2, pStack, truck, lamp);
    } else if (cells === 2) {
      const r1 = buildHeavyRack(1.68, 2.18, 0.68); r1.position.set(1.06, 0, 0.42);
      const r2 = buildHeavyRack(1.68, 2.18, 0.68); r2.position.set(2.94, 0, 0.42);
      const pBig = buildPalletStack(true); pBig.position.set(1.75, 0, 2.25);
      [-0.55, 0.55].forEach(ox => {
        const lane = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 3.60), st.bayLineMat);
        lane.rotation.x = -Math.PI * 0.5;
        lane.position.set(4.125 + ox, 0.006, 2.00);
        root.add(lane);
      });
      const r3 = buildHeavyRack(1.52, 2.18, 0.68); r3.position.set(5.12, 0, 0.42);
      const toolCab = buildToolCabinet(); toolCab.position.set(6.58, 0, 0.36);
      const tally = buildTallyDesk(); tally.position.set(7.62, 0, 0.42);
      const ht1 = buildHandTruck(true); ht1.position.set(5.55, 0, 2.35);
      const ht2 = buildHandTruck(false); ht2.position.set(6.85, 0, 2.35);
      root.add(r1, r2, pBig, r3, toolCab, tally, ht1, ht2);
      [2.00, 6.25].forEach(lx => {
        const lamp = buildCageLamp();
        lamp.position.set(lx, clearH, 1.85);
        root.add(lamp);
      });
    } else {
      const r1 = buildHeavyRack(1.68, 2.18, 0.68); r1.position.set(1.06, 0, 0.42);
      const r2 = buildHeavyRack(1.68, 2.18, 0.68); r2.position.set(2.94, 0, 0.42);
      const pLeft = buildPalletStack(true); pLeft.position.set(1.92, 0, 2.28);
      const fork = buildForklift(); fork.position.set(6.375, 0, 2.22); fork.rotation.y = Math.PI * 0.12;
      const bayW = 2.65, bayD = 2.15;
      [[0, -bayD * 0.5, bayW, 0.08], [0, bayD * 0.5, bayW, 0.08], [-bayW * 0.5, 0, 0.08, bayD], [bayW * 0.5, 0, 0.08, bayD]].forEach(([bx, bz, sx, sz]) => {
        const ln = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), st.bayLineMat);
        ln.rotation.x = -Math.PI * 0.5;
        ln.position.set(6.375 + bx, 0.006, 2.22 + bz);
        root.add(ln);
      });
      addMesh(root, new THREE.BoxGeometry(3.16, 1.24, 0.06), st.metalDarkMat, 6.375, 1.66, 0.09);
      addMesh(root, new THREE.PlaneGeometry(3.04, 1.12), st.masterBoardMat, 6.375, 1.66, 0.125, false);
      const haz = buildHazmatCabinet(); haz.position.set(9.46, 0, 0.36);
      const dPallet1 = buildPalletStack(true); dPallet1.position.set(11.12, 0, 0.65);
      const dg1 = buildStorageDrum(0.18, 0.56, 'green'); dg1.position.set(12.22, 0, 0.52);
      const dg2 = buildStorageDrum(0.18, 0.56, 'green'); dg2.position.set(12.22, 0, 0.96);
      const wBench = buildTallyDesk(); wBench.position.set(10.12, 0, 2.25);
      const rTruck = buildHandTruck(true); rTruck.position.set(11.65, 0, 2.28);
      root.add(r1, r2, pLeft, fork, haz, dPallet1, dg1, dg2, wBench, rTruck);
      [2.0, 6.375, 10.75].forEach(lx => {
        const lamp = buildCageLamp();
        lamp.position.set(lx, clearH, 1.85);
        root.add(lamp);
      });
    }

    const rLight = new THREE.PointLight(0xfcd34d, cells === 3 ? 0.92 : 0.78, 9.5 + (cells - 1) * 3.0);
    rLight.position.set(innerW * 0.5, 2.34, depth * 0.44);
    root.add(rLight);

    mountRoomModel3D(THREE, g, root, {
      originMode: 'corner',
      modelInnerW: innerW,
      modelOuterW: outerW,
      gameW: w,
      gameH: h,
      gameD: d,
    });
    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  return {
    buildRoomGym3D,
    buildRoomRadio3D,
    buildRoomStorage3D,
  };
}
