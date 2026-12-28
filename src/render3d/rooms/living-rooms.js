// Modular 3D room builders: Quarters, Medbay, Science
// Ported from the upgraded 1/2/3-cell room models, normalized to Vault 42's 8-column grid,
// calibrated for THREE.sRGBEncoding + THREE.NoToneMapping, with all reference figures/rulers stripped.
import {
  ROOM_SPEC,
  makeCanvasTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createLivingRooms(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  // ==================== 5. QUARTERS (居住宿舍) ====================
  function getQuartersPack3D() {
    if (elev3d.quartersTex) return elev3d.quartersTex;

    const wallTex = makeCanvasTex(THREE, 256, 256, (c, w, h) => {
      c.fillStyle = '#efeae0';
      c.fillRect(0, 0, w, 152);
      c.fillStyle = '#a68b6b';
      c.fillRect(0, 148, w, 8);
      c.fillStyle = '#7b93ab';
      c.fillRect(0, 156, w, 100);
      c.strokeStyle = 'rgba(44, 62, 82, 0.20)';
      c.lineWidth = 2;
      for (let x = 0; x <= w; x += 32) {
        c.beginPath(); c.moveTo(x, 156); c.lineTo(x, 256); c.stroke();
      }
      c.fillStyle = '#53677a';
      c.fillRect(0, 244, w, 12);
    }, { repeatX: 2.5, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 256, 256, (c) => {
      c.fillStyle = '#d3bea0';
      c.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 8; row++) {
        c.fillStyle = row % 2 === 0 ? 'rgba(164, 132, 92, 0.16)' : 'rgba(255, 245, 228, 0.12)';
        c.fillRect(0, row * 32, 256, 30);
        c.strokeStyle = 'rgba(110, 88, 60, 0.22)';
        c.lineWidth = 2;
        c.beginPath(); c.moveTo(0, row * 32); c.lineTo(256, row * 32); c.stroke();
        const joint = (row % 2) * 128 + 64;
        c.beginPath(); c.moveTo(joint, row * 32); c.lineTo(joint, (row + 1) * 32); c.stroke();
      }
    }, { repeatX: 3, repeatY: 3 });

    const makeWoodTex = (base, stripe) => makeCanvasTex(THREE, 256, 256, (c) => {
      c.fillStyle = base;
      c.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 6) {
        c.fillStyle = y % 12 === 0 ? stripe : 'rgba(255, 246, 232, 0.12)';
        c.fillRect(0, y, 256, 3);
      }
    });

    const oakTex = makeWoodTex('#d6bc98', 'rgba(156, 118, 74, 0.16)');
    const walnutTex = makeWoodTex('#8a6849', 'rgba(72, 48, 28, 0.22)');

    const scheduleTex = makeCanvasTex(THREE, 256, 160, (c) => {
      c.fillStyle = '#1b2634';
      c.fillRect(0, 0, 256, 160);
      c.strokeStyle = '#7b93ab';
      c.lineWidth = 6;
      c.strokeRect(4, 4, 248, 152);
      c.fillStyle = '#93c5fd';
      c.font = '700 18px Inter, sans-serif';
      c.fillText('环境与作息面板', 18, 34);
      c.fillStyle = '#fde68a';
      c.font = '700 32px Inter, sans-serif';
      c.fillText('22.5°C', 18, 82);
      c.fillStyle = '#a7f3d0';
      c.font = '600 16px Inter, sans-serif';
      c.fillText('湿度 50% · 静音新风', 18, 114);
      c.fillStyle = '#cbd5e1';
      c.font = '500 14px Inter, sans-serif';
      c.fillText('熄灯 22:30  ·  唤醒 06:30', 18, 140);
    });

    const makeArtTex = (theme) => makeCanvasTex(THREE, 256, 160, (c) => {
      c.fillStyle = theme === 'tv' ? '#17202b' : '#e6dfd3';
      c.fillRect(0, 0, 256, 160);
      if (theme === 'tv') {
        c.fillStyle = '#38bdf8';
        c.globalAlpha = 0.25;
        c.beginPath(); c.arc(128, 80, 56, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
        c.fillStyle = '#e2e8f0';
        c.font = '700 20px Inter, sans-serif';
        c.textAlign = 'center';
        c.fillText('避难所社区频道 · 休眠舒缓', 128, 86);
      } else {
        c.fillStyle = '#7b93ab';
        c.beginPath(); c.arc(185, 45, 22, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#8fa399';
        c.beginPath(); c.moveTo(0, 160); c.lineTo(95, 76); c.lineTo(180, 160); c.fill();
        c.fillStyle = '#5c7288';
        c.beginPath(); c.moveTo(100, 160); c.lineTo(190, 88); c.lineTo(256, 160); c.fill();
      }
    });

    const artHillsTex = makeArtTex('hills');
    const artTvTex = makeArtTex('tv');

    const bookColors = [0x7b93ab, 0xe2c4a0, 0x5ea36e, 0xd97706, 0x64748b, 0x93c5fd];

    elev3d.quartersTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.01 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.02 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0xe3dfd6, roughness: 0.88, metalness: 0.02 }),
      oakMat: new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.62, metalness: 0.02 }),
      walnutMat: new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.66, metalness: 0.02 }),
      steelFrameMat: new THREE.MeshStandardMaterial({ color: 0x364152, roughness: 0.48, metalness: 0.58 }),
      metalBrightMat: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.30, metalness: 0.78 }),
      mattressMat: new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.85, metalness: 0.0 }),
      blanketBlueMat: new THREE.MeshStandardMaterial({ color: 0x7b93ab, roughness: 0.88, metalness: 0.0 }),
      blanketApricotMat: new THREE.MeshStandardMaterial({ color: 0xe2c4a0, roughness: 0.88, metalness: 0.0 }),
      sofaFabricMat: new THREE.MeshStandardMaterial({ color: 0x6f8498, roughness: 0.90, metalness: 0.0 }),
      rugMat: new THREE.MeshStandardMaterial({ color: 0xd8ceb8, roughness: 0.95, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      rugBlueMat: new THREE.MeshStandardMaterial({ color: 0x8ea1b4, roughness: 0.95, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      ceramicMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.30, metalness: 0.02 }),
      leafGreenMat: new THREE.MeshStandardMaterial({ color: 0x5ea36e, roughness: 0.72, metalness: 0.02 }),
      pGlowMat: new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: calEmissive(0.48), roughness: 0.72 }),
      lampShadeMat: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: calEmissive(0.75), roughness: 0.35 }),
      ceilingDiffuserMat: new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: calEmissive(0.85), roughness: 0.25 }),
      scheduleMat: new THREE.MeshStandardMaterial({
        map: scheduleTex,
        emissive: 0xffffff,
        emissiveMap: scheduleTex,
        emissiveIntensity: calEmissive(0.55),
        roughness: 0.3,
      }),
      artHillsMat: new THREE.MeshStandardMaterial({ map: artHillsTex, roughness: 0.8 }),
      artTvMat: new THREE.MeshStandardMaterial({
        map: artTvTex,
        emissive: 0xffffff,
        emissiveMap: artTvTex,
        emissiveIntensity: calEmissive(0.55),
        roughness: 0.3,
      }),
      bookMats: bookColors.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })),
    };
    return elev3d.quartersTex;
  }

  function buildRoomQuarters3D(room, w, h, d) {
    const qt = getQuartersPack3D();
    const g = new THREE.Group();
    const cells = Math.min(3, Math.max(1, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.75);
    const outerW = innerW + ROOM_SPEC.wallThick * 2;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;
    const t = ROOM_SPEC.wallThick;

    const root = new THREE.Group();

    // Back wall + airlock side walls + standardized floor/ceiling slabs
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, t), qt.wallMat);
    backWall.position.set(innerW * 0.5, clearH * 0.5, -t * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -t * 0.5,
      wallMat: qt.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW + t * 0.5,
      wallMat: qt.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'corner',
      innerW,
      outerW,
      floorMat: qt.floorMat,
      ceilMat: qt.ceilMat,
    });

    const addBedsideLamp = (parent, x, y, z) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.04, 12), qt.steelFrameMat);
      base.position.set(x, y + 0.02, z);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.085, 0.13, 12), qt.lampShadeMat);
      shade.position.set(x, y + 0.12, z);
      parent.add(base, shade);
    };

    const buildBunkBed = (bw = 1.98, bd = 0.96) => {
      const bg = new THREE.Group();
      const postH = 1.88;
      [-bw * 0.5 + 0.03, bw * 0.5 - 0.03].forEach(px => {
        [-bd * 0.5 + 0.03, bd * 0.5 - 0.03].forEach(pz => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, postH, 0.05), qt.steelFrameMat);
          post.position.set(px, postH * 0.5, pz);
          post.castShadow = true;
          bg.add(post);
        });
      });
      [
        { y: 0.36, mat: qt.blanketBlueMat },
        { y: 1.32, mat: qt.blanketApricotMat },
      ].forEach(({ y, mat }) => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.04, 0.06, bd - 0.04), qt.oakMat);
        frame.position.set(0, y, 0);
        frame.castShadow = true;
        frame.receiveShadow = true;
        const matt = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.10, 0.14, bd - 0.10), qt.mattressMat);
        matt.position.set(0, y + 0.10, 0);
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.62, 0.16, bd - 0.08), mat);
        blanket.position.set(bw * 0.14, y + 0.11, 0);
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.56), qt.ceramicMat);
        pillow.position.set(-bw * 0.5 + 0.28, y + 0.20, 0);
        bg.add(frame, matt, blanket, pillow);
        addBedsideLamp(bg, -bw * 0.5 + 0.14, y + 0.28, -bd * 0.5 + 0.18);
      });
      const rail = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, 0.04, 0.04), qt.oakMat);
      rail.position.set(-0.14, 1.66, bd * 0.5 - 0.03);
      const railB = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.08, 0.04, 0.04), qt.oakMat);
      railB.position.set(0, 1.66, -bd * 0.5 + 0.03);
      bg.add(rail, railB);
      const ladX = bw * 0.5 - 0.28;
      [-0.18, 0.18].forEach(dx => {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.38, 0.03), qt.steelFrameMat);
        st.position.set(ladX + dx, 0.88, bd * 0.5 + 0.02);
        bg.add(st);
      });
      [0.45, 0.75, 1.05, 1.35].forEach(ry => {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.025, 0.03), qt.oakMat);
        rung.position.set(ladX, ry, bd * 0.5 + 0.02);
        bg.add(rung);
      });
      return bg;
    };

    const buildDoubleBed = (bw = 1.68, bd = 2.04) => {
      const bg = new THREE.Group();
      const headboard = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.14, 1.06, 0.09), qt.walnutMat);
      headboard.position.set(0, 0.53, -bd * 0.5 + 0.045);
      headboard.castShadow = true;
      const base = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.28, bd - 0.08), qt.oakMat);
      base.position.set(0, 0.14, 0.04);
      base.receiveShadow = true;
      const matt = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.08, 0.20, bd - 0.16), qt.mattressMat);
      matt.position.set(0, 0.38, 0.04);
      const duvet = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.04, 0.23, bd * 0.62), qt.blanketBlueMat);
      duvet.position.set(0, 0.39, bd * 0.17);
      const fold = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.02, 0.05, 0.22), qt.blanketApricotMat);
      fold.position.set(0, 0.52, -0.22);
      bg.add(headboard, base, matt, duvet, fold);
      [-0.38, 0.38].forEach(px => {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 0.34), qt.ceramicMat);
        pil.position.set(px, 0.53, -bd * 0.5 + 0.32);
        bg.add(pil);
      });
      [-bw * 0.5 - 0.28, bw * 0.5 + 0.28].forEach(nx => {
        const ns = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.38), qt.walnutMat);
        ns.position.set(nx, 0.24, -bd * 0.5 + 0.22);
        bg.add(ns);
        addBedsideLamp(bg, nx, 0.48, -bd * 0.5 + 0.22);
      });
      return bg;
    };

    const buildWardrobe = (ww = 1.04, wh = 2.02, wd = 0.56) => {
      const wg = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(ww - 0.02, 0.08, wd - 0.04), qt.walnutMat);
      plinth.position.y = 0.04;
      const body = new THREE.Mesh(new THREE.BoxGeometry(ww, wh - 0.08, wd), qt.oakMat);
      body.position.y = 0.08 + (wh - 0.08) * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.015, wh - 0.14, 0.015), qt.walnutMat);
      seam.position.set(0, wh * 0.5 + 0.02, wd * 0.5 + 0.004);
      wg.add(plinth, body, seam);
      [-0.08, 0.08].forEach(hx => {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.28, 10), qt.metalBrightMat);
        handle.position.set(hx, 1.08, wd * 0.5 + 0.025);
        wg.add(handle);
      });
      return wg;
    };

    const buildDeskSet = (dw = 1.12, dh = 0.74, dd = 0.56) => {
      const dg = new THREE.Group();
      const top = new THREE.Mesh(new THREE.BoxGeometry(dw, 0.04, dd), qt.oakMat);
      top.position.y = dh - 0.02;
      dg.add(top);
      [-dw * 0.5 + 0.06, dw * 0.5 - 0.06].forEach(lx => {
        [-dd * 0.5 + 0.06, dd * 0.5 - 0.06].forEach(lz => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.038, dh - 0.04, 0.038), qt.steelFrameMat);
          leg.position.set(lx, (dh - 0.04) * 0.5, lz);
          dg.add(leg);
        });
      });
      addBedsideLamp(dg, -dw * 0.5 + 0.20, dh, -dd * 0.5 + 0.16);
      const book1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.24), qt.blanketBlueMat);
      book1.position.set(0.14, dh + 0.015, -0.04);
      const book2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.22), qt.blanketApricotMat);
      book2.position.set(0.16, dh + 0.042, -0.02);
      dg.add(book1, book2);
      const chair = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), qt.walnutMat);
      seat.position.y = 0.44;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.04), qt.walnutMat);
      back.position.set(0, 0.64, 0.19);
      chair.add(seat, back);
      [-0.17, 0.17].forEach(cx => {
        [-0.17, 0.17].forEach(cz => {
          const cl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.03), qt.steelFrameMat);
          cl.position.set(cx, 0.21, cz);
          chair.add(cl);
        });
      });
      chair.position.set(0, 0, dd * 0.5 + 0.22);
      dg.add(chair);
      return dg;
    };

    const buildLoungeArea = (withSofa = true, rugW = 2.10, rugD = 1.65) => {
      const lg = new THREE.Group();
      const rug = new THREE.Mesh(new THREE.BoxGeometry(rugW, 0.012, rugD), withSofa ? qt.rugBlueMat : qt.rugMat);
      rug.position.y = 0.008;
      rug.receiveShadow = true;
      lg.add(rug);
      const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.035, 22), qt.oakMat);
      tableTop.position.set(0, 0.38, withSofa ? 0.18 : 0);
      lg.add(tableTop);
      [-0.22, 0.22].forEach(tx => {
        const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.36, 8), qt.steelFrameMat);
        tl.position.set(tx, 0.18, withSofa ? 0.18 : 0);
        lg.add(tl);
      });
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.09, 12), qt.ceramicMat);
      pot.position.set(-0.10, 0.44, withSofa ? 0.18 : 0);
      const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), qt.leafGreenMat);
      plant.position.set(-0.10, 0.53, withSofa ? 0.18 : 0);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.07, 10), qt.blanketApricotMat);
      cup.position.set(0.14, 0.43, withSofa ? 0.15 : -0.02);
      lg.add(pot, plant, cup);
      if (withSofa) {
        const sofa = new THREE.Group();
        const sBase = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.28, 0.72), qt.sofaFabricMat);
        sBase.position.y = 0.22;
        const sBack = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.48, 0.16), qt.sofaFabricMat);
        sBack.position.set(0, 0.52, -0.28);
        [-0.78, 0.78].forEach(ax => {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.72), qt.sofaFabricMat);
          arm.position.set(ax, 0.38, 0);
          sofa.add(arm);
        });
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.12), qt.blanketApricotMat);
        cushion.position.set(-0.48, 0.46, -0.14);
        cushion.rotation.z = 0.18;
        sofa.add(sBase, sBack, cushion);
        sofa.position.set(0, 0, -0.58);
        lg.add(sofa);
      }
      return lg;
    };

    const buildCeilingLamp = () => {
      const lg = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 24), qt.steelFrameMat);
      rim.position.y = -0.02;
      const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 24), qt.ceilingDiffuserMat);
      diffuser.position.y = -0.04;
      lg.add(rim, diffuser);
      return lg;
    };

    const buildWallArt = (aw = 1.18, ah = 0.68, theme = 'hills') => {
      const ag = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(aw, ah, 0.04), qt.walnutMat);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(aw - 0.08, ah - 0.08), theme === 'tv' ? qt.artTvMat : qt.artHillsMat);
      face.position.z = 0.022;
      ag.add(frame, face);
      return ag;
    };

    const buildBookshelf = (sw = 1.02, sh = 1.82, sd = 0.34) => {
      const sg = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), qt.walnutMat);
      frame.position.y = sh * 0.5;
      frame.castShadow = true;
      sg.add(frame);
      [0.42, 0.84, 1.26, 1.62].forEach(sy => {
        const niche = new THREE.Mesh(new THREE.BoxGeometry(sw - 0.08, 0.30, 0.02), qt.steelFrameMat);
        niche.position.set(0, sy, sd * 0.5 + 0.002);
        sg.add(niche);
        for (let i = 0; i < 6; i++) {
          const bk = new THREE.Mesh(
            new THREE.BoxGeometry(0.09, 0.20 + (i % 2) * 0.04, 0.20),
            qt.bookMats[(i + Math.round(sy * 10)) % qt.bookMats.length]
          );
          bk.position.set(-sw * 0.5 + 0.14 + i * 0.14, sy - 0.02, sd * 0.5 - 0.06);
          sg.add(bk);
        }
      });
      return sg;
    };

    if (cells === 1) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.52), qt.scheduleMat);
      panel.position.set(0.025, 1.48, 1.30);
      const bunk = buildBunkBed(1.98, 0.96);
      bunk.position.set(1.12, 0, 0.53);
      const ward = buildWardrobe(1.04, 2.02, 0.56);
      ward.position.set(2.72, 0, 0.33);
      const desk = buildDeskSet(1.08, 0.74, 0.54);
      desk.rotation.y = Math.PI * 0.5;
      desk.position.set(3.68, 0, 1.15);
      const lounge = buildLoungeArea(false, 1.85, 1.45);
      lounge.position.set(1.55, 0, 2.25);
      const lamp = buildCeilingLamp();
      lamp.position.set(2.00, clearH, 2.00);
      root.add(panel, bunk, ward, desk, lounge, lamp);
    } else if (cells === 2) {
      const b1 = buildBunkBed(1.78, 0.94);
      b1.position.set(0.95, 0, 0.52);
      const b2 = buildBunkBed(1.78, 0.94);
      b2.position.set(3.08, 0, 0.52);
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.012, 2.85), qt.rugMat);
      runner.position.set(4.125, 0.010, 2.15);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 1.15), qt.oakMat);
      bench.position.set(4.125, 0.22, 0.85);
      const w1 = buildWardrobe(0.96, 2.02, 0.54);
      w1.position.set(5.15, 0, 0.32);
      const w2 = buildWardrobe(0.96, 2.02, 0.54);
      w2.position.set(6.16, 0, 0.32);
      const art = buildWallArt(1.18, 0.68, 'tv');
      art.position.set(7.45, 1.56, 0.07);
      const lounge = buildLoungeArea(true, 2.15, 1.65);
      lounge.position.set(5.72, 0, 2.45);
      const desk = buildDeskSet(1.06, 0.74, 0.52);
      desk.position.set(7.35, 0, 1.45);
      root.add(b1, b2, runner, bench, w1, w2, art, lounge, desk);
      [2.0, 6.25].forEach(lx => {
        const lamp = buildCeilingLamp();
        lamp.position.set(lx, clearH, 2.00);
        root.add(lamp);
      });
    } else {
      const dBed = buildDoubleBed(1.68, 2.04);
      dBed.position.set(1.55, 0, 1.08);
      const art = buildWallArt(1.24, 0.72, 'hills');
      art.position.set(1.55, 1.68, 0.07);
      const ward = buildWardrobe(1.08, 2.04, 0.56);
      ward.position.set(3.25, 0, 0.33);
      const bigTv = buildWallArt(1.96, 0.92, 'tv');
      bigTv.position.set(6.35, 1.55, 0.08);
      const tvConsole = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.42, 0.42), qt.walnutMat);
      tvConsole.position.set(6.35, 0.21, 0.26);
      const lounge = buildLoungeArea(true, 2.65, 1.95);
      lounge.position.set(6.35, 0, 2.35);
      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.55, 10), qt.steelFrameMat);
      fPole.position.set(5.12, 0.775, 1.95);
      addBedsideLamp(root, 5.12, 1.48, 1.95);
      const bunk = buildBunkBed(1.92, 0.94);
      bunk.position.set(9.85, 0, 0.52);
      const shelf = buildBookshelf(1.02, 1.82, 0.34);
      shelf.position.set(11.65, 0, 0.22);
      const deskL = buildDeskSet(1.48, 0.74, 0.56);
      deskL.position.set(10.65, 0, 2.25);
      const planter = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.26), qt.ceramicMat);
      planter.position.set(12.25, 0.09, 1.35);
      [-0.28, 0, 0.28].forEach(px => {
        const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), qt.pGlowMat);
        leaf.position.set(12.25 + px, 0.26, 1.35);
        root.add(leaf);
      });
      root.add(dBed, art, ward, bigTv, tvConsole, lounge, fPole, bunk, shelf, deskL, planter);
      [2.0, 6.35, 10.75].forEach(lx => {
        const lamp = buildCeilingLamp();
        lamp.position.set(lx, clearH, 2.00);
        root.add(lamp);
      });
    }

    const pLight = new THREE.PointLight(0xffdfaa, 0.95, 8.5 + (cells - 1) * 3.5);
    pLight.position.set(innerW * 0.5, clearH - 0.55, depth * 0.55);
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

  // ==================== 6. MEDBAY (医疗室) ====================
  function getMedbayPack3D() {
    if (elev3d.medbayTex) return elev3d.medbayTex;

    const wallTex = makeCanvasTex(THREE, 256, 256, (c) => {
      c.fillStyle = '#f2f7f6';
      c.fillRect(0, 0, 256, 152);
      c.fillStyle = '#5bb8a1';
      c.fillRect(0, 146, 256, 10);
      c.fillStyle = '#a7d7cb';
      c.fillRect(0, 156, 256, 100);
      c.strokeStyle = 'rgba(42, 92, 80, 0.16)';
      c.lineWidth = 2;
      for (let x = 0; x <= 256; x += 64) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 256); c.stroke();
      }
      c.fillStyle = '#4e9181';
      c.fillRect(0, 244, 256, 12);
    }, { repeatX: 2.5, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 256, 256, (c) => {
      c.fillStyle = '#dde7e6';
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#cedcdb';
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 4; col++) {
          if ((r + col) % 2 === 0) c.fillRect(col * 64, r * 64, 64, 64);
        }
      }
      c.strokeStyle = 'rgba(71, 105, 102, 0.12)';
      c.lineWidth = 2;
      for (let i = 0; i <= 256; i += 64) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke();
      }
    }, { repeatX: 3, repeatY: 3 });

    const ecgTex = makeCanvasTex(THREE, 256, 160, (c) => {
      c.fillStyle = '#071318';
      c.fillRect(0, 0, 256, 160);
      c.strokeStyle = 'rgba(52, 211, 153, 0.14)';
      c.lineWidth = 1;
      for (let x = 0; x < 256; x += 24) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 160); c.stroke(); }
      for (let y = 0; y < 160; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
      c.strokeStyle = '#34d399';
      c.lineWidth = 3;
      c.beginPath();
      const pts = [[0,80],[28,80],[38,68],[48,80],[64,80],[72,96],[82,26],[92,118],[102,80],[126,80],[140,62],[154,80],[190,80],[200,92],[210,30],[220,112],[230,80],[256,80]];
      pts.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
      c.stroke();
      c.fillStyle = '#34d399';
      c.font = '700 22px Inter, sans-serif';
      c.fillText('HR  72', 14, 30);
      c.fillStyle = '#38bdf8';
      c.fillText('SpO2  98%', 122, 30);
      c.fillStyle = '#fbbf24';
      c.font = '600 15px Inter, sans-serif';
      c.fillText('NIBP  118 / 76  mmHg', 14, 146);
    });

    const xrayTex = makeCanvasTex(THREE, 512, 220, (c) => {
      c.fillStyle = '#0c1f2e';
      c.fillRect(0, 0, 512, 220);
      [0, 170, 340].forEach(ox => {
        c.fillStyle = '#112c3f';
        c.fillRect(ox + 12, 12, 146, 196);
        c.strokeStyle = 'rgba(186, 230, 253, 0.72)';
        c.lineWidth = 4;
        c.beginPath(); c.moveTo(ox + 85, 36); c.lineTo(ox + 85, 184); c.stroke();
        c.lineWidth = 3;
        for (let r = 0; r < 6; r++) {
          const ry = 54 + r * 20;
          const rx = 28 + Math.sin((r / 5) * Math.PI) * 20;
          c.beginPath();
          c.ellipse(ox + 85, ry, rx, 9, 0, Math.PI * 0.1, Math.PI * 0.9);
          c.stroke();
        }
        c.fillStyle = '#7dd3fc';
        c.font = '700 12px Inter, sans-serif';
        c.fillText(ox === 0 ? 'X-RAY CHEST PA' : (ox === 170 ? 'CT THORAX' : 'ECG SYNC'), ox + 22, 200);
      });
    });

    const bottleColors = [0x38bdf8, 0x34d399, 0xf59e0b, 0xef4444, 0xe2e8f0];

    elev3d.medbayTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.78, metalness: 0.02 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.65, metalness: 0.04 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0xe6efef, roughness: 0.85, metalness: 0.02 }),
      enamelWhiteMat: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.10 }),
      stainlessMat: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.82 }),
      steelDarkMat: new THREE.MeshStandardMaterial({ color: 0x2c3645, roughness: 0.50, metalness: 0.55 }),
      mintBlanketMat: new THREE.MeshStandardMaterial({ color: 0x6ee7b7, roughness: 0.82, metalness: 0.0 }),
      mintCurtainMat: new THREE.MeshStandardMaterial({ color: 0xa7f3d0, roughness: 0.85, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
      glassDoorMat: new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.40, side: THREE.DoubleSide }),
      crossRedMat: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.42, metalness: 0.05 }),
      bioYellowMat: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.05 }),
      ecgMat: new THREE.MeshStandardMaterial({
        map: ecgTex,
        emissive: 0xffffff,
        emissiveMap: ecgTex,
        emissiveIntensity: calEmissive(0.68),
        roughness: 0.25,
      }),
      xrayMat: new THREE.MeshStandardMaterial({
        map: xrayTex,
        emissive: 0xffffff,
        emissiveMap: xrayTex,
        emissiveIntensity: calEmissive(0.68),
        roughness: 0.25,
      }),
      ledMintMat: new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: calEmissive(0.75), roughness: 0.2 }),
      surgLedMat: new THREE.MeshStandardMaterial({ color: 0xf0f9ff, emissive: 0x7dd3fc, emissiveIntensity: calEmissive(0.78), roughness: 0.18 }),
      deskScreenMat: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: calEmissive(0.62) }),
      bottleMats: bottleColors.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 })),
    };
    return elev3d.medbayTex;
  }

  function buildRoomMedbay3D(room, w, h, d) {
    const mt = getMedbayPack3D();
    const g = new THREE.Group();
    const cells = Math.min(3, Math.max(1, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.75);
    const outerW = innerW + ROOM_SPEC.wallThick * 2;
    const clearH = ROOM_SPEC.clearH;
    const depth = ROOM_SPEC.depth;
    const t = ROOM_SPEC.wallThick;

    const root = new THREE.Group();

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, clearH, t), mt.wallMat);
    backWall.position.set(innerW * 0.5, clearH * 0.5, -t * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    root.add(backWall);

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -t * 0.5,
      wallMat: mt.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'left'),
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW + t * 0.5,
      wallMat: mt.wallMat,
      zOrigin: 0,
      isOpen: hasAdjacentRoom(room, 'right'),
    }));

    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'corner',
      innerW,
      outerW,
      floorMat: mt.floorMat,
      ceilMat: mt.ceilMat,
    });

    const buildMedicalBed = (withIV = true) => {
      const bg = new THREE.Group();
      const bw = 1.00, bl = 2.02;
      [-bw * 0.5 + 0.08, bw * 0.5 - 0.08].forEach(lx => {
        [-bl * 0.5 + 0.14, bl * 0.5 - 0.14].forEach(lz => {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12), mt.steelDarkMat);
          wheel.rotation.z = Math.PI * 0.5;
          wheel.position.set(lx, 0.055, lz);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 10), mt.stainlessMat);
          leg.position.set(lx, 0.32, lz);
          bg.add(wheel, leg);
        });
      });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.08, bl), mt.enamelWhiteMat);
      frame.position.y = 0.54;
      const mattFlat = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.06, 0.11, bl * 0.65), mt.enamelWhiteMat);
      mattFlat.position.set(0, 0.635, bl * 0.14);
      const mattHead = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.06, 0.11, bl * 0.32), mt.enamelWhiteMat);
      mattHead.position.set(0, 0.72, -bl * 0.30);
      mattHead.rotation.x = 0.32;
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.02, 0.13, bl * 0.52), mt.mintBlanketMat);
      blanket.position.set(0, 0.64, bl * 0.22);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.32), mt.enamelWhiteMat);
      pillow.position.set(0, 0.80, -bl * 0.34);
      pillow.rotation.x = 0.32;
      bg.add(frame, mattFlat, mattHead, blanket, pillow);
      [-bw * 0.5 + 0.02, bw * 0.5 - 0.02].forEach(rx => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 1.12), mt.stainlessMat);
        rail.position.set(rx, 0.84, 0.05);
        const postA = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.28, 0.025), mt.stainlessMat);
        postA.position.set(rx, 0.70, -0.45);
        const postB = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.28, 0.025), mt.stainlessMat);
        postB.position.set(rx, 0.70, 0.55);
        bg.add(rail, postA, postB);
      });
      if (withIV) {
        const ivX = bw * 0.5 + 0.18;
        const ivZ = -bl * 0.5 + 0.25;
        const ivBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.03, 14), mt.stainlessMat);
        ivBase.position.set(ivX, 0.03, ivZ);
        const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.72, 10), mt.stainlessMat);
        ivPole.position.set(ivX, 0.88, ivZ);
        const hook = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.02), mt.stainlessMat);
        hook.position.set(ivX, 1.74, ivZ);
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.05), mt.glassDoorMat);
        bag.position.set(ivX - 0.06, 1.62, ivZ);
        bg.add(ivBase, ivPole, hook, bag);
      }
      return bg;
    };

    const buildVitalsMonitor = () => {
      const vg = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), mt.steelDarkMat);
      base.position.y = 0.06;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.18, 12), mt.stainlessMat);
      pole.position.y = 0.68;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.14), mt.enamelWhiteMat);
      housing.position.set(0, 1.32, 0);
      housing.rotation.x = -0.14;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.25), mt.ecgMat);
      screen.position.set(0, 1.32, 0.073);
      screen.rotation.x = -0.14;
      vg.add(base, pole, housing, screen);
      return vg;
    };

    const buildMedicineCabinet = (cw = 0.96, ch = 1.92, cd = 0.44) => {
      const cg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), mt.enamelWhiteMat);
      body.position.y = ch * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      const backRecess = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.10, ch - 0.24, 0.02), mt.steelDarkMat);
      backRecess.position.set(0, ch * 0.5 + 0.02, cd * 0.5 - 0.03);
      cg.add(body, backRecess);
      [0.52, 1.02, 1.48].forEach(sy => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.08, 0.03, cd - 0.06), mt.stainlessMat);
        shelf.position.set(0, sy, 0.02);
        cg.add(shelf);
        for (let i = 0; i < 5; i++) {
          const b = new THREE.Mesh(
            new THREE.CylinderGeometry(0.032, 0.032, 0.12, 10),
            mt.bottleMats[(i + Math.round(sy * 10)) % mt.bottleMats.length]
          );
          b.position.set(-cw * 0.5 + 0.16 + i * 0.15, sy + 0.075, cd * 0.5 - 0.06);
          cg.add(b);
        }
      });
      const doorL = new THREE.Mesh(new THREE.PlaneGeometry(cw * 0.5 - 0.04, ch - 0.22), mt.glassDoorMat);
      doorL.position.set(-cw * 0.25, ch * 0.5 + 0.02, cd * 0.5 + 0.008);
      const doorR = new THREE.Mesh(new THREE.PlaneGeometry(cw * 0.5 - 0.04, ch - 0.22), mt.glassDoorMat);
      doorR.position.set(cw * 0.25, ch * 0.5 + 0.02, cd * 0.5 + 0.008);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.02), mt.crossRedMat);
      crossH.position.set(0, ch - 0.10, cd * 0.5 + 0.012);
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.02), mt.crossRedMat);
      crossV.position.set(0, ch - 0.10, cd * 0.5 + 0.012);
      cg.add(doorL, doorR, crossH, crossV);
      return cg;
    };

    const buildSurgicalLamp = (isDual = false) => {
      const lg = new THREE.Group();
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 16), mt.stainlessMat);
      flange.position.y = -0.025;
      const dropRod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 12), mt.stainlessMat);
      dropRod.position.y = -0.28;
      lg.add(flange, dropRod);
      const makeHead = (ox, oz, tilt) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.42), mt.enamelWhiteMat);
        arm.position.set(ox * 0.5, -0.54, oz * 0.5);
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.08, 22), mt.enamelWhiteMat);
        disc.position.set(ox, -0.62, oz);
        disc.rotation.x = tilt;
        const ledRing = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.02, 20), mt.surgLedMat);
        ledRing.position.set(ox, -0.665, oz);
        ledRing.rotation.x = tilt;
        lg.add(arm, disc, ledRing);
      };
      if (isDual) {
        makeHead(-0.34, 0.10, 0.10);
        makeHead(0.34, -0.06, -0.08);
      } else {
        makeHead(0, 0.16, 0.05);
      }
      return lg;
    };

    const buildMedCart = () => {
      const cg = new THREE.Group();
      const cw = 0.68, cd = 0.44, ch = 0.86;
      [-cw * 0.5 + 0.04, cw * 0.5 - 0.04].forEach(lx => {
        [-cd * 0.5 + 0.04, cd * 0.5 - 0.04].forEach(lz => {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, ch, 8), mt.stainlessMat);
          p.position.set(lx, ch * 0.5, lz);
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 10), mt.steelDarkMat);
          wh.rotation.z = Math.PI * 0.5;
          wh.position.set(lx, 0.04, lz);
          cg.add(p, wh);
        });
      });
      [0.34, 0.78].forEach(ty => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.03, cd), mt.stainlessMat);
        shelf.position.y = ty;
        cg.add(shelf);
      });
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.18), mt.enamelWhiteMat);
      tray.position.set(-0.12, 0.81, 0);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.14), mt.mintBlanketMat);
      box.position.set(0.16, 0.835, 0);
      cg.add(tray, box);
      return cg;
    };

    const buildWallFirstAid = () => {
      const fg = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.36), mt.enamelWhiteMat);
      const cH = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.20), mt.crossRedMat);
      cH.position.x = 0.045;
      const cV = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.20, 0.06), mt.crossRedMat);
      cV.position.x = 0.045;
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.03, 0.06), mt.ledMintMat);
      led.position.set(0.045, 0.16, 0);
      fg.add(box, cH, cV, led);
      return fg;
    };

    const fa = buildWallFirstAid();
    fa.position.set(0.04, 1.48, 1.25);
    root.add(fa);

    if (cells === 1) {
      const bed = buildMedicalBed(true);
      bed.position.set(1.18, 0, 1.08);
      const mon = buildVitalsMonitor();
      mon.position.set(2.52, 0, 0.42);
      const cab = buildMedicineCabinet(0.96, 1.92, 0.44);
      cab.position.set(3.44, 0, 0.29);
      const lamp = buildSurgicalLamp(false);
      lamp.position.set(1.18, clearH, 0.72);
      const cart = buildMedCart();
      cart.position.set(1.85, 0, 2.25);
      root.add(bed, mon, cab, lamp, cart);
    } else if (cells === 2) {
      const b1 = buildMedicalBed(true);
      b1.position.set(0.95, 0, 1.08);
      const b2 = buildMedicalBed(true);
      b2.position.set(2.85, 0, 1.08);
      const m1 = buildVitalsMonitor();
      m1.position.set(1.90, 0, 0.42);
      const m2 = buildVitalsMonitor();
      m2.position.set(3.65, 0, 0.42);
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 2.85), mt.stainlessMat);
      track.position.set(4.125, 2.35, 1.55);
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 2.05), mt.mintCurtainMat);
      curtain.rotation.y = Math.PI * 0.5;
      curtain.position.set(4.125, 1.32, 1.55);
      const c1 = buildMedicineCabinet(0.92, 1.92, 0.44);
      c1.position.set(5.05, 0, 0.29);
      const c2 = buildMedicineCabinet(0.92, 1.92, 0.44);
      c2.position.set(6.05, 0, 0.29);
      const desk = new THREE.Group();
      const dTop = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.62), mt.enamelWhiteMat);
      dTop.position.y = 0.74;
      [-0.52, 0.52].forEach(lx => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.52), mt.steelDarkMat);
        leg.position.set(lx, 0.36, 0);
        desk.add(leg);
      });
      [-0.24, 0.24].forEach(mx => {
        const scr = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.03), mt.deskScreenMat);
        scr.position.set(mx, 0.96, -0.14);
        desk.add(scr);
      });
      desk.add(dTop);
      desk.position.set(7.35, 0, 0.38);
      const cart = buildMedCart();
      cart.position.set(5.85, 0, 2.25);
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16), mt.mintBlanketMat);
      stool.position.set(6.85, 0.48, 2.05);
      const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 0.46, 12), mt.stainlessMat);
      sLeg.position.set(6.85, 0.23, 2.05);
      const l1 = buildSurgicalLamp(false);
      l1.position.set(1.90, clearH, 0.85);
      root.add(b1, b2, m1, m2, track, curtain, c1, c2, desk, cart, stool, sLeg, l1);
    } else {
      const b1 = buildMedicalBed(true);
      b1.position.set(0.95, 0, 1.08);
      const b2 = buildMedicalBed(true);
      b2.position.set(2.85, 0, 1.08);
      const m1 = buildVitalsMonitor();
      m1.position.set(1.90, 0, 0.42);
      const opTable = new THREE.Group();
      const opBase = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 1.15), mt.stainlessMat);
      opBase.position.y = 0.06;
      const opCol = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.68, 16), mt.stainlessMat);
      opCol.position.y = 0.44;
      const opTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 2.06), mt.steelDarkMat);
      opTop.position.y = 0.82;
      opTable.add(opBase, opCol, opTop);
      opTable.position.set(6.35, 0, 2.05);
      const dualLamp = buildSurgicalLamp(true);
      dualLamp.position.set(6.35, clearH, 2.05);
      const anes = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.18, 0.46), mt.enamelWhiteMat);
      anes.position.set(5.15, 0.59, 1.55);
      const xray = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.14, 0.08), mt.xrayMat);
      xray.position.set(6.35, 1.62, 0.09);
      const c1 = buildMedicineCabinet(0.92, 1.92, 0.44);
      c1.position.set(9.45, 0, 0.29);
      const c2 = buildMedicineCabinet(0.92, 1.92, 0.44);
      c2.position.set(10.45, 0, 0.29);
      const labDesk = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.84, 0.58), mt.enamelWhiteMat);
      labDesk.position.set(11.85, 0.42, 0.36);
      const micro = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.20), mt.steelDarkMat);
      micro.position.set(11.55, 1.00, 0.38);
      const cent = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.18, 16), mt.stainlessMat);
      cent.position.set(12.05, 0.93, 0.38);
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.48, 14), mt.bioYellowMat);
      bin.position.set(12.35, 0.24, 1.45);
      root.add(b1, b2, m1, opTable, dualLamp, anes, xray, c1, c2, labDesk, micro, cent, bin);
    }

    const pLight = new THREE.PointLight(0xf0f9ff, 1.02, 8.8 + (cells - 1) * 3.5);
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

  // ==================== 7. SCIENCE LAB (实验室) ====================
  function getSciencePack3D() {
    if (elev3d.scienceTex) return elev3d.scienceTex;

    const wallTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#182436';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1e2f46';
      c.fillRect(0, 0, w, h * 0.58);
      c.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      c.lineWidth = 2;
      for (let x = 0; x < w; x += 128) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      for (let y = 0; y < h; y += 128) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.fillStyle = '#0ea5e9';
      c.fillRect(0, h * 0.58 - 3, w, 6);
      c.fillStyle = '#38bdf8';
      c.fillRect(0, h * 0.58 - 1, w, 2);
      c.fillStyle = '#121b2b';
      c.fillRect(0, h * 0.58 + 3, w, h * 0.42);
      c.fillStyle = '#0b1220';
      c.fillRect(0, h - 26, w, 26);
    }, { repeatX: 2.4, repeatY: 1 });

    const floorTex = makeCanvasTex(THREE, 512, 512, (c, w, h) => {
      c.fillStyle = '#111a28';
      c.fillRect(0, 0, w, h);
      const step = 128;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          c.fillStyle = ((x / step + y / step) % 2 === 0) ? '#162133' : '#121c2c';
          c.fillRect(x + 2, y + 2, step - 4, step - 4);
          c.fillStyle = 'rgba(34, 211, 238, 0.05)';
          c.fillRect(x + 8, y + 8, 6, 6);
          c.fillRect(x + step - 14, y + step - 14, 6, 6);
        }
      }
      c.strokeStyle = '#0a101b';
      c.lineWidth = 3;
      for (let i = 0; i <= w; i += step) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke();
      }
    }, { repeatX: 2, repeatY: 2 });

    const sharedScreenTex = makeCanvasTex(THREE, 512, 320, (c, w, h) => {
      c.fillStyle = '#040a16';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(34, 211, 238, 0.14)';
      c.lineWidth = 1;
      for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      for (let y = 0; y < h; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.fillStyle = 'rgba(34, 211, 238, 0.16)';
      c.fillRect(14, 12, w - 28, 30);
      c.fillStyle = '#67e8f9';
      c.font = 'bold 16px Inter, sans-serif';
      c.fillText('MOLECULAR MATRIX · BIO-SCAN 94.8%', 26, 32);
      const nodes = [[115,118],[160,92],[205,118],[205,170],[160,196],[115,170],[250,92],[295,118],[295,170]];
      const edges = [[0,1],[1,2],[2,3],[3,4],[4,5],[5,0],[2,6],[6,7],[7,8],[8,3]];
      c.strokeStyle = '#22d3ee';
      c.lineWidth = 3;
      edges.forEach(([a, b]) => {
        c.beginPath(); c.moveTo(nodes[a][0], nodes[a][1]); c.lineTo(nodes[b][0], nodes[b][1]); c.stroke();
      });
      nodes.forEach(([x, y], i) => {
        c.fillStyle = i % 3 === 0 ? '#a855f7' : '#22d3ee';
        c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#f8fafc'; c.lineWidth = 1.5; c.stroke();
      });
      const bars = [0.65, 0.88, 0.45, 0.92, 0.72, 0.56, 0.84, 0.62, 0.95, 0.50];
      bars.forEach((v, i) => {
        const bx = 338 + i * 15;
        const bh = v * 120;
        c.fillStyle = i % 2 === 0 ? '#22d3ee' : '#a855f7';
        c.fillRect(bx, 195 - bh, 10, bh);
      });
      c.strokeStyle = '#34d399';
      c.lineWidth = 2.5;
      c.beginPath();
      for (let x = 22; x < w - 22; x += 6) {
        const y = 262 + Math.sin(x * 0.045) * 20 + Math.cos(x * 0.11) * 9;
        if (x === 22) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    });

    const makePanoramaTex = (type) => makeCanvasTex(THREE, 512, 320, (c, w, h) => {
      c.fillStyle = '#030814';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(56, 189, 248, 0.10)';
      c.lineWidth = 1;
      for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      for (let y = 0; y < h; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      if (type === 'wave') {
        c.fillStyle = '#38bdf8';
        c.font = 'bold 18px Inter, sans-serif';
        c.fillText('RESONANCE WAVEFORM', 24, 34);
        [['#22d3ee', 0.035, 36, 145], ['#a855f7', 0.055, 28, 175], ['#34d399', 0.08, 18, 225]].forEach(([col, f, amp, cy]) => {
          c.strokeStyle = col; c.lineWidth = 3;
          c.beginPath();
          for (let x = 20; x < w - 20; x += 4) {
            const y = cy + Math.sin(x * f) * amp;
            if (x === 20) c.moveTo(x, y); else c.lineTo(x, y);
          }
          c.stroke();
        });
      } else if (type === 'dna') {
        c.fillStyle = '#c084fc';
        c.font = 'bold 18px Inter, sans-serif';
        c.fillText('HELIX SEQUENCE · ACTIVE', 24, 34);
        for (let x = 36; x < w - 36; x += 18) {
          const y1 = 170 + Math.sin(x * 0.038) * 76;
          const y2 = 170 - Math.sin(x * 0.038) * 76;
          c.strokeStyle = 'rgba(148, 163, 184, 0.45)';
          c.lineWidth = 2;
          c.beginPath(); c.moveTo(x, y1); c.lineTo(x, y2); c.stroke();
          c.fillStyle = '#22d3ee'; c.beginPath(); c.arc(x, y1, 5.5, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#a855f7'; c.beginPath(); c.arc(x, y2, 5.5, 0, Math.PI * 2); c.fill();
        }
      } else {
        c.fillStyle = '#34d399';
        c.font = 'bold 18px Inter, sans-serif';
        c.fillText('ENERGY MATRIX · OUTPUT', 24, 34);
        for (let r = 0; r < 5; r++) {
          for (let col = 0; col < 8; col++) {
            const v = (Math.sin(r * 1.4 + col * 0.9) + 1) * 0.5;
            c.fillStyle = v > 0.72 ? '#a855f7' : (v > 0.42 ? '#22d3ee' : '#0f3b4c');
            c.fillRect(36 + col * 56, 70 + r * 44, 46, 34);
          }
        }
      }
    });

    const safetyPanelTex = makeCanvasTex(THREE, 256, 256, (c, w) => {
      c.fillStyle = '#1f2937';
      c.fillRect(0, 0, w, w);
      c.fillStyle = '#eab308';
      c.fillRect(10, 10, w - 20, 28);
      c.fillStyle = '#111827';
      for (let x = -20; x < w + 20; x += 32) {
        c.beginPath(); c.moveTo(x, 10); c.lineTo(x + 14, 10); c.lineTo(x + 2, 38); c.lineTo(x - 12, 38); c.closePath(); c.fill();
      }
      c.fillStyle = '#facc15';
      c.beginPath(); c.arc(w * 0.5, 128, 52, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#111827';
      [0, 120, 240].forEach(deg => {
        const a1 = ((deg - 28) * Math.PI) / 180;
        const a2 = ((deg + 28) * Math.PI) / 180;
        c.beginPath(); c.moveTo(w * 0.5, 128); c.arc(w * 0.5, 128, 42, a1, a2); c.closePath(); c.fill();
      });
      c.fillStyle = '#facc15';
      c.beginPath(); c.arc(w * 0.5, 128, 13, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#111827';
      c.beginPath(); c.arc(w * 0.5, 128, 7, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e2e8f0';
      c.font = 'bold 20px Inter, sans-serif';
      c.textAlign = 'center';
      c.fillText('RAD · BIO MONITOR', w * 0.5, 218);
    });

    const waveScreenTex = makePanoramaTex('wave');
    const dnaScreenTex = makePanoramaTex('dna');
    const matrixScreenTex = makePanoramaTex('matrix');

    const em = (hex, factor = 0.85, extra = {}) => new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: calEmissive(factor),
      roughness: 0.25,
      metalness: 0.1,
      ...extra,
    });

    elev3d.scienceTex = {
      wallMat: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.14 }),
      floorMat: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.18 }),
      ceilMat: new THREE.MeshStandardMaterial({ color: 0x162032, roughness: 0.85, metalness: 0.10 }),
      frameDarkMat: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 }),
      steelMat: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.30, metalness: 0.78 }),
      cabinetMat: new THREE.MeshStandardMaterial({ color: 0x222d3f, roughness: 0.52, metalness: 0.42 }),
      benchTopMat: new THREE.MeshStandardMaterial({ color: 0x0d1117, roughness: 0.38, metalness: 0.28 }),
      glassMat: new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }),
      cyanEmissive: em(0x22d3ee, 0.85),
      mintEmissive: em(0x34d399, 0.85),
      purpleEmissive: em(0xa855f7, 0.85),
      amberEmissive: em(0xf59e0b, 0.85),
      whiteLightEmissive: em(0xe0f2fe, 0.72),
      stripLightMat: em(0xa5f3fc, 0.78),
      bubbleMat: em(0xe0f2fe, 0.72),
      beamCyanMat: em(0x22d3ee, 0.55, { transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
      beamPurpleMat: em(0xa855f7, 0.55, { transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }),
      liqCyanMat: em(0x22d3ee, 0.65, { transparent: true, opacity: 0.42, depthWrite: false }),
      liqMintMat: em(0x34d399, 0.65, { transparent: true, opacity: 0.42, depthWrite: false }),
      liqAmberMat: em(0xf59e0b, 0.65, { transparent: true, opacity: 0.42, depthWrite: false }),
      wireCyanMat: new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.78 }),
      wirePurpleMat: new THREE.MeshBasicMaterial({ color: 0xa855f7, wireframe: true, transparent: true, opacity: 0.78 }),
      accentPurpleMat: new THREE.MeshBasicMaterial({ color: 0xa855f7, wireframe: true, transparent: true, opacity: 0.65 }),
      holoCoreMat: em(0x38bdf8, 0.72, { transparent: true, opacity: 0.55 }),
      sharedScreenMat: new THREE.MeshStandardMaterial({ map: sharedScreenTex, emissive: 0xffffff, emissiveMap: sharedScreenTex, emissiveIntensity: calEmissive(0.70), roughness: 0.2 }),
      waveScreenMat: new THREE.MeshStandardMaterial({ map: waveScreenTex, emissive: 0xffffff, emissiveMap: waveScreenTex, emissiveIntensity: calEmissive(0.68), roughness: 0.2 }),
      dnaScreenMat: new THREE.MeshStandardMaterial({ map: dnaScreenTex, emissive: 0xffffff, emissiveMap: dnaScreenTex, emissiveIntensity: calEmissive(0.68), roughness: 0.2 }),
      matrixScreenMat: new THREE.MeshStandardMaterial({ map: matrixScreenTex, emissive: 0xffffff, emissiveMap: matrixScreenTex, emissiveIntensity: calEmissive(0.68), roughness: 0.2 }),
      safetyPanelMat: new THREE.MeshStandardMaterial({ map: safetyPanelTex, roughness: 0.42, metalness: 0.25 }),
    };
    return elev3d.scienceTex;
  }

  function buildRoomScience3D(room, w, h, d) {
    const st = getSciencePack3D();
    const g = new THREE.Group();
    const cells = Math.min(3, Math.max(1, room.width || 1));
    const innerW = cells === 1 ? 4.00 : (cells === 2 ? 8.25 : 12.75);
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

    const buildLabBench = (bw = 1.48, bd = 0.68) => {
      const bg = new THREE.Group();
      const bh = 0.86;
      addMesh(bg, new THREE.BoxGeometry(bw - 0.06, bh - 0.06, bd - 0.06), st.cabinetMat, 0, (bh - 0.06) * 0.5, 0);
      const drawers = Math.max(2, Math.round(bw / 0.48));
      const dw = (bw - 0.10) / drawers;
      for (let i = 0; i < drawers; i++) {
        const dx = -(bw - 0.10) * 0.5 + dw * (i + 0.5);
        addMesh(bg, new THREE.BoxGeometry(dw - 0.03, 0.18, 0.02), st.frameDarkMat, dx, bh - 0.18, bd * 0.5 - 0.02, false);
        addMesh(bg, new THREE.BoxGeometry(0.10, 0.018, 0.025), st.steelMat, dx, bh - 0.18, bd * 0.5, false);
        addMesh(bg, new THREE.BoxGeometry(dw - 0.03, 0.46, 0.02), st.frameDarkMat, dx, 0.28, bd * 0.5 - 0.02, false);
        addMesh(bg, new THREE.BoxGeometry(0.10, 0.018, 0.025), st.steelMat, dx, 0.46, bd * 0.5, false);
      }
      addMesh(bg, new THREE.BoxGeometry(bw, 0.055, bd), st.benchTopMat, 0, bh - 0.0275, 0);
      addMesh(bg, new THREE.BoxGeometry(bw - 0.04, 0.012, 0.014), st.cyanEmissive, 0, bh - 0.03, bd * 0.5 + 0.002, false);

      // Microscope
      const micro = new THREE.Group();
      micro.position.set(-bw * 0.28, bh, 0.02);
      addMesh(micro, new THREE.BoxGeometry(0.18, 0.03, 0.22), st.frameDarkMat, 0, 0.015, 0);
      addMesh(micro, new THREE.CylinderGeometry(0.025, 0.03, 0.26, 10), st.steelMat, 0, 0.14, -0.06).rotation.x = 0.2;
      addMesh(micro, new THREE.BoxGeometry(0.12, 0.018, 0.12), st.benchTopMat, 0, 0.11, 0.02);
      addMesh(micro, new THREE.CylinderGeometry(0.02, 0.02, 0.06, 10), st.frameDarkMat, 0, 0.18, 0.02);
      [-0.028, 0.028].forEach(ox => {
        const ep = addMesh(micro, new THREE.CylinderGeometry(0.014, 0.014, 0.10, 10), st.frameDarkMat, ox, 0.29, -0.01);
        ep.rotation.x = -0.55;
      });
      bg.add(micro);

      // Centrifuge
      const cent = new THREE.Group();
      cent.position.set(bw * 0.28, bh, -0.04);
      addMesh(cent, new THREE.CylinderGeometry(0.13, 0.15, 0.15, 16), st.steelMat, 0, 0.075, 0);
      addMesh(cent, new THREE.CylinderGeometry(0.11, 0.125, 0.04, 16), st.frameDarkMat, 0, 0.165, 0);
      addMesh(cent, new THREE.BoxGeometry(0.08, 0.03, 0.02), st.mintEmissive, 0, 0.08, 0.135, false);
      bg.add(cent);

      // Test tube rack
      const rack = new THREE.Group();
      rack.position.set(0.02, bh, 0.08);
      addMesh(rack, new THREE.BoxGeometry(0.28, 0.016, 0.09), st.steelMat, 0, 0.008, 0);
      addMesh(rack, new THREE.BoxGeometry(0.28, 0.014, 0.09), st.steelMat, 0, 0.095, 0);
      [-0.12, 0.12].forEach(px => addMesh(rack, new THREE.BoxGeometry(0.016, 0.095, 0.016), st.steelMat, px, 0.05, 0));
      const liqMats = [st.cyanEmissive, st.mintEmissive, st.purpleEmissive, st.cyanEmissive, st.mintEmissive];
      liqMats.forEach((lm, idx) => {
        const tx = -0.085 + idx * 0.042;
        addMesh(rack, new THREE.CylinderGeometry(0.011, 0.011, 0.11, 10), lm, tx, 0.068, 0, false);
        addMesh(rack, new THREE.CylinderGeometry(0.013, 0.013, 0.055, 10), st.glassMat, tx, 0.145, 0, false);
      });
      bg.add(rack);
      return bg;
    };

    const buildBioChamber = (tone = 'cyan', radius = 0.34, height = 2.15, phaseOffset = 0) => {
      const cg = new THREE.Group();
      const baseH = 0.28;
      const capH = 0.24;
      const glassH = height - baseH - capH;
      const emMat = tone === 'mint' ? st.mintEmissive : (tone === 'amber' ? st.amberEmissive : st.cyanEmissive);
      const liqMat = tone === 'mint' ? st.liqMintMat : (tone === 'amber' ? st.liqAmberMat : st.liqCyanMat);

      addMesh(cg, new THREE.CylinderGeometry(radius + 0.06, radius + 0.09, baseH, 24), st.frameDarkMat, 0, baseH * 0.5, 0);
      addMesh(cg, new THREE.TorusGeometry(radius + 0.02, 0.018, 10, 28), emMat, 0, baseH, 0, false).rotation.x = Math.PI * 0.5;
      addMesh(cg, new THREE.CylinderGeometry(radius + 0.05, radius + 0.07, capH, 24), st.frameDarkMat, 0, height - capH * 0.5, 0);
      addMesh(cg, new THREE.TorusGeometry(radius + 0.02, 0.016, 10, 28), emMat, 0, height - capH, 0, false).rotation.x = Math.PI * 0.5;

      for (let i = 0; i < 3; i++) {
        const ang = ((i * 120 + 30) * Math.PI) / 180;
        addMesh(cg, new THREE.CylinderGeometry(0.018, 0.018, glassH, 10), st.steelMat,
          Math.cos(ang) * (radius + 0.045), baseH + glassH * 0.5, Math.sin(ang) * (radius + 0.045));
      }
      addMesh(cg, new THREE.CylinderGeometry(radius * 0.86, radius * 0.86, glassH * 0.90, 22), liqMat, 0, baseH + glassH * 0.46, 0, false);
      addMesh(cg, new THREE.CylinderGeometry(radius, radius, glassH, 24, 1, true), st.glassMat, 0, baseH + glassH * 0.5, 0, false);

      const sampleBaseY = baseH + glassH * 0.52;
      const sample = addMesh(cg, new THREE.OctahedronGeometry(radius * 0.28, 0), emMat, 0, sampleBaseY, 0, false);
      elev3d.animRefs.push({ type: 'bob', mesh: sample, baseY: sampleBaseY, amp: 0.045, phase: phaseOffset });

      for (let i = 0; i < 6; i++) {
        const ang = i * 1.15 + phaseOffset;
        const r = radius * (0.28 + (i % 3) * 0.14);
        const b = addMesh(cg, new THREE.SphereGeometry(0.016 + (i % 2) * 0.008, 8, 8), st.bubbleMat,
          Math.cos(ang) * r, baseH + 0.2, Math.sin(ang) * r, false);
        elev3d.animRefs.push({
          type: 'bubble',
          mesh: b,
          minY: baseH + 0.06,
          maxY: baseH + glassH * 0.88,
          spd: 0.26 + (i % 3) * 0.08,
          phase: i * 0.21 + phaseOffset,
        });
      }

      addMesh(cg, new THREE.BoxGeometry(0.18, 0.10, 0.04), st.steelMat, 0, baseH * 0.55, radius + 0.08, false);
      addMesh(cg, new THREE.BoxGeometry(0.12, 0.04, 0.015), emMat, 0, baseH * 0.55, radius + 0.102, false);
      return cg;
    };

    const buildServerTerminal = (tw = 0.72, th = 2.02, td = 0.56) => {
      const sg = new THREE.Group();
      addMesh(sg, new THREE.BoxGeometry(tw, th, td), st.frameDarkMat, 0, th * 0.5, 0);
      addMesh(sg, new THREE.BoxGeometry(tw - 0.04, 0.06, td - 0.04), st.steelMat, 0, th + 0.03, 0);
      const grilleCount = 7;
      for (let i = 0; i < grilleCount; i++) {
        const gx = -(tw - 0.16) * 0.5 + (i / (grilleCount - 1)) * (tw - 0.16);
        addMesh(sg, new THREE.BoxGeometry(0.025, 0.62, 0.018), st.steelMat, gx, 0.42, td * 0.5 + 0.008, false);
      }
      const ledMats = [st.cyanEmissive, st.mintEmissive, st.purpleEmissive, st.cyanEmissive, st.mintEmissive];
      for (let i = 0; i < 5; i++) {
        addMesh(sg, new THREE.BoxGeometry(0.045, 0.022, 0.016), ledMats[i], -tw * 0.28 + i * (tw * 0.14), 0.86, td * 0.5 + 0.008, false);
      }
      addMesh(sg, new THREE.BoxGeometry(tw - 0.12, 0.56, 0.02), st.frameDarkMat, 0, 1.38, td * 0.5 + 0.01, false);
      addMesh(sg, new THREE.PlaneGeometry(tw - 0.18, 0.48), st.sharedScreenMat, 0, 1.38, td * 0.5 + 0.022, false);
      addMesh(sg, new THREE.BoxGeometry(tw - 0.16, 0.024, 0.016), st.cyanEmissive, 0, th - 0.12, td * 0.5 + 0.008, false);
      return sg;
    };

    const buildHoloTable = (shape = 'helix', radius = 0.62, height = 0.82, isPurple = false) => {
      const hg = new THREE.Group();
      const ringMat = isPurple ? st.purpleEmissive : st.cyanEmissive;
      const beamMat = isPurple ? st.beamPurpleMat : st.beamCyanMat;
      const wireMat = isPurple ? st.wirePurpleMat : st.wireCyanMat;

      addMesh(hg, new THREE.CylinderGeometry(radius * 0.72, radius * 0.88, height * 0.30, 8), st.frameDarkMat, 0, height * 0.15, 0);
      addMesh(hg, new THREE.CylinderGeometry(radius * 0.52, radius * 0.62, height * 0.52, 8), st.cabinetMat, 0, height * 0.52, 0);
      addMesh(hg, new THREE.CylinderGeometry(radius, radius * 0.90, height * 0.18, 8), st.steelMat, 0, height * 0.91, 0);
      addMesh(hg, new THREE.TorusGeometry(radius * 0.88, 0.018, 10, 32), ringMat, 0, 0.02, 0, false).rotation.x = Math.PI * 0.5;
      addMesh(hg, new THREE.TorusGeometry(radius * 0.76, 0.022, 10, 32), ringMat, 0, height + 0.012, 0, false).rotation.x = Math.PI * 0.5;
      addMesh(hg, new THREE.CylinderGeometry(radius * 0.72, radius * 0.30, 0.92, 24, 1, true), beamMat, 0, height + 0.46, 0, false);

      const holoGroup = new THREE.Group();
      const baseY = height + 0.58;
      holoGroup.position.set(0, baseY, 0);

      if (shape === 'globe') {
        holoGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 0.54, 1), wireMat));
        const r1 = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.72, 0.014, 8, 42), st.accentPurpleMat);
        r1.rotation.x = Math.PI / 2.6;
        const r2 = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.62, 0.010, 8, 36), wireMat);
        r2.rotation.y = Math.PI / 3;
        const core = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.46, radius * 0.24, radius * 0.30), st.holoCoreMat);
        holoGroup.add(r1, r2, core);
      } else if (shape === 'ico') {
        holoGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 0.46, 0), wireMat));
        holoGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.28, 0), st.accentPurpleMat));
      } else {
        for (let i = 0; i < 16; i++) {
          const ang = (i / 15) * Math.PI * 2.2;
          const yy = -0.34 + (i / 15) * 0.68;
          const rr = radius * 0.32;
          const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), st.cyanEmissive);
          s1.position.set(Math.cos(ang) * rr, yy, Math.sin(ang) * rr);
          const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), st.purpleEmissive);
          s2.position.set(-Math.cos(ang) * rr, yy, -Math.sin(ang) * rr);
          holoGroup.add(s1, s2);
        }
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.48, 0.010, 8, 32), wireMat);
        ring.rotation.x = Math.PI * 0.5;
        holoGroup.add(ring);
      }
      hg.add(holoGroup);
      elev3d.animRefs.push({ type: 'holo', mesh: holoGroup, baseY, spd: shape === 'globe' ? 0.38 : 0.65 });
      return hg;
    };

    const buildSafetyPanel = () => {
      const pg = new THREE.Group();
      addMesh(pg, new THREE.BoxGeometry(0.05, 0.54, 0.48), st.frameDarkMat, 0, 0, 0);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.48), st.safetyPanelMat);
      face.rotation.y = Math.PI * 0.5;
      face.position.set(0.028, 0, 0);
      pg.add(face);
      addMesh(pg, new THREE.BoxGeometry(0.03, 0.04, 0.16), st.mintEmissive, 0.025, 0.29, 0, false);
      return pg;
    };

    const buildLabLightBar = (len = 1.95) => {
      const lg = new THREE.Group();
      [-len * 0.38, len * 0.38].forEach(ox => {
        addMesh(lg, new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), st.steelMat, ox, -0.13, 0, false);
      });
      addMesh(lg, new THREE.BoxGeometry(len, 0.05, 0.24), st.frameDarkMat, 0, -0.26, 0, false);
      addMesh(lg, new THREE.BoxGeometry(len - 0.10, 0.018, 0.045), st.stripLightMat, 0, -0.29, -0.055, false);
      addMesh(lg, new THREE.BoxGeometry(len - 0.10, 0.018, 0.045), st.stripLightMat, 0, -0.29, 0.055, false);
      return lg;
    };

    const buildFumeHood = () => {
      const fg = new THREE.Group();
      const fw = 1.12, fd = 0.72;
      addMesh(fg, new THREE.BoxGeometry(fw, 0.84, fd), st.cabinetMat, 0, 0.42, 0);
      addMesh(fg, new THREE.BoxGeometry(fw, 0.05, fd), st.benchTopMat, 0, 0.865, 0);
      addMesh(fg, new THREE.BoxGeometry(0.06, 1.12, fd), st.steelMat, -fw * 0.5 + 0.03, 1.45, 0);
      addMesh(fg, new THREE.BoxGeometry(0.06, 1.12, fd), st.steelMat, fw * 0.5 - 0.03, 1.45, 0);
      addMesh(fg, new THREE.BoxGeometry(fw, 1.12, 0.06), st.frameDarkMat, 0, 1.45, -fd * 0.5 + 0.03);
      addMesh(fg, new THREE.BoxGeometry(fw, 0.24, fd), st.frameDarkMat, 0, 2.08, 0);
      addMesh(fg, new THREE.CylinderGeometry(0.11, 0.13, 0.62, 16), st.steelMat, 0, 2.50, -0.10);
      addMesh(fg, new THREE.BoxGeometry(fw - 0.16, 0.025, 0.08), st.whiteLightEmissive, 0, 1.94, 0, false);
      addMesh(fg, new THREE.BoxGeometry(fw - 0.12, 0.66, 0.02), st.glassMat, 0, 1.56, fd * 0.5 - 0.03, false);
      addMesh(fg, new THREE.BoxGeometry(fw - 0.10, 0.03, 0.035), st.steelMat, 0, 1.23, fd * 0.5 - 0.03, false);
      addMesh(fg, new THREE.CylinderGeometry(0.04, 0.04, 0.16, 12), st.mintEmissive, -0.22, 0.97, -0.05, false);
      addMesh(fg, new THREE.CylinderGeometry(0.035, 0.035, 0.13, 12), st.purpleEmissive, 0.12, 0.955, 0.02, false);
      return fg;
    };

    const buildLabStool = () => {
      const sg = new THREE.Group();
      addMesh(sg, new THREE.CylinderGeometry(0.19, 0.19, 0.055, 18), st.frameDarkMat, 0, 0.56, 0);
      addMesh(sg, new THREE.CylinderGeometry(0.028, 0.028, 0.44, 12), st.steelMat, 0, 0.32, 0);
      addMesh(sg, new THREE.TorusGeometry(0.16, 0.012, 8, 24), st.steelMat, 0, 0.22, 0, false).rotation.x = Math.PI * 0.5;
      for (let i = 0; i < 4; i++) {
        const ang = ((i * 90 + 45) * Math.PI) / 180;
        const leg = addMesh(sg, new THREE.CylinderGeometry(0.016, 0.016, 0.24, 8), st.frameDarkMat,
          Math.cos(ang) * 0.13, 0.09, Math.sin(ang) * 0.13);
        leg.rotation.z = -Math.cos(ang) * 0.9;
        leg.rotation.x = Math.sin(ang) * 0.9;
      }
      return sg;
    };

    const buildWallDisplay = (scrMat, dw = 1.65, dh = 0.95) => {
      const dg = new THREE.Group();
      addMesh(dg, new THREE.BoxGeometry(dw + 0.08, dh + 0.08, 0.045), st.frameDarkMat, 0, 0, 0);
      addMesh(dg, new THREE.PlaneGeometry(dw, dh), scrMat, 0, 0, 0.026, false);
      return dg;
    };

    const safetyPanel = buildSafetyPanel();
    safetyPanel.position.set(0.03, 1.48, 1.25);
    root.add(safetyPanel);

    if (cells === 1) {
      const bench = buildLabBench(1.52, 0.68);
      bench.position.set(1.18, 0, 0.42);
      const chamber = buildBioChamber('cyan', 0.34, 2.15, 0);
      chamber.position.set(2.62, 0, 0.44);
      const term = buildServerTerminal(0.72, 2.02, 0.56);
      term.position.set(3.48, 0, 0.34);
      const holo = buildHoloTable('helix', 0.58, 0.80, false);
      holo.position.set(1.95, 0, 2.28);
      const lb = buildLabLightBar(1.95);
      lb.position.set(2.00, clearH, 1.55);
      root.add(bench, chamber, term, holo, lb);
    } else if (cells === 2) {
      const b1 = buildLabBench(1.22, 0.68);
      b1.position.set(0.76, 0, 0.42);
      const b2 = buildLabBench(1.22, 0.68);
      b2.position.set(2.06, 0, 0.42);
      const hood = buildFumeHood();
      hood.position.set(3.34, 0, 0.42);
      const c1 = buildBioChamber('cyan', 0.33, 2.10, 0.4);
      c1.position.set(1.38, 0, 2.25);
      const c2 = buildBioChamber('mint', 0.33, 2.10, 1.9);
      c2.position.set(2.58, 0, 2.25);
      addMesh(root, new THREE.BoxGeometry(0.42, 0.14, 3.60), st.frameDarkMat, 4.125, 2.66, 1.90);
      addMesh(root, new THREE.BoxGeometry(0.18, 0.03, 3.40), st.cyanEmissive, 4.125, 2.58, 1.90, false);
      const t1 = buildServerTerminal(0.76, 2.02, 0.56);
      t1.position.set(4.92, 0, 0.34);
      const t2 = buildServerTerminal(0.76, 2.02, 0.56);
      t2.position.set(7.52, 0, 0.34);
      const wallBoard = buildWallDisplay(st.waveScreenMat, 1.56, 0.92);
      wallBoard.position.set(6.22, 1.56, 0.09);
      const bigHolo = buildHoloTable('ico', 0.72, 0.82, true);
      bigHolo.position.set(6.22, 0, 2.25);
      const st1 = buildLabStool();
      st1.position.set(5.26, 0, 2.65);
      const st2 = buildLabStool();
      st2.position.set(7.18, 0, 2.65);
      root.add(b1, b2, hood, c1, c2, t1, t2, wallBoard, bigHolo, st1, st2);
      [2.0, 6.25].forEach(lx => {
        const lb = buildLabLightBar(2.15);
        lb.position.set(lx, clearH, 1.55);
        root.add(lb);
      });
    } else {
      const tones = ['cyan', 'mint', 'amber'];
      [0.86, 1.88, 2.90].forEach((cx, i) => {
        const ch = buildBioChamber(tones[i], 0.36, 2.32, i * 1.1);
        ch.position.set(cx, 0, 0.48);
        root.add(ch);
      });
      const monConsole = buildLabBench(1.24, 0.58);
      monConsole.position.set(1.88, 0, 2.18);
      const megaHolo = buildHoloTable('globe', 0.96, 0.84, false);
      megaHolo.position.set(6.375, 0, 2.25);
      const s1 = buildWallDisplay(st.waveScreenMat, 1.16, 0.92);
      s1.position.set(5.12, 1.62, 0.09);
      const s2 = buildWallDisplay(st.dnaScreenMat, 1.24, 1.02);
      s2.position.set(6.375, 1.62, 0.09);
      const s3 = buildWallDisplay(st.matrixScreenMat, 1.16, 0.92);
      s3.position.set(7.63, 1.62, 0.09);
      addMesh(root, new THREE.BoxGeometry(3.55, 0.42, 0.48), st.cabinetMat, 6.375, 0.21, 0.32);

      const lBenchBack = buildLabBench(1.92, 0.68);
      lBenchBack.position.set(9.86, 0, 0.42);
      const lBenchSide = buildLabBench(0.68, 1.32);
      lBenchSide.position.set(12.24, 0, 1.02);
      const laser = new THREE.Group();
      laser.position.set(9.55, 0.86, 0.42);
      addMesh(laser, new THREE.BoxGeometry(0.32, 0.16, 0.24), st.frameDarkMat, 0, 0.08, 0);
      addMesh(laser, new THREE.CylinderGeometry(0.032, 0.038, 0.38, 14), st.steelMat, 0.26, 0.12, 0).rotation.z = Math.PI * 0.5;
      addMesh(laser, new THREE.CylinderGeometry(0.012, 0.012, 0.56, 8), st.purpleEmissive, 0.72, 0.12, 0, false).rotation.z = Math.PI * 0.5;
      const srv1 = buildServerTerminal(0.84, 2.26, 0.62);
      srv1.position.set(9.72, 0, 2.22);
      const srv2 = buildServerTerminal(0.84, 2.26, 0.62);
      srv2.position.set(10.76, 0, 2.22);
      root.add(monConsole, megaHolo, s1, s2, s3, lBenchBack, lBenchSide, laser, srv1, srv2);
      [2.0, 6.375, 10.75].forEach(lx => {
        const lb = buildLabLightBar(2.25);
        lb.position.set(lx, clearH, 1.55);
        root.add(lb);
      });
    }

    const pLight = new THREE.PointLight(0x7dd3fc, cells === 3 ? 0.95 : 0.78, 9.5 + (cells - 1) * 3.5);
    pLight.position.set(innerW * 0.5, clearH - 0.50, depth * 0.48);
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

  return {
    buildRoomQuarters3D,
    buildRoomMedbay3D,
    buildRoomScience3D,
  };
}
