// Auto-ported from uploads/房间1.zip (ShelterPrison) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createPrison3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  function buildRoomPrison3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const _roomMode = (room.mode === 'lockdown' ? 'lockdown' : 'guard');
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
        cellFrontZ: 1.72,       // 所有铁栅栏前壁统一部署在 Z=1.72m
        corridorLineZ: 1.86,    // 地面黄黑警戒分界线
        floorY: 0.00,
        floorBaseTopY: -0.025,
        dividerY: 0.005,
        lineY: 0.012,
        thresholdY: 0.016,
        refHumanRingY: 0.032
      };

      const CELL_CONFIGS = [
        { cells: 1, innerW: 4.00, outerW: 4.50, title: '1格 单间禁闭室', offsetX: -12.00 },
        { cells: 2, innerW: 8.25, outerW: 8.75, title: '2格 双牢房拘留区', offsetX: -4.25 },
        { cells: 3, innerW: 12.75, outerW: 13.25, title: '3格 综合看守与审讯中心', offsetX: 8.75 }
      ];

      const state = {
        viewMode: 'all',        // '1' | '2' | '3' | 'all'
        prisonMode: 'guard',    // 'guard' | 'lockdown'
        surfaceStyle: 'concrete', // 'concrete' | 'white'
        showRefHuman: true,
        showRulers: true,
        emissiveIntensity: calEmissive(0.75),
        panelExpanded: true
      };

      const registry = {
        doors: [],
        cellDoors: [],
        emergLights: [],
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

      // 粗犷冷灰浇筑混凝土墙面
      const prisonWallTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#5c636b';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#474e56';
        ctx.fillRect(0, h * 0.56, w, h * 0.44);
        ctx.strokeStyle = 'rgba(20, 24, 28, 0.48)';
        ctx.lineWidth = 3;
        for (let y = 0; y <= h; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        for (let x = 0; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let i = 0; i < 3600; i++) {
          const v = 64 + Math.floor(Math.random() * 44);
          ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.16)`;
          ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
      }, 2, 1);

      // 冷灰混凝土地板
      const prisonFloorTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#383d44';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#202429';
        ctx.lineWidth = 3;
        for (let i = 0; i <= 4; i++) {
          const p = (i * w) / 4;
          ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
        }
        for (let i = 0; i < 2800; i++) {
          const v = 46 + Math.floor(Math.random() * 34);
          ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.18)`;
          ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
      }, 2, 2);

      // 黄黑警戒标线纹理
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
      }, 6, 1);

      // 看守监控画面网格 Canvas
      const cctvTex = makeTexture(512, 256, (ctx, w, h) => {
        ctx.fillStyle = '#090e12';
        ctx.fillRect(0, 0, w, h);
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 2; c++) {
            const x = c * 256 + 6;
            const y = r * 128 + 6;
            ctx.fillStyle = '#172026';
            ctx.fillRect(x, y, 244, 116);
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, 244, 116);
            // 模拟铁栅栏监控画面
            ctx.fillStyle = '#2d3748';
            for (let b = 20; b < 224; b += 26) ctx.fillRect(x + b, y + 18, 4, 80);
            ctx.fillStyle = '#34d399';
            ctx.font = 'bold 14px monospace';
            ctx.fillText(`CAM-0${r * 2 + c + 1} [LIVE]`, x + 12, y + 20);
          }
        }
      });

      // 挂墙门禁控制面板
      const panelCanvas = document.createElement('canvas');
      panelCanvas.width = 256;
      panelCanvas.height = 160;
      const panelCtx = panelCanvas.getContext('2d');
      function drawPrisonPanel(isLock) {
        panelCtx.fillStyle = '#0d1115';
        panelCtx.fillRect(0, 0, 256, 160);
        panelCtx.strokeStyle = isLock ? '#ef4444' : '#34d399';
        panelCtx.lineWidth = 4;
        panelCtx.strokeRect(6, 6, 244, 148);
        panelCtx.fillStyle = '#94a3b8';
        panelCtx.font = 'bold 15px Inter, sans-serif';
        panelCtx.fillText('BRIG ACCESS CONTROL', 18, 34);
        panelCtx.fillStyle = isLock ? '#ef4444' : '#34d399';
        panelCtx.font = 'bold 30px monospace';
        panelCtx.fillText(isLock ? 'LOCKDOWN !' : 'GUARD MODE', 18, 86);
        panelCtx.fillStyle = '#fde68a';
        panelCtx.font = 'bold 18px Inter, PingFang SC, sans-serif';
        panelCtx.fillText(isLock ? '全区封锁 · 栅栏闭锁' : '常规巡逻 · 通道畅通', 18, 128);
      }
      drawPrisonPanel(false);
      const panelTex = new THREE.CanvasTexture(panelCanvas);
      panelTex.encoding = THREE.sRGBEncoding;

      function makeLabelSprite(text, bgColor = 'rgba(18,21,26,0.90)', textColor = '#f1f5f9', borderColor = 'rgba(148,163,184,0.65)') {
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
        matteBlack: new THREE.MeshStandardMaterial({ color: 0x181b1f, metalness: 0.72, roughness: 0.42 }),
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x2b313a, metalness: 0.72, roughness: 0.40 }),
        stainless: new THREE.MeshStandardMaterial({ color: 0xbac4cf, metalness: 0.85, roughness: 0.24 }),
        mattress: new THREE.MeshStandardMaterial({ color: 0x6b7f96, roughness: 0.88, metalness: 0.0 }),
        pillow: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.90, metalness: 0.0 }),
        safetyYellow: new THREE.MeshStandardMaterial({ color: 0xd99100, metalness: 0.22, roughness: 0.46 }),
        bulletGlass: new THREE.MeshStandardMaterial({
          color: 0xcbd5e1, transparent: true, opacity: 0.36, roughness: 0.14, metalness: 0.15, depthWrite: false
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

      function createRoomMaterials() {
        const wallMat = new THREE.MeshStandardMaterial({ map: prisonWallTex, color: 0xffffff, roughness: 0.86, metalness: 0.06 });
        const floorMat = new THREE.MeshStandardMaterial({ map: prisonFloorTex, color: 0xffffff, roughness: 0.84, metalness: 0.08 });
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0x2d323a, roughness: 0.88, metalness: 0.10 });
        registry.roomWallMats.push(wallMat);
        registry.floorMats.push(floorMat);
        registry.ceilingMats.push(ceilMat);
        return { wallMat, floorMat, ceilMat };
      }

      // ============================================================
      // 6. 五大核心子构件构建函数（全部严格适配 Z ≤ 1.72m）
      // ============================================================

      /**
       * 1) buildCellBarsFront(width) — 粗黑垂直钢圆柱栅栏（间距 0.14m）+ 滑动铁门 + 电子锁灯
       */
      function buildCellBarsFront(width = 3.20) {
        const g = new THREE.Group();
        const h = 2.48;
        const doorW = 0.88;

        // 上下横向钢梁（略厚于栅栏，零共面）
        const botBeam = new THREE.Mesh(new THREE.BoxGeometry(width, 0.10, 0.08), mats.matteBlack);
        botBeam.position.y = 0.05;
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.08), mats.matteBlack);
        topBeam.position.y = h;
        const midBeam = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.075), mats.matteBlack);
        midBeam.position.y = 1.18;
        g.add(botBeam, topBeam, midBeam);

        // 固定垂直钢条（避开中部滑动门洞）
        for (let x = -width / 2 + 0.08; x <= width / 2 - 0.08; x += 0.14) {
          if (Math.abs(x) < doorW / 2 - 0.02) continue;
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, h, 8), mats.matteBlack);
          bar.position.set(x, h / 2, 0);
          g.add(bar);
        }

        // 中部可左右滑动的铁栅栏推拉门
        const slidingDoor = new THREE.Group();
        const dTop = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.06, 0.07), mats.darkSteel);
        dTop.position.y = 2.08;
        const dBot = dTop.clone(); dBot.position.y = 0.12;
        slidingDoor.add(dTop, dBot);
        for (let x = -doorW / 2 + 0.06; x <= doorW / 2 - 0.06; x += 0.14) {
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 1.98, 8), mats.darkSteel);
          bar.position.set(x, 1.10, 0);
          slidingDoor.add(bar);
        }
        slidingDoor.position.z = 0.03;
        g.add(slidingDoor);

        // 电子锁红/绿指示灯
        const lockMat = new THREE.MeshStandardMaterial({
          color: 0x34d399, emissive: 0x34d399, emissiveIntensity: state.emissiveIntensity, roughness: 0.25
        });
        const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.06), lockMat);
        lockBox.position.set(doorW / 2 + 0.12, 1.28, 0.045);
        g.add(lockBox);
        registry.emissiveMats.push(lockMat);
        registry.cellDoors.push({ slidingDoor, lockMat });

        // 顶部混凝土过梁（衔接天花板）
        const header = new THREE.Mesh(new THREE.BoxGeometry(width + 0.10, SPEC.clearH - h, 0.12), mats.darkSteel);
        header.position.y = h + (SPEC.clearH - h) / 2;
        g.add(header);
        return g;
      }

      /**
       * 2) buildPrisonBunk(doubleDeck) — 焊死在地面的深灰钢架硬板床（单层/双层）
       */
      function buildPrisonBunk(doubleDeck = false) {
        const g = new THREE.Group();
        const w = 1.78, d = 0.78;
        const levels = doubleDeck ? [0.42, 1.38] : [0.42];
        const postH = doubleDeck ? 1.65 : 0.62;

        [-w / 2 + 0.04, w / 2 - 0.04].forEach((x) => {
          [-d / 2 + 0.04, d / 2 - 0.04].forEach((z) => {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, postH, 0.055), mats.darkSteel);
            post.position.set(x, postH / 2, z); post.castShadow = true;
            g.add(post);
          });
        });

        levels.forEach((y) => {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), mats.darkSteel);
          frame.position.y = y; g.add(frame);
          const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.08, d - 0.08), mats.mattress);
          mattress.position.y = y + 0.07; g.add(mattress);
          const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.56), mats.pillow);
          pillow.position.set(-w / 2 + 0.28, y + 0.14, 0); g.add(pillow);
        });
        return g;
      }

      /**
       * 3) buildSteelToiletSink() — 不锈钢防破坏一体马桶/洗手台
       */
      function buildSteelToiletSink() {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.76, 0.56), mats.stainless);
        body.position.set(0, 0.38, 0); body.castShadow = true;
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.38, 12), mats.stainless);
        bowl.position.set(0, 0.20, 0.24);
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.08, 12), mats.darkSteel);
        basin.position.set(0, 0.79, -0.06);
        g.add(body, bowl, basin);
        return g;
      }

      /**
       * 4) buildGuardDesk() — 双屏监控工作台（严禁阻挡 Z=1.90~3.00m 走廊）
       */
      function buildGuardDesk() {
        const g = new THREE.Group();
        const desk = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 0.58), mats.darkSteel);
        desk.position.y = 0.82; desk.castShadow = true;
        [-0.78, 0.78].forEach((x) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.80, 0.48), mats.matteBlack);
          leg.position.set(x, 0.40, 0); g.add(leg);
        });
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.62, 0.06), mats.matteBlack);
        frame.position.set(0, 1.24, -0.18);
        const scrMat = new THREE.MeshStandardMaterial({
          map: cctvTex, emissiveMap: cctvTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.22,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.52), scrMat);
        scr.position.set(0, 1.24, -0.138);
        g.add(desk, frame, scr);
        registry.emissiveMats.push(scrMat);
        return g;
      }

      /**
       * 5) buildInterrogationSet() — 固定钢桌 + 2把金属审讯椅 + 低垂聚焦吊灯
       */
      function buildInterrogationSet() {
        const g = new THREE.Group();
        const table = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.06, 0.72), mats.darkSteel);
        table.position.y = 0.76; table.castShadow = true;
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.74, 0.18), mats.matteBlack);
        ped.position.y = 0.37;
        g.add(table, ped);

        [-0.90, 0.90].forEach((x) => {
          const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.38), mats.matteBlack);
          seat.position.set(x, 0.44, 0);
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.44, 8), mats.darkSteel);
          leg.position.set(x, 0.22, 0);
          const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.38), mats.darkSteel);
          back.position.set(x + (x < 0 ? -0.18 : 0.18), 0.65, 0);
          g.add(seat, leg, back);
        });

        // 低垂聚焦吊灯
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.05, 6), mats.matteBlack);
        cord.position.y = SPEC.clearH - 0.525;
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 14), mats.matteBlack);
        shade.position.y = 1.72;
        const bulbMat = new THREE.MeshStandardMaterial({
          color: 0xfff3d1, emissive: 0xffdca8, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), bulbMat);
        bulb.position.y = 1.62;
        g.add(cord, shade, bulb);
        registry.emissiveMats.push(bulbMat);
        return g;
      }

      // 挂墙门禁控制面板 & 应急灯
      function buildPrisonAccessPanel() {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.56), mats.darkSteel);
        const scrMat = new THREE.MeshStandardMaterial({
          map: panelTex, emissiveMap: panelTex, emissive: 0xffffff,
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

      function buildCorridorLight(len = 2.0) {
        const g = new THREE.Group();
        const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.18), mats.darkSteel);
        const glowMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0, emissive: 0xcbd5e1, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
        });
        const tube = new THREE.Mesh(new THREE.BoxGeometry(len - 0.10, 0.035, 0.10), glowMat);
        tube.position.y = -0.042;
        g.add(housing, tube);
        registry.emissiveMats.push(glowMat);
        return g;
      }

      // 地面黄黑警示分界线（位于 Z=1.86m，确保 Z=1.85~3.50m 走廊全通）
      function buildCorridorWarningLine(innerW) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.08, 0.010, 0.12), mats.hazard);
        strip.position.set(innerW / 2, SPEC.lineY, SPEC.corridorLineZ);
        strip.renderOrder = 2;
        return strip;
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
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), new THREE.LineBasicMaterial({ color: 0x94a3b8 })));
        const sp = makeLabelSprite(`${cfg.cells}格 外宽 ${cfg.outerW.toFixed(2)}m (走廊全通)`);
        sp.position.set(cfg.innerW / 2, 0.22, zFront);
        g.add(sp);
        return g;
      }

      // ============================================================
      // 7. 房间外壳与 1/2/3 格精确布局（全员 Z ≤ 1.72m）
      // ============================================================
      function buildRoomShell(cfg, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey) {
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
        root.add(buildCorridorWarningLine(cfg.innerW));

        if (cfg.cells === 1) {
          // ■ 1格（单间禁闭室，后方 Z=0.05~1.72m）
          const panel = buildPrisonAccessPanel(); panel.position.set(0.025, 1.48, 1.25); root.add(panel);
          const bars = buildCellBarsFront(3.80); bars.position.set(2.00, 0, SPEC.cellFrontZ); root.add(bars);
          const bunk = buildPrisonBunk(false); bunk.position.set(1.12, 0, 0.50); root.add(bunk);
          const toilet = buildSteelToiletSink(); toilet.position.set(3.45, 0, 0.36); root.add(toilet);
          const light = buildCorridorLight(2.4); light.position.set(2.00, SPEC.clearH - 0.08, 2.50); root.add(light);

          
        } else if (cfg.cells === 2) {
          // ■ 2格（双牢房拘留区）
          root.add(buildPartitionMarker(4.125));
          const panel = buildPrisonAccessPanel(); panel.position.set(0.025, 1.48, 1.25); root.add(panel);

          // 1号牢房（左后方）
          const b1 = buildCellBarsFront(3.80); b1.position.set(2.00, 0, SPEC.cellFrontZ); root.add(b1);
          const bunk1 = buildPrisonBunk(false); bunk1.position.set(1.12, 0, 0.50); root.add(bunk1);
          const t1 = buildSteelToiletSink(); t1.position.set(3.45, 0, 0.36); root.add(t1);

          // 中间隔墙（仅限 Z=0.05~1.72m 内，绝不挡住前景走廊）
          const div = new THREE.Mesh(new THREE.BoxGeometry(0.18, SPEC.clearH, 1.66), wallMat);
          div.position.set(4.125, SPEC.clearH / 2, 0.88);
          root.add(div);

          // 2号牢房（右后方，双层上下铺）
          const b2 = buildCellBarsFront(3.80); b2.position.set(6.25, 0, SPEC.cellFrontZ); root.add(b2);
          const bunk2 = buildPrisonBunk(true); bunk2.position.set(5.38, 0, 0.50); root.add(bunk2);
          const t2 = buildSteelToiletSink(); t2.position.set(7.70, 0, 0.36); root.add(t2);

          const lL = buildCorridorLight(2.4); lL.position.set(2.00, SPEC.clearH - 0.08, 2.50);
          const lR = buildCorridorLight(2.4); lR.position.set(6.25, SPEC.clearH - 0.08, 2.50);
          root.add(lL, lR);

          
        } else {
          // ■ 3格（综合看守与审讯中心）
          root.add(buildPartitionMarker(4.125));
          root.add(buildPartitionMarker(8.625));
          const panel = buildPrisonAccessPanel(); panel.position.set(0.025, 1.48, 1.25); root.add(panel);

          // 左格后方：1号标准牢房
          const b1 = buildCellBarsFront(3.80); b1.position.set(2.00, 0, SPEC.cellFrontZ); root.add(b1);
          const bunk1 = buildPrisonBunk(false); bunk1.position.set(1.12, 0, 0.50); root.add(bunk1);
          const t1 = buildSteelToiletSink(); t1.position.set(3.45, 0, 0.36); root.add(t1);

          // 两道后区实体隔墙（严控在 Z=0.05~1.72m 内）
          [4.125, 8.625].forEach((x) => {
            const div = new THREE.Mesh(new THREE.BoxGeometry(0.18, SPEC.clearH, 1.66), wallMat);
            div.position.set(x, SPEC.clearH / 2, 0.88);
            root.add(div);
          });

          // 中格后方：看守安保监控室（双屏工作台 + 防弹玻璃观察窗）
          const guardDesk = buildGuardDesk(); guardDesk.position.set(6.375, 0, 0.85); root.add(guardDesk);
          const glassLow = new THREE.Mesh(new THREE.BoxGeometry(3.80, 0.96, 0.14), wallMat);
          glassLow.position.set(6.375, 0.48, SPEC.cellFrontZ);
          const glassWin = new THREE.Mesh(new THREE.BoxGeometry(3.60, 1.38, 0.04), mats.bulletGlass);
          glassWin.position.set(6.375, 1.65, SPEC.cellFrontZ);
          root.add(glassLow, glassWin);

          // 右格后方：密闭审讯室（钢桌椅 + 聚焦吊灯）
          const interr = buildInterrogationSet(); interr.position.set(10.75, 0, 0.90); root.add(interr);
          const doorR = buildCellBarsFront(3.80); doorR.position.set(10.75, 0, SPEC.cellFrontZ); root.add(doorR);

          // 横向走廊顶部照明（贯穿 Z=2.50m）
          [2.00, 6.375, 10.75].forEach((x) => {
            const cl = buildCorridorLight(2.4); cl.position.set(x, SPEC.clearH - 0.08, 2.50); root.add(cl);
          });

          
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
    if (false) {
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

  return buildRoomPrison3D;
}
