// Auto-ported from uploads/房间1.zip (ShelterBathhouse) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createBathhouse3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  function buildRoomBathhouse3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const _roomMode = (room.mode === 'clean' ? 'clean' : 'open');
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
        deckY: 0.012,
        thresholdY: 0.016,
        refHumanRingY: 0.032
      };

      const CELL_CONFIGS = [
        { cells: 1, innerW: 4.00, outerW: 4.50, title: '1格 标准淋浴间', offsetX: -12.00 },
        { cells: 2, innerW: 8.25, outerW: 8.75, title: '2格 综合洗浴澡堂', offsetX: -4.25 },
        { cells: 3, innerW: 12.75, outerW: 13.25, title: '3格 大型公共汤泉浴池', offsetX: 8.75 }
      ];

      const state = {
        viewMode: 'all',        // '1' | '2' | '3' | 'all'
        bathMode: 'open',       // 'open' | 'clean'
        surfaceStyle: 'tile',   // 'tile' | 'white'
        showRefHuman: true,
        showRulers: true,
        emissiveIntensity: calEmissive(0.75),
        panelExpanded: true
      };

      const registry = {
        doors: [],
        vaporLampMats: [],
        underwaterMats: [],
        mirrorLampMats: [],
        saunaLampMats: [],
        emissiveMats: [],
        roomWallMats: [],
        floorMats: [],
        ceilingMats: [],
        steamParticles: [],
        waterSurfaces: []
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

      // 雾蓝灰 / 暖白马赛克瓷砖墙面
      const mosaicWallTex = makeTexture(512, 512, (ctx, w, h) => {
        // 上段暖白瓷砖
        const tile = 32;
        for (let y = 0; y < h; y += tile) {
          for (let x = 0; x < w; x += tile) {
            const isLower = y > h * 0.48;
            const jitter = ((x * 7 + y * 13) % 13) - 6;
            if (isLower) {
              ctx.fillStyle = `rgb(${112 + jitter}, ${142 + jitter}, ${160 + jitter})`;
            } else {
              ctx.fillStyle = `rgb(${224 + Math.floor(jitter * 0.6)}, ${228 + Math.floor(jitter * 0.6)}, ${224 + Math.floor(jitter * 0.6)})`;
            }
            ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
          }
        }
        // 砖缝
        ctx.strokeStyle = 'rgba(70, 92, 108, 0.32)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i <= w; i += tile) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
        }
        // 碧蓝腰线装饰带
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(0, h * 0.46, w, 12);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, h * 0.46 + 12, w, 6);
      }, 2, 1);

      // 防滑瓷砖地砖纹理
      const tileFloorTex = makeTexture(512, 512, (ctx, w, h) => {
        const s = 64;
        for (let y = 0; y < h; y += s) {
          for (let x = 0; x < w; x += s) {
            const alt = ((x / s + y / s) % 2) === 0;
            ctx.fillStyle = alt ? '#607484' : '#536776';
            ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
            // 防滑微粒
            ctx.fillStyle = 'rgba(255,255,255,0.06)';
            ctx.fillRect(x + 12, y + 12, 4, 4);
            ctx.fillRect(x + 42, y + 38, 4, 4);
          }
        }
        ctx.strokeStyle = '#2d3b46';
        ctx.lineWidth = 3;
        for (let i = 0; i <= w; i += s) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
        }
      }, 2, 2);

      // 泡池小马赛克贴图
      const poolTileTex = makeTexture(256, 256, (ctx, w, h) => {
        const s = 16;
        for (let y = 0; y < h; y += s) {
          for (let x = 0; x < w; x += s) {
            const j = ((x * 5 + y * 11) % 18) - 9;
            ctx.fillStyle = `rgb(${28 + j}, ${126 + j}, ${158 + j})`;
            ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
          }
        }
      }, 3, 1);

      // 黄黑防滑门槛条纹理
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

      // 不锈钢长条排水格栅纹理
      const drainTex = makeTexture(256, 64, (ctx, w, h) => {
        ctx.fillStyle = '#1f2933';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#9aa8b6';
        for (let x = 6; x < w; x += 16) {
          ctx.fillRect(x, 6, 8, h - 12);
        }
      }, 2, 1);

      // 日式/复古马赛克山水壁画（用于 3 格汤泉背墙）
      const muralTex = makeTexture(512, 256, (ctx, w, h) => {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#bae6fd');
        sky.addColorStop(0.55, '#e0f2fe');
        sky.addColorStop(1, '#fef3c7');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // 太阳
        ctx.fillStyle = '#fb923c';
        ctx.beginPath(); ctx.arc(w * 0.76, h * 0.30, 30, 0, Math.PI * 2); ctx.fill();

        // 远山
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(0, h); ctx.lineTo(w * 0.22, h * 0.42); ctx.lineTo(w * 0.42, h * 0.65);
        ctx.lineTo(w * 0.60, h * 0.22); ctx.lineTo(w * 0.88, h * 0.72); ctx.lineTo(w, h * 0.56);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();

        // 雪顶
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(w * 0.60, h * 0.22);
        ctx.lineTo(w * 0.53, h * 0.36); ctx.lineTo(w * 0.58, h * 0.34);
        ctx.lineTo(w * 0.62, h * 0.38); ctx.lineTo(w * 0.67, h * 0.34);
        ctx.closePath(); ctx.fill();

        // 水波
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, h * 0.76, w, h * 0.24);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(30 + i * 76, h * 0.84 + (i % 2) * 14);
          ctx.lineTo(80 + i * 76, h * 0.84 + (i % 2) * 14);
          ctx.stroke();
        }
        // 马赛克细网格覆盖
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        for (let x = 0; x <= w; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y <= h; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      });

      // 水温/排湿面板 Canvas 动态绘制
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = 256;
      tempCanvas.height = 160;
      const tempCtx = tempCanvas.getContext('2d');
      function drawTempPanel(isClean) {
        tempCtx.fillStyle = '#0c1821';
        tempCtx.fillRect(0, 0, 256, 160);
        tempCtx.strokeStyle = isClean ? '#38bdf8' : '#34d399';
        tempCtx.lineWidth = 4;
        tempCtx.strokeRect(6, 6, 244, 148);
        tempCtx.fillStyle = '#94a3b8';
        tempCtx.font = 'bold 16px Inter, PingFang SC, sans-serif';
        tempCtx.fillText(isClean ? 'CLEAN / DEHUMIDIFY' : 'BATH TEMP / HUMIDITY', 18, 34);
        tempCtx.fillStyle = isClean ? '#38bdf8' : '#fbbf24';
        tempCtx.font = 'bold 44px monospace';
        tempCtx.fillText(isClean ? '58°C' : '41°C', 18, 92);
        tempCtx.fillStyle = isClean ? '#7dd3fc' : '#34d399';
        tempCtx.font = 'bold 26px Inter, PingFang SC, sans-serif';
        tempCtx.fillText(isClean ? '排湿 32%' : '湿度 78%', 18, 134);
      }
      drawTempPanel(false);
      const tempScreenTex = new THREE.CanvasTexture(tempCanvas);
      tempScreenTex.encoding = THREE.sRGBEncoding;

      // 3D 标签精灵
      function makeLabelSprite(text, bgColor = 'rgba(14,23,29,0.88)', textColor = '#bae6fd', borderColor = 'rgba(56,189,248,0.65)') {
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
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x2a3540, metalness: 0.72, roughness: 0.42 }),
        stainless: new THREE.MeshStandardMaterial({ color: 0xc5d1dc, metalness: 0.86, roughness: 0.22 }),
        frostedGlass: new THREE.MeshStandardMaterial({
          color: 0xdbeafe, roughness: 0.38, metalness: 0.08,
          transparent: true, opacity: 0.46, depthWrite: false
        }),
        ceramic: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.08 }),
        mirror: new THREE.MeshStandardMaterial({ color: 0xd8eef8, metalness: 0.92, roughness: 0.08 }),
        wood: new THREE.MeshStandardMaterial({ color: 0xc19664, roughness: 0.72, metalness: 0.05 }),
        woodDark: new THREE.MeshStandardMaterial({ color: 0x8f663a, roughness: 0.76, metalness: 0.05 }),
        towel: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.90, metalness: 0.0 }),
        locker: new THREE.MeshStandardMaterial({ color: 0x7b98ad, roughness: 0.48, metalness: 0.35 }),
        poolTile: new THREE.MeshStandardMaterial({ map: poolTileTex, roughness: 0.38, metalness: 0.12 }),
        safetyYellow: new THREE.MeshStandardMaterial({ color: 0xd99100, metalness: 0.22, roughness: 0.48 }),
        hazard: new THREE.MeshStandardMaterial({
          map: hazardStripeTex, roughness: 0.65, metalness: 0.1,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        }),
        drain: new THREE.MeshStandardMaterial({
          map: drainTex, roughness: 0.40, metalness: 0.75,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        }),
        purpleFloor: new THREE.MeshBasicMaterial({
          color: 0x9333ea, transparent: true, opacity: 0.34,
          polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
        }),
        soapBlue: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 }),
        soapPink: new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 }),
        leaf: new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 })
      };

      function createRoomMaterials() {
        const wallMat = new THREE.MeshStandardMaterial({ map: mosaicWallTex, color: 0xffffff, roughness: 0.58, metalness: 0.06 });
        const floorMat = new THREE.MeshStandardMaterial({ map: tileFloorTex, color: 0xffffff, roughness: 0.75, metalness: 0.08 });
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ea, roughness: 0.85, metalness: 0.05 });
        registry.roomWallMats.push(wallMat);
        registry.floorMats.push(floorMat);
        registry.ceilingMats.push(ceilMat);
        return { wallMat, floorMat, ceilMat };
      }

      // ============================================================
      // 6. 五大核心子构件构建函数
      // ============================================================

      /**
       * 1) buildShowerStall() — 磨砂毛玻璃隔断 + 花洒 + 混水阀 + 置物架 + 长条排水格栅
       */
      function buildShowerStall(bays = 2) {
        const g = new THREE.Group();
        const bayW = 0.92;
        const totalW = bayW * bays;
        const d = 1.08;
        const h = 2.10;

        // 地面不锈钢长条排水格栅（Y=0.012, renderOrder=2）
        const drainBar = new THREE.Mesh(new THREE.BoxGeometry(totalW - 0.12, 0.012, 0.12), mats.drain);
        drainBar.position.set(0, SPEC.deckY, -d / 2 + 0.18);
        drainBar.renderOrder = 2;
        g.add(drainBar);

        for (let i = 0; i <= bays; i++) {
          const x = -totalW / 2 + i * bayW;
          // 磨砂半透明毛玻璃隔板
          const glass = new THREE.Mesh(new THREE.BoxGeometry(0.025, h - 0.10, d), mats.frostedGlass);
          glass.position.set(x, h / 2 + 0.02, 0);
          g.add(glass);

          // 不锈钢立框（顶梁与立柱尺寸微错开，零共面）
          const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, 0.045), mats.stainless);
          frontPost.position.set(x, h / 2, d / 2);
          g.add(frontPost);
        }

        // 顶部横梁（略高于立柱顶面防共面）
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.08, 0.05, 0.06), mats.stainless);
        topBeam.position.set(0, h + 0.025, d / 2);
        g.add(topBeam);

        // 每个淋浴位：顶喷圆盘花洒 + 立管 + 混水阀 + 墙角香皂/洗发水置物架
        for (let b = 0; b < bays; b++) {
          const cx = -totalW / 2 + bayW * (b + 0.5);
          const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.05, 10), mats.stainless);
          riser.position.set(cx, 1.48, -d / 2 + 0.08);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.34), mats.stainless);
          arm.position.set(cx, 2.00, -d / 2 + 0.24);
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.028, 18), mats.stainless);
          head.position.set(cx, 1.97, -d / 2 + 0.38);

          const mixer = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.07), mats.stainless);
          mixer.position.set(cx, 1.02, -d / 2 + 0.09);

          const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.14), mats.stainless);
          shelf.position.set(cx + 0.24, 1.18, -d / 2 + 0.12);
          const bottle1 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 10), mats.soapBlue);
          bottle1.position.set(cx + 0.20, 1.26, -d / 2 + 0.12);
          const bottle2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 10), mats.soapPink);
          bottle2.position.set(cx + 0.28, 1.25, -d / 2 + 0.12);

          g.add(riser, arm, head, mixer, shelf, bottle1, bottle2);
        }
        return g;
      }

      /**
       * 2) buildHotTubPool() — 碧蓝泡澡汤池（马赛克池沿 + 台阶 + 水下灯带 + 水汽粒子 + 小木桶）
       */
      function buildHotTubPool(w = 2.65, d = 1.95) {
        const g = new THREE.Group();
        const wallH = 0.56;
        const wallT = 0.18;

        // 池底与水下灯带
        const floor = new THREE.Mesh(new THREE.BoxGeometry(w - wallT * 2, 0.08, d - wallT * 2), mats.poolTile);
        floor.position.y = 0.04;
        g.add(floor);

        // 四周砌筑池沿
        const sideN = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, wallT), mats.poolTile);
        sideN.position.set(0, wallH / 2, -d / 2 + wallT / 2);
        const sideS = sideN.clone(); sideS.position.z = d / 2 - wallT / 2;
        const sideW = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, d - wallT * 2), mats.poolTile);
        sideW.position.set(-w / 2 + wallT / 2, wallH / 2, 0);
        const sideE = sideW.clone(); sideE.position.x = w / 2 - wallT / 2;
        [sideN, sideS, sideW, sideE].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });

        // 池沿压顶大理石边（略宽略厚，零共面）
        const capN = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.05, wallT + 0.05), mats.ceramic);
        capN.position.set(0, wallH + 0.025, -d / 2 + wallT / 2);
        const capS = capN.clone(); capS.position.z = d / 2 - wallT / 2;
        const capW = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.05, 0.05, d - wallT * 2 - 0.02), mats.ceramic);
        capW.position.set(-w / 2 + wallT / 2, wallH + 0.025, 0);
        const capE = capW.clone(); capE.position.x = w / 2 - wallT / 2;
        g.add(capN, capS, capW, capE);

        // 防滑入池台阶
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.34), mats.poolTile);
        step.position.set(0, 0.12, d / 2 + 0.18);
        step.castShadow = true; step.receiveShadow = true;
        g.add(step);

        // 池底暖青微发光灯带
        const glowMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8, emissive: 0x22d3ee, emissiveIntensity: state.emissiveIntensity, roughness: 0.25
        });
        const ledN = new THREE.Mesh(new THREE.BoxGeometry(w - wallT * 2.6, 0.05, 0.04), glowMat);
        ledN.position.set(0, 0.24, -d / 2 + wallT + 0.03);
        const ledS = ledN.clone(); ledS.position.z = d / 2 - wallT - 0.03;
        g.add(ledN, ledS);
        registry.emissiveMats.push(glowMat);
        registry.underwaterMats.push(glowMat);

        // 半透明碧蓝水面（轻微波动）
        const waterMat = new THREE.MeshStandardMaterial({
          color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: calEmissive(0.28),
          roughness: 0.14, metalness: 0.2, transparent: true, opacity: 0.72, depthWrite: false
        });
        const water = new THREE.Mesh(new THREE.PlaneGeometry(w - wallT * 2 - 0.02, d - wallT * 2 - 0.02), waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.y = wallH - 0.08;
        water.renderOrder = 3;
        g.add(water);
        registry.waterSurfaces.push({ mesh: water, baseY: wallH - 0.08 });

        // 池边小木桶与舀水勺
        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 14), mats.wood);
        bucket.position.set(w / 2 - 0.16, wallH + 0.13, d / 2 - 0.22);
        const ladle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.24), mats.woodDark);
        ladle.position.set(w / 2 - 0.14, wallH + 0.21, d / 2 - 0.20);
        ladle.rotation.y = 0.55;
        g.add(bucket, ladle);

        // 上升柔和白色水汽粒子
        const steamCount = 26;
        const steamGeo = new THREE.SphereGeometry(0.14, 8, 8);
        for (let i = 0; i < steamCount; i++) {
          const sMat = new THREE.MeshBasicMaterial({
            color: 0xf0f9ff, transparent: true, opacity: 0.22, depthWrite: false
          });
          const p = new THREE.Mesh(steamGeo, sMat);
          const bx = (Math.random() - 0.5) * (w - wallT * 2.5);
          const bz = (Math.random() - 0.5) * (d - wallT * 2.5);
          const phase = Math.random();
          p.position.set(bx, wallH + phase * 1.15, bz);
          p.renderOrder = 5;
          g.add(p);
          registry.steamParticles.push({ mesh: p, mat: sMat, baseX: bx, baseZ: bz, minY: wallH - 0.02, span: 1.25, phase, speed: 0.18 + Math.random() * 0.14 });
        }

        return g;
      }

      /**
       * 3) buildWashbasinCounter() — 双/三槽洗手台与防雾镜柜
       */
      function buildWashbasinCounter(slots = 2) {
        const g = new THREE.Group();
        const w = slots === 3 ? 2.18 : 1.50;
        const counter = new THREE.Mesh(new THREE.BoxGeometry(w, 0.80, 0.52), mats.ceramic);
        counter.position.y = 0.40;
        counter.castShadow = true; counter.receiveShadow = true;
        g.add(counter);

        const baseCabinet = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.68, 0.46), mats.locker);
        baseCabinet.position.set(0, 0.34, -0.02);
        g.add(baseCabinet);

        // 陶瓷台盆与水龙头
        for (let i = 0; i < slots; i++) {
          const x = -w / 2 + (w / slots) * (i + 0.5);
          const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.08, 16), mats.ceramic);
          basin.position.set(x, 0.82, 0.04);
          const faucet = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.12), mats.stainless);
          faucet.position.set(x, 0.89, -0.14);
          g.add(basin, faucet);
        }

        // 防雾镜面（相对墙框前移 16mm，零共面）
        const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.84, 0.06), mats.darkSteel);
        mirrorFrame.position.set(0, 1.52, -0.22);
        const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.10, 0.74), mats.mirror);
        mirrorGlass.position.set(0, 1.52, -0.175);
        g.add(mirrorFrame, mirrorGlass);

        // 镜顶暖白灯带
        const lightMat = new THREE.MeshStandardMaterial({
          color: 0xfff5db, emissive: 0xffe4b5, emissiveIntensity: state.emissiveIntensity, roughness: 0.25
        });
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.05, 0.08), lightMat);
        bar.position.set(0, 1.98, -0.16);
        g.add(bar);
        registry.emissiveMats.push(lightMat);
        registry.mirrorLampMats.push(lightMat);
        return g;
      }

      /**
       * 4) buildChangingBench() & buildLockerBank() — 防潮原木长凳 + 金属更衣柜
       */
      function buildChangingBench(len = 1.48) {
        const g = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.09), mats.wood);
          slat.position.set(0, 0.44, -0.16 + i * 0.11);
          slat.castShadow = true;
          g.add(slat);
        }
        [-len / 2 + 0.16, len / 2 - 0.16].forEach((x) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.36), mats.darkSteel);
          leg.position.set(x, 0.21, 0);
          leg.castShadow = true;
          g.add(leg);
        });
        // 叠好的白毛巾
        const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.20), mats.towel);
        t1.position.set(len * 0.28, 0.485, 0.0);
        const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.045, 0.18), mats.towel);
        t2.position.set(len * 0.28, 0.532, 0.0);
        g.add(t1, t2);
        return g;
      }

      function buildLockerBank(cols = 3) {
        const g = new THREE.Group();
        const cw = 0.40;
        const totalW = cw * cols;
        const body = new THREE.Mesh(new THREE.BoxGeometry(totalW, 1.82, 0.48), mats.locker);
        body.position.y = 0.91;
        body.castShadow = true; body.receiveShadow = true;
        g.add(body);

        for (let i = 0; i < cols; i++) {
          const x = -totalW / 2 + cw * (i + 0.5);
          const seam = new THREE.Mesh(new THREE.BoxGeometry(0.015, 1.72, 0.012), mats.darkSteel);
          seam.position.set(x + cw / 2 - 0.01, 0.91, 0.244);
          const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.03), mats.stainless);
          handle.position.set(x + 0.11, 1.02, 0.258);
          const vent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.015), mats.darkSteel);
          vent.position.set(x, 1.56, 0.246);
          g.add(seam, handle, vent);
        }
        return g;
      }

      /**
       * 5) buildTempControlPanel() & buildVaporLamp() — 水温排湿面板 & 暖黄防潮灯
       */
      function buildTempControlPanel() {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.56), mats.darkSteel);
        const screenMat = new THREE.MeshStandardMaterial({
          map: tempScreenTex, emissiveMap: tempScreenTex, emissive: 0xffffff,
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

      function buildVaporLamp() {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.06, 16), mats.darkSteel);
        const bulbMat = new THREE.MeshStandardMaterial({
          color: 0xffe4a3, emissive: 0xffc966, emissiveIntensity: state.emissiveIntensity, roughness: 0.25
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), bulbMat);
        bulb.scale.set(1.0, 0.55, 1.35);
        bulb.position.y = -0.05;
        g.add(base, bulb);
        registry.emissiveMats.push(bulbMat);
        registry.vaporLampMats.push(bulbMat);
        return g;
      }

      // 桑拿微缩舱（用于 3 格前景）
      function buildSaunaCabin() {
        const g = new THREE.Group();
        const w = 1.45, h = 2.08, d = 1.15;
        const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), mats.woodDark);
        back.position.set(0, h / 2, -d / 2);
        const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, d), mats.woodDark);
        sideL.position.set(-w / 2, h / 2, 0);
        const sideR = sideL.clone(); sideR.position.x = w / 2;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.10, d + 0.14), mats.wood);
        roof.position.set(0, h + 0.05, 0);
        const glassDoor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, h - 0.08, 0.04), mats.frostedGlass);
        glassDoor.position.set(0, h / 2, d / 2 - 0.02);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(w - 0.20, 0.08, 0.42), mats.wood);
        bench.position.set(0, 0.56, -0.22);
        const lampMat = new THREE.MeshStandardMaterial({
          color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: state.emissiveIntensity, roughness: 0.3
        });
        const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 0.30, 0.05, 0.06), lampMat);
        strip.position.set(0, h - 0.14, -d / 2 + 0.09);
        g.add(back, sideL, sideR, roof, glassDoor, bench, strip);
        registry.emissiveMats.push(lampMat);
        registry.saunaLampMats.push(lampMat);
        return g;
      }

      // 盆栽微缩摆件
      function buildPottedPlant() {
        const g = new THREE.Group();
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 12), mats.ceramic);
        pot.position.y = 0.12;
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.20, 0), mats.leaf);
        bush.position.y = 0.38;
        g.add(pot, bush);
        return g;
      }

      // 隔墙 0.25m 紫色虚线与地面分界带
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
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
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

        // 地板底衬（顶面 Y = -0.025）
        const floorBase = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, 0.175, SPEC.depth + 0.25), mats.darkSteel);
        floorBase.position.set(cfg.innerW / 2, -0.1125, SPEC.depth / 2 - 0.125);
        floorBase.receiveShadow = true; root.add(floorBase);

        // 室内防滑地砖（顶面 Y = 0.000）
        // 背墙与顶板
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, SPEC.clearH, SPEC.wallThick), wallMat);
        backWall.position.set(cfg.innerW / 2, SPEC.clearH / 2, -SPEC.wallThick / 2);
        backWall.castShadow = true; backWall.receiveShadow = true; root.add(backWall);

        // 左右标准带门外墙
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
          // ■ 1格（标准淋浴间）
          const temp = buildTempControlPanel();
          temp.position.set(0.025, 1.48, 1.25);
          root.add(temp);

          const shower = buildShowerStall(2);
          shower.position.set(1.12, 0, 0.62);
          root.add(shower);

          const basin = buildWashbasinCounter(2);
          basin.position.set(3.16, 0, 0.34);
          root.add(basin);

          const bench = buildChangingBench(1.42);
          bench.position.set(2.00, 0, 2.28);
          root.add(bench);

          const lamp = buildVaporLamp();
          lamp.position.set(2.00, SPEC.clearH - 0.03, 1.85);
          root.add(lamp);

          /* refHuman omitted in Vault 42 */
        } else if (cfg.cells === 2) {
          // ■ 2格（综合洗浴澡堂）
          root.add(buildPartitionMarker(4.125));

          // 中线防滑木踏板过渡带（Y=0.012, renderOrder=2）
          const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.014, 2.15), mats.wood);
          deck.position.set(4.125, SPEC.deckY, 2.25);
          deck.renderOrder = 2;
          root.add(deck);

          const temp = buildTempControlPanel();
          temp.position.set(0.025, 1.48, 1.25);
          root.add(temp);

          // 左半区：2组双位淋浴（共4位）+ 更衣柜与长凳
          const sh1 = buildShowerStall(2); sh1.position.set(1.08, 0, 0.62);
          const sh2 = buildShowerStall(2); sh2.position.set(2.96, 0, 0.62);
          root.add(sh1, sh2);

          const lockers = buildLockerBank(3);
          lockers.position.set(0.32, 0, 2.15);
          lockers.rotation.y = Math.PI / 2;
          root.add(lockers);

          const bench = buildChangingBench(1.48);
          bench.position.set(2.05, 0, 2.48);
          root.add(bench);

          // 右半区：泡澡汤池 + 双槽洗手台
          const basin = buildWashbasinCounter(2);
          basin.position.set(6.25, 0, 0.34);
          root.add(basin);

          const tub = buildHotTubPool(2.65, 1.95);
          tub.position.set(6.25, 0, 2.25);
          root.add(tub);

          const lampL = buildVaporLamp(); lampL.position.set(2.00, SPEC.clearH - 0.03, 1.85);
          const lampR = buildVaporLamp(); lampR.position.set(6.25, SPEC.clearH - 0.03, 1.85);
          root.add(lampL, lampR);

          /* refHuman omitted in Vault 42 */
        } else {
          // ■ 3格（大型公共汤泉浴池）
          root.add(buildPartitionMarker(4.125));
          root.add(buildPartitionMarker(8.625));

          const temp = buildTempControlPanel();
          temp.position.set(0.025, 1.48, 1.25);
          root.add(temp);

          // 左格：两列更衣柜 + 2张长凳 + 三槽洗手台
          const lk1 = buildLockerBank(3); lk1.position.set(0.30, 0, 1.15); lk1.rotation.y = Math.PI / 2;
          const lk2 = buildLockerBank(3); lk2.position.set(0.30, 0, 2.55); lk2.rotation.y = Math.PI / 2;
          root.add(lk1, lk2);

          const b1 = buildChangingBench(1.42); b1.position.set(2.15, 0, 1.85);
          const b2 = buildChangingBench(1.42); b2.position.set(2.15, 0, 2.95);
          root.add(b1, b2);

          const basin3 = buildWashbasinCounter(3);
          basin3.position.set(2.25, 0, 0.34);
          root.add(basin3);

          // 中格：中央大型阶梯式碧蓝泡池 + 盆栽 + 马赛克山水壁画
          const muralFrame = new THREE.Mesh(new THREE.BoxGeometry(3.30, 1.48, 0.08), mats.darkSteel);
          muralFrame.position.set(6.375, 1.78, SPEC.backGap + 0.04);
          const muralFace = new THREE.Mesh(
            new THREE.PlaneGeometry(3.16, 1.36),
            new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
          );
          muralFace.position.set(6.375, 1.78, SPEC.backGap + 0.092);
          root.add(muralFrame, muralFace);

          const bigTub = buildHotTubPool(3.15, 2.25);
          bigTub.position.set(6.375, 0, 2.08);
          root.add(bigTub);

          const plantL = buildPottedPlant(); plantL.position.set(4.58, 0, 0.55);
          const plantR = buildPottedPlant(); plantR.position.set(8.18, 0, 0.55);
          root.add(plantL, plantR);

          // 右格：3位独立淋浴 + 前景原木桑拿舱
          const sh3 = buildShowerStall(3);
          sh3.position.set(10.75, 0, 0.62);
          root.add(sh3);

          const sauna = buildSaunaCabin();
          sauna.position.set(11.35, 0, 2.65);
          sauna.rotation.y = -0.25;
          root.add(sauna);

          const lL = buildVaporLamp(); lL.position.set(2.00, SPEC.clearH - 0.03, 1.85);
          const lC = buildVaporLamp(); lC.position.set(6.375, SPEC.clearH - 0.03, 1.85);
          const lR = buildVaporLamp(); lR.position.set(10.75, SPEC.clearH - 0.03, 1.85);
          root.add(lL, lC, lR);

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

  return buildRoomBathhouse3D;
}
