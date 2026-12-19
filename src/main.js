/* ============================================================
   main.js — bootstrap hry
   ============================================================ */
(function () {
  const DF = window.DF;
  const V3 = BABYLON.Vector3;
  const clamp = BABYLON.Scalar.Clamp;

  /* ---------------- stav lodi ---------------- */
  const ship = {
    pitch: 0,
    yaw: 0,
    roll: 0,
    joy: { x: 0, y: 0 },
    energy: 0.5, // 0 = štíty, 0.5 = motory, 1 = zbraně
    speed: 0,
    shield: 100,
    maxShield: 100,
    hull: 100,
    score: 0,
    wave: 0,
    laserHeld: false,
    fireLaserPulse: 0,
    torpedoQueued: false,
    boostQueued: false,
    boost: 0,
    lastHitAt: 0,
    grabbingJoystick: false,
  };
  DF.ship = ship;

  let engine, scene, camera, xr, env, cockpit, combat, damageFlash, damageFlashMat;
  let laserCd = 0;
  let torpCd = 0;
  const keys = {};

  /* ---------------- ruce ---------------- */
  // Vrací jednotný popis obou ovladačů. Čte se z Babylon WebXRInput,
  // takže funguje pro Quest 3 dot/plus i pro ruce bez ovladačů.
  function readControllers(ctrls) {
    const out = [];
    if (!ctrls) return out;
    for (let i = 0; i < ctrls.length; i++) {
      const c = ctrls[i];
      const src = c.inputSource || {};
      const handed = src.handedness || (i === 0 ? "left" : "right");
      const mc = c.motionController;
      const grip = mc && mc.grip ? mc.grip : null;
      const ptr = c.pointer || null;
      const pos = grip ? grip.globalPosition : ptr ? ptr.globalPosition : null;

      const comps = (c.components && Object.keys(c.components).length) ? c.components : (mc && mc.components) || {};
      const trig = comps["xr-standard-trigger"];
      const sq = comps["xr-standard-squeeze"];
      const stick = comps["xr-standard-thumbstick"];
      const btn = (id) => !!(comps[id] && comps[id].pressed);

      out.push({
        id: handed + i,
        handedness: handed,
        pos: pos ? pos.clone() : null,
        hasPose: !!pos,
        trigger: !!(trig && trig.pressed),
        grab: !!(sq && sq.pressed) || !!(trig && trig.pressed && !pos),
        stickX: stick && stick.axes ? stick.axes.x : 0,
        stickY: stick && stick.axes ? stick.axes.y : 0,
        stickPressed: !!(stick && stick.pressed),
        a: btn("a-button") || btn("x-button"),
        b: btn("b-button") || btn("y-button"),
      });
    }
    return out;
  }

  function getHands() {
    if (DF.__fakeHands) return DF.__fakeHands; // testovaci hack pro ladění bez headsetu
    return readControllers(xr && xr.input ? xr.input.controllers : null);
  }

  /* ---------------- recentrování ---------------- */
  function recenter() {
    const cam = scene && scene.activeCamera;
    if (cam) cam.computeWorldMatrix(true);
    const head = cam ? cam.globalPosition : null;
    cockpit.centerOn(head || new V3(0, 1.35, 0));
    ship.pitch = 0;
    ship.roll = 0;
    ship.joy.x = 0;
    ship.joy.y = 0;
    if (DF.audio) DF.audio.click();
  }

  /* ---------------- update lodi ---------------- */
  function updateShip(dt) {
    const split = cockpit.getEnergySplit();
    DF.__split = split;

    ship.maxShield = 60 + split.shields * 90;
    if (ship.shield > ship.maxShield) ship.shield = ship.maxShield;

    /* --- boost --- */
    if (ship.boostQueued) {
      ship.boostQueued = false;
      ship.boost = 1.6;
      DF.audio.powerDown();
    }
    if (ship.boost > 0) ship.boost = Math.max(0, ship.boost - dt);

    /* --- joystick -> rotace --- */
    const rate = 1.5;
    ship.pitch = clamp(ship.pitch - ship.joy.y * rate * dt, -1.15, 1.15);
    ship.roll = clamp(ship.roll + ship.joy.x * rate * 1.25 * dt, -2.5, 2.5);

    // yaw z levého thumbsticku / klávesnice
    let yawIn = 0;
    const hands = getHands();
    let rsx = 0, rsy = 0, sticks = 0, vrFire = false, vrTorp = false, vrBoost = false, trim = 0;
    for (const h of hands) {
      if (h.handedness === "left") {
        if (Math.abs(h.stickX) > 0.12) yawIn += h.stickX;
        if (h.stickY < -0.65) trim -= dt * 0.45;
        if (h.stickY > 0.65) trim += dt * 0.45;
      } else {
        rsx = h.stickX;
        rsy = -h.stickY;
      }
      if (h.stickPressed) sticks++;
      if (h.trigger) vrFire = true;
      if (h.a) vrTorp = true;
      if (h.b) vrBoost = true;
    }
    cockpit.setStickInput(rsx, rsy);
    if (trim) cockpit.trimHeight(trim);
    if (sticks >= 2) recenter();
    ship.vrTrigger = vrFire;
    if (vrTorp) ship.torpedoQueued = true;
    if (vrBoost && ship.boost <= 0) ship.boostQueued = true;
    if (keys["q"] || keys["arrowleft"]) yawIn -= 1;
    if (keys["e"] || keys["arrowright"]) yawIn += 1;
    ship.yaw += yawIn * 1.1 * dt;

    // jemné srovnávání rollu, když se netočí
    if (Math.abs(ship.joy.x) < 0.08) ship.roll *= 1 - 0.6 * dt;

    /* --- pohybový model ---
       Loď má ve vesmíru pozici ship.pos a natočení (pitch, yaw, roll).
       Kamera stojí v počátku scény, takže celý vesmír je transformovaný
       inverzně:  p_render = R^-1 * (p_vesmir - ship.pos)
       Díky tomu se loď při zatáčení neposouvá a míření sedí. */
    if (!ship.pos) ship.pos = new V3(0, 0, 0);

    const root = env.root;
    root.rotationQuaternion = null;
    root.rotation.set(ship.pitch, -ship.yaw, -ship.roll);

    const rotM = BABYLON.Matrix.RotationYawPitchRoll(-ship.yaw, ship.pitch, -ship.roll);
    const rotInv = new BABYLON.Matrix();
    rotM.invertToRef(rotInv);

    ship.speed = 22 + split.engines * 78 + ship.boost * 160;

    // dopředu ve vesmíru = R^-1 * +Z
    const fwdU = V3.TransformNormal(BABYLON.Axis.Z, rotInv).normalize();
    if (!ship.freezeDrift) ship.pos.addInPlace(fwdU.scale(ship.speed * dt));

    // T = -W * ship.pos   (W = matice worldRootu, tedy inverz k natočení lodi)
    const t = V3.TransformNormal(ship.pos, rotM).scale(-1);
    root.position.copyFrom(t);

    /* --- střelba --- */
    laserCd -= dt;
    torpCd -= dt;

    let wantLaser = ship.laserHeld || ship.vrTrigger || keys[" "];
    if (ship.fireLaserPulse > 0) {
      ship.fireLaserPulse -= dt;
      wantLaser = true;
    }
    // nepřátelé / ruce: torpédo
    for (const h of hands) {
      if (h.torpPressed && torpCd <= 0) {
        ship.torpedoQueued = true;
      }
    }
    if (keys["f"]) ship.torpedoQueued = true;

    const fireRate = 5 + split.weapons * 9;
    if (wantLaser && laserCd <= 0) {
      laserCd = 1 / fireRate;
      combat.fireLaser();
    }
    if (ship.torpedoQueued) {
      ship.torpedoQueued = false;
      if (torpCd <= 0) {
        torpCd = 1.1;
        combat.fireTorpedo();
      }
    }

    /* --- destrukce --- */
    if (ship.hull <= 0) {
      ship.hull = 100;
      ship.shield = ship.maxShield;
      ship.score = Math.max(0, ship.score - 200);
      ship.roll += 2.2;
      DF.audio.explosion(true);
      flashDamage(1.0);
    }

    /* --- klávesnice: energie --- */
    if (keys["a"]) ship.energy = clamp(ship.energy - dt * 0.6, 0, 1);
    if (keys["d"]) ship.energy = clamp(ship.energy + dt * 0.6, 0, 1);

    /* --- klávesnice: joystick --- */
    if (keys["arrowup"] || keys["w"]) ship.joy.y = -1;
    else if (keys["arrowdown"] || keys["s"]) ship.joy.y = 1;
    else if (!xr || !xr.baseExperience || !xr.baseExperience.sessionManager.inSession) {
      if (!keys["arrowup"] && !keys["w"] && !keys["arrowdown"] && !keys["s"]) {
        // necháme pružinu v cockpit.update
      }
    }
    if (keys["arrowleft"] && !keys["a"]) ship.joy.x = -1;
    else if (keys["arrowright"] && !keys["d"]) ship.joy.x = 1;
  }

  /* ---------------- damage flash ---------------- */
  function flashDamage(power) {
    if (!damageFlashMat) return;
    damageFlashMat.alpha = Math.min(0.75, 0.35 + power * 0.4);
    DF.audio.hit();
  }

  /* ---------------- start ---------------- */
  async function boot() {
    const canvas = document.getElementById("renderCanvas");
    engine = new BABYLON.Engine(canvas, true, {
      stencil: true,
      antialias: true,
      xrCompatible: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });

    scene = new BABYLON.Scene(engine);
    scene.clearColor = new BABYLON.Color4(0.03, 0.02, 0.08, 1);
    scene.skipPointerMovePicking = true;

    camera = new BABYLON.UniversalCamera("cam", new V3(0, 1.15, -0.05), scene);
    camera.minZ = 0.02;
    camera.maxZ = 12000;
    camera.fov = 1.15;
    camera.inputs.clear();

    const hemi = new BABYLON.HemisphericLight("hemi", new V3(0.2, 1, -0.2), scene);
    hemi.intensity = 1.0;
    hemi.diffuse = DF.hex2rgb("#fff2ff");
    hemi.groundColor = DF.hex2rgb("#3a2a55");

    const dl = new BABYLON.DirectionalLight("dl", new V3(-0.5, -0.8, -0.4), scene);
    dl.intensity = 0.55;

    /* --- svět --- */
    env = DF.createEnvironment(scene);

    /* --- kokpit --- */
    cockpit = DF.createCockpit(scene, ship, getHands);

    /* --- damage flash uvnitř kokpitu --- */
    damageFlash = BABYLON.MeshBuilder.CreateSphere("dmgFlash", { diameter: 3.2, segments: 12 }, scene);
    damageFlash.parent = cockpit.root;
    damageFlash.position.set(0, 1.1, 0.1);
    damageFlash.isPickable = false;
    damageFlashMat = new BABYLON.StandardMaterial("dmgMat", scene);
    damageFlashMat.emissiveColor = DF.hex2rgb("#ff6b8a");
    damageFlashMat.diffuseColor = BABYLON.Color3.Black();
    damageFlashMat.disableLighting = true;
    damageFlashMat.alphaMode = BABYLON.Engine.ALPHA_ADD;
    damageFlashMat.alpha = 0;
    damageFlashMat.backFaceCulling = false;
    damageFlash.material = damageFlashMat;

    /* --- boj --- */
    combat = DF.createCombat(scene, env.root, ship, {
      onPlayerHit: (d) => flashDamage(0.5),
      onKill: () => {},
    });

    /* --- XR --- */
    try {
      xr = await scene.createDefaultXRExperienceAsync({
        floorMeshes: [cockpit.floor],
        optionalFeatures: true,
        uiOptions: {
          sessionMode: "immersive-vr",
          referenceSpaceType: "local-floor",
          disableTeleportation: true,
          disablePointerSelection: true,
          disableNearInteraction: true,
        },
      });

      const btn = document.getElementById("vrBtn");
      btn.classList.remove("hidden");
      btn.addEventListener("click", async () => {
        DF.audio.init();
        DF.audio.resume();
        try {
          await xr.baseExperience.enterXRAsync("immersive-vr", "local-floor", xr.renderTarget);
        } catch (e) {
          console.warn("VR start selhal", e);
          alert("VR se nepodařilo spustit: " + (e && e.message ? e.message : e));
        }
      });

      xr.baseExperience.onStateChangedObservable.add((state) => {
        if (state === BABYLON.WebXRState.IN_XR) {
          document.getElementById("overlay").classList.add("hidden");
          // póza hlavy je platná az po par snimcich, proto recentrujeme dvakrat
          setTimeout(recenter, 600);
          setTimeout(recenter, 1800);
          DF.audio.resume();
        } else if (state === BABYLON.WebXRState.NOT_IN_XR) {
          document.getElementById("overlay").classList.remove("hidden");
        }
      });
    } catch (e) {
      console.warn("WebXR není dostupné:", e);
      const btn = document.getElementById("vrBtn");
      btn.textContent = "WebXR není dostupné";
      btn.disabled = true;
    }

    /* --- vstup --- */
    window.addEventListener("keydown", (ev) => {
      keys[ev.key.toLowerCase()] = true;
      if (ev.key === " ") ev.preventDefault();
      if (ev.key.toLowerCase() === "r") recenter();
      DF.audio.init();
      DF.audio.resume();
    });
    window.addEventListener("keyup", (ev) => {
      keys[ev.key.toLowerCase()] = false;
    });
    document.getElementById("deskBtn").addEventListener("click", () => {
      DF.audio.init();
      DF.audio.resume();
      document.getElementById("overlay").classList.add("hidden");
      cockpit.setEyeHeight(1.35);
      camera.rotation.x = 0.15;
    });
    canvas.addEventListener("pointerdown", () => {
      DF.audio.init();
      DF.audio.resume();
    });

    /* --- render loop --- */
    let hudTick = 0;
    scene.onBeforeRenderObservable.add(() => {
      const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);

      updateShip(dt);
      env.update(dt);
      cockpit.update(dt);
      combat.update(dt);

      // blednutí damage flash
      if (damageFlashMat.alpha > 0) {
        damageFlashMat.alpha = Math.max(0, damageFlashMat.alpha - dt * 1.8);
      }

      // lehké otřesy kokpitu po zásahu
      hudTick += dt;
      if (ship.lastHitAt && performance.now() - ship.lastHitAt < 400) {
        cockpit.setShake(Math.sin(hudTick * 90) * 0.008, Math.cos(hudTick * 110) * 0.006);
      } else {
        cockpit.setShake(0, 0);
      }
    });

    // dev hook pro ladění v konzoli
    DF.debug = { scene: scene, engine: engine, camera: camera, env: env, cockpit: cockpit, combat: combat, ship: ship, recenter: recenter, readControllers: readControllers, get xr() { return xr; } };

    engine.runRenderLoop(() => scene.render());
    window.addEventListener("resize", () => engine.resize());

    document.getElementById("loading").classList.add("hidden");
    document.getElementById("overlay").classList.remove("hidden");
  }

  window.addEventListener("DOMContentLoaded", () => {
    boot().catch((e) => {
      console.error(e);
      const l = document.getElementById("loading");
      if (l) l.textContent = "Chyba startu: " + e.message;
    });
  });
})();
