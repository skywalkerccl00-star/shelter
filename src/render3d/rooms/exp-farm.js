// Auto-ported from uploads/房间1.zip (ShelterFarm) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createFarm3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  function buildRoomFarm3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const _roomMode = (room.mode === 'sanitize' ? 'sanitize' : 'growing');
    const _roomLevel = Math.max(1, Math.min(3, Math.round(room.level || 1)));

    // Build shared materials/textures inside local scope (fast cached via Vault 42 room rebuild keys)
    const SPEC = {
        clearH: 2.80,
        slabThick: 0.20,
        totalH: 3.00,
        depth: 4.00,
        wallThick: 0.25,
        doorCenterZ: 2.45,
        doorWidth: 1.10,
        doorHeight: 2.15,
        doorRearEnd: 1.90,
        doorFrontStart: 3.00,
        doorThickness: 0.06,
        doorOpenRatio: 0.85,
        backGap: 0.05,
        floorY: 0.00,
        floorBaseTopY: -0.025,
        dividerY: 0.005,
        drainY: 0.012,
        thresholdY: 0.016,
        refHumanRingY: 0.032
      };

      const CELL_CONFIGS = [
        { cells: 1, innerW: 4.00, outerW: 4.50, lightMode: 'white', title: '1格 一级白光基础菜园', offsetX: -12.00 },
        { cells: 2, innerW: 8.25, outerW: 8.75, lightMode: 'redblue', title: '2格 二级红蓝光高效菜园', offsetX: -4.25 },
        { cells: 3, innerW: 12.75, outerW: 13.25, lightMode: 'redpurple', title: '3格 三级红紫光植物工厂', offsetX: 8.75 }
      ];

      const state = {
        viewMode: 'all',          // '1' | '2' | '3' | 'all'
        farmMode: 'growing',      // 'growing' | 'sanitize'
        surfaceStyle: 'greenhouse', // 'greenhouse' | 'white'
        showRefHuman: true,
        showRulers: true,
        emissiveIntensity: calEmissive(0.75),
        panelExpanded: true
      };

      const registry = {
        doors: [],
        drums: [],
        growMats: [],
        roomPointLights: [],
        emissiveMats: [],
        roomWallMats: [],
        floorMats: [],
        ceilingMats: []
      };

      const refHumanGroups = [];
      const rulerGroups = [];


      // ============================================================
      // 3. 程序化 Canvas 纹理
      // ============================================================
      function makeTexture(w, h, drawFn, repeatX = 1, repeatY = 1) {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        drawFn(ctx, w, h);
        const tex = new THREE.CanvasTexture(canvas);
        tex.encoding = THREE.sRGBEncoding;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.needsUpdate = true;
        return tex;
      }

      // 无菌温室浅白/淡薄荷护墙板
      const farmWallTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#e6eeec';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#cfe0db';
        ctx.fillRect(0, h * 0.54, w, h * 0.46);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(0, h * 0.52, w, 8);
        ctx.strokeStyle = 'rgba(100, 128, 120, 0.30)';
        ctx.lineWidth = 3;
        for (let x = 0; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y <= h; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      }, 2, 1);

      // 洁净防滑浅灰地坪
      const farmFloorTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#cbd5d1';
        ctx.fillRect(0, 0, w, h);
        const s = 64;
        for (let y = 0; y < h; y += s) {
          for (let x = 0; x < w; x += s) {
            const alt = ((x / s + y / s) % 2) === 0;
            ctx.fillStyle = alt ? '#c4d0cb' : '#b8c6c0';
            ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
          }
        }
        ctx.strokeStyle = '#92a59d';
        ctx.lineWidth = 2;
        for (let i = 0; i <= w; i += s) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
        }
      }, 2, 2);

      // 排水格栅纹理
      const drainTex = makeTexture(256, 64, (ctx, w, h) => {
        ctx.fillStyle = '#253130';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#94a3a0';
        for (let x = 6; x < w; x += 16) ctx.fillRect(x, 6, 8, h - 12);
      }, 3, 1);

      // 黄黑门槛条纹理
      const hazardStripeTex = makeTexture(256, 64, (ctx, w, h) => {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#14171c';
        for (let x = -h; x < w + h; x += 36) {
          ctx.beginPath();
          ctx.moveTo(x, h); ctx.lineTo(x + 18, h);
          ctx.lineTo(x + 18 + h * 0.75, 0); ctx.lineTo(x + h * 0.75, 0);
          ctx.closePath(); ctx.fill();
        }
      }, 4, 1);

      // 水肥 EC/pH 环控面板
      const envCanvas = document.createElement('canvas');
      envCanvas.width = 256;
      envCanvas.height = 160;
      const envCtx = envCanvas.getContext('2d');
      function drawFarmEnv(isSanitize) {
        envCtx.fillStyle = '#0d1a16';
        envCtx.fillRect(0, 0, 256, 160);
        envCtx.strokeStyle = isSanitize ? '#f59e0b' : '#34d399';
        envCtx.lineWidth = 4;
        envCtx.strokeRect(6, 6, 244, 148);
        envCtx.fillStyle = '#94a3b8';
        envCtx.font = 'bold 15px Inter, sans-serif';
        envCtx.fillText(isSanitize ? 'SANITIZE / UV MODE' : 'HYDROPONIC MONITOR', 18, 32);
        envCtx.fillStyle = isSanitize ? '#fbbf24' : '#34d399';
        envCtx.font = 'bold 26px monospace';
        envCtx.fillText('pH 6.0 / EC 1.8', 18, 82);
        envCtx.fillStyle = '#a7f3d0';
        envCtx.font = 'bold 24px monospace';
        envCtx.fillText(isSanitize ? '20°C / 48% DRY' : '23°C / 72% RH', 18, 126);
      }
      drawFarmEnv(false);
      const envTex = new THREE.CanvasTexture(envCanvas);
      envTex.encoding = THREE.sRGBEncoding;

      // 3格中格：产量与光合效率监控大屏
      const yieldTex = makeTexture(640, 300, (ctx, w, h) => {
        ctx.fillStyle = '#120b18';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 5;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.fillStyle = '#9333ea';
        ctx.fillRect(14, 14, w - 28, 44);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 22px Inter, PingFang SC, sans-serif';
        ctx.fillText('植物工厂产量与光合效率监控 · FULL SPECTRUM', 24, 44);

        ctx.fillStyle = '#f472b6';
        ctx.font = 'bold 24px monospace';
        ctx.fillText('YIELD: 148.6 kg/wk', 28, 102);
        ctx.fillStyle = '#c084fc';
        ctx.fillText('PPFD: 420 μmol/m²/s', 320, 102);

        // 生长曲线
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 18; i++) {
          const x = 36 + i * 32;
          const y = 250 - Math.pow(i / 17, 1.2) * 115 - Math.sin(i * 0.9) * 8;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 18; i++) {
          const x = 36 + i * 32;
          const y = 230 - Math.sin(i * 0.5) * 42;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      function makeLabelSprite(text, bgColor = 'rgba(14,21,20,0.88)', textColor = '#a7f3d0', borderColor = 'rgba(52,211,153,0.68)') {
        const canvas = document.createElement('canvas');
        canvas.width = 360;
        canvas.height = 72;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = bgColor;
        ctx.beginPath(); ctx.roundRect(6, 6, 348, 60, 14); ctx.fill();
        ctx.strokeStyle = borderColor; ctx.lineWidth = 4; ctx.stroke();
        ctx.fillStyle = textColor;
        ctx.font = 'bold 25px Inter, PingFang SC, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, 180, 38);
        const tex = new THREE.CanvasTexture(canvas);
        tex.encoding = THREE.sRGBEncoding;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
        sp.scale.set(1.85, 0.37, 1);
        sp.renderOrder = 10;
        return sp;
      }

      // ============================================================
      // 4. 共享材质库
      // ============================================================
      const mats = {
        aluminum: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.78, roughness: 0.28 }),
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x2a3533, metalness: 0.72, roughness: 0.42 }),
        pvcWhite: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.05 }),
        leafColors: [
          new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.68 }),
          new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.65 }),
          new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 }),
          new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.66 })
        ],
        tankBody: new THREE.MeshStandardMaterial({
          color: 0xe0f2fe, transparent: true, opacity: 0.56, roughness: 0.28, metalness: 0.05, depthWrite: false
        }),
        nutrientWater: new THREE.MeshStandardMaterial({
          color: 0x38bdf8, transparent: true, opacity: 0.72, roughness: 0.16, metalness: 0.1
        }),
        crate: new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.58, metalness: 0.1 }),
        safetyYellow: new THREE.MeshStandardMaterial({ color: 0xd99100, metalness: 0.22, roughness: 0.46 }),
        drain: new THREE.MeshStandardMaterial({
          map: drainTex, roughness: 0.42, metalness: 0.75,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
        }),
        hazard: new THREE.MeshStandardMaterial({
          map: hazardStripeTex, roughness: 0.65, metalness: 0.1,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        }),
        purpleFloor: new THREE.MeshBasicMaterial({
          color: 0x9333ea, transparent: true, opacity: 0.34,
          polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
        })
      };

      function getSpectrumColors(lightMode, idx = 0) {
        if (lightMode === 'white') return 0xf8fafc;
        if (lightMode === 'redblue') return idx % 2 === 0 ? 0xef4444 : 0x3b82f6;
        return idx % 2 === 0 ? 0xec4899 : 0xa855f7;
      }

      function makeGrowMat(colorHex) {
        const m = new THREE.MeshStandardMaterial({
          color: colorHex, emissive: colorHex, emissiveIntensity: state.emissiveIntensity, roughness: 0.22
        });
        registry.growMats.push(m);
        registry.emissiveMats.push(m);
        return m;
      }

      function createRoomMaterials() {
        const wallMat = new THREE.MeshStandardMaterial({ map: farmWallTex, color: 0xffffff, roughness: 0.68, metalness: 0.05 });
        const floorMat = new THREE.MeshStandardMaterial({ map: farmFloorTex, color: 0xffffff, roughness: 0.78, metalness: 0.06 });
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0xdbe4e2, roughness: 0.85, metalness: 0.05 });
        registry.roomWallMats.push(wallMat);
        registry.floorMats.push(floorMat);
        registry.ceilingMats.push(ceilMat);
        return { wallMat, floorMat, ceilMat };
      }

      // ============================================================
      // 6. 五大核心子构件构建函数
      // ============================================================

      /**
       * 1) buildSquareRack(lightMode, tiers) — 方形多层水培种植架 + 对应光谱 LED 灯带
       */
      function buildSquareRack(lightMode = 'white', tiers = 3) {
        const g = new THREE.Group();
        const w = 1.56, d = 0.56;
        const h = tiers === 4 ? 2.18 : 1.76;

        // 四角铝型材立柱
        [-w / 2 + 0.03, w / 2 - 0.03].forEach((x) => {
          [-d / 2 + 0.03, d / 2 - 0.03].forEach((z) => {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, 0.045), mats.aluminum);
            post.position.set(x, h / 2, z); post.castShadow = true;
            g.add(post);
          });
        });

        const stepY = (h - 0.28) / tiers;
        for (let t = 0; t < tiers; t++) {
          const y = 0.22 + t * stepY;
          // 白色 PVC 水培种植槽
          const tray = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.09, d - 0.06), mats.pvcWhite);
          tray.position.y = y; tray.castShadow = true; tray.receiveShadow = true;
          g.add(tray);

          // 饱满翠绿生菜/叶菜低模簇
          for (let c = 0; c < 6; c++) {
            const px = -w / 2 + 0.22 + c * ((w - 0.44) / 5);
            const leafMat = mats.leafColors[(t + c) % mats.leafColors.length];
            const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + (c % 2) * 0.015, 0), leafMat);
            head.scale.set(1.0, 0.72, 1.0);
            head.position.set(px, y + 0.11, (c % 2 === 0 ? -0.08 : 0.08));
            g.add(head);
          }

          // 每层顶部对应的光谱 LED 生长灯带
          const colHex = getSpectrumColors(lightMode, t);
          const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.025, 0.08), makeGrowMat(colHex));
          ledStrip.position.set(0, y + stepY - 0.08, 0);
          g.add(ledStrip);
        }
        return g;
      }

      /**
       * 2) buildDrumHydroponic(lightMode) — 滚筒型旋转水培塔 + 中心发光光谱灯管
       */
      function buildDrumHydroponic(lightMode = 'white') {
        const g = new THREE.Group();
        const r = 0.42;
        const len = 1.08;

        // 白色重型落地支架
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.78), mats.pvcWhite);
        base.position.y = 0.04; base.castShadow = true;
        g.add(base);

        [-0.38, 0.38].forEach((x) => {
          const stand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, 0.08), mats.aluminum);
          stand.position.set(x, 0.60, 0);
          g.add(stand);
        });

        // 缓慢自转的多面体栽培滚筒（横置）
        const drumPivot = new THREE.Group();
        drumPivot.position.set(0, 1.14, 0);
        g.add(drumPivot);

        const drumShell = new THREE.Mesh(
          new THREE.CylinderGeometry(r, r, len, 10, 1, true),
          new THREE.MeshStandardMaterial({ color: 0xf1f5f9, side: THREE.DoubleSide, roughness: 0.48, transparent: true, opacity: 0.85 })
        );
        drumShell.rotation.z = Math.PI / 2;
        drumPivot.add(drumShell);

        // 环绕筒面的翠绿叶菜簇
        const ringCount = 3;
        for (let ri = 0; ri < ringCount; ri++) {
          const xPos = -0.34 + ri * 0.34;
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + ri * 0.3;
            const leaf = new THREE.Mesh(
              new THREE.DodecahedronGeometry(0.095, 0),
              mats.leafColors[(i + ri) % mats.leafColors.length]
            );
            leaf.position.set(xPos, Math.sin(a) * (r + 0.02), Math.cos(a) * (r + 0.02));
            drumPivot.add(leaf);
          }
        }
        registry.drums.push(drumPivot);

        // 中心贯穿发光灯管（随房间等级切换白光 / 红蓝 / 红紫）
        const tubeMat = makeGrowMat(getSpectrumColors(lightMode, 0));
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len + 0.14, 12), tubeMat);
        tube.rotation.z = Math.PI / 2;
        tube.position.set(0, 1.14, 0);
        g.add(tube);

        if (lightMode !== 'white') {
          const tube2 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len + 0.10, 10), makeGrowMat(getSpectrumColors(lightMode, 1)));
          tube2.rotation.z = Math.PI / 2;
          tube2.position.set(0, 1.14, 0.06);
          g.add(tube2);
        }

        return g;
      }

      /**
       * 3) buildNutrientTank() — 半透明营养液循环水箱 + 水泵与输液管
       */
      function buildNutrientTank(tall = false) {
        const g = new THREE.Group();
        const h = tall ? 1.56 : 0.88;
        const r = tall ? 0.36 : 0.32;
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), mats.tankBody);
        tank.position.y = h / 2;
        const liquid = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.03, r - 0.03, h * 0.72, 16), mats.nutrientWater);
        liquid.position.y = h * 0.37;
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.22), mats.darkSteel);
        pump.position.set(r + 0.12, 0.09, 0);
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h + 0.2, 8), mats.aluminum);
        pipe.position.set(r + 0.12, h / 2 + 0.08, 0);
        g.add(tank, liquid, pump, pipe);
        return g;
      }

      /**
       * 4) buildHarvestCart() — 双层不锈钢采收分拣推车 + 鲜绿叶菜周转筐
       */
      function buildHarvestCart() {
        const g = new THREE.Group();
        [0.24, 0.72].forEach((y) => {
          const deck = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 0.52), mats.aluminum);
          deck.position.y = y; g.add(deck);
        });
        [-0.38, 0.38].forEach((x) => {
          [-0.22, 0.22].forEach((z) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8), mats.aluminum);
            leg.position.set(x, 0.36, z); g.add(leg);
          });
        });
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.38), mats.crate);
        crate.position.set(0, 0.83, 0); g.add(crate);
        for (let i = 0; i < 4; i++) {
          const v = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), mats.leafColors[i % mats.leafColors.length]);
          v.position.set(-0.16 + i * 0.11, 0.96, (i % 2 === 0 ? -0.05 : 0.05));
          g.add(v);
        }
        return g;
      }

      /**
       * 5) buildFarmEnvPanel() & buildGrowLightBar() — 环控面板 & 顶置植物灯槽
       */
      function buildFarmEnvPanel() {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.56), mats.darkSteel);
        const scrMat = new THREE.MeshStandardMaterial({
          map: envTex, emissiveMap: envTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.25,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.30), scrMat);
        face.rotation.y = Math.PI / 2;
        face.position.x = 0.062;
        g.add(box, face);
        registry.emissiveMats.push(scrMat);
        return g;
      }

      function buildGrowLightBar(lightMode = 'white', len = 2.4) {
        const g = new THREE.Group();
        const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.24), mats.darkSteel);
        const strip1 = new THREE.Mesh(new THREE.BoxGeometry(len - 0.12, 0.03, 0.06), makeGrowMat(getSpectrumColors(lightMode, 0)));
        strip1.position.set(0, -0.038, -0.06);
        const strip2 = new THREE.Mesh(new THREE.BoxGeometry(len - 0.12, 0.03, 0.06), makeGrowMat(getSpectrumColors(lightMode, 1)));
        strip2.position.set(0, -0.038, 0.06);
        g.add(housing, strip1, strip2);
        return g;
      }

      function buildPartitionMarker(xCenter) {
        const g = new THREE.Group();
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(SPEC.wallThick, SPEC.depth), mats.purpleFloor);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(xCenter, SPEC.dividerY, SPEC.depth / 2);
        strip.renderOrder = 1;
        g.add(strip);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(xCenter - SPEC.wallThick / 2, 0.02, 0.02),
          new THREE.Vector3(xCenter - SPEC.wallThick / 2, 0.02, SPEC.depth),
          new THREE.Vector3(xCenter - SPEC.wallThick / 2, SPEC.clearH, SPEC.depth),
          new THREE.Vector3(xCenter + SPEC.wallThick / 2, SPEC.clearH, SPEC.depth),
          new THREE.Vector3(xCenter + SPEC.wallThick / 2, 0.02, SPEC.depth),
          new THREE.Vector3(xCenter + SPEC.wallThick / 2, 0.02, 0.02)
        ]);
        const line = new THREE.Line(lineGeo, new THREE.LineDashedMaterial({ color: 0xa855f7, dashSize: 0.18, gapSize: 0.12 }));
        line.computeLineDistances();
        g.add(line);
        return g;
      }

      function buildRefHuman() {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65, metalness: 0.1 });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 24), new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = SPEC.refHumanRingY; ring.renderOrder = 4;
        const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.80, 10), bodyMat); legs.position.y = 0.42;
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.56, 12), bodyMat); torso.position.y = 1.08;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 14), bodyMat); head.position.y = 1.52;
        g.add(ring, legs, torso, head);
        return g;
      }

      function buildRoomRulers(cfg) {
        const g = new THREE.Group();
        const zFront = SPEC.depth + 0.58;
        const p1 = new THREE.Vector3(-SPEC.wallThick, 0.03, zFront);
        const p2 = new THREE.Vector3(cfg.innerW + SPEC.wallThick, 0.03, zFront);
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), new THREE.LineBasicMaterial({ color: 0x34d399 })));
        const sp = makeLabelSprite(`${cfg.cells}格 外宽 ${cfg.outerW.toFixed(2)}m (净 ${cfg.innerW.toFixed(2)}m)`);
        sp.position.set(cfg.innerW / 2, 0.22, zFront);
        g.add(sp);
        return g;
      }

      // ============================================================
      // 7. 房间外壳与 1/2/3 格三级光谱精确布局
      // ============================================================
      function buildRoomShell(cfg, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey) {
        const _lm = cfg.lightMode;
        void _lm;
        const root = new THREE.Group();
        root.position.x = cfg.offsetX;
        const { wallMat, floorMat, ceilMat } = createRoomMaterials();

        const floorBase = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, 0.175, SPEC.depth + 0.25), mats.darkSteel);
        floorBase.position.set(cfg.innerW / 2, -0.1125, SPEC.depth / 2 - 0.125);
        floorBase.receiveShadow = true; root.add(floorBase);

        const backWall = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, SPEC.clearH, SPEC.wallThick), wallMat);
        backWall.position.set(cfg.innerW / 2, SPEC.clearH / 2, -SPEC.wallThick / 2);
        backWall.castShadow = true; backWall.receiveShadow = true; root.add(backWall);

        addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
          originMode: 'corner',
          innerW: cfg.innerW,
          outerW: cfg.outerW,
          depth: SPEC.depth,
          clearH: SPEC.clearH,
          wallThick: SPEC.wallThick,
          floorMat,
          ceilMat,
        });
        root.add(buildAirlockSideWall3D(THREE, elev3d, {
          side: 'left',
          xCenter: -SPEC.wallThick * 0.5,
          wallMat,
          wallThick: SPEC.wallThick,
          clearH: SPEC.clearH,
          depth: SPEC.depth,
          zOrigin: 0,
          includeDoor: hasAdjLeft,
          doorKey: leftDoorKey,
          canOpen: hasAdjLeft,
        }));
        root.add(buildAirlockSideWall3D(THREE, elev3d, {
          side: 'right',
          xCenter: cfg.innerW + SPEC.wallThick * 0.5,
          wallMat,
          wallThick: SPEC.wallThick,
          clearH: SPEC.clearH,
          depth: SPEC.depth,
          zOrigin: 0,
          includeDoor: false,
          doorKey: rightDoorKey,
          canOpen: hasAdjRight,
        }));

        const titleBorder = cfg.lightMode === 'white' ? 'rgba(248,250,252,0.8)' : cfg.lightMode === 'redblue' ? 'rgba(59,130,246,0.85)' : 'rgba(236,72,153,0.85)';
        void titleBorder;

        if (cfg.cells === 1) {
          // ■ 1格（一级白光基础菜园）
          const env = buildFarmEnvPanel(); env.position.set(0.025, 1.48, 1.25); root.add(env);

          const sq = buildSquareRack('white', 3); sq.position.set(1.18, 0, 0.42);
          const dr = buildDrumHydroponic('white'); dr.position.set(3.16, 0, 0.68);
          const tank = buildNutrientTank(false); tank.position.set(1.18, 0, 2.25);
          const cart = buildHarvestCart(); cart.position.set(2.88, 0, 2.25);
          const light = buildGrowLightBar('white', 2.6); light.position.set(2.00, SPEC.clearH - 0.14, 1.65);
          root.add(sq, dr, tank, cart, light);

          
        } else if (cfg.cells === 2) {
          // ■ 2格（二级红蓝光高效菜园）
          root.add(buildPartitionMarker(4.125));
          const env = buildFarmEnvPanel(); env.position.set(0.025, 1.48, 1.25); root.add(env);

          const sq1 = buildSquareRack('redblue', 3); sq1.position.set(1.08, 0, 0.42);
          const sq2 = buildSquareRack('redblue', 3); sq2.position.set(2.90, 0, 0.42);
          const drain = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.012, 0.24), mats.drain);
          drain.position.set(2.00, SPEC.drainY, 1.45); drain.renderOrder = 2;
          root.add(sq1, sq2, drain);

          // 中线跨接不锈钢供液主管
          const pipeMid = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 10), mats.aluminum);
          pipeMid.rotation.z = Math.PI / 2;
          pipeMid.position.set(4.125, SPEC.clearH - 0.22, 0.42);
          root.add(pipeMid);

          const dr1 = buildDrumHydroponic('redblue'); dr1.position.set(5.32, 0, 0.72);
          const dr2 = buildDrumHydroponic('redblue'); dr2.position.set(7.12, 0, 0.72);
          const tank = buildNutrientTank(false); tank.position.set(5.28, 0, 2.38);
          const cart = buildHarvestCart(); cart.position.set(6.95, 0, 2.38);
          const lA = buildGrowLightBar('redblue', 2.8); lA.position.set(2.00, SPEC.clearH - 0.14, 1.65);
          const lB = buildGrowLightBar('redblue', 2.8); lB.position.set(6.25, SPEC.clearH - 0.14, 1.65);
          root.add(dr1, dr2, tank, cart, lA, lB);

          
        } else {
          // ■ 3格（三级红紫光高产植物工厂）
          root.add(buildPartitionMarker(4.125));
          root.add(buildPartitionMarker(8.625));
          const env = buildFarmEnvPanel(); env.position.set(0.025, 1.48, 1.25); root.add(env);

          // 左格：2组加高4层方形种植架 + 育苗台
          const sqL1 = buildSquareRack('redpurple', 4); sqL1.position.set(1.08, 0, 0.42);
          const sqL2 = buildSquareRack('redpurple', 4); sqL2.position.set(2.90, 0, 0.42);
          const nursery = buildHarvestCart(); nursery.position.set(2.00, 0, 2.35);
          root.add(sqL1, sqL2, nursery);

          // 中格：3座旋转式滚筒水培塔 + 背墙产量监控大屏
          const yFrame = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.56, 0.08), mats.darkSteel);
          yFrame.position.set(6.375, 1.92, SPEC.backGap + 0.04);
          const yFace = new THREE.Mesh(
            new THREE.PlaneGeometry(3.30, 1.42),
            new THREE.MeshStandardMaterial({
              map: yieldTex, emissiveMap: yieldTex, emissive: 0xffffff,
              emissiveIntensity: state.emissiveIntensity, roughness: 0.25,
              polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
            })
          );
          yFace.position.set(6.375, 1.92, SPEC.backGap + 0.095);
          root.add(yFrame, yFace);
          registry.emissiveMats.push(yFace.material);

          [5.05, 6.375, 7.70].forEach((x) => {
            const dr = buildDrumHydroponic('redpurple');
            dr.position.set(x, 0, 1.95);
            root.add(dr);
          });

          // 右格：双联营养液储罐 + 1组方形种植架 + 采收推车
          const t1 = buildNutrientTank(true); t1.position.set(9.45, 0, 0.65);
          const t2 = buildNutrientTank(true); t2.position.set(10.38, 0, 0.65);
          const sqR = buildSquareRack('redpurple', 3); sqR.position.set(11.72, 0, 0.42);
          const cartR = buildHarvestCart(); cartR.position.set(10.85, 0, 2.45);
          const lC = buildGrowLightBar('redpurple', 3.2); lC.position.set(6.375, SPEC.clearH - 0.14, 1.95);
          const lR = buildGrowLightBar('redpurple', 2.8); lR.position.set(10.75, SPEC.clearH - 0.14, 1.65);
          root.add(t1, t2, sqR, cartR, lC, lR);

          
        }

      
        return root;
      }

      

    // Apply live room mode / level visuals before building shell
    if (typeof state === 'object' && state) {
      state.mode = _roomMode;
      if ('lightMode' in state) {
        state.lightMode = _roomLevel >= 3 ? 'redpurple' : _roomLevel === 2 ? 'redblue' : 'white';
      }
    }

    const baseCfg = CELL_CONFIGS[cells - 1] || CELL_CONFIGS[0];
    const activeCfg = { ...baseCfg };
    if (true) {
      activeCfg.lightMode = _roomLevel >= 3 ? 'redpurple' : _roomLevel === 2 ? 'redblue' : 'white';
    }
    const root = buildRoomShell(activeCfg, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey);

    // Ensure no extra dynamic PointLights leak from source model
    const stripLights = [];
    root.traverse((obj) => {
      if (obj && obj.isPointLight) stripLights.push(obj);
    });
    stripLights.forEach((lt) => lt.parent && lt.parent.remove(lt));

    // Apply slight visual tint shift for alert/lockdown/clean/sanitize states without extra shader lights
    if (_roomMode === 'lockdown' || _roomMode === 'alert') {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(activeCfg.innerW * 0.92, 0.06, 0.06),
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 })
      );
      bar.position.set(activeCfg.innerW * 0.5, SPEC.clearH - 0.14, SPEC.depth - 0.12);
      root.add(bar);
    } else if (_roomMode === 'clean' || _roomMode === 'sanitize') {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(activeCfg.innerW * 0.92, 0.06, 0.06),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 })
      );
      bar.position.set(activeCfg.innerW * 0.5, SPEC.clearH - 0.14, SPEC.depth - 0.12);
      root.add(bar);
    }

    mountRoomModel3D(THREE, g, root, {
      originMode: 'corner',
      modelInnerW: activeCfg.innerW,
      modelOuterW: activeCfg.outerW,
      modelClearH: SPEC.clearH,
      modelDepth: SPEC.depth,
      gameW: w,
      gameH: h,
      gameD: d,
    });
    addRoomUpgradeTrim(g, w, h, d, _roomLevel);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  return buildRoomFarm3D;
}
