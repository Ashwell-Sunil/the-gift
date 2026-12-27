// Main game controller for THE GIFT — strictly follows steps 1 through 9 in order.

(function () {
  const noop = () => {};
  const AudioFX = window.GiftAudio || {
    init: noop,
    setWindLevel: noop,
    setHorrorDrone: noop,
    setWalking: noop,
    playPaperPeel: noop,
    playBoxOpen: noop,
    playBagDrop: noop,
    playBatRevealSting: noop,
    playSwing: noop,
    playKillRoar: noop,
    playThud: noop,
    pause: noop,
    resume: noop,
    stopAll: noop
  };

  const STATE = {
    MENU: "MENU",
    STEP1_HANDS: "STEP1_HANDS",
    STEP2_WALK_TO_BOX: "STEP2_WALK_TO_BOX",
    STEP3_UNWRAP: "STEP3_UNWRAP",
    STEP3B_READY_TO_OPEN: "STEP3B_READY_TO_OPEN",
    STEP4_OPEN_BOX: "STEP4_OPEN_BOX",
    STEP5_DIALOGUE_1: "STEP5_DIALOGUE_1",
    STEP5_DIALOGUE_2: "STEP5_DIALOGUE_2",
    STEP5_DIALOGUE_3: "STEP5_DIALOGUE_3",
    STEP6_BAG_DOWN: "STEP6_BAG_DOWN",
    STEP7_BAT_OUT: "STEP7_BAT_OUT",
    STEP8_EVIL_TALK: "STEP8_EVIL_TALK",
    STEP8_BAT_SWING: "STEP8_BAT_SWING",
    STEP9_KNOCKBACK: "STEP9_KNOCKBACK",
    ENDED: "ENDED"
  };

  // DOM References
  const canvas = document.getElementById("game-canvas");
  const viewportEl = document.getElementById("viewport");
  const blackoutEl = document.getElementById("blackout-screen");
  const hudEl = document.getElementById("hud");
  const crosshairEl = document.getElementById("crosshair");
  const hintEl = document.getElementById("hint-banner");
  const promptEl = document.getElementById("interact-prompt");
  const subtitleEl = document.getElementById("subtitle-box");
  const startScreenEl = document.getElementById("start-screen");
  const endScreenEl = document.getElementById("end-screen");
  const startBtn = document.getElementById("start-btn");
  const homeControlsBtn = document.getElementById("home-controls-btn");
  const heroControlsModal = document.getElementById("hero-controls-modal");
  const heroControlsBackdrop = document.getElementById("hero-controls-backdrop");
  const heroControlsClose = document.getElementById("hero-controls-close");
  const loadingScreenEl = document.getElementById("loading-screen");
  const loadingStatusEl = document.getElementById("loading-status");
  const loadingBarFillEl = document.getElementById("loading-bar-fill");
  const loadingPctEl = document.getElementById("loading-pct");
  const replayBtn = document.getElementById("replay-btn");

  // Room 1 (The Basement) controller — created below once renderer + hooks exist.
  let room1 = null;
  let inRoom1 = false;

  // Three.js Scene Setup (lightweight for 8 GB RAM)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const twilightColor = new THREE.Color(0x24334a);
  const duskHorrorColor = new THREE.Color(0x0c111d);
  const nightHorrorColor = new THREE.Color(0x03050a);

  scene.background = twilightColor.clone();
  scene.fog = new THREE.FogExp2(twilightColor.getHex(), 0.017);

  // Player Camera Rig (supports smooth walking, looking, bending, and sideways fall)
  const playerRig = new THREE.Group();
  const headPivot = new THREE.Group();
  headPivot.position.y = 1.65;
  playerRig.add(headPivot);

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.05, 220);
  headPivot.add(camera);
  scene.add(playerRig);

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0x88aadd, 0x202736, 0.85);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x9fb8df, 0.65);
  moonLight.position.set(8, 16, 10);
  scene.add(moonLight);

  // Eerie rim light that gently silhouettes Santa during horror steps
  const santaRimLight = new THREE.PointLight(0xff4242, 0, 8, 1.6);
  santaRimLight.position.set(0, 2.2, -1.6);
  scene.add(santaRimLight);

  // Opening GLB assets + Room 1..3 + View + Santa stay unloaded until PLAY is clicked on Home screen
  let assets = null, env = null, hands = null, giftBox = null, santa = null, snow = null;
  let assetsReady = false;
  let loadingInProgress = false;
  startBtn.disabled = false;
  startBtn.textContent = "";
  startBtn.title = "Play";

  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  function setLoadingUI(pct, msg) {
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    if (loadingBarFillEl) loadingBarFillEl.style.width = p + "%";
    if (loadingPctEl) loadingPctEl.textContent = p + "%";
    if (loadingStatusEl && msg) loadingStatusEl.textContent = msg;
  }

  async function loadAllWorldsAndStart() {
    if (loadingInProgress) return;
    if (assetsReady) {
      resetGameNow();
      return;
    }
    loadingInProgress = true;
    startBtn.disabled = true;
    if (heroControlsModal) heroControlsModal.classList.add("hidden");
    startScreenEl.classList.add("hidden");
    if (loadingScreenEl) loadingScreenEl.classList.remove("hidden");
    setLoadingUI(6, "Loading Snowy Town & Santa...");
    await nextFrame();

    try {
      if (!assets) {
        assets = GiftModels.createAll(scene);
        env = assets.env;
        hands = assets.hands;
        camera.add(hands.root);
        giftBox = assets.giftBox;
        santa = assets.santa;
        snow = GiftModels.createSnowSystem(scene);
      }
      await assets.readyPromise;
      setLoadingUI(40, "Warming up Opening Scene...");
      await nextFrame();
      try {
        const wasSantaVis = santa && santa.root ? santa.root.visible : false;
        if (santa && santa.root) santa.root.visible = true;
        if (renderer && typeof renderer.compile === "function") renderer.compile(scene, camera);
        renderer.render(scene, camera);
        if (santa && santa.root) santa.root.visible = wasSantaVis;
      } catch (_e) { /* safe on mock renderer */ }

      if (window.GiftAudio && typeof window.GiftAudio.preloadAll === "function") {
        setLoadingUI(44, "Loading Audio...");
        await window.GiftAudio.preloadAll((af, label) => {
          setLoadingUI(44 + af * 14, label);
        });
      }

      setLoadingUI(58, "Loading Rooms 1, 2, 3 & Mountain View...");
      await nextFrame();
      if (room1 && room1.preloadAll) {
        await room1.preloadAll((f, label) => {
          setLoadingUI(58 + f * 40, label);
        });
      }
      setLoadingUI(100, "Starting Game...");
      await new Promise((r) => setTimeout(r, 180));
      assetsReady = true;
    } catch (err) {
      console.error("Asset load failed:", err);
      setLoadingUI(100, "Load Error");
      loadingInProgress = false;
      startBtn.disabled = false;
      return;
    }
    if (loadingScreenEl) loadingScreenEl.classList.add("hidden");
    loadingInProgress = false;
    startBtn.disabled = false;
    resetGameNow();
  }

  // Input state
  const keys = { w: false, a: false, s: false, d: false };
  let yaw = 0;
  let pitch = -0.06;
  let pointerLocked = false;
  let lastMouseX = null;
  let lastMouseY = null;
  let cursorEdgeRate = 0;

  // Initialize starting menu camera framing down the snowy road
  playerRig.position.set(0, 0, 5.8);
  headPivot.rotation.x = pitch;

  // Game timeline state
  let currentState = STATE.MENU;
  let isPaused = false;
  let stateTime = 0;
  let totalTime = 0;
  let windLevel = 0;
  let darknessLevel = 0; // 0 = twilight, 0.55 = horror mood, 1.0 = deep horror night
  let thudPlayed = false;
  let swingPlayed = false;
  let bagDropSoundPlayed = false;

  // Snapshot values for smooth camera transitions
  let animStartPos = new THREE.Vector3();
  let animStartYaw = 0;
  let animStartPitch = 0;
  let animStartHeadY = 1.65;

  function setHint(text) {
    if (!text) {
      hintEl.classList.remove("visible");
      hintEl.textContent = "";
    } else {
      hintEl.textContent = text;
      hintEl.classList.add("visible");
    }
  }

  function setPrompt(text) {
    if (!text) {
      promptEl.classList.add("hidden");
      promptEl.textContent = "";
    } else {
      promptEl.textContent = text;
      promptEl.classList.remove("hidden");
    }
  }

  function setSubtitle(speaker, speakerClass, line) {
    if (!line) {
      subtitleEl.classList.add("hidden");
      subtitleEl.innerHTML = "";
      return;
    }
    if (speakerClass === "speaker-me" || speakerClass === "thought" || speaker === "Me") {
      subtitleEl.innerHTML = `<span class="thought-text">${line}</span>`;
    } else {
      subtitleEl.innerHTML = `<span class="speaker ${speakerClass}">${speaker}:</span> "${line}"`;
    }
    subtitleEl.classList.remove("hidden");
  }

  function setVisionEffects(blurPx, innerPct, outerPct, vignetteOpacity, blackoutOpacity) {
    viewportEl.style.setProperty("--vision-blur", `${blurPx.toFixed(2)}px`);
    viewportEl.style.setProperty("--vision-scale", `${(1 + blurPx * 0.004).toFixed(3)}`);
    document.documentElement.style.setProperty("--vision-inner", `${innerPct.toFixed(1)}%`);
    document.documentElement.style.setProperty("--vision-outer", `${outerPct.toFixed(1)}%`);
    document.documentElement.style.setProperty("--vignette-opacity", `${vignetteOpacity.toFixed(2)}`);
    blackoutEl.style.opacity = blackoutOpacity.toFixed(3);
  }

  function lerpAngle(a, b, t) {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  function enterState(next) {
    currentState = next;
    stateTime = 0;

    animStartPos.copy(playerRig.position);
    animStartYaw = yaw;
    animStartPitch = pitch;
    animStartHeadY = headPivot.position.y;

    if (next === STATE.STEP1_HANDS) {
      setHint("");
      setPrompt("");
      setSubtitle("", "", "");
      AudioFX.setWindLevel(0, 0.5);
      AudioFX.setHorrorDrone(0, 0.5);
    } else if (next === STATE.STEP2_WALK_TO_BOX) {
      setHint("Walk to the red gift box (WASD)");
    } else if (next === STATE.STEP3_UNWRAP) {
      setHint("");
      setPrompt("");
      AudioFX.setWalking(null, false);
      AudioFX.playPaperPeel();
      AudioFX.setWindLevel(0.28, 3.0);
    } else if (next === STATE.STEP3B_READY_TO_OPEN) {
      setHint("Press E to open the gift");
    } else if (next === STATE.STEP4_OPEN_BOX) {
      setHint("");
      setPrompt("");
      clearInputState();
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
      santa.root.visible = true;
      AudioFX.playBoxOpen();
    } else if (next === STATE.STEP5_DIALOGUE_1) {
      setSubtitle("Santa", "speaker-santa", "You found my present. What a good child.");
    } else if (next === STATE.STEP5_DIALOGUE_2) {
      setSubtitle("Me", "speaker-me", "Who are you?");
    } else if (next === STATE.STEP5_DIALOGUE_3) {
      setSubtitle("Santa", "speaker-santa", "Don't you know me? It's Christmas.");
    } else if (next === STATE.STEP6_BAG_DOWN) {
      bagDropSoundPlayed = false;
      AudioFX.setWindLevel(0.82, 2.2);
      AudioFX.setHorrorDrone(0.55, 2.5);
      setSubtitle("Santa", "speaker-santa", "I have something for you.");
    } else if (next === STATE.STEP7_BAT_OUT) {
      setSubtitle("", "", "");
      AudioFX.playBatRevealSting();
    } else if (next === STATE.STEP8_EVIL_TALK) {
      santa.setEvilMode(true);
      santaRimLight.intensity = 2.6;
      AudioFX.setHorrorDrone(0.95, 1.0);
      setSubtitle("Santa", "speaker-evil", "Not every gift should be opened.");
    } else if (next === STATE.STEP8_BAT_SWING) {
      swingPlayed = false;
      setSubtitle("", "", "");
      AudioFX.playKillRoar({ volume: 0.92 });
    } else if (next === STATE.STEP9_KNOCKBACK) {
      thudPlayed = false;
      crosshairEl.classList.add("hidden");
      AudioFX.playThud(false);
    } else if (next === STATE.ENDED) {
      hudEl.classList.add("hidden");
      setHint("");
      setPrompt("");
      setSubtitle("", "", "");
      AudioFX.stopAll();
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
      endScreenEl.classList.add("hidden");
      startScreenEl.classList.add("hidden");
      if (room1) {
        // Hand off from the opening to DAY 1 / Room 1.
        inRoom1 = true;
        clearOpeningOverlays();
        room1.beginDay(room1.getDay());
      } else {
        setVisionEffects(0, 0, 0, 1, 1);
        endScreenEl.classList.remove("hidden");
      }
    }
  }

  // Clear any leftover opening-only visual effects before Room 1 takes the canvas.
  function clearOpeningOverlays() {
    viewportEl.style.setProperty("--vision-blur", "0px");
    viewportEl.style.setProperty("--vision-scale", "1");
    document.documentElement.style.setProperty("--vision-inner", "100%");
    document.documentElement.style.setProperty("--vision-outer", "130%");
    document.documentElement.style.setProperty("--vignette-opacity", "0");
    blackoutEl.style.opacity = "0";
  }

  // Room 1 hooks reuse the opening's HUD elements for prompt/hint/subtitles.
  function roomSetHudVisible(show) {
    if (show) {
      hudEl.classList.remove("hidden");
      crosshairEl.classList.remove("hidden");
    } else {
      hudEl.classList.add("hidden");
    }
  }
  function roomSetPrompt(text) {
    if (text) hudEl.classList.remove("hidden");
    setPrompt(text);
  }
  function roomSetHint(text) {
    if (text) hudEl.classList.remove("hidden");
    setHint(text);
  }
  function roomSetSubtitle(speaker, speakerClass, line) {
    if (line) hudEl.classList.remove("hidden");
    setSubtitle(speaker, speakerClass, line);
  }
  function onReplayOpeningFromRoom1() {
    inRoom1 = false;
    resetGame();
  }
  function onReturnHomeFromRoom1() {
    if (room1 && room1.isActive()) room1.exit();
    AudioFX.stopAll();
    inRoom1 = false;
    clearOpeningOverlays();
    clearInputState();
    currentState = STATE.MENU;
    crosshairEl.classList.add("hidden");
    hudEl.classList.add("hidden");
    endScreenEl.classList.add("hidden");
    startScreenEl.classList.remove("hidden");
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  }

  function clearInputState() {
    keys.w = false;
    keys.a = false;
    keys.s = false;
    keys.d = false;
    lastMouseX = null;
    lastMouseY = null;
    cursorEdgeRate = 0;
  }

  function resetGame() {
    if (!assetsReady) {
      loadAllWorldsAndStart();
      return;
    }
    resetGameNow();
  }

  function resetGameNow() {
    if (!assetsReady) return;
    if (heroControlsModal) heroControlsModal.classList.add("hidden");
    if (room1 && room1.isActive()) room1.exit();
    const qp = new URLSearchParams(window.location.search || "");
    const roomParam = qp.get("room");
    const viewParam = qp.get("view");
    if ((roomParam === "maindoor" || viewParam === "maindoor") && room1 && room1.beginAtMainDoorView) {
      startScreenEl.classList.add("hidden");
      endScreenEl.classList.add("hidden");
      inRoom1 = true;
      clearOpeningOverlays();
      room1.beginAtMainDoorView();
      return;
    }
    if ((roomParam === "3" || roomParam === "upstairs") && room1 && room1.beginAtRoom3) {
      startScreenEl.classList.add("hidden");
      endScreenEl.classList.add("hidden");
      inRoom1 = true;
      clearOpeningOverlays();
      room1.beginAtRoom3();
      return;
    }
    inRoom1 = false;
    clearInputState();

    playerRig.position.set(0, 0, 5.8);
    playerRig.rotation.set(0, 0, 0);
    headPivot.position.set(0, 1.65, 0);
    yaw = 0;
    pitch = -0.05;

    windLevel = 0;
    darknessLevel = 0;
    santaRimLight.intensity = 0;
    updateSkyMood(0, 0);

    giftBox.reset();
    santa.reset();

    setVisionEffects(0, 100, 130, 0.25, 0);

    endScreenEl.classList.add("hidden");
    startScreenEl.classList.add("hidden");
    crosshairEl.classList.remove("hidden");
    hudEl.classList.remove("hidden");

    isPaused = false;
    AudioFX.init();
    requestLockSafe();
    enterState(STATE.STEP1_HANDS);
  }

  function requestLockSafe() {
    if (canvas.requestPointerLock) {
      try {
        const res = canvas.requestPointerLock();
        if (res && typeof res.catch === "function") {
          res.catch(() => {});
        }
      } catch (_err) {
        // Fallback drag-look works if pointer lock is blocked
      }
    }
  }

  function updateSkyMood(darkness, elapsed) {
    // Interpolate sky & fog from twilight -> horror mood -> deep dark night
    const skyColor = new THREE.Color();
    if (darkness < 0.55) {
      skyColor.lerpColors(twilightColor, duskHorrorColor, darkness / 0.55);
    } else {
      skyColor.lerpColors(duskHorrorColor, nightHorrorColor, (darkness - 0.55) / 0.45);
    }
    scene.background.copy(skyColor);
    scene.fog.color.copy(skyColor);
    scene.fog.density = 0.017 + darkness * 0.022;

    hemiLight.intensity = 0.85 - darkness * 0.62;
    moonLight.intensity = 0.65 - darkness * 0.48;

    // Streetlamps & town lights dim & flicker eerily as horror increases
    const flicker =
      darkness > 0.45 && Math.sin(elapsed * 29) > 0.92 ? 0.45 : 1.0;
    const lampScale = (1.0 - darkness * 0.42) * flicker;
    env.setLampScale(lampScale);
  }

  function roadCenterX(z) {
    if (z >= -4.0 && z <= 12.0) return 0.0;
    if (z > 12.0) {
      const t = Math.min(1.0, (z - 12.0) / 100.0);
      return Math.sin(t * Math.PI * 0.9) * -2.8;
    }
    const t = Math.min(1.0, (-4.0 - z) / 52.0);
    return Math.sin(t * Math.PI * 1.15) * 2.3;
  }

  function pushOutOfCircle(px, pz, cx, cz, radius) {
    const dx = px - cx;
    const dz = pz - cz;
    const dist = Math.hypot(dx, dz);
    if (dist > 0 && dist < radius) {
      const scale = radius / dist;
      return [cx + dx * scale, cz + dz * scale];
    }
    if (dist === 0) return [cx, cz + radius];
    return [px, pz];
  }

  function handleMovement(dt) {
    let moveF = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
    let moveR = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);

    if (moveF === 0 && moveR === 0) return false;

    const len = Math.hypot(moveF, moveR);
    moveF /= len;
    moveR /= len;

    const speed = 3.8;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    let nx = playerRig.position.x + (forwardX * moveF + rightX * moveR) * speed * dt;
    let nz = playerRig.position.z + (forwardZ * moveF + rightZ * moveR) * speed * dt;

    // Allow walking along the entire road in both directions (from lodge at -45.5 to far road end at +118)
    nz = Math.max(-45.5, Math.min(118.0, nz));
    const cx = roadCenterX(nz);
    nx = Math.max(cx - 2.35, Math.min(cx + 2.35, nx));

    // Gently steer around the gift box, town Christmas trees, wishing well, and roadside vehicles
    const obstacles = [
      [0.0, 1.3, 0.88],
      [-2.2, -18.5, 1.15],
      [2.8, -33.5, 1.2],
      [9.1, -22.8, 1.1],
      [4.1, -8.8, 1.4],
      [-4.1, -20.0, 1.4]
    ];
    for (let i = 0; i < obstacles.length; i++) {
      [nx, nz] = pushOutOfCircle(nx, nz, obstacles[i][0], obstacles[i][1], obstacles[i][2]);
    }

    playerRig.position.x = nx;
    playerRig.position.z = nz;

    return true;
  }

  function handleInteract() {
    if (currentState === STATE.STEP2_WALK_TO_BOX) {
      const dist = playerRig.position.distanceTo(giftBox.group.position);
      if (dist <= 2.65) {
        enterState(STATE.STEP3_UNWRAP);
      }
    } else if (currentState === STATE.STEP3B_READY_TO_OPEN) {
      enterState(STATE.STEP4_OPEN_BOX);
    }
  }

  function updateState(dt) {
    stateTime += dt;
    totalTime += dt;

    switch (currentState) {
      case STATE.STEP1_HANDS: {
        const dur = 3.8;
        const p = Math.min(1, stateTime / dur);
        hands.animateInspect(p, totalTime);
        if (stateTime >= dur) {
          enterState(STATE.STEP2_WALK_TO_BOX);
        }
        break;
      }

      case STATE.STEP2_WALK_TO_BOX: {
        const moving = handleMovement(dt);
        AudioFX.setWalking("snow", moving, 0.65);
        hands.animateIdle(totalTime, moving);
        headPivot.position.y = moving
          ? 1.65 + Math.sin(totalTime * 8.5) * 0.035
          : 1.65;

        const dist = playerRig.position.distanceTo(giftBox.group.position);
        if (dist <= 2.65) {
          setPrompt("[E] Peel off the wrapping");
          setHint("");
        } else {
          setPrompt("");
          setHint("Walk to the red gift box (WASD)");
        }
        break;
      }

      case STATE.STEP3_UNWRAP: {
        const dur = 2.6;
        const p = Math.min(1, stateTime / dur);
        const ease = 1 - Math.pow(1 - p, 2);

        // Smoothly step in, bend down, and look at the gift box
        const approach = Math.min(1, stateTime / 0.75);
        playerRig.position.x = THREE.MathUtils.lerp(animStartPos.x, 0, approach);
        playerRig.position.z = THREE.MathUtils.lerp(animStartPos.z, 2.38, approach);
        yaw = lerpAngle(animStartYaw, 0, approach);
        pitch = THREE.MathUtils.lerp(animStartPitch, -0.58, approach);
        headPivot.position.y = THREE.MathUtils.lerp(animStartHeadY, 0.96, approach);

        hands.animateReach(p, "peel");
        giftBox.setPeelProgress(ease);

        // Light wind starts & sky slowly darkens into a horror mood
        windLevel = THREE.MathUtils.lerp(0, 0.28, ease);
        darknessLevel = THREE.MathUtils.lerp(0, 0.55, ease);

        if (stateTime >= dur) {
          enterState(STATE.STEP3B_READY_TO_OPEN);
        }
        break;
      }

      case STATE.STEP3B_READY_TO_OPEN: {
        hands.animateIdle(totalTime, false);
        setPrompt("[E] Open the box");
        break;
      }

      case STATE.STEP4_OPEN_BOX: {
        const dur = 2.5;
        const p = Math.min(1, stateTime / dur);
        const boxP = Math.min(1, p / 0.55);
        const lookUpP = Math.max(0, (p - 0.45) / 0.55);

        giftBox.setLidOpenProgress(boxP);
        hands.animateReach(boxP, "open");

        // Rise back up and look up at the friendly-looking Santa
        headPivot.position.y = THREE.MathUtils.lerp(animStartHeadY, 1.65, lookUpP);
        pitch = THREE.MathUtils.lerp(animStartPitch, 0.04, lookUpP);
        yaw = lerpAngle(animStartYaw, 0, lookUpP);

        if (stateTime >= dur) {
          hands.hide();
          enterState(STATE.STEP5_DIALOGUE_1);
        }
        break;
      }

      case STATE.STEP5_DIALOGUE_1: {
        // Warm friendly posture nod with natural outward arm gesture
        santa.headGroup.rotation.x = Math.sin(stateTime * 2.5) * 0.08;
        santa.leftArm.rotation.z = -0.36 - Math.abs(Math.sin(stateTime * 2.5)) * 0.08;
        if (stateTime >= 3.6) {
          enterState(STATE.STEP5_DIALOGUE_2);
        }
        break;
      }

      case STATE.STEP5_DIALOGUE_2: {
        santa.headGroup.rotation.x = 0.04;
        santa.leftArm.rotation.z = -0.36;
        if (stateTime >= 1.9) {
          enterState(STATE.STEP5_DIALOGUE_3);
        }
        break;
      }

      case STATE.STEP5_DIALOGUE_3: {
        santa.headGroup.rotation.y = Math.sin(stateTime * 1.4) * 0.1;
        if (stateTime >= 3.4) {
          enterState(STATE.STEP6_BAG_DOWN);
        }
        break;
      }

      case STATE.STEP6_BAG_DOWN: {
        const dur = 3.2;
        const p = Math.min(1, stateTime / dur);

        // Sky gets darker and wind blows harder
        darknessLevel = THREE.MathUtils.lerp(0.55, 1.0, Math.min(1, p * 1.2));
        windLevel = THREE.MathUtils.lerp(0.28, 0.85, Math.min(1, p * 1.2));

        // Santa puts his bag down
        const bagP = Math.min(1, stateTime / 1.35);
        santa.setBagDropProgress(bagP);
        if (bagP >= 0.85 && !bagDropSoundPlayed) {
          bagDropSoundPlayed = true;
          AudioFX.playBagDrop();
        }

        // Player looks down at the bag on the snow
        const lookDownP = Math.min(1, Math.max(0, (stateTime - 0.6) / 1.3));
        pitch = THREE.MathUtils.lerp(animStartPitch, -0.52, lookDownP);
        yaw = lerpAngle(animStartYaw, -0.14, lookDownP);

        if (stateTime >= dur) {
          enterState(STATE.STEP7_BAT_OUT);
        }
        break;
      }

      case STATE.STEP7_BAT_OUT: {
        const dur = 2.6;
        const p = Math.min(1, stateTime / dur);

        santa.setBatDrawProgress(p);

        // Camera slowly follows back up from the bag to see the nailed bat & Santa
        const lookUpP = Math.min(1, Math.max(0, (p - 0.25) / 0.75));
        pitch = THREE.MathUtils.lerp(animStartPitch, 0.03, lookUpP);
        yaw = lerpAngle(animStartYaw, 0, lookUpP);

        if (stateTime >= dur) {
          enterState(STATE.STEP8_EVIL_TALK);
        }
        break;
      }

      case STATE.STEP8_EVIL_TALK: {
        santa.headGroup.rotation.x = 0.08;
        santa.headGroup.rotation.z = Math.sin(stateTime * 18) * 0.015;
        if (stateTime >= 3.2) {
          enterState(STATE.STEP8_BAT_SWING);
        }
        break;
      }

      case STATE.STEP8_BAT_SWING: {
        const dur = 0.76;
        const p = Math.min(1, stateTime / dur);
        santa.setSwingProgress(p);

        if (p >= 0.44 && !swingPlayed) {
          swingPlayed = true;
          AudioFX.playSwing();
        }

        if (p >= 0.78) {
          enterState(STATE.STEP9_KNOCKBACK);
        }
        break;
      }

      case STATE.STEP9_KNOCKBACK: {
        const fallDur = 0.88;
        const totalDur = 2.55;
        const fallP = Math.min(1, stateTime / fallDur);

        // Smooth knockback arc: camera jerks backward & falls sideways to the snow
        const jerk = Math.min(1, stateTime / 0.14);
        const dropEase = fallP * fallP;

        yaw = animStartYaw + jerk * 0.34;
        pitch = animStartPitch + jerk * 0.2 - dropEase * 0.32;
        playerRig.rotation.z = dropEase * 1.38; // ~79 degrees sideways onto ground
        playerRig.position.z = animStartPos.z + fallP * 0.72;
        headPivot.position.y = THREE.MathUtils.lerp(animStartHeadY, 0.22, dropEase);

        if (fallP >= 0.92 && !thudPlayed) {
          thudPlayed = true;
          AudioFX.playThud(true);
        }

        // Vision blurs and shrinks, then screen goes completely black
        const visionP = Math.min(1, Math.max(0, (stateTime - 0.1) / 1.9));
        const blurPx = visionP * 14;
        const innerPct = Math.max(0, (1 - visionP) * 65);
        const outerPct = Math.max(0, (1 - visionP) * 105);
        const vigOpacity = 0.25 + visionP * 0.75;
        const blackout = Math.min(1, Math.max(0, (stateTime - 1.35) / 1.0));

        setVisionEffects(blurPx, innerPct, outerPct, vigOpacity, blackout);

        if (stateTime >= totalDur) {
          enterState(STATE.ENDED);
        }
        break;
      }

      default:
        break;
    }

    updateSkyMood(darknessLevel, totalTime);
    env.updateWindSway(totalTime, windLevel);
    snow.update(dt, windLevel, playerRig.position.z, playerRig.position.x);

    // Apply camera orientation cleanly
    headPivot.rotation.x = pitch;
    playerRig.rotation.y = yaw;
  }

  // Room 1 instance (separate scene, camera, lights & input owned by room1.js).
  if (window.GiftRoom1) {
    room1 = window.GiftRoom1.create({
      renderer,
      setHudVisible: roomSetHudVisible,
      setPrompt: roomSetPrompt,
      setHint: roomSetHint,
      setSubtitle: roomSetSubtitle,
      onOpeningCovered: clearOpeningOverlays,
      onReplayOpening: onReplayOpeningFromRoom1,
      onReturnHome: onReturnHomeFromRoom1
    });
  }
  // Small QA helper: jump straight to the opening's ending / DAY card.
  window.GiftOpeningDebug = {
    finishToRoom1() {
      if (currentState !== STATE.ENDED) enterState(STATE.ENDED);
    },
    getState() { return currentState; }
  };

  // Animation loop
  let lastFrame = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;

    // While Room 1 is active it owns the renderer; the opening scene is not updated.
    if (inRoom1 && room1) {
      if (!document.hidden) room1.update(dt, now);
      room1.render(renderer);
      return;
    }

    if (!assetsReady || document.hidden || isPaused) {
      return;
    }

    if (currentState !== STATE.MENU && currentState !== STATE.ENDED) {
      // Gentle edge-panning when pointer lock is not active so view never hits a wall
      const canLook =
        currentState === STATE.STEP1_HANDS ||
        currentState === STATE.STEP2_WALK_TO_BOX ||
        currentState === STATE.STEP3B_READY_TO_OPEN;
      if (!pointerLocked && canLook && cursorEdgeRate !== 0) {
        yaw += cursorEdgeRate * dt;
      }
      updateState(dt);
    } else {
      snow.update(dt, 0.05, 4);
    }

    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);

  // Input listeners
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  document.addEventListener("pointerlockchange", () => {
    pointerLocked = document.pointerLockElement === canvas;
    lastMouseX = null;
    lastMouseY = null;
    cursorEdgeRate = 0;
  });

  document.addEventListener("pointerlockerror", () => {
    pointerLocked = false;
    lastMouseX = null;
    lastMouseY = null;
  });

  function applyLookDelta(dx, dy) {
    // Player can look freely during walk, inspect, and waiting states
    const canLook =
      currentState === STATE.STEP1_HANDS ||
      currentState === STATE.STEP2_WALK_TO_BOX ||
      currentState === STATE.STEP3B_READY_TO_OPEN;
    if (!canLook) return;

    yaw -= dx * 0.0022;
    pitch -= dy * 0.0022;
    pitch = Math.max(-1.25, Math.min(1.25, pitch));
  }

  document.addEventListener("mousemove", (e) => {
    if (currentState === STATE.MENU || currentState === STATE.ENDED) return;

    if (pointerLocked) {
      applyLookDelta(e.movementX, e.movementY);
      return;
    }

    // Fallback when pointer lock is not active: move mouse over canvas directly to look
    if (lastMouseX !== null && lastMouseY !== null) {
      const dx = Math.max(-60, Math.min(60, e.clientX - lastMouseX));
      const dy = Math.max(-60, Math.min(60, e.clientY - lastMouseY));
      applyLookDelta(dx, dy);
    }
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    const w = window.innerWidth || 1;
    const normX = e.clientX / w;
    if (normX < 0.1) {
      cursorEdgeRate = (0.1 - normX) * 14;
    } else if (normX > 0.9) {
      cursorEdgeRate = -(normX - 0.9) * 14;
    } else {
      cursorEdgeRate = 0;
    }
  });

  document.addEventListener("mouseleave", () => {
    lastMouseX = null;
    lastMouseY = null;
    cursorEdgeRate = 0;
  });

  function pauseEverything() {
    isPaused = true;
    clearInputState();
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
    AudioFX.setWalking(null, false);
    AudioFX.pause();
  }

  function resumeIfActive() {
    if (document.hidden) return;
    isPaused = false;
    if (currentState !== STATE.MENU && currentState !== STATE.ENDED) {
      AudioFX.resume();
    }
  }

  window.addEventListener("blur", pauseEverything);
  window.addEventListener("focus", resumeIfActive);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pauseEverything();
    } else if (document.hasFocus()) {
      resumeIfActive();
    }
  });

  window.addEventListener("pagehide", () => {
    pauseEverything();
    AudioFX.stopAll();
  });
  window.addEventListener("beforeunload", () => {
    pauseEverything();
    AudioFX.stopAll();
  });

  canvas.addEventListener("mousedown", () => {
    if (currentState !== STATE.MENU && currentState !== STATE.ENDED) {
      if (!pointerLocked) {
        requestLockSafe();
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (code === "KeyW" || code === "ArrowUp") keys.w = true;
    if (code === "KeyS" || code === "ArrowDown") keys.s = true;
    if (code === "KeyA" || code === "ArrowLeft") keys.a = true;
    if (code === "KeyD" || code === "ArrowRight") keys.d = true;
    if (code === "KeyE" && !e.repeat) {
      handleInteract();
    }
  });

  window.addEventListener("keyup", (e) => {
    const code = e.code;
    if (code === "KeyW" || code === "ArrowUp") keys.w = false;
    if (code === "KeyS" || code === "ArrowDown") keys.s = false;
    if (code === "KeyA" || code === "ArrowLeft") keys.a = false;
    if (code === "KeyD" || code === "ArrowRight") keys.d = false;
  });

  if (homeControlsBtn && heroControlsModal) {
    homeControlsBtn.addEventListener("click", () => {
      heroControlsModal.classList.remove("hidden");
    });
  }
  if (heroControlsClose && heroControlsModal) {
    heroControlsClose.addEventListener("click", () => {
      heroControlsModal.classList.add("hidden");
    });
  }
  if (heroControlsBackdrop && heroControlsModal) {
    heroControlsBackdrop.addEventListener("click", () => {
      heroControlsModal.classList.add("hidden");
    });
  }
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape" && heroControlsModal && !heroControlsModal.classList.contains("hidden")) {
      heroControlsModal.classList.add("hidden");
    }
  });
  startBtn.addEventListener("click", resetGame);
  replayBtn.addEventListener("click", resetGame);
})();
