// Unified WebAudio MP3 mixer & preloader for THE GIFT (Scene 1 -> Room 1 -> Room 2 -> Upstairs -> Sleigh Escape).

window.GiftAudio = (function () {
  const FILES = {
    nature: "assets/audio/nature sound.mp3",
    wind: "assets/audio/strong wind.mp3",
    horror: "assets/audio/scarry voacal ambiance.mp3",
    tv_static: "assets/audio/tv statics.mp3",
    flame: "assets/audio/freesound_community-flame-flicker-foley-65697.mp3",
    fire_crackle: "assets/audio/fireckrcking.mp3",
    deer_weep: "assets/audio/deerweeping.mp3",
    train_loop: "assets/audio/toytrain moveing.mp3",
    clock_tick: "assets/audio/grandfather clock tick.mp3",
    sleigh_bells: "assets/audio/jingle bells.mp3",
    santa_walk: "assets/audio/santawalking.mp3",
    snow_step: "assets/audio/walking on snow.mp3",
    wood_step: "assets/audio/walking on wood.mp3",
    gift_unwrap: "assets/audio/giftunwarping.mp3",
    santa_evil: "assets/audio/when good santa turn evil.mp3",
    head_kill: "assets/audio/head kill.mp3",
    body_fall: "assets/audio/body fall.mp3",
    santa_kill_vox: "assets/audio/santa sound when kill me.mp3",
    santa_bell: "assets/audio/santa bell sound.mp3",
    santa_door: "assets/audio/santa oeping door.mp3",
    match: "assets/audio/match stricking.mp3",
    drawer: "assets/audio/cupboard and dawer.mp3",
    pickup: "assets/audio/pickup.mp3",
    shatter: "assets/audio/Shattering.mp3",
    key_fall: "assets/audio/key fall.mp3",
    door_locked: "assets/audio/doorclocking.mp3",
    door_unlock_key: "assets/audio/doorunlock with key.mp3",
    door_open: "assets/audio/Door unlock.mp3",
    battery: "assets/audio/battry insert.mp3",
    train_whistle: "assets/audio/toytrain wistle.mp3",
    cage_open: "assets/audio/steel cage.mp3",
    wardrobe: "assets/audio/wordrobe.mp3",
    fridge: "assets/audio/fridge.mp3",
    photo_fall: "assets/audio/photoframe fall.mp3",
    vault_open: "assets/audio/valut open.mp3",
    push_gift: "assets/audio/pushing gift.mp3",
    shotgun_reload: "assets/audio/shotgun reaload.mp3",
    shotgun_hit: "assets/audio/shotgun hit.mp3"
  };

  let ctx = null;
  let master = null;
  const buffers = Object.create(null);
  const loadingKeys = Object.create(null);
  const loops = Object.create(null);
  let preloadPromise = null;
  let activeHeadHit = null;
  let activeKillRoar = null;
  let walkState = { surface: null, active: false, key: null, src: null, gain: null, stopTimer: null, vol: 0.65 };

  function ensureCtx() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
      return true;
    } catch (_e) {
      ctx = null;
      return false;
    }
  }

  function unlock() {
    if (!ensureCtx()) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  function loadBuffer(key) {
    if (buffers[key]) return Promise.resolve(buffers[key]);
    if (loadingKeys[key]) return loadingKeys[key];
    const url = FILES[key];
    if (!url || !ensureCtx() || typeof fetch !== "function") return Promise.resolve(null);
    loadingKeys[key] = fetch(encodeURI(url))
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && ctx ? ctx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf) buffers[key] = buf;
        delete loadingKeys[key];
        return buf;
      })
      .catch(() => {
        delete loadingKeys[key];
        return null;
      });
    return loadingKeys[key];
  }

  function preloadAll(onProgress) {
    if (preloadPromise) return preloadPromise;
    if (!ensureCtx() || typeof fetch !== "function") {
      if (typeof onProgress === "function") onProgress(1, "Audio ready");
      preloadPromise = Promise.resolve();
      return preloadPromise;
    }
    const keys = Object.keys(FILES);
    let done = 0;
    const total = keys.length;
    preloadPromise = (async () => {
      const batchSize = 6;
      for (let i = 0; i < total; i += batchSize) {
        const chunk = keys.slice(i, i + batchSize);
        await Promise.all(chunk.map((k) => loadBuffer(k).then(() => {
          done++;
          if (typeof onProgress === "function") onProgress(done / total, "Loading audio (" + done + "/" + total + ")...");
        })));
      }
    })();
    return preloadPromise;
  }

  function playOneShot(key, opts) {
    if (!ensureCtx()) return null;
    unlock();
    const o = opts || {};
    const vol = o.volume != null ? Math.max(0.001, Math.min(1.4, o.volume)) : 0.72;
    const rate = o.rate != null ? o.rate : 1.0;
    const offset = o.offset != null ? o.offset : 0;
    const dur = o.duration;

    const triggerWithBuf = (buf) => {
      if (!buf || !ctx || !master) return null;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        const g = ctx.createGain();
        const t0 = ctx.currentTime + (o.delay || 0);
        const fadeIn = Math.min(o.fadeIn != null ? o.fadeIn : 0.012, 0.08);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + fadeIn);

        const rawOff = o.fromEnd != null ? Math.max(0, buf.duration - o.fromEnd) : offset;
        const maxLen = dur != null ? Math.min(dur, Math.max(0.05, buf.duration - rawOff)) : Math.max(0.05, buf.duration - rawOff);
        const fadeOut = Math.min(o.fadeOut != null ? o.fadeOut : 0.04, maxLen * 0.45);
        g.gain.setValueAtTime(vol, t0 + Math.max(fadeIn, maxLen - fadeOut));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + maxLen);

        src.connect(g);
        g.connect(master);
        const safeOff = Math.max(0, Math.min(rawOff, Math.max(0, buf.duration - 0.04)));
        if (typeof o.onStart === "function") o.onStart(src, g);
        src.start(t0, safeOff, maxLen + 0.02);
        return src;
      } catch (_e) {
        return null;
      }
    };

    if (buffers[key]) return triggerWithBuf(buffers[key]);
    loadBuffer(key).then((b) => { if (b) triggerWithBuf(b); });
    return null;
  }

  function ensureLoop(key) {
    if (!ensureCtx()) return null;
    if (loops[key]) return loops[key];
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(master);
    const entry = { gain: g, target: 0, src: null, started: false };
    loops[key] = entry;
    const startWithBuf = (buf) => {
      if (!buf || !ctx || entry.started || !loops[key]) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(g);
        src.start(0);
        entry.src = src;
        entry.started = true;
      } catch (_e) { /* ignore */ }
    };
    if (buffers[key]) startWithBuf(buffers[key]);
    else loadBuffer(key).then(startWithBuf);
    return entry;
  }

  function setLoopVolume(key, targetGain, fadeSec) {
    if (!ensureCtx()) return;
    const gVal = Math.max(0, Math.min(1.2, targetGain || 0));
    if (gVal <= 0.002 && !loops[key]) return;
    const entry = ensureLoop(key);
    if (!entry) return;
    entry.target = gVal;
    const tau = Math.max(0.04, fadeSec == null ? 0.25 : fadeSec);
    try {
      entry.gain.gain.cancelScheduledValues(ctx.currentTime);
      entry.gain.gain.setTargetAtTime(Math.max(0.0001, gVal), ctx.currentTime, tau);
    } catch (_e) { /* ignore */ }
  }

  function stopHeadHit() {
    if (!activeHeadHit) return;
    const ref = activeHeadHit;
    activeHeadHit = null;
    try {
      if (ref.gain && ctx) {
        const t0 = ctx.currentTime;
        if (typeof ref.gain.gain.cancelScheduledValues === "function") {
          ref.gain.gain.cancelScheduledValues(t0);
        }
        ref.gain.gain.setTargetAtTime(0.0001, t0, 0.015);
      }
      setTimeout(() => {
        try { if (ref.src) ref.src.stop(); } catch (_e) { /* ignore */ }
      }, 45);
    } catch (_e) { /* ignore */ }
  }

  function stopKillRoar() {
    if (!activeKillRoar) return;
    const ref = activeKillRoar;
    activeKillRoar = null;
    try {
      if (ref.gain && ctx) {
        const t0 = ctx.currentTime;
        if (typeof ref.gain.gain.cancelScheduledValues === "function") {
          ref.gain.gain.cancelScheduledValues(t0);
        }
        ref.gain.gain.setTargetAtTime(0.0001, t0, 0.04);
      }
      setTimeout(() => {
        try { if (ref.src) ref.src.stop(); } catch (_e) { /* ignore */ }
      }, 120);
    } catch (_e) { /* ignore */ }
  }

  function stopAllLoops(fadeSec) {
    if (!ctx) return;
    stopHeadHit();
    stopKillRoar();
    setWalking(null, false);
    const tau = fadeSec == null ? 0.18 : fadeSec;
    for (const k in loops) {
      setLoopVolume(k, 0, tau);
    }
  }

  function clearWalkSource() {
    if (walkState.stopTimer) {
      clearTimeout(walkState.stopTimer);
      walkState.stopTimer = null;
    }
    if (walkState.src) {
      try { walkState.src.stop(); } catch (_e) { /* ignore */ }
      walkState.src = null;
    }
    walkState.gain = null;
    walkState.surface = null;
    walkState.key = null;
  }

  function startWalkClip(surface, key, targetVol) {
    if (!ensureCtx()) return;
    const startWithBuf = (buf) => {
      if (!buf || !ctx || !master || !walkState.active || walkState.key !== key) return;
      try {
        clearWalkSource();
        walkState.surface = surface;
        walkState.key = key;
        const g = ctx.createGain();
        const t0 = ctx.currentTime;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(targetVol, t0 + 0.025);
        g.connect(master);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(g);
        src.start(0);
        walkState.src = src;
        walkState.gain = g;
      } catch (_e) { /* ignore */ }
    };
    if (buffers[key]) startWithBuf(buffers[key]);
    else loadBuffer(key).then(startWithBuf);
  }

  function setWalking(surface, active, vol) {
    if (!ensureCtx()) return;
    const targetVol = vol != null ? Math.max(0.02, Math.min(1.0, vol)) : 0.65;
    if (!active || (surface !== "snow" && surface !== "wood")) {
      if (!walkState.active && !walkState.src) return;
      walkState.active = false;
      if (walkState.gain && ctx) {
        try {
          const t0 = ctx.currentTime;
          if (typeof walkState.gain.gain.cancelScheduledValues === "function") {
            walkState.gain.gain.cancelScheduledValues(t0);
          }
          walkState.gain.gain.setTargetAtTime(0.0001, t0, 0.025);
        } catch (_e) { /* ignore */ }
      }
      if (!walkState.stopTimer && walkState.src) {
        walkState.stopTimer = setTimeout(() => {
          walkState.stopTimer = null;
          if (!walkState.active) clearWalkSource();
        }, 90);
      }
      return;
    }

    unlock();
    const key = surface === "snow" ? "snow_step" : "wood_step";
    walkState.active = true;
    walkState.vol = targetVol;
    if (walkState.stopTimer) {
      clearTimeout(walkState.stopTimer);
      walkState.stopTimer = null;
    }
    if (walkState.surface !== surface || walkState.key !== key || !walkState.src) {
      clearWalkSource();
      walkState.surface = surface;
      walkState.key = key;
      startWalkClip(surface, key, targetVol);
      return;
    }
    if (walkState.gain && ctx) {
      try {
        walkState.gain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.04);
      } catch (_e) { /* ignore */ }
    }
  }

  // Opening Scene compatibility methods (used directly by game.js)
  function init() {
    unlock();
    setLoopVolume("nature", 0.24, 0.8);
    setLoopVolume("wind", 0.05, 0.8);
    setLoopVolume("horror", 0.0, 0.5);
  }

  function setWindLevel(lvl, fadeSec) {
    const k = Math.max(0, Math.min(1, lvl || 0));
    setLoopVolume("wind", 0.04 + k * 0.50, fadeSec == null ? 0.8 : fadeSec);
    setLoopVolume("nature", 0.26 - k * 0.10, fadeSec == null ? 0.8 : fadeSec);
  }

  function setHorrorDrone(lvl, fadeSec) {
    const k = Math.max(0, Math.min(1, lvl || 0));
    setLoopVolume("horror", k * 0.44, fadeSec == null ? 0.8 : fadeSec);
  }

  function playPaperPeel() {
    playOneShot("gift_unwrap", { volume: 0.88, offset: 2.0, duration: 2.55, fadeIn: 0.03, fadeOut: 0.18 });
  }

  function playBoxOpen() {
    playOneShot("gift_unwrap", { volume: 0.68, offset: 6.0, duration: 1.5, fadeIn: 0.02, fadeOut: 0.18 });
    playOneShot("door_open", { volume: 0.24, rate: 0.85, duration: 0.7 });
  }

  function playBagDrop() {
    playOneShot("body_fall", { volume: 0.38, rate: 0.88, duration: 0.9 });
  }

  function playBatRevealSting() {
    playOneShot("santa_evil", { volume: 0.85 });
  }

  function playSwing() {
    playOneShot("wind", { volume: 0.58, rate: 1.4, offset: 0.2, duration: 0.38, fadeIn: 0.02, fadeOut: 0.12 });
  }

  function playKillRoar(opts) {
    const o = opts || {};
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (activeKillRoar && (nowMs - activeKillRoar.startedAt) < 1200) {
      return;
    }
    stopKillRoar();
    const vol = o.volume != null ? o.volume : 0.92;
    const token = { src: null, gain: null, startedAt: nowMs };
    activeKillRoar = token;
    playOneShot("santa_kill_vox", {
      volume: vol,
      fadeIn: 0.015,
      fadeOut: 0.22,
      onStart: (src, g) => {
        token.src = src;
        token.gain = g;
        if (typeof src.onended === "undefined" || src) {
          try {
            src.onended = () => {
              if (activeKillRoar === token) activeKillRoar = null;
            };
          } catch (_e) { /* ignore */ }
        }
      }
    });
  }

  function playHeadHit(opts) {
    const o = opts || {};
    stopHeadHit();
    playOneShot("head_kill", {
      volume: o.volume != null ? o.volume : 0.88,
      offset: 0,
      duration: o.duration != null ? o.duration : 2.2,
      fadeIn: 0.01,
      fadeOut: o.fadeOut != null ? o.fadeOut : 0.08,
      onStart: (src, g) => { activeHeadHit = { src, gain: g }; }
    });
  }

  let santaStepPeaks = null;
  let santaStepIdx = 0;

  function getSantaStepOffsets(buf) {
    if (santaStepPeaks) return santaStepPeaks;
    const fallback = [38.1, 39.3, 40.5, 41.8, 43.0, 44.3];
    if (!buf || typeof buf.getChannelData !== "function" || !buf.sampleRate || buf.duration < 18) {
      santaStepPeaks = fallback;
      return santaStepPeaks;
    }
    try {
      const ch = buf.getChannelData(0);
      const sr = buf.sampleRate;
      const win = Math.max(1, Math.floor(sr * 0.02));
      const tStart = 37.5, tEnd = Math.min(buf.duration - 0.6, 54.0);
      const frames = [];
      let peakMax = 0;
      for (let t = tStart; t < tEnd; t += 0.02) {
        const i0 = Math.floor(t * sr);
        const i1 = Math.min(ch.length, i0 + win);
        let mx = 0;
        for (let i = i0; i < i1; i++) {
          const a = Math.abs(ch[i]);
          if (a > mx) mx = a;
        }
        if (mx > peakMax) peakMax = mx;
        frames.push({ t, mx });
      }
      if (peakMax <= 0.02) {
        santaStepPeaks = fallback;
        return santaStepPeaks;
      }
      const thresh = peakMax * 0.42;
      const picks = [];
      let lastPick = -10;
      for (let i = 0; i < frames.length; i++) {
        if (frames[i].mx >= thresh && (frames[i].t - lastPick) >= 0.72) {
          picks.push(Math.max(tStart, frames[i].t - 0.04));
          lastPick = frames[i].t;
          if (picks.length >= 8) break;
        }
      }
      santaStepPeaks = picks.length >= 3 ? picks : fallback;
    } catch (_e) {
      santaStepPeaks = fallback;
    }
    return santaStepPeaks;
  }

  function playSantaStep(vol) {
    if (!ensureCtx()) return;
    unlock();
    const volume = Math.max(0.18, Math.min(1.0, vol == null ? 0.75 : vol));
    const triggerWith = (buf) => {
      const peaks = getSantaStepOffsets(buf);
      const off = peaks[santaStepIdx % peaks.length];
      santaStepIdx = (santaStepIdx + 1) % peaks.length;
      playOneShot("santa_walk", {
        volume,
        offset: off,
        duration: 0.46,
        fadeIn: 0.008,
        fadeOut: 0.10,
        rate: 0.96 + Math.random() * 0.08
      });
    };
    if (buffers.santa_walk) triggerWith(buffers.santa_walk);
    else loadBuffer("santa_walk").then((b) => { if (b) triggerWith(b); });
  }

  function playThud(finalHit) {
    if (!finalHit) {
      playHeadHit({ volume: 0.88, duration: 2.2 });
    } else {
      stopHeadHit();
      playOneShot("body_fall", { volume: 0.92 });
    }
  }

  function pause() {
    if (ctx && ctx.state === "running") {
      ctx.suspend().catch(() => {});
    }
  }

  function resume() {
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  function stopAll() {
    stopAllLoops(0.15);
  }

  return {
    FILES,
    preloadAll,
    unlock,
    hasBuffer: (k) => !!buffers[k],
    play: playOneShot,
    setLoopVolume,
    stopAllLoops,
    init,
    setWindLevel,
    setHorrorDrone,
    setWalking,
    playPaperPeel,
    playBoxOpen,
    playBagDrop,
    playBatRevealSting,
    playSwing,
    playKillRoar,
    playHeadHit,
    playSantaStep,
    playThud,
    pause,
    resume,
    stopAll
  };
})();
