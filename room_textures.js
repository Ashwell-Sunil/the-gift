// Shared room wall & floor texture utilities for Room 1 and all upcoming rooms.

window.GiftRoomTextures = (function () {
  "use strict";

  const T = THREE;
  const WALL_KEYS = ["wall_back", "wall_left", "wall_right", "wall_front"];
  const FLOOR_KEYS = ["floor_1", "floor_2", "floor_3"];
  const WOOD_KEYS = ["wood_1", "wood_2"];
  const METAL_KEYS = ["metal_1"];
  const FABRIC_KEYS = ["fabric_1"];
  const SKIN_KEYS = ["skin_1"];
  const CLOTH_KEYS = ["santa_red", "santa_fur"];
  const PROP_KEYS = ["matchbox_1"];

  const texCache = new Map();
  const tiledCache = new Map();
  let bundlePromise = null;

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function ensureBundle() {
    if (window.GIFT_ROOM_DATA) return Promise.resolve(window.GIFT_ROOM_DATA);
    if (bundlePromise) return bundlePromise;
    bundlePromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "assets/room_bundle.js";
      s.onload = () => resolve(window.GIFT_ROOM_DATA || {});
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return bundlePromise;
  }

  function configureTexture(tex, renderer) {
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.ClampToEdgeWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    if (renderer && renderer.capabilities) {
      tex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
    }
    tex.needsUpdate = true;
    return tex;
  }

  function loadTexture(key, renderer) {
    if (texCache.has(key)) return texCache.get(key);

    if (window.location.protocol === "file:") {
      const tex = new T.Texture();
      texCache.set(key, tex);
      ensureBundle().then((data) => {
        if (!data || !data[key]) return;
        const img = new Image();
        img.onload = () => {
          tex.image = img;
          configureTexture(tex, renderer);
        };
        img.src = data[key];
      }).catch(() => {});
      return tex;
    }

    const tex = new T.TextureLoader().load(`assets/${key}.jpg`, (loaded) => {
      configureTexture(loaded, renderer);
    });
    tex.colorSpace = T.SRGBColorSpace;
    texCache.set(key, tex);
    return tex;
  }

  /**
   * Builds one flat textured wall mesh (supports multiple segments around doorways).
   */
  function createWall(scene, wallFrame, wallW, wallH, texKey, segments, opts) {
    const o = opts || {};
    const imgAspect = o.imgAspect || (16 / 9);
    const wallAspect = wallW / wallH;
    const vSpan = Math.min(1, imgAspect / wallAspect);
    const vMin = Math.min(o.cropBottom != null ? o.cropBottom : 0.065, 1 - vSpan);

    const pos = [], norm = [], uv = [];
    const n = new T.Vector3(0, 0, 1).transformDirection(wallFrame.m);
    const toWorld = (u, v) => new T.Vector3(u, v, o.offset != null ? o.offset : 0.001).applyMatrix4(wallFrame.m);

    for (let i = 0; i < segments.length; i++) {
      const [u0, u1, v0, v1] = segments[i];
      const tx0 = (u0 + wallW * 0.5) / wallW;
      const tx1 = (u1 + wallW * 0.5) / wallW;
      const ty0 = vMin + (v0 / wallH) * vSpan;
      const ty1 = vMin + (v1 / wallH) * vSpan;

      const p00 = toWorld(u0, v0);
      const p10 = toWorld(u1, v0);
      const p11 = toWorld(u1, v1);
      const p01 = toWorld(u0, v1);
      const tris = [
        [p00, tx0, ty0], [p10, tx1, ty0], [p11, tx1, ty1],
        [p00, tx0, ty0], [p11, tx1, ty1], [p01, tx0, ty1]
      ];
      for (let k = 0; k < tris.length; k++) {
        const [p, tu, tv] = tris[k];
        pos.push(p.x, p.y, p.z);
        norm.push(n.x, n.y, n.z);
        uv.push(tu, tv);
      }
    }

    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(norm, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    const mat = new T.MeshLambertMaterial({
      color: o.color != null ? o.color : 0xbcb3a6,
      map: loadTexture(texKey, o.renderer)
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  /**
   * Builds a tiled wooden-plank floor across any room rectangle using the 3 floor textures.
   * Crops at the bottom plank seam (v = 0.121..0.998) so tiles align cleanly with no watermark.
   */
  function createFloor(scene, opts) {
    const o = opts || {};
    const width = o.width || 7.4;
    const depth = o.depth || 6.6;
    const cx = o.cx || 0;
    const cz = o.cz || 0;
    const y = o.y != null ? o.y : 0;
    const along = o.along === "x" ? "x" : "z";
    const keys = o.keys && o.keys.length ? o.keys : FLOOR_KEYS;
    const rng = makeRng(o.seed || 901);

    // 7 plank rows from v=0.121..0.998 (~2.02 aspect ratio): ~1.85m wide x ~3.3m long keeps board scale natural
    const targetAcross = o.tileWidth || 1.85;
    const targetAlong = o.tileLength || 3.3;
    const spanAcross = along === "z" ? width : depth;
    const spanAlong = along === "z" ? depth : width;
    const cols = Math.max(1, Math.round(spanAcross / targetAcross));
    const rows = Math.max(1, Math.round(spanAlong / targetAlong));
    const stepAcross = spanAcross / cols;
    const stepAlong = spanAlong / rows;

    const vMin = 0.121;
    const vMax = 0.998;
    const buckets = keys.map(() => ({ pos: [], norm: [], uv: [] }));

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Cycle & jitter through all 3 floor textures without repeating adjacent neighbors
        const idx = (c + r * 2 + Math.floor(rng() * keys.length)) % keys.length;
        const b = buckets[idx];

        const a0 = -spanAcross * 0.5 + c * stepAcross;
        const a1 = a0 + stepAcross;
        const l0 = -spanAlong * 0.5 + r * stepAlong;
        const l1 = l0 + stepAlong;

        const flipU = ((c + r) % 2) === 1;
        const flipV = (r % 2) === 1;
        const u0 = flipU ? 1 : 0;
        const u1 = flipU ? 0 : 1;
        const vv0 = flipV ? vMax : vMin;
        const vv1 = flipV ? vMin : vMax;

        // Map plank length (U) along `along` axis and plank rows (V) across the perpendicular axis
        let p00, p10, p11, p01;
        if (along === "z") {
          p00 = [cx + a0, y, cz + l0];
          p10 = [cx + a0, y, cz + l1];
          p11 = [cx + a1, y, cz + l1];
          p01 = [cx + a1, y, cz + l0];
        } else {
          p00 = [cx + l0, y, cz + a1];
          p10 = [cx + l1, y, cz + a1];
          p11 = [cx + l1, y, cz + a0];
          p01 = [cx + l0, y, cz + a0];
        }

        // CCW winding for +Y upward normal: (p00, p10, p11) and (p00, p11, p01)
        const tris = [
          [p00, u0, vv0], [p10, u1, vv0], [p11, u1, vv1],
          [p00, u0, vv0], [p11, u1, vv1], [p01, u0, vv1]
        ];
        for (let k = 0; k < tris.length; k++) {
          const [p, tu, tv] = tris[k];
          b.pos.push(p[0], p[1], p[2]);
          b.norm.push(0, 1, 0);
          b.uv.push(tu, tv);
        }
      }
    }

    const meshes = [];
    for (let i = 0; i < keys.length; i++) {
      const b = buckets[i];
      if (!b.pos.length) continue;
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute("normal", new T.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(b.uv, 2));
      const mat = new T.MeshLambertMaterial({
        color: o.color != null ? o.color : 0xd8d0c6,
        map: loadTexture(keys[i], o.renderer)
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.frustumCulled = false;
      scene.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }

  /**
   * Loads a tileable surface texture (wood, metal) with bottom watermark cropped out
   * and mirrored repeat wrapping.
   */
  function loadTiledTexture(key, fallbackHex, renderer, cropRatio) {
    if (tiledCache.has(key)) return tiledCache.get(key);

    // 1x1 placeholder avoids WebGL warnings before async image decode completes
    const ph = document.createElement("canvas");
    ph.width = 2; ph.height = 2;
    const phCtx = ph.getContext("2d");
    phCtx.fillStyle = fallbackHex || "#6b533d";
    phCtx.fillRect(0, 0, 2, 2);

    const tex = new T.CanvasTexture(ph);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.MirroredRepeatWrapping;
    tex.wrapT = T.MirroredRepeatWrapping;
    tiledCache.set(key, tex);

    const ratio = cropRatio != null ? cropRatio : 0.91;
    const applyImage = (img) => {
      const cropH = Math.max(1, Math.floor(img.height * ratio));
      const dstW = Math.min(1024, img.width);
      const dstH = Math.max(1, Math.round(cropH * (dstW / img.width)));
      const cv = document.createElement("canvas");
      cv.width = dstW;
      cv.height = dstH;
      cv.getContext("2d").drawImage(img, 0, 0, img.width, cropH, 0, 0, dstW, dstH);
      tex.image = cv;
      tex.wrapS = T.MirroredRepeatWrapping;
      tex.wrapT = T.MirroredRepeatWrapping;
      tex.colorSpace = T.SRGBColorSpace;
      if (renderer && renderer.capabilities) {
        tex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
      }
      tex.needsUpdate = true;
    };

    if (window.location.protocol === "file:") {
      ensureBundle().then((data) => {
        if (!data || !data[key]) return;
        const img = new Image();
        img.onload = () => applyImage(img);
        img.src = data[key];
      }).catch(() => {});
      return tex;
    }

    const img = new Image();
    img.onload = () => applyImage(img);
    img.src = `assets/${key}.jpg`;
    return tex;
  }

  function loadWoodTexture(key, renderer) {
    return loadTiledTexture(key || "wood_1", "#6b533d", renderer, 0.91);
  }

  function loadMetalTexture(key, renderer) {
    return loadTiledTexture(key || "metal_1", "#646362", renderer, 0.91);
  }

  function loadFabricTexture(key, renderer) {
    return loadTiledTexture(key || "fabric_1", "#dcd8ce", renderer, 1.0);
  }

  function loadSkinTexture(key, renderer) {
    return loadTiledTexture(key || "skin_1", "#dfc8b5", renderer, 0.91);
  }

  function loadClothTexture(key, renderer) {
    const fb = key === "santa_fur" ? "#e8e2d8" : "#8f2420";
    return loadTiledTexture(key || "santa_red", fb, renderer, 0.91);
  }

  function loadBrickTexture(key, renderer) {
    return loadTiledTexture(key || "fireplace_brick", "#8c4632", renderer, 0.91);
  }

  function loadStoneTexture(key, renderer) {
    return loadTiledTexture(key || "fireplace_stone", "#6b6a66", renderer, 0.91);
  }

  function loadCardboardTexture(renderer) {
    return loadTiledTexture("cardboard_box", "#c49a68", renderer, 0.91);
  }

  function loadBatteryTexture(renderer) {
    const key = "battery_tex";
    if (tiledCache.has(key)) return tiledCache.get(key);

    const ph = document.createElement("canvas");
    ph.width = 4; ph.height = 4;
    const phCtx = ph.getContext("2d");
    phCtx.fillStyle = "#323438";
    phCtx.fillRect(0, 0, 4, 4);

    const tex = new T.CanvasTexture(ph);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.ClampToEdgeWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    tiledCache.set(key, tex);

    const buildFromImage = (img) => {
      const iw = img.naturalWidth || img.width || 2000;
      const ih = img.naturalHeight || img.height || 1125;
      const sc = document.createElement("canvas");
      sc.width = iw;
      sc.height = ih;
      const sctx = sc.getContext("2d");
      sctx.drawImage(img, 0, 0, iw, ih);
      const sData = sctx.getImageData(0, 0, iw, ih).data;

      const W = 512, H = 512;
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const cx = cv.getContext("2d");
      const out = cx.createImageData(W, H);
      const d = out.data;

      const sampleQuad = (dx0, dw, qTL, qTR, qBR, qBL) => {
        for (let dy = 0; dy < H; dy++) {
          const tv = dy / (H - 1);
          const lx = qTL[0] + (qBL[0] - qTL[0]) * tv;
          const ly = qTL[1] + (qBL[1] - qTL[1]) * tv;
          const rx = qTR[0] + (qBR[0] - qTR[0]) * tv;
          const ry = qTR[1] + (qBR[1] - qTR[1]) * tv;
          for (let dx = 0; dx < dw; dx++) {
            const tu = dx / (dw - 1);
            const sx = Math.min(iw - 1, Math.max(0, Math.round((lx + (rx - lx) * tu) * (iw - 1))));
            const sy = Math.min(ih - 1, Math.max(0, Math.round((ly + (ry - ly) * tu) * (ih - 1))));
            const si = (sy * iw + sx) * 4;
            const di = (dy * W + (dx0 + dx)) * 4;
            d[di] = sData[si];
            d[di + 1] = sData[si + 1];
            d[di + 2] = sData[si + 2];
            d[di + 3] = 255;
          }
        }
      };

      // Front wide panel (atlas u: 0..0.5 -> x: 0..256)
      sampleQuad(0, 256, [0.461, 0.342], [0.593, 0.267], [0.593, 0.768], [0.461, 0.841]);
      // Side narrow panel with '+' & grip bars (atlas u: 0.5..0.78 -> x: 256..400)
      sampleQuad(256, 144, [0.403, 0.280], [0.451, 0.341], [0.451, 0.838], [0.403, 0.777]);

      // Top/bottom charcoal plate (x: 400..512, y: 0..256 -> uv.v: 0.5..1.0)
      const rng = makeRng(701);
      for (let dy = 0; dy < 256; dy++) {
        for (let dx = 400; dx < W; dx++) {
          const di = (dy * W + dx) * 4;
          const n = (rng() - 0.5) * 14;
          d[di] = Math.round(54 + n);
          d[di + 1] = Math.round(56 + n);
          d[di + 2] = Math.round(60 + n);
          d[di + 3] = 255;
        }
      }
      // Brushed silver hex terminals (x: 400..512, y: 256..512 -> uv.v: 0.0..0.5)
      for (let dy = 256; dy < H; dy++) {
        for (let dx = 400; dx < W; dx++) {
          const di = (dy * W + dx) * 4;
          const streak = (Math.sin(dx * 0.45) * 8) + (rng() - 0.5) * 16;
          d[di] = Math.min(255, Math.max(0, Math.round(196 + streak)));
          d[di + 1] = Math.min(255, Math.max(0, Math.round(198 + streak)));
          d[di + 2] = Math.min(255, Math.max(0, Math.round(202 + streak)));
          d[di + 3] = 255;
        }
      }

      cx.putImageData(out, 0, 0);
      tex.image = cv;
      tex.colorSpace = T.SRGBColorSpace;
      if (renderer && renderer.capabilities) {
        tex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
      }
      tex.needsUpdate = true;
    };

    const img = new Image();
    img.onload = () => buildFromImage(img);
    img.src = "assets/battery_tex.jpg";
    return tex;
  }

  function loadPaperNoteTexture(renderer) {
    const key = "paper_note";
    if (tiledCache.has(key)) return tiledCache.get(key);

    const ph = document.createElement("canvas");
    ph.width = 4; ph.height = 4;
    const phCtx = ph.getContext("2d");
    phCtx.fillStyle = "#e6dcc2";
    phCtx.fillRect(0, 0, 4, 4);

    const tex = new T.CanvasTexture(ph);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.ClampToEdgeWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    tiledCache.set(key, tex);

    const buildFromImage = (img) => {
      const iw = img.naturalWidth || img.width || 2000;
      const ih = img.naturalHeight || img.height || 1125;
      const sx = Math.floor(iw * 0.270);
      const sy = Math.floor(ih * 0.268);
      const sw = Math.floor(iw * 0.448);
      const sh = Math.floor(ih * 0.518);

      const W = 512, H = 384;
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const cx = cv.getContext("2d");
      cx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
      const imgData = cx.getImageData(0, 0, W, H);
      const px = imgData.data;

      // Flood-fill neutral grey studio background from image borders while keeping warm aged paper & ink intact
      const isBg = (i) => {
        const r = px[i], g = px[i + 1], b = px[i + 2];
        const lum = (r + g + b) / 3;
        return lum >= 148 && Math.abs(r - b) <= 10 && Math.max(r, g, b) - Math.min(r, g, b) <= 12;
      };
      const visited = new Uint8Array(W * H);
      const queue = new Int32Array(W * H);
      let head = 0, tail = 0;
      const push = (x, y) => {
        const p = y * W + x;
        if (visited[p] || !isBg(p * 4)) return;
        visited[p] = 1;
        queue[tail++] = p;
      };
      for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
      for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
      while (head < tail) {
        const p = queue[head++];
        px[p * 4 + 3] = 0;
        const x = p % W, y = (p / W) | 0;
        if (x > 0) push(x - 1, y);
        if (x + 1 < W) push(x + 1, y);
        if (y > 0) push(x, y - 1);
        if (y + 1 < H) push(x, y + 1);
      }
      // Trim 1px halo right along paper cutout border
      for (let p = 0; p < W * H; p++) {
        if (px[p * 4 + 3] > 0 && isBg(p * 4)) {
          const x = p % W, y = (p / W) | 0;
          if ((x > 0 && px[(p - 1) * 4 + 3] === 0) || (x + 1 < W && px[(p + 1) * 4 + 3] === 0) ||
              (y > 0 && px[(p - W) * 4 + 3] === 0) || (y + 1 < H && px[(p + W) * 4 + 3] === 0)) {
            px[p * 4 + 3] = 0;
          }
        }
      }

      cx.putImageData(imgData, 0, 0);
      tex.image = cv;
      tex.colorSpace = T.SRGBColorSpace;
      if (renderer && renderer.capabilities) {
        tex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
      }
      tex.needsUpdate = true;
    };

    const img = new Image();
    img.onload = () => buildFromImage(img);
    img.src = "assets/paper_note.jpg";
    return tex;
  }

  function createBatteryModel(renderer) {
    const tex = loadBatteryTexture(renderer);
    const mat = new T.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      roughness: 0.48,
      metalness: 0.25,
      flatShading: true
    });
    const g = new T.Group();
    const bodyGeo = new T.BoxGeometry(0.105, 0.165, 0.064);
    const uvAttr = bodyGeo.attributes.uv;
    // BoxGeometry faces order in Three.js: 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z(front), 5:-Z(back)
    const faceRanges = [
      [0.51, 0.01, 0.77, 0.99],
      [0.51, 0.01, 0.77, 0.99],
      [0.80, 0.54, 0.98, 0.96],
      [0.80, 0.54, 0.98, 0.96],
      [0.01, 0.01, 0.49, 0.99],
      [0.01, 0.01, 0.49, 0.99]
    ];
    for (let f = 0; f < 6; f++) {
      const fr = faceRanges[f];
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uvAttr.setXY(i, fr[0] + uvAttr.getX(i) * (fr[2] - fr[0]), fr[1] + uvAttr.getY(i) * (fr[3] - fr[1]));
      }
    }
    uvAttr.needsUpdate = true;
    const body = new T.Mesh(bodyGeo, mat);
    body.position.y = 0.0825;
    g.add(body);

    const termGeo = new T.CylinderGeometry(0.012, 0.013, 0.018, 6);
    const tUv = termGeo.attributes.uv;
    for (let i = 0; i < tUv.count; i++) {
      tUv.setXY(i, 0.82 + tUv.getX(i) * 0.14, 0.06 + tUv.getY(i) * 0.38);
    }
    tUv.needsUpdate = true;
    for (const tx of [-0.024, 0.024]) {
      const tMesh = new T.Mesh(termGeo, mat);
      tMesh.position.set(tx, 0.174, 0);
      g.add(tMesh);
    }
    return g;
  }

  function loadMatchboxTexture(renderer) {
    const key = "matchbox_1";
    if (tiledCache.has(key)) return tiledCache.get(key);

    const ph = document.createElement("canvas");
    ph.width = 4; ph.height = 4;
    const phCtx = ph.getContext("2d");
    phCtx.fillStyle = "#b84742";
    phCtx.fillRect(0, 0, 4, 4);

    const tex = new T.CanvasTexture(ph);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.ClampToEdgeWrapping;
    tex.wrapT = T.ClampToEdgeWrapping;
    tiledCache.set(key, tex);

    const buildFromImage = (img) => {
      // Sample the clean red textured cardboard sleeve inside the 360x360 matchbox photo (no white bg)
      const cv = document.createElement("canvas");
      cv.width = 256;
      cv.height = 256;
      const cx = cv.getContext("2d");
      const sx = Math.floor(img.width * 0.30);
      const sy = Math.floor(img.height * 0.32);
      const sw = Math.floor(img.width * 0.16);
      const sh = Math.floor(img.height * 0.16);
      cx.drawImage(img, sx, sy, sw, sh, 0, 0, 256, 256);
      // Cream paper trim stripes along top & bottom edges matching the matchbox cover
      cx.fillStyle = "rgba(226, 216, 194, 0.9)";
      cx.fillRect(0, 10, 256, 8);
      cx.fillRect(0, 238, 256, 8);
      tex.image = cv;
      tex.colorSpace = T.SRGBColorSpace;
      if (renderer && renderer.capabilities) {
        tex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
      }
      tex.needsUpdate = true;
    };

    if (window.location.protocol === "file:") {
      ensureBundle().then((data) => {
        if (!data || !data[key]) return;
        const img = new Image();
        img.onload = () => buildFromImage(img);
        img.src = data[key];
      }).catch(() => {});
      return tex;
    }

    const img = new Image();
    img.onload = () => buildFromImage(img);
    img.src = "assets/matchbox_1.jpg";
    return tex;
  }

  /**
   * Generates triplanar UVs on UV-less GLB meshes and applies any tiled texture.
   */
  function applyTriplanarTexture(root, isTargetMesh, opts) {
    const o = opts || {};
    const scale = o.scale || 3.0;
    const tex = o.map || loadTiledTexture(o.key || "skin_1", o.fallbackHex, o.renderer, 0.91);
    root.traverse((obj) => {
      if (!obj.isMesh || (isTargetMesh && !isTargetMesh(obj))) return;
      const geo = obj.geometry;
      if (geo && !geo.userData.triplanarUvScale && geo.attributes && geo.attributes.position) {
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const pos = geo.attributes.position;
        const norm = geo.attributes.normal;
        const uvArr = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          const nx = Math.abs(norm.getX(i)), ny = Math.abs(norm.getY(i)), nz = Math.abs(norm.getZ(i));
          let u, v;
          if (nx >= ny && nx >= nz) { u = z * scale; v = y * scale; }
          else if (ny >= axMax(nx, nz)) { u = x * scale; v = z * scale; }
          else { u = x * scale; v = y * scale; }
          uvArr[i * 2] = u;
          uvArr[i * 2 + 1] = v;
        }
        geo.setAttribute("uv", new T.BufferAttribute(uvArr, 2));
        geo.userData.triplanarUvScale = scale;
      }
      if (obj.material) {
        obj.material = obj.material.clone();
        obj.material.map = tex;
        if (o.vertexColors != null) obj.material.vertexColors = o.vertexColors;
        if (o.color != null) obj.material.color.setHex(o.color);
        if (o.roughness != null) obj.material.roughness = o.roughness;
        if (o.metalness != null) obj.material.metalness = o.metalness;
        obj.material.needsUpdate = true;
      }
    });
  }

  function applyTriplanarSkin(root, isSkinMesh, opts) {
    const o = opts || {};
    applyTriplanarTexture(root, isSkinMesh, {
      map: loadSkinTexture(o.key || "skin_1", o.renderer),
      scale: o.scale || 3.0
    });
  }

  function applySantaCloth(root, renderer) {
    applyTriplanarTexture(
      root,
      (obj) => /EvilBody_(Torso|Leg_)|Santa(Left|Right)Sleeve_Evil|SantaHat_Evil/.test(obj.name),
      {
        map: loadClothTexture("santa_red", renderer),
        scale: 1.9,
        vertexColors: false,
        color: 0xeae4de,
        roughness: 0.86,
        metalness: 0.04
      }
    );
    applyTriplanarTexture(
      root,
      (obj) => /EvilBody_Fur|Santa(Left|Right)Cuff_Evil|SantaHatBrim_Evil|SantaPom_Evil/.test(obj.name),
      {
        map: loadClothTexture("santa_fur", renderer),
        scale: 2.3,
        vertexColors: false,
        color: 0xf4efe8,
        roughness: 0.90,
        metalness: 0.02
      }
    );
  }
  function applySantaSockCloth(root, renderer) {
    const redMat = createClothMaterial("santa_red", { color: 0xeae4de, renderer });
    const furMat = createClothMaterial("santa_fur", { color: 0xf4efe8, renderer });
    root.traverse((obj) => {
      if (!obj.isMesh || !/^Room2_Sock_[123]$/.test(obj.name)) return;
      const src = obj.geometry;
      if (!src || !src.attributes || !src.attributes.position) return;
      const geo = src.index ? src.toNonIndexed() : src.clone();
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const pos = geo.attributes.position;
      const norm = geo.attributes.normal;
      const redPos = [], redNorm = [], redUv = [];
      const furPos = [], furNorm = [], furUv = [];
      for (let i = 0; i < pos.count; i += 3) {
        let minY = Infinity, maxY = -Infinity, maxX = 0;
        for (let k = 0; k < 3; k++) {
          const x = Math.abs(pos.getX(i + k));
          const y = pos.getY(i + k);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (x > maxX) maxX = x;
        }
        const isFur = minY >= -0.1005 && maxY <= 0.0005 && maxX > 0.02;
        const sc = isFur ? 4.8 : 3.8;
        const dstPos = isFur ? furPos : redPos;
        const dstNorm = isFur ? furNorm : redNorm;
        const dstUv = isFur ? furUv : redUv;
        for (let k = 0; k < 3; k++) {
          const idx = i + k;
          const x = pos.getX(idx), y = pos.getY(idx), z = pos.getZ(idx);
          const nx = norm.getX(idx), ny = norm.getY(idx), nz = norm.getZ(idx);
          const anx = Math.abs(nx), any = Math.abs(ny), anz = Math.abs(nz);
          let u, v;
          if (anx >= any && anx >= anz) { u = z * sc; v = y * sc; }
          else if (any >= axMax(anx, anz)) { u = x * sc; v = z * sc; }
          else { u = x * sc; v = y * sc; }
          dstPos.push(x, y, z);
          dstNorm.push(nx, ny, nz);
          dstUv.push(u, v);
        }
      }
      const redVerts = redPos.length / 3;
      const furVerts = furPos.length / 3;
      geo.setAttribute("position", new T.Float32BufferAttribute(redPos.concat(furPos), 3));
      geo.setAttribute("normal", new T.Float32BufferAttribute(redNorm.concat(furNorm), 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(redUv.concat(furUv), 2));
      geo.clearGroups();
      if (redVerts > 0) geo.addGroup(0, redVerts, 0);
      if (furVerts > 0) geo.addGroup(redVerts, furVerts, 1);
      obj.geometry = geo;
      obj.material = [redMat, furMat];
    });
  }

  function applyStairShelfTextures(root, renderer) {
    const woodTex = loadWoodTexture("wood_1", renderer);
    const cardboardTex = loadCardboardTexture(renderer);
    const fabricTex = loadFabricTexture("fabric_1", renderer);
    applyTriplanarTexture(root, (o) => o.name === "Room2_Stair_Shelf", {
      map: woodTex, scale: 1.5, vertexColors: false, color: 0xa4886c
    });
    applyTriplanarTexture(root, (o) => o.name === "Room2_Stair_Shelf_Box", {
      map: cardboardTex, scale: 2.2, vertexColors: false, color: 0xe6ddd0
    });
    applyTriplanarTexture(root, (o) => o.name === "Room2_Stair_Shelf_Books", {
      map: fabricTex, scale: 3.0, vertexColors: false, color: 0x866d56
    });
    applyTriplanarTexture(root, (o) => o.name === "Room2_Stair_Shelf_Pot", {
      map: fabricTex, scale: 3.5, vertexColors: false, color: 0xb26a46
    });
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name === "Room2_Stair_Shelf") {
        o.material = new T.MeshLambertMaterial({ color: 0xa4886c, map: woodTex });
      } else if (o.name === "Room2_Stair_Shelf_Studs") {
        o.material = createMetalMaterial({ color: 0x3b3e45, roughness: 0.52, metalness: 0.62, renderer });
      } else if (o.name === "Room2_Stair_Shelf_Box") {
        o.material = new T.MeshLambertMaterial({ color: 0xe6ddd0, map: cardboardTex });
      } else if (o.name === "Room2_Stair_Shelf_Books") {
        o.material = new T.MeshLambertMaterial({ color: 0x866d56, map: fabricTex });
      } else if (o.name === "Room2_Stair_Shelf_Pot") {
        o.material = new T.MeshLambertMaterial({ color: 0xb26a46, map: fabricTex });
      }
    });
  }

  function loadBurlapTexture(renderer) {
    const key = "burlap_tunic";
    if (tiledCache.has(key)) return tiledCache.get(key);
    const sz = 256;
    const cv = document.createElement("canvas");
    cv.width = sz; cv.height = sz;
    const cx = cv.getContext("2d");
    const imgData = cx.createImageData(sz, sz);
    const d = imgData.data;
    const rng = makeRng(519);
    for (let y = 0; y < sz; y++) {
      const yCell = (y >> 2) & 1;
      for (let x = 0; x < sz; x++) {
        const xCell = (x >> 2) & 1;
        const warp = Math.sin((x % 4) * Math.PI * 0.25);
        const weft = Math.sin((y % 4) * Math.PI * 0.25);
        const over = (xCell ^ yCell) ? warp : weft;
        const blotch = Math.sin(x * 0.045) * Math.cos(y * 0.055) * 10;
        const grain = (rng() - 0.5) * 22;
        const lum = Math.min(255, Math.max(150, Math.round(218 + over * 26 + blotch + grain)));
        const di = (y * sz + x) * 4;
        d[di] = lum;
        d[di + 1] = Math.round(lum * 0.97);
        d[di + 2] = Math.round(lum * 0.91);
        d[di + 3] = 255;
      }
    }
    cx.putImageData(imgData, 0, 0);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    if (renderer && renderer.capabilities) {
      tex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
    }
    tex.needsUpdate = true;
    tiledCache.set(key, tex);
    return tex;
  }

  function applyBatteryAndNotesTextures(root, renderer) {
    const batTex = loadBatteryTexture(renderer);
    const noteTex = loadPaperNoteTexture(renderer);
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name === "Room2_Battery") {
        if (o.geometry && o.geometry.attributes && o.geometry.attributes.uv && !o.geometry.userData.batUvFixed) {
          const uv = o.geometry.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
          uv.needsUpdate = true;
          o.geometry.userData.batUvFixed = true;
        }
        o.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          map: batTex,
          roughness: 0.46,
          metalness: 0.25,
          flatShading: true
        });
      } else if (o.name === "Room2_Code_Paper" || o.name === "Room2_Cage1_Note") {
        o.material = new T.MeshLambertMaterial({
          color: 0xf4efe6,
          map: noteTex,
          side: T.DoubleSide,
          alphaTest: 0.45
        });
      }
    });
  }

  function loadDeerFurTexture(renderer) {
    const key = "deer_fur_lim";
    if (tiledCache.has(key)) return tiledCache.get(key);
    const sz = 256;
    const cv = document.createElement("canvas");
    cv.width = sz; cv.height = sz;
    const cx = cv.getContext("2d");
    cx.fillStyle = "#e4dcd2";
    cx.fillRect(0, 0, sz, sz);
    const rng = makeRng(829);
    // Subtle downward fur tufts / grain
    for (let i = 0; i < 650; i++) {
      const x = rng() * sz, y = rng() * sz;
      const len = 8 + rng() * 14;
      const v = Math.round(188 + (rng() - 0.5) * 44);
      cx.strokeStyle = `rgb(${v}, ${Math.round(v * 0.96)}, ${Math.round(v * 0.91)})`;
      cx.lineWidth = 1.4 + rng() * 1.4;
      cx.beginPath();
      cx.moveTo(x, y);
      cx.lineTo(x + (rng() - 0.5) * 3.5, y + len);
      cx.stroke();
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    if (renderer && renderer.capabilities) {
      tex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
    }
    tex.needsUpdate = true;
    tiledCache.set(key, tex);
    return tex;
  }

  function applyCageReindeerBoys(root, renderer) {
    const burlapTex = loadBurlapTexture(renderer);
    const deerFurTex = loadDeerFurTexture(renderer);
    applyTriplanarTexture(root, (o) => /^Room2_Cage[12]_Boy_Tunic$/.test(o.name) || o.name === "Room2_Cage3_Deer_Poncho", {
      map: burlapTex, scale: 3.6, vertexColors: true, color: 0xffffff
    });
    applyTriplanarTexture(root, (o) => /^Room2_Cage2_Boy_(Arm|Leg)_[LR]$/.test(o.name) || /^Room2_Cage3_Deer_(Body|Leg_FL|Leg_FR|Leg_BL|Leg_BR)$/.test(o.name), {
      map: deerFurTex, scale: 3.0, vertexColors: true, color: 0xffffff
    });
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (/^Room2_Cage[12]_Boy_Tunic$/.test(o.name) || o.name === "Room2_Cage3_Deer_Poncho") {
        o.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          map: burlapTex,
          vertexColors: true,
          roughness: 0.92,
          metalness: 0.02,
          flatShading: true
        });
      } else if (/^Room2_Cage2_Boy_(Arm|Leg)_[LR]$/.test(o.name) || /^Room2_Cage3_Deer_(Body|Leg_FL|Leg_FR|Leg_BL|Leg_BR)$/.test(o.name)) {
        o.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          map: deerFurTex,
          vertexColors: true,
          roughness: 0.86,
          metalness: 0.04,
          flatShading: true
        });
      } else if (/^Room2_Cage[12]_Boy_Skin$/.test(o.name) || /^Room2_Cage1_Boy_(Arm|Leg)_[LR]$/.test(o.name)) {
        o.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.76,
          metalness: 0.02,
          flatShading: true
        });
      } else if (/^Room2_Cage[12]_Boy_(Hair|Antlers)$/.test(o.name) || /^Room2_Cage3_Deer_(Hair|Antlers)$/.test(o.name)) {
        o.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.85,
          metalness: 0.02,
          flatShading: true
        });
      } else if (/^Room2_Cage[12]_Boy_Face$/.test(o.name) || o.name === "Room2_Cage3_Deer_Face") {
        o.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.42,
          metalness: 0.06,
          flatShading: true
        });
      }
    });
  }
  function createCageWalker(root, cfg) {
    const parts = [];
    const limbs = {};
    root.traverse((o) => {
      if (!o.isMesh || !o.name.startsWith(cfg.prefix)) return;
      parts.push(o);
      const suffix = o.name.slice(cfg.prefix.length);
      limbs[suffix] = o;
    });
    if (!parts.length) return null;

    const actorRoot = new T.Group();
    actorRoot.position.set(cfg.cx, 0, cfg.cz);
    root.add(actorRoot);

    const bodyPivot = new T.Group();
    actorRoot.add(bodyPivot);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.position.x -= cfg.cx;
      p.position.z -= cfg.cz;
      bodyPivot.add(p);
    }

    let walkT = 0;
    let stridePhase = cfg.phase0 || 0;
    let prevX = cfg.cx + Math.cos(cfg.phase0 || 0) * cfg.rx;
    let prevZ = cfg.cz + Math.sin(cfg.phase0 || 0) * cfg.rz;
    let yaw = Math.atan2(-(Math.cos(cfg.phase0 || 0) * cfg.rz), -Math.sin(cfg.phase0 || 0) * cfg.rx);
    actorRoot.position.set(prevX, 0, prevZ);
    actorRoot.rotation.y = yaw;

    return function update(dt) {
      const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      walkT += stepDt;
      const ang = (cfg.phase0 || 0) + walkT * cfg.angSpeed;
      const nx = cfg.cx + Math.cos(ang) * cfg.rx;
      const nz = cfg.cz + Math.sin(ang) * cfg.rz;
      const vx = nx - prevX;
      const vz = nz - prevZ;
      const dist = Math.hypot(vx, vz);
      prevX = nx;
      prevZ = nz;

      actorRoot.position.set(nx, 0, nz);
      if (dist > 1e-5) {
        const targetYaw = Math.atan2(-vz, vx);
        let diff = targetYaw - yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        yaw += diff * Math.min(1, stepDt * 8.0);
        actorRoot.rotation.y = yaw;
      }

      const speed = dist / stepDt;
      stridePhase += speed * cfg.strideScale * stepDt;
      if (cfg.quadruped) {
        if (limbs.Leg_FL) limbs.Leg_FL.rotation.z = Math.sin(stridePhase) * 0.36;
        if (limbs.Leg_FR) limbs.Leg_FR.rotation.z = Math.sin(stridePhase + Math.PI) * 0.36;
        if (limbs.Leg_BL) limbs.Leg_BL.rotation.z = Math.sin(stridePhase + Math.PI * 0.85) * 0.34;
        if (limbs.Leg_BR) limbs.Leg_BR.rotation.z = Math.sin(stridePhase - Math.PI * 0.15) * 0.34;
      } else {
        const legSwing = Math.sin(stridePhase) * 0.34;
        const armSwing = Math.sin(stridePhase) * 0.28;
        if (limbs.Leg_L) limbs.Leg_L.rotation.z = legSwing;
        if (limbs.Leg_R) limbs.Leg_R.rotation.z = -legSwing;
        if (limbs.Arm_L) limbs.Arm_L.rotation.z = -armSwing;
        if (limbs.Arm_R) limbs.Arm_R.rotation.z = armSwing;
      }

      bodyPivot.position.y = Math.abs(Math.sin(stridePhase)) * cfg.bobAmp;
      bodyPivot.rotation.x = Math.sin(stridePhase) * cfg.swayAmp;
      bodyPivot.rotation.z = (cfg.leanZ || 0) + Math.cos(stridePhase * 2.0) * 0.016;
    };
  }

  function createCage3DeerAnimator(root) {
    const updaters = [
      createCageWalker(root, {
        prefix: "Room2_Cage1_Boy_", cx: -6.05, cz: -5.55,
        rx: 0.34, rz: 0.48, angSpeed: 0.54, strideScale: 9.0,
        phase0: 0.4, quadruped: false, bobAmp: 0.015, swayAmp: 0.022
      }),
      createCageWalker(root, {
        prefix: "Room2_Cage2_Boy_", cx: -6.05, cz: -8.75,
        rx: 0.35, rz: 0.50, angSpeed: 0.62, strideScale: 8.6,
        phase0: 2.3, quadruped: false, bobAmp: 0.020, swayAmp: 0.025, leanZ: -0.03
      }),
      createCageWalker(root, {
        prefix: "Room2_Cage3_Deer_", cx: -6.08, cz: -11.95,
        rx: 0.36, rz: 0.50, angSpeed: 0.65, strideScale: 8.2,
        phase0: 4.1, quadruped: true, bobAmp: 0.018, swayAmp: 0.025
      })
    ].filter(Boolean);
    if (!updaters.length) return null;
    return function updateAllCages(dt) {
      for (let i = 0; i < updaters.length; i++) updaters[i](dt);
    };
  }
  function axMax(a, b) { return a > b ? a : b; }

  /**
   * BoxGeometry with world-proportioned UVs oriented along each face's longest axis.
   */
  function makeWoodBoxGeo(w, h, d, opts) {
    const o = opts || {};
    const tileU = o.tileU || 1.35;
    const tileV = o.tileV || 0.85;
    const offU = o.offU || 0;
    const offV = o.offV || 0;
    const geo = new T.BoxGeometry(w, h, d);
    const uvAttr = geo.attributes.uv;
    const faceDims = [
      [d, h], [d, h],
      [w, d], [w, d],
      [w, h], [w, h]
    ];
    for (let f = 0; f < 6; f++) {
      const fw = faceDims[f][0], fh = faceDims[f][1];
      const rotate = fh > fw;
      const su = (rotate ? fh : fw) / tileU;
      const sv = (rotate ? fw : fh) / tileV;
      for (let v = 0; v < 4; v++) {
        const idx = f * 4 + v;
        const bu = uvAttr.getX(idx);
        const bv = uvAttr.getY(idx);
        const nu = (rotate ? bv : bu) * su + offU + f * 0.17;
        const nv = (rotate ? bu : bv) * sv + offV + f * 0.11;
        uvAttr.setXY(idx, nu, nv);
      }
    }
    uvAttr.needsUpdate = true;
    return geo;
  }

  function createWoodMaterial(key, opts) {
    const o = opts || {};
    return new T.MeshLambertMaterial({
      color: o.color != null ? o.color : 0xffffff,
      map: loadWoodTexture(key || "wood_1", o.renderer),
      vertexColors: !!o.vertexColors
    });
  }

  function createMetalMaterial(opts) {
    const o = opts || {};
    const params = {
      color: o.color != null ? o.color : 0xffffff,
      map: loadMetalTexture(o.key || "metal_1", o.renderer),
      roughness: o.roughness != null ? o.roughness : 0.62,
      metalness: o.metalness != null ? o.metalness : 0.50,
      vertexColors: !!o.vertexColors,
      flatShading: true
    };
    if (o.emissive != null) {
      params.emissive = o.emissive;
      params.emissiveIntensity = o.emissiveIntensity != null ? o.emissiveIntensity : 0.5;
    }
    return new T.MeshStandardMaterial(params);
  }

  function createFabricMaterial(opts) {
    const o = opts || {};
    return new T.MeshLambertMaterial({
      color: o.color != null ? o.color : 0xffffff,
      map: loadFabricTexture(o.key || "fabric_1", o.renderer),
      vertexColors: !!o.vertexColors
    });
  }

  function createClothMaterial(key, opts) {
    const o = opts || {};
    return new T.MeshLambertMaterial({
      color: o.color != null ? o.color : 0xffffff,
      map: loadClothTexture(key || "santa_red", o.renderer)
    });
  }

  function loadTableRefWoodTexture(renderer) {
    const key = "table_ref_wood";
    if (tiledCache.has(key)) return tiledCache.get(key);

    const ph = document.createElement("canvas");
    ph.width = 4; ph.height = 4;
    const phCtx = ph.getContext("2d");
    phCtx.fillStyle = "#966d4a";
    phCtx.fillRect(0, 0, 4, 4);

    const tex = new T.CanvasTexture(ph);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tiledCache.set(key, tex);

    const buildFromImage = (img) => {
      const iw = img.naturalWidth || img.width || 1068;
      const ih = img.naturalHeight || img.height || 312;
      const cv = document.createElement("canvas");
      cv.width = 256;
      cv.height = 256;
      const cx = cv.getContext("2d");
      // Sample warm carved wood from unpainted wooden deer (left) & warm wood deer/stock
      const sx = Math.floor(iw * 0.048);
      const sy = Math.floor(ih * 0.420);
      const sw = Math.max(16, Math.floor(iw * 0.055));
      const sh = Math.max(16, Math.floor(ih * 0.160));
      // Mirror-tile 2x2 so seams vanish cleanly across triplanar faces
      cx.save();
      cx.drawImage(img, sx, sy, sw, sh, 0, 0, 128, 128);
      cx.translate(256, 0); cx.scale(-1, 1);
      cx.drawImage(img, sx, sy, sw, sh, 0, 0, 128, 128);
      cx.restore();
      cx.save();
      cx.translate(0, 256); cx.scale(1, -1);
      cx.drawImage(img, sx, sy, sw, sh, 0, 0, 128, 128);
      cx.translate(256, 0); cx.scale(-1, 1);
      cx.drawImage(img, sx, sy, sw, sh, 0, 0, 128, 128);
      cx.restore();

      // Add subtle warm carved wood grain streaks & brightness normalize
      const rng = makeRng(411);
      cx.globalAlpha = 0.22;
      for (let i = 0; i < 90; i++) {
        const y = rng() * 256;
        cx.fillStyle = i % 2 ? "#c79a6b" : "#5a3b20";
        cx.fillRect(0, y, 256, 1.5 + rng() * 2.5);
      }
      cx.globalAlpha = 1.0;

      tex.image = cv;
      tex.colorSpace = T.SRGBColorSpace;
      if (renderer && renderer.capabilities) {
        tex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
      }
      tex.needsUpdate = true;
    };

    const img = new Image();
    img.onload = () => buildFromImage(img);
    img.src = "assets/table_props_ref.jpg";
    return tex;
  }

  function loadPotionBottleTextures(renderer) {
    const key = "potion_bottle_tex";
    if (tiledCache.has(key)) return tiledCache.get(key);

    const W = 512, H = 512;
    const diffCv = document.createElement("canvas");
    diffCv.width = W; diffCv.height = H;
    const emCv = document.createElement("canvas");
    emCv.width = W; emCv.height = H;

    const paintBottle = (refImg) => {
      const dx = diffCv.getContext("2d");
      const ex = emCv.getContext("2d");

      // Emissive default black
      ex.fillStyle = "#000000";
      ex.fillRect(0, 0, W, H);

      // 1. Cork stopper top band (v: 0.86..1.00 -> canvasY: 0..72)
      dx.fillStyle = "#966944";
      dx.fillRect(0, 0, W, 72);
      const rng = makeRng(619);
      for (let i = 0; i < 180; i++) {
        dx.fillStyle = i % 2 ? "#734d2e" : "#b5855c";
        dx.fillRect(rng() * W, rng() * 72, 3 + rng() * 5, 2 + rng() * 4);
      }

      // 2. Frosted glass neck (v: 0.71..0.86 -> canvasY: 72..149)
      const nGrad = dx.createLinearGradient(0, 72, 0, 149);
      nGrad.addColorStop(0, "#d4e0de");
      nGrad.addColorStop(0.5, "#aab8b6");
      nGrad.addColorStop(1, "#dbe6e2");
      dx.fillStyle = nGrad;
      dx.fillRect(0, 72, W, 77);
      ex.fillStyle = "#261a08";
      ex.fillRect(0, 130, W, 19);

      // 3. Glowing golden amber belly (v: 0.00..0.71 -> canvasY: 149..512)
      const gGrad = dx.createLinearGradient(0, 149, 0, 512);
      gGrad.addColorStop(0.0, "#c8963e");
      gGrad.addColorStop(0.18, "#f0b43a");
      gGrad.addColorStop(0.52, "#ffe170");
      gGrad.addColorStop(0.85, "#e69a24");
      gGrad.addColorStop(1.0, "#9c6216");
      dx.fillStyle = gGrad;
      dx.fillRect(0, 149, W, 363);

      // If reference image is loaded, blend real molten amber highlights from the potion bottle
      if (refImg) {
        const iw = refImg.naturalWidth || refImg.width || 1068;
        const ih = refImg.naturalHeight || refImg.height || 312;
        dx.save();
        dx.globalAlpha = 0.48;
        dx.drawImage(refImg, iw * 0.722, ih * 0.48, iw * 0.048, ih * 0.28, 0, 190, W, 280);
        dx.restore();
      }

      // Emissive golden bloom gradient on liquid belly
      const egGrad = ex.createLinearGradient(0, 165, 0, 505);
      egGrad.addColorStop(0.0, "#3a2204");
      egGrad.addColorStop(0.22, "#d88a18");
      egGrad.addColorStop(0.55, "#ffd24d");
      egGrad.addColorStop(0.88, "#d48414");
      egGrad.addColorStop(1.0, "#5c3408");
      ex.fillStyle = egGrad;
      ex.fillRect(0, 165, W, 340);

      // 4. Crisp Deer Head & Branching Antler Logo on BOTH front (u=0.25 -> x=128) & back (u=0.75 -> x=384)
      const drawAntlerCrest = (ctx, cx, cy, sc, strokeCol, fillCol) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        ctx.strokeStyle = strokeCol;
        ctx.fillStyle = fillCol;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Deer head shield + ears
        ctx.beginPath();
        ctx.moveTo(0, 32);
        ctx.lineTo(-14, 10);
        ctx.lineTo(-18, -6);
        ctx.lineTo(-32, -16);
        ctx.lineTo(-14, -18);
        ctx.lineTo(0, -22);
        ctx.lineTo(14, -18);
        ctx.lineTo(32, -16);
        ctx.lineTo(18, -6);
        ctx.lineTo(14, 10);
        ctx.closePath();
        ctx.fill();

        // Symmetric branching antlers
        for (const sx of [-1, 1]) {
          ctx.lineWidth = 4.6;
          ctx.beginPath();
          ctx.moveTo(sx * 9, -18);
          ctx.quadraticCurveTo(sx * 24, -34, sx * 30, -64);
          ctx.stroke();

          ctx.lineWidth = 3.4;
          // Brow tine
          ctx.beginPath();
          ctx.moveTo(sx * 16, -28);
          ctx.lineTo(sx * 6, -42);
          ctx.stroke();
          // Mid inward tine
          ctx.beginPath();
          ctx.moveTo(sx * 24, -42);
          ctx.lineTo(sx * 13, -55);
          ctx.stroke();
          // Upper outer fork
          ctx.beginPath();
          ctx.moveTo(sx * 27, -50);
          ctx.lineTo(sx * 40, -60);
          ctx.stroke();
          // Crown tip fork
          ctx.beginPath();
          ctx.moveTo(sx * 29, -56);
          ctx.lineTo(sx * 22, -68);
          ctx.stroke();
        }
        ctx.restore();
      };

      for (const lx of [128, 384]) {
        drawAntlerCrest(dx, lx, 345, 1.32, "#4a2208", "#57290a");
        // Keep antler silhouette dark on emissive map so it stands out sharply against the golden glow
        drawAntlerCrest(ex, lx, 345, 1.32, "#1c0b02", "#1c0b02");
      }
    };

    paintBottle(null);
    const map = new T.CanvasTexture(diffCv);
    map.flipY = false;
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = T.RepeatWrapping;
    map.wrapT = T.ClampToEdgeWrapping;
    const emissiveMap = new T.CanvasTexture(emCv);
    emissiveMap.flipY = false;
    emissiveMap.colorSpace = T.SRGBColorSpace;
    emissiveMap.wrapS = T.RepeatWrapping;
    emissiveMap.wrapT = T.ClampToEdgeWrapping;
    if (renderer && renderer.capabilities) {
      const aniso = Math.min(2, renderer.capabilities.getMaxAnisotropy());
      map.anisotropy = aniso;
      emissiveMap.anisotropy = aniso;
    }

    const pack = { map, emissiveMap };
    tiledCache.set(key, pack);

    const img = new Image();
    img.onload = () => {
      paintBottle(img);
      map.needsUpdate = true;
      emissiveMap.needsUpdate = true;
    };
    img.src = "assets/table_props_ref.jpg";
    return pack;
  }

  function createGoldenBloomTexture() {
    const sz = 256;
    const cv = document.createElement("canvas");
    cv.width = sz; cv.height = sz;
    const cx = cv.getContext("2d");
    const gr = cx.createRadialGradient(sz * 0.5, sz * 0.5, 4, sz * 0.5, sz * 0.5, sz * 0.5);
    gr.addColorStop(0.0, "rgba(255, 232, 130, 0.92)");
    gr.addColorStop(0.28, "rgba(255, 190, 68, 0.48)");
    gr.addColorStop(0.62, "rgba(255, 158, 32, 0.14)");
    gr.addColorStop(1.0, "rgba(255, 140, 20, 0.0)");
    cx.fillStyle = gr;
    cx.fillRect(0, 0, sz, sz);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function loadGunHandleTextures(renderer) {
    const key = "gun_handle_ref_tex";
    if (tiledCache.has(key)) return tiledCache.get(key);

    const phWood = document.createElement("canvas");
    phWood.width = 4; phWood.height = 4;
    const pwc = phWood.getContext("2d"); pwc.fillStyle = "#5c3b28"; pwc.fillRect(0, 0, 4, 4);
    const woodMap = new T.CanvasTexture(phWood);
    woodMap.colorSpace = T.SRGBColorSpace;
    woodMap.wrapS = T.RepeatWrapping;
    woodMap.wrapT = T.RepeatWrapping;

    const phMet = document.createElement("canvas");
    phMet.width = 4; phMet.height = 4;
    const pmc = phMet.getContext("2d"); pmc.fillStyle = "#5a5d62"; pmc.fillRect(0, 0, 4, 4);
    const metalMap = new T.CanvasTexture(phMet);
    metalMap.colorSpace = T.SRGBColorSpace;
    metalMap.wrapS = T.RepeatWrapping;
    metalMap.wrapT = T.RepeatWrapping;

    const pack = { woodMap, metalMap };
    tiledCache.set(key, pack);

    const buildMirrorTile = (img, rx, ry, rw, rh, outTex, grainTint) => {
      const iw = img.naturalWidth || img.width || 236;
      const ih = img.naturalHeight || img.height || 277;
      const sx = Math.floor(iw * rx), sy = Math.floor(ih * ry);
      const sw = Math.max(8, Math.floor(iw * rw)), sh = Math.max(8, Math.floor(ih * rh));
      const cv = document.createElement("canvas");
      cv.width = 256; cv.height = 256;
      const cx = cv.getContext("2d");
      cx.save(); cx.drawImage(img, sx, sy, sw, sh, 0, 0, 128, 128);
      cx.translate(256, 0); cx.scale(-1, 1); cx.drawImage(img, sx, sy, sw, sh, 0, 0, 128, 128); cx.restore();
      cx.save(); cx.translate(0, 256); cx.scale(1, -1); cx.drawImage(img, sx, sy, sw, sh, 0, 0, 128, 128);
      cx.translate(256, 0); cx.scale(-1, 1); cx.drawImage(img, sx, sy, sw, sh, 0, 0, 128, 128); cx.restore();
      if (grainTint) {
        const rng = makeRng(319);
        cx.globalAlpha = 0.16;
        for (let i = 0; i < 65; i++) {
          cx.fillStyle = i % 2 ? grainTint[0] : grainTint[1];
          cx.fillRect(0, rng() * 256, 256, 1.5 + rng() * 2.0);
        }
        cx.globalAlpha = 1.0;
      }
      outTex.image = cv;
      outTex.colorSpace = T.SRGBColorSpace;
      if (renderer && renderer.capabilities) {
        outTex.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
      }
      outTex.needsUpdate = true;
    };

    const img = new Image();
    img.onload = () => {
      // Sample rich grained walnut wood from pistol grip & gunmetal receiver from gun_handle_ref.png
      buildMirrorTile(img, 0.28, 0.56, 0.18, 0.24, woodMap, ["#8c5f42", "#3a2315"]);
      buildMirrorTile(img, 0.68, 0.31, 0.16, 0.16, metalMap, ["#8e9296", "#444649"]);
    };
    img.src = "assets/gun_handle_ref.png";
    return pack;
  }

  function applyTableAndLogTextures(root, renderer, opts) {
    const o = opts || {};
    const refWoodTex = loadTableRefWoodTexture(renderer);
    const potPack = loadPotionBottleTextures(renderer);
    const gunPack = loadGunHandleTextures(renderer);

    applyTriplanarTexture(root, (obj) => obj.name === "Room2_Table_Deer_Toy", {
      map: refWoodTex, scale: 4.5, vertexColors: false, color: 0xe6ddd0
    });
    applyTriplanarTexture(root, (obj) => obj.name === "Room2_Wood_Log", {
      map: refWoodTex, scale: 3.2, vertexColors: false, color: 0xd8c8b6
    });
    applyTriplanarTexture(root, (obj) => obj.name === "Room2_Table_Gun_Handle_Wood", {
      map: gunPack.woodMap, scale: 4.2, vertexColors: false, color: 0xe8ddd2
    });
    applyTriplanarTexture(root, (obj) => obj.name === "Room2_Table_Gun_Handle_Metal", {
      map: gunPack.metalMap, scale: 4.0, vertexColors: false, color: 0xdcdfe3
    });
    applyTriplanarTexture(root, (obj) => /^Room2_Table_(Syringe_Metal|Workbench_Metal)$/.test(obj.name), {
      map: loadMetalTexture("metal_1", renderer), scale: 3.2, vertexColors: true, color: 0xffffff
    });

    let potWorldPos = null;
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.name === "Room2_Table_Deer_Toy") {
        obj.material = new T.MeshStandardMaterial({
          color: 0xe6ddd0,
          map: refWoodTex,
          roughness: 0.74,
          metalness: 0.04,
          flatShading: true
        });
      } else if (obj.name === "Room2_Wood_Log") {
        obj.material = new T.MeshStandardMaterial({
          color: 0xd8c8b6,
          map: refWoodTex,
          roughness: 0.84,
          metalness: 0.02,
          flatShading: true
        });
      } else if (obj.name === "Room2_Table_Gun_Handle_Wood") {
        obj.material = new T.MeshStandardMaterial({
          color: 0xe8ddd2,
          map: gunPack.woodMap,
          roughness: 0.70,
          metalness: 0.04,
          flatShading: true
        });
      } else if (obj.name === "Room2_Table_Gun_Handle_Metal") {
        obj.material = new T.MeshStandardMaterial({
          color: 0xdcdfe3,
          map: gunPack.metalMap,
          roughness: 0.42,
          metalness: 0.66,
          flatShading: true
        });
      } else if (obj.name === "Room2_Table_Potion_Bottle") {
        obj.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          map: potPack.map,
          emissive: 0xffae2e,
          emissiveMap: potPack.emissiveMap,
          emissiveIntensity: 0.85,
          roughness: 0.24,
          metalness: 0.08,
          flatShading: true
        });
        potWorldPos = obj.position.clone();
      } else if (/^Room2_Table_(Syringe_Metal|Workbench_Metal)$/.test(obj.name)) {
        obj.material = createMetalMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.46,
          metalness: 0.65,
          renderer
        });
      } else if (obj.name === "Room2_Table_Syringe_Glass") {
        obj.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.22,
          metalness: 0.12,
          flatShading: true
        });
      } else if (/^Room2_Table_(Workbench_Wood|Boxes_And_Gifts)$/.test(obj.name)) {
        obj.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.78,
          metalness: 0.04,
          flatShading: true
        });
      }
    });

    // Soft warm glow lighting + additive halo around the Room 2 antler potion bottle
    if (potWorldPos && !root.userData.potionBloomAdded) {
      root.userData.potionBloomAdded = true;
      const topInt = o.topIntensity != null ? o.topIntensity : 1.55;
      const underInt = o.underIntensity != null ? o.underIntensity : 0.90;
      const topLight = new T.PointLight(0xffb844, topInt, 3.4, 1.45);
      topLight.position.set(potWorldPos.x, potWorldPos.y + 0.42, potWorldPos.z);
      root.add(topLight);

      const underLight = new T.PointLight(0xffaa38, underInt, 2.3, 1.55);
      underLight.position.set(0.68, 0.56, -7.45);
      root.add(underLight);

      const bloomSprite = new T.Sprite(new T.SpriteMaterial({
        map: createGoldenBloomTexture(),
        color: 0xffd278,
        transparent: true,
        opacity: 0.42,
        blending: T.AdditiveBlending,
        depthWrite: false
      }));
      bloomSprite.position.set(potWorldPos.x, potWorldPos.y + 0.16, potWorldPos.z);
      bloomSprite.scale.set(0.56, 0.56, 1.0);
      root.add(bloomSprite);
    }
  }

  function setupGunHandleGroup(root) {
    let woodM = null, metalM = null;
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name === "Room2_Table_Gun_Handle_Wood") woodM = o;
      else if (o.name === "Room2_Table_Gun_Handle_Metal") metalM = o;
    });
    if (!woodM && !metalM) return null;
    const ref = woodM || metalM;
    const grp = new T.Group();
    grp.name = "Room2_Table_Gun_Handle_Group";
    grp.position.copy(ref.position);
    grp.rotation.copy(ref.rotation);
    root.add(grp);
    const meshes = [];
    for (const m of [woodM, metalM]) {
      if (!m) continue;
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
      grp.add(m);
      meshes.push(m);
    }
    return { group: grp, meshes };
  }

  function createPlankDoor(scene, renderer, opts) {
    const o = opts || {};
    const root = new T.Group();
    root.name = o.name || "Room2_Balcony_Door3";
    root.position.set(o.x || 0, o.y || 0, o.z || 0);
    root.rotation.y = o.yaw || 0;

    const woodTint = (hex) => {
      const c = new T.Color(hex);
      c.r = Math.min(1.0, Math.max(0.45, c.r / 0.42));
      c.g = Math.min(1.0, Math.max(0.45, c.g / 0.32));
      c.b = Math.min(1.0, Math.max(0.45, c.b / 0.23));
      return c;
    };
    const metalTint = (hex) => {
      const c = new T.Color(hex);
      c.r = Math.min(1.0, Math.max(0.42, c.r / 0.40));
      c.g = Math.min(1.0, Math.max(0.42, c.g / 0.39));
      c.b = Math.min(1.0, Math.max(0.42, c.b / 0.39));
      return c;
    };

    const matCache = new Map();
    const getWoodMat = (hex, key) => {
      const k = (key || "wood_1") + ":" + hex;
      if (!matCache.has(k)) {
        matCache.set(k, createWoodMaterial(key || "wood_1", { color: woodTint(hex), renderer }));
      }
      return matCache.get(k);
    };
    const getMetalMat = (hex, roughness, metalness) => {
      const k = "M:" + hex + ":" + roughness + ":" + metalness;
      if (!matCache.has(k)) {
        matCache.set(k, createMetalMaterial({ color: metalTint(hex), roughness, metalness, renderer }));
      }
      return matCache.get(k);
    };
    const addWood = (parent, hex, key, w, h, d, x, y, z, rx, ry, rz) => {
      const geo = makeWoodBoxGeo(w, h, d, {
        offU: ((x || 0) * 0.37 + (z || 0) * 0.23) % 1,
        offV: ((y || 0) * 0.41 + (x || 0) * 0.17) % 1
      });
      const m = new T.Mesh(geo, getWoodMat(hex, key));
      m.position.set(x || 0, y || 0, z || 0);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      parent.add(m);
      return m;
    };
    const addBoxM = (parent, mat, w, h, d, x, y, z) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };

    // Room-1-identical doorframe casing (deepened slightly to wrap cleanly through the wall thickness)
    addWood(root, 0x4a3527, "wood_1", 0.12, 2.34, 0.28, -0.66, 1.17, -0.04);
    addWood(root, 0x4a3527, "wood_1", 0.12, 2.34, 0.28, 0.66, 1.17, -0.04);
    addWood(root, 0x4a3527, "wood_1", 1.46, 0.15, 0.29, 0.0, 2.29, -0.035);
    addWood(root, 0x32241b, "wood_2", 0.055, 2.42, 0.235, -0.745, 1.21, 0.08);
    addWood(root, 0x32241b, "wood_2", 0.055, 2.42, 0.235, 0.745, 1.21, 0.08);
    addWood(root, 0x32241b, "wood_2", 1.55, 0.06, 0.26, 0.0, 2.385, 0.085);
    addWood(root, 0x36271e, "wood_2", 1.18, 0.05, 0.26, 0.0, 0.018, -0.035);

    // Hinged plank door leaf (pivoted on left edge, swings outward toward -Z local)
    const doorGroup = new T.Group();
    doorGroup.position.set(-0.554, 0, 0.075);
    const plankCols = [0x6f573f, 0x755c43, 0x6a523b, 0x71583f, 0x6b533c];
    const pW = 0.204, pGap = 0.022, pH = 2.14, bottom = 0.03;
    const iron = getMetalMat(0x241f1c, 0.55, 0.6);
    const ironL = getMetalMat(0x4a3c32, 0.6, 0.5);
    for (let i = 0; i < 5; i++) {
      const cx = pW * 0.5 + i * (pW + pGap);
      addWood(doorGroup, plankCols[i], "wood_2", pW, pH, 0.052, cx, bottom + pH * 0.5, 0);
    }
    [0.42, 1.72].forEach((y) => {
      addWood(doorGroup, 0x5e4835, "wood_1", 1.04, 0.115, 0.04, 0.554, y, 0.043);
      addWood(doorGroup, 0x4c3a2b, "wood_1", 1.04, 0.115, 0.035, 0.554, y, -0.043);
    });
    addWood(doorGroup, 0x604a36, "wood_1", 0.115, 1.52, 0.042, 0.556, 1.065, 0.044, 0, 0, -0.632);
    addWood(doorGroup, 0x4c3a2b, "wood_1", 0.10, 1.50, 0.03, 0.556, 1.065, -0.042, 0, 0, -0.632);

    const sphGeo = new T.SphereGeometry(0.013, 6, 4);
    [0.42, 1.72].forEach((y) => {
      addBoxM(doorGroup, iron, 0.43, 0.052, 0.022, 0.21, y, 0.069);
      addBoxM(doorGroup, iron, 0.045, 0.095, 0.026, 0.022, y, 0.07);
      [0.10, 0.22, 0.35].forEach((x) => {
        const riv = new T.Mesh(sphGeo, ironL);
        riv.position.set(x, y, 0.083);
        riv.scale.set(1, 1, 0.55);
        doorGroup.add(riv);
      });
      const barrel = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.11, 6), iron);
      barrel.position.set(0.0, y, 0.03);
      doorGroup.add(barrel);
    });

    const lockY = 1.03, lockX = 0.995;
    addBoxM(doorGroup, iron, 0.115, 0.30, 0.024, lockX, lockY, 0.072);
    addBoxM(doorGroup, getMetalMat(0x342c27, 0.5, 0.6), 0.20, 0.045, 0.035, 0.90, lockY + 0.075, 0.086);
    addBoxM(doorGroup, iron, 0.06, 0.045, 0.03, 1.075, lockY + 0.075, 0.082);
    const ring = new T.Mesh(new T.TorusGeometry(0.048, 0.011, 6, 10), ironL);
    ring.position.set(0.955, lockY - 0.035, 0.092);
    doorGroup.add(ring);
    addBoxM(doorGroup, ironL, 0.05, 0.022, 0.025, 0.955, lockY + 0.018, 0.09);

    const keyMat = new T.MeshLambertMaterial({ color: 0x080706 });
    const keyCircle = new T.Mesh(new T.CylinderGeometry(0.020, 0.020, 0.016, 8), keyMat);
    keyCircle.position.set(lockX, lockY - 0.055, 0.089);
    keyCircle.rotation.x = Math.PI / 2;
    doorGroup.add(keyCircle);
    addBoxM(doorGroup, keyMat, 0.022, 0.055, 0.016, lockX, lockY - 0.088, 0.089);

    const kRivGeo = new T.SphereGeometry(0.011, 6, 4);
    [[-0.04, 0.12], [0.04, 0.12], [-0.04, -0.12], [0.04, -0.12]].forEach(([dx, dy]) => {
      const kr = new T.Mesh(kRivGeo, ironL);
      kr.position.set(lockX + dx, lockY + dy, 0.086);
      kr.scale.set(1, 1, 0.5);
      doorGroup.add(kr);
    });

    const hitTarget = new T.Mesh(
      new T.BoxGeometry(1.12, 2.16, 0.16),
      new T.MeshBasicMaterial({ visible: false })
    );
    hitTarget.position.set(0.554, 1.10, 0.02);
    hitTarget.userData.interactType = o.interactType || "door3";
    doorGroup.add(hitTarget);

    root.add(doorGroup);
    scene.add(root);
    return { root, doorGroup, hitTarget, openAngle: 1.62 };
  }

  function applyCage3CarrotsStyle(root) {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.name === "Room2_Cage3_Carrots_Body") {
        obj.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.68,
          metalness: 0.02,
          flatShading: true
        });
      } else if (obj.name === "Room2_Cage3_Carrots_Leaves") {
        obj.material = new T.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.76,
          metalness: 0.02,
          flatShading: true,
          side: T.DoubleSide
        });
      }
    });
  }

  /**
   * Configures materials, boulder soft contact shadows, and Scene 1's exact
   * 3D snowy pine tree model instanced across the valley slopes (no 2D trees).
   */
  function populateViewFromDoor(renderer, vRoot, roadCenterFn, pineProtoRoot, sleighProtoRoot) {
    if (!vRoot) return null;
    vRoot.position.set(0, 0, 0.42);
    const matValley = new T.MeshStandardMaterial({ color: 0xeef3fa, roughness: 0.90, metalness: 0.02, flatShading: true, side: T.DoubleSide });
    const matRoad = new T.MeshStandardMaterial({ color: 0xc2cbd6, roughness: 0.93, metalness: 0.02, flatShading: true, side: T.DoubleSide });
    const matRock = new T.MeshStandardMaterial({ color: 0x5c626a, roughness: 0.90, metalness: 0.04, flatShading: true, side: T.DoubleSide });
    const texLoader = new T.TextureLoader();
    const loadCabTex = (url) => {
      const t = texLoader.load(url);
      t.colorSpace = T.SRGBColorSpace;
      t.wrapS = t.wrapT = T.RepeatWrapping;
      return t;
    };
    const matCabPlank = new T.MeshStandardMaterial({ color: 0xc8905c, map: loadCabTex("assets/upstairs_furniture_wood.jpg"), roughness: 0.80, metalness: 0.02, flatShading: true });
    const matCabTimber = new T.MeshStandardMaterial({ color: 0x8d623e, map: loadCabTex("assets/wood_2.jpg"), roughness: 0.84, metalness: 0.02, flatShading: true });
    const matCabStone = new T.MeshStandardMaterial({ color: 0xdad4ca, map: loadCabTex("assets/fireplace_stone.jpg"), roughness: 0.90, metalness: 0.04, flatShading: true });
    const matCabBrick = new T.MeshStandardMaterial({ color: 0xded4ca, map: loadCabTex("assets/fireplace_brick.jpg"), roughness: 0.88, metalness: 0.04, flatShading: true });
    const matCabGarland = new T.MeshStandardMaterial({ color: 0x1e4a24, roughness: 0.86, flatShading: true });
    const matCabSnow = new T.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.90, metalness: 0.02, flatShading: true, side: T.DoubleSide });
    const matCabIce = new T.MeshStandardMaterial({ color: 0xd6e8f7, roughness: 0.28, metalness: 0.08, transparent: true, opacity: 0.86, flatShading: true });
    const matCabGlow = new T.MeshStandardMaterial({ color: 0xffd27d, emissive: 0xffb84d, emissiveIntensity: 1.55, roughness: 0.35, fog: false });
    let fallbackMtnTex = null;
    const rockObjects = new Map();
    let valleyObj = null;

    vRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = obj.name || "";
      const mName = obj.material && obj.material.name ? obj.material.name : "";
      if (n.startsWith("Cabin_")) {
        // Keep exact world alignment matching room3_preview.glb (undo vRoot.position.z = +0.42)
        obj.position.z -= 0.42;
        if (n.includes("Plank")) obj.material = matCabPlank;
        else if (n.includes("Timber")) obj.material = matCabTimber;
        else if (n.includes("Stone")) obj.material = matCabStone;
        else if (n.includes("Brick")) obj.material = matCabBrick;
        else if (n.includes("Garland")) obj.material = matCabGarland;
        else if (n.includes("Icicles")) obj.material = matCabIce;
        else if (n.includes("Glowing_Windows")) obj.material = matCabGlow;
        else obj.material = matCabSnow;
        obj.castShadow = !n.includes("Glowing_Windows") && !n.includes("Icicles");
        obj.receiveShadow = true;
      } else if (n.includes("Mountain_Range_2D")) {
        let mTex = obj.material && obj.material.map ? obj.material.map : null;
        if (!mTex) {
          if (!fallbackMtnTex) {
            fallbackMtnTex = texLoader.load("assets/mountain_range_2d.png");
            fallbackMtnTex.colorSpace = T.SRGBColorSpace;
          }
          mTex = fallbackMtnTex;
        }
        if (mTex) mTex.colorSpace = T.SRGBColorSpace;
        obj.material = new T.MeshBasicMaterial({ map: mTex, transparent: true, fog: false, side: T.DoubleSide });
        obj.castShadow = false;
        obj.receiveShadow = false;
      } else if (n.includes("Usable_Road") || mName.includes("Road_Snow")) {
        obj.material = matRoad;
        obj.castShadow = true;
        obj.receiveShadow = true;
      } else if (n.includes("Rock_") && !mName.includes("Snow_Facet")) {
        obj.material = matRock;
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (!rockObjects.has(n)) rockObjects.set(n, obj);
      } else {
        obj.material = matValley;
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (n.includes("Valley_Terrain")) valleyObj = obj;
      }
    });

    vRoot.updateMatrixWorld(true);
    if (!valleyObj) return;

    const downRay = new T.Raycaster();
    const downDir = new T.Vector3(0, -1, 0);
    const hitPt = new T.Vector3();
    const sampleTerrainY = (wx, wz) => {
      downRay.set(new T.Vector3(wx, 48.0, wz), downDir);
      const hits = downRay.intersectObject(valleyObj, true);
      return hits.length ? hits[0].point.y : null;
    };

    // Soft blue-grey contact shadow aprons under boulders
    if (rockObjects.size > 0) {
      const shCv = document.createElement("canvas");
      shCv.width = 64; shCv.height = 64;
      const sctx = shCv.getContext("2d");
      const gr = sctx.createRadialGradient(32, 32, 3, 32, 32, 32);
      gr.addColorStop(0.0, "rgba(38, 52, 76, 0.36)");
      gr.addColorStop(0.55, "rgba(44, 60, 86, 0.16)");
      gr.addColorStop(1.0, "rgba(44, 60, 86, 0.0)");
      sctx.fillStyle = gr;
      sctx.fillRect(0, 0, 64, 64);
      const shTex = new T.CanvasTexture(shCv);
      shTex.colorSpace = T.SRGBColorSpace;
      const shMat = new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false });
      const shGeo = new T.PlaneGeometry(1, 1);
      shGeo.rotateX(-Math.PI * 0.5);
      const rBox = new T.Box3(), rCtr = new T.Vector3(), rSz = new T.Vector3();
      rockObjects.forEach((ro) => {
        rBox.setFromObject(ro);
        rBox.getCenter(rCtr);
        rBox.getSize(rSz);
        const sx = rCtr.x - rSz.x * 0.32;
        const sz = rCtr.z - rSz.z * 0.12;
        const gy = sampleTerrainY(sx, sz);
        const py = gy !== null ? gy + 0.025 : (rBox.min.y + 0.06);
        hitPt.set(sx, py, sz);
        vRoot.worldToLocal(hitPt);
        const dec = new T.Mesh(shGeo, shMat);
        dec.position.copy(hitPt);
        dec.scale.set(rSz.x * 1.45, 1, rSz.z * 1.32);
        vRoot.add(dec);
      });
    }

    // Scene 1's exact 3D pine tree model instanced along left & right valley slopes (no 2D trees)
    const roadCx = typeof roadCenterFn === "function" ? roadCenterFn : () => -9.24;
    if (pineProtoRoot) {
      const seeded = (i, k) => {
        const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
        return n - Math.floor(n);
      };

      const treeSpots = [];
      let tIdx = 0;
      for (let z = 3.5; z <= 96.0; z += 4.8) {
        const rcx = roadCx(z);
        for (const side of [-1, 1]) {
          for (let layer = 0; layer < 2; layer++) {
            tIdx++;
            if (seeded(tIdx, 10) < 0.15) continue;
            const baseOff = layer === 0 ? 5.6 : 13.5;
            const spread = layer === 0 ? 6.5 : 16.0;
            const wx = rcx + side * (baseOff + seeded(tIdx, 1) * spread);
            const wz = z + (seeded(tIdx, 2) - 0.5) * 3.4;
            const gy = sampleTerrainY(wx, wz);
            if (gy === null) continue;
            hitPt.set(wx, gy - 0.14, wz);
            vRoot.worldToLocal(hitPt);
            treeSpots.push({
              x: hitPt.x, y: hitPt.y, z: hitPt.z,
              s: (layer === 0 ? 1.45 : 1.75) + seeded(tIdx, 3) * 1.05,
              yaw: seeded(tIdx, 4) * Math.PI * 2
            });
          }
        }
      }

      if (treeSpots.length > 0) {
        const dummy = new T.Object3D();
        pineProtoRoot.updateMatrixWorld(true);
        pineProtoRoot.traverse((part) => {
          if (!part.isMesh || !part.geometry) return;
          const pName = part.name || "";
          const hasVC = !!(part.geometry.attributes && part.geometry.attributes.color);
          const fallbackHex = pName.includes("Snow") ? 0xeaf1fa : (pName.includes("Trunk") ? 0x4b3322 : 0x24422c);
          const mat = new T.MeshStandardMaterial({
            color: hasVC ? 0xffffff : fallbackHex,
            vertexColors: hasVC,
            roughness: 0.90,
            metalness: 0.02,
            flatShading: true
          });
          const inst = new T.InstancedMesh(part.geometry, mat, treeSpots.length);
          inst.castShadow = !pName.includes("Snow");
          inst.receiveShadow = true;
          for (let i = 0; i < treeSpots.length; i++) {
            const sp = treeSpots[i];
            dummy.position.set(sp.x, sp.y, sp.z);
            dummy.rotation.set(0, sp.yaw, 0);
            dummy.scale.setScalar(sp.s);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          vRoot.add(inst);
        });
      }
    }

    // 3-Reindeer Sleigh built from Cage 3's exact deer model (placed outside on Usable_Road)
    let sleighCtrl = null;
    if (sleighProtoRoot) {
      const deerFurTex = loadDeerFurTexture(renderer);
      const burlapTex = loadBurlapTexture(renderer);
      applyTriplanarTexture(
        sleighProtoRoot,
        (o) => /^Deer\d+_(Body|Leg_FL|Leg_FR|Leg_BL|Leg_BR)$/.test(o.name),
        { map: deerFurTex, scale: 3.0, vertexColors: true, color: 0xffffff }
      );
      applyTriplanarTexture(
        sleighProtoRoot,
        (o) => /^Deer\d+_Poncho$/.test(o.name) || o.name === "Sleigh_Gift_Sack",
        { map: burlapTex, scale: 3.6, vertexColors: true, color: 0xffffff }
      );

      const interactMeshes = [];
      const deerTeams = [];
      for (let di = 1; di <= 3; di++) {
        deerTeams.push({ idx: di, fl: null, fr: null, bl: null, br: null, root: null });
      }

      sleighProtoRoot.traverse((o) => {
        if (o.name === "Sleigh_Deer_1") deerTeams[0].root = o;
        else if (o.name === "Sleigh_Deer_2") deerTeams[1].root = o;
        else if (o.name === "Sleigh_Deer_3") deerTeams[2].root = o;
        if (!o.isMesh || !o.geometry) return;
        const n = o.name || "";
        const hasVC = !!(o.geometry.attributes && o.geometry.attributes.color);
        if (/^Deer\d+_Poncho$/.test(n) || n === "Sleigh_Gift_Sack") {
          o.material = new T.MeshStandardMaterial({
            color: 0xffffff, map: burlapTex, vertexColors: hasVC,
            roughness: 0.92, metalness: 0.02, flatShading: true
          });
        } else if (/^Deer\d+_(Body|Leg_FL|Leg_FR|Leg_BL|Leg_BR)$/.test(n)) {
          o.material = new T.MeshStandardMaterial({
            color: 0xffffff, map: deerFurTex, vertexColors: hasVC,
            roughness: 0.86, metalness: 0.03, flatShading: true
          });
        } else if (n === "Sleigh_Red_Body") {
          o.material = new T.MeshStandardMaterial({
            color: hasVC ? 0xd9363c : 0xa8161c, vertexColors: hasVC,
            roughness: 0.42, metalness: 0.06, flatShading: true
          });
        } else if (n === "Sleigh_Gold_Trim") {
          o.material = new T.MeshStandardMaterial({
            color: hasVC ? 0xffe4a0 : 0xd6a63b, vertexColors: hasVC,
            roughness: 0.28, metalness: 0.80, flatShading: true
          });
        } else if (n === "Sleigh_Lantern_Glass") {
          o.material = new T.MeshStandardMaterial({
            color: 0xffeba8, emissive: 0xffb338, emissiveIntensity: 1.75,
            roughness: 0.25, metalness: 0.0, flatShading: true
          });
        } else if (/^Deer\d+_Bells$/.test(n)) {
          o.material = new T.MeshStandardMaterial({
            color: hasVC ? 0xffffff : 0xe5b842, emissive: 0x261600, vertexColors: hasVC,
            roughness: 0.24, metalness: 0.84, flatShading: true
          });
        } else if (/^Deer\d+_Red_Nose$/.test(n)) {
          o.material = new T.MeshStandardMaterial({
            color: hasVC ? 0xffffff : 0xe52424, emissive: 0x700a0a, emissiveIntensity: 0.55,
            vertexColors: hasVC, roughness: 0.34, metalness: 0.04, flatShading: true
          });
        } else if (n === "Sleigh_Bench_Seat") {
          o.material = new T.MeshStandardMaterial({
            color: hasVC ? 0xffffff : 0x6b432b, vertexColors: hasVC,
            roughness: 0.74, metalness: 0.04, flatShading: true
          });
        } else {
          o.material = new T.MeshStandardMaterial({
            color: hasVC ? 0xffffff : 0x7b563b, vertexColors: hasVC,
            roughness: 0.76, metalness: 0.05, flatShading: true
          });
        }
        o.castShadow = true;
        o.receiveShadow = true;

        const dm = n.match(/^Deer(\d+)_(Leg_FL|Leg_FR|Leg_BL|Leg_BR)$/);
        if (dm) {
          const team = deerTeams[parseInt(dm[1], 10) - 1];
          if (dm[2] === "Leg_FL") team.fl = o;
          else if (dm[2] === "Leg_FR") team.fr = o;
          else if (dm[2] === "Leg_BL") team.bl = o;
          else if (dm[2] === "Leg_BR") team.br = o;
        }
        if (/^Deer\d+_/.test(n)) {
          o.userData.interactType = "up_sleigh_deer";
          interactMeshes.push(o);
        } else if (/^Sleigh_/.test(n) && n !== "Sleigh_Leather_Reins") {
          o.userData.interactType = "up_sleigh";
          interactMeshes.push(o);
        }
      });

      // Soft snow contact shadow under sleigh & deer train
      const slShCv = document.createElement("canvas");
      slShCv.width = 64; slShCv.height = 64;
      const slCx = slShCv.getContext("2d");
      const slGr = slCx.createRadialGradient(32, 32, 4, 32, 32, 31);
      slGr.addColorStop(0.0, "rgba(30, 44, 68, 0.36)");
      slGr.addColorStop(0.65, "rgba(38, 54, 80, 0.16)");
      slGr.addColorStop(1.0, "rgba(38, 54, 80, 0.0)");
      slCx.fillStyle = slGr;
      slCx.fillRect(0, 0, 64, 64);
      const slShTex = new T.CanvasTexture(slShCv);
      slShTex.colorSpace = T.SRGBColorSpace;
      const slShDecal = new T.Mesh(
        new T.PlaneGeometry(6.8, 1.95).rotateX(-Math.PI * 0.5),
        new T.MeshBasicMaterial({ map: slShTex, transparent: true, depthWrite: false })
      );
      slShDecal.position.set(2.05, 0.018, 0);
      sleighProtoRoot.add(slShDecal);

      // 3 rescued kids seated together in the rear sleigh bench behind the driver (visible during escape)
      const kidsGroup = new T.Group();
      kidsGroup.visible = false;
      const coatCols = [0x2d6d8e, 0x9b3b44, 0x457d4b];
      const skinMat = new T.MeshStandardMaterial({ color: 0xe6bfa0, roughness: 0.80, flatShading: true });
      const hairMats = [
        new T.MeshStandardMaterial({ color: 0x3b2718, roughness: 0.86, flatShading: true }),
        new T.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.86, flatShading: true }),
        new T.MeshStandardMaterial({ color: 0x241914, roughness: 0.86, flatShading: true })
      ];
      for (let k = 0; k < 3; k++) {
        const kg = new T.Group();
        const coatMat = new T.MeshStandardMaterial({ color: coatCols[k], roughness: 0.85, flatShading: true });
        const torso = new T.Mesh(new T.BoxGeometry(0.18, 0.28, 0.19), coatMat);
        torso.position.set(0, 0.14, 0);
        kg.add(torso);
        const scarf = new T.Mesh(
          new T.CylinderGeometry(0.085, 0.095, 0.06, 7),
          new T.MeshStandardMaterial({ color: k === 1 ? 0xe5c158 : 0xd3443c, roughness: 0.88, flatShading: true })
        );
        scarf.position.set(0, 0.29, 0);
        kg.add(scarf);
        const head = new T.Mesh(new T.SphereGeometry(0.088, 8, 6), skinMat);
        head.position.set(0.01, 0.39, 0);
        kg.add(head);
        const hair = new T.Mesh(new T.SphereGeometry(0.094, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMats[k]);
        hair.position.set(0.00, 0.405, 0);
        kg.add(hair);
        kg.position.set(-1.49, 0.655, (k - 1) * 0.22);
        kidsGroup.add(kg);
      }
      sleighProtoRoot.add(kidsGroup);

      const parkZ = 1.65;
      const parkX = roadCx(parkZ);
      const parkY = sampleTerrainY(parkX, parkZ);
      const restY = parkY !== null ? parkY : 2.60;

      sleighProtoRoot.rotation.order = "YZX";
      const sleighWorldTmp = new T.Vector3();
      const setPose = (wx, wy, wz, dx, dz, pitch, roll) => {
        sleighWorldTmp.set(wx, wy, wz);
        vRoot.worldToLocal(sleighWorldTmp);
        sleighProtoRoot.position.copy(sleighWorldTmp);
        const ry = Math.atan2(-(dz === undefined ? 1 : dz), dx === undefined ? 0 : dx);
        sleighProtoRoot.rotation.set(roll || 0, ry, pitch || 0);
        sleighProtoRoot.updateMatrixWorld(true);
      };
      const resetPose = () => {
        setPose(parkX, restY, parkZ, 0, 1, 0, 0);
        kidsGroup.visible = false;
      };
      resetPose();
      vRoot.add(sleighProtoRoot);

      let walkPhase = 0;
      let idlePhase = 0;
      const animate = (dt, speed) => {
        const dSec = Math.min(Math.max(dt || 0, 0), 0.1);
        const moving = (speed || 0) > 0.2;
        if (moving) walkPhase += dSec * (2.6 + speed * 0.72);
        else idlePhase += dSec * 1.15;
        for (let i = 0; i < deerTeams.length; i++) {
          const d = deerTeams[i];
          if (moving) {
            const ph = walkPhase + i * 0.68;
            const sw = Math.sin(ph) * 0.52;
            const cw = Math.cos(ph) * 0.52;
            if (d.fl) d.fl.rotation.z = sw;
            if (d.br) d.br.rotation.z = -sw * 0.92;
            if (d.fr) d.fr.rotation.z = cw * 0.95;
            if (d.bl) d.bl.rotation.z = -cw * 0.90;
            if (d.root) d.root.position.y = Math.abs(Math.sin(ph)) * 0.065;
          } else {
            // Parked gently: legs stay planted steady on snow (no jitter/vibration), calm slow breath
            const iph = idlePhase + i * 1.1;
            if (d.fl) d.fl.rotation.z = 0;
            if (d.fr) d.fr.rotation.z = 0;
            if (d.bl) d.bl.rotation.z = 0;
            if (d.br) d.br.rotation.z = 0;
            if (d.root) d.root.position.y = Math.sin(iph) * 0.004;
          }
        }
      };

      sleighCtrl = {
        group: sleighProtoRoot,
        interactMeshes,
        deerTeams,
        setKidsVisible(v) { kidsGroup.visible = !!v; },
        setPose,
        resetPose,
        animate,
        parkPos: { x: parkX, y: restY, z: parkZ }
      };
    }

    return sleighCtrl;
  }

  return {
    WALL_KEYS,
    FLOOR_KEYS,
    WOOD_KEYS,
    METAL_KEYS,
    FABRIC_KEYS,
    SKIN_KEYS,
    CLOTH_KEYS,
    PROP_KEYS,
    loadTexture,
    loadWoodTexture,
    loadMetalTexture,
    loadFabricTexture,
    loadSkinTexture,
    loadClothTexture,
    loadBrickTexture,
    loadStoneTexture,
    loadCardboardTexture,
    loadBatteryTexture,
    loadPaperNoteTexture,
    loadMatchboxTexture,
    loadTableRefWoodTexture,
    loadPotionBottleTextures,
    loadGunHandleTextures,
    createBatteryModel,
    applyTriplanarTexture,
    applyTriplanarSkin,
    applySantaCloth,
    applySantaSockCloth,
    applyStairShelfTextures,
    applyBatteryAndNotesTextures,
    applyCageReindeerBoys,
    applyTableAndLogTextures,
    applyCage3CarrotsStyle,
    setupGunHandleGroup,
    createCage3DeerAnimator,
    makeWoodBoxGeo,
    createWoodMaterial,
    createMetalMaterial,
    createFabricMaterial,
    createClothMaterial,
    createWall,
    createFloor,
    createPlankDoor,
    populateViewFromDoor
  };
})();
