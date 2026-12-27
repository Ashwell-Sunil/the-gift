// Loads the Blender-authored GLB assets (hands, gift box, Santa, bat, bag, snowy Christmas town)
// and exposes the exact animation hooks expected by game.js.

window.GiftModels = (function () {
  const loader = new THREE.GLTFLoader();

  function base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }

  let bundleLoadedPromise = null;
  function ensureFileBundle() {
    if (window.GIFT_GLB_DATA) return Promise.resolve(window.GIFT_GLB_DATA);
    if (bundleLoadedPromise) return bundleLoadedPromise;
    bundleLoadedPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "assets/glb_bundle.js";
      s.onload = () => resolve(window.GIFT_GLB_DATA);
      s.onerror = () => reject(new Error("Could not load offline GLB bundle"));
      document.head.appendChild(s);
    });
    return bundleLoadedPromise;
  }

  function loadGLB(name) {
    if (window.location.protocol === "file:") {
      return ensureFileBundle().then((data) => {
        return new Promise((resolve, reject) => {
          const buf = base64ToArrayBuffer(data[name]);
          loader.parse(buf, "", resolve, reject);
        });
      });
    }
    return new Promise((resolve, reject) => {
      loader.load(`assets/${name}.glb`, resolve, undefined, reject);
    });
  }

  function loadTexture(name, fileName) {
    const texLoader = new THREE.TextureLoader();
    if (window.location.protocol === "file:") {
      return ensureFileBundle().then(() => {
        return new Promise((resolve, reject) => {
          const url = window.GIFT_TEX_DATA && window.GIFT_TEX_DATA[name];
          if (!url) return reject(new Error("Missing bundled texture: " + name));
          texLoader.load(url, (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            resolve(tex);
          }, undefined, reject);
        });
      });
    }
    return new Promise((resolve, reject) => {
      texLoader.load(`assets/${fileName}`, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        resolve(tex);
      }, undefined, reject);
    });
  }

  function addDenseForestCards(envGroup, tex1, tex2) {
    const cardGeo = new THREE.PlaneGeometry(5.6, 8.4);
    cardGeo.translate(0, 4.2, 0);

    const mat1 = new THREE.MeshLambertMaterial({
      map: tex1,
      alphaTest: 0.45,
      side: THREE.DoubleSide
    });
    const mat2 = new THREE.MeshLambertMaterial({
      map: tex2,
      alphaTest: 0.45,
      side: THREE.DoubleSide
    });

    const positions = [];
    function seeded(i, k) {
      const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
      return n - Math.floor(n);
    }

    // Dense 2D forest sheets flanking both sides from z=-86 all the way behind player to z=+118
    let idx = 0;
    for (let z = -84; z <= 118; z += 5.0) {
      for (const side of [-1, 1]) {
        for (let layer = 0; layer < 2; layer++) {
          idx++;
          const baseDist = layer === 0 ? 15.5 : 26.5;
          const x = side * (baseDist + seeded(idx, 1) * 18.0);
          const pz = z + (seeded(idx, 2) - 0.5) * 4.5;
          const distFromEdge = Math.max(0, Math.abs(x) - 4.2);
          const hillY = Math.min(5.8, distFromEdge * 0.21);
          const s = 0.85 + seeded(idx, 3) * 0.65;
          // Aim tree cards toward the road near player so they never look edge-on
          const yaw = Math.atan2(-x, 6.0 - pz) + (seeded(idx, 4) - 0.5) * 0.45;
          positions.push({ x, y: hillY - 0.2, z: pz, s, yaw, tint: 0.72 + seeded(idx, 5) * 0.28, useAlt: idx % 2 === 0 });
        }
      }
    }

    // Extra dense horizon treeline behind the lodge (z = -62..-82) & far behind road (-122)
    for (let x = -46; x <= 46; x += 4.2) {
      idx++;
      if (Math.abs(x) > 4.5) {
        positions.push({ x, y: Math.min(4.2, Math.abs(x) * 0.14), z: -64 - seeded(idx, 7) * 16, s: 1.0 + seeded(idx, 8) * 0.5, yaw: 0, tint: 0.7, useAlt: idx % 2 === 0 });
      }
      if (Math.abs(x) > 5.0) {
        positions.push({ x, y: Math.min(4.2, Math.abs(x) * 0.14), z: 112 + seeded(idx, 9) * 12, s: 1.0 + seeded(idx, 6) * 0.5, yaw: Math.PI, tint: 0.7, useAlt: idx % 2 === 1 });
      }
    }

    const list1 = positions.filter((p) => !p.useAlt);
    const list2 = positions.filter((p) => p.useAlt);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    [
      { list: list1, mat: mat1 },
      { list: list2, mat: mat2 }
    ].forEach(({ list, mat }) => {
      if (list.length === 0) return;
      const inst = new THREE.InstancedMesh(cardGeo, mat, list.length);
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        color.setRGB(p.tint, p.tint, p.tint * 1.04);
        inst.setColorAt(i, color);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      envGroup.add(inst);
    });
  }

  function setupShadows(root, cast = true, receive = true) {
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = cast;
        obj.receiveShadow = receive;
      }
    });
  }

  function createAll(scene) {
    // 1. Environment (loaded town.glb + dynamic scene lights for horror mood)
    const envGroup = new THREE.Group();
    scene.add(envGroup);

    const lampLights = [];
    const mainLamp = new THREE.PointLight(0xffcf82, 16, 22, 1.35);
    mainLamp.position.set(-2.57, 3.98, 1.5);
    mainLamp.castShadow = true;
    mainLamp.shadow.mapSize.set(1024, 1024);
    mainLamp.shadow.bias = -0.004;
    envGroup.add(mainLamp);
    lampLights.push(mainLamp);

    const townLamp1 = new THREE.PointLight(0xffcf82, 11, 24, 1.3);
    townLamp1.position.set(3.4, 4.5, -16.5);
    envGroup.add(townLamp1);
    lampLights.push(townLamp1);

    const rearLamp = new THREE.PointLight(0xffcf82, 10, 26, 1.3);
    rearLamp.position.set(2.6, 3.98, 18.0);
    envGroup.add(rearLamp);
    lampLights.push(rearLamp);

    const townGlow = new THREE.PointLight(0xffb85c, 18, 36, 1.2);
    townGlow.position.set(0.5, 6.5, -28);
    envGroup.add(townGlow);
    lampLights.push(townGlow);

    let bulbMat = null;
    let windowMat = null;
    let pineGreenObj = null;
    let pineSnowObj = null;

    const env = {
      group: envGroup,
      lampLights,
      bulbWarmMat: { emissiveIntensity: 1.95 },
      setLampScale(scale) {
        const bases = [16, 11, 10, 18];
        lampLights.forEach((l, idx) => {
          l.intensity = (bases[idx] || 11) * scale;
        });
        if (bulbMat) bulbMat.emissiveIntensity = 1.95 * scale;
        if (windowMat) windowMat.emissiveIntensity = 1.55 * Math.max(0.55, scale);
      },
      updateWindSway(time, windStrength) {
        const sway = Math.sin(time * (1.2 + windStrength * 2.5)) * (0.003 + windStrength * 0.014);
        if (pineGreenObj) pineGreenObj.rotation.z = sway;
        if (pineSnowObj) pineSnowObj.rotation.z = sway;
      }
    };

    // 2. First-Person Hands (hands.glb)
    const handsRoot = new THREE.Group();
    handsRoot.visible = false;
    const handRig = { left: null, right: null };

    function bindHandNodes(root) {
      function collectSide(prefix) {
        const armPivot = root.getObjectByName(`${prefix}ArmPivot`);
        const wrist = root.getObjectByName(`${prefix}Wrist`);
        const fingers = [];
        for (let i = 0; i < 4; i++) {
          fingers.push({
            baseJoint: root.getObjectByName(`${prefix}Finger${i}_Base`),
            midJoint: root.getObjectByName(`${prefix}Finger${i}_Mid`),
            tipJoint: root.getObjectByName(`${prefix}Finger${i}_Tip`)
          });
        }
        return {
          armPivot,
          wrist,
          fingers,
          thumbBase: root.getObjectByName(`${prefix}Thumb_Base`),
          thumbTip: root.getObjectByName(`${prefix}Thumb_Tip`),
          side: prefix === "Right" ? 1 : -1
        };
      }
      handRig.left = collectSide("Left");
      handRig.right = collectSide("Right");
    }

    function setHandCurl(h, baseCurl, phase) {
      if (!h || !h.fingers[0].baseJoint) return;
      for (let i = 0; i < h.fingers.length; i++) {
        const wave = Math.sin(phase - i * 0.62) * 0.34;
        const angle = Math.max(0.08, baseCurl + wave);
        // Negative rotation.x curls fingers (-Z) down toward palm (-Y) in Three.js
        h.fingers[i].baseJoint.rotation.x = -angle;
        h.fingers[i].midJoint.rotation.x = -angle * 1.1;
        h.fingers[i].tipJoint.rotation.x = -angle * 0.75;
      }
      if (h.thumbBase) h.thumbBase.rotation.x = -baseCurl * 0.35;
      if (h.thumbTip) h.thumbTip.rotation.x = -baseCurl * 0.4;
    }

    const hands = {
      root: handsRoot,
      animateInspect(t, elapsed) {
        handsRoot.visible = true;
        if (!handRig.left || !handRig.right) return;
        const raise = Math.sin(Math.min(1, t * 3.0) * (Math.PI / 2));
        const lowerOut = t > 0.82 ? (t - 0.82) / 0.18 : 0;
        const yBase = -0.25 + raise * 0.19 - lowerOut * 0.25;
        const zBase = -0.34 - raise * 0.03;

        [handRig.left, handRig.right].forEach((h) => {
          h.armPivot.position.set(h.side * 0.145, yBase, zBase);
          h.armPivot.rotation.set(0.95, -h.side * 0.18, 0);
          // Sweep from palms facing viewer (~pi) to backs/nails facing viewer (~0)
          h.wrist.rotation.z = h.side * (1.55 + Math.sin(elapsed * 2.2) * 1.5);
          h.wrist.rotation.x = Math.sin(elapsed * 1.5) * 0.12;
          setHandCurl(h, 0.4, elapsed * 4.5 + (h.side > 0 ? 0.8 : 0));
        });
      },
      animateIdle(elapsed, isMoving) {
        handsRoot.visible = true;
        if (!handRig.left || !handRig.right) return;
        const bob = isMoving ? Math.sin(elapsed * 8.5) * 0.014 : Math.sin(elapsed * 1.8) * 0.005;
        [handRig.left, handRig.right].forEach((h) => {
          h.armPivot.position.set(h.side * 0.23, -0.3 + bob, -0.34);
          h.armPivot.rotation.set(0.32, -h.side * 0.1, 0);
          h.wrist.rotation.set(0, 0, h.side * 0.25);
          setHandCurl(h, 0.32, elapsed * 1.2);
        });
      },
      animateReach(progress, mode) {
        handsRoot.visible = true;
        if (!handRig.left || !handRig.right) return;
        const reach = Math.sin(Math.min(1, progress) * Math.PI);
        [handRig.left, handRig.right].forEach((h) => {
          const spread = mode === "peel" ? reach * 0.12 : 0.02;
          h.armPivot.position.set(
            h.side * (0.14 + spread),
            -0.2 + reach * 0.06,
            -0.36 - reach * 0.14
          );
          h.armPivot.rotation.set(0.28 - reach * 0.34, -h.side * 0.12, 0);
          h.wrist.rotation.set(0, 0, h.side * (0.4 + reach * 0.3));
          setHandCurl(h, 0.62 - reach * 0.18, progress * 6);
        });
      },
      hide() {
        handsRoot.visible = false;
      }
    };

    // 3. Gift Box (gift_box.glb)
    const boxRoot = new THREE.Group();
    boxRoot.position.set(0, 0.06, 1.3);
    scene.add(boxRoot);

    const boxGlow = new THREE.PointLight(0xffcb6b, 0, 5, 1.5);
    boxGlow.position.set(0, 0.65, 0);
    boxRoot.add(boxGlow);

    let boxLid = null;
    let wrapTop = null;
    let wrapBow = null;
    const wrapFlaps = [];

    const giftBox = {
      group: boxRoot,
      setPeelProgress(t) {
        const clamped = Math.max(0, Math.min(1, t));
        const topFade = Math.max(0, 1 - clamped * 2.2);
        if (wrapBow) {
          wrapBow.scale.setScalar(Math.max(0.001, topFade));
          wrapBow.position.y = 0.642 + clamped * 0.25;
        }
        if (wrapTop) {
          wrapTop.scale.set(Math.max(0.001, topFade), 1, Math.max(0.001, topFade));
          wrapTop.visible = topFade > 0.05;
        }
        const peelAngle = clamped * 1.48;
        wrapFlaps.forEach((hinge) => {
          hinge.rotation.order = "YXZ";
          hinge.rotation.x = peelAngle;
        });
      },
      setLidOpenProgress(t) {
        const clamped = Math.max(0, Math.min(1, t));
        if (boxLid) {
          boxLid.position.y = 0.54 + Math.sin(clamped * Math.PI) * 0.38 - clamped * 0.48;
          boxLid.position.x = clamped * 0.72;
          boxLid.rotation.z = -clamped * 0.95;
        }
        boxGlow.intensity = Math.sin(clamped * Math.PI) * 6.5;
      },
      reset() {
        if (wrapBow) {
          wrapBow.scale.setScalar(1);
          wrapBow.position.y = 0.642;
        }
        if (wrapTop) {
          wrapTop.scale.set(1, 1, 1);
          wrapTop.visible = true;
        }
        wrapFlaps.forEach((hinge) => {
          hinge.rotation.order = "YXZ";
          hinge.rotation.x = 0;
        });
        if (boxLid) {
          boxLid.position.set(0, 0.54, 0);
          boxLid.rotation.set(0, 0, 0);
        }
        boxGlow.intensity = 0;
      }
    };

    // 4. Santa + Bag + Nailed Bat (santa.glb, bag.glb, bat.glb)
    const santaRoot = new THREE.Group();
    santaRoot.position.set(0, 0.06, -0.35);
    santaRoot.visible = false;
    scene.add(santaRoot);

    const santaRefs = {
      headGroup: new THREE.Group(),
      leftArm: new THREE.Group(),
      rightArm: new THREE.Group(),
      batGroup: new THREE.Group(),
      bagGroup: new THREE.Group(),
      friendlyNodes: [],
      evilNodes: [],
      evilGlowMaterials: []
    };

    const santa = {
      root: santaRoot,
      get headGroup() { return santaRefs.headGroup; },
      get leftArm() { return santaRefs.leftArm; },
      get rightArm() { return santaRefs.rightArm; },
      get batGroup() { return santaRefs.batGroup; },
      get bagGroup() { return santaRefs.bagGroup; },
      setEvilMode(isEvil) {
        santaRefs.friendlyNodes.forEach((n) => {
          if (n) n.visible = !isEvil;
        });
        santaRefs.evilNodes.forEach((n) => {
          if (n) n.visible = isEvil;
        });
      },
      setEvilFaceGlow(pulse) {
        santaRefs.evilGlowMaterials.forEach((mat) => {
          mat.emissiveIntensity = 2.4 + pulse * 1.25;
        });
      },
      setBagDropProgress(t) {
        const clamped = Math.max(0, Math.min(1, t));
        santaRefs.bagGroup.position.set(
          0.54 - clamped * 0.24,
          0.28 - clamped * 0.28,
          0.12 + clamped * 0.56
        );
        santaRefs.rightArm.rotation.x = -Math.sin(clamped * Math.PI) * 0.75;
        santaRefs.rightArm.rotation.z = 0.36 - Math.sin(clamped * Math.PI) * 0.32;
      },
      setBatDrawProgress(t) {
        const clamped = Math.max(0, Math.min(1, t));
        if (clamped < 0.35) {
          const reach = clamped / 0.35;
          santaRefs.rightArm.rotation.x = -reach * 0.85;
          santaRefs.rightArm.rotation.z = 0.36 - reach * 0.30;
          santaRefs.batGroup.visible = false;
        } else {
          const lift = (clamped - 0.35) / 0.65;
          santaRefs.batGroup.visible = true;
          santaRefs.rightArm.rotation.x = -0.85 + lift * 0.35;
          santaRefs.rightArm.rotation.z = 0.06 - lift * 0.28;
          santaRefs.batGroup.rotation.x = Math.PI * (0.55 - lift * 0.28);
        }
      },
      setApproachProgress(t) {
        const clamped = Math.max(0, Math.min(1, t));
        // Santa takes a measured step out of the darkness while drawing the bat.
        santaRoot.position.z = -0.35 + clamped * 0.92;
        santaRoot.position.x = Math.sin(clamped * Math.PI) * 0.12;
      },
      setSwingProgress(t) {
        santaRefs.batGroup.visible = true;
        if (t < 0.45) {
          const wind = t / 0.45;
          santaRefs.rightArm.rotation.x = -0.5 - wind * 0.9;
          santaRefs.rightArm.rotation.z = -0.22 - wind * 0.75;
          santaRefs.rightArm.rotation.y = -wind * 0.65;
          santaRoot.rotation.y = -wind * 0.28;
          santaRoot.position.z = -0.35 + wind * 0.55;
        } else {
          const strike = Math.min(1, (t - 0.45) / 0.3);
          const eased = 1 - Math.pow(1 - strike, 3);
          santaRefs.rightArm.rotation.x = -1.4 + eased * 0.35;
          santaRefs.rightArm.rotation.z = -0.97 + eased * 1.95;
          santaRefs.rightArm.rotation.y = -0.65 + eased * 1.65;
          santaRoot.rotation.y = -0.28 + eased * 0.55;
          santaRoot.position.z = 0.2 + eased * 0.68;
        }
      },
      reset() {
        santaRoot.visible = false;
        santaRoot.position.set(0, 0.06, -0.35);
        santaRoot.rotation.set(0, 0, 0);
        santaRefs.headGroup.rotation.set(0, 0, 0);
        santaRefs.leftArm.rotation.set(0, 0, -0.36);
        santaRefs.rightArm.rotation.set(0, 0, 0.36);
        santaRefs.batGroup.visible = false;
        santaRefs.batGroup.rotation.set(Math.PI * 0.45, 0, 0);
        santaRefs.bagGroup.position.set(0.54, 0.28, 0.12);
        this.setEvilMode(false);
      }
    };

    // Load all 6 Blender GLB models + 2D background tree images in parallel
    const readyPromise = Promise.all([
      loadGLB("town"),
      loadGLB("hands"),
      loadGLB("gift_box"),
      loadGLB("santa"),
      loadGLB("bag"),
      loadGLB("bat"),
      loadTexture("tree1", "tree_card_1.png"),
      loadTexture("tree2", "tree_card_2.png")
    ]).then(([townGltf, handsGltf, boxGltf, santaGltf, bagGltf, batGltf, treeTex1, treeTex2]) => {
      // Town
      const townScene = townGltf.scene;
      townScene.traverse((obj) => {
        if (!obj.isMesh) return;
        const name = obj.name || "";
        const isTerrain = name.includes("SnowTerrain") || name.includes("SnowyRoad");
        const isEmissive = name.includes("EmissiveBulbs") || name.includes("WindowsGlow");
        obj.castShadow = !isTerrain && !isEmissive;
        obj.receiveShadow = !isEmissive;
        if (name.includes("EmissiveBulbs")) bulbMat = obj.material;
        if (name.includes("WindowsGlow")) windowMat = obj.material;
        if (name.includes("TownPineGreen")) pineGreenObj = obj;
        if (name.includes("TownPineSnow")) pineSnowObj = obj;
      });
      envGroup.add(townScene);
      addDenseForestCards(envGroup, treeTex1, treeTex2);

      // Hands
      const handsScene = handsGltf.scene;
      setupShadows(handsScene, false, false);
      if (window.GiftRoomTextures) {
        window.GiftRoomTextures.applyTriplanarSkin(handsScene, null, { scale: 3.4 });
      }
      handsRoot.add(handsScene);
      bindHandNodes(handsScene);

      // Gift Box
      const boxScene = boxGltf.scene;
      setupShadows(boxScene, true, true);
      boxRoot.add(boxScene);
      boxLid = boxScene.getObjectByName("BoxLid");
      wrapTop = boxScene.getObjectByName("WrapTop");
      wrapBow = boxScene.getObjectByName("WrapBow");
      for (let i = 0; i < 4; i++) {
        const fl = boxScene.getObjectByName(`WrapFlap_${i}`);
        if (fl) wrapFlaps.push(fl);
      }

      // Santa + Bag + Bat
      const santaScene = santaGltf.scene;
      setupShadows(santaScene, true, true);
      if (window.GiftRoomTextures) {
        window.GiftRoomTextures.applyTriplanarSkin(
          santaScene,
          (obj) => /SantaSkull_|SantaNose_/.test(obj.name),
          { scale: 2.8 }
        );
        window.GiftRoomTextures.applySantaCloth(santaScene);
      }
      santaScene.traverse((obj) => {
        if (!obj.isMesh || !obj.name.includes("SantaEvilPupils")) return;
        obj.material = obj.material.clone();
        obj.material.emissive = new THREE.Color(0xff1717);
        obj.material.emissiveIntensity = 2.4;
        santaRefs.evilGlowMaterials.push(obj.material);
      });
      santaRoot.add(santaScene);

      santaRefs.headGroup = santaScene.getObjectByName("SantaHead") || santaRefs.headGroup;
      santaRefs.leftArm = santaScene.getObjectByName("SantaLeftArm") || santaRefs.leftArm;
      santaRefs.rightArm = santaScene.getObjectByName("SantaRightArm") || santaRefs.rightArm;

      santaRefs.friendlyNodes = [
        santaScene.getObjectByName("FriendlyBody"),
        santaScene.getObjectByName("SantaHead_Friendly"),
        santaScene.getObjectByName("SantaLeftArm_Friendly"),
        santaScene.getObjectByName("SantaRightArm_Friendly")
      ];
      santaRefs.evilNodes = [
        santaScene.getObjectByName("EvilBody"),
        santaScene.getObjectByName("SantaHead_Evil"),
        santaScene.getObjectByName("SantaLeftArm_Evil"),
        santaScene.getObjectByName("SantaRightArm_Evil")
      ];

      const bagScene = bagGltf.scene;
      setupShadows(bagScene, true, true);
      santaRefs.bagGroup = bagScene;
      santaRefs.bagGroup.position.set(0.54, 0.28, 0.12);
      santaRoot.add(santaRefs.bagGroup);

      const batScene = batGltf.scene;
      setupShadows(batScene, true, true);
      const batAnchor = santaScene.getObjectByName("SantaBatAnchor") || santaRefs.rightArm;
      santaRefs.batGroup = batScene;
      santaRefs.batGroup.position.set(0, -0.60, 0.08);
      santaRefs.batGroup.rotation.set(Math.PI * 0.45, 0, 0);
      santaRefs.batGroup.scale.setScalar(1.55);
      santaRefs.batGroup.visible = false;

      // Preserve the handmade low-poly bat, but make the nailed hardware and
      // old, dark-red stains readable during the reveal and swing.
      const stainMat = new THREE.MeshStandardMaterial({
        color: 0x3b090d,
        roughness: 0.82,
        metalness: 0.02
      });
      batScene.traverse((obj) => {
        if (!obj.isMesh) return;
        if (obj.name.includes("BatHardware")) {
          obj.material = obj.material.clone();
          obj.material.color.set(0x8b8e94);
          obj.material.metalness = 0.86;
          obj.material.roughness = 0.27;
        } else if (obj.name.includes("BatWood")) {
          obj.material = obj.material.clone();
          obj.material.color.set(0x6b3a25);
          obj.material.roughness = 0.72;
        }
      });
      [[0.056, 0.30, 0.014, 0.055], [-0.054, 0.51, -0.012, 0.072], [0.055, 0.72, 0.018, 0.046]].forEach(([x, y, z, r]) => {
        const stain = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), stainMat);
        stain.position.set(x, y, z);
        stain.scale.set(0.48, 1.0, 0.32);
        stain.castShadow = true;
        batScene.add(stain);
      });
      // Attach directly to rightArm at the exact grip position
      santaRefs.rightArm.add(santaRefs.batGroup);
      if (batAnchor && batAnchor !== santaRefs.rightArm) {
        batAnchor.visible = false;
      }

      santa.reset();
    });

    return { env, hands, giftBox, santa, readyPromise };
  }

  // 5. Lightweight Falling Snow System
  function createSnowSystem(scene) {
    const count = 460;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = Math.random() * 13;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 36;
      speeds[i] = 0.8 + Math.random() * 0.9;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const snowMat = new THREE.PointsMaterial({
      color: 0xeef4ff,
      size: 0.085,
      transparent: true,
      opacity: 0.8,
      depthWrite: false
    });

    const points = new THREE.Points(geo, snowMat);
    scene.add(points);

    return {
      update(dt, windStrength, centerZ, centerX = 0) {
        const attr = geo.attributes.position;
        const arr = attr.array;
        const windDrift = 0.25 + windStrength * 4.8;
        const fallBoost = 1.0 + windStrength * 0.9;

        for (let i = 0; i < count; i++) {
          const idx = i * 3;
          arr[idx] += windDrift * speeds[i] * dt;
          arr[idx + 1] -= speeds[i] * fallBoost * dt;

          if (arr[idx] > centerX + 17) arr[idx] -= 34;
          if (arr[idx] < centerX - 17) arr[idx] += 34;
          if (Math.abs(arr[idx + 2] - centerZ) > 18) {
            arr[idx + 2] = centerZ + (Math.random() - 0.5) * 34;
          }
          if (arr[idx + 1] < 0) {
            arr[idx + 1] = 12.5;
            arr[idx] = centerX + (Math.random() - 0.5) * 34;
            arr[idx + 2] = centerZ + (Math.random() - 0.5) * 34;
          }
        }
        attr.needsUpdate = true;
      }
    };
  }

  return { createAll, createSnowSystem };
})();
