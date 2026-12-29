// Auto-ported from uploads/房间1.zip (ShelterArmory) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createArmory3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  function buildRoomArmory3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const _roomMode = (room.mode === 'alert' ? 'alert' : 'training');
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
        matY: 0.012,
        thresholdY: 0.016,
        hazardLineY: 0.023,
        refHumanRingY: 0.034
      };

      const CELL_CONFIGS = [
        { cells: 1, innerW: 4.00, outerW: 4.50, title: '1格 战术武器库', offsetX: -12.00 },
        { cells: 2, innerW: 8.25, outerW: 8.75, title: '2格 军械库与体能区', offsetX: -4.25 },
        { cells: 3, innerW: 12.75, outerW: 13.25, title: '3格 综合战术射击训练中心', offsetX: 8.75 }
      ];

      const state = {
        viewMode: 'all',        // '1' | '2' | '3' | 'all'
        alertMode: 'training',  // 'training' | 'alert'
        surfaceStyle: 'tactical', // 'tactical' | 'white'
        showRefHuman: true,
        showRulers: true,
        emissiveIntensity: calEmissive(0.75),
        panelExpanded: true
      };

      const registry = {
        doors: [],
        punchingBags: [],
        targets: [],
        targetLampMats: [],
        ceilingLampMats: [],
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

      // 战术深灰 / 哑光军绿混凝土墙面
      const tacticalWallTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#3b403e';
        ctx.fillRect(0, 0, w, h);
        // 下半哑光军绿墙裙
        ctx.fillStyle = '#394637';
        ctx.fillRect(0, h * 0.50, w, h * 0.50);
        // 安全黄分界线
        ctx.fillStyle = '#d97706';
        ctx.fillRect(0, h * 0.49, w, 10);
        // 模板拼缝
        ctx.strokeStyle = 'rgba(12, 16, 14, 0.52)';
        ctx.lineWidth = 3;
        for (let y = 0; y <= h; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        for (let x = 0; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        // 颗粒肌理
        for (let i = 0; i < 3600; i++) {
          const v = 35 + Math.floor(Math.random() * 44);
          ctx.fillStyle = `rgba(${v},${v + 3},${v},0.18)`;
          ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
      }, 2, 1);

      // 深灰战术混凝土地板
      const tacticalFloorTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#262b29';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#181c1a';
        ctx.lineWidth = 3;
        for (let i = 0; i <= 4; i++) {
          const p = (i * w) / 4;
          ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
        }
        for (let i = 0; i < 3000; i++) {
          const v = 28 + Math.floor(Math.random() * 32);
          ctx.fillStyle = `rgba(${v},${v + 2},${v},0.20)`;
          ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
      }, 2, 2);

      // 黑色橡胶训练地垫 + 敏捷格纹理
      const rubberMatTex = makeTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#17191a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#2e3436';
        ctx.lineWidth = 4;
        for (let i = 0; i <= 4; i++) {
          const p = (i * w) / 4;
          ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
        }
        // 微粒防滑点
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        for (let i = 0; i < 650; i++) {
          ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
      }, 2, 2);

      // 战术敏捷格纹理（用于 3 格中格）
      const agilityTex = makeTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#181b1c';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 6;
        for (let i = 0; i <= 4; i++) {
          const p = (i * w) / 4;
          ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
        }
      }, 1, 1);

      // 洞洞板背架纹理
      const pegboardTex = makeTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#1b1f21';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#090b0c';
        for (let y = 12; y < h; y += 20) {
          for (let x = 12; x < w; x += 20) {
            ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
          }
        }
      }, 2, 1);

      // 黄黑警示斜纹纹理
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

      // 红白同心圆战术标靶纸贴图
      const targetPaperTex = makeTexture(256, 360, (ctx, w, h) => {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 6;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        // 人形轮廓
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(w / 2, 82, 34, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.roundRect(w / 2 - 74, 122, 148, 200, 28); ctx.fill();
        // 红白同心圆
        const rings = [
          { r: 58, c: '#ef4444' },
          { r: 44, c: '#f8fafc' },
          { r: 30, c: '#ef4444' },
          { r: 16, c: '#facc15' }
        ];
        rings.forEach((rg) => {
          ctx.fillStyle = rg.c;
          ctx.beginPath(); ctx.arc(w / 2, 205, rg.r, 0, Math.PI * 2); ctx.fill();
        });
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TACTICAL-42', w / 2, 340);
      });

      // 挂墙权限面板 Canvas
      const accessCanvas = document.createElement('canvas');
      accessCanvas.width = 256;
      accessCanvas.height = 160;
      const accessCtx = accessCanvas.getContext('2d');
      function drawAccessPanel(isAlert) {
        accessCtx.fillStyle = '#0c120e';
        accessCtx.fillRect(0, 0, 256, 160);
        accessCtx.strokeStyle = isAlert ? '#ef4444' : '#34d399';
        accessCtx.lineWidth = 4;
        accessCtx.strokeRect(6, 6, 244, 148);
        accessCtx.fillStyle = '#94a3b8';
        accessCtx.font = 'bold 16px Inter, sans-serif';
        accessCtx.fillText('ARMORY CLEARANCE', 18, 34);
        accessCtx.fillStyle = isAlert ? '#ef4444' : '#34d399';
        accessCtx.font = 'bold 30px monospace';
        accessCtx.fillText(isAlert ? 'LOCKDOWN' : 'ACCESS OK', 18, 86);
        accessCtx.fillStyle = '#fde68a';
        accessCtx.font = 'bold 18px Inter, PingFang SC, sans-serif';
        accessCtx.fillText(isAlert ? '战备警戒 · 禁止领用' : '开放训练 · 登记领用', 18, 128);
      }
      drawAccessPanel(false);
      const accessTex = new THREE.CanvasTexture(accessCanvas);
      accessTex.encoding = THREE.sRGBEncoding;

      // 战术训练评分与体能排行榜大屏（3格中格）
      const leaderboardTex = makeTexture(512, 280, (ctx, w, h) => {
        ctx.fillStyle = '#0c1411';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 6;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(12, 12, w - 24, 46);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 24px Inter, PingFang SC, sans-serif';
        ctx.fillText('战术训练评分与体能排行榜 · TOP 4', 24, 43);

        const rows = [
          { rank: '01', name: '安保队长 · K.CHEN', score: '98.4 PTS', bar: 0.94, col: '#34d399' },
          { rank: '02', name: '突击手 · L.WANG', score: '94.2 PTS', bar: 0.86, col: '#38bdf8' },
          { rank: '03', name: '侦察兵 · M.ZHAO', score: '89.7 PTS', bar: 0.78, col: '#fbbf24' },
          { rank: '04', name: '见习员 · R.LIU', score: '83.5 PTS', bar: 0.68, col: '#94a3b8' }
        ];
        rows.forEach((r, i) => {
          const y = 94 + i * 44;
          ctx.fillStyle = '#fde68a';
          ctx.font = 'bold 20px monospace';
          ctx.fillText(r.rank, 28, y);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '19px Inter, PingFang SC, sans-serif';
          ctx.fillText(r.name, 72, y);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(280, y - 16, 120, 18);
          ctx.fillStyle = r.col;
          ctx.fillRect(280, y - 16, 120 * r.bar, 18);
          ctx.fillStyle = r.col;
          ctx.font = 'bold 17px monospace';
          ctx.fillText(r.score, 412, y - 1);
        });
      });

      function makeLabelSprite(text, bgColor = 'rgba(18,22,19,0.88)', textColor = '#fde68a', borderColor = 'rgba(245,158,11,0.65)') {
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
        tex.encoding = THREE.sRGBEncoding;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
        sp.scale.set(1.75, 0.35, 1);
        sp.renderOrder = 10;
        return sp;
      }

      // ============================================================
      // 4. 共享材质库
      // ============================================================
      const mats = {
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x22272a, metalness: 0.72, roughness: 0.42 }),
        matteBlack: new THREE.MeshStandardMaterial({ color: 0x15181a, metalness: 0.45, roughness: 0.65 }),
        midSteel: new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.68, roughness: 0.36 }),
        chrome: new THREE.MeshStandardMaterial({ color: 0xbac4cf, metalness: 0.88, roughness: 0.22 }),
        armyGreen: new THREE.MeshStandardMaterial({ color: 0x43543a, metalness: 0.25, roughness: 0.62 }),
        tacticalPad: new THREE.MeshStandardMaterial({ color: 0x2d4a36, metalness: 0.08, roughness: 0.82 }),
        safetyYellow: new THREE.MeshStandardMaterial({ color: 0xd99100, metalness: 0.22, roughness: 0.46 }),
        redLeather: new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.05, roughness: 0.72 }),
        pegboard: new THREE.MeshStandardMaterial({ map: pegboardTex, roughness: 0.72, metalness: 0.35 }),
        rubberMat: new THREE.MeshStandardMaterial({
          map: rubberMatTex, roughness: 0.88, metalness: 0.05,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
        }),
        agilityMat: new THREE.MeshStandardMaterial({
          map: agilityTex, roughness: 0.84, metalness: 0.05,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        }),
        hazard: new THREE.MeshStandardMaterial({
          map: hazardStripeTex, roughness: 0.65, metalness: 0.1,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        }),
        purpleFloor: new THREE.MeshBasicMaterial({
          color: 0x9333ea, transparent: true, opacity: 0.34,
          polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
        }),
        glassShield: new THREE.MeshStandardMaterial({
          color: 0xcbd5e1, transparent: true, opacity: 0.35, roughness: 0.18, metalness: 0.1, depthWrite: false
        })
      };

      function createRoomMaterials() {
        const wallMat = new THREE.MeshStandardMaterial({ map: tacticalWallTex, color: 0xffffff, roughness: 0.82, metalness: 0.08 });
        const floorMat = new THREE.MeshStandardMaterial({ map: tacticalFloorTex, color: 0xffffff, roughness: 0.84, metalness: 0.10 });
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0x262b2a, roughness: 0.88, metalness: 0.12 });
        registry.roomWallMats.push(wallMat);
        registry.floorMats.push(floorMat);
        registry.ceilingMats.push(ceilMat);
        return { wallMat, floorMat, ceilMat };
      }

      // ============================================================
      // 6. 五大核心子构件构建函数
      // ============================================================

      /**
       * 1) buildWeaponRack() — 哑光黑洞洞板背架 + 3~4 支步枪/冲锋枪/防暴盾牌
       */
      function buildWeaponRack(includeShield = true) {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.56, 0.10), mats.darkSteel);
        frame.position.set(0, 1.18, 0);
        frame.castShadow = true; frame.receiveShadow = true;
        g.add(frame);

        const board = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.44), mats.pegboard);
        board.position.set(0, 1.18, 0.062);
        g.add(board);

        const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.07, 0.14), mats.safetyYellow);
        topBar.position.set(0, 1.98, 0.02);
        g.add(topBar);

        // 3 支低模长步枪/冲锋枪轮廓
        [-0.44, -0.06, 0.30].forEach((x, idx) => {
          const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.055, idx === 1 ? 0.88 : 1.02, 0.06), mats.matteBlack);
          barrel.position.set(x, 1.24, 0.10);
          const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.28, 0.07), mats.armyGreen);
          stock.position.set(x, 0.82, 0.105);
          const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.05), mats.midSteel);
          mag.position.set(x, 1.10, 0.14);
          g.add(barrel, stock, mag);
        });

        // 防暴盾牌轮廓
        if (includeShield) {
          const shield = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 0.05), mats.matteBlack);
          shield.position.set(0.56, 1.10, 0.11);
          const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.06), mats.glassShield);
          visor.position.set(0.56, 1.32, 0.115);
          g.add(shield, visor);
        }
        return g;
      }

      /**
       * 2) buildAmmoLocker() & buildAmmoCrates() — 军绿双门弹药保险柜 & 可堆叠弹药箱
       */
      function buildAmmoLocker() {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.92, 0.54), mats.armyGreen);
        body.position.y = 0.96;
        body.castShadow = true; body.receiveShadow = true;
        g.add(body);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.10, 0.56), mats.hazard);
        strip.position.y = 1.76;
        g.add(strip);

        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.62, 0.02), mats.matteBlack);
        seam.position.set(0, 0.86, 0.275);
        g.add(seam);

        // 转盘密码锁
        [-0.14, 0.14].forEach((x) => {
          const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 16), mats.chrome);
          dial.rotation.x = Math.PI / 2;
          dial.position.set(x, 1.02, 0.285);
          g.add(dial);
        });
        return g;
      }

      function buildAmmoCrates() {
        const g = new THREE.Group();
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.36, 0.44), mats.armyGreen);
        c1.position.set(0, 0.18, 0); c1.castShadow = true; c1.receiveShadow = true;
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.40), mats.armyGreen);
        c2.position.set(0.04, 0.52, -0.02); c2.rotation.y = 0.16; c2.castShadow = true;
        const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.30, 0.38), mats.darkSteel);
        c3.position.set(-0.62, 0.15, 0.08); c3.rotation.y = -0.14; c3.castShadow = true;
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 0.46), mats.safetyYellow);
        band.position.set(0, 0.18, 0);
        g.add(c1, c2, c3, band);
        return g;
      }

      /**
       * 3) buildGunBench() — 枪械维护工作台（钢架 + 战术绿操作垫 + 工具盒与备件弹匣）
       */
      function buildGunBench(w = 1.46) {
        const g = new THREE.Group();
        const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, 0.68), mats.darkSteel);
        top.position.y = 0.86; top.castShadow = true; top.receiveShadow = true;
        g.add(top);

        const pad = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, 0.015, 0.48), mats.tacticalPad);
        pad.position.set(0, 0.902, 0.02);
        g.add(pad);

        // 四角钢腿
        [-w / 2 + 0.08, w / 2 - 0.08].forEach((x) => {
          [-0.26, 0.26].forEach((z) => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.83, 0.06), mats.midSteel);
            leg.position.set(x, 0.415, z); leg.castShadow = true;
            g.add(leg);
          });
        });

        // 工具盒与弹匣
        const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.22), mats.redLeather);
        toolbox.position.set(-w * 0.28, 1.00, -0.10);
        const mag1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.16), mats.matteBlack);
        mag1.position.set(0.18, 0.925, 0.06); mag1.rotation.y = 0.3;
        const mag2 = mag1.clone(); mag2.position.set(0.28, 0.925, 0.04); mag2.rotation.y = 0.1;
        g.add(toolbox, mag1, mag2);
        return g;
      }

      /**
       * 4) buildTrainingRig() — 悬吊沙袋（支持微幅晃动） + 卧推杠铃架 / 哑铃架
       */
      function buildPunchingBag() {
        const g = new THREE.Group();
        const pivot = new THREE.Group();
        pivot.position.y = SPEC.clearH - 0.04;
        g.add(pivot);

        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 8), mats.chrome);
        chain.position.y = -0.36;
        const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.19, 1.18, 16), mats.redLeather);
        bag.position.y = -1.30; bag.castShadow = true;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.10, 16), mats.safetyYellow);
        band.position.y = -1.05;
        pivot.add(chain, bag, band);

        registry.punchingBags.push({ pivot, phase: Math.random() * Math.PI * 2 });
        return g;
      }

      function buildBenchPress() {
        const g = new THREE.Group();
        const bench = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 1.18), mats.matteBlack);
        bench.position.set(0, 0.44, 0); bench.castShadow = true;
        const legF = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.08), mats.darkSteel);
        legF.position.set(0, 0.21, 0.42);
        const legB = legF.clone(); legB.position.z = -0.42;

        // 杠铃架立柱
        [-0.52, 0.52].forEach((x) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.08), mats.safetyYellow);
          post.position.set(x, 0.59, -0.46); post.castShadow = true;
          g.add(post);
        });
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.75, 10), mats.chrome);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 1.10, -0.46);
        [-0.70, 0.70].forEach((x) => {
          const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.06, 16), mats.matteBlack);
          plate.rotation.z = Math.PI / 2;
          plate.position.set(x, 1.10, -0.46);
          g.add(plate);
        });
        g.add(bench, legF, legB, bar);
        return g;
      }

      function buildDumbbellRack() {
        const g = new THREE.Group();
        const rack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.68, 0.42), mats.darkSteel);
        rack.position.y = 0.34; rack.castShadow = true;
        g.add(rack);
        for (let i = 0; i < 4; i++) {
          const x = -0.42 + i * 0.28;
          const db = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 10), mats.matteBlack);
          db.rotation.x = Math.PI / 2;
          db.position.set(x, 0.74, 0.0);
          g.add(db);
        }
        return g;
      }

      /**
       * 5) buildShootingTarget() — 钢制靶架 + 红白同心圆标靶 + 冷白靶灯 + 可前后滑移轨道
       */
      function buildShootingTarget() {
        const g = new THREE.Group();
        // 顶部滑轨
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 2.25), mats.darkSteel);
        rail.position.set(0, SPEC.clearH - 0.14, 0.85);
        g.add(rail);

        // 小型冷白靶道灯
        const lampMat = new THREE.MeshStandardMaterial({
          color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
        });
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.14), lampMat);
        lamp.position.set(0, SPEC.clearH - 0.18, 0.24);
        g.add(lamp);
        registry.emissiveMats.push(lampMat);
        registry.targetLampMats.push(lampMat);

        // 可前后轻微移动的靶架
        const carriage = new THREE.Group();
        carriage.position.set(0, 0, 0.12);
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.88, 0.06), mats.midSteel);
        stand.position.y = 0.94;
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.42), mats.darkSteel);
        base.position.y = 0.03;
        const paper = new THREE.Mesh(
          new THREE.PlaneGeometry(0.68, 0.96),
          new THREE.MeshStandardMaterial({ map: targetPaperTex, side: THREE.DoubleSide, roughness: 0.72 })
        );
        paper.position.set(0, 1.38, 0.045);
        carriage.add(stand, base, paper);
        g.add(carriage);

        registry.targets.push({ carriage, baseZ: 0.12, phase: Math.random() * Math.PI * 2 });
        return g;
      }

      // 挂墙权限面板 / 排行榜大屏 / 顶部灯槽 / 射击台护栏
      function buildAccessPanel() {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.40, 0.56), mats.darkSteel);
        const screenMat = new THREE.MeshStandardMaterial({
          map: accessTex, emissiveMap: accessTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.25,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.30), screenMat);
        face.rotation.y = Math.PI / 2;
        face.position.x = 0.062;
        g.add(box, face);
        registry.emissiveMats.push(screenMat);
        return g;
      }

      function buildCeilingLightTrough(len = 2.2) {
        const g = new THREE.Group();
        const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.20), mats.darkSteel);
        const glowMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0, emissive: 0xcbd5e1, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
        });
        const tube = new THREE.Mesh(new THREE.BoxGeometry(len - 0.12, 0.04, 0.12), glowMat);
        tube.position.y = -0.045;
        g.add(housing, tube);
        registry.emissiveMats.push(glowMat);
        registry.ceilingLampMats.push(glowMat);
        return g;
      }

      function buildShootingLineDeck(w = 3.6) {
        const g = new THREE.Group();
        const desk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.96, 0.42), mats.darkSteel);
        desk.position.y = 0.48; desk.castShadow = true;
        g.add(desk);
        // 防弹透明隔板（3个射位）
        [-w / 3, 0, w / 3].forEach((x) => {
          const div = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.15, 0.56), mats.glassShield);
          div.position.set(x, 1.54, 0);
          g.add(div);
        });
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
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), new THREE.LineBasicMaterial({ color: 0xf59e0b })));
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
          includeDoor: false,
          doorKey: rightDoorKey,
          canOpen: hasAdjRight,
        }));

        if (cfg.cells === 1) {
          // ■ 1格（战术武器库）
          const access = buildAccessPanel();
          access.position.set(0.025, 1.48, 1.25);
          root.add(access);

          const rack = buildWeaponRack(true); rack.position.set(1.18, 0, 0.13);
          const locker = buildAmmoLocker(); locker.position.set(3.16, 0, 0.33);
          const bench = buildGunBench(1.42); bench.position.set(1.26, 0, 2.25);
          const crates = buildAmmoCrates(); crates.position.set(3.10, 0, 2.25);
          const light = buildCeilingLightTrough(2.4); light.position.set(2.00, SPEC.clearH - 0.08, 1.85);
          root.add(rack, locker, bench, crates, light);

          /* refHuman omitted in Vault 42 */
        } else if (cfg.cells === 2) {
          // ■ 2格（军械库与体能区）
          root.add(buildPartitionMarker(4.125));
          const midHazard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.010, 3.2), mats.hazard);
          midHazard.position.set(4.125, SPEC.hazardLineY, 2.00);
          midHazard.renderOrder = 3;
          root.add(midHazard);

          const access = buildAccessPanel(); access.position.set(0.025, 1.48, 1.25);
          root.add(access);

          // 左半区：军械保管区
          const r1 = buildWeaponRack(true); r1.position.set(0.95, 0, 0.13);
          const r2 = buildWeaponRack(false); r2.position.set(2.48, 0, 0.13);
          const locker = buildAmmoLocker(); locker.position.set(3.48, 0, 0.33);
          const bench = buildGunBench(1.48); bench.position.set(1.38, 0, 2.35);
          const crates = buildAmmoCrates(); crates.position.set(3.25, 0, 2.35);
          root.add(r1, r2, locker, bench, crates);

          // 右半区：体能格斗训练区
          const mat = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.012, 3.10), mats.rubberMat);
          mat.position.set(6.25, SPEC.matY, 2.05);
          mat.renderOrder = 2;
          root.add(mat);

          const bag1 = buildPunchingBag(); bag1.position.set(5.15, 0, 1.65);
          const bag2 = buildPunchingBag(); bag2.position.set(6.05, 0, 1.65);
          const press = buildBenchPress(); press.position.set(7.20, 0, 1.55);
          const db = buildDumbbellRack(); db.position.set(6.85, 0, 3.05);
          root.add(bag1, bag2, press, db);

          const midLight = buildCeilingLightTrough(2.6); midLight.position.set(4.125, SPEC.clearH - 0.08, 1.85);
          root.add(midLight);

          /* refHuman omitted in Vault 42 */
        } else {
          // ■ 3格（综合战术射击训练中心）
          root.add(buildPartitionMarker(4.125));
          root.add(buildPartitionMarker(8.625));

          const access = buildAccessPanel(); access.position.set(0.025, 1.48, 1.25);
          root.add(access);

          // 左格：军械发放区
          const r1 = buildWeaponRack(true); r1.position.set(0.92, 0, 0.13);
          const r2 = buildWeaponRack(false); r2.position.set(2.42, 0, 0.13);
          const locker = buildAmmoLocker(); locker.position.set(3.44, 0, 0.33);
          const bench = buildGunBench(1.65); bench.position.set(1.68, 0, 2.40);
          const crates = buildAmmoCrates(); crates.position.set(3.38, 0, 2.45);
          root.add(r1, r2, locker, bench, crates);

          // 中格：体能与战术沙盘区
          const agile = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.012, 2.85), mats.agilityMat);
          agile.position.set(6.375, SPEC.matY, 2.15);
          agile.renderOrder = 2;
          root.add(agile);

          const lbFrame = new THREE.Mesh(new THREE.BoxGeometry(3.25, 1.62, 0.08), mats.darkSteel);
          lbFrame.position.set(6.375, 1.68, SPEC.backGap + 0.04);
          const lbFace = new THREE.Mesh(
            new THREE.PlaneGeometry(3.10, 1.48),
            new THREE.MeshStandardMaterial({
              map: leaderboardTex, emissiveMap: leaderboardTex, emissive: 0xffffff,
              emissiveIntensity: state.emissiveIntensity, roughness: 0.25,
              polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
            })
          );
          lbFace.position.set(6.375, 1.68, SPEC.backGap + 0.095);
          root.add(lbFrame, lbFace);
          registry.emissiveMats.push(lbFace.material);

          const bag1 = buildPunchingBag(); bag1.position.set(5.15, 0, 1.95);
          const bag2 = buildPunchingBag(); bag2.position.set(6.05, 0, 1.95);
          const db = buildDumbbellRack(); db.position.set(7.45, 0, 2.65);
          root.add(bag1, bag2, db);

          // 右格：室内实弹射击靶道
          [9.55, 10.75, 11.95].forEach((tx) => {
            const tgt = buildShootingTarget();
            tgt.position.set(tx, 0, SPEC.backGap + 0.06);
            root.add(tgt);
          });
          const firingLine = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.010, 0.14), mats.hazard);
          firingLine.position.set(10.75, SPEC.hazardLineY, 2.55);
          firingLine.renderOrder = 3;
          const booth = buildShootingLineDeck(3.45);
          booth.position.set(10.75, 0, 2.95);
          root.add(firingLine, booth);

          const lL = buildCeilingLightTrough(2.2); lL.position.set(2.00, SPEC.clearH - 0.08, 1.85);
          const lC = buildCeilingLightTrough(2.2); lC.position.set(6.375, SPEC.clearH - 0.08, 1.85);
          root.add(lL, lC);

          /* refHuman omitted in Vault 42 */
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

  return buildRoomArmory3D;
}
