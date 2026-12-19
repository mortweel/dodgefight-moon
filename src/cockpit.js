/* ============================================================
   cockpit.js — kokpit stíhačky
   - virtuální knipl (chytitelný rukou v gripu)
   - posuvník přesměrování energie: štíty <-> motory <-> zbraně
   - tlačítka na palubce (šťouchat prstem)
   - maňásek pro štěstí na šňůrce (kyvadlo, dá se do něj šťouchat)
   - obrazovka s HUDem (DynamicTexture)
   ============================================================ */
(function () {
  const DF = (window.DF = window.DF || {});
  const V3 = BABYLON.Vector3;

  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------- stavební zkratky ---------- */
  function box(scene, name, w, h, d, color, opts) {
    const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    DF.paint(m, color, opts);
    return m;
  }
  function cyl(scene, name, h, dTop, dBot, color, opts) {
    const m = BABYLON.MeshBuilder.CreateCylinder(name, { height: h, diameterTop: dTop, diameterBottom: dBot, tessellation: 24 }, scene);
    DF.paint(m, color, opts);
    return m;
  }
  function ball(scene, name, d, color, opts) {
    const m = BABYLON.MeshBuilder.CreateSphere(name, { diameter: d, segments: 16 }, scene);
    DF.paint(m, color, opts);
    return m;
  }
  function torus(scene, name, d, th, color, opts) {
    const m = BABYLON.MeshBuilder.CreateTorus(name, { diameter: d, thickness: th, tessellation: 32 }, scene);
    DF.paint(m, color, opts);
    return m;
  }

  DF.createCockpit = function (scene, ship, getHands) {
    const P = DF.palette;
    const root = new BABYLON.TransformNode("cockpitRoot", scene);
    const parts = [];
    const add = (m) => {
      m.parent = root;
      parts.push(m);
      return m;
    };

    /* ============ PODLAHA A SEDAČKA ============ */
    const floor = add(box(scene, "cockpitFloor", 1.7, 0.08, 1.5, P.hull2, { bands: 3 }));
    floor.position.set(0, -0.04, 0.1);

    const seat = add(box(scene, "seat", 0.62, 0.12, 0.5, P.hull3, { bands: 3 }));
    seat.position.set(0, 0.62, -0.18);

    const back = add(box(scene, "seatBack", 0.62, 0.7, 0.12, P.hull3, { bands: 3 }));
    back.position.set(0, 1.0, -0.44);
    back.rotation.x = -0.16;

    // záda sedačky - dva pruhy pro komiksový detail
    [-0.18, 0.18].forEach((x, i) => {
      const s = add(box(scene, "seatStripe" + i, 0.09, 0.6, 0.03, P.trim, { bands: 3 }));
      s.position.set(x, 1.0, -0.38);
      s.rotation.x = -0.16;
    });

    /* ============ PALUBKA ============ */
    const dash = add(box(scene, "dashboard", 1.22, 0.13, 0.46, P.hull, { bands: 4 }));
    dash.position.set(0, 0.96, 0.58);
    dash.rotation.x = -0.22;

    const dashLip = add(box(scene, "dashLip", 1.26, 0.05, 0.06, P.trim, { bands: 3 }));
    dashLip.position.set(0, 1.02, 0.78);
    dashLip.rotation.x = -0.22;

    // středový tunel
    const tunnel = add(box(scene, "tunnel", 0.3, 0.16, 0.72, P.hull2, { bands: 3 }));
    tunnel.position.set(0, 0.74, 0.18);

    /* ============ OBRAZOVKA ============ */
    const screenW = 0.42,
      screenH = 0.24;
    const screen = add(box(scene, "screenBezel", screenW + 0.05, screenH + 0.05, 0.02, P.dark, { bands: 3 }));
    screen.position.set(-0.26, 1.055, 0.5);
    screen.rotation.x = -0.22;

    const screenFace = BABYLON.MeshBuilder.CreatePlane("screenFace", { width: screenW, height: screenH }, scene);
    screenFace.parent = root;
    screenFace.position.set(-0.26, 1.062, 0.515);
    screenFace.rotation.x = -0.22;
    screenFace.isPickable = false;

    const hudTex = new BABYLON.DynamicTexture("hud", { width: 640, height: 366 }, scene, false);
    const hudCtx = hudTex.getContext();
    const hudMat = new BABYLON.StandardMaterial("hudMat", scene);
    hudMat.diffuseTexture = hudTex;
    hudMat.emissiveTexture = hudTex;
    hudMat.disableLighting = true;
    hudMat.specularColor = BABYLON.Color3.Black();
    screenFace.material = hudMat;
    parts.push(screen, screenFace);

    /* ============ ENERGETICKÝ POSUVNÍK ============ */
    const sliderX = 0.34;
    const sliderBase = add(box(scene, "sliderBase", 0.11, 0.02, 0.3, P.dark, { bands: 3 }));
    sliderBase.position.set(sliderX, 1.035, 0.53);
    sliderBase.rotation.x = -0.22;

    const rail = add(box(scene, "sliderRail", 0.045, 0.016, 0.26, P.hull2, { bands: 3 }));
    rail.position.set(sliderX, 1.045, 0.53);
    rail.rotation.x = -0.22;

    // tři barevné zóny na dráze (štíty / motory / zbraně)
    const zoneCols = [P.mint, P.lav, P.pink];
    const zoneZ = [-0.09, 0, 0.09];
    zoneZ.forEach((dz, i) => {
      const z = add(box(scene, "zone" + i, 0.05, 0.005, 0.082, zoneCols[i], { bands: 2, outline: false }));
      z.position.set(sliderX, 1.055, 0.53 + dz);
      z.rotation.x = -0.22;
    });

    const knob = add(ball(scene, "sliderKnob", 0.075, P.trim, { bands: 3 }));
    knob.scaling.set(1.25, 0.75, 1.0);
    const KNOB_MIN = 0.53 - 0.1;
    const KNOB_MAX = 0.53 + 0.1;
    function placeKnob(v) {
      knob.position.set(sliderX, 1.062, KNOB_MIN + (KNOB_MAX - KNOB_MIN) * v);
    }
    placeKnob(0.5);

    const sliderLabel = add(box(scene, "sliderLabel", 0.1, 0.006, 0.02, P.mint, { bands: 2, outline: false }));
    sliderLabel.position.set(sliderX - 0.07, 1.045, 0.44);

    /* ============ TLAČÍTKA ============ */
    const buttons = [];
    function makeButton(name, x, color, action, label) {
      const b = add(box(scene, "btn_" + name, 0.085, 0.028, 0.085, color, { bands: 3 }));
      b.position.set(x, 1.045, 0.66);
      b.rotation.x = -0.22;
      const cap = add(box(scene, "btnCap_" + name, 0.06, 0.012, 0.06, P.trim, { bands: 2, outline: false }));
      cap.parent = b;
      cap.position.set(0, 0.021, 0);
      const rec = { mesh: b, cap: cap, action: action, name: name, label: label, cooldown: 0, pressed: 0, baseY: b.position.y };
      buttons.push(rec);
      return rec;
    }

    makeButton("laser", 0.08, P.mint, "laser", "LASER");
    makeButton("torp", 0.185, P.pink, "torp", "TORPÉDO");
    makeButton("boost", 0.29, P.lav, "boost", "TURBO");

    /* ============ KNIPL ============ */
    const joyBase = add(cyl(scene, "joyBase", 0.06, 0.2, 0.26, P.hull2, { bands: 3 }));
    joyBase.position.set(0, 0.77, 0.3);

    const joyRing = add(torus(scene, "joyRing", 0.26, 0.022, P.trim, { bands: 3 }));
    joyRing.position.set(0, 0.80, 0.3);

    const joyPivot = new BABYLON.TransformNode("joyPivot", scene);
    joyPivot.parent = root;
    joyPivot.position.set(0, 0.81, 0.3);

    const joyShaft = cyl(scene, "joyShaft", 0.2, 0.028, 0.038, P.metal, { bands: 3 });
    joyShaft.parent = joyPivot;
    joyShaft.position.set(0, 0.1, 0);

    const joyGrip = ball(scene, "joyGrip", 0.085, P.hull3, { bands: 3 });
    joyGrip.parent = joyPivot;
    joyGrip.position.set(0, 0.2, 0);
    joyGrip.scaling.set(1, 1.15, 1);

    const joyTop = add(box(scene, "joyTopBtn", 0.035, 0.02, 0.035, P.pink, { bands: 2, outline: false }));
    joyTop.parent = joyGrip;
    joyTop.position.set(0, 0.058, 0);

    // držák plynu vlevo
    const throttle = add(box(scene, "throttle", 0.07, 0.05, 0.16, P.hull2, { bands: 3 }));
    throttle.position.set(-0.46, 0.78, 0.3);

    /* ============ KABINOVÝ RÁM ============ */
    // boční nosníky
    [-1, 1].forEach((s, i) => {
      const rail2 = add(box(scene, "sideRail" + i, 0.1, 0.1, 1.5, P.hull, { bands: 4 }));
      rail2.position.set(s * 0.74, 0.98, 0.05);
      rail2.rotation.x = 0.02;

      const pad = add(box(scene, "armrest" + i, 0.16, 0.06, 0.42, P.hull3, { bands: 3 }));
      pad.position.set(s * 0.62, 0.82, 0.2);
    });

    // oblouky kabiny
    const arch1 = add(torus(scene, "archFront", 1.46, 0.075, P.hull, { bands: 4 }));
    arch1.position.set(0, 0.98, 0.72);
    arch1.rotation.x = Math.PI / 2;

    const arch2 = add(torus(scene, "archBack", 1.5, 0.075, P.hull2, { bands: 4 }));
    arch2.position.set(0, 0.98, -0.42);
    arch2.rotation.x = Math.PI / 2;

    // střecha
    const roof = add(box(scene, "roof", 0.9, 0.06, 0.7, P.hull2, { bands: 4 }));
    roof.position.set(0, 1.46, 0.1);

    // přední sklo (jemný nádech)
    const glass = BABYLON.MeshBuilder.CreateBox("glass", { width: 1.35, height: 0.55, depth: 0.02 }, scene);
    glass.parent = root;
    glass.position.set(0, 1.28, 0.72);
    glass.rotation.x = -0.28;
    glass.isPickable = false;
    const glassMat = new BABYLON.StandardMaterial("glassMat", scene);
    glassMat.diffuseColor = DF.hex2rgb("#bfe9ff");
    glassMat.emissiveColor = DF.hex2rgb("#8fd6ff").scale(0.25);
    glassMat.alpha = 0.1;
    glassMat.specularPower = 128;
    glassMat.backFaceCulling = false;
    glass.material = glassMat;
    parts.push(glass);

    // střešní světla
    [-0.3, 0.3].forEach((x, i) => {
      const l = add(ball(scene, "roofLight" + i, 0.07, P.sun, { bands: 2, outline: false, emissive: 0.8 }));
      l.position.set(x, 1.42, 0.4);
    });

    // pár samolepek pro štěstí
    const sticker = add(box(scene, "sticker", 0.12, 0.12, 0.008, P.pink, { bands: 2, outlineWidth: 0.006 }));
    sticker.position.set(-0.5, 1.03, 0.62);
    sticker.rotation.set(-0.22, 0.4, 0.2);

    /* ============ MAŇÁSEK PRO ŠTĚSTÍ ============ */
    const mascotAnchor = new V3(0.33, 1.4, 0.34);
    const stringLen = 0.26;

    const stringMesh = cyl(scene, "mascotString", 1, 0.006, 0.006, P.dark, { bands: 2, outline: false });
    stringMesh.parent = root;
    stringMesh.isPickable = false;

    const mascot = new BABYLON.TransformNode("mascot", scene);
    mascot.parent = root;

    const mBody = ball(scene, "mascotBody", 0.13, P.pink, { bands: 4, outlineWidth: 0.008 });
    mBody.parent = mascot;
    mBody.scaling.set(1, 0.92, 0.9);

    const mBelly = ball(scene, "mascotBelly", 0.085, P.trim, { bands: 3, outline: false });
    mBelly.parent = mascot;
    mBelly.position.set(0, -0.015, 0.045);
    mBelly.scaling.set(1, 0.9, 0.5);

    // ouška
    [-1, 1].forEach((s, i) => {
      const ear = cyl(scene, "mascotEar" + i, 0.06, 0.005, 0.045, P.lav, { bands: 3, outlineWidth: 0.006 });
      ear.parent = mascot;
      ear.position.set(s * 0.042, 0.062, 0);
      ear.rotation.z = s * 0.32;
    });

    // oči
    [-1, 1].forEach((s, i) => {
      const eye = ball(scene, "mascotEye" + i, 0.032, "#ffffff", { bands: 2, outline: false });
      eye.parent = mascot;
      eye.position.set(s * 0.028, 0.014, 0.058);
      const pupil = ball(scene, "mascotPupil" + i, 0.016, P.ink, { bands: 2, outline: false });
      pupil.parent = mascot;
      pupil.position.set(s * 0.028, 0.014, 0.072);
    });

    // malá anténka
    const antenna = cyl(scene, "mascotAntenna", 0.05, 0.004, 0.004, P.mint, { bands: 2, outline: false });
    antenna.parent = mascot;
    antenna.position.set(0, 0.078, 0);
    const antennaTip = ball(scene, "mascotTip", 0.018, P.mint, { bands: 2, outline: false, emissive: 0.9 });
    antennaTip.parent = mascot;
    antennaTip.position.set(0, 0.104, 0);

    // kyvadlová fyzika
    const pend = { theta: 0.05, phi: -0.03, vTheta: 0, vPhi: 0 };

    function updateMascot(dt) {
      // gravitace + tlumení
      const g = 22.0;
      pend.vTheta += (-g / stringLen) * Math.sin(pend.theta) * dt;
      pend.vPhi += (-g / stringLen) * Math.sin(pend.phi) * dt;
      pend.vTheta *= 1 - 1.4 * dt;
      pend.vPhi *= 1 - 1.4 * dt;
      pend.theta += pend.vTheta * dt;
      pend.phi += pend.vPhi * dt;

      const x = mascotAnchor.x + Math.sin(pend.phi) * stringLen;
      const z = mascotAnchor.z + Math.sin(pend.theta) * stringLen;
      const y = mascotAnchor.y - Math.sqrt(Math.max(0.0001, stringLen * stringLen - (x - mascotAnchor.x) ** 2 - (z - mascotAnchor.z) ** 2));
      mascot.position.set(x, y, z);

      // šňůrka mezi kotvou a maňáskem
      const mid = new V3((mascotAnchor.x + x) / 2, (mascotAnchor.y + y) / 2, (mascotAnchor.z + z) / 2);
      const len = V3.Distance(mascotAnchor, new V3(x, y, z));
      stringMesh.position.copyFrom(mid);
      stringMesh.scaling.y = len;
      stringMesh.rotationQuaternion = BABYLON.Quaternion.FromLookDirectionLH(new V3(x, y, z).subtract(mascotAnchor).normalize(), BABYLON.Axis.Y);
      // cylinder má osu v Y -> otočíme ho do směru šňůrky
      const dir = new V3(x, y, z).subtract(mascotAnchor).normalize();
      const axis = V3.Cross(BABYLON.Axis.Y, dir);
      const angle = Math.acos(BABYLON.Scalar.Clamp(V3.Dot(BABYLON.Axis.Y, dir), -1, 1));
      if (axis.lengthSquared() > 1e-6) {
        stringMesh.rotationQuaternion = BABYLON.Quaternion.RotationAxis(axis.normalize(), angle);
      } else {
        stringMesh.rotationQuaternion = BABYLON.Quaternion.Identity();
      }
    }

    /* ============ POZICE KOKPITU ============ */
    // základová pozice, do které se přičítá otřes; díky tomu recentrování nesmí
    // mazat otřesy a otřesy nesmí rozjet kokpit z místa
    const basePos = new V3(0, -0.22, 0);
    let shakeX = 0, shakeZ = 0;
    let stickIn = { x: 0, y: 0 };

    // palubka je v lokálních souřadnicích kolem y = 1.045
    const DASH_Y = 1.045;
    const EYE_ABOVE_DASH = 0.33;

    function setEyeHeight(headY) {
      basePos.y = BABYLON.Scalar.Clamp(headY - DASH_Y - EYE_ABOVE_DASH, -0.9, 0.9);
    }
    function trimHeight(dy) {
      basePos.y = BABYLON.Scalar.Clamp(basePos.y + dy, -1.2, 1.2);
    }
    // posadí kokpit tak, aby hráč seděl v jeho středu
    function centerOn(head) {
      if (!head) return;
      basePos.x = head.x;
      basePos.z = head.z + 0.18;
      setEyeHeight(head.y);
    }
    function setShake(sx, sz) { shakeX = sx; shakeZ = sz; }
    function setStickInput(x, y) { stickIn.x = x || 0; stickIn.y = y || 0; }

    /* ============ INTERAKCE ============ */
    const grabbed = { joystick: null, slider: null };
    const handVel = new Map();
    const worldMatrixInv = () => BABYLON.Matrix.Invert(root.computeWorldMatrix(true));
    const tmpLocal = new V3();

    function toLocal(p) {
      return V3.TransformCoordinates(p, worldMatrixInv());
    }

    function pokeDistance(tipPos, node, radius) {
      return V3.Distance(tipPos, node.getAbsolutePosition()) < radius;
    }

    function pressButton(rec) {
      if (rec.cooldown > 0) return;
      rec.cooldown = 0.35;
      rec.pressed = 0.12;
      DF.audio.click();
      if (rec.action === "laser") ship.fireLaserPulse = 0.35;
      else if (rec.action === "torp") ship.torpedoQueued = true;
      else if (rec.action === "boost") ship.boostQueued = true;
    }

    function handleHands(dt) {
      const hands = getHands ? getHands() : [];

      // úklid grabů, když ruka zmizí nebo pustí trigger
      for (const key of ["joystick", "slider"]) {
        const h = grabbed[key];
        if (h && (!hands.find((x) => x.id === h.id) || !h.grab)) grabbed[key] = null;
      }

      for (const hand of hands) {
        if (!hand.pos) continue; // ovladač bez platné pózy přeskočíme
        // rychlost ruky pro šťouchání
        const prev = handVel.get(hand.id);
        if (prev) {
          const v = hand.pos.subtract(prev).scale(1 / Math.max(dt, 0.001));
          hand.velocity = v;
        } else {
          hand.velocity = V3.Zero();
        }
        handVel.set(hand.id, hand.pos.clone());

        const local = toLocal(hand.pos);

        /* --- knipl --- */
        if (!grabbed.joystick && hand.grab && V3.Distance(hand.pos, joyGrip.getAbsolutePosition()) < 0.28) {
          grabbed.joystick = hand;
          DF.audio.click();
        }
        /* --- posuvník --- */
        if (!grabbed.slider && hand.grab && V3.Distance(hand.pos, knob.getAbsolutePosition()) < 0.19) {
          grabbed.slider = hand;
          DF.audio.click();
        }

        /* --- šťouchání tlačítek a maňáska --- */
        if (!hand.trigger) {
          for (const rec of buttons) {
            if (pokeDistance(hand.pos, rec.mesh, 0.11)) pressButton(rec);
          }
          if (pokeDistance(hand.pos, mascot, 0.14)) {
            if (!hand._mascotCd || hand._mascotCd <= 0) {
              hand._mascotCd = 0.5;
              const sp = V3.Dot(hand.velocity || V3.Zero(), new V3(1, 0, 1));
              pend.vTheta += BABYLON.Scalar.Clamp(sp * 0.02, -3, 3) + rnd(-0.6, 0.6);
              pend.vPhi += rnd(-1.4, 1.4);
              DF.audio.squeak();
            }
          }
        }
        if (hand._mascotCd) hand._mascotCd -= dt;
      }

      /* --- aplikace kniplu --- */
      if (grabbed.joystick) {
        const local = toLocal(grabbed.joystick.pos);
        const maxR = 0.1;
        let dx = BABYLON.Scalar.Clamp((local.x - 0) / maxR, -1, 1);
        let dz = BABYLON.Scalar.Clamp((local.z - 0.3) / maxR, -1, 1);
        const len = Math.sqrt(dx * dx + dz * dz);
        if (len > 1) {
          dx /= len;
          dz /= len;
        }
        ship.joy.x += (dx - ship.joy.x) * Math.min(1, dt * 18);
        ship.joy.y += (dz - ship.joy.y) * Math.min(1, dt * 18);
      } else {
        // pružina: bez držení kniplu se vrací do středu, ve VR míří za páčkou
        const tx = Math.abs(stickIn.x) > 0.12 ? stickIn.x : 0;
        const ty = Math.abs(stickIn.y) > 0.12 ? stickIn.y : 0;
        ship.joy.x += (tx - ship.joy.x) * Math.min(1, dt * 6);
        ship.joy.y += (ty - ship.joy.y) * Math.min(1, dt * 6);
      }

      // vizuál kniplu
      joyPivot.rotation.z = -ship.joy.x * 0.55;
      joyPivot.rotation.x = ship.joy.y * 0.55;

      /* --- aplikace posuvníku --- */
      if (grabbed.slider) {
        const local = toLocal(grabbed.slider.pos);
        const v = BABYLON.Scalar.Clamp((local.z - KNOB_MIN) / (KNOB_MAX - KNOB_MIN), 0, 1);
        ship.energy += (v - ship.energy) * Math.min(1, dt * 20);
      }
      placeKnob(ship.energy);

      /* --- animace tlačítek --- */
      for (const rec of buttons) {
        if (rec.cooldown > 0) rec.cooldown -= dt;
        if (rec.pressed > 0) {
          rec.pressed -= dt;
          rec.mesh.position.y = rec.baseY - 0.008;
        } else {
          rec.mesh.position.y = rec.baseY;
        }
      }

      updateMascot(dt);
    }

    /* ============ HUD NA OBRAZOVCE ============ */
    let hudTimer = 0;
    function drawHud() {
      const c = hudCtx;
      const W = 640,
        H = 366;
      c.clearRect(0, 0, W, H);
      c.fillStyle = "#0d1730";
      c.fillRect(0, 0, W, H);

      // mřížka
      c.strokeStyle = "rgba(140,240,210,0.10)";
      c.lineWidth = 1;
      for (let x = 0; x < W; x += 32) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, H);
        c.stroke();
      }
      for (let y = 0; y < H; y += 32) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(W, y);
        c.stroke();
      }

      const e = ship.energy;
      const shields = BABYLON.Scalar.Clamp(1 - 2 * e, 0, 1);
      const engines = 1 - Math.abs(2 * e - 1);
      const weapons = BABYLON.Scalar.Clamp(2 * e - 1, 0, 1);

      // nadpisy
      c.font = "bold 22px monospace";
      c.fillStyle = "#8ef0d2";
      c.fillText("DODGEFIGHT", 18, 32);
      c.fillStyle = "#ff9ecb";
      c.textAlign = "right";
      c.fillText("VLNA " + ship.wave, W - 18, 32);
      c.textAlign = "left";

      // energie - tři pruhy
      const bars = [
        ["ŠTÍTY", shields, "#8ef0d2"],
        ["MOTORY", engines, "#c3a9ff"],
        ["ZBRANĚ", weapons, "#ff9ecb"],
      ];
      bars.forEach((b, i) => {
        const y = 70 + i * 40;
        c.fillStyle = "rgba(255,255,255,0.12)";
        c.fillRect(150, y, 300, 22);
        c.fillStyle = b[2];
        c.fillRect(150, y, 300 * b[1], 22);
        c.font = "bold 17px monospace";
        c.fillStyle = "#e8e3f5";
        c.fillText(b[0], 18, y + 17);
        c.fillText(Math.round(b[1] * 100) + "%", 462, y + 17);
      });

      // trup a štít
      c.font = "bold 17px monospace";
      c.fillStyle = "#e8e3f5";
      c.fillText("TRUP", 18, 210);
      c.fillStyle = "rgba(255,255,255,0.12)";
      c.fillRect(150, 194, 300, 18);
      c.fillStyle = ship.hull > 35 ? "#ffd79a" : "#ff7a8a";
      c.fillRect(150, 194, 300 * (ship.hull / 100), 18);

      c.fillStyle = "#e8e3f5";
      c.fillText("ŠTÍT", 18, 240);
      c.fillStyle = "rgba(255,255,255,0.12)";
      c.fillRect(150, 224, 300, 18);
      c.fillStyle = "#a8f6ff";
      c.fillRect(150, 224, 300 * (ship.shield / Math.max(1, ship.maxShield)), 18);

      // skóre
      c.font = "bold 26px monospace";
      c.fillStyle = "#ffd79a";
      c.fillText("SKÓRE " + ship.score, 18, 320);
      c.textAlign = "right";
      c.font = "bold 20px monospace";
      c.fillStyle = "#c3a9ff";
      c.fillText("RYCHLOST " + Math.round(ship.speed * 10) + " M/S", W - 18, 320);
      c.textAlign = "left";

      // zaměřovač
      c.strokeStyle = "rgba(168,246,255,0.5)";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(W / 2, H / 2, 26, 0, Math.PI * 2);
      c.stroke();

      hudTex.update();
    }

    /* ============ UPDATE ============ */
    function update(dt) {
      shakeX *= 0.82;
      shakeZ *= 0.82;
      root.position.set(basePos.x + shakeX, basePos.y, basePos.z + shakeZ);
      handleHands(dt);
      hudTimer -= dt;
      if (hudTimer <= 0) {
        hudTimer = 0.1;
        drawHud();
      }
    }

    /** Posazení kokpitu podle výšky očí hráče. */
    function calibrate(headY) { setEyeHeight(headY); }

    drawHud();

    return {
      root: root,
      update: update,
      calibrate: calibrate,
      setEyeHeight: setEyeHeight,
      trimHeight: trimHeight,
      centerOn: centerOn,
      setShake: setShake,
      setStickInput: setStickInput,
      floor: floor,
      getEnergySplit: function () {
        const e = ship.energy;
        return {
          shields: BABYLON.Scalar.Clamp(1 - 2 * e, 0, 1),
          engines: 1 - Math.abs(2 * e - 1),
          weapons: BABYLON.Scalar.Clamp(2 * e - 1, 0, 1),
        };
      },
    };
  };
})();
