/* ============================================================
   environment.js — vesmír: hvězdy, mlhoviny, planety,
   rozpadlý měsíc (megaatomovka) a trosky.
   Vše je uvnitř worldRoot, takže rotace lodi = rotace světa.
   ============================================================ */
(function () {
  const DF = (window.DF = window.DF || {});

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  /* ---------------- procedurální textury ---------------- */

  function starTexture(scene) {
    const w = 2048,
      h = 1024;
    const tex = new BABYLON.DynamicTexture("starsTex", { width: w, height: h }, scene, false);
    const ctx = tex.getContext();

    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#0a0a1c");
    g.addColorStop(0.45, "#12102b");
    g.addColorStop(0.75, "#1a1233");
    g.addColorStop(1, "#0b0a1d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // mlžné šmouhy na pozadí
    for (let i = 0; i < 40; i++) {
      const x = rnd(0, w),
        y = rnd(0, h),
        r = rnd(80, 340);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = pick(["120,90,180", "90,150,190", "170,110,160", "80,120,160"]);
      rg.addColorStop(0, "rgba(" + c + ",0.10)");
      rg.addColorStop(1, "rgba(" + c + ",0)");
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // hvězdy
    for (let i = 0; i < 2600; i++) {
      const x = rnd(0, w),
        y = rnd(0, h),
        r = Math.random() < 0.94 ? rnd(0.4, 1.3) : rnd(1.4, 2.6);
      const a = rnd(0.25, 1);
      const tint = Math.random();
      ctx.fillStyle =
        tint < 0.15
          ? "rgba(255,225,190," + a + ")"
          : tint < 0.3
          ? "rgba(190,225,255," + a + ")"
          : "rgba(255,255,255," + a + ")";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    tex.update();
    return tex;
  }

  function nebulaTexture(scene, seed, c1, c2) {
    const s = 512;
    const tex = new BABYLON.DynamicTexture("neb" + seed, { width: s, height: s }, scene, false);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, s, s);

    // pár překrývajících se obláčků = komiksová mlhovina
    for (let i = 0; i < 26; i++) {
      const x = rnd(s * 0.2, s * 0.8),
        y = rnd(s * 0.2, s * 0.8),
        r = rnd(s * 0.08, s * 0.34);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, c1 + "0.30)");
      rg.addColorStop(0.55, c2 + "0.12)");
      rg.addColorStop(1, c2 + "0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // hvězdičky uvnitř mlhoviny
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = "rgba(255,255,255," + rnd(0.2, 0.8) + ")";
      ctx.beginPath();
      ctx.arc(rnd(0, s), rnd(0, s), rnd(0.5, 1.6), 0, Math.PI * 2);
      ctx.fill();
    }

    tex.update();
    tex.hasAlpha = true;
    return tex;
  }

  function planetTexture(scene, base, accent, seed) {
    const w = 512,
      h = 256;
    const tex = new BABYLON.DynamicTexture("planet" + seed, { width: w, height: h }, scene, false);
    const ctx = tex.getContext();
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // pásy
    let y = 0;
    while (y < h) {
      const bh = rnd(6, 26);
      ctx.fillStyle = Math.random() < 0.55 ? accent : base;
      ctx.globalAlpha = rnd(0.25, 0.85);
      ctx.fillRect(0, y, w, bh);
      y += bh;
    }
    ctx.globalAlpha = 1;

    // skvrny
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? accent : "#ffffff";
      ctx.globalAlpha = rnd(0.08, 0.28);
      ctx.beginPath();
      ctx.ellipse(rnd(0, w), rnd(0, h), rnd(6, 40), rnd(4, 14), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    tex.update();
    return tex;
  }

  function moonTexture(scene) {
    const s = 1024;
    const tex = new BABYLON.DynamicTexture("moonTex", { width: s, height: s }, scene, false);
    const ctx = tex.getContext();
    ctx.fillStyle = DF.palette.moon;
    ctx.fillRect(0, 0, s, s);

    // moře
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = DF.palette.moonDark;
      ctx.globalAlpha = rnd(0.25, 0.5);
      ctx.beginPath();
      ctx.ellipse(rnd(0, s), rnd(0, s), rnd(40, 150), rnd(30, 110), rnd(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // krátery v komiksovém stylu
    for (let i = 0; i < 90; i++) {
      const x = rnd(0, s),
        y = rnd(0, s),
        r = rnd(6, 34);
      ctx.fillStyle = "rgba(120,105,155,0.55)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = Math.max(1.5, r * 0.16);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    tex.update();
    return tex;
  }

  function dotTexture(scene) {
    const s = 64;
    const tex = new BABYLON.DynamicTexture("dot", { width: s, height: s }, scene, false);
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.4, "rgba(255,255,255,0.7)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    tex.update();
    tex.hasAlpha = true;
    return tex;
  }

  /* ---------------- stavba světa ---------------- */

  DF.createEnvironment = function (scene) {
    const root = new BABYLON.TransformNode("worldRoot", scene);
    const disposables = [];
    const chunkData = [];
    let embers = null;

    /* --- hvězdná obloha --- */
    const sky = BABYLON.MeshBuilder.CreateSphere("sky", { diameter: 9000, segments: 24, sideOrientation: BABYLON.Mesh.BACKSIDE }, scene);
    sky.parent = root;
    const skyMat = new BABYLON.StandardMaterial("skyMat", scene);
    skyMat.diffuseTexture = starTexture(scene);
    skyMat.emissiveTexture = skyMat.diffuseTexture;
    skyMat.disableLighting = true;
    skyMat.specularColor = BABYLON.Color3.Black();
    sky.material = skyMat;
    sky.infiniteDistance = true;
    sky.isPickable = false;
    disposables.push(sky, skyMat);

    /* --- mlhoviny --- */
    const nebCols = [
      ["rgba(255,150,205,", "rgba(200,140,255,"],
      ["rgba(140,240,215,", "rgba(120,180,255,"],
      ["rgba(200,170,255,", "rgba(255,180,220,"],
      ["rgba(255,215,155,", "rgba(255,150,180,"],
    ];
    for (let i = 0; i < 9; i++) {
      const size = rnd(1600, 3400);
      const plane = BABYLON.MeshBuilder.CreatePlane("neb" + i, { size: size }, scene);
      plane.parent = root;
      const dir = rnd(0, Math.PI * 2);
      const dist = rnd(2600, 4200);
      plane.position.set(Math.cos(dir) * dist, rnd(-900, 900), Math.sin(dir) * dist);
      plane.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
      plane.isPickable = false;

      const cols = nebCols[i % nebCols.length];
      const mat = new BABYLON.StandardMaterial("nebMat" + i, scene);
      const tex = nebulaTexture(scene, i, cols[0], cols[1]);
      mat.diffuseTexture = tex;
      mat.emissiveTexture = tex;
      mat.opacityTexture = tex;
      mat.disableLighting = true;
      mat.alphaMode = BABYLON.Engine.ALPHA_ADD;
      mat.backFaceCulling = false;
      mat.specularColor = BABYLON.Color3.Black();
      plane.material = mat;
      disposables.push(plane, mat, tex);
    }

    /* --- planety --- */
    const planetDefs = [
      { color: "#c3a9ff", accent: "#e7d9ff", size: 520, dist: 3000, y: 520, ring: true },
      { color: "#8ef0d2", accent: "#d6fff4", size: 340, dist: 3400, y: -420, ring: false },
      { color: "#ffb8d4", accent: "#ffe3ef", size: 260, dist: 2800, y: 260, ring: false },
      { color: "#ffd79a", accent: "#fff1d6", size: 190, dist: 3600, y: -700, ring: false },
    ];

    planetDefs.forEach((def, i) => {
      const planet = BABYLON.MeshBuilder.CreateSphere("planet" + i, { diameter: def.size, segments: 32 }, scene);
      planet.parent = root;
      const ang = rnd(0, Math.PI * 2);
      planet.position.set(Math.cos(ang) * def.dist, def.y, Math.sin(ang) * def.dist);
      planet.rotation.z = rnd(-0.4, 0.4);
      planet.isPickable = false;

      const mat = new BABYLON.StandardMaterial("planetMat" + i, scene);
      const tex = planetTexture(scene, def.color, def.accent, i);
      mat.diffuseTexture = tex;
      mat.emissiveTexture = tex;
      mat.emissiveColor = DF.hex2rgb(def.color).scale(0.55);
      mat.specularColor = BABYLON.Color3.Black();
      mat.diffuseColor = BABYLON.Color3.White();
      planet.material = mat;
      DF.ink(planet, def.size * 0.004, DF.palette.ink);
      disposables.push(planet, mat, tex);

      if (def.ring) {
        const ring = BABYLON.MeshBuilder.CreateDisc("ring" + i, { radius: def.size * 1.05, tessellation: 64 }, scene);
        ring.parent = planet;
        ring.rotation.x = Math.PI / 2.1;
        ring.scaling.y = 0.28;
        ring.isPickable = false;
        const rmat = new BABYLON.StandardMaterial("ringMat" + i, scene);
        const rt = new BABYLON.DynamicTexture("ringTex", { width: 512, height: 64 }, scene, false);
        const rctx = rt.getContext();
        rctx.clearRect(0, 0, 512, 64);
        for (let k = 0; k < 512; k++) {
          const a = 0.08 + 0.4 * Math.abs(Math.sin(k * 0.09)) * Math.random();
          rctx.fillStyle = "rgba(255,240,220," + a + ")";
          rctx.fillRect(k, 0, 1, 64);
        }
        rt.update();
        rt.hasAlpha = true;
        rmat.diffuseTexture = rt;
        rmat.opacityTexture = rt;
        rmat.emissiveTexture = rt;
        rmat.disableLighting = true;
        rmat.alphaMode = BABYLON.Engine.ALPHA_ADD;
        rmat.backFaceCulling = false;
        ring.material = rmat;
        disposables.push(ring, rmat, rt);
      }
    });

    /* --- rozpadlý měsíc --- */
    const moonRoot = new BABYLON.TransformNode("moonRoot", scene);
    moonRoot.parent = root;
    moonRoot.position.set(140, -260, 1900);
    moonRoot.rotation.set(0.2, -0.6, 0.1);

    const MOON_D = 620;
    const moonGeo = BABYLON.MeshBuilder.CreateSphere("moonGeo", { diameter: MOON_D, segments: 40 }, scene);
    const moonMat = new BABYLON.StandardMaterial("moonMat", scene);
    const mtex = moonTexture(scene);
    moonMat.diffuseTexture = mtex;
    moonMat.emissiveTexture = mtex;
    moonMat.emissiveColor = DF.hex2rgb(DF.palette.moon).scale(0.5);
    moonMat.specularColor = BABYLON.Color3.Black();

    // vykousnutí megaatomovkou — CSG odčítání
    let moonMesh;
    try {
      const bite = BABYLON.MeshBuilder.CreateSphere("bite", { diameter: MOON_D * 0.78, segments: 24 }, scene);
      bite.position.set(70, 90, 190);
      bite.computeWorldMatrix(true);
      moonGeo.computeWorldMatrix(true);
      const csg = BABYLON.CSG.FromMesh(moonGeo).subtract(BABYLON.CSG.FromMesh(bite));
      moonMesh = csg.toMesh("brokenMoon", moonMat, scene, false);
      moonMesh.rotationQuaternion = null;
      bite.dispose();
      moonGeo.dispose();
    } catch (e) {
      console.warn("CSG selhalo, používám celou kouli", e);
      moonMesh = moonGeo;
      moonMesh.material = moonMat;
    }
    moonMesh.parent = moonRoot;
    moonMesh.isPickable = false;
    DF.ink(moonMesh, 2.2, "#4a3a63");
    disposables.push(moonMesh, moonMat, mtex);

    // jizva po výbuchu — aditivní žhavá plocha
    const scar = BABYLON.MeshBuilder.CreateDisc("scar", { radius: MOON_D * 0.42, tessellation: 48 }, scene);
    scar.parent = moonRoot;
    scar.position.set(96, 118, 236);
    scar.rotation.set(0.1, 0.35, 0);
    scar.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
    scar.isPickable = false;
    const scarMat = new BABYLON.StandardMaterial("scarMat", scene);
    const scarTex = nebulaTexture(scene, 99, "rgba(255,180,120,", "rgba(255,120,160,");
    scarMat.diffuseTexture = scarTex;
    scarMat.emissiveTexture = scarTex;
    scarMat.opacityTexture = scarTex;
    scarMat.disableLighting = true;
    scarMat.alphaMode = BABYLON.Engine.ALPHA_ADD;
    scarMat.backFaceCulling = false;
    scar.material = scarMat;
    disposables.push(scar, scarMat, scarTex);

    // prstenec rázové vlny
    const shock = BABYLON.MeshBuilder.CreateTorus("shock", { diameter: MOON_D * 2.6, thickness: MOON_D * 0.05, tessellation: 64 }, scene);
    shock.parent = moonRoot;
    shock.position.set(90, 110, 220);
    shock.rotation.set(Math.PI / 2 - 0.35, 0.2, 0);
    shock.isPickable = false;
    const shockMat = new BABYLON.StandardMaterial("shockMat", scene);
    shockMat.emissiveColor = DF.hex2rgb("#ffb0d0");
    shockMat.diffuseColor = BABYLON.Color3.Black();
    shockMat.specularColor = BABYLON.Color3.Black();
    shockMat.disableLighting = true;
    shockMat.alpha = 0.22;
    shockMat.alphaMode = BABYLON.Engine.ALPHA_ADD;
    shock.material = shockMat;
    disposables.push(shock, shockMat);

    // trosky vyvržené do prostoru
    const chunkColors = ["#cfc4e6", "#b9a9dd", "#e2d8f2", "#a99bc9", "#d9c9e8"];
    const blastOrigin = new BABYLON.Vector3(96, 118, 236); // lokálně v moonRootu
    const blastDir = new BABYLON.Vector3(0.35, 0.35, 1).normalize();

    for (let i = 0; i < 64; i++) {
      const type = Math.floor(rnd(0, 14));
      const size = rnd(3, 16);
      let chunk;
      try {
        chunk = BABYLON.MeshBuilder.CreatePolyhedron("chunk" + i, { type: type, size: size }, scene);
      } catch (e) {
        chunk = BABYLON.MeshBuilder.CreateBox("chunk" + i, { size: size }, scene);
      }
      chunk.parent = moonRoot;
      chunk.scaling.set(rnd(0.6, 1.6), rnd(0.6, 1.6), rnd(0.6, 1.6));
      chunk.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
      DF.paint(chunk, pick(chunkColors), { bands: 3, outlineWidth: 0.6 });
      chunk.isPickable = false;

      // rozptyl do kužele od jizvy
      const spread = rnd(0.15, 1.0);
      const dir = blastDir
        .add(new BABYLON.Vector3(rnd(-spread, spread), rnd(-spread, spread), rnd(-spread, spread)))
        .normalize();
      const dist = rnd(MOON_D * 0.42, MOON_D * 1.9);
      const start = blastOrigin.add(dir.scale(dist));
      chunk.position.copyFrom(start);
      chunkData.push({
        mesh: chunk,
        vel: dir.scale(rnd(0.6, 3.2)),
        spin: new BABYLON.Vector3(rnd(-0.35, 0.35), rnd(-0.35, 0.35), rnd(-0.35, 0.35)),
      });
      disposables.push(chunk);
    }

    /* --- jiskry / prach z výbuchu --- */
    const dot = dotTexture(scene);
    embers = new BABYLON.ParticleSystem("embers", 900, scene);
    embers.particleTexture = dot;
    embers.emitter = moonRoot;
    embers.particleEmitterType = new BABYLON.SphereParticleEmitter(MOON_D * 0.45);
    embers.color1 = new BABYLON.Color4(1, 0.82, 0.55, 0.8);
    embers.color2 = new BABYLON.Color4(1, 0.6, 0.8, 0.5);
    embers.colorDead = new BABYLON.Color4(0.8, 0.6, 1, 0);
    embers.minSize = 3;
    embers.maxSize = 14;
    embers.minLifeTime = 6;
    embers.maxLifeTime = 18;
    embers.emitRate = 110;
    embers.blendMode = BABYLON.ParticleSystem.BLENDMODE_ADD;
    embers.gravity = new BABYLON.Vector3(0, 0, 0);
    embers.direction1 = new BABYLON.Vector3(-1, -1, -1);
    embers.direction2 = new BABYLON.Vector3(1, 1, 1);
    embers.minEmitPower = 0.6;
    embers.maxEmitPower = 5;
    embers.updateSpeed = 0.02;
    embers.start();

    /* --- vzdálené bitevní trosky před hráčem --- */
    for (let i = 0; i < 26; i++) {
      const size = rnd(1.2, 5);
      const rock = BABYLON.MeshBuilder.CreatePolyhedron("rock" + i, { type: Math.floor(rnd(0, 14)), size: size }, scene);
      rock.parent = root;
      const ang = rnd(0, Math.PI * 2);
      const dist = rnd(120, 900);
      rock.position.set(Math.cos(ang) * dist, rnd(-120, 120), Math.sin(ang) * dist * 0.9 + 120);
      rock.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
      DF.paint(rock, pick(["#cfc4e6", "#b9a9dd", "#e2d8f2"]), { bands: 3, outlineWidth: 0.03 });
      rock.isPickable = false;
      chunkData.push({
        mesh: rock,
        vel: new BABYLON.Vector3(rnd(-0.5, 0.5), rnd(-0.2, 0.2), rnd(-0.5, 0.5)),
        spin: new BABYLON.Vector3(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5)),
      });
      disposables.push(rock);
    }

    /* --- update --- */
    let t = 0;
    function update(dt) {
      t += dt;
      // rotace měsíce a trosek
      moonRoot.rotation.y += dt * 0.012;

      for (let i = 0; i < chunkData.length; i++) {
        const c = chunkData[i];
        c.mesh.position.addInPlace(c.vel.scale(dt));
        c.mesh.rotation.x += c.spin.x * dt;
        c.mesh.rotation.y += c.spin.y * dt;
        c.mesh.rotation.z += c.spin.z * dt;
      }

      // pulzování jizvy
      if (scarMat) scarMat.alpha = 0.55 + Math.sin(t * 1.6) * 0.18;
      if (shockMat) shockMat.alpha = 0.16 + Math.sin(t * 0.9) * 0.07;

      // planety se otáčí
      root.getChildMeshes().forEach((m) => {
        if (m.name.indexOf("planet") === 0) m.rotation.y += dt * 0.02;
      });
    }

    return { root: root, update: update, moonRoot: moonRoot, sky: sky };
  };
})();
