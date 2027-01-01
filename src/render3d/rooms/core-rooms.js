// Modular 3D room builders: Door, Power, Water, Diner
// Ported from the upgraded 1/2/3-cell room models, normalized to Vault 42's 8-column grid,
// calibrated for THREE.sRGBEncoding + THREE.NoToneMapping, with all reference figures/rulers stripped.
import {
  ROOM_SPEC,
  srgbTex,
  makeCanvasTex,
  calEmissive,
  getSharedBoxGeo,
  getSharedCylGeo,
  getSharedAdapterMats,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createCoreRooms(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  // ==================== 1. VAULT DOOR (避难所大门) ====================
  function getDoorPack3D() {
    if (elev3d.doorTex) return elev3d.doorTex;
    const am = getSharedAdapterMats(THREE, elev3d);

    const wallTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#5f6770';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        const x = (i * 97) % w;
        const y = (i * 53) % h;
        c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
        c.fillRect(x, y, 2, 2);
      }
      c.strokeStyle = 'rgba(26,30,36,0.45)';
      c.lineWidth = 4;
      for (let x = 0; x <= w; x += 256) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
      }
      for (let y = 0; y <= h; y += 256) {
        c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
      }
      c.fillStyle = '#363c44';
      c.fillRect(0, h - 48, w, 48);
      c.fillStyle = '#d97706';
      c.fillRect(0, h - 54, w, 6);
    }, { repeatX: 2, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#4f565e';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(20,24,28,0.42)';
      c.lineWidth = 3;
      for (let i = 0; i <= w; i += 128) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke();
      }
      for (let i = 0; i < 900; i++) {
        c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
        c.fillRect((i * 131) % w, (i * 73) % h, 2, 2);
      }
    }, { repeatX: 2, repeatY: 2 });

    const gratingTex = makeCanvasTex(THREE, 256, 256, (c, w, h) => {
      c.fillStyle = '#181c22';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6b7280';
      for (let x = 0; x < w; x += 24) c.fillRect(x, 0, 7, h);
      c.fillStyle = '#9ca3af';
      for (let y = 0; y < h; y += 24) c.fillRect(0, y, w, 5);
    }, { repeatX: 3, repeatY: 3 });

    const vaultFaceTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      const cx = w / 2, cy = h / 2;
      c.fillStyle = '#4a525d';
      c.fillRect(0, 0, w, h);
      const grad = c.createRadialGradient(cx, cy, 40, cx, cy, 240);
      grad.addColorStop(0, '#626c78');
      grad.addColorStop(0.65, '#474f59');
      grad.addColorStop(1, '#2b313a');
      c.fillStyle = grad;
      c.beginPath(); c.arc(cx, cy, 240, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#f59e0b';
      c.lineWidth = 22;
      c.beginPath(); c.arc(cx, cy, 198, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#1f2937';
      c.lineWidth = 10;
      c.beginPath(); c.arc(cx, cy, 166, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#facc15';
      c.font = 'bold 148px Inter, Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('42', cx, cy + 8);
      c.fillStyle = '#cbd5e1';
      c.font = 'bold 26px Inter, monospace';
      c.fillText('VAULT-TEC', cx, cy - 114);
      c.fillText('BLAST DOOR', cx, cy + 122);
    });

    const consoleTex = makeCanvasTex(THREE, 512, 300, (c, w, h) => {
      c.fillStyle = '#07131a';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#1e3a4a';
      c.lineWidth = 6;
      c.strokeRect(6, 6, w - 12, h - 12);
      c.fillStyle = '#0d2633';
      c.fillRect(14, 14, w - 28, 46);
      c.fillStyle = '#38bdf8';
      c.font = 'bold 24px monospace';
      c.fillText('VAULT 42 // GATE ACCESS', 26, 45);
      c.fillStyle = '#34d399';
      c.font = 'bold 34px monospace';
      c.fillText('RAD: 0.14 mSv/h', 24, 110);
      c.fillStyle = '#38bdf8';
      c.font = 'bold 24px monospace';
      c.fillText('+4.2 kPa SEALED', 24, 155);
      for (let i = 0; i < 16; i++) {
        const bh = 14 + ((i * 17) % 44);
        c.fillStyle = i % 4 === 0 ? '#f59e0b' : '#34d399';
        c.fillRect(24 + i * 28, h - 24 - bh, 18, bh);
      }
    });

    const rulesTex = makeCanvasTex(THREE, 512, 340, (c, w, h) => {
      c.fillStyle = '#1e242b';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#f59e0b';
      c.lineWidth = 8;
      c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#f59e0b';
      c.fillRect(14, 14, w - 28, 56);
      c.fillStyle = '#111827';
      c.font = 'bold 26px sans-serif';
      c.fillText('VAULT 42 · SECURITY RULES', 28, 52);
      c.fillStyle = '#e2e8f0';
      c.font = '19px sans-serif';
      [
        '1. All arrivals pass decontamination arch.',
        '2. Radiation > 0.50 mSv/h locks airlock.',
        '3. Keep clear of gear blast door track.',
        '4. Two-person check on gate override.',
      ].forEach((txt, i) => c.fillText(txt, 28, 112 + i * 38));
      [
        { lbl: 'SAFE <0.2', c: '#34d399' },
        { lbl: 'WARN 0.5', c: '#f59e0b' },
        { lbl: 'LOCK >1.5', c: '#ef4444' },
      ].forEach((lv, i) => {
        const x = 28 + i * 154;
        c.fillStyle = lv.c;
        c.fillRect(x, 266, 138, 42);
        c.fillStyle = '#0f172a';
        c.font = 'bold 18px sans-serif';
        c.fillText(lv.lbl, x + 16, 294);
      });
    });

    elev3d.doorTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, metalness: 0.08 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.82, metalness: 0.12 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.88, metalness: 0.15 }),
      gratingMat: new THREE.MeshStandardMaterial({ map: gratingTex, roughness: 0.48, metalness: 0.75 }),
      vaultFaceMat: new THREE.MeshStandardMaterial({ map: vaultFaceTex, metalness: 0.55, roughness: 0.42 }),
      rimMat: new THREE.MeshStandardMaterial({ color: 0x3b424c, metalness: 0.72, roughness: 0.36 }),
      vaultBlue: new THREE.MeshStandardMaterial({ color: 0x1e40af, metalness: 0.35, roughness: 0.45 }),
      oliveCrate: new THREE.MeshStandardMaterial({ color: 0x4c5838, metalness: 0.2, roughness: 0.72 }),
      emergencyRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.3, roughness: 0.32 }),
      whiteMed: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.15, roughness: 0.42 }),
      consoleScreenMat: new THREE.MeshStandardMaterial({
        map: consoleTex, emissiveMap: consoleTex, emissive: 0xffffff,
        emissiveIntensity: calEmissive(0.75), roughness: 0.25,
      }),
      rulesMat: new THREE.MeshStandardMaterial({ map: rulesTex, roughness: 0.55 }),
      beaconMat: new THREE.MeshStandardMaterial({
        color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: calEmissive(0.75), roughness: 0.25,
      }),
      signLedMat: new THREE.MeshStandardMaterial({
        color: 0x34d399, emissive: 0x34d399, emissiveIntensity: calEmissive(0.72), roughness: 0.25,
      }),
      stripGlowMat: new THREE.MeshStandardMaterial({
        color: 0xfff3d1, emissive: 0xffe4a3, emissiveIntensity: calEmissive(0.85), roughness: 0.2,
      }),
      mistMat: new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, depthWrite: false }),
      am,
    };
    return elev3d.doorTex;
  }

  function buildRoomDoor3D(room, w, h, d) {
    const dt = getDoorPack3D();
    const am = dt.am;
    const g = new THREE.Group();

    const cells = Math.max(1, Math.min(3, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.75);
    const outerW = innerW + 0.50;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;
    const backGap = 0.05;

    const root = new THREE.Group();
    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'corner', innerW, outerW, floorMat: dt.floorMat, ceilMat: dt.ceilMat,
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, ROOM_SPEC.wallThick), dt.wallMat);
    backWall.position.set(innerW * 0.5, clearH * 0.5, -ROOM_SPEC.wallThick * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -ROOM_SPEC.wallThick * 0.5,
      wallMat: dt.wallMat,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW + ROOM_SPEC.wallThick * 0.5,
      wallMat: dt.wallMat,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    function buildVaultGearDoor(opts = {}) {
      const radius = opts.radius || 0.96;
      const thick = opts.thick || 0.24;
      const isHeavy = !!opts.heavy;
      const dg = new THREE.Group();

      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(radius + (isHeavy ? 0.20 : 0.14), isHeavy ? 0.16 : 0.12, 16, 42),
        am.darkSteel
      );
      outerRing.position.set(0, radius + 0.18, 0.18);
      outerRing.castShadow = true;
      outerRing.receiveShadow = true;
      dg.add(outerRing);

      const hazardRing = new THREE.Mesh(
        new THREE.TorusGeometry(radius + (isHeavy ? 0.28 : 0.20), 0.035, 10, 42),
        am.safetyYellow
      );
      hazardRing.position.set(0, radius + 0.18, 0.26);
      dg.add(hazardRing);

      const railW = radius * 2.75 + (isHeavy ? 0.55 : 0.25);
      const railBase = new THREE.Mesh(new THREE.BoxGeometry(railW, 0.18, 0.42), am.darkSteel);
      railBase.position.set(0, 0.09, 0.24);
      dg.add(railBase);
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(railW - 0.1, 0.05, 0.12), am.hazardMat);
      railBar.position.set(0, 0.19, 0.40);
      dg.add(railBar);

      const slidePivot = new THREE.Group();
      slidePivot.position.set(0, radius + 0.18, 0.28);
      dg.add(slidePivot);
      const rotPivot = new THREE.Group();
      slidePivot.add(rotPivot);

      const discGeo = new THREE.CylinderGeometry(radius * 0.90, radius * 0.90, thick, 36);
      discGeo.rotateX(Math.PI / 2);
      const disc = new THREE.Mesh(discGeo, [dt.rimMat, dt.vaultFaceMat, dt.rimMat]);
      disc.castShadow = true;
      rotPivot.add(disc);

      const toothW = isHeavy ? 0.24 : 0.20;
      const toothH = isHeavy ? 0.22 : 0.18;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(toothW, toothH, thick - 0.02), am.midSteel);
        tooth.position.set(Math.cos(ang) * (radius * 0.94), Math.sin(ang) * (radius * 0.94), 0);
        tooth.rotation.z = ang + Math.PI / 2;
        rotPivot.add(tooth);
      }

      const crossOff = radius * 0.58;
      const barThick = 0.075;
      [-1, 1].forEach((sgn) => {
        const bh = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.34, barThick, thick + 0.06), am.safetyYellow);
        bh.position.x = sgn * crossOff;
        const bv = new THREE.Mesh(new THREE.BoxGeometry(barThick, radius * 0.34, thick + 0.06), am.safetyYellow);
        bv.position.y = sgn * crossOff;
        rotPivot.add(bh, bv);
      });

      const archHead = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.6, 0.16, 0.34), am.darkSteel);
      archHead.position.set(0, radius * 2 + 0.36, 0.16);
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.1, 0.06, 0.05), dt.signLedMat);
      ledStrip.position.set(0, radius * 2 + 0.36, 0.34);
      dg.add(archHead, ledStrip);

      const arms = [];
      elev3d.animRefs.push({
        type: 'vaultDoor',
        rotPivot,
        slidePivot,
        rotMax: Math.PI * 0.45,
        slideMax: radius * 1.38,
        arms,
      });
      return { group: dg, arms };
    }

    function buildHydraulicArm(side, arms) {
      const ag = new THREE.Group();
      const s = side === 'left' ? -1 : 1;
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.56, 0.24), am.darkSteel);
      mount.position.set(0, 0.78, 0.14);
      ag.add(mount);

      const pivot = new THREE.Group();
      pivot.position.set(0, 1.12, 0.28);
      ag.add(pivot);

      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.92, 14), am.safetyYellow);
      cyl.rotation.z = s * Math.PI * 0.38;
      cyl.position.set(-s * 0.36, 0.14, 0);
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.72, 12), am.chrome);
      piston.rotation.z = s * Math.PI * 0.38;
      piston.position.set(-s * 0.68, 0.26, 0);
      const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 14), am.darkSteel);
      joint.rotation.x = Math.PI / 2;
      pivot.add(cyl, piston, joint);
      arms.push({ pivot, piston, sideSign: s });
      return ag;
    }

    function buildGateConsole(isDual = false) {
      const cg = new THREE.Group();
      const cw = isDual ? 1.72 : 0.92;
      const body = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.96, 0.56), am.darkSteel);
      body.position.set(0, 0.48, 0);
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.04, 0.12, 0.08), am.safetyYellow);
      bumper.position.set(0, 0.08, 0.28);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.06, 0.08, 0.50), am.midSteel);
      deck.position.set(0, 0.99, 0.04);
      deck.rotation.x = 0.22;
      const emgBase = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.16), am.safetyYellow);
      emgBase.position.set(isDual ? 0.56 : 0.26, 1.04, 0.12);
      emgBase.rotation.x = 0.22;
      const emgBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.06, 14), dt.emergencyRed);
      emgBtn.position.set(isDual ? 0.56 : 0.26, 1.08, 0.13);
      emgBtn.rotation.x = 0.22;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.08, 0.62, 0.12), am.darkSteel);
      stand.position.set(0, 1.32, -0.18);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.18, 0.50), dt.consoleScreenMat);
      screen.position.set(0, 1.32, -0.11);
      cg.add(body, bumper, deck, emgBase, emgBtn, stand, screen);
      return cg;
    }

    function buildSecurityBarrier(width = 1.45, includeArch = false) {
      const bg = new THREE.Group();
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, 0.07), am.safetyYellow);
      topRail.position.set(0, 0.96, 0);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.05, 0.05), am.darkSteel);
      midRail.position.set(0, 0.52, 0);
      bg.add(topRail, midRail);
      const posts = Math.max(2, Math.floor(width / 0.45) + 1);
      for (let i = 0; i < posts; i++) {
        const px = -width * 0.5 + (i / (posts - 1)) * width;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.98, 0.06), am.darkSteel);
        post.position.set(px, 0.49, 0);
        bg.add(post);
        if (i === 0 || i === posts - 1) {
          const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.44), am.darkSteel);
          foot.position.set(px, 0.02, 0);
          bg.add(foot);
        }
      }
      const plate = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, 0.28, 0.03), am.hazardMat);
      plate.position.set(0, 0.72, 0);
      bg.add(plate);
      if (includeArch) {
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.15, 0.42), am.midSteel);
        pL.position.set(-0.56, 1.075, -0.58);
        const pR = pL.clone(); pR.position.x = 0.56;
        const head = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.18, 0.48), am.darkSteel);
        head.position.set(0, 2.24, -0.58);
        bg.add(pL, pR, head);
      }
      return bg;
    }

    function buildDualBeacons(span = 0.68) {
      const bg = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(span + 0.18, 0.06, 0.14), am.darkSteel);
      bg.add(bar);
      [-span * 0.5, span * 0.5].forEach((bx) => {
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.08, 12), am.darkSteel);
        housing.position.set(bx, -0.05, 0);
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.11, 12), dt.beaconMat);
        dome.position.set(bx, -0.12, 0);
        const pivot = new THREE.Group();
        pivot.position.set(bx, -0.12, 0);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.14), dt.beaconMat);
        pivot.add(beam);
        bg.add(housing, dome, pivot);
        elev3d.animRefs.push({ type: 'spinY', mesh: pivot, spd: 2.2 });
      });
      return bg;
    }

    function buildDecontaminationArch() {
      const ag = new THREE.Group();
      const aw = 1.48, ah = 2.28, ad = 0.86;
      [-aw * 0.5, aw * 0.5].forEach((ax) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, ah, ad), dt.whiteMed);
        col.position.set(ax, ah * 0.5, 0);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, ad + 0.02), am.safetyYellow);
        stripe.position.set(ax, 0.95, 0);
        ag.add(col, stripe);
        [0.65, 1.25, 1.80].forEach((ny) => {
          const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.07, 8), am.chrome);
          nz.rotation.z = Math.PI / 2;
          nz.position.set(ax + (ax < 0 ? 0.08 : -0.08), ny, 0);
          ag.add(nz);
        });
      });
      const top = new THREE.Mesh(new THREE.BoxGeometry(aw + 0.22, 0.18, ad + 0.06), am.darkSteel);
      top.position.set(0, ah + 0.09, 0);
      const mist = new THREE.Mesh(new THREE.BoxGeometry(aw - 0.18, ah - 0.18, ad - 0.24), dt.mistMat);
      mist.position.set(0, ah * 0.5, 0);
      const drain = new THREE.Mesh(new THREE.BoxGeometry(aw - 0.04, 0.012, ad + 0.18), dt.gratingMat);
      drain.position.set(0, 0.012, 0);
      ag.add(top, mist, drain);
      return ag;
    }

    function buildWeaponRack() {
      const wg = new THREE.Group();
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.50, 0.12), am.darkSteel);
      back.position.set(0, 0.85, 0);
      wg.add(back);
      [-0.36, 0, 0.36].forEach((rx) => {
        const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.10), am.midSteel);
        rifle.position.set(rx, 0.92, 0.08);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.12), dt.oliveCrate);
        stock.position.set(rx, 0.56, 0.09);
        wg.add(rifle, stock);
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.16), am.safetyYellow);
      bar.position.set(0, 1.58, 0.04);
      wg.add(bar);
      return wg;
    }

    function buildAmmoCrates() {
      const cg = new THREE.Group();
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.48), dt.oliveCrate);
      c1.position.set(0, 0.22, 0);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.40, 0.44), dt.oliveCrate);
      c2.position.set(0.06, 0.64, -0.02); c2.rotation.y = 0.14;
      const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.42), am.darkSteel);
      c3.position.set(0.78, 0.19, 0.08); c3.rotation.y = -0.18;
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.50), am.safetyYellow);
      strap.position.set(0, 0.22, 0);
      cg.add(c1, c2, c3, strap);
      return cg;
    }

    function buildRulesBoard() {
      const rg = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.92, 0.06), am.darkSteel);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 0.84), dt.rulesMat);
      face.position.z = 0.036;
      rg.add(frame, face);
      return rg;
    }

    function buildMedkitBox() {
      const mg = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.18), dt.whiteMed);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.02), dt.emergencyRed);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.014), dt.emergencyRed);
      crossV.position.z = 0.10;
      crossH.position.z = 0.104;
      mg.add(box, crossV, crossH);
      return mg;
    }

    function buildLightStrip(len = 2.2) {
      const lg = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.20), am.darkSteel);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(len - 0.12, 0.04, 0.12), dt.stripGlowMat);
      tube.position.y = -0.045;
      lg.add(housing, tube);
      return lg;
    }

    if (cells === 1) {
      const { group: doorGrp, arms } = buildVaultGearDoor({ radius: 0.94, heavy: false });
      doorGrp.position.set(1.92, 0, backGap);
      root.add(doorGrp);
      const armL = buildHydraulicArm('left', arms);
      armL.position.set(0.76, 0, backGap + 0.02);
      root.add(armL);
      const con = buildGateConsole(false);
      con.position.set(3.38, 0, 1.15);
      con.rotation.y = -0.35;
      root.add(con);
      const grate = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.012, 1.55), dt.gratingMat);
      grate.position.set(1.92, 0.01, 1.40);
      const hazardFront = new THREE.Mesh(new THREE.BoxGeometry(2.40, 0.010, 0.14), am.hazardMat);
      hazardFront.position.set(1.92, 0.016, 2.25);
      const beacons = buildDualBeacons(0.95);
      beacons.position.set(1.92, clearH - 0.02, 0.72);
      root.add(grate, hazardFront, beacons);
    } else if (cells === 2) {
      const { group: doorGrp, arms } = buildVaultGearDoor({ radius: 0.96, heavy: false });
      doorGrp.position.set(2.00, 0, backGap);
      root.add(doorGrp);
      const armL = buildHydraulicArm('left', arms);
      armL.position.set(0.80, 0, backGap + 0.02);
      root.add(armL);
      const grate = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.012, 2.35), dt.gratingMat);
      grate.position.set(2.00, 0.01, 1.72);
      const hazardBar = new THREE.Mesh(new THREE.BoxGeometry(2.70, 0.010, 0.14), am.hazardMat);
      hazardBar.position.set(2.00, 0.016, 2.95);
      const beacons = buildDualBeacons(1.05);
      beacons.position.set(2.00, clearH - 0.02, 0.76);
      const stripMid = buildLightStrip(2.8);
      stripMid.position.set(4.125, clearH - 0.08, 1.95);
      const decon = buildDecontaminationArch();
      decon.position.set(5.15, 0, 1.85);
      decon.rotation.y = Math.PI / 2;
      const con2 = buildGateConsole(false);
      con2.position.set(6.95, 0, 1.05);
      con2.rotation.y = -0.25;
      const barrier = buildSecurityBarrier(1.42, false);
      barrier.position.set(5.55, 0, 3.05);
      const rules = buildRulesBoard();
      rules.position.set(5.55, 1.62, backGap + 0.02);
      const weapons = buildWeaponRack();
      weapons.position.set(7.40, 0, backGap + 0.08);
      root.add(grate, hazardBar, beacons, stripMid, decon, con2, barrier, rules, weapons);
    } else {
      const barrierL = buildSecurityBarrier(1.85, true);
      barrierL.position.set(2.35, 0, 2.35);
      barrierL.rotation.y = -0.28;
      const crates = buildAmmoCrates();
      crates.position.set(1.05, 0, 1.25);
      const weaponsL = buildWeaponRack();
      weaponsL.position.set(1.65, 0, backGap + 0.08);
      const stripL = buildLightStrip(2.2);
      stripL.position.set(2.00, clearH - 0.08, 1.95);
      root.add(barrierL, crates, weaponsL, stripL);

      const { group: doorGrp, arms } = buildVaultGearDoor({ radius: 1.04, thick: 0.28, heavy: true });
      doorGrp.position.set(6.375, 0, backGap);
      const armL = buildHydraulicArm('left', arms);
      armL.position.set(5.05, 0, backGap + 0.02);
      const armR = buildHydraulicArm('right', arms);
      armR.position.set(7.70, 0, backGap + 0.02);
      const grateC = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.012, 3.05), dt.gratingMat);
      grateC.position.set(6.375, 0.01, 2.02);
      const hazardC = new THREE.Mesh(new THREE.BoxGeometry(3.20, 0.010, 0.14), am.hazardMat);
      hazardC.position.set(6.375, 0.016, 3.58);
      const beaconsC = buildDualBeacons(1.75);
      beaconsC.position.set(6.375, clearH - 0.02, 0.72);
      root.add(doorGrp, armL, armR, grateC, hazardC, beaconsC);

      const deconR = buildDecontaminationArch();
      deconR.position.set(9.75, 0, 1.95);
      deconR.rotation.y = Math.PI / 2;
      const conDual = buildGateConsole(true);
      conDual.position.set(11.35, 0, 0.92);
      conDual.rotation.y = -0.18;
      const medkit = buildMedkitBox();
      medkit.position.set(9.55, 1.55, backGap + 0.10);
      const rulesR = buildRulesBoard();
      rulesR.position.set(11.15, 1.88, backGap + 0.02);
      const radFrame = buildSecurityBarrier(1.20, true);
      radFrame.position.set(11.20, 0, 2.95);
      const stripR = buildLightStrip(2.2);
      stripR.position.set(10.75, clearH - 0.08, 1.95);
      root.add(deconR, conDual, medkit, rulesR, radFrame, stripR);
    }

    function buildDefenseTurretPod3D(weaponId, isFiring) {
      const tg = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.42), am.darkSteel);
      base.position.set(0, -0.05, 0);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.16, 12), am.midSteel);
      stem.position.set(0, -0.16, 0);
      tg.add(base, stem);

      const gimbal = new THREE.Group();
      gimbal.position.set(0, -0.26, 0);
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.34), am.darkSteel);
      gimbal.add(pod);

      const hasWeapon = Boolean(weaponId && weaponId !== 'fist');
      let coreHex = 0x334155;
      if (hasWeapon) {
        if (weaponId === 'seele_scythe' || weaponId === 'dark_seele_claw') coreHex = 0xa855f7;
        else if (weaponId === 'laser' || weaponId === 'plasma' || weaponId === 'logic_reason') coreHex = 0x38bdf8;
        else coreHex = 0xf59e0b;
      }
      const coreMat = new THREE.MeshStandardMaterial({
        color: coreHex,
        emissive: coreHex,
        emissiveIntensity: hasWeapon ? (isFiring ? 1.15 : 0.45) : 0.05,
        roughness: 0.3,
        metalness: 0.6,
      });
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.08, 0.12), coreMat);
      core.position.set(0, 0.01, 0.14);
      gimbal.add(core);

      if (hasWeapon) {
        [-0.08, 0.08].forEach((bx) => {
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.44, 10), am.chrome);
          barrel.rotation.x = Math.PI * 0.62;
          barrel.position.set(bx, -0.06, 0.22);
          gimbal.add(barrel);
        });
        if (isFiring) {
          elev3d.animRefs.push({ type: 'swing', mesh: gimbal, phase: weaponId.length * 0.7 });
          elev3d.animRefs.push({ type: 'teslaPulse', mat: coreMat });
        }
      }
      tg.add(gimbal);
      return tg;
    }

    const doorMounted = Array.isArray(room.doorWeapons)
      ? room.doorWeapons.filter(id => id && id !== 'fist')
      : [];
    const doorMaxSlots = (room.level || 1) >= 3 ? 2 : 1;
    const turretFiring = Boolean(room.incident && doorMounted.length > 0);
    for (let ti = 0; ti < doorMaxSlots; ti++) {
      const pod = buildDefenseTurretPod3D(doorMounted[ti] || null, turretFiring);
      const tx = doorMaxSlots === 1 ? innerW * 0.50 : innerW * (ti === 0 ? 0.34 : 0.66);
      pod.position.set(tx, clearH - 0.02, Math.min(2.35, depth * 0.58));
      root.add(pod);
    }

    const pLight = new THREE.PointLight(0xdcebf7, 0.85, 8.5 + (cells - 1) * 3.5);
    pLight.position.set(innerW * 0.5, clearH - 0.45, depth * 0.55);
    root.add(pLight);

    // PRD6-04: Vault Door roof decorations (circular H helipad + 3 rotary turbine ventilators)
    if (cells >= 3) {
      const roofY = clearH + 0.08;
      const roofGrp = new THREE.Group();
      roofGrp.position.set(0, roofY, 0);

      // Shared procedural helipad texture (weathered asphalt, double yellow/white ring, bold H)
      if (!dt.helipadMat) {
        const padTex = makeCanvasTex(THREE, 512, 512, (ctx, w, h) => {
          const cx = w * 0.5, cy = h * 0.5;
          ctx.fillStyle = '#262b33';
          ctx.fillRect(0, 0, w, h);
          // Subtle concrete/asphalt weathering speckles
          for (let i = 0; i < 900; i++) {
            const px = (i * 197.3) % w;
            const py = (i * 353.7) % h;
            const sz = 1 + (i % 4);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
            ctx.fillRect(px, py, sz, sz);
          }
          // Outer weathered concrete rim
          ctx.beginPath();
          ctx.arc(cx, cy, 246, 0, Math.PI * 2);
          ctx.fillStyle = '#313742';
          ctx.fill();
          // Main dark tarmac circle
          ctx.beginPath();
          ctx.arc(cx, cy, 224, 0, Math.PI * 2);
          ctx.fillStyle = '#20242c';
          ctx.fill();
          // Outer safety yellow ring
          ctx.beginPath();
          ctx.arc(cx, cy, 206, 0, Math.PI * 2);
          ctx.strokeStyle = '#eab308';
          ctx.lineWidth = 22;
          ctx.stroke();
          // Inner crisp white aiming ring
          ctx.beginPath();
          ctx.arc(cx, cy, 168, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(241,245,249,0.88)';
          ctx.lineWidth = 10;
          ctx.stroke();
          // Bold H landing mark
          ctx.fillStyle = '#f8fafc';
          const barW = 38, barH = 196, crossH = 34, gapX = 58;
          ctx.fillRect(cx - gapX - barW * 0.5, cy - barH * 0.5, barW, barH);
          ctx.fillRect(cx + gapX - barW * 0.5, cy - barH * 0.5, barW, barH);
          ctx.fillRect(cx - gapX, cy - crossH * 0.5, gapX * 2, crossH);
          // Subtle yellow accent strips flanking H
          ctx.fillStyle = 'rgba(234,179,8,0.85)';
          ctx.fillRect(cx - 128, cy - 16, 18, 32);
          ctx.fillRect(cx + 110, cy - 16, 18, 32);
          // Subtle wear scuffs across paint
          ctx.strokeStyle = 'rgba(24,28,34,0.28)';
          ctx.lineWidth = 3;
          for (let k = 0; k < 14; k++) {
            const ang = (k / 14) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * 70, cy + Math.sin(ang) * 70);
            ctx.lineTo(cx + Math.cos(ang + 0.25) * 195, cy + Math.sin(ang + 0.25) * 195);
            ctx.stroke();
          }
        });
        dt.helipadMat = new THREE.MeshStandardMaterial({
          map: padTex,
          roughness: 0.86,
          metalness: 0.08,
        });
        dt.padRimMat = new THREE.MeshStandardMaterial({
          color: 0x3f4652,
          roughness: 0.72,
          metalness: 0.35,
        });
        dt.padRailMat = new THREE.MeshStandardMaterial({
          color: 0x64748b,
          roughness: 0.45,
          metalness: 0.65,
        });
        dt.padLightMat = new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.55,
          roughness: 0.28,
          metalness: 0.15,
        });
        dt.ventBladeMat = new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          roughness: 0.36,
          metalness: 0.78,
        });
        dt.ventDuctMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.58,
          metalness: 0.62,
        });
        dt.ventBaseGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.22, 16);
        dt.ventNeckGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.24, 14);
        dt.ventCoreGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.34, 10);
        dt.ventBladeGeo = new THREE.BoxGeometry(0.032, 0.36, 0.20);
        dt.ventCapGeo = new THREE.CylinderGeometry(0.22, 0.42, 0.12, 14);
        dt.ventRingGeo = new THREE.TorusGeometry(0.42, 0.022, 6, 18);
      }

      // 1. Circular H Helipad (centered safely inside cols 1..3 roof slab, clear of col-0 elevator & highway)
      const helX = innerW * 0.54;
      const helZ = depth * 0.50;
      const padR = 1.76;
      const padGrp = new THREE.Group();
      padGrp.position.set(helX, 0, helZ);

      const padBase = new THREE.Mesh(new THREE.CylinderGeometry(padR + 0.08, padR + 0.14, 0.08, 32), dt.padRimMat);
      padBase.position.y = 0.04;
      padBase.receiveShadow = true;
      padBase.castShadow = true;
      padGrp.add(padBase);

      const padTop = new THREE.Mesh(new THREE.CylinderGeometry(padR, padR, 0.025, 32), dt.helipadMat);
      padTop.position.y = 0.085;
      padTop.receiveShadow = true;
      padGrp.add(padTop);

      // Perimeter safety guardrail with one open boarding gap on the +Z front edge
      const railR = padR + 0.03;
      const segCount = 18;
      const postGeo = new THREE.BoxGeometry(0.045, 0.34, 0.045);
      const barSegLen = (2 * Math.PI * railR) / segCount + 0.02;
      const barGeo = new THREE.BoxGeometry(barSegLen, 0.035, 0.035);
      for (let i = 0; i < segCount; i++) {
        const ang = (i / segCount) * Math.PI * 2;
        // Skip front boarding gap around +Z (ang ≈ PI/2)
        const dGap = Math.abs(Math.atan2(Math.sin(ang - Math.PI * 0.5), Math.cos(ang - Math.PI * 0.5)));
        if (dGap < 0.38) continue;
        const px = Math.cos(ang) * railR;
        const pz = Math.sin(ang) * railR;
        const post = new THREE.Mesh(postGeo, dt.padRailMat);
        post.position.set(px, 0.24, pz);
        padGrp.add(post);

        const nextAng = ((i + 1) / segCount) * Math.PI * 2;
        const dNextGap = Math.abs(Math.atan2(Math.sin(nextAng - Math.PI * 0.5), Math.cos(nextAng - Math.PI * 0.5)));
        if (dNextGap >= 0.38) {
          const midAng = (ang + nextAng) * 0.5;
          const railTop = new THREE.Mesh(barGeo, dt.padRailMat);
          railTop.position.set(Math.cos(midAng) * railR, 0.39, Math.sin(midAng) * railR);
          railTop.rotation.y = -midAng + Math.PI * 0.5;
          const railMid = new THREE.Mesh(barGeo, dt.padRailMat);
          railMid.position.set(Math.cos(midAng) * railR, 0.23, Math.sin(midAng) * railR);
          railMid.rotation.y = -midAng + Math.PI * 0.5;
          padGrp.add(railTop, railMid);
        }
      }

      // 4 subtle corner aviation lights (breathing amber glow)
      const lampHousingGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.14, 8);
      const lampBulbGeo = new THREE.SphereGeometry(0.062, 10, 8);
      [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].forEach((la) => {
        const lx = Math.cos(la) * (padR - 0.04);
        const lz = Math.sin(la) * (padR - 0.04);
        const housing = new THREE.Mesh(lampHousingGeo, am.darkSteel);
        housing.position.set(lx, 0.15, lz);
        const bulb = new THREE.Mesh(lampBulbGeo, dt.padLightMat);
        bulb.position.set(lx, 0.24, lz);
        padGrp.add(housing, bulb);
      });
      elev3d.animRefs.push({ type: 'beaconBreath', mat: dt.padLightMat, base: 0.38, amp: 0.36, spd: 2.0, phase: 0 });

      // PRD8-03: Low-poly Vault-Tec Helicopter parked/animated above the H helipad
      const heliGrp = new THREE.Group();
      heliGrp.visible = false;
      heliGrp.position.set(16, 8, -4);
      const heliBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42, metalness: 0.45 });
      const heliStripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38, metalness: 0.25 });
      const heliGlassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.22, roughness: 0.15, metalness: 0.7, transparent: true, opacity: 0.85 });
      const heliMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.75 });
      const heliNavMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.2, roughness: 0.2 });

      const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 0.88), heliBodyMat);
      fuselage.position.set(0, 0.62, 0);
      fuselage.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 0.90), heliStripeMat);
      stripe.position.set(0, 0.56, 0);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.50, 0.78), heliGlassMat);
      nose.position.set(-1.12, 0.58, 0);
      nose.rotation.z = 0.24;
      const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.22, 0.22), heliBodyMat);
      tailBoom.position.set(1.55, 0.74, 0);
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.58, 0.08), heliStripeMat);
      tailFin.position.set(2.26, 0.92, 0);

      // Landing skids
      const skidGeo = new THREE.BoxGeometry(1.70, 0.06, 0.08);
      const skidL = new THREE.Mesh(skidGeo, heliMetalMat);
      skidL.position.set(-0.08, 0.10, 0.44);
      const skidR = new THREE.Mesh(skidGeo, heliMetalMat);
      skidR.position.set(-0.08, 0.10, -0.44);
      [-0.55, 0.42].forEach(sx => {
        [0.44, -0.44].forEach(sz => {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.06), heliMetalMat);
          strut.position.set(sx, 0.26, sz);
          heliGrp.add(strut);
        });
      });

      // Main & tail rotors
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.26, 8), heliMetalMat);
      mast.position.set(-0.1, 1.08, 0);
      const mainRotor = new THREE.Group();
      mainRotor.position.set(-0.1, 1.22, 0);
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 0.14), heliMetalMat);
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 3.4), heliMetalMat);
      mainRotor.add(bladeA, bladeB);

      const tailRotor = new THREE.Group();
      tailRotor.position.set(2.30, 0.92, 0.12);
      const tBladeA = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.025), heliStripeMat);
      const tBladeB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.66, 0.025), heliStripeMat);
      tailRotor.add(tBladeA, tBladeB);

      const navLight = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), heliNavMat);
      navLight.position.set(2.34, 1.22, 0);

      heliGrp.add(fuselage, stripe, nose, tailBoom, tailFin, skidL, skidR, mast, mainRotor, tailRotor, navLight);
      padGrp.add(heliGrp);
      elev3d.heliRig = {
        group: heliGrp,
        mainRotor,
        tailRotor,
        navMat: heliNavMat,
        phase: 'idle',
        timer: 0,
        lastTriggerAt: -999,
        reason: '',
      };

      roofGrp.add(padGrp);

      // 2. Three Rotary Roof Ventilators (spinning turbines with staggered speeds/phases)
      const addRoofVent = (vx, vz, scale, speed, phase) => {
        const vg = new THREE.Group();
        vg.position.set(vx, 0, vz);
        vg.scale.setScalar(scale);

        const base = new THREE.Mesh(dt.ventBaseGeo, dt.ventDuctMat);
        base.position.y = 0.11;
        base.castShadow = true;
        base.receiveShadow = true;
        const neck = new THREE.Mesh(dt.ventNeckGeo, am.darkSteel);
        neck.position.y = 0.33;
        const core = new THREE.Mesh(dt.ventCoreGeo, am.darkSteel);
        core.position.y = 0.56;
        const guard = new THREE.Mesh(dt.ventRingGeo, am.midSteel);
        guard.rotation.x = Math.PI * 0.5;
        guard.position.y = 0.58;
        vg.add(base, neck, core, guard);

        const rotor = new THREE.Group();
        rotor.position.y = 0.56;
        rotor.rotation.y = phase;
        const bladeCount = 10;
        for (let b = 0; b < bladeCount; b++) {
          const ba = (b / bladeCount) * Math.PI * 2;
          const bPivot = new THREE.Group();
          bPivot.rotation.y = ba;
          const blade = new THREE.Mesh(dt.ventBladeGeo, dt.ventBladeMat);
          blade.position.set(0.30, 0, 0);
          blade.rotation.y = 0.42;
          blade.rotation.z = 0.12;
          bPivot.add(blade);
          rotor.add(bPivot);
        }
        const cap = new THREE.Mesh(dt.ventCapGeo, dt.ventBladeMat);
        cap.position.y = 0.22;
        cap.castShadow = true;
        rotor.add(cap);
        vg.add(rotor);

        elev3d.animRefs.push({ type: 'spinY', mesh: rotor, spd: speed });
        roofGrp.add(vg);
      };

      addRoofVent(2.10, 1.35, 1.05, 2.35, 0.2);
      addRoofVent(3.65, 2.55, 0.90, -1.75, 1.4);
      addRoofVent(10.85, 1.85, 1.12, 2.85, 2.7);

      root.add(roofGrp);
    }

    mountRoomModel3D(THREE, g, root, {
      originMode: 'corner', modelInnerW: innerW, modelOuterW: outerW, gameW: w, gameH: h, gameD: d,
    });
    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  // ==================== 2. POWER STATION (发电站) ====================
  function getPowerPack3D() {
    if (elev3d.powerTex) return elev3d.powerTex;
    const am = getSharedAdapterMats(THREE, elev3d);

    const wallTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#9aa5b1';
      c.fillRect(0, 0, w, h * 0.58);
      c.fillStyle = '#334155';
      c.fillRect(0, h * 0.58, w, h * 0.37);
      c.fillStyle = '#1e293b';
      c.fillRect(0, h * 0.95, w, h * 0.05);
      c.fillStyle = '#eab308';
      c.fillRect(0, h * 0.56, w, h * 0.03);
      c.strokeStyle = 'rgba(15,23,42,0.34)';
      c.lineWidth = 3;
      for (let x = 0; x <= w; x += 256) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
      }
    }, { repeatX: 2.4, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#47505a';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#333b44';
      c.fillRect(0, 0, w, 128);
      c.fillStyle = '#535d68';
      c.fillRect(0, 252, w, 122);
      c.strokeStyle = 'rgba(15,20,26,0.42)';
      c.lineWidth = 2;
      for (let i = 0; i <= w; i += 64) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke();
      }
      c.fillStyle = '#eab308';
      c.fillRect(0, 126, w, 5);
      c.fillRect(0, 252, w, 4);
      c.fillRect(0, 370, w, 4);
    }, { repeatX: 2, repeatY: 1 });

    const grateTex = makeCanvasTex(THREE, 256, 128, (c, w, h) => {
      c.fillStyle = '#18202c';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#64748b';
      for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 5, h);
      for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 4);
    }, { repeatX: 3, repeatY: 2 });

    const scrA = makeCanvasTex(THREE, 256, 160, (c, w, h) => {
      c.fillStyle = '#07131e';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 2.5;
      c.beginPath();
      for (let x = 12; x <= 244; x += 8) {
        const y = 78 + Math.sin(x * 0.06) * 20;
        if (x === 12) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
      c.fillStyle = '#e0f2fe';
      c.font = 'bold 15px monospace';
      c.fillText('GRID LOAD // 380V', 14, 24);
      for (let i = 0; i < 8; i++) {
        const bh = 16 + ((i * 13) % 28);
        c.fillStyle = i < 6 ? '#38bdf8' : '#f59e0b';
        c.fillRect(16 + i * 28, h - 14 - bh, 18, bh);
      }
    });

    const scrB = makeCanvasTex(THREE, 256, 160, (c, w, h) => {
      c.fillStyle = '#07131e';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#4ade80';
      c.lineWidth = 2.5;
      c.beginPath();
      for (let x = 12; x <= 244; x += 8) {
        const y = 82 + Math.cos(x * 0.07) * 18;
        if (x === 12) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
      c.fillStyle = '#dcfce7';
      c.font = 'bold 15px monospace';
      c.fillText('BATTERY SOC // 96%', 14, 24);
      for (let i = 0; i < 8; i++) {
        const bh = 18 + ((i * 19) % 26);
        c.fillStyle = '#4ade80';
        c.fillRect(16 + i * 28, h - 14 - bh, 18, bh);
      }
    });

    elev3d.powerTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.14 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.10 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.86, metalness: 0.18 }),
      grateMat: new THREE.MeshStandardMaterial({ map: grateTex, roughness: 0.58, metalness: 0.55 }),
      genBody: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.50, metalness: 0.45 }),
      genAccent: new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.46, metalness: 0.35 }),
      genAccentBlue: new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.46, metalness: 0.35 }),
      fuelTank: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.48, metalness: 0.35 }),
      coolantTank: new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.42, metalness: 0.30 }),
      transBody: new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.56, metalness: 0.58 }),
      ceramic: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.08 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.85 }),
      aluminum: new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.30, metalness: 0.82 }),
      cabinetBody: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.50, metalness: 0.50 }),
      cabinetDoor: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.42 }),
      breakerRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.25 }),
      cableRed: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55, metalness: 0.10 }),
      cableOrange: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, metalness: 0.10 }),
      cableBlue: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.55, metalness: 0.10 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92, metalness: 0.05 }),
      ledGreen: new THREE.MeshStandardMaterial({
        color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: calEmissive(0.85), roughness: 0.25,
      }),
      coolantLevel: new THREE.MeshStandardMaterial({
        color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: calEmissive(0.62), transparent: true, opacity: 0.85,
      }),
      stripMat: new THREE.MeshStandardMaterial({
        color: 0xf8fafc, emissive: 0xdbeafe, emissiveIntensity: calEmissive(0.80), roughness: 0.2,
      }),
      scrMatA: new THREE.MeshStandardMaterial({
        map: scrA, emissiveMap: scrA, emissive: 0x0ea5e9, emissiveIntensity: calEmissive(0.70), roughness: 0.28,
      }),
      scrMatB: new THREE.MeshStandardMaterial({
        map: scrB, emissiveMap: scrB, emissive: 0x22c55e, emissiveIntensity: calEmissive(0.70), roughness: 0.28,
      }),
      am,
    };
    return elev3d.powerTex;
  }

  function buildRoomPower3D(room, w, h, d) {
    const pt = getPowerPack3D();
    const am = pt.am;
    const g = new THREE.Group();

    const cells = Math.max(1, Math.min(3, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.75);
    const outerW = innerW + 0.50;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;

    const root = new THREE.Group();
    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'center', innerW, outerW, floorMat: pt.floorMat, ceilMat: pt.ceilMat,
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, ROOM_SPEC.wallThick), pt.wallMat);
    backWall.position.set(0, clearH * 0.5, -depth * 0.5 - ROOM_SPEC.wallThick * 0.5);
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -innerW * 0.5 - ROOM_SPEC.wallThick * 0.5,
      wallMat: pt.wallMat,
      zOrigin: -depth * 0.5,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW * 0.5 + ROOM_SPEC.wallThick * 0.5,
      wallMat: pt.wallMat,
      zOrigin: -depth * 0.5,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    const equip = new THREE.Group();
    equip.position.set(-innerW * 0.5, 0, -depth * 0.5);
    root.add(equip);

    const mkBox = (bw, bh, bd, mat, x, y, z) => {
      const m = new THREE.Mesh(getSharedBoxGeo(THREE, elev3d, bw, bh, bd), mat);
      m.position.set(x, y, z);
      m.castShadow = bw >= 0.35 || bh >= 0.6;
      m.receiveShadow = true;
      return m;
    };
    const mkCyl = (rt, rb, ch, seg, mat, x, y, z) => {
      const m = new THREE.Mesh(getSharedCylGeo(THREE, elev3d, rt, rb, ch, seg), mat);
      m.position.set(x, y, z);
      m.castShadow = rt >= 0.12 || ch >= 0.5;
      m.receiveShadow = true;
      return m;
    };

    function buildGenerator(opts) {
      const {
        bodyW = 1.50, bodyH = 1.15, bodyD = 0.90,
        centerX, centerZ,
        exhaustCenter,
        fuelTankSize, fuelTankCenter,
        hasCoolantTank = false,
        useBlueAccent = false,
        finCount = 6,
      } = opts;
      const gg = new THREE.Group();
      gg.add(mkBox(bodyW + 0.12, 0.10, bodyD + 0.12, am.darkSteel, centerX, 0.05, centerZ));
      const motorCore = new THREE.Group();
      gg.add(motorCore);
      motorCore.add(mkBox(bodyW, bodyH - 0.14, bodyD, pt.genBody, centerX, 0.10 + (bodyH - 0.14) * 0.5, centerZ));
      motorCore.add(mkBox(bodyW * 0.92, 0.08, bodyD * 0.92, useBlueAccent ? pt.genAccentBlue : pt.genAccent, centerX, bodyH, centerZ));
      for (let i = 0; i < finCount; i++) {
        const fx = centerX - bodyW * 0.36 + (i / Math.max(1, finCount - 1)) * (bodyW * 0.72);
        motorCore.add(mkBox(0.03, bodyH * 0.62, bodyD + 0.05, am.midSteel, fx, bodyH * 0.52, centerZ));
      }
      // Flywheel & indicator lamp
      const wheel = mkCyl(0.24, 0.24, 0.12, 16, am.chrome, centerX + bodyW * 0.5 + 0.04, bodyH * 0.52, centerZ);
      wheel.rotation.z = Math.PI / 2;
      motorCore.add(wheel);
      motorCore.add(mkBox(0.09, 0.09, 0.09, pt.ledGreen, centerX - bodyW * 0.38, bodyH + 0.05, centerZ + bodyD * 0.38));

      // Red auxiliary fuel tank + copper line
      gg.add(mkBox(fuelTankSize.w, fuelTankSize.h, fuelTankSize.d, pt.fuelTank, fuelTankCenter.x, fuelTankCenter.y, fuelTankCenter.z));
      const pipeLen = Math.max(0.12, (centerX - bodyW * 0.5) - (fuelTankCenter.x + fuelTankSize.w * 0.5) + 0.08);
      const pipeX = ((centerX - bodyW * 0.5) + (fuelTankCenter.x + fuelTankSize.w * 0.5)) * 0.5;
      const fp = mkCyl(0.018, 0.018, pipeLen, 8, pt.copper, pipeX, fuelTankCenter.y + 0.12, fuelTankCenter.z);
      fp.rotation.z = Math.PI / 2;
      gg.add(fp);

      if (hasCoolantTank) {
        const ch = 0.88, cd = 0.42;
        gg.add(mkBox(0.36, ch, cd, pt.coolantTank, fuelTankCenter.x - 0.40, ch * 0.5, fuelTankCenter.z));
        gg.add(mkBox(0.06, 0.64, 0.02, pt.coolantLevel, fuelTankCenter.x - 0.40, ch * 0.52, fuelTankCenter.z + cd * 0.5 + 0.01));
      }

      const exH = clearH - bodyH;
      gg.add(mkCyl(0.065, 0.065, exH, 12, am.midSteel, exhaustCenter.x, bodyH + exH * 0.5, exhaustCenter.z));
      gg.add(mkCyl(0.095, 0.095, 0.44, 12, am.darkSteel, exhaustCenter.x, bodyH + exH * 0.45, exhaustCenter.z));
      gg.add(mkCyl(0.13, 0.13, 0.05, 14, am.chrome, exhaustCenter.x, clearH - 0.025, exhaustCenter.z));
      elev3d.animRefs.push({ type: 'bob', mesh: motorCore, baseY: 0, amp: 0.0022, phase: centerX });
      return gg;
    }

    function buildTransformer(opts) {
      const { boxW = 0.90, boxH = 1.10, boxD = 0.65, centerX, centerZ, railW = 1.00, railH = 0.95, railZ = 0.95, connectToCeiling = false, trayY = 2.52 } = opts;
      const tg = new THREE.Group();
      tg.add(mkBox(boxW + 0.06, 0.08, boxD + 0.06, am.darkSteel, centerX, 0.04, centerZ));
      tg.add(mkBox(boxW, boxH - 0.14, boxD * 0.88, pt.transBody, centerX, 0.08 + (boxH - 0.14) * 0.5, centerZ));
      tg.add(mkBox(boxW + 0.04, 0.06, boxD, am.darkSteel, centerX, boxH - 0.03, centerZ));
      const radCount = Math.max(5, Math.round(boxW / 0.14));
      for (let i = 0; i < radCount; i++) {
        const rx = centerX - boxW * 0.40 + (i / (radCount - 1)) * (boxW * 0.80);
        tg.add(mkBox(0.024, boxH * 0.72, 0.075, am.midSteel, rx, boxH * 0.50, centerZ + boxD * 0.45));
      }
      const targetTopY = connectToCeiling ? clearH : trayY;
      const cableCols = [pt.cableRed, pt.cableOrange, pt.cableBlue];
      [-boxW * 0.278, 0, boxW * 0.278].forEach((ox, idx) => {
        const ix = centerX + ox;
        tg.add(mkCyl(0.062, 0.068, 0.05, 10, am.darkSteel, ix, boxH + 0.025, centerZ));
        for (let r = 0; r < 3; r++) {
          tg.add(mkCyl(0.054 - r * 0.004, 0.044, 0.052, 12, pt.ceramic, ix, boxH + 0.07 + r * 0.052, centerZ));
        }
        const capY = boxH + 0.23;
        const riserH = Math.max(0.1, targetTopY - capY);
        tg.add(mkCyl(0.020, 0.020, riserH, 8, connectToCeiling ? pt.aluminum : pt.copper, ix, capY + riserH * 0.5, centerZ));
        tg.add(mkCyl(0.030, 0.030, 0.06, 8, cableCols[idx], ix, targetTopY - 0.14, centerZ));
      });
      [centerX - railW * 0.5, centerX + railW * 0.5].forEach((px) => {
        tg.add(mkCyl(0.024, 0.024, railH, 8, am.safetyYellow, px, railH * 0.5, railZ));
      });
      [railH - 0.04, railH * 0.50].forEach((ry) => {
        const bar = mkCyl(0.020, 0.020, railW, 8, am.safetyYellow, centerX, ry, railZ);
        bar.rotation.z = Math.PI / 2;
        tg.add(bar);
      });
      return tg;
    }

    function buildBatteryRack(opts) {
      const { w: rw = 0.60, h: rh = 2.00, d: rd = 0.55, centerX, centerZ, ledCount = 6, busbarSpan = 0, busbarOffsetX = 0 } = opts;
      const bg = new THREE.Group();
      bg.add(mkBox(rw + 0.02, 0.08, rd + 0.02, am.darkSteel, centerX, 0.04, centerZ));
      bg.add(mkBox(rw, rh - 0.08, rd, pt.cabinetBody, centerX, 0.08 + (rh - 0.08) * 0.5, centerZ));
      bg.add(mkBox(rw * 0.90, rh * 0.90, 0.024, pt.cabinetDoor, centerX, rh * 0.51, centerZ + rd * 0.5 + 0.002));
      const ledZ = centerZ + rd * 0.5 + 0.02;
      bg.add(mkBox(0.14, ledCount * 0.085 + 0.04, 0.012, pt.rubber, centerX, rh * 0.52 + ((ledCount - 1) * 0.085) * 0.5, ledZ - 0.006));
      for (let i = 0; i < ledCount; i++) {
        bg.add(mkBox(0.10, 0.045, 0.014, pt.ledGreen, centerX, rh * 0.52 + i * 0.085, ledZ));
      }
      const fanPivot = new THREE.Group();
      fanPivot.position.set(centerX, rh + 0.01, centerZ);
      for (let b = 0; b < 4; b++) {
        const blade = mkBox(Math.min(rw, rd) * 0.46, 0.008, 0.042, am.chrome, 0, 0.016, 0);
        blade.rotation.y = (b * Math.PI) / 4;
        fanPivot.add(blade);
      }
      bg.add(fanPivot);
      elev3d.animRefs.push({ type: 'spinY', mesh: fanPivot, spd: 5.5 });
      if (busbarSpan > 0) {
        bg.add(mkBox(busbarSpan, 0.045, 0.09, pt.copper, centerX + busbarOffsetX, rh + 0.16, centerZ));
      }
      return bg;
    }

    function buildBreakerPanel(opts) {
      const { size, center, facing = 'right' } = opts;
      const bg = new THREE.Group();
      bg.add(mkBox(size.w, size.h, size.d, am.darkSteel, center.x, center.y, center.z));
      const sx = facing === 'right' ? center.x + size.w * 0.5 + 0.02 : center.x;
      const sz = facing === 'right' ? center.z : center.z + size.d * 0.5 + 0.02;
      bg.add(mkBox(0.03, 0.12, 0.03, pt.breakerRed, sx, center.y, sz));
      bg.add(mkBox(0.024, 0.024, 0.024, pt.ledGreen, sx, center.y + size.h * 0.34, sz));
      const condH = center.y - size.h * 0.5;
      bg.add(mkCyl(0.026, 0.026, condH, 8, am.midSteel, center.x, condH * 0.5, center.z));
      return bg;
    }

    function buildCableTray(opts) {
      const { length, height = 0.12, depth: td = 0.36, centerX, centerY = 2.52, centerZ = 0.32 } = opts;
      const cg = new THREE.Group();
      const count = Math.max(2, Math.floor(length / 1.1));
      for (let i = 0; i <= count; i++) {
        const rx = (centerX - length * 0.5) + 0.18 + (i / count) * (length - 0.36);
        cg.add(mkBox(0.03, 0.024, td, am.midSteel, rx, centerY - height * 0.5, centerZ));
      }
      [{ z: centerZ - 0.10, m: pt.cableRed }, { z: centerZ, m: pt.cableOrange }, { z: centerZ + 0.10, m: pt.cableBlue }].forEach((c) => {
        const cab = mkCyl(0.028, 0.028, length, 8, c.m, centerX, centerY + 0.025, c.z);
        cab.rotation.z = Math.PI / 2;
        cg.add(cab);
      });
      return cg;
    }

    function buildConsole(opts) {
      const { x, z, width, lShape = false } = opts;
      const cg = new THREE.Group();
      const dh = 0.78;
      cg.add(mkBox(width, dh, 0.66, am.darkSteel, x, dh * 0.5, z));
      const s1 = mkBox(width * 0.42, 0.44, 0.04, pt.scrMatA, x - width * 0.23, dh + 0.36, z - 0.12);
      s1.rotation.y = 0.12;
      const s2 = mkBox(width * 0.42, 0.44, 0.04, pt.scrMatB, x + width * 0.23, dh + 0.36, z - 0.12);
      s2.rotation.y = -0.12;
      cg.add(s1, s2);
      if (lShape) {
        cg.add(mkBox(0.62, dh, 1.35, am.darkSteel, x + width * 0.5 - 0.31, dh * 0.5, z - 0.95));
      }
      return cg;
    }

    function buildStripLight(x, z, len = 1.55) {
      const lg = new THREE.Group();
      lg.add(mkBox(len, 0.06, 0.18, am.midSteel, x, clearH - 0.03, z));
      lg.add(mkBox(len * 0.92, 0.024, 0.12, pt.stripMat, x, clearH - 0.066, z));
      return lg;
    }

    if (cells === 1) {
      equip.add(buildBreakerPanel({ size: { w: 0.18, h: 0.75, d: 0.55 }, center: { x: 0.09, y: 1.50, z: 1.35 }, facing: 'right' }));
      equip.add(buildGenerator({
        bodyW: 1.50, bodyH: 1.15, bodyD: 0.90, centerX: 1.55, centerZ: 0.50,
        exhaustCenter: { x: 1.85, z: 0.35 },
        fuelTankSize: { w: 0.35, h: 0.70, d: 0.65 }, fuelTankCenter: { x: 0.62, y: 0.35, z: 0.45 },
      }));
      equip.add(buildTransformer({ centerX: 2.80, centerZ: 0.375 }));
      equip.add(buildBatteryRack({ w: 0.60, h: 2.00, d: 0.55, centerX: 3.65, centerZ: 0.325, ledCount: 6 }));
      equip.add(buildCableTray({ length: 4.00, centerX: 2.00 }));
      equip.add(buildStripLight(2.00, 1.85, 1.40));
    } else if (cells === 2) {
      equip.add(buildBreakerPanel({ size: { w: 0.20, h: 0.90, d: 0.68 }, center: { x: 0.10, y: 1.50, z: 1.35 }, facing: 'right' }));
      equip.add(buildGenerator({
        bodyW: 1.82, bodyH: 1.32, bodyD: 0.90, centerX: 1.80, centerZ: 0.50,
        exhaustCenter: { x: 2.25, z: 0.32 },
        fuelTankSize: { w: 0.36, h: 0.78, d: 0.68 }, fuelTankCenter: { x: 0.72, y: 0.39, z: 0.45 },
        hasCoolantTank: true, useBlueAccent: true, finCount: 8,
      }));
      equip.add(buildTransformer({ boxW: 0.98, boxH: 1.24, boxD: 0.68, centerX: 3.38, centerZ: 0.39, railW: 1.08 }));
      const grate = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.20), pt.grateMat);
      grate.rotation.x = -Math.PI / 2; grate.position.set(4.125, 0.008, 1.85);
      equip.add(grate);
      for (let i = 0; i < 4; i++) {
        equip.add(buildBatteryRack({
          w: 0.72, h: 2.15, d: 0.55, centerX: 4.92 + i * 0.86, centerZ: 0.325,
          ledCount: 7, busbarSpan: i < 3 ? 0.90 : 0.72, busbarOffsetX: i < 3 ? 0.43 : 0,
        }));
      }
      equip.add(buildConsole({ x: 6.95, z: 2.48, width: 1.65 }));
      equip.add(buildCableTray({ length: 8.25, height: 0.14, depth: 0.38, centerX: 4.125 }));
      equip.add(buildStripLight(2.00, 1.85, 1.60), buildStripLight(6.25, 1.85, 1.60));
    } else {
      [0.62, 1.14, 1.62].forEach((bz) => {
        equip.add(buildBreakerPanel({ size: { w: 0.18, h: 0.85, d: 0.44 }, center: { x: 0.09, y: 1.50, z: bz }, facing: 'right' }));
      });
      equip.add(buildTransformer({ boxW: 1.15, boxH: 1.38, boxD: 0.72, centerX: 1.25, centerZ: 0.41, railW: 1.24, railZ: 1.02, connectToCeiling: true }));
      equip.add(buildTransformer({ boxW: 1.15, boxH: 1.38, boxD: 0.72, centerX: 2.95, centerZ: 0.41, railW: 1.24, railZ: 1.02, connectToCeiling: true }));
      for (let i = 0; i < 6; i++) {
        equip.add(buildBatteryRack({
          w: 0.60, h: 2.40, d: 0.55, centerX: 4.65 + i * 0.69, centerZ: 0.325,
          ledCount: 8, busbarSpan: i < 5 ? 0.73 : 0.60, busbarOffsetX: i < 5 ? 0.345 : 0,
        }));
      }
      const trench = new THREE.Mesh(new THREE.PlaneGeometry(3.40, 0.85), pt.grateMat);
      trench.rotation.x = -Math.PI / 2; trench.position.set(6.375, 0.008, 1.38);
      equip.add(trench);
      equip.add(buildGenerator({
        bodyW: 1.48, bodyH: 1.18, bodyD: 0.86, centerX: 10.00, centerZ: 0.48,
        exhaustCenter: { x: 10.35, z: 0.34 },
        fuelTankSize: { w: 0.34, h: 0.68, d: 0.62 }, fuelTankCenter: { x: 9.08, y: 0.34, z: 0.44 },
      }));
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          equip.add(buildBreakerPanel({ size: { w: 0.38, h: 0.56, d: 0.18 }, center: { x: 11.20 + c * 0.52, y: 1.25 + r * 0.68, z: 0.14 }, facing: 'front' }));
        }
      }
      equip.add(buildConsole({ x: 11.45, z: 2.52, width: 1.85, lShape: true }));
      equip.add(buildCableTray({ length: 12.75, height: 0.14, depth: 0.40, centerX: 6.375 }));
      equip.add(buildStripLight(2.00, 1.90, 1.60), buildStripLight(5.40, 1.55, 1.60), buildStripLight(7.35, 1.55, 1.60), buildStripLight(10.75, 1.90, 1.60));
    }

    const pLight = new THREE.PointLight(0xdce8f8, 0.78, 8.5 + (cells - 1) * 3.5);
    pLight.position.set(0, clearH - 0.5, 0.2);
    root.add(pLight);

    mountRoomModel3D(THREE, g, root, {
      originMode: 'center', modelInnerW: innerW, modelOuterW: outerW, gameW: w, gameH: h, gameD: d,
    });
    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  // ==================== 3. WATER TREATMENT (水务处理室) ====================
  function getWaterPack3D() {
    if (elev3d.waterTex) return elev3d.waterTex;
    const am = getSharedAdapterMats(THREE, elev3d);

    const wallTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#a4b9c8';
      c.fillRect(0, 0, w, h * 0.58);
      c.fillStyle = '#1e465c';
      c.fillRect(0, h * 0.58, w, h * 0.37);
      c.fillStyle = '#0f2736';
      c.fillRect(0, h * 0.95, w, h * 0.05);
      c.fillStyle = '#22d3ee';
      c.fillRect(0, h * 0.56, w, h * 0.03);
      c.strokeStyle = 'rgba(8,28,42,0.34)';
      c.lineWidth = 3;
      for (let x = 0; x <= w; x += 256) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
      }
    }, { repeatX: 2.4, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#314b5e';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#213545';
      c.fillRect(0, 0, w, 128);
      c.fillStyle = '#3f5a6e';
      c.fillRect(0, 252, w, 120);
      c.strokeStyle = 'rgba(6,24,38,0.42)';
      c.lineWidth = 2;
      for (let i = 0; i <= w; i += 64) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke();
      }
      c.fillStyle = '#22d3ee';
      c.fillRect(0, 126, w, 4);
      c.fillRect(0, 252, w, 4);
      c.fillRect(0, 368, w, 4);
    }, { repeatX: 2, repeatY: 1 });

    const scrA = makeCanvasTex(THREE, 256, 160, (c, w, h) => {
      c.fillStyle = '#061522';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#22d3ee';
      c.font = 'bold 16px monospace';
      c.fillText('RO MEMBRANE // OK', 14, 26);
      c.strokeStyle = '#22d3ee';
      c.lineWidth = 2.5;
      c.beginPath();
      for (let x = 12; x <= 244; x += 8) {
        const y = 78 + Math.sin(x * 0.06) * 16;
        if (x === 12) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
      for (let i = 0; i < 8; i++) {
        const bh = 18 + ((i * 17) % 28);
        c.fillStyle = '#34d399';
        c.fillRect(16 + i * 28, h - 14 - bh, 18, bh);
      }
    });

    elev3d.waterTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.14 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.10 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x1e3244, roughness: 0.86, metalness: 0.18 }),
      grateMat: elev3d.powerTex ? elev3d.powerTex.grateMat : getPowerPack3D().grateMat,
      stainless: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.78 }),
      stainlessDark: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.68 }),
      castIron: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62, metalness: 0.52 }),
      tankShell: new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.36, metalness: 0.45 }),
      pumpBlue: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.44, metalness: 0.38 }),
      filterGlass: new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.12, metalness: 0.08, transparent: true, opacity: 0.34, depthWrite: false }),
      filterCore: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.12 }),
      valveRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.22 }),
      drumBlue: new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.42, metalness: 0.10 }),
      pipeRaw: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.62 }),
      pipeClean: new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.35, metalness: 0.35 }),
      pipeEco: new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.38, metalness: 0.28 }),
      waterLevelMat: new THREE.MeshStandardMaterial({
        color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: calEmissive(0.68), transparent: true, opacity: 0.88,
      }),
      algaeMat: new THREE.MeshStandardMaterial({
        color: 0x34d399, emissive: 0x10b981, emissiveIntensity: calEmissive(0.65), transparent: true, opacity: 0.72,
      }),
      uvRingMat: new THREE.MeshStandardMaterial({
        color: 0x818cf8, emissive: 0x6366f1, emissiveIntensity: calEmissive(0.72), roughness: 0.2,
      }),
      bubbleMat: new THREE.MeshStandardMaterial({
        color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: calEmissive(0.65), transparent: true, opacity: 0.88,
      }),
      stripMat: new THREE.MeshStandardMaterial({
        color: 0xf0f9ff, emissive: 0xbae6fd, emissiveIntensity: calEmissive(0.80), roughness: 0.2,
      }),
      scrMat: new THREE.MeshStandardMaterial({
        map: scrA, emissiveMap: scrA, emissive: 0x0ea5e9, emissiveIntensity: calEmissive(0.68), roughness: 0.28,
      }),
      am,
    };
    return elev3d.waterTex;
  }

  function buildRoomWater3D(room, w, h, d) {
    const wt = getWaterPack3D();
    const am = wt.am;
    const g = new THREE.Group();

    const cells = Math.max(1, Math.min(3, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.75);
    const outerW = innerW + 0.50;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;

    const root = new THREE.Group();
    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'center', innerW, outerW, floorMat: wt.floorMat, ceilMat: wt.ceilMat,
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, ROOM_SPEC.wallThick), wt.wallMat);
    backWall.position.set(0, clearH * 0.5, -depth * 0.5 - ROOM_SPEC.wallThick * 0.5);
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -innerW * 0.5 - ROOM_SPEC.wallThick * 0.5,
      wallMat: wt.wallMat,
      zOrigin: -depth * 0.5,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW * 0.5 + ROOM_SPEC.wallThick * 0.5,
      wallMat: wt.wallMat,
      zOrigin: -depth * 0.5,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    const equip = new THREE.Group();
    equip.position.set(-innerW * 0.5, 0, -depth * 0.5);
    root.add(equip);

    const mkBox = (bw, bh, bd, mat, x, y, z) => {
      const m = new THREE.Mesh(getSharedBoxGeo(THREE, elev3d, bw, bh, bd), mat);
      m.position.set(x, y, z);
      m.castShadow = bw >= 0.35 || bh >= 0.6;
      m.receiveShadow = true;
      return m;
    };
    const mkCyl = (rt, rb, ch, seg, mat, x, y, z) => {
      const m = new THREE.Mesh(getSharedCylGeo(THREE, elev3d, rt, rb, ch, seg), mat);
      m.position.set(x, y, z);
      m.castShadow = rt >= 0.12 || ch >= 0.5;
      m.receiveShadow = true;
      return m;
    };

    function buildWaterTank(opts) {
      const { radius = 0.30, height = 1.55, centerX, centerZ, horizontal = false, length = 1.65 } = opts;
      const tg = new THREE.Group();
      if (!horizontal) {
        tg.add(mkCyl(radius * 1.04, radius * 1.08, 0.08, 18, wt.castIron, centerX, 0.04, centerZ));
        tg.add(mkCyl(radius, radius, height - 0.14, 20, wt.tankShell, centerX, 0.08 + (height - 0.14) * 0.5, centerZ));
        tg.add(mkCyl(radius * 0.94, radius, 0.08, 20, wt.stainless, centerX, height - 0.04, centerZ));
        tg.add(mkCyl(radius * 0.36, radius * 0.36, 0.06, 12, wt.stainlessDark, centerX, height + 0.03, centerZ));
        [0.32, 0.65, 0.98].forEach((rr) => {
          if (rr * height < height - 0.12) {
            tg.add(mkCyl(radius + 0.015, radius + 0.015, 0.042, 18, wt.stainlessDark, centerX, rr * height, centerZ));
          }
        });
        const winH = height * 0.64;
        const winZ = centerZ + radius + 0.008;
        tg.add(mkBox(0.14, winH + 0.04, 0.024, wt.castIron, centerX, 0.20 + winH * 0.5, winZ - 0.008));
        tg.add(mkBox(0.09, winH * 0.78, 0.018, wt.waterLevelMat, centerX, 0.20 + winH * 0.39, winZ + 0.006));
      } else {
        const cy = radius + 0.20;
        [-length * 0.32, length * 0.32].forEach((ox) => {
          tg.add(mkBox(0.12, 0.24, radius * 1.4, wt.castIron, centerX + ox, 0.12, centerZ));
        });
        const body = mkCyl(radius, radius, length - 0.18, 20, wt.tankShell, centerX, cy, centerZ);
        body.rotation.z = Math.PI / 2;
        tg.add(body);
        tg.add(mkBox(length * 0.60, 0.12, 0.024, wt.waterLevelMat, centerX, cy, centerZ + radius + 0.01));
      }
      return tg;
    }

    function buildWaterPump(centerX, centerZ, sc = 1.0) {
      const pg = new THREE.Group();
      pg.position.set(centerX, 0, centerZ);
      pg.scale.setScalar(sc);
      pg.add(mkBox(0.62, 0.09, 0.40, wt.castIron, 0, 0.045, 0));
      const mot = mkCyl(0.135, 0.135, 0.34, 14, wt.pumpBlue, -0.10, 0.22, 0);
      mot.rotation.z = Math.PI / 2;
      const volute = mkCyl(0.155, 0.155, 0.13, 14, wt.stainless, 0.15, 0.22, 0);
      volute.rotation.x = Math.PI / 2;
      pg.add(mot, volute);
      pg.add(mkCyl(0.036, 0.036, 0.36, 10, wt.pipeClean, 0.22, 0.38, -0.02));
      return pg;
    }

    function buildFilterColumn(radius, height, centerX, centerZ) {
      const fg = new THREE.Group();
      fg.add(mkCyl(radius * 1.15, radius * 1.22, 0.10, 16, wt.stainlessDark, centerX, 0.05, centerZ));
      fg.add(mkCyl(radius * 1.12, radius * 1.12, 0.05, 16, wt.stainless, centerX, height - 0.025, centerZ));
      fg.add(mkCyl(radius * 0.46, radius * 0.46, height - 0.28, 12, wt.filterCore, centerX, height * 0.50, centerZ));
      fg.add(mkCyl(radius, radius, height - 0.18, 18, wt.filterGlass, centerX, 0.12 + (height - 0.18) * 0.5, centerZ));
      const riserH = Math.max(0.1, 2.52 - height);
      fg.add(mkCyl(0.030, 0.030, riserH, 8, wt.pipeClean, centerX, height + riserH * 0.5, centerZ));
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), wt.bubbleMat);
        b.position.set(centerX + Math.cos(ang) * radius * 0.72, 0.24, centerZ + Math.sin(ang) * radius * 0.72);
        fg.add(b);
        elev3d.animRefs.push({ type: 'bubble', mesh: b, minY: 0.22, maxY: height - 0.18, spd: 0.30 + (i % 3) * 0.08, phase: i * 0.19 });
      }
      return fg;
    }

    function buildBioPurifier(radius, height, centerX, centerZ) {
      const bg = new THREE.Group();
      bg.add(mkCyl(radius * 1.12, radius * 1.18, 0.14, 18, wt.stainlessDark, centerX, 0.07, centerZ));
      bg.add(mkCyl(radius * 1.08, radius * 1.08, 0.10, 18, wt.stainless, centerX, height - 0.05, centerZ));
      bg.add(mkCyl(radius * 0.60, radius * 0.60, height - 0.34, 16, wt.algaeMat, centerX, height * 0.50, centerZ));
      bg.add(mkCyl(radius, radius, height - 0.24, 18, wt.filterGlass, centerX, height * 0.50, centerZ));
      const botRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.96, 0.024, 8, 22), wt.uvRingMat);
      botRing.rotation.x = Math.PI / 2; botRing.position.set(centerX, 0.19, centerZ);
      const topRing = botRing.clone(); topRing.position.y = height - 0.14;
      bg.add(botRing, topRing);
      bg.add(mkCyl(0.038, 0.038, Math.max(0.08, 2.52 - height), 10, wt.pipeEco, centerX, height + (2.52 - height) * 0.5, centerZ));
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.020, 6, 6), wt.bubbleMat);
        b.position.set(centerX + Math.cos(ang) * radius * 0.78, 0.28, centerZ + Math.sin(ang) * radius * 0.78);
        bg.add(b);
        elev3d.animRefs.push({ type: 'bubble', mesh: b, minY: 0.24, maxY: height - 0.24, spd: 0.35 + (i % 3) * 0.07, phase: i * 0.16 });
      }
      return bg;
    }

    function buildValvePanel(size, center, facing = 'right') {
      const vg = new THREE.Group();
      vg.add(mkBox(size.w, size.h, size.d, wt.stainlessDark, center.x, center.y, center.z));
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.018, 8, 16), wt.valveRed);
      if (facing === 'right') {
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(center.x + size.w * 0.5 + 0.04, center.y - 0.02, center.z + size.d * 0.22);
      } else {
        wheel.position.set(center.x, center.y - 0.08, center.z + size.d * 0.5 + 0.04);
      }
      vg.add(wheel);
      const condH = center.y - size.h * 0.5;
      vg.add(mkCyl(0.026, 0.026, condH, 8, wt.stainless, center.x, condH * 0.5, center.z));
      return vg;
    }

    function buildPipeRack(length, centerX, heavy = false) {
      const rg = new THREE.Group();
      const centerY = 2.52, centerZ = 0.32;
      const count = Math.max(2, Math.floor(length / 1.1));
      for (let i = 0; i <= count; i++) {
        const rx = (centerX - length * 0.5) + 0.16 + (i / count) * (length - 0.32);
        rg.add(mkBox(0.032, 0.024, 0.36, wt.stainlessDark, rx, centerY - 0.05, centerZ));
      }
      const r = heavy ? 0.040 : 0.032;
      [{ z: centerZ - 0.11, m: wt.pipeRaw }, { z: centerZ, m: wt.pipeClean }, { z: centerZ + 0.11, m: wt.pipeEco }].forEach((p) => {
        const pipe = mkCyl(r, r, length, 10, p.m, centerX, centerY + 0.015, p.z);
        pipe.rotation.z = Math.PI / 2;
        rg.add(pipe);
      });
      return rg;
    }

    function buildWaterConsole(x, z, width, lShape = false) {
      const cg = new THREE.Group();
      cg.add(mkBox(width, 0.78, 0.66, wt.castIron, x, 0.39, z));
      const s1 = mkBox(width * 0.42, 0.44, 0.04, wt.scrMat, x - width * 0.23, 1.14, z - 0.12);
      s1.rotation.y = 0.12;
      const s2 = mkBox(width * 0.42, 0.44, 0.04, wt.scrMat, x + width * 0.23, 1.14, z - 0.12);
      s2.rotation.y = -0.12;
      cg.add(s1, s2);
      if (lShape) cg.add(mkBox(0.62, 0.78, 1.35, wt.castIron, x + width * 0.5 - 0.31, 0.39, z - 0.95));
      return cg;
    }

    function buildStripLight(x, z, len = 1.55) {
      const lg = new THREE.Group();
      lg.add(mkBox(len, 0.06, 0.18, wt.stainlessDark, x, clearH - 0.03, z));
      lg.add(mkBox(len * 0.92, 0.024, 0.12, wt.stripMat, x, clearH - 0.066, z));
      return lg;
    }

    if (cells === 1) {
      equip.add(buildValvePanel({ w: 0.18, h: 0.72, d: 0.52 }, { x: 0.09, y: 1.50, z: 1.35 }, 'right'));
      equip.add(buildWaterTank({ radius: 0.30, height: 1.55, centerX: 0.85, centerZ: 0.35 }));
      equip.add(buildWaterTank({ radius: 0.30, height: 1.55, centerX: 1.60, centerZ: 0.35 }));
      equip.add(buildWaterPump(2.38, 0.42, 0.92));
      equip.add(buildFilterColumn(0.18, 1.35, 2.86, 0.32));
      equip.add(mkBox(0.68, 0.04, 0.42, wt.stainless, 3.55, 0.825, 0.275));
      equip.add(mkBox(0.68, 0.04, 0.42, wt.stainless, 3.55, 0.42, 0.275));
      [3.40, 3.70].forEach((dx) => equip.add(mkCyl(0.11, 0.11, 0.34, 12, wt.drumBlue, dx, 0.17, 0.275)));
      equip.add(buildPipeRack(4.00, 2.00, false));
      equip.add(buildStripLight(2.00, 1.85, 1.40));
    } else if (cells === 2) {
      equip.add(buildValvePanel({ w: 0.18, h: 0.72, d: 0.52 }, { x: 0.09, y: 1.50, z: 1.35 }, 'right'));
      equip.add(buildWaterTank({ horizontal: true, radius: 0.42, length: 1.75, centerX: 1.52, centerZ: 0.48 }));
      equip.add(buildWaterPump(2.95, 0.42, 0.95), buildWaterPump(3.55, 0.42, 0.95));
      const grate = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.15), wt.grateMat);
      grate.rotation.x = -Math.PI / 2; grate.position.set(4.125, 0.008, 1.85);
      equip.add(grate);
      for (let i = 0; i < 4; i++) {
        equip.add(buildFilterColumn(0.22, 1.85, 4.95 + i * 0.85, 0.34));
      }
      equip.add(buildWaterConsole(6.95, 2.48, 1.65, false));
      equip.add(buildPipeRack(8.25, 4.125, true));
      equip.add(buildStripLight(2.00, 1.85, 1.60), buildStripLight(6.25, 1.85, 1.60));
    } else {
      [0.62, 1.14, 1.62].forEach((vz) => {
        equip.add(buildValvePanel({ w: 0.18, h: 0.78, d: 0.44 }, { x: 0.09, y: 1.50, z: vz }, 'right'));
      });
      equip.add(buildWaterTank({ radius: 0.48, height: 2.10, centerX: 1.25, centerZ: 0.53 }));
      equip.add(buildWaterTank({ radius: 0.48, height: 2.10, centerX: 2.85, centerZ: 0.53 }));
      for (let i = 0; i < 4; i++) {
        equip.add(buildBioPurifier(0.34, 2.35, 4.92 + i * 0.97, 0.41));
      }
      const trench = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 0.85), wt.grateMat);
      trench.rotation.x = -Math.PI / 2; trench.position.set(6.375, 0.008, 1.38);
      equip.add(trench);
      equip.add(buildWaterPump(9.45, 0.42, 0.92), buildWaterPump(10.22, 0.42, 0.92));
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          equip.add(buildValvePanel({ w: 0.38, h: 0.56, d: 0.18 }, { x: 11.20 + c * 0.52, y: 1.25 + r * 0.68, z: 0.14 }, 'front'));
        }
      }
      equip.add(buildWaterConsole(11.45, 2.52, 1.85, true));
      equip.add(buildPipeRack(12.75, 6.375, true));
      equip.add(buildStripLight(2.00, 1.90, 1.60), buildStripLight(5.40, 1.55, 1.60), buildStripLight(7.35, 1.55, 1.60), buildStripLight(10.75, 1.90, 1.60));
    }

    const pLight = new THREE.PointLight(0xcbe8f0, 0.78, 8.5 + (cells - 1) * 3.5);
    pLight.position.set(0, clearH - 0.5, 0.2);
    root.add(pLight);

    mountRoomModel3D(THREE, g, root, {
      originMode: 'center', modelInnerW: innerW, modelOuterW: outerW, gameW: w, gameH: h, gameD: d,
    });
    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  // ==================== 4. DINER (食堂) ====================
  function getDinerPack3D() {
    if (elev3d.dinerTex) return elev3d.dinerTex;
    const am = getSharedAdapterMats(THREE, elev3d);

    const wallTex = makeCanvasTex(THREE, 256, 256, (c, w, h) => {
      c.fillStyle = '#eee8dc';
      c.fillRect(0, 0, w, 148);
      c.fillStyle = '#5f7a68';
      c.fillRect(0, 148, w, 8);
      c.fillStyle = '#7e9c87';
      c.fillRect(0, 156, w, 100);
      c.strokeStyle = 'rgba(42,61,49,0.24)';
      c.lineWidth = 2;
      for (let x = 0; x <= w; x += 32) {
        c.beginPath(); c.moveTo(x, 156); c.lineTo(x, h); c.stroke();
      }
      c.fillStyle = '#475c4e';
      c.fillRect(0, 244, w, 12);
    }, { repeatX: 2.5, repeatY: 1 });

    const woodTex = makeCanvasTex(THREE, 256, 256, (c, w, h) => {
      c.fillStyle = '#d4b48c';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 6) {
        c.fillStyle = y % 12 === 0 ? 'rgba(156,114,68,0.16)' : 'rgba(245,224,196,0.12)';
        c.fillRect(0, y, w, 3);
      }
    }, { repeatX: 1, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 256, 256, (c, w, h) => {
      c.fillStyle = '#d9d2c5';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#cbc2b2';
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 4; col++) {
          if ((r + col) % 2 === 0) c.fillRect(col * 64, r * 64, 64, 64);
        }
      }
      c.strokeStyle = 'rgba(100,92,80,0.16)';
      c.lineWidth = 2;
      for (let i = 0; i <= 256; i += 64) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke();
      }
    }, { repeatX: 3, repeatY: 3 });

    const menuTex = makeCanvasTex(THREE, 512, 180, (c, w, h) => {
      c.fillStyle = '#1e2b25';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#d4b48c';
      c.lineWidth = 8;
      c.strokeRect(4, 4, w - 8, h - 8);
      c.fillStyle = '#fbbf24';
      c.font = 'bold 22px sans-serif';
      c.fillText('VAULT 42 CAFETERIA MENU', 22, 36);
      c.fillStyle = '#86a98d';
      c.fillRect(22, 46, w - 44, 3);
      [
        ['SET A // Mushroom Stew', '620 kcal', '#fde68a'],
        ['SET B // Hydroponic Salad', '380 kcal', '#86efac'],
        ['SET C // Roasted Ration Mash', '540 kcal', '#fed7aa'],
      ].forEach(([nm, kc, col], i) => {
        const y = 78 + i * 32;
        c.fillStyle = '#f1f5f9';
        c.font = 'bold 16px sans-serif';
        c.fillText(nm, 22, y);
        c.fillStyle = col;
        c.textAlign = 'right';
        c.fillText(kc, w - 22, y);
        c.textAlign = 'left';
      });
    });

    elev3d.dinerTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, metalness: 0.02 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.04 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, metalness: 0.16 }),
      stainless: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.78 }),
      stainlessDark: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.36, metalness: 0.72 }),
      steelDark: new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.52, metalness: 0.58 }),
      wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62, metalness: 0.02 }),
      woodDark: new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.68, metalness: 0.02 }),
      sage: new THREE.MeshStandardMaterial({ color: 0x6e8c78, roughness: 0.65, metalness: 0.05 }),
      ceramicWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.02 }),
      glassClear: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.12, transparent: true, opacity: 0.36, side: THREE.DoubleSide }),
      shadeMat: new THREE.MeshStandardMaterial({ color: 0x3b4d42, roughness: 0.45, metalness: 0.55, side: THREE.DoubleSide }),
      bulbMat: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: calEmissive(0.85), roughness: 0.2 }),
      flameMat: new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: calEmissive(0.72), roughness: 0.4 }),
      tempMat: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: calEmissive(0.75), roughness: 0.2 }),
      menuMat: new THREE.MeshStandardMaterial({ map: menuTex, emissive: 0xffffff, emissiveMap: menuTex, emissiveIntensity: calEmissive(0.68), roughness: 0.35 }),
      plantMat: new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: calEmissive(0.55), roughness: 0.72 }),
      growMat: new THREE.MeshStandardMaterial({ color: 0xdcfce7, emissive: 0x4ade80, emissiveIntensity: calEmissive(0.70), roughness: 0.2 }),
      jugMat: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, transparent: true, opacity: 0.65 }),
      dishMats: [0xd97706, 0x65a30d, 0xea580c, 0xca8a04].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 })),
      am,
    };
    return elev3d.dinerTex;
  }

  function buildRoomDiner3D(room, w, h, d) {
    const dt = getDinerPack3D();
    const g = new THREE.Group();

    const cells = Math.max(1, Math.min(3, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.75);
    const outerW = innerW + 0.50;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;

    const root = new THREE.Group();
    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'corner', innerW, outerW, floorMat: dt.floorMat, ceilMat: dt.ceilMat,
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, ROOM_SPEC.wallThick), dt.wallMat);
    backWall.position.set(innerW * 0.5, clearH * 0.5, -ROOM_SPEC.wallThick * 0.5);
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -ROOM_SPEC.wallThick * 0.5,
      wallMat: dt.wallMat,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW + ROOM_SPEC.wallThick * 0.5,
      wallMat: dt.wallMat,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    function buildKitchenCounter(cw = 1.48, ch = 0.88, cd = 0.66, hasHood = true) {
      const kg = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(cw, ch - 0.05, cd - 0.04), dt.stainlessDark);
      base.position.set(0, (ch - 0.05) * 0.5, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.02, 0.05, cd), dt.stainless);
      top.position.set(0, ch - 0.025, 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.02, 0.16, 0.03), dt.stainless);
      back.position.set(0, ch + 0.08, -cd * 0.5 + 0.015);
      kg.add(base, top, back);

      [-0.20, 0.20].forEach((bx, idx) => {
        const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.02, 12), dt.stainlessDark);
        burner.position.set(-cw * 0.18 + bx, ch + 0.02, 0.02);
        const flame = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 6, 14), dt.flameMat);
        flame.rotation.x = Math.PI / 2;
        flame.position.set(-cw * 0.18 + bx, ch + 0.035, 0.02);
        kg.add(burner, flame);
        if (idx === 0) {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.135, 0.19, 14), dt.stainless);
          pot.position.set(-cw * 0.18 + bx, ch + 0.13, 0.02);
          const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 14), dt.stainlessDark);
          lid.position.set(-cw * 0.18 + bx, ch + 0.23, 0.02);
          kg.add(pot, lid);
        }
      });
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.025, 0.28), dt.wood);
      board.position.set(cw * 0.24, ch + 0.0125, 0.04);
      kg.add(board);

      if (hasHood) {
        const hoodY = 1.92;
        const hood = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.04, 0.24, cd + 0.08), dt.stainless);
        hood.position.set(0, hoodY, 0.04);
        const ductH = clearH - (hoodY + 0.12);
        const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, ductH, 12), dt.stainlessDark);
        duct.position.set(0, hoodY + 0.12 + ductH * 0.5, -0.06);
        kg.add(hood, duct);
      }
      return kg;
    }

    function buildServingStation(sw = 1.24, sh = 0.90, sd = 0.62) {
      const sg = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(sw, sh - 0.06, sd - 0.04), dt.sage);
      base.position.set(0, (sh - 0.06) * 0.5, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.02, 0.06, sd + 0.04), dt.stainless);
      top.position.set(0, sh - 0.03, 0.02);
      sg.add(base, top);

      const dishCount = Math.max(3, Math.round(sw / 0.36));
      const panW = (sw - 0.18) / dishCount - 0.04;
      for (let i = 0; i < dishCount; i++) {
        const px = -sw * 0.5 + 0.09 + (i + 0.5) * ((sw - 0.18) / dishCount);
        const tray = new THREE.Mesh(new THREE.BoxGeometry(panW, 0.035, 0.34), dt.stainlessDark);
        tray.position.set(px, sh + 0.015, -0.02);
        const food = new THREE.Mesh(new THREE.BoxGeometry(panW - 0.03, 0.025, 0.28), dt.dishMats[i % dt.dishMats.length]);
        food.position.set(px, sh + 0.028, -0.02);
        sg.add(tray, food);
      }
      const frameH = 0.42;
      const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(sw - 0.04, frameH), dt.glassClear);
      glassFront.position.set(0, sh + frameH * 0.5, 0.23);
      const glassTop = new THREE.Mesh(new THREE.PlaneGeometry(sw - 0.04, 0.46), dt.glassClear);
      glassTop.rotation.x = -Math.PI / 2;
      glassTop.position.set(0, sh + frameH, 0);
      sg.add(glassFront, glassTop);
      return sg;
    }

    function buildFridgeUnit(fw = 0.72, fh = 1.88, fd = 0.62) {
      const fg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, fd), dt.stainless);
      body.position.set(0, fh * 0.5, 0);
      const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.42, 8), dt.steelDark);
      h1.position.set(-fw * 0.5 + 0.09, fh * 0.68, fd * 0.5 + 0.03);
      const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.36, 8), dt.steelDark);
      h2.position.set(-fw * 0.5 + 0.09, fh * 0.24, fd * 0.5 + 0.03);
      const header = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.14, fd + 0.01), dt.steelDark);
      header.position.set(0, fh - 0.07, 0.005);
      const temp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.012), dt.tempMat);
      temp.position.set(fw * 0.5 - 0.14, fh - 0.07, fd * 0.5 + 0.016);
      fg.add(body, h1, h2, header, temp);
      return fg;
    }

    function buildDiningTableSet(tw = 1.56, tableH = 0.75, td = 0.78) {
      const tg = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.045, td), dt.wood);
      top.position.set(0, tableH - 0.0225, 0);
      tg.add(top);
      [-tw * 0.5 + 0.12, tw * 0.5 - 0.12].forEach((lx) => {
        [-td * 0.5 + 0.09, td * 0.5 - 0.09].forEach((lz) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, tableH - 0.045, 0.045), dt.steelDark);
          leg.position.set(lx, (tableH - 0.045) * 0.5, lz);
          tg.add(leg);
        });
      });
      const benchH = 0.44, benchD = 0.30;
      [-td * 0.5 - 0.26, td * 0.5 + 0.26].forEach((bz) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.10, 0.04, benchD), dt.woodDark);
        seat.position.set(0, benchH - 0.02, bz);
        tg.add(seat);
        [-tw * 0.5 + 0.18, tw * 0.5 - 0.18].forEach((bx) => {
          const bl = new THREE.Mesh(new THREE.BoxGeometry(0.04, benchH - 0.04, benchD - 0.06), dt.steelDark);
          bl.position.set(bx, (benchH - 0.04) * 0.5, bz);
          tg.add(bl);
        });
      });
      [-0.42, 0.42].forEach((px) => {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.018, 12), dt.ceramicWhite);
        plate.position.set(px, tableH + 0.009, 0.14);
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.085, 8), dt.glassClear);
        cup.position.set(px + 0.16, tableH + 0.042, 0.10);
        tg.add(plate, cup);
      });
      return tg;
    }

    function buildMenuBoard(mw = 0.88, mh = 0.56) {
      const mg = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, 0.05), dt.steelDark);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(mw - 0.06, mh - 0.06), dt.menuMat);
      scr.position.z = 0.028;
      mg.add(frame, scr);
      return mg;
    }

    function buildPendantLamp(dropLen = 0.56) {
      const lg = new THREE.Group();
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, dropLen, 6), dt.steelDark);
      wire.position.y = -dropLen * 0.5;
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 14, 1, true), dt.shadeMat);
      shade.position.y = -dropLen - 0.06;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), dt.bulbMat);
      bulb.position.y = -dropLen - 0.11;
      lg.add(wire, shade, bulb);
      return lg;
    }

    function buildWaterDispenser() {
      const dg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.36), dt.ceramicWhite);
      body.position.y = 0.48;
      const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.38, 12), dt.jugMat);
      jug.position.y = 1.15;
      dg.add(body, jug);
      return dg;
    }

    function buildHydroponicShelf(hw = 1.40, hh = 1.98, hd = 0.46) {
      const hg = new THREE.Group();
      [-hw * 0.5 + 0.03, hw * 0.5 - 0.03].forEach((sx) => {
        [-hd * 0.5 + 0.03, hd * 0.5 - 0.03].forEach((sz) => {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, hh, 0.04), dt.stainlessDark);
          p.position.set(sx, hh * 0.5, sz);
          hg.add(p);
        });
      });
      [0.42, 0.96, 1.50].forEach((ly) => {
        const trough = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.08, hd), dt.ceramicWhite);
        trough.position.y = ly;
        hg.add(trough);
        for (let i = 0; i < 4; i++) {
          const pl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), dt.plantMat);
          pl.position.set(-hw * 0.5 + 0.22 + i * ((hw - 0.44) / 3), ly + 0.11, 0);
          hg.add(pl);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.14, 0.025, 0.05), dt.growMat);
        bar.position.y = ly + 0.38;
        hg.add(bar);
      });
      return hg;
    }

    if (cells === 1) {
      const menu = buildMenuBoard(0.84, 0.54);
      menu.rotation.y = Math.PI / 2;
      menu.position.set(0.03, 1.56, 1.25);
      const kitchen = buildKitchenCounter(1.52, 0.88, 0.66, true);
      kitchen.position.set(1.05, 0, 0.38);
      const serving = buildServingStation(1.16, 0.90, 0.58);
      serving.position.set(2.48, 0, 0.34);
      const fridge = buildFridgeUnit(0.76, 1.88, 0.64);
      fridge.position.set(3.52, 0, 0.37);
      const table = buildDiningTableSet(1.56, 0.75, 0.78);
      table.position.set(1.95, 0, 2.35);
      root.add(menu, kitchen, serving, fridge, table);
      [1.45, 2.45].forEach((lx) => {
        const lamp = buildPendantLamp(0.56);
        lamp.position.set(lx, clearH, 2.35);
        root.add(lamp);
      });
    } else if (cells === 2) {
      const menu = buildMenuBoard(0.92, 0.58);
      menu.rotation.y = Math.PI / 2;
      menu.position.set(0.03, 1.56, 1.25);
      const k1 = buildKitchenCounter(1.36, 0.88, 0.66, true); k1.position.set(0.86, 0, 0.38);
      const k2 = buildKitchenCounter(1.36, 0.88, 0.66, true); k2.position.set(2.26, 0, 0.38);
      const f1 = buildFridgeUnit(0.66, 1.88, 0.62); f1.position.set(3.38, 0, 0.36);
      const f2 = buildFridgeUnit(0.66, 1.88, 0.62); f2.position.set(0.42, 0, 1.48); f2.rotation.y = Math.PI / 2;
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.96, 1.65), dt.sage);
      barBase.position.set(4.125, 0.48, 0.95);
      const barTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 1.72), dt.stainless);
      barTop.position.set(4.125, 0.985, 0.95);
      const t1 = buildDiningTableSet(1.52, 0.75, 0.76); t1.position.set(5.45, 0, 1.85);
      const t2 = buildDiningTableSet(1.52, 0.75, 0.76); t2.position.set(5.45, 0, 3.10);
      const water = buildWaterDispenser(); water.position.set(7.65, 0, 0.36);
      root.add(menu, k1, k2, f1, f2, barBase, barTop, t1, t2, water);
      [[5.45, 1.85], [5.45, 3.10], [2.05, 1.55], [4.125, 1.25]].forEach(([lx, lz]) => {
        const lamp = buildPendantLamp(0.56);
        lamp.position.set(lx, clearH, lz);
        root.add(lamp);
      });
    } else {
      const k1 = buildKitchenCounter(1.45, 0.88, 0.66, true); k1.position.set(0.95, 0, 0.38);
      const k2 = buildKitchenCounter(1.45, 0.88, 0.66, true); k2.position.set(2.45, 0, 0.38);
      const f1 = buildFridgeUnit(0.68, 1.88, 0.62); f1.position.set(3.56, 0, 0.36);
      const f2 = buildFridgeUnit(0.68, 1.88, 0.62); f2.position.set(0.36, 0, 1.48); f2.rotation.y = Math.PI / 2;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.56, 0.38), dt.stainlessDark);
      cab.position.set(1.70, 2.32, 0.24);
      const s1 = buildServingStation(1.68, 0.90, 0.62); s1.position.set(5.45, 0, 0.36);
      const s2 = buildServingStation(1.68, 0.90, 0.62); s2.position.set(7.25, 0, 0.36);
      const bigMenu = buildMenuBoard(2.40, 0.72); bigMenu.position.set(6.35, 1.98, 0.08);
      const tm1 = buildDiningTableSet(1.50, 0.75, 0.76); tm1.position.set(5.45, 0, 2.35);
      const tm2 = buildDiningTableSet(1.50, 0.75, 0.76); tm2.position.set(7.30, 0, 2.35);
      const hydro = buildHydroponicShelf(1.52, 1.98, 0.46); hydro.position.set(9.75, 0, 0.28);
      const coffeeBar = buildServingStation(1.26, 0.90, 0.56); coffeeBar.position.set(11.35, 0, 0.33);
      const water = buildWaterDispenser(); water.position.set(12.35, 0, 0.33);
      const tr1 = buildDiningTableSet(1.48, 0.75, 0.76); tr1.position.set(9.85, 0, 2.35);
      const tr2 = buildDiningTableSet(1.48, 0.75, 0.76); tr2.position.set(11.65, 0, 2.35);
      root.add(k1, k2, f1, f2, cab, s1, s2, bigMenu, tm1, tm2, hydro, coffeeBar, water, tr1, tr2);
      [[5.45, 2.35], [7.30, 2.35], [9.85, 2.35], [11.65, 2.35], [1.70, 1.05], [6.35, 1.05]].forEach(([lx, lz]) => {
        const lamp = buildPendantLamp(0.54);
        lamp.position.set(lx, clearH, lz);
        root.add(lamp);
      });
    }

    const pLight = new THREE.PointLight(0xffdfaa, 0.80, 8.5 + (cells - 1) * 3.5);
    pLight.position.set(innerW * 0.5, clearH - 0.55, depth * 0.55);
    root.add(pLight);

    mountRoomModel3D(THREE, g, root, {
      originMode: 'corner', modelInnerW: innerW, modelOuterW: outerW, gameW: w, gameH: h, gameD: d,
    });
    addRoomUpgradeTrim(g, w, h, d, room.level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  return {
    buildRoomDoor3D,
    buildRoomPower3D,
    buildRoomWater3D,
    buildRoomDiner3D,
  };
}
