// Auto-ported from uploads/房间1.zip (ShelterMining) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createMining3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  function buildRoomMining3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const _roomMode = (room.mode === 'overheat' ? 'overheat' : room.mode === 'boost' ? 'boost' : 'full');
    const _roomLevel = Math.max(1, Math.min(3, Math.round(room.level || 1)));

// ============================================================
      // 1. 统一建筑、门洞与分层防闪烁规范
      // ============================================================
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
        coverY: 0.012,
        thresholdY: 0.016,
        refHumanRingY: 0.032
      };

      const CELL_CONFIGS = [
        { cells: 1, innerW: 4.00, outerW: 4.50, title: '1格 小型矿机间', offsetX: -12.00 },
        { cells: 2, innerW: 8.25, outerW: 8.75, title: '2格 双排风冷矿场', offsetX: -4.25 },
        { cells: 3, innerW: 12.75, outerW: 13.25, title: '3格 浸没式液冷算力矿厂', offsetX: 8.75 }
      ];

      const state = {
        viewMode: 'all',        // '1' | '2' | '3' | 'all'
        mineMode: 'full',       // 'full' | 'overheat'
        surfaceStyle: 'industrial', // 'industrial' | 'white'
        showRefHuman: false,
        showRulers: false,
        emissiveIntensity: calEmissive(0.84),
        panelExpanded: true
      };

      const registry = {
        doors: [],
        fans: [],
        asicLeds: [],
        amberStrips: [],
        fluidMats: [],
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
        srgbTex(THREE, tex);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.needsUpdate = true;
        return tex;
      }

      // 工业灰 / 暗橙混凝土墙面
      const mineWallTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#3c3835';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#4f3520';
        ctx.fillRect(0, h * 0.56, w, h * 0.44);
        ctx.fillStyle = '#f7931a';
        ctx.fillRect(0, h * 0.54, w, 12);
        ctx.strokeStyle = 'rgba(18, 14, 10, 0.55)';
        ctx.lineWidth = 3;
        for (let x = 0; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y <= h; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      }, 2, 1);

      // 重型工业混凝土地板
      const mineFloorTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#252220';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#141210';
        ctx.lineWidth = 3;
        for (let i = 0; i <= 4; i++) {
          const p = (i * w) / 4;
          ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
        }
        for (let i = 0; i < 3200; i++) {
          const v = 32 + Math.floor(Math.random() * 32);
          ctx.fillStyle = `rgba(${v + 4},${v},${v - 2},0.22)`;
          ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
      }, 2, 2);

      // 黄黑高压线缆盖板纹理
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

      // 高压配电柜 ₿ 状态屏 Canvas
      const pduCanvas = document.createElement('canvas');
      pduCanvas.width = 256;
      pduCanvas.height = 180;
      const pduCtx = pduCanvas.getContext('2d');
      function drawPduScreen(isOverheat) {
        pduCtx.fillStyle = '#120d09';
        pduCtx.fillRect(0, 0, 256, 180);
        pduCtx.strokeStyle = isOverheat ? '#ef4444' : '#f7931a';
        pduCtx.lineWidth = 4;
        pduCtx.strokeRect(6, 6, 244, 168);
        pduCtx.fillStyle = isOverheat ? '#ef4444' : '#f7931a';
        pduCtx.font = 'bold 28px Inter, sans-serif';
        pduCtx.fillText('₿ HASHRATE', 18, 42);
        pduCtx.fillStyle = isOverheat ? '#fca5a5' : '#fde68a';
        pduCtx.font = 'bold 34px monospace';
        pduCtx.fillText(isOverheat ? '18.4 PH/s' : '42.6 PH/s', 18, 86);
        pduCtx.fillStyle = '#94a3b8';
        pduCtx.font = 'bold 18px monospace';
        pduCtx.fillText(isOverheat ? 'PWR: 940 kW OVER' : 'PWR: 1,280 kW', 18, 126);
        pduCtx.fillStyle = isOverheat ? '#ef4444' : '#34d399';
        pduCtx.fillText(isOverheat ? 'TEMP: 89°C ALERT' : 'POOL: 0.42 BTC/d', 18, 158);
      }
      drawPduScreen(false);
      const pduScreenTex = new THREE.CanvasTexture(pduCanvas);
      srgbTex(THREE, pduScreenTex);

      // 挂墙功耗报警面板
      const alarmCanvas = document.createElement('canvas');
      alarmCanvas.width = 256;
      alarmCanvas.height = 160;
      const alarmCtx = alarmCanvas.getContext('2d');
      function drawAlarmPanel(isOverheat) {
        alarmCtx.fillStyle = '#140f0b';
        alarmCtx.fillRect(0, 0, 256, 160);
        alarmCtx.strokeStyle = isOverheat ? '#ef4444' : '#f7931a';
        alarmCtx.lineWidth = 4;
        alarmCtx.strokeRect(6, 6, 244, 148);
        alarmCtx.fillStyle = '#94a3b8';
        alarmCtx.font = 'bold 15px Inter, sans-serif';
        alarmCtx.fillText('MINING POWER / TEMP', 18, 34);
        alarmCtx.fillStyle = isOverheat ? '#ef4444' : '#f7931a';
        alarmCtx.font = 'bold 32px monospace';
        alarmCtx.fillText(isOverheat ? '89°C WARN' : '62°C OK', 18, 86);
        alarmCtx.fillStyle = isOverheat ? '#fca5a5' : '#34d399';
        alarmCtx.font = 'bold 18px Inter, PingFang SC, sans-serif';
        alarmCtx.fillText(isOverheat ? '过热降频 · 隔离排风' : '满载挖矿 · 收益稳定', 18, 128);
      }
      drawAlarmPanel(false);
      const alarmTex = new THREE.CanvasTexture(alarmCanvas);
      srgbTex(THREE, alarmTex);

      // 3格中格：BTC 全球算力与挖矿收益看板
      const btcBoardTex = makeTexture(640, 320, (ctx, w, h) => {
        ctx.fillStyle = '#120d08';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#f7931a';
        ctx.lineWidth = 6;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.fillStyle = '#f7931a';
        ctx.fillRect(14, 14, w - 28, 48);
        ctx.fillStyle = '#110d09';
        ctx.font = 'bold 24px Inter, PingFang SC, sans-serif';
        ctx.fillText('₿ BTC 全球算力与避难所挖矿收益看板', 26, 46);

        // 巨大 ₿ 徽标
        ctx.fillStyle = 'rgba(247,147,26,0.18)';
        ctx.beginPath(); ctx.arc(106, 178, 68, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f7931a';
        ctx.font = 'bold 88px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('₿', 106, 208);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 26px monospace';
        ctx.fillText('BLOCK #892,410', 210, 114);
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 22px monospace';
        ctx.fillText('HASH: 42.6 PH/s  (+4.8%)', 210, 152);
        // 算力折线
        ctx.strokeStyle = '#f7931a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const x = 210 + i * 25;
          const y = 266 - Math.sin(i * 0.55) * 28 - i * 4.2;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      // 矿池工作台屏幕
      const deskScreenTex = makeTexture(256, 160, (ctx, w, h) => {
        ctx.fillStyle = '#0e0a07';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#f7931a'; ctx.lineWidth = 3;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = '#f7931a'; ctx.font = 'bold 16px monospace';
        ctx.fillText('POOL MONITOR ₿', 16, 28);
        ctx.strokeStyle = '#34d399'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 14; i++) {
          const x = 18 + i * 16;
          const y = 118 - Math.abs(Math.sin(i * 0.8)) * 56;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      function makeLabelSprite(text, bgColor = 'rgba(24,18,13,0.90)', textColor = '#fed7aa', borderColor = 'rgba(247,147,26,0.72)') {
        const canvas = document.createElement('canvas');
        canvas.width = 360;
        canvas.height = 72;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = bgColor;
        ctx.beginPath(); ctx.roundRect(6, 6, 348, 60, 14); ctx.fill();
        ctx.strokeStyle = borderColor; ctx.lineWidth = 4; ctx.stroke();
        ctx.fillStyle = textColor;
        ctx.font = 'bold 26px Inter, PingFang SC, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, 180, 38);
        const tex = new THREE.CanvasTexture(canvas);
        srgbTex(THREE, tex);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
        sp.scale.set(1.75, 0.35, 1);
        sp.renderOrder = 10;
        return sp;
      }

      // ============================================================
      // 4. 共享材质库
      // ============================================================
      const mats = {
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x24211f, metalness: 0.72, roughness: 0.42 }),
        midSteel: new THREE.MeshStandardMaterial({ color: 0x4b4744, metalness: 0.68, roughness: 0.36 }),
        aluminum: new THREE.MeshStandardMaterial({ color: 0xbec6cf, metalness: 0.84, roughness: 0.28 }),
        btcOrange: new THREE.MeshStandardMaterial({ color: 0xf7931a, metalness: 0.28, roughness: 0.40 }),
        cardboard: new THREE.MeshStandardMaterial({ color: 0x9b764e, roughness: 0.88, metalness: 0.0 }),
        hazard: new THREE.MeshStandardMaterial({
          map: hazardStripeTex, roughness: 0.65, metalness: 0.1,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        }),
        purpleFloor: new THREE.MeshBasicMaterial({
          color: 0x9333ea, transparent: true, opacity: 0.34,
          polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
        }),
        tankGlass: new THREE.MeshStandardMaterial({
          color: 0xdbeafe, transparent: true, opacity: 0.34, roughness: 0.12, metalness: 0.15, depthWrite: false
        })
      };

      function createRoomMaterials() {
        const wallMat = new THREE.MeshStandardMaterial({ map: mineWallTex, color: 0xffffff, roughness: 0.84, metalness: 0.08 });
        const floorMat = new THREE.MeshStandardMaterial({ map: mineFloorTex, color: 0xffffff, roughness: 0.82, metalness: 0.10 });
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0x231e1a, roughness: 0.88, metalness: 0.12 });
        registry.roomWallMats.push(wallMat);
        registry.floorMats.push(floorMat);
        registry.ceilingMats.push(ceilMat);
        return { wallMat, floorMat, ceilMat };
      }

      // ============================================================
      // 5. 核心公共构件：标准工业气密滑门 buildSideWallWithDoor()
      // ============================================================
      
      // ============================================================
      // 6. 五大核心子构件构建函数
      // ============================================================

      /**
       * 1) buildAsicRack() — 4层金属货架 + 银灰铝壳 ASIC 矿机 + 双联风扇 + 状态 LED
       */
      function buildAsicRack() {
        const g = new THREE.Group();
        const w = 1.12, h = 1.88, d = 0.56;

        // 四根角柱
        [-w / 2 + 0.03, w / 2 - 0.03].forEach((x) => {
          [-d / 2 + 0.03, d / 2 - 0.03].forEach((z) => {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.05), mats.darkSteel);
            post.position.set(x, h / 2, z); post.castShadow = true;
            g.add(post);
          });
        });

        // 4层矿机层架
        for (let tier = 0; tier < 4; tier++) {
          const y = 0.22 + tier * 0.44;
          const shelf = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), mats.midSteel);
          shelf.position.y = y; g.add(shelf);

          // 每层 3 台银灰铝壳 ASIC 矿机
          [-0.34, 0, 0.34].forEach((mx) => {
            const miner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.42), mats.aluminum);
            miner.position.set(mx, y + 0.13, 0.0);
            miner.castShadow = true;
            g.add(miner);

            // 双联风扇圆网
            [-0.06, 0.06].forEach((fx) => {
              const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 10), mats.darkSteel);
              fan.rotation.x = Math.PI / 2;
              fan.position.set(mx + fx, y + 0.13, 0.215);
              g.add(fan);
            });

            // 闪烁 LED
            const ledMat = new THREE.MeshStandardMaterial({
              color: 0x34d399, emissive: 0x34d399, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
            });
            const led = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.015), ledMat);
            led.position.set(mx + 0.08, y + 0.20, 0.218);
            g.add(led);
            registry.asicLeds.push({ mat: ledMat, phase: Math.random() * Math.PI * 2 });
            registry.emissiveMats.push(ledMat);
          });
        }
        return g;
      }

      /**
       * 2) buildExhaustFanWall() — 负压排热风机墙（高速旋转工业排气扇）
       */
      function buildExhaustFanWall(count = 2) {
        const g = new THREE.Group();
        const fw = count * 0.72 + 0.14;
        const box = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.62, 0.16), mats.darkSteel);
        g.add(box);

        for (let i = 0; i < count; i++) {
          const x = -fw / 2 + 0.43 + i * 0.72;
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 20), mats.btcOrange);
          rim.position.set(x, 0, 0.09);
          g.add(rim);

          const pivot = new THREE.Group();
          pivot.position.set(x, 0, 0.088);
          for (let b = 0; b < 4; b++) {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.065, 0.018), mats.aluminum);
            blade.rotation.z = (b * Math.PI) / 4;
            pivot.add(blade);
          }
          g.add(pivot);
          registry.fans.push(pivot);
        }
        return g;
      }

      /**
       * 3) buildPduCabinet() — 高压配电与算力汇总柜（含 ₿ 标识与状态屏）
       */
      function buildPduCabinet() {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.98, 0.60), mats.darkSteel);
        body.position.y = 0.99; body.castShadow = true; body.receiveShadow = true;
        g.add(body);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(1.00, 0.10, 0.64), mats.btcOrange);
        trim.position.y = 1.84;
        g.add(trim);

        const scrMat = new THREE.MeshStandardMaterial({
          map: pduScreenTex, emissiveMap: pduScreenTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.25,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.50), scrMat);
        scr.position.set(0, 1.32, 0.314);
        g.add(scr);
        registry.emissiveMats.push(scrMat);
        return g;
      }

      /**
       * 4) buildImmersionTank() — 透明玻璃盖浸没式液冷矿槽（3格核心）
       */
      function buildImmersionTank() {
        const g = new THREE.Group();
        const w = 1.62, h = 0.92, d = 0.88;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.midSteel);
        body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true;
        g.add(body);

        // 微发光冷却液
        const fluidMat = new THREE.MeshStandardMaterial({
          color: 0xf7931a, emissive: 0xd97706, emissiveIntensity: state.emissiveIntensity * 0.78,
          roughness: 0.18, transparent: true, opacity: 0.78
        });
        const fluid = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.08, d - 0.14), fluidMat);
        fluid.position.y = h - 0.02;
        g.add(fluid);
        registry.fluidMats.push(fluidMat);
        registry.emissiveMats.push(fluidMat);

        // 内部浸泡的矿机刀片板
        for (let i = 0; i < 6; i++) {
          const bx = -w / 2 + 0.22 + i * 0.23;
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, d - 0.24), mats.aluminum);
          blade.position.set(bx, h - 0.01, 0);
          g.add(blade);
        }

        // 透明玻璃顶盖
        const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.03, d - 0.04), mats.tankGlass);
        glass.position.y = h + 0.08;
        g.add(glass);

        // 侧边散热管道
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.80, 10), mats.aluminum);
        pipe.position.set(w / 2 + 0.09, 0.45, 0);
        g.add(pipe);
        return g;
      }

      /**
       * 5) buildPowerTray() & buildMiningDesk() — 顶置橙光电源桥架 & 矿池监控工作台
       */
      function buildPowerTray(len = 3.2) {
        const g = new THREE.Group();
        const tray = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.34), mats.darkSteel);
        const stripMat = new THREE.MeshStandardMaterial({
          color: 0xf7931a, emissive: 0xf7931a, emissiveIntensity: state.emissiveIntensity, roughness: 0.25
        });
        const strip = new THREE.Mesh(new THREE.BoxGeometry(len - 0.08, 0.035, 0.10), stripMat);
        strip.position.y = -0.048;
        g.add(tray, strip);
        registry.amberStrips.push(stripMat);
        registry.emissiveMats.push(stripMat);

        [-len / 3, len / 3].forEach((x) => {
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), mats.darkSteel);
          cable.position.set(x, -0.24, 0);
          g.add(cable);
        });
        return g;
      }

      function buildMiningDesk(isDual = false) {
        const g = new THREE.Group();
        const w = isDual ? 1.65 : 1.05;
        const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.56), mats.darkSteel);
        top.position.y = 0.82; top.castShadow = true;
        g.add(top);
        [-w / 2 + 0.12, w / 2 - 0.12].forEach((x) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.80, 0.44), mats.midSteel);
          leg.position.set(x, 0.40, 0); g.add(leg);
        });
        const scrFrame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 0.42, 0.05), mats.darkSteel);
        scrFrame.position.set(0, 1.12, -0.14);
        const scrMat = new THREE.MeshStandardMaterial({
          map: deskScreenTex, emissiveMap: deskScreenTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.25,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.60, 0.36), scrMat);
        scr.position.set(0, 1.12, -0.102);
        g.add(scrFrame, scr);
        registry.emissiveMats.push(scrMat);
        return g;
      }

      function buildAlarmPanel() {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.56), mats.darkSteel);
        const scrMat = new THREE.MeshStandardMaterial({
          map: alarmTex, emissiveMap: alarmTex, emissive: 0xffffff,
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

      function buildBoxStack() {
        const g = new THREE.Group();
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.42), mats.cardboard);
        b1.position.y = 0.18; b1.castShadow = true;
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.32, 0.38), mats.cardboard);
        b2.position.set(0.04, 0.52, -0.02); b2.rotation.y = 0.18; b2.castShadow = true;
        g.add(b1, b2);
        return g;
      }

      function buildHeatPump() {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.72, 0.56), mats.midSteel);
        base.position.y = 0.36; base.castShadow = true;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.76, 14), mats.aluminum);
        drum.rotation.z = Math.PI / 2;
        drum.position.set(0, 0.96, 0);
        g.add(base, drum);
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
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 24), new THREE.MeshBasicMaterial({ color: 0xf7931a, side: THREE.DoubleSide }));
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
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), new THREE.LineBasicMaterial({ color: 0xf7931a })));
        const sp = makeLabelSprite(`${cfg.cells}格 外宽 ${cfg.outerW.toFixed(2)}m (净 ${cfg.innerW.toFixed(2)}m)`);
        sp.position.set(cfg.innerW / 2, 0.22, zFront);
        g.add(sp);
        return g;
      }

      // ============================================================
      // 7. 房间外壳与 1/2/3 格精确布局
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
          includeDoor: hasAdjRight,
          doorKey: rightDoorKey,
          canOpen: hasAdjRight,
        }));

        const titleSp = makeLabelSprite(cfg.title, 'rgba(17,13,9,0.92)', '#fed7aa', 'rgba(247,147,26,0.75)');
        titleSp.position.set(cfg.innerW / 2, SPEC.clearH + 0.56, SPEC.depth * 0.55);
        titleSp.scale.set(2.35, 0.44, 1);
        /* titleSp omitted in Vault 42 */

        if (cfg.cells === 1) {
          // ■ 1格（小型矿机间）
          const alarm = buildAlarmPanel(); alarm.position.set(0.025, 1.48, 1.25); root.add(alarm);

          const rk1 = buildAsicRack(); rk1.position.set(1.00, 0, 0.42);
          const rk2 = buildAsicRack(); rk2.position.set(2.18, 0, 0.42);
          const fanWall = buildExhaustFanWall(2); fanWall.position.set(1.58, 2.30, 0.14);
          const pdu = buildPduCabinet(); pdu.position.set(3.36, 0, 0.36);
          const desk = buildMiningDesk(false); desk.position.set(2.00, 0, 2.28);
          const tray = buildPowerTray(3.0); tray.position.set(1.85, SPEC.clearH - 0.26, 0.42);
          root.add(rk1, rk2, fanWall, pdu, desk, tray);

          const ref = buildRefHuman(); ref.position.set(2.95, 0, 3.05); /* refHuman omitted in Vault 42 */ refHumanGroups.push(ref);
        } else if (cfg.cells === 2) {
          // ■ 2格（双排风冷矿场）
          root.add(buildPartitionMarker(4.125));
          const alarm = buildAlarmPanel(); alarm.position.set(0.025, 1.48, 1.25); root.add(alarm);

          [0.82, 2.02, 3.22].forEach((x) => {
            const rk = buildAsicRack(); rk.position.set(x, 0, 0.42); root.add(rk);
          });
          const fanA = buildExhaustFanWall(3); fanA.position.set(2.02, 2.30, 0.14); root.add(fanA);

          const trayMid = buildPowerTray(3.2); trayMid.position.set(4.125, SPEC.clearH - 0.26, 0.42); root.add(trayMid);

          [5.02, 6.22].forEach((x) => {
            const rk = buildAsicRack(); rk.position.set(x, 0, 0.42); root.add(rk);
          });
          const pdu = buildPduCabinet(); pdu.position.set(7.46, 0, 0.36); root.add(pdu);
          const desk = buildMiningDesk(true); desk.position.set(5.45, 0, 2.35); root.add(desk);
          const boxes = buildBoxStack(); boxes.position.set(7.25, 0, 2.45); root.add(boxes);

          const ref = buildRefHuman(); ref.position.set(4.12, 0, 3.12); /* refHuman omitted in Vault 42 */ refHumanGroups.push(ref);
        } else {
          // ■ 3格（浸没式液冷算力矿厂）
          root.add(buildPartitionMarker(4.125));
          root.add(buildPartitionMarker(8.625));
          const alarm = buildAlarmPanel(); alarm.position.set(0.025, 1.48, 1.25); root.add(alarm);

          // 左格：3组风冷矿机 + 排热风机墙 + 地面高压线槽盖板
          [0.82, 2.02, 3.22].forEach((x) => {
            const rk = buildAsicRack(); rk.position.set(x, 0, 0.42); root.add(rk);
          });
          const fanL = buildExhaustFanWall(3); fanL.position.set(2.02, 2.30, 0.14); root.add(fanL);
          const cover = new THREE.Mesh(new THREE.BoxGeometry(3.30, 0.012, 0.36), mats.hazard);
          cover.position.set(2.02, SPEC.coverY, 1.48); cover.renderOrder = 2; root.add(cover);

          // 中格：2座透明玻璃盖浸没式液冷矿槽 + 全球算力看板
          const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.72, 0.08), mats.darkSteel);
          boardFrame.position.set(6.375, 1.66, SPEC.backGap + 0.04);
          const boardFace = new THREE.Mesh(
            new THREE.PlaneGeometry(3.30, 1.58),
            new THREE.MeshStandardMaterial({
              map: btcBoardTex, emissiveMap: btcBoardTex, emissive: 0xffffff,
              emissiveIntensity: state.emissiveIntensity, roughness: 0.22,
              polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
            })
          );
          boardFace.position.set(6.375, 1.66, SPEC.backGap + 0.095);
          root.add(boardFrame, boardFace);
          registry.emissiveMats.push(boardFace.material);

          const tank1 = buildImmersionTank(); tank1.position.set(5.42, 0, 2.05);
          const tank2 = buildImmersionTank(); tank2.position.set(7.32, 0, 2.05);
          root.add(tank1, tank2);

          // 右格：2组高压配电柜 + 热交换水泵组 + 运维双屏工作台
          const pdu1 = buildPduCabinet(); pdu1.position.set(9.45, 0, 0.36);
          const pdu2 = buildPduCabinet(); pdu2.position.set(10.65, 0, 0.36);
          const pump = buildHeatPump(); pump.position.set(11.95, 0, 0.56);
          const deskR = buildMiningDesk(true); deskR.position.set(10.75, 0, 2.38);
          const trayR = buildPowerTray(3.4); trayR.position.set(10.75, SPEC.clearH - 0.26, 0.42);
          root.add(pdu1, pdu2, pump, deskR, trayR);

          const ref = buildRefHuman(); ref.position.set(8.25, 0, 3.15); /* refHuman omitted in Vault 42 */ refHumanGroups.push(ref);
        }

        const ruler = buildRoomRulers(cfg);
        /* ruler omitted in Vault 42 */ rulerGroups.push(ruler);

        return root;
      }

      

    if (typeof state === 'object' && state) {
      state.mode = _roomMode;
    }
    const baseCfg = CELL_CONFIGS[cells - 1] || CELL_CONFIGS[0];
    const activeCfg = { ...baseCfg };
    const root = buildRoomShell(activeCfg, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey);

    // Strip any PointLights that may still exist inside the source model
    const stripLights = [];
    root.traverse((obj) => {
      if (obj && obj.isPointLight) stripLights.push(obj);
    });
    stripLights.forEach((lt) => lt.parent && lt.parent.remove(lt));

    // Mode visual status bar (zero extra shader lights)
    if (_roomMode === 'jam' || _roomMode === 'overdrive' || _roomMode === 'overload' || _roomMode === 'overheat') {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(activeCfg.innerW * 0.92, 0.06, 0.06),
        new THREE.MeshBasicMaterial({ color: _roomMode === 'overheat' ? 0xf97316 : 0xef4444, transparent: true, opacity: 0.9 })
      );
      bar.position.set(activeCfg.innerW * 0.5, SPEC.clearH - 0.14, SPEC.depth - 0.12);
      root.add(bar);
    } else if (_roomMode === 'boost' || _roomMode === 'disassemble') {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(activeCfg.innerW * 0.92, 0.06, 0.06),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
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

  return buildRoomMining3D;
}
