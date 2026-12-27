// Shared Upstairs (Room 3 architectural geometry, materials, doors, props,
// warm decorative bulb lights, hiding spots, and collision bounds) for THE GIFT.
// Loaded by index.html before room1.js so gameplay stays clean and modular.
(function () {
  "use strict";

  const DOOR_DEFS = {
    Upstairs_Main_Door: { label: "Main Door", openAngle: -1.55, partner: "Upstairs_Main_Door_R" },
    Upstairs_Main_Door_R: { label: "Main Door", openAngle: 1.55, partner: "Upstairs_Main_Door" },
    Kitchen_Door: { label: "Kitchen Door", openAngle: 1.60 },
    GiftStore_Door: { label: "Gift Store Door", openAngle: 1.60 },
    Bedroom_Door: { label: "Bedroom Door", openAngle: 1.60 },
    Bedroom_Vault_Door: { label: "Vault Door", openAngle: -1.75 },
    GiftStore_Vault_Door: { label: "Vault Door", openAngle: -1.75 },
    Hall_Wardrobe_Door_L: { label: "Wardrobe Door", openAngle: -1.55, partner: "Hall_Wardrobe_Door_R" },
    Hall_Wardrobe_Door_R: { label: "Wardrobe Door", openAngle: 1.55, partner: "Hall_Wardrobe_Door_L" },
    Hall_Clock_Door: { label: "Clock Door", openAngle: -1.50 },
    Kitchen_Cab_Door_1: { label: "Cabinet Door", openAngle: -1.65 },
    Kitchen_Cab_Door_2: { label: "Cabinet Door", openAngle: 1.65 },
    Kitchen_Cab_Door_3: { label: "Cabinet Door", openAngle: -1.65 },
    Kitchen_Cab_Door_4: { label: "Cabinet Door", openAngle: -1.65 },
    Kitchen_Cab_Door_5: { label: "Cabinet Door", openAngle: 1.65 },
    Kitchen_Fridge_Door_Top: { label: "Freezer Door", openAngle: 1.70 },
    Kitchen_Fridge_Door_Bot: { label: "Fridge Door", openAngle: 1.70 }
  };

  const DOOR_FRAMES = new Set([
    "Upstairs_Main_Door_Frame",
    "Kitchen_Door_Frame",
    "GiftStore_Door_Frame",
    "Bedroom_Door_Frame"
  ]);

  const HIDE_SPOTS = {
    wardrobe: { id: "wardrobe", name: "Wardrobe", label: "Wardrobe", x: -12.22, y: 3.88, z: -14.88, yaw: Math.PI, pitch: -0.05 },
    fort: { id: "fort", name: "Blanket Fort", label: "Blanket Fort", x: -7.30, y: 3.10, z: -6.36, yaw: 0.0, pitch: -0.04 },
    luggage: { id: "luggage", name: "Luggage Nook", label: "Luggage Nook", x: -6.12, y: 3.28, z: -6.92, yaw: Math.PI * 0.68, pitch: -0.02 }
  };

  const SOLID_BALCONY_BOXES = [
    { x0: -5.00, x1: 2.08, z0: -13.84, z1: -13.64 },
    { x0: 1.98, x1: 2.12, z0: -13.64, z1: -10.24 },
    { x0: 3.94, x1: 4.10, z0: -15.44, z1: -10.24 },
    { x0: 2.65, x1: 4.06, z0: -15.44, z1: -14.70 }
  ];

  const SOLID_BEDROOM_BOXES = [
    { x0: -12.22, x1: -10.05, z0: -18.55, z1: -17.02 },
    { x0: -12.22, x1: -11.15, z0: -20.92, z1: -19.22 },
    { x0: -11.18, x1: -10.52, z0: -20.48, z1: -19.82 },
    { x0: -10.12, x1: -9.62, z0: -17.02, z1: -16.65 }
  ];

  const SOLID_KITCHEN_BOXES = [
    { x0: -19.98, x1: -19.16, z0: -10.32, z1: -6.26 },
    { x0: -19.98, x1: -16.42, z0: -10.32, z1: -9.50 },
    { x0: -16.40, x1: -15.32, z0: -10.32, z1: -9.40 },
    { x0: -17.90, x1: -16.60, z0: -7.72, z1: -6.26 }
  ];

  const SOLID_GIFTSTORE_BOXES = [
    { x0: -17.46, x1: -16.80, z0: -12.18, z1: -10.70 },
    { x0: -17.32, x1: -15.86, z0: -14.54, z1: -13.90 },
    { x0: -16.80, x1: -16.22, z0: -12.40, z1: -11.92 },
    { x0: -17.25, x1: -16.65, z0: -13.68, z1: -13.08 },
    { x0: -14.48, x1: -13.84, z0: -14.50, z1: -13.94 },
    { x0: -14.42, x1: -13.64, z0: -11.96, z1: -10.68 },
    { x0: -15.92, x1: -14.92, z0: -11.65, z1: -10.80 }
  ];

  const SOLID_HALL_BOXES = [
    { x0: -8.35, x1: -6.55, z0: -11.20, z1: -9.40 },
    { x0: -13.22, x1: -12.22, z0: -11.58, z1: -8.92 },
    { x0: -11.82, x1: -10.94, z0: -11.08, z1: -9.82 },
    { x0: -13.20, x1: -12.56, z0: -6.68, z1: -5.98 },
    { x0: -12.94, x1: -11.52, z0: -15.40, z1: -14.52 },
    { x0: -8.28, x1: -6.22, z0: -7.22, z1: -5.50 },
    { x0: -6.12, x1: -5.28, z0: -9.48, z1: -6.32 }
  ];

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function pointInRects(x, z, rects) {
    for (let i = 0; i < rects.length; i++) {
      const b = rects[i];
      if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
    }
    return false;
  }

  function hitsBoxes(x, z, r, boxes) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1);
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return true;
    }
    return false;
  }

  function createUpstairs(T, scene, renderer, opts) {
    const o = opts || {};
    const rayOccluders = o.rayOccluders || [];

    const doors = {};
    const doorMeshes = [];
    const propMeshes = [];
    const virtualBulbs = [];
    const bulbPool = [];
    const bulbSprites = [];

    // 3 hardware PointLight slots pooled across Upstairs decorative warm bulbs ONLY
    // (0..1 = nearest warm bulbs, 2 = active special bulb e.g. pink potion or fridge inside light when open)
    const MAX_UP_BULB_LIGHTS = 3;
    for (let i = 0; i < MAX_UP_BULB_LIGHTS; i++) {
      const pl = new T.PointLight(0xffca82, 0, 10.5, 1.48);
      scene.add(pl);
      bulbPool.push(pl);
    }

    function addDecorativeBulb(x, y, z, intensity, dist, color, decay, haloSize) {
      const entry = {
        position: new T.Vector3(x, y, z),
        intensity: intensity || 2.8,
        distance: dist || 9.0,
        color: color || 0xffc67c,
        decay: decay == null ? 1.45 : decay,
        _score: 0
      };
      virtualBulbs.push(entry);
      if (haloSize && haloTex) {
        const sp = new T.Sprite(new T.SpriteMaterial({
          map: haloTex,
          color: color || 0xffd28c,
          transparent: true,
          opacity: 0.26,
          blending: T.AdditiveBlending,
          depthWrite: false
        }));
        sp.position.set(x, y, z);
        sp.scale.setScalar(haloSize);
        scene.add(sp);
        bulbSprites.push({ sprite: sp, baseOp: 0.26, seed: virtualBulbs.length * 1.73 });
      }
      return entry;
    }

    function makeWarmHaloTex() {
      const cv = document.createElement("canvas");
      cv.width = 96; cv.height = 96;
      const ctx = cv.getContext("2d");
      const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 48);
      g.addColorStop(0.0, "rgba(255, 246, 210, 0.95)");
      g.addColorStop(0.30, "rgba(255, 200, 118, 0.52)");
      g.addColorStop(0.68, "rgba(255, 152, 68, 0.14)");
      g.addColorStop(1.0, "rgba(255, 120, 40, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 96, 96);
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }
    const haloTex = makeWarmHaloTex();

    // Decorative bulb lights ONLY upstairs (dim moody warm horror glow)
    addDecorativeBulb(-9.24, 5.20, -10.44, 1.85, 8.8, 0xffca80, 1.48, 0.92); // Hall center fixture bulb
    addDecorativeBulb(-7.45, 4.25, -10.30, 1.55, 7.2, 0xffc370, 1.52, 1.05); // Christmas Tree warm bulbs
    addDecorativeBulb(-7.26, 3.48, -6.66,  1.25, 5.6, 0xffbf72, 1.56, 0.74); // Blanket Fort fairy string bulbs
    addDecorativeBulb(-5.65, 4.28, -7.75,  1.15, 6.0, 0xffc77c, 1.54, 0.58); // East wall sconce 1
    addDecorativeBulb(-5.65, 4.28, -9.95,  1.15, 6.0, 0xffc77c, 1.54, 0.58); // East wall sconce 2
    addDecorativeBulb(-9.24, 4.72, -15.18, 1.20, 6.2, 0xffc478, 1.54, 0.62); // North garland bulb (Bedroom door)
    const bedLampBulb = addDecorativeBulb(-11.94, 3.86, -19.50, 2.05, 7.6, 0xffcb82, 1.48, 0.70); // Bedroom bedside lamp
    const giftLanternBulb = addDecorativeBulb(-14.08, 4.35, -14.28, 2.10, 7.8, 0xffca80, 1.48, 0.68); // Gift Store hanging lantern
    const pinkPotionBulb = addDecorativeBulb(-15.10, 3.00, -14.72, 0.0, 3.8, 0xff54ae, 1.50, 0); // Antideer Potion pink glow when vault open
    const fridgeBulb = addDecorativeBulb(-15.88, 3.55, -9.85, 0.0, 2.6, 0xdcf4ff, 1.55, 0); // Fridge cold interior bulb when open
    // Subtle warm bleed from Kitchen doorway garland / over-sink fixture so Kitchen isn't pitch-black while staying dim & moody
    addDecorativeBulb(-16.70, 5.08, -7.88, 1.05, 6.8, 0xffc680, 1.56, 0.56);

    // Texture generators reused from Room 3
    let upstairsWallTex = null, upstairsFloorTex = null, upstairsDoorWoodTex = null;
    let upstairsCeilPlankTex = null, upstairsCeilBeamTex = null, upstairsPineTex = null;
    let upstairsFurnWoodTex = null, upstairsCarpetTex = null, upstairsFortPlaidTex = null, upstairsClockDialTex = null;
    let giftWrapTexPool = null;

    function loadUpTex(path, rx, ry) {
      const tl = new T.TextureLoader();
      const t = tl.load(path);
      t.wrapS = T.RepeatWrapping;
      t.wrapT = T.RepeatWrapping;
      if (rx || ry) t.repeat.set(rx || 1, ry || 1);
      t.colorSpace = T.SRGBColorSpace;
      if (renderer && renderer.capabilities) {
        t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      }
      return t;
    }

    function loadUpstairsTextures() {
      if (upstairsWallTex) return;
      upstairsWallTex = loadUpTex("assets/upstairs_wall.jpg", 1, 1);
      upstairsFloorTex = loadUpTex("assets/upstairs_floor.jpg", 1, 1);
      upstairsDoorWoodTex = loadUpTex("assets/upstairs_door_wood.jpg", 1, 1);
      upstairsCeilPlankTex = loadUpTex("assets/upstairs_ceiling_planks.jpg", 1, 1);
      upstairsCeilBeamTex = loadUpTex("assets/upstairs_ceiling_beam.jpg", 1, 1);
      upstairsPineTex = loadUpTex("assets/upstairs_pine_foliage.jpg", 1, 1);
      upstairsFurnWoodTex = loadUpTex("assets/upstairs_furniture_wood.jpg", 1, 1);
      upstairsCarpetTex = loadUpTex("assets/upstairs_hall_carpet.jpg", 1, 1);
      upstairsFortPlaidTex = loadUpTex("assets/upstairs_fort_plaid.jpg", 1, 1);
      upstairsClockDialTex = loadUpTex("assets/upstairs_clock_dial.jpg", 1, 1);
      giftWrapTexPool = [
        loadUpTex("assets/gift_wrap_1.jpg", 1, 1),
        loadUpTex("assets/gift_wrap_2.jpg", 1, 1),
        loadUpTex("assets/gift_wrap_3.jpg", 1, 1),
        loadUpTex("assets/gift_wrap_4.jpg", 1, 1),
        loadUpTex("assets/gift_wrap_5.jpg", 1, 1),
        loadUpTex("assets/gift_wrap_6.jpg", 1, 1)
      ];
    }

    function createPortraitTextureSet() {
      const W = 512, H = 560;
      const normCanvas = document.createElement("canvas");
      normCanvas.width = W; normCanvas.height = H;
      const normCtx = normCanvas.getContext("2d");

      const evilCanvas = document.createElement("canvas");
      evilCanvas.width = W; evilCanvas.height = H;
      const evilCtx = evilCanvas.getContext("2d");

      const glowCanvas = document.createElement("canvas");
      glowCanvas.width = W; glowCanvas.height = H;
      const glowCtx = glowCanvas.getContext("2d");

      const normalMap = new T.CanvasTexture(normCanvas);
      normalMap.colorSpace = T.SRGBColorSpace;
      normalMap.flipY = false;

      const evilMap = new T.CanvasTexture(evilCanvas);
      evilMap.colorSpace = T.SRGBColorSpace;
      evilMap.flipY = false;

      const evilEmissiveMap = new T.CanvasTexture(glowCanvas);
      evilEmissiveMap.colorSpace = T.SRGBColorSpace;
      evilEmissiveMap.flipY = false;

      const drawEvilOverlay = (ctx, isEmissiveMask) => {
        const eyes = [
          { cx: 0.520 * W, cy: 0.352 * H, rx: 0.056 * W, ry: 0.036 * H },
          { cx: 0.736 * W, cy: 0.317 * H, rx: 0.044 * W, ry: 0.038 * H }
        ];
        eyes.forEach(({ cx, cy, rx, ry }) => {
          const g = ctx.createRadialGradient(cx, cy, rx * 0.15, cx, cy, rx * 1.9);
          g.addColorStop(0, "rgba(255, 40, 20, 1.0)");
          g.addColorStop(0.5, "rgba(255, 10, 10, 0.92)");
          g.addColorStop(1, "rgba(220, 0, 0, 0.0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, rx * 1.9, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#ff241c";
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, -0.14, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#ff8060";
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx * 0.55, ry * 0.60, -0.14, 0, Math.PI * 2);
          ctx.fill();

          if (!isEmissiveMask) {
            ctx.fillStyle = "#0b0202";
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx * 0.22, ry * 0.85, -0.14, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        const sx0 = 0.50 * W, sy0 = 0.45 * H;
        const smx = 0.64 * W, smy = 0.525 * H;
        const sx1 = 0.79 * W, sy1 = 0.42 * H;

        ctx.save();
        if (!isEmissiveMask) {
          ctx.fillStyle = "#090101";
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.quadraticCurveTo(smx, smy + 0.025 * H, sx1, sy1);
          ctx.quadraticCurveTo(smx, smy - 0.025 * H, sx0, sy0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = isEmissiveMask ? "#ff3820" : "#800808";
        ctx.lineWidth = isEmissiveMask ? 4 : 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.quadraticCurveTo(smx, smy, sx1, sy1);
        ctx.stroke();

        ctx.fillStyle = isEmissiveMask ? "#ffd0b8" : "#fff4eb";
        for (let i = 0; i < 6; i++) {
          const t = (i + 0.5) / 6;
          const bx = (1 - t) * (1 - t) * sx0 + 2 * (1 - t) * t * smx + t * t * sx1;
          const by = (1 - t) * (1 - t) * sy0 + 2 * (1 - t) * t * smy + t * t * sy1;
          const tw = (i === 0 || i === 5) ? 9 : 7;
          const th = (i === 0 || i === 5) ? 20 : 15;
          ctx.beginPath();
          ctx.moveTo(bx - tw * 0.5, by - 5);
          ctx.lineTo(bx + tw * 0.5, by - 5);
          ctx.lineTo(bx, by + th - 4);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      };

      const img = new Image();
      img.onload = () => {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const scale = Math.max(W / iw, H / ih);
        const dw = iw * scale, dh = ih * scale;
        const dx = (W - dw) * 0.5, dy = (H - dh) * 0.5;
        normCtx.drawImage(img, dx, dy, dw, dh);
        normalMap.needsUpdate = true;
        evilCtx.drawImage(img, dx, dy, dw, dh);
        drawEvilOverlay(evilCtx, false);
        evilMap.needsUpdate = true;
      };
      img.src = "assets/bedroom_cat_portrait.jpg";

      glowCtx.fillStyle = "#000000";
      glowCtx.fillRect(0, 0, W, H);
      drawEvilOverlay(glowCtx, true);
      evilEmissiveMap.needsUpdate = true;

      return { normalMap, evilMap, evilEmissiveMap };
    }

    function createSnowWindowTexture() {
      const W = 256, H = 320;
      const cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      const ctx = cv.getContext("2d");
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      const img = new Image();
      img.onload = () => {
        ctx.filter = "blur(2.8px) brightness(0.92)";
        ctx.drawImage(img, 0, 0, W, H);
        ctx.filter = "none";
        ctx.fillStyle = "rgba(218, 232, 248, 0.24)";
        ctx.fillRect(0, 0, W, H);
        const frost = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.16, W * 0.5, H * 0.5, H * 0.62);
        frost.addColorStop(0, "rgba(230, 242, 255, 0.0)");
        frost.addColorStop(1, "rgba(220, 236, 252, 0.58)");
        ctx.fillStyle = frost;
        ctx.fillRect(0, 0, W, H);
        tex.needsUpdate = true;
      };
      img.src = "assets/bedroom_window_bg.jpg";
      return tex;
    }

    function createPinkPotionTextures() {
      const cv = document.createElement("canvas");
      cv.width = 512; cv.height = 256;
      const ctx = cv.getContext("2d");
      const lg = ctx.createLinearGradient(0, 0, 0, 256);
      lg.addColorStop(0.0, "#ff9ed2");
      lg.addColorStop(0.45, "#ff4ca6");
      lg.addColorStop(1.0, "#c81d77");
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,220,242,0.34)" : "rgba(255,140,206,0.22)";
        ctx.beginPath();
        ctx.arc((i * 73) % 512, (i * 41) % 256, 3 + (i % 6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#fcf4e6";
      ctx.fillRect(108, 42, 296, 172);
      ctx.strokeStyle = "#8a2254";
      ctx.lineWidth = 7;
      ctx.strokeRect(112, 46, 288, 164);

      ctx.save();
      ctx.translate(256, 108);
      ctx.strokeStyle = "#b02868";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.moveTo(dir * 8, 18);
        ctx.quadraticCurveTo(dir * 26, -6, dir * 44, -28);
        ctx.moveTo(dir * 20, -2);
        ctx.lineTo(dir * 16, -26);
        ctx.moveTo(dir * 32, -14);
        ctx.lineTo(dir * 48, -14);
        ctx.stroke();
      });
      ctx.restore();

      ctx.fillStyle = "#521034";
      ctx.font = "bold 30px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("ANTIDEER", 256, 168);
      ctx.font = "bold 21px Georgia, serif";
      ctx.fillStyle = "#7a1d4c";
      ctx.fillText("POTION", 256, 198);

      const map = new T.CanvasTexture(cv);
      map.colorSpace = T.SRGBColorSpace;

      const ecv = document.createElement("canvas");
      ecv.width = 256; ecv.height = 128;
      const ectx = ecv.getContext("2d");
      const elg = ectx.createLinearGradient(0, 0, 0, 128);
      elg.addColorStop(0.0, "#ff88cc");
      elg.addColorStop(0.5, "#ff3c9c");
      elg.addColorStop(1.0, "#b81466");
      ectx.fillStyle = elg;
      ectx.fillRect(0, 0, 256, 128);
      ectx.fillStyle = "rgba(80, 10, 44, 0.52)";
      ectx.fillRect(54, 21, 148, 86);
      const emissiveMap = new T.CanvasTexture(ecv);
      emissiveMap.colorSpace = T.SRGBColorSpace;
      return { map, emissiveMap };
    }

    function createPinkBloomTexture() {
      const cv = document.createElement("canvas");
      cv.width = 128; cv.height = 128;
      const ctx = cv.getContext("2d");
      const rg = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      rg.addColorStop(0.0, "rgba(255, 190, 232, 0.96)");
      rg.addColorStop(0.32, "rgba(255, 86, 180, 0.72)");
      rg.addColorStop(0.68, "rgba(255, 38, 138, 0.24)");
      rg.addColorStop(1.0, "rgba(255, 30, 130, 0.0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }

    function createGiftWrapTexture(kind) {
      const cv = document.createElement("canvas");
      cv.width = 128; cv.height = 128;
      const ctx = cv.getContext("2d");
      const bgMap = {
        red: "#9e2420",
        green: "#1f5930",
        blue: "#22466e",
        rib_gold: "#d8a836",
        rib_red: "#c82622",
        rib_green: "#256e35"
      };
      ctx.fillStyle = bgMap[kind] || "#9e2420";
      ctx.fillRect(0, 0, 128, 128);
      if (kind.startsWith("rib_")) {
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(0, 16, 128, 8);
        ctx.fillRect(0, 104, 128, 8);
      } else {
        ctx.strokeStyle = kind === "red" ? "rgba(245, 206, 106, 0.55)"
          : (kind === "green" ? "rgba(244, 240, 224, 0.48)" : "rgba(210, 232, 255, 0.52)");
        ctx.lineWidth = 4;
        for (let i = -128; i < 256; i += 28) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 128, 128);
          ctx.stroke();
        }
      }
      const tex = new T.CanvasTexture(cv);
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.RepeatWrapping;
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }

    function createKraftParcelTexture(baseCardboard) {
      const cv = document.createElement("canvas");
      cv.width = 256; cv.height = 256;
      const ctx = cv.getContext("2d");
      if (baseCardboard && baseCardboard.image) ctx.drawImage(baseCardboard.image, 0, 0, 256, 256);
      else {
        ctx.fillStyle = "#b58b58";
        ctx.fillRect(0, 0, 256, 256);
      }
      ctx.fillStyle = "rgba(205, 178, 138, 0.48)";
      ctx.fillRect(108, 0, 40, 256);
      const tex = new T.CanvasTexture(cv);
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.RepeatWrapping;
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }

    function createDoorSignTexture(label) {
      const cv = document.createElement("canvas");
      cv.width = 256; cv.height = 96;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#4d3522";
      ctx.fillRect(0, 0, 256, 96);
      ctx.fillStyle = "#d9ba86";
      ctx.fillRect(10, 10, 236, 76);
      ctx.strokeStyle = "#322012";
      ctx.lineWidth = 4;
      ctx.strokeRect(14, 14, 228, 68);
      ctx.fillStyle = "#2b190d";
      ctx.font = "bold 32px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 128, 49);
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }

    function createPlaidTexture(primaryHex, altHex) {
      const cv = document.createElement("canvas");
      cv.width = 128; cv.height = 128;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = altHex;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(0, 0, 64, 128);
      ctx.fillRect(0, 0, 128, 64);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = "#eedcb8";
      ctx.lineWidth = 3;
      ctx.strokeRect(32, 0, 64, 128);
      const tex = new T.CanvasTexture(cv);
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.RepeatWrapping;
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }

    function createWickerTexture() {
      const cv = document.createElement("canvas");
      cv.width = 128; cv.height = 128;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#966f3e";
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 16) {
        for (let x = 0; x < 128; x += 16) {
          ctx.fillStyle = ((x + y) / 16) % 2 === 0 ? "#b88d56" : "#78552b";
          ctx.fillRect(x + 1, y + 1, 14, 14);
        }
      }
      const tex = new T.CanvasTexture(cv);
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.RepeatWrapping;
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }

    function createBurlapTexture() {
      const cv = document.createElement("canvas");
      cv.width = 128; cv.height = 128;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#8a7048";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "rgba(56, 40, 22, 0.34)";
      for (let i = 0; i < 128; i += 6) {
        ctx.fillRect(i, 0, 2, 128);
        ctx.fillRect(0, i, 128, 2);
      }
      const tex = new T.CanvasTexture(cv);
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.RepeatWrapping;
      tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }

    function wallFrame(x, y, z, yaw) {
      return {
        x, y, z,
        ux: Math.cos(yaw), uz: -Math.sin(yaw),
        nx: Math.sin(yaw), nz: Math.cos(yaw)
      };
    }

    function rectSegments(uMin, uMax, vMin, vMax, holes) {
      const us = Array.from(new Set([uMin, uMax].concat(...holes.map((h) => [h[0], h[1]])))).sort((a, b) => a - b);
      const vs = Array.from(new Set([vMin, vMax].concat(...holes.map((h) => [h[2], h[3]])))).sort((a, b) => a - b);
      const segs = [];
      for (let i = 0; i < us.length - 1; i++) {
        const ua = us[i], ub = us[i + 1];
        if (ub - ua < 1e-4) continue;
        for (let j = 0; j < vs.length - 1; j++) {
          const va = vs[j], vb = vs[j + 1];
          if (vb - va < 1e-4) continue;
          const um = 0.5 * (ua + ub), vm = 0.5 * (va + vb);
          if (!holes.some((h) => um >= h[0] && um <= h[1] && vm >= h[2] && vm <= h[3])) {
            segs.push([ua, ub, va, vb]);
          }
        }
      }
      return segs;
    }

    function createUpstairsWall(frame, wallW, wallH, segments, optsObj) {
      loadUpstairsTextures();
      const off = (optsObj && optsObj.offset) || 0.006;
      const pos = [], norm = [], uv = [], idx = [];
      let vCount = 0;
      const tileW = 2.6, tileH = 2.4;
      for (let s = 0; s < segments.length; s++) {
        const [ua, ub, va, vb] = segments[s];
        const x0 = frame.x + frame.ux * ua + frame.nx * off;
        const z0 = frame.z + frame.uz * ua + frame.nz * off;
        const x1 = frame.x + frame.ux * ub + frame.nx * off;
        const z1 = frame.z + frame.uz * ub + frame.nz * off;
        const y0 = frame.y + va;
        const y1 = frame.y + vb;
        const u0 = (ua + wallW * 0.5) / tileW;
        const u1 = (ub + wallW * 0.5) / tileW;
        const v0 = va / tileH;
        const v1 = vb / tileH;
        pos.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0);
        for (let k = 0; k < 4; k++) norm.push(frame.nx, 0, frame.nz);
        uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
        idx.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
        vCount += 4;
      }
      if (!vCount) return null;
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute("normal", new T.Float32BufferAttribute(norm, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const mat = new T.MeshStandardMaterial({
        color: (optsObj && optsObj.color) || 0xebe4d9,
        map: upstairsWallTex,
        roughness: 0.90,
        metalness: 0.02
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.name = "Upstairs_Tex_Wall";
      scene.add(mesh);
      rayOccluders.push(mesh);
      return mesh;
    }

    function createUpstairsFloor(optsObj) {
      loadUpstairsTextures();
      const { width, depth, cx, cz, y } = optsObj;
      const tile = 2.15;
      const geo = new T.PlaneGeometry(width, depth);
      geo.rotateX(-Math.PI / 2);
      const uvAttr = geo.attributes.uv;
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setXY(i, uvAttr.getX(i) * (width / tile), uvAttr.getY(i) * (depth / tile));
      }
      uvAttr.needsUpdate = true;
      const mat = new T.MeshStandardMaterial({
        color: 0xe6d9c6,
        map: upstairsFloorTex,
        roughness: 0.80,
        metalness: 0.04
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(cx, y, cz);
      mesh.name = "Upstairs_Tex_Floor";
      scene.add(mesh);
      rayOccluders.push(mesh);
      return mesh;
    }

    function addUpstairsArchitecturalSurfaces() {
      const upWallOpts = { offset: 0.006, color: 0xebe4d9 };
      const uy = 2.60, uh = 3.00;
      createUpstairsWall(wallFrame(-9.24, uy, -5.44, Math.PI), 8.0, uh,
        rectSegments(-4.0, 4.0, 0, uh, [[-0.90, 0.90, 0, 2.50]]), upWallOpts);
      createUpstairsWall(wallFrame(-9.24, uy, -15.44, 0), 8.0, uh,
        rectSegments(-4.0, 4.0, 0, uh, [[-0.60, 0.60, 0, 2.24]]), upWallOpts);
      createUpstairsWall(wallFrame(-13.24, uy, -10.44, Math.PI / 2), 10.0, uh,
        rectSegments(-5.0, 5.0, 0, uh, [[1.52, 2.72, 0, 2.24], [-2.72, -1.52, 0, 2.24]]), upWallOpts);
      createUpstairsWall(wallFrame(-5.24, uy, -10.44, -Math.PI / 2), 10.0, uh,
        rectSegments(-5.0, 5.0, 0, uh, [[-4.80, -3.56, 0, 2.24]]), upWallOpts);

      createUpstairsWall(wallFrame(-13.48, uy, -12.56, -Math.PI / 2), 4.0, uh,
        rectSegments(-2.0, 2.0, 0, uh, [[-0.60, 0.60, 0, 2.24]]), upWallOpts);
      createUpstairsWall(wallFrame(-17.48, uy, -12.56, Math.PI / 2), 4.0, uh,
        [[-2.0, 2.0, 0, uh]], upWallOpts);
      createUpstairsWall(wallFrame(-15.48, uy, -14.56, 0), 4.0, uh,
        rectSegments(-2.0, 2.0, 0, uh, [[0.00, 0.76, 0.08, 0.84]]), upWallOpts);
      createUpstairsWall(wallFrame(-15.48, uy, -10.56, Math.PI), 4.0, uh,
        [[-2.0, 2.0, 0, uh]], upWallOpts);

      createUpstairsWall(wallFrame(-13.48, uy, -7.88, -Math.PI / 2), 4.88, uh,
        rectSegments(-2.44, 2.44, 0, uh, [[-1.04, 0.16, 0, 2.24]]), upWallOpts);
      createUpstairsWall(wallFrame(-19.98, uy, -7.88, Math.PI / 2), 4.88, uh,
        [[-2.44, 2.44, 0, uh]], upWallOpts);
      createUpstairsWall(wallFrame(-16.73, uy, -10.32, 0), 6.50, uh,
        [[-3.25, 3.25, 0, uh]], upWallOpts);
      createUpstairsWall(wallFrame(-16.73, uy, -5.44, Math.PI), 6.50, uh,
        [[-3.25, 3.25, 0, uh]], upWallOpts);

      createUpstairsWall(wallFrame(-9.24, uy, -15.68, Math.PI), 6.0, uh,
        rectSegments(-3.0, 3.0, 0, uh, [[-0.60, 0.60, 0, 2.24]]), upWallOpts);
      createUpstairsWall(wallFrame(-9.24, uy, -21.18, 0), 6.0, uh,
        rectSegments(-3.0, 3.0, 0, uh, [[0.49, 1.29, 1.10, 1.84]]), upWallOpts);
      createUpstairsWall(wallFrame(-12.24, uy, -18.43, Math.PI / 2), 5.50, uh,
        [[-2.75, 2.75, 0, uh]], upWallOpts);
      createUpstairsWall(wallFrame(-6.24, uy, -18.43, -Math.PI / 2), 5.50, uh,
        [[-2.75, 2.75, 0, uh]], upWallOpts);

      createUpstairsFloor({ width: 8.0, depth: 10.0, cx: -9.24, cz: -10.44, y: 2.602 });
      createUpstairsFloor({ width: 4.0, depth: 4.0, cx: -15.48, cz: -12.56, y: 2.602 });
      createUpstairsFloor({ width: 6.50, depth: 4.88, cx: -16.73, cz: -7.88, y: 2.602 });
      createUpstairsFloor({ width: 6.0, depth: 5.50, cx: -9.24, cz: -18.43, y: 2.602 });
      createUpstairsFloor({ width: 0.28, depth: 1.24, cx: -5.12, cz: -14.62, y: 2.602 });
      createUpstairsFloor({ width: 0.28, depth: 1.20, cx: -13.36, cz: -12.56, y: 2.602 });
      createUpstairsFloor({ width: 0.28, depth: 1.20, cx: -13.36, cz: -8.32, y: 2.602 });
      createUpstairsFloor({ width: 1.20, depth: 0.28, cx: -9.24, cz: -15.56, y: 2.602 });
    }

    // Dynamic interactive state managed by Upstairs
    let gltfRoot = null;
    let ready = false;
    let kitchenCabIdx = Math.floor(Math.random() * 5);
    const KITCHEN_CAB_SPOTS = [
      { doorKey: "Kitchen_Cab_Door_1", x: -19.50, y: 2.74, z: -7.46, rotY: 0.45 },
      { doorKey: "Kitchen_Cab_Door_2", x: -19.50, y: 2.74, z: -8.10, rotY: -0.35 },
      { doorKey: "Kitchen_Cab_Door_3", x: -19.50, y: 2.74, z: -8.78, rotY: 0.60 },
      { doorKey: "Kitchen_Cab_Door_4", x: -18.75, y: 2.74, z: -9.84, rotY: 0.25 },
      { doorKey: "Kitchen_Cab_Door_5", x: -16.88, y: 2.74, z: -9.84, rotY: -0.42 }
    ];
    const pickupObjs = { bedroomkey: null, giftstorekey: null, vaultkey: null, cagekey: null };
    const pickupOrigins = {};
    let vaultCodeMesh = null;
    let pillowObj = null, pillowMoved = false, pillowT = 0;
    const pillowRestPos = new T.Vector3();
    let frameObj = null, frameMoved = false, frameRestingOnFloor = false;
    let frameVx = 0, frameVy = 0, frameVz = 0;
    const frameRestPos = new T.Vector3();
    let portraitMat = null, portraitSet = null;
    let carrotBodyObj = null, carrotLeavesObj = null;
    let giftBoxObj = null, giftBoxMoved = false, giftBoxT = 0;
    const giftBoxRestPos = new T.Vector3();
    let antideerPotionObj = null, antideerPotionSprite = null;
    let gunBarrelObj = null, ammoBoxObj = null, clockPendulumObj = null;
    const clockWorldPos = new T.Vector3(-5.95, 3.6, -12.8);

    function setPortraitEvil(evil) {
      if (!portraitMat || !portraitSet) return;
      portraitMat.map = evil ? portraitSet.evilMap : portraitSet.normalMap;
      portraitMat.emissiveMap = evil ? portraitSet.evilEmissiveMap : null;
      portraitMat.emissive.setHex(evil ? 0xff1e1e : 0x000000);
      portraitMat.emissiveIntensity = evil ? 2.4 : 0.0;
      portraitMat.needsUpdate = true;
    }

    function applyGLB(root) {
      gltfRoot = root;
      loadUpstairsTextures();
      const woodTex = window.GiftRoomTextures ? GiftRoomTextures.loadWoodTexture("wood_1", renderer) : null;
      const metalTex = window.GiftRoomTextures ? GiftRoomTextures.loadMetalTexture("metal_1", renderer) : null;
      const fabTex = window.GiftRoomTextures ? GiftRoomTextures.loadFabricTexture("fabric_1", renderer) : null;
      const redTex = window.GiftRoomTextures ? GiftRoomTextures.loadClothTexture("santa_red", renderer) : null;
      const furTex = window.GiftRoomTextures ? GiftRoomTextures.loadClothTexture("santa_fur", renderer) : null;
      const cardboardTex = window.GiftRoomTextures ? GiftRoomTextures.loadCardboardTexture(renderer) : null;

      portraitSet = createPortraitTextureSet();
      const snowWinTex = createSnowWindowTexture();
      const pinkPotTex = createPinkPotionTextures();
      const pinkBloomTex = createPinkBloomTexture();
      const wrapRedTex = createGiftWrapTexture("red");
      const wrapGrnTex = createGiftWrapTexture("green");
      const wrapBluTex = createGiftWrapTexture("blue");
      const ribGldTex = createGiftWrapTexture("rib_gold");
      const ribRedTex = createGiftWrapTexture("rib_red");
      const ribGrnTex = createGiftWrapTexture("rib_green");
      const kraftTex = createKraftParcelTexture(cardboardTex);
      const plaidRedTex = createPlaidTexture("#a42822", "#1e4b28");
      const plaidGrnTex = createPlaidTexture("#224c28", "#9c2824");
      const wickerTex = createWickerTexture();
      const burlapTex = createBurlapTexture();
      const signTexMap = {
        Hall_Sign_Kitchen: createDoorSignTexture("KITCHEN"),
        Hall_Sign_Store: createDoorSignTexture("GIFT STORE"),
        Hall_Sign_Bedroom: createDoorSignTexture("BEDROOM"),
        Hall_Sign_Main: createDoorSignTexture("MAIN DOOR")
      };

      const groupWrapPerm = new Map();
      const pickRandomWrapTex = (obj, matName) => {
        const pool = giftWrapTexPool || [wrapRedTex, wrapGrnTex, wrapBluTex, kraftTex];
        const grpKey = (obj.parent && obj.parent.name) ? obj.parent.name : (obj.name || "default");
        if (!groupWrapPerm.has(grpKey)) {
          const arr = pool.slice();
          for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
          }
          groupWrapPerm.set(grpKey, arr);
        }
        const perm = groupWrapPerm.get(grpKey);
        const mNum = matName.match(/^Gift_Wrap_(\d+)$/);
        if (mNum) return perm[(parseInt(mNum[1], 10) - 1) % perm.length];
        return perm[Math.floor(Math.random() * perm.length)];
      };

      const applyUpstairsWoodMat = (obj, hex) => {
        obj.material = new T.MeshStandardMaterial({
          color: hex, map: upstairsFurnWoodTex, roughness: 0.74, metalness: 0.03, flatShading: true
        });
      };

      // Hide Room2_* duplicates cleanly so Room 2 keeps room2.glb without overlap
      const toRemove = [];
      root.traverse((obj) => {
        if ((obj.name || "").startsWith("Room2_")) toRemove.push(obj);
      });
      for (let i = 0; i < toRemove.length; i++) {
        if (toRemove[i].parent) toRemove[i].parent.remove(toRemove[i]);
      }

      root.traverse((obj) => {
        if (!obj.isMesh) return;
        const n = obj.name || "";
        const matName = obj.material && obj.material.name ? obj.material.name : "";

        if (matName.startsWith("Door_") || DOOR_FRAMES.has(n)) {
          const dMap = matName === "Door_Iron" ? metalTex : (upstairsDoorWoodTex || woodTex);
          if (window.GiftRoomTextures) {
            GiftRoomTextures.applyTriplanarTexture(obj, null, {
              map: dMap, scale: matName === "Door_Iron" ? 2.2 : 1.05, vertexColors: false
            });
          }
          if (matName === "Door_Iron") {
            obj.material = new T.MeshStandardMaterial({
              color: 0x3b3f44, map: metalTex, roughness: 0.45, metalness: 0.62, flatShading: true
            });
          } else {
            const col = matName === "Door_Wood_PlankB" ? 0xfff0dc
              : matName === "Door_Wood_PlankA" ? 0xf4dec5
              : matName === "Door_Wood_Groove" ? 0xc89e74
              : 0xead0b4;
            const rgh = matName === "Door_Wood_Groove" ? 0.80 : (matName === "Door_Wood_PlankB" ? 0.70 : 0.74);
            obj.material = new T.MeshStandardMaterial({
              color: col, map: dMap, roughness: rgh, metalness: 0.03, flatShading: true
            });
          }
          rayOccluders.push(obj);
          return;
        }

        if (matName.startsWith("Bed_") || matName.startsWith("Vault_")) {
          if (matName !== "Bed_Portrait_Art" && window.GiftRoomTextures) {
            const isBedWood = matName.startsWith("Bed_Wood_") || matName === "Vault_Gun_Wood";
            GiftRoomTextures.applyTriplanarTexture(obj, null, {
              map: isBedWood ? upstairsFurnWoodTex : (matName === "Vault_Ammo_Box" ? kraftTex : woodTex),
              scale: matName === "Vault_Gun_Wood" ? 2.8 : (matName === "Vault_Ammo_Box" ? 2.6 : (matName.startsWith("Vault_") ? 1.8 : (isBedWood ? 0.95 : 1.0))),
              vertexColors: false
            });
          }
          if (matName === "Bed_Wood_Warm") applyUpstairsWoodMat(obj, 0xf2dfc8);
          else if (matName === "Bed_Wood_Dark") applyUpstairsWoodMat(obj, 0xc2a282);
          else if (matName === "Bed_Wood_Light") applyUpstairsWoodMat(obj, 0xfff0dc);
          else if (matName === "Bed_Santa_Red") obj.material = new T.MeshStandardMaterial({ color: 0xe62e2c, map: redTex, roughness: 0.88, flatShading: true });
          else if (matName === "Bed_White_Linen") obj.material = new T.MeshStandardMaterial({ color: 0xf4f0e8, map: fabTex, roughness: 0.90, flatShading: true });
          else if (matName === "Bed_White_Fur") obj.material = new T.MeshStandardMaterial({ color: 0xf8f6f2, map: furTex, roughness: 0.95, flatShading: true });
          else if (matName === "Bed_Boot_Black") obj.material = new T.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.56, metalness: 0.08, flatShading: true });
          else if (matName === "Bed_Gold" || matName === "Vault_Dial_Brass") obj.material = new T.MeshStandardMaterial({ color: 0xd9a83c, roughness: 0.32, metalness: 0.78, flatShading: true });
          else if (matName === "Bed_Paper") obj.material = new T.MeshLambertMaterial({ color: 0xf4ebcf });
          else if (matName === "Bed_Pen_Blue") obj.material = new T.MeshStandardMaterial({ color: 0x2657b0, roughness: 0.35, metalness: 0.25 });
          else if (matName === "Bed_Lamp_Glow") obj.material = new T.MeshStandardMaterial({ color: 0xffe6a6, emissive: 0xffd078, emissiveIntensity: 0.95, roughness: 0.55, flatShading: true });
          else if (matName === "Bed_Window_Glow") {
            applyPlanarZUV(obj);
            obj.material = new T.MeshStandardMaterial({
              color: 0xeaf2fa, map: snowWinTex, emissive: 0xffffff, emissiveMap: snowWinTex, emissiveIntensity: 0.22, roughness: 0.48
            });
          } else if (matName === "Bed_Rug_Base") obj.material = new T.MeshStandardMaterial({ color: 0xf8f6f2, map: furTex, roughness: 0.94, flatShading: true });
          else if (matName === "Bed_Rug_Inner") obj.material = new T.MeshStandardMaterial({ color: 0xe62e2c, map: redTex, roughness: 0.88, flatShading: true });
          else if (matName === "Bed_Cord_Hemp") obj.material = new T.MeshLambertMaterial({ color: 0x8c7352 });
          else if (matName === "Bed_Portrait_Art") {
            portraitMat = new T.MeshStandardMaterial({
              color: 0xffffff, map: portraitSet.normalMap, emissive: 0x000000, emissiveIntensity: 0.0, roughness: 0.65
            });
            obj.material = portraitMat;
          } else if (matName === "Vault_Steel") obj.material = new T.MeshStandardMaterial({ color: 0x454a52, map: metalTex, roughness: 0.44, metalness: 0.72, flatShading: true });
          else if (matName === "Vault_Steel_Dark") obj.material = new T.MeshStandardMaterial({ color: 0x23262b, map: metalTex, roughness: 0.54, metalness: 0.65, flatShading: true });
          else if (matName === "Vault_Gun_Steel") obj.material = new T.MeshStandardMaterial({ color: 0x5c646e, map: metalTex, roughness: 0.36, metalness: 0.78, flatShading: true });
          else if (matName === "Vault_Gun_Bore") obj.material = new T.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85, metalness: 0.12, flatShading: true });
          else if (matName === "Vault_Gun_Wood") applyUpstairsWoodMat(obj, 0xa87148);
          else if (matName === "Vault_Ammo_Box") obj.material = new T.MeshStandardMaterial({ color: 0xeed9ba, map: kraftTex, roughness: 0.82, metalness: 0.02, flatShading: true });
          else if (matName === "Vault_Shell_Red") obj.material = new T.MeshStandardMaterial({ color: 0xc82a26, roughness: 0.46, metalness: 0.08, flatShading: true });
          else if (matName === "Vault_Shell_Brass") obj.material = new T.MeshStandardMaterial({ color: 0xd9a838, roughness: 0.28, metalness: 0.84, flatShading: true });
          rayOccluders.push(obj);
          return;
        }

        if (matName.startsWith("Kit_")) {
          if (matName !== "Kit_Window_Glow" && matName !== "Kit_Carrot_VC" && matName !== "Kit_Carrot_Body" && matName !== "Kit_Carrot_Leaves" && window.GiftRoomTextures) {
            const isKitWood = matName.startsWith("Kit_Wood_");
            GiftRoomTextures.applyTriplanarTexture(obj, null, {
              map: isKitWood ? upstairsFurnWoodTex : woodTex, scale: isKitWood ? 0.95 : 1.0, vertexColors: false
            });
          }
          if (matName === "Kit_Wood_Cab") applyUpstairsWoodMat(obj, 0xedd6be);
          else if (matName === "Kit_Wood_Top") applyUpstairsWoodMat(obj, 0xfff0dc);
          else if (matName === "Kit_Wood_Dark") applyUpstairsWoodMat(obj, 0xb89674);
          else if (matName === "Kit_Sage_Door") obj.material = new T.MeshStandardMaterial({ color: 0x909c79, roughness: 0.70, metalness: 0.02, flatShading: true });
          else if (matName === "Kit_Sage_Inset") obj.material = new T.MeshStandardMaterial({ color: 0x7c8866, roughness: 0.74, metalness: 0.02, flatShading: true });
          else if (matName === "Kit_Fridge_Mint") obj.material = new T.MeshStandardMaterial({ color: 0x9cd3ce, roughness: 0.34, metalness: 0.08, flatShading: true });
          else if (matName === "Kit_Fridge_White") obj.material = new T.MeshStandardMaterial({ color: 0xeff7fa, emissive: 0xd0eeff, emissiveIntensity: 0.22, roughness: 0.42, flatShading: true });
          else if (matName === "Kit_Stove_White") obj.material = new T.MeshStandardMaterial({ color: 0xe9e6dd, roughness: 0.42, metalness: 0.06, flatShading: true });
          else if (matName === "Kit_Metal_Chrome") obj.material = new T.MeshStandardMaterial({ color: 0xc2c7cc, map: metalTex, roughness: 0.26, metalness: 0.80, flatShading: true });
          else if (matName === "Kit_Dark_Iron") obj.material = new T.MeshStandardMaterial({ color: 0x2c2f34, map: metalTex, roughness: 0.48, metalness: 0.65, flatShading: true });
          else if (matName === "Kit_Sink_Porc") obj.material = new T.MeshStandardMaterial({ color: 0xe4e7ea, roughness: 0.28, metalness: 0.04, flatShading: true });
          else if (matName === "Kit_Oven_Glass") obj.material = new T.MeshStandardMaterial({ color: 0x15181d, roughness: 0.16, metalness: 0.18 });
          else if (matName === "Kit_Window_Glow") {
            applyPlanarZUV(obj);
            obj.material = new T.MeshStandardMaterial({
              color: 0xeaf2fa, map: snowWinTex, emissive: 0xffffff, emissiveMap: snowWinTex, emissiveIntensity: 0.24, roughness: 0.45
            });
          } else if (matName === "Kit_Carrot_VC" || matName === "Kit_Carrot_Body" || matName === "Kit_Carrot_Leaves") {
            const isLeaf = n.includes("Leaves") || matName === "Kit_Carrot_Leaves";
            if (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color_1) {
              obj.geometry.setAttribute("color", obj.geometry.attributes.color_1);
            }
            obj.material = new T.MeshStandardMaterial({
              color: obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color ? 0xffffff : (isLeaf ? 0x3b8c22 : 0xe86518),
              vertexColors: !!(obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color),
              roughness: isLeaf ? 0.76 : 0.68, metalness: 0.02, flatShading: true,
              side: isLeaf ? T.DoubleSide : T.FrontSide
            });
          }
          rayOccluders.push(obj);
          return;
        }

        if (matName.startsWith("Gift_")) {
          const isGiftWrap = matName.startsWith("Gift_Wrap_");
          const pickedWrapTex = isGiftWrap ? pickRandomWrapTex(obj, matName) : null;
          if (matName !== "Gift_Window_Glow" && matName !== "Gift_Antideer_Potion" && window.GiftRoomTextures) {
            const isGiftWood = matName.startsWith("Gift_Wood_");
            const uvScale = isGiftWood ? 0.95 : isGiftWrap ? 1.55 : matName === "Gift_Burlap" ? 3.4 : matName === "Gift_Iron" ? 2.8 : matName.startsWith("Gift_Ribbon_") ? 3.2 : 2.6;
            GiftRoomTextures.applyTriplanarTexture(obj, null, {
              map: isGiftWood ? upstairsFurnWoodTex : (isGiftWrap ? pickedWrapTex : woodTex),
              scale: uvScale, vertexColors: false
            });
          }
          if (matName === "Gift_Wood_Warm") applyUpstairsWoodMat(obj, 0xf4e0c8);
          else if (matName === "Gift_Wood_Dark") applyUpstairsWoodMat(obj, 0xc4a280);
          else if (isGiftWrap) obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: pickedWrapTex, roughness: 0.54, metalness: 0.06, flatShading: true });
          else if (matName === "Gift_Ribbon_Gold") obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: ribGldTex, roughness: 0.34, metalness: 0.42, flatShading: true });
          else if (matName === "Gift_Ribbon_Red") obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: ribRedTex, roughness: 0.38, metalness: 0.16, flatShading: true });
          else if (matName === "Gift_Ribbon_Grn") obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: ribGrnTex, roughness: 0.38, metalness: 0.16, flatShading: true });
          else if (matName === "Gift_Burlap") obj.material = new T.MeshStandardMaterial({ color: 0xd0b084, map: burlapTex, roughness: 0.94, metalness: 0.0, flatShading: true });
          else if (matName === "Gift_Iron") obj.material = new T.MeshStandardMaterial({ color: 0x35393e, map: metalTex, roughness: 0.44, metalness: 0.72, flatShading: true });
          else if (matName === "Gift_Lantern_Glow") obj.material = new T.MeshStandardMaterial({ color: 0xffe49c, emissive: 0xffc658, emissiveIntensity: 1.05, roughness: 0.38, flatShading: true });
          else if (matName === "Gift_Window_Glow") {
            applyPlanarZUV(obj);
            obj.material = new T.MeshStandardMaterial({
              color: 0xeaf2fa, map: snowWinTex, emissive: 0xffffff, emissiveMap: snowWinTex, emissiveIntensity: 0.24, roughness: 0.45
            });
          } else if (matName === "Gift_Antideer_Potion") {
            obj.material = new T.MeshStandardMaterial({
              color: 0xffffff, map: pinkPotTex.map, emissive: 0xff52a8, emissiveMap: pinkPotTex.emissiveMap,
              emissiveIntensity: 1.35, roughness: 0.22, metalness: 0.08, flatShading: true
            });
          }
          rayOccluders.push(obj);
          return;
        }

        if (matName.startsWith("Hall_")) {
          if (!matName.startsWith("Hall_Sign_") && matName !== "Hall_Rug" && matName !== "Hall_Fort_Plaid" && matName !== "Hall_Clock_Dial" && matName !== "Hall_Clock_Glass" && matName !== "Hall_Clock_Moon" && window.GiftRoomTextures) {
            const isHallWood = matName.startsWith("Hall_Wood_");
            const uvSc = isHallWood ? 0.95
              : matName === "Hall_Cardboard" ? 2.4
              : matName === "Hall_Burlap" ? 3.2
              : matName === "Hall_Wicker" ? 3.0
              : matName.startsWith("Hall_Plaid_") ? 2.2
              : (matName === "Hall_Pine_Green" || matName === "Hall_Pine_Deep") ? (n.startsWith("Hall_Garlands") ? 2.35 : 1.65)
              : 2.0;
            GiftRoomTextures.applyTriplanarTexture(obj, null, {
              map: (matName === "Hall_Pine_Green" || matName === "Hall_Pine_Deep") ? upstairsPineTex : (isHallWood ? upstairsFurnWoodTex : woodTex),
              scale: uvSc, vertexColors: false
            });
          }
          if (signTexMap[matName]) obj.material = new T.MeshLambertMaterial({ color: 0xffffff, map: signTexMap[matName] });
          else if (matName === "Hall_Wood_Warm") applyUpstairsWoodMat(obj, 0xf2dfc8);
          else if (matName === "Hall_Wood_Dark") applyUpstairsWoodMat(obj, 0xc09e7c);
          else if (matName === "Hall_Wood_Light") applyUpstairsWoodMat(obj, 0xfff0dc);
          else if (matName === "Hall_Pine_Green") obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: upstairsPineTex, roughness: 0.82, metalness: 0.02, flatShading: true });
          else if (matName === "Hall_Pine_Deep") obj.material = new T.MeshStandardMaterial({ color: 0xc2d8c4, map: upstairsPineTex, roughness: 0.86, metalness: 0.02, flatShading: true });
          else if (matName === "Hall_Velvet_Red") obj.material = new T.MeshStandardMaterial({ color: 0xdc2826, map: redTex, roughness: 0.82, flatShading: true });
          else if (matName === "Hall_Pillow_Grn") obj.material = new T.MeshStandardMaterial({ color: 0x2d7033, map: fabTex, roughness: 0.88, flatShading: true });
          else if (matName === "Hall_Plaid_Red") obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: plaidRedTex, roughness: 0.88, flatShading: true });
          else if (matName === "Hall_Plaid_Grn") obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: plaidGrnTex, roughness: 0.88, flatShading: true });
          else if (matName === "Hall_Fort_Plaid") obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: upstairsFortPlaidTex, roughness: 0.88, flatShading: true });
          else if (matName === "Hall_Straw") obj.material = new T.MeshStandardMaterial({ color: 0xd9b066, map: fabTex, roughness: 0.90, flatShading: true });
          else if (matName === "Hall_Bear_Fur") obj.material = new T.MeshStandardMaterial({ color: 0x8d5b34, map: fabTex, roughness: 0.90, flatShading: true });
          else if (matName === "Hall_Bear_Belly") obj.material = new T.MeshStandardMaterial({ color: 0xd6b084, map: fabTex, roughness: 0.90, flatShading: true });
          else if (matName === "Hall_Mat_Tan") obj.material = new T.MeshStandardMaterial({ color: 0xc49c6e, map: fabTex, roughness: 0.90, flatShading: true });
          else if (matName === "Hall_Shirt_Slate") obj.material = new T.MeshStandardMaterial({ color: 0x3b4d5e, map: fabTex, roughness: 0.88, flatShading: true });
          else if (matName === "Hall_Shirt_Sage") obj.material = new T.MeshStandardMaterial({ color: 0x6f7952, map: fabTex, roughness: 0.88, flatShading: true });
          else if (matName === "Hall_Clock_Dial") obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: upstairsClockDialTex, roughness: 0.56, metalness: 0.02 });
          else if (matName === "Hall_Clock_Glass") obj.material = new T.MeshStandardMaterial({ color: 0xdff0f8, transparent: true, opacity: 0.18, roughness: 0.10, metalness: 0.12, depthWrite: false });
          else if (matName === "Hall_Clock_Moon") obj.material = new T.MeshStandardMaterial({ color: 0x263b66, roughness: 0.45, metalness: 0.25, flatShading: true });
          else if (matName === "Hall_Gold") obj.material = new T.MeshStandardMaterial({ color: 0xf0be3c, roughness: 0.28, metalness: 0.78, flatShading: true });
          else if (matName === "Hall_Blue_Orn") obj.material = new T.MeshStandardMaterial({ color: 0x3574cc, roughness: 0.28, metalness: 0.50, flatShading: true });
          else if (matName === "Hall_Bulb_Warm") obj.material = new T.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xffc652, emissiveIntensity: 1.35, roughness: 0.30, flatShading: true });
          else if (matName === "Hall_Star_Glow") obj.material = new T.MeshStandardMaterial({ color: 0xffdf68, emissive: 0xffcf40, emissiveIntensity: 1.55, roughness: 0.24, metalness: 0.25, flatShading: true });
          else if (matName === "Hall_Wicker") obj.material = new T.MeshStandardMaterial({ color: 0xd4b48a, map: wickerTex, roughness: 0.88, flatShading: true });
          else if (matName === "Hall_Burlap") obj.material = new T.MeshStandardMaterial({ color: 0xd2b386, map: burlapTex, roughness: 0.94, flatShading: true });
          else if (matName === "Hall_Cardboard") obj.material = new T.MeshStandardMaterial({ color: 0xf0dfc6, map: kraftTex, roughness: 0.80, flatShading: true });
          else if (matName === "Hall_Leather") obj.material = new T.MeshStandardMaterial({ color: 0x73442a, map: fabTex, roughness: 0.58, metalness: 0.12, flatShading: true });
          else if (matName === "Hall_Iron") obj.material = new T.MeshStandardMaterial({ color: 0x2e3136, map: metalTex, roughness: 0.45, metalness: 0.72, flatShading: true });
          else if (matName === "Hall_Cream") obj.material = new T.MeshStandardMaterial({ color: 0xf2ebe0, map: furTex, roughness: 0.88, flatShading: true });
          else if (matName === "Hall_Terracotta") obj.material = new T.MeshStandardMaterial({ color: 0xb25a34, roughness: 0.80, flatShading: true });
          else if (matName === "Hall_Rug") {
            const g = obj.geometry;
            if (g && g.attributes && g.attributes.position) {
              g.computeBoundingBox();
              const bb = g.boundingBox;
              const dx = Math.max(0.01, bb.max.x - bb.min.x), dz = Math.max(0.01, bb.max.z - bb.min.z);
              const posAttr = g.attributes.position;
              const uvs = new Float32Array(posAttr.count * 2);
              for (let i = 0; i < posAttr.count; i++) {
                uvs[i * 2] = (posAttr.getX(i) - bb.min.x) / dx;
                uvs[i * 2 + 1] = (posAttr.getZ(i) - bb.min.z) / dz;
              }
              g.setAttribute("uv", new T.BufferAttribute(uvs, 2));
            }
            obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: upstairsCarpetTex, roughness: 0.92, flatShading: true });
          }
          rayOccluders.push(obj);
          return;
        }

        const isUpWall = n.includes("_Wall") || n === "GiftStore_Kitchen_Divider";
        const isUpFloor = n.includes("_Floor");
        obj.material = new T.MeshStandardMaterial({
          color: isUpWall ? 0xd6cbb8 : (isUpFloor ? 0xa87d52 : 0x7a756f),
          roughness: 0.86, metalness: 0.04, flatShading: true
        });
        rayOccluders.push(obj);
      });

      if (window.GiftRoomTextures) {
        GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Upstairs_Ceiling", {
          map: upstairsCeilPlankTex, scale: 0.42, vertexColors: false, color: 0xf7e3d0
        });
        GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Upstairs_Ceiling_Beams", {
          map: upstairsCeilBeamTex, scale: 0.65, vertexColors: false, color: 0xebd2bc
        });
      }

      // Doors
      for (const k in DOOR_DEFS) {
        const dObj = root.getObjectByName(k);
        if (!dObj) continue;
        doors[k] = {
          key: k,
          obj: dObj,
          label: DOOR_DEFS[k].label,
          openAngle: DOOR_DEFS[k].openAngle,
          partner: DOOR_DEFS[k].partner || null,
          open: false,
          angle: 0
        };
        dObj.traverse((ch) => {
          if (!ch.isMesh) return;
          if (ch.material) ch.material.side = T.DoubleSide;
          ch.userData.interactType = "up_door";
          ch.userData.doorKey = k;
          doorMeshes.push(ch);
        });
      }

      const propSide = (co) => {
        if (!co) return;
        co.traverse((m) => { if (m.isMesh && m.material) m.material.side = T.DoubleSide; });
      };
      pillowObj = root.getObjectByName("Bedroom_Pillow");
      if (pillowObj) {
        pillowRestPos.copy(pillowObj.position);
        propSide(pillowObj);
        pillowObj.traverse((ch) => {
          if (!ch.isMesh) return;
          ch.userData.interactType = "up_pillow";
          propMeshes.push(ch);
        });
      }
      frameObj = root.getObjectByName("Bedroom_Photo_Frame");
      if (frameObj) {
        frameRestPos.copy(frameObj.position);
        propSide(frameObj);
        frameObj.traverse((ch) => {
          if (!ch.isMesh) return;
          ch.userData.interactType = "up_frame";
          propMeshes.push(ch);
        });
      }
      carrotBodyObj = root.getObjectByName("Kitchen_Carrot_Body");
      carrotLeavesObj = root.getObjectByName("Kitchen_Carrot_Leaves");
      [carrotBodyObj, carrotLeavesObj].forEach((co) => {
        if (!co) return;
        propSide(co);
        co.traverse((ch) => {
          if (!ch.isMesh) return;
          ch.userData.interactType = "up_carrot";
          propMeshes.push(ch);
        });
      });
      giftBoxObj = root.getObjectByName("GiftStore_Movable_GiftBox");
      if (giftBoxObj) {
        giftBoxRestPos.copy(giftBoxObj.position);
        propSide(giftBoxObj);
        giftBoxObj.traverse((ch) => {
          if (!ch.isMesh) return;
          ch.userData.interactType = "up_giftbox";
          propMeshes.push(ch);
        });
      }
      antideerPotionObj = root.getObjectByName("GiftStore_Antideer_Potion");
      if (antideerPotionObj) {
        propSide(antideerPotionObj);
        antideerPotionObj.traverse((ch) => {
          if (!ch.isMesh) return;
          ch.userData.interactType = "up_potion";
          propMeshes.push(ch);
        });
        antideerPotionSprite = new T.Sprite(new T.SpriteMaterial({
          map: pinkBloomTex, color: 0xff70bd, transparent: true, opacity: 0.85,
          blending: T.AdditiveBlending, depthWrite: false
        }));
        antideerPotionSprite.position.set(-15.10, 2.94, -14.76);
        antideerPotionSprite.scale.set(0.85, 0.85, 0.85);
        antideerPotionSprite.visible = false;
        scene.add(antideerPotionSprite);
      }

      const registerHideProp = (objName, spotId) => {
        const ho = root.getObjectByName(objName);
        if (!ho) return;
        ho.traverse((ch) => {
          if (!ch.isMesh) return;
          ch.userData.interactType = "up_hide";
          ch.userData.hideId = spotId;
          ch.userData.hideObj = ho;
          propMeshes.push(ch);
        });
      };
      registerHideProp("Hall_Wardrobe", "wardrobe");
      registerHideProp("Hall_Blanket_Fort", "fort");
      registerHideProp("Hall_East_Decor", "luggage");

      clockPendulumObj = root.getObjectByName("Hall_Clock_Pendulum");
      if (clockPendulumObj) {
        clockPendulumObj.updateWorldMatrix(true, false);
        clockPendulumObj.getWorldPosition(clockWorldPos);
      }
      gunBarrelObj = root.getObjectByName("Bedroom_Gun_Barrel");
      if (gunBarrelObj) {
        propSide(gunBarrelObj);
        gunBarrelObj.traverse((ch) => {
          if (!ch.isMesh) return;
          ch.userData.interactType = "up_barrel";
          propMeshes.push(ch);
        });
        const barrelHit = new T.Mesh(new T.BoxGeometry(0.62, 0.16, 0.16), new T.MeshBasicMaterial({ visible: false }));
        barrelHit.userData.interactType = "up_barrel";
        barrelHit.userData.isHitHelper = true;
        gunBarrelObj.add(barrelHit);
        propMeshes.push(barrelHit);
      }
      ammoBoxObj = root.getObjectByName("Bedroom_Ammo_Box");
      if (ammoBoxObj) {
        propSide(ammoBoxObj);
        ammoBoxObj.traverse((ch) => {
          if (!ch.isMesh) return;
          ch.userData.interactType = "up_ammo";
          propMeshes.push(ch);
        });
      }

      // Carved code "7 9" inside Bedroom Vault back wall (no 3D model edit)
      if (!vaultCodeMesh) {
        const cv = document.createElement("canvas");
        cv.width = 256; cv.height = 112;
        const cctx = cv.getContext("2d");
        cctx.fillStyle = "rgba(22, 24, 28, 0.92)";
        cctx.fillRect(0, 0, 256, 112);
        cctx.strokeStyle = "#484e58";
        cctx.lineWidth = 4;
        cctx.strokeRect(6, 6, 244, 100);
        cctx.fillStyle = "#d8c7a4";
        cctx.font = "bold 68px Georgia, serif";
        cctx.textAlign = "center";
        cctx.textBaseline = "middle";
        cctx.fillText("7   9", 128, 58);
        const tex = new T.CanvasTexture(cv);
        tex.colorSpace = T.SRGBColorSpace;
        vaultCodeMesh = new T.Mesh(
          new T.PlaneGeometry(0.46, 0.19),
          new T.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.35 })
        );
        vaultCodeMesh.position.set(-8.35, 4.30, -21.555);
        vaultCodeMesh.userData.interactType = "up_vault_code";
        propMeshes.push(vaultCodeMesh);
        scene.add(vaultCodeMesh);
      }

      // Spawn the 4 upstairs keys reusing Room 1's exact brass key geometry
      const keyHitGeo = new T.BoxGeometry(0.28, 0.06, 0.22);
      const hitMat = new T.MeshBasicMaterial({ visible: false });
      const makeUpKey = (type, interactType, x, y, z, rotY) => {
        if (pickupObjs[type]) return pickupObjs[type];
        const kg = new T.Group();
        const inner = (typeof o.buildKeyGeometry === "function") ? o.buildKeyGeometry() : new T.Group();
        kg.add(inner);
        const kh = new T.Mesh(keyHitGeo, hitMat);
        kh.position.set(0, 0.015, 0);
        kh.userData.interactType = interactType;
        kg.add(kh);
        propMeshes.push(kh);
        kg.position.set(x, y, z);
        kg.rotation.set(0, rotY || 0, 0);
        scene.add(kg);
        kg.updateMatrixWorld(true);
        pickupObjs[type] = kg;
        pickupOrigins[type] = { x, y, z, rotY: rotY || 0 };
        return kg;
      };
      const cabSpot = KITCHEN_CAB_SPOTS[kitchenCabIdx] || KITCHEN_CAB_SPOTS[0];
      makeUpKey("bedroomkey", "up_bedroomkey", cabSpot.x, cabSpot.y, cabSpot.z, cabSpot.rotY);
      makeUpKey("giftstorekey", "up_giftstorekey", -11.55, 3.40, -19.95, 0.65);
      makeUpKey("vaultkey", "up_vaultkey", -11.78, 3.145, -17.78, -0.35);
      const ck = makeUpKey("cagekey", "up_cagekey", 0, -10, 0, 0);
      ck.visible = false;
      if (vaultCodeMesh) vaultCodeMesh.updateMatrixWorld(true);

      scene.add(root);
      root.updateMatrixWorld(true);
      ready = true;
    }

    function applyPlanarZUV(obj) {
      const g = obj.geometry;
      if (g && g.attributes && g.attributes.position) {
        g.computeBoundingBox();
        const bb = g.boundingBox;
        const dz = Math.max(0.01, bb.max.z - bb.min.z);
        const dy = Math.max(0.01, bb.max.y - bb.min.y);
        const posAttr = g.attributes.position;
        const uvs = new Float32Array(posAttr.count * 2);
        for (let i = 0; i < posAttr.count; i++) {
          uvs[i * 2] = 1.0 - (posAttr.getZ(i) - bb.min.z) / dz;
          uvs[i * 2 + 1] = (posAttr.getY(i) - bb.min.y) / dy;
        }
        g.setAttribute("uv", new T.BufferAttribute(uvs, 2));
      }
    }

    function isInUpstairsArea(x, z, baseY) {
      return (baseY || 0) >= 1.85 && x < -4.98;
    }

    function upstairsWalkRects() {
      const rects = [
        { x0: -5.26, x1: -4.92, z0: -15.24, z1: -14.00 }, // Open balcony -> Hall doorway
        { x0: -13.24, x1: -5.24, z0: -15.44, z1: -5.44 }, // Upstairs Main Hall
        { x0: -17.48, x1: -13.48, z0: -14.56, z1: -10.56 }, // Gift Store
        { x0: -19.98, x1: -13.48, z0: -10.32, z1: -5.44 }, // Kitchen
        { x0: -12.24, x1: -6.24, z0: -21.18, z1: -15.68 } // Bedroom
      ];
      if (doors.GiftStore_Door && doors.GiftStore_Door.angle > 0.7) {
        rects.push({ x0: -13.50, x1: -13.22, z0: -13.16, z1: -11.96 });
      }
      if (doors.Kitchen_Door && doors.Kitchen_Door.angle > 0.7) {
        rects.push({ x0: -13.50, x1: -13.22, z0: -8.92, z1: -7.72 });
      }
      if (doors.Bedroom_Door && doors.Bedroom_Door.angle > 0.7) {
        rects.push({ x0: -9.84, x1: -8.64, z0: -15.70, z1: -15.42 });
      }
      if (doors.Upstairs_Main_Door && Math.abs(doors.Upstairs_Main_Door.angle) > 0.7) {
        rects.push({ x0: -10.14, x1: -8.34, z0: -5.46, z1: -4.25 });
      }
      return rects;
    }

    const outsideGroup = new T.Group();
    outsideGroup.visible = false;
    scene.add(outsideGroup);
    let outsideAdded = false;
    const extSun = new T.DirectionalLight(0xfff4e2, 1.45);
    extSun.position.set(22, 24, 18);
    extSun.target.position.set(-9.24, 2.60, 12.0);
    extSun.castShadow = true;
    extSun.shadow.mapSize.set(1024, 1024);
    extSun.shadow.bias = -0.0012;
    extSun.shadow.normalBias = 0.045;
    extSun.shadow.camera.left = -36;
    extSun.shadow.camera.right = 36;
    extSun.shadow.camera.top = 36;
    extSun.shadow.camera.bottom = -36;
    extSun.shadow.camera.near = 2;
    extSun.shadow.camera.far = 96;
    outsideGroup.add(extSun);
    outsideGroup.add(extSun.target);

    function outRoadCenterX(z) {
      const d = Math.max(0.0, z + 4.90);
      if (d < 10.0) return -9.24;
      const t = d - 10.0;
      return -9.24 - 5.8 * Math.sin(t * 0.056) + 2.2 * Math.sin(t * 0.112) - 0.02 * t;
    }

    function outRoadHalfW(z) {
      const d = Math.max(0.0, z + 4.90);
      return d < 12.0 ? 2.75 : (2.45 + 0.28 * Math.sin(d * 0.08));
    }

    function getOutsideFloorY(_x, z) {
      const d = Math.max(0.0, z + 4.90);
      if (d < 14.0) return 2.60;
      return 2.60 - 0.24 * Math.sin(Math.min(1.0, (d - 14.0) / 95.0) * Math.PI) + 0.002 * (d - 14.0);
    }

    function isOutsideBlocked(x, z, skipSleigh) {
      if (z > 106.0) return true;
      if (z <= -4.6) return x < -10.04 || x > -8.44;
      if (!skipSleigh && Math.abs(x - (-9.24)) < 0.80 && z > -0.75 && z < 6.85) return true;
      const cx = outRoadCenterX(z);
      const hw = outRoadHalfW(z);
      return Math.abs(x - cx) > hw - 0.18;
    }

    let sleighCtrl = null;
    const sleighMeshes = [];
    function attachOutsideView(vRoot, pineProtoRoot, sleighProtoRoot) {
      if (outsideAdded || !vRoot) return;
      outsideAdded = true;
      if (window.GiftRoomTextures && GiftRoomTextures.populateViewFromDoor) {
        sleighCtrl = GiftRoomTextures.populateViewFromDoor(
          renderer, vRoot, outRoadCenterX, pineProtoRoot || null, sleighProtoRoot || null
        );
        if (sleighCtrl && sleighCtrl.interactMeshes) {
          for (let i = 0; i < sleighCtrl.interactMeshes.length; i++) {
            sleighMeshes.push(sleighCtrl.interactMeshes[i]);
          }
        }
      }
      outsideGroup.add(vRoot);
      outsideGroup.updateMatrixWorld(true);
    }

    function isBlocked(x, z, baseY) {
      if ((baseY || 0) < 1.85) return false;
      const r = 0.22;
      if (x > -5.02 && hitsBoxes(x, z, r, SOLID_BALCONY_BOXES)) return true;
      if (x < -4.98) {
        if (z < -15.65 && hitsBoxes(x, z, r, SOLID_BEDROOM_BOXES)) return true;
        if (x < -13.48 && z >= -10.35 && hitsBoxes(x, z, r, SOLID_KITCHEN_BOXES)) return true;
        if (x < -13.48 && z < -10.50 && hitsBoxes(x, z, r, SOLID_GIFTSTORE_BOXES)) return true;
        if (x >= -13.24 && x <= -5.24 && z >= -15.44 && z <= -5.44 && hitsBoxes(x, z, r, SOLID_HALL_BOXES)) return true;
        if (x < -13.48 && z < -10.50 && giftBoxObj) {
          const gx = giftBoxObj.position.x, gz = giftBoxObj.position.z;
          const b = { x0: gx - 0.36, x1: gx + 0.36, z0: gz - 0.36, z1: gz + 0.36 };
          const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1);
          if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return true;
        }
        if (!pointInRects(x, z, upstairsWalkRects())) return true;
      }
      return false;
    }

    function togglePhotoFrame() {
      frameMoved = !frameMoved;
      if (frameMoved) {
        frameRestingOnFloor = false;
        frameVx = -0.14;
        frameVy = 0.72;
        frameVz = 0.68;
        setPortraitEvil(true);
      } else {
        frameRestingOnFloor = false;
        frameVx = 0; frameVy = 0; frameVz = 0;
        if (frameObj) {
          frameObj.position.copy(frameRestPos);
          frameObj.rotation.set(0, 0, 0);
        }
        setPortraitEvil(false);
      }
      return frameMoved;
    }

    function togglePillow() {
      pillowMoved = !pillowMoved;
      return pillowMoved;
    }

    function toggleGiftBox() {
      giftBoxMoved = !giftBoxMoved;
      return giftBoxMoved;
    }

    function toggleDoor(key) {
      const d = doors[key];
      if (!d) return false;
      d.open = !d.open;
      if (d.partner && doors[d.partner]) {
        doors[d.partner].open = d.open;
      }
      return d.open;
    }

    function closeWardrobeDoors() {
      if (doors.Hall_Wardrobe_Door_L) doors.Hall_Wardrobe_Door_L.open = false;
      if (doors.Hall_Wardrobe_Door_R) doors.Hall_Wardrobe_Door_R.open = false;
    }

    function setKitchenKeyCabIndex(idx) {
      kitchenCabIdx = ((idx | 0) % 5 + 5) % 5;
      const cabSpot = KITCHEN_CAB_SPOTS[kitchenCabIdx];
      pickupOrigins.bedroomkey = { x: cabSpot.x, y: cabSpot.y, z: cabSpot.z, rotY: cabSpot.rotY };
      if (pickupObjs.bedroomkey) {
        pickupObjs.bedroomkey.position.set(cabSpot.x, cabSpot.y, cabSpot.z);
        pickupObjs.bedroomkey.rotation.set(0, cabSpot.rotY, 0);
        pickupObjs.bedroomkey.updateMatrixWorld(true);
      }
    }

    function isKitchenKeyCabinetOpen() {
      const cabSpot = KITCHEN_CAB_SPOTS[kitchenCabIdx];
      if (!cabSpot) return true;
      const d = doors[cabSpot.doorKey];
      return !d || Math.abs(d.angle) > 0.45;
    }

    function isDoorAngleOpen(key, threshold) {
      const d = doors[key];
      if (!d) return false;
      return Math.abs(d.angle) > (threshold == null ? 0.55 : threshold);
    }

    function createCarrotModel() {
      const g = new T.Group();
      const clean = (m) => { if (m.userData) { delete m.userData.interactType; } };
      if (carrotBodyObj) {
        const b = carrotBodyObj.clone();
        b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); b.visible = true;
        b.traverse((m) => { m.visible = true; clean(m); });
        g.add(b);
      }
      if (carrotLeavesObj) {
        const l = carrotLeavesObj.clone();
        l.position.set(0, 0, 0); l.rotation.set(0, 0, 0); l.visible = true;
        l.traverse((m) => { m.visible = true; clean(m); });
        g.add(l);
      }
      return g;
    }

    function createBarrelModel() {
      if (!gunBarrelObj) return null;
      const b = gunBarrelObj.clone();
      b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); b.visible = true;
      const toDel = [];
      b.traverse((m) => {
        if (m.userData && m.userData.isHitHelper) toDel.push(m);
        else { m.visible = true; if (m.userData) delete m.userData.interactType; }
      });
      for (let i = 0; i < toDel.length; i++) if (toDel[i].parent) toDel[i].parent.remove(toDel[i]);
      return b;
    }

    function createPotionModel() {
      if (!antideerPotionObj) return null;
      const p = antideerPotionObj.clone();
      p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); p.visible = true;
      p.traverse((m) => { m.visible = true; if (m.userData) delete m.userData.interactType; });
      return p;
    }

    function resetAttempt(preserve) {
      const p = preserve || {};
      if (p.kitchenCabIdx != null) setKitchenKeyCabIndex(p.kitchenCabIdx);
      for (const k in doors) {
        const d = doors[k];
        const keepOpen = (k === "Bedroom_Door" && p.bedroomUnlocked)
          || (k === "GiftStore_Door" && p.giftStoreUnlocked)
          || (k === "Bedroom_Vault_Door" && p.vaultUnlocked);
        d.open = !!keepOpen;
        d.angle = d.open ? d.openAngle : 0;
        if (d.obj) d.obj.rotation.y = d.angle;
      }
      pillowMoved = false; pillowT = 0;
      if (pillowObj) { pillowObj.position.copy(pillowRestPos); pillowObj.rotation.set(0, 0, -0.10); }
      frameMoved = !!p.frameMoved; frameRestingOnFloor = !!p.frameMoved;
      frameVx = 0; frameVy = 0; frameVz = 0;
      if (frameObj) {
        if (frameMoved) {
          frameObj.position.set(frameRestPos.x - 0.14, 2.71, -20.42);
          frameObj.rotation.set(-Math.PI * 0.44, 0.24, 0.14);
        } else {
          frameObj.position.copy(frameRestPos);
          frameObj.rotation.set(0, 0, 0);
        }
      }
      setPortraitEvil(frameMoved);

      giftBoxMoved = !!p.giftBoxMoved; giftBoxT = giftBoxMoved ? 1 : 0;
      if (giftBoxObj) {
        giftBoxObj.position.set(giftBoxRestPos.x - giftBoxT * 0.85, giftBoxRestPos.y, giftBoxRestPos.z + giftBoxT * 0.34);
        giftBoxObj.rotation.set(0, giftBoxT * 0.22, 0);
      }
      if (carrotBodyObj) carrotBodyObj.visible = !p.carrotTaken;
      if (carrotLeavesObj) carrotLeavesObj.visible = !p.carrotTaken;
      if (antideerPotionObj) antideerPotionObj.visible = !p.potionTaken;
      if (antideerPotionSprite) antideerPotionSprite.visible = false;
      if (gunBarrelObj) gunBarrelObj.visible = !p.barrelTaken;
      if (ammoBoxObj) ammoBoxObj.visible = !p.ammoTaken;

      const restoreKey = (type, taken, used) => {
        const ko = pickupObjs[type], orig = pickupOrigins[type];
        if (!ko || !orig) return;
        ko.position.set(orig.x, orig.y, orig.z);
        ko.rotation.set(0, orig.rotY, 0);
        ko.visible = !taken && !used;
      };
      restoreKey("bedroomkey", p.bedroomKeyTaken, p.bedroomUnlocked);
      restoreKey("giftstorekey", p.giftStoreKeyTaken, p.giftStoreUnlocked);
      restoreKey("vaultkey", p.vaultKeyTaken, p.vaultUnlocked);
      if (pickupObjs.cagekey) {
        if (p.santaDowned && !p.cageKeyTaken && p.santaPos) {
          pickupObjs.cagekey.position.set(p.santaPos.x, (p.santaPos.y || 2.60) + 0.16, p.santaPos.z);
          pickupObjs.cagekey.visible = true;
        } else {
          pickupObjs.cagekey.visible = false;
        }
      }
      if (sleighCtrl) sleighCtrl.resetPose();
    }

    function update(dt, now, playerX, playerY, playerZ, potionTaken, inOutside) {
      const mainDoorAngle = doors.Upstairs_Main_Door ? Math.abs(doors.Upstairs_Main_Door.angle) : 0;
      const showOutside = !!(inOutside || mainDoorAngle > 0.03);
      outsideGroup.visible = showOutside;
      extSun.intensity = showOutside ? 1.45 : 0.0;
      if (!ready) return;

      // Animate all hinged upstairs doors
      for (const k in doors) {
        const d = doors[k];
        const target = d.open ? d.openAngle : 0;
        const speed = 5.5;
        if (d.angle < target) d.angle = Math.min(target, d.angle + speed * dt);
        else if (d.angle > target) d.angle = Math.max(target, d.angle - speed * dt);
        if (d.obj) d.obj.rotation.y = d.angle;
      }

      // Pillow lift
      if (pillowObj) {
        pillowT = clamp(pillowT + (pillowMoved ? 1 : -1) * dt * 4.5, 0, 1);
        pillowObj.position.set(pillowRestPos.x, pillowRestPos.y + pillowT * 0.28, pillowRestPos.z + pillowT * 0.24);
        pillowObj.rotation.set(pillowT * 0.38, 0, -0.10 - pillowT * 0.28);
      }

      // Photo Frame falling gravity & bounce
      if (frameObj && frameMoved && !frameRestingOnFloor) {
        const frameFloorY = 2.71;
        frameVy -= 9.8 * dt;
        frameObj.position.x += frameVx * dt;
        frameObj.position.y += frameVy * dt;
        frameObj.position.z += frameVz * dt;
        frameObj.rotation.x = clamp(frameObj.rotation.x - 1.85 * dt, -Math.PI * 0.44, 0.25);
        frameObj.rotation.z += 0.26 * dt;
        frameObj.rotation.y += 0.42 * dt;
        if (frameObj.position.y <= frameFloorY) {
          frameObj.position.y = frameFloorY;
          if (Math.abs(frameVy) > 1.15) {
            frameVy = -frameVy * 0.24;
            frameVx *= 0.42;
            frameVz *= 0.42;
          } else {
            frameVy = 0; frameVx = 0; frameVz = 0;
            frameRestingOnFloor = true;
          }
        }
      }

      // Gift Box slide & Vault pink bloom
      if (giftBoxObj) {
        giftBoxT = clamp(giftBoxT + (giftBoxMoved ? 1 : -1) * dt * 3.8, 0, 1);
        giftBoxObj.position.set(giftBoxRestPos.x - giftBoxT * 0.85, giftBoxRestPos.y, giftBoxRestPos.z + giftBoxT * 0.34);
        giftBoxObj.rotation.set(0, giftBoxT * 0.22, 0);
      }
      const giftVaultOpen = doors.GiftStore_Vault_Door && doors.GiftStore_Vault_Door.angle < -0.5;
      const showPotionGlow = !!(giftVaultOpen && !potionTaken);
      pinkPotionBulb.intensity = showPotionGlow ? (1.15 + 0.25 * Math.sin(now * 3.8)) : 0.0;
      if (antideerPotionSprite) {
        antideerPotionSprite.visible = showPotionGlow;
        if (showPotionGlow) {
          const pulse = 1.0 + 0.14 * Math.sin(now * 3.2);
          antideerPotionSprite.scale.set(0.85 * pulse, 0.85 * pulse, 0.85 * pulse);
        }
      }

      const fridgeOpen = doors.Kitchen_Fridge_Door_Bot && doors.Kitchen_Fridge_Door_Bot.angle > 0.35;
      fridgeBulb.intensity = fridgeOpen ? 1.05 : 0.0;

      if (clockPendulumObj) {
        clockPendulumObj.rotation.z = Math.sin(now * Math.PI) * 0.14;
      }
      if (gltfRoot) gltfRoot.updateMatrixWorld(true);
      for (const kt in pickupObjs) {
        if (pickupObjs[kt] && pickupObjs[kt].visible) pickupObjs[kt].updateMatrixWorld(true);
      }

      // Pool 3 upstairs PointLights cleanly with sticky slot assignment & smooth fade (no snapping near Kitchen door)
      const nearUpstairs = (playerY || 0) >= 1.2 || (playerX || 0) < -3.6;
      const upWeight = nearUpstairs ? clamp(((1.8 - (playerX || 0)) * 0.25) + ((playerY || 0) >= 1.85 ? 1 : 0), 0.15, 1.0) : 0.0;

      // Subtle smooth warm breath on bulb halos only when near/in upstairs
      if (upWeight > 0.01) {
        for (let i = 0; i < bulbSprites.length; i++) {
          const b = bulbSprites[i];
          b.sprite.material.opacity = b.baseOp * (0.90 + 0.10 * Math.sin(now * 2.1 + b.seed));
        }
      }

      const ranked = [];
      if (upWeight > 0.01) {
        for (let i = 0; i < virtualBulbs.length; i++) {
          const vb = virtualBulbs[i];
          if (vb.intensity <= 0.01) continue;
          const dx = vb.position.x - playerX, dy = vb.position.y - (playerY + 1.4), dz = vb.position.z - playerZ;
          const reach = vb.distance * vb.distance + 4.0;
          const stick = vb._poolSlot >= 0 ? 1.18 : 1.0;
          vb._score = ((vb.intensity * reach) / (dx * dx + dy * dy + dz * dz + 2.0)) * stick;
          ranked.push(vb);
        }
        ranked.sort((a, b) => b._score - a._score);
      }
      const topSet = ranked.slice(0, MAX_UP_BULB_LIGHTS);
      const assigned = new Array(MAX_UP_BULB_LIGHTS).fill(null);
      // Keep already-active winners in their existing slot so lights never shuffle slots
      for (let t = 0; t < topSet.length; t++) {
        const vb = topSet[t];
        if (vb._poolSlot >= 0 && vb._poolSlot < MAX_UP_BULB_LIGHTS && !assigned[vb._poolSlot]) {
          assigned[vb._poolSlot] = vb;
        }
      }
      for (let t = 0; t < topSet.length; t++) {
        const vb = topSet[t];
        if (assigned.indexOf(vb) !== -1) continue;
        const freeIdx = assigned.indexOf(null);
        if (freeIdx !== -1) assigned[freeIdx] = vb;
      }
      for (let i = 0; i < virtualBulbs.length; i++) virtualBulbs[i]._poolSlot = -1;
      for (let i = 0; i < MAX_UP_BULB_LIGHTS; i++) {
        const pl = bulbPool[i];
        const src = assigned[i];
        if (src && upWeight > 0.01) {
          src._poolSlot = i;
          const warmWave = (src === pinkPotionBulb || src === fridgeBulb) ? 1.0 : (0.94 + 0.06 * Math.sin(now * 2.3 + i * 1.9));
          const targetInt = src.intensity * upWeight * warmWave;
          if (pl._lastSrc !== src) {
            if (pl.intensity > 0.04) {
              // Gently fade out previous bulb before gliding to the new bulb position
              pl.intensity = Math.max(0, pl.intensity - dt * 5.5);
              continue;
            }
            pl._lastSrc = src;
            pl.position.copy(src.position);
            pl.color.setHex(src.color);
            pl.distance = src.distance;
            pl.decay = src.decay;
          }
          pl.intensity += (targetInt - pl.intensity) * clamp(dt * 8.5, 0, 1);
        } else {
          pl.intensity = Math.max(0, pl.intensity - dt * 5.5);
          if (pl.intensity <= 0.005) pl._lastSrc = null;
        }
      }
    }

    addUpstairsArchitecturalSurfaces();

    return {
      HIDE_SPOTS,
      DOOR_DEFS,
      doors,
      get doorMeshes() { return doorMeshes; },
      get propMeshes() { return propMeshes; },
      get outsideGroup() { return outsideGroup; },
      get ready() { return ready; },
      get root() { return gltfRoot; },
      get pillowMoved() { return pillowMoved; },
      get frameMoved() { return frameMoved; },
      get giftBoxMoved() { return giftBoxMoved; },
      get carrotBodyObj() { return carrotBodyObj; },
      get carrotLeavesObj() { return carrotLeavesObj; },
      get gunBarrelObj() { return gunBarrelObj; },
      get ammoBoxObj() { return ammoBoxObj; },
      get antideerPotionObj() { return antideerPotionObj; },
      get antideerPotionSprite() { return antideerPotionSprite; },
      get clockPos() { return clockWorldPos; },
      get pickupObjs() { return pickupObjs; },
      get kitchenCabIdx() { return kitchenCabIdx; },
      get sleighMeshes() { return sleighMeshes; },
      applyGLB,
      attachOutsideView,
      isInUpstairsArea,
      outRoadCenterX,
      outRoadHalfW,
      getOutsideFloorY,
      isOutsideBlocked,
      setSleighKidsVisible(v) { if (sleighCtrl) sleighCtrl.setKidsVisible(v); },
      setSleighPose(wx, wy, wz, dx, dz, pitch, roll) { if (sleighCtrl) sleighCtrl.setPose(wx, wy, wz, dx, dz, pitch, roll); },
      animateSleigh(dt, speed, now) { if (sleighCtrl) sleighCtrl.animate(dt, speed, now); },
      resetSleigh() { if (sleighCtrl) sleighCtrl.resetPose(); },
      isBlocked,
      isKitchenKeyCabinetOpen,
      isDoorAngleOpen,
      setKitchenKeyCabIndex,
      createCarrotModel,
      createBarrelModel,
      createPotionModel,
      toggleDoor,
      togglePhotoFrame,
      togglePillow,
      toggleGiftBox,
      closeWardrobeDoors,
      resetAttempt,
      update
    };
  }

  window.GiftUpstairs = { create: createUpstairs, HIDE_SPOTS, DOOR_DEFS };
})();
