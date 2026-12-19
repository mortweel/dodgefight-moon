/* ============================================================
   combat.js — dodgefight: nepřátelské stíhačky, lasery, torpéda

   SOUŘADNICOVÝ MODEL (důležité):
   - Hráč/kamera sedí v prostoru scény v počátku a dívá se do +Z.
   - Celý vesmír visí na worldRoot, který se otáčí podle lodi.
   - Všechny herní objekty (nepřátelé, projektily) žijí v LOKÁLNÍM
     prostoru worldRootu = souřadnice vesmíru.
   - Loď míří ve vesmíru směrem toLocalDir(+Z), ne +Z.
   ============================================================ */
(function () {
  const DF = (window.DF = window.DF || {});
  const V3 = BABYLON.Vector3;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = BABYLON.Scalar.Clamp;

  DF.createCombat = function (scene, worldRoot, ship, opts) {
    opts = opts || {};
    const P = DF.palette;
    const onPlayerHit = opts.onPlayerHit || function () {};

    const enemies = [];
    const lasers = [];
    const torpedoes = [];
    const enemyLasers = [];
    const fx = [];
    const stats = { fired: 0, hits: 0, kills: 0, torps: 0, minDist: 9999 };

    /* ---------------- souřadnicový rám lodi ---------------- */
    const invM = new BABYLON.Matrix();
    function shipFrame() {
      worldRoot.computeWorldMatrix(true);
      worldRoot.getWorldMatrix().invertToRef(invM);
    }
    const toLocalPoint = (v) => V3.TransformCoordinates(v, invM);
    const toLocalDir = (v) => V3.TransformNormal(v, invM).normalize();

    /* vzdálenost bodu od úsečky — proti tunelování paprsků */
    function distToSegment(p, a, b) {
      const ab = b.subtract(a);
      const len2 = ab.lengthSquared();
      if (len2 < 1e-8) return V3.Distance(p, a);
      const t = clamp(V3.Dot(p.subtract(a), ab) / len2, 0, 1);
      return V3.Distance(p, a.add(ab.scale(t)));
    }

    function orientTo(mesh, dir) {
      const axis = V3.Cross(BABYLON.Axis.Y, dir);
      const angle = Math.acos(clamp(V3.Dot(BABYLON.Axis.Y, dir), -1, 1));
      if (axis.lengthSquared() > 1e-6) {
        mesh.rotationQuaternion = BABYLON.Quaternion.RotationAxis(axis.normalize(), angle);
      } else {
        mesh.rotationQuaternion = BABYLON.Quaternion.Identity();
      }
    }

    /* ---------------- šablona nepřítele ---------------- */
    function buildEnemyTemplate() {
      const node = new BABYLON.TransformNode("enemyTpl", scene);

      const body = BABYLON.MeshBuilder.CreateBox("ebody", { width: 1.1, height: 0.55, depth: 3.0 }, scene);
      body.parent = node;
      DF.paint(body, "#ffb8d4", { bands: 4, outlineWidth: 0.05 });

      const nose = BABYLON.MeshBuilder.CreateCylinder("enose", { height: 1.1, diameterTop: 0.02, diameterBottom: 0.85, tessellation: 16 }, scene);
      nose.parent = node;
      nose.rotation.x = -Math.PI / 2;
      nose.position.z = 2.0;
      DF.paint(nose, "#ff9ecb", { bands: 4, outlineWidth: 0.05 });

      [-1, 1].forEach((s, i) => {
        const wing = BABYLON.MeshBuilder.CreateBox("ewing" + i, { width: 2.6, height: 0.12, depth: 1.1 }, scene);
        wing.parent = node;
        wing.position.set(s * 1.5, 0, -0.3);
        wing.rotation.z = s * 0.22;
        wing.rotation.y = s * -0.28;
        DF.paint(wing, "#e7a8d8", { bands: 4, outlineWidth: 0.05 });

        const tip = BABYLON.MeshBuilder.CreateBox("etip" + i, { width: 0.35, height: 0.16, depth: 0.9 }, scene);
        tip.parent = node;
        tip.position.set(s * 2.7, 0.18, -0.5);
        DF.paint(tip, P.lav, { bands: 3, outlineWidth: 0.05 });
      });

      const cockpit = BABYLON.MeshBuilder.CreateSphere("ecock", { diameter: 0.6, segments: 12 }, scene);
      cockpit.parent = node;
      cockpit.position.set(0, 0.32, 0.6);
      DF.paint(cockpit, "#8ef0d2", { bands: 3, outlineWidth: 0.04 });

      const glow = BABYLON.MeshBuilder.CreateSphere("eglow", { diameter: 0.9, segments: 10 }, scene);
      glow.parent = node;
      glow.position.z = -1.6;
      const gm = new BABYLON.StandardMaterial("eglowMat", scene);
      gm.emissiveColor = DF.hex2rgb("#ff9ecb");
      gm.diffuseColor = BABYLON.Color3.Black();
      gm.disableLighting = true;
      gm.alphaMode = BABYLON.Engine.ALPHA_ADD;
      glow.material = gm;
      glow.scaling.set(1, 1, 0.6);
      glow.isPickable = false;

      node.scaling.setAll(1.6);
      node.setEnabled(false);
      return node;
    }

    const template = buildEnemyTemplate();

    /* ---------------- efekty ---------------- */
    function flashMesh(pos, color, size, life, grow) {
      const m = BABYLON.MeshBuilder.CreateSphere("fx", { diameter: 1, segments: 10 }, scene);
      m.parent = worldRoot;
      m.position.copyFrom(pos);
      m.isPickable = false;
      const mat = new BABYLON.StandardMaterial("fxMat", scene);
      mat.emissiveColor = DF.hex2rgb(color);
      mat.diffuseColor = BABYLON.Color3.Black();
      mat.disableLighting = true;
      mat.alphaMode = BABYLON.Engine.ALPHA_ADD;
      mat.alpha = 0.95;
      m.material = mat;
      m.scaling.setAll(size * 0.4);
      fx.push({ mesh: m, mat: mat, t: 0, life: life, size: size, grow: grow || 3.2 });
    }

    function explosion(pos, big) {
      flashMesh(pos, big ? "#ffd79a" : "#ffb0d0", big ? 26 : 12, big ? 0.65 : 0.4, big ? 4 : 3);
      flashMesh(pos, "#ff9ecb", big ? 14 : 7, big ? 0.5 : 0.3, 6);
      for (let i = 0; i < (big ? 10 : 5); i++) {
        const s = BABYLON.MeshBuilder.CreatePolyhedron("shard", { type: 1, size: rnd(0.4, 1.4) }, scene);
        s.parent = worldRoot;
        s.position.copyFrom(pos);
        DF.paint(s, "#e2d8f2", { bands: 3, outlineWidth: 0.02 });
        s.isPickable = false;
        fx.push({
          mesh: s,
          mat: null,
          t: 0,
          life: rnd(0.6, 1.2),
          vel: new V3(rnd(-30, 30), rnd(-30, 30), rnd(-30, 30)),
          spin: new V3(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)),
        });
      }
      DF.audio.explosion(big);
    }

    /* ---------------- nepřátelé ---------------- */
    function spawnEnemy(wave) {
      shipFrame();
      const pl = toLocalPoint(V3.Zero()); // kde je hráč ve vesmíru

      const e = template.clone("enemy" + Math.floor(Math.random() * 1e6));
      e.setEnabled(true);
      e.parent = worldRoot;
      e.rotationQuaternion = null;

      const ang = rnd(-1.2, 1.2);
      const dist = rnd(190, 320);
      e.position.set(pl.x + Math.sin(ang) * dist, pl.y + rnd(-60, 80), pl.z + Math.cos(ang) * dist);

      const hp = 22 + wave * 5;
      enemies.push({
        node: e,
        hp: hp,
        maxHp: hp,
        radius: 5.0,
        orbitR: rnd(45, 100),
        orbitA: Math.atan2(e.position.x - pl.x, e.position.z - pl.z),
        orbitY: rnd(-26, 40),
        orbitSpeed: rnd(0.13, 0.3) * (Math.random() < 0.5 ? -1 : 1),
        fireCd: rnd(1.2, 3.4),
        speed: rnd(26, 48),
      });
    }

    function killEnemy(rec, index) {
      explosion(rec.node.position.clone(), true);
      rec.node.dispose();
      enemies.splice(index, 1);
      ship.score += 100;
      stats.kills++;
    }

    /* ---------------- hráčovy zbraně ---------------- */
    function fireLaser() {
      const split = DF.__split || { weapons: 0.5 };
      const dmg = 9 + split.weapons * 16;
      shipFrame();
      const fwd = toLocalDir(BABYLON.Axis.Z);

      [-1, 1].forEach((s) => {
        const origin = toLocalPoint(new V3(s * 0.55, 1.0, 1.2));
        const m = BABYLON.MeshBuilder.CreateCylinder("plaser", { height: 5, diameterTop: 0.14, diameterBottom: 0.14, tessellation: 8 }, scene);
        m.parent = worldRoot;
        m.position.copyFrom(origin);
        m.isPickable = false;
        orientTo(m, fwd);

        const mat = new BABYLON.StandardMaterial("plaserMat", scene);
        mat.emissiveColor = DF.hex2rgb(P.laser);
        mat.diffuseColor = BABYLON.Color3.Black();
        mat.disableLighting = true;
        mat.alphaMode = BABYLON.Engine.ALPHA_ADD;
        m.material = mat;

        lasers.push({ mesh: m, mat: mat, vel: fwd.scale(420), t: 0, life: 2.4, dmg: dmg });
        stats.fired++;
      });
      flashMesh(toLocalPoint(new V3(0, 1.0, 1.4)), "#a8f6ff", 3, 0.1, 3);
      DF.audio.laser();
    }

    function fireTorpedo() {
      const split = DF.__split || { weapons: 0.5 };
      shipFrame();
      const fwd = toLocalDir(BABYLON.Axis.Z);

      const m = BABYLON.MeshBuilder.CreateSphere("ptorp", { diameter: 1.1, segments: 12 }, scene);
      m.parent = worldRoot;
      m.position.copyFrom(toLocalPoint(new V3(0, 0.95, 1.5)));
      m.isPickable = false;
      const mat = new BABYLON.StandardMaterial("ptorpMat", scene);
      mat.emissiveColor = DF.hex2rgb(P.sun);
      mat.diffuseColor = DF.hex2rgb("#ffd79a");
      mat.disableLighting = true;
      m.material = mat;
      DF.ink(m, 0.04, P.ink);

      const trail = BABYLON.MeshBuilder.CreateCylinder("ptorpTrail", { height: 4, diameterTop: 0.05, diameterBottom: 0.5, tessellation: 10 }, scene);
      trail.parent = m;
      trail.rotation.x = Math.PI / 2;
      trail.position.z = -2.4;
      const tmat = new BABYLON.StandardMaterial("trailMat", scene);
      tmat.emissiveColor = DF.hex2rgb("#ffb0d0");
      tmat.diffuseColor = BABYLON.Color3.Black();
      tmat.disableLighting = true;
      tmat.alphaMode = BABYLON.Engine.ALPHA_ADD;
      trail.material = tmat;

      stats.torps++;
      torpedoes.push({
        mesh: m,
        mat: mat,
        t: 0,
        life: 6,
        speed: 150,
        dmg: 55 + split.weapons * 55,
        radius: 30,
        dir: fwd,
        target: null,
      });
      DF.audio.torpedo();
    }

    /* ---------------- vlny ---------------- */
    let waveTimer = 0;
    let waveActive = false;

    function startWave(n) {
      ship.wave = n;
      const count = Math.min(3 + n, 10);
      for (let i = 0; i < count; i++) spawnEnemy(n);
      waveActive = true;
    }

    /* ---------------- update ---------------- */
    function update(dt) {
      const split = DF.__split || { engines: 0.5, weapons: 0.5, shields: 0.5 };
      shipFrame();
      const playerLocal = toLocalPoint(V3.Zero());

      /* --- vlny --- */
      if (!waveActive) {
        waveTimer -= dt;
        if (waveTimer <= 0) startWave(ship.wave + 1);
      }
      if (waveActive && enemies.length === 0) {
        waveActive = false;
        waveTimer = 3.0;
      }

      /* --- nepřátelé --- */
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.orbitA += e.orbitSpeed * dt * (0.6 + split.engines * 0.5);

        const target = new V3(
          playerLocal.x + Math.sin(e.orbitA) * e.orbitR,
          playerLocal.y + e.orbitY,
          playerLocal.z + Math.cos(e.orbitA) * e.orbitR
        );

        const to = target.subtract(e.node.position);
        const dist = to.length();
        if (dist > 0.01) e.node.position.addInPlace(to.normalize().scale(Math.min(e.speed * dt, dist)));

        // míří na hráče
        const look = playerLocal.subtract(e.node.position);
        e.node.rotation.y = Math.atan2(look.x, look.z);
        e.node.rotation.x = -Math.atan2(look.y, Math.sqrt(look.x * look.x + look.z * look.z)) * 0.7;

        // střelba
        e.fireCd -= dt;
        if (e.fireCd <= 0 && V3.Distance(e.node.position, playerLocal) < 280) {
          e.fireCd = rnd(1.3, 3.4);
          const origin = e.node.position.clone();
          const dir = playerLocal.subtract(origin).normalize();
          dir.x += rnd(-0.04, 0.04);
          dir.y += rnd(-0.04, 0.04);
          dir.z += rnd(-0.04, 0.04);
          dir.normalize();

          const m = BABYLON.MeshBuilder.CreateCylinder("elaser", { height: 4, diameterTop: 0.1, diameterBottom: 0.1, tessellation: 6 }, scene);
          m.parent = worldRoot;
          m.position.copyFrom(origin);
          m.isPickable = false;
          orientTo(m, dir);
          const mat = new BABYLON.StandardMaterial("elaserMat", scene);
          mat.emissiveColor = DF.hex2rgb(P.enemyLaser);
          mat.diffuseColor = BABYLON.Color3.Black();
          mat.disableLighting = true;
          mat.alphaMode = BABYLON.Engine.ALPHA_ADD;
          m.material = mat;

          enemyLasers.push({ mesh: m, mat: mat, dir: dir, speed: 165, t: 0, life: 3.2 });
        }
      }

      /* --- hráčovy lasery --- */
      for (let i = lasers.length - 1; i >= 0; i--) {
        const l = lasers[i];
        l.t += dt;
        const prevPos = l.mesh.position.clone();
        l.mesh.position.addInPlace(l.vel.scale(dt));

        if (l.t > l.life) {
          l.mesh.dispose();
          l.mat.dispose();
          lasers.splice(i, 1);
          continue;
        }

        let hit = false;
        for (let j = enemies.length - 1; j >= 0; j--) {
          const e = enemies[j];
          const dd = distToSegment(e.node.position, prevPos, l.mesh.position);
          if (dd < stats.minDist) {
            stats.minDist = dd;
            stats.closest = {
              laser: [+prevPos.x.toFixed(1), +prevPos.y.toFixed(1), +prevPos.z.toFixed(1)],
              laser2: [+l.mesh.position.x.toFixed(1), +l.mesh.position.y.toFixed(1), +l.mesh.position.z.toFixed(1)],
              enemy: [+e.node.position.x.toFixed(1), +e.node.position.y.toFixed(1), +e.node.position.z.toFixed(1)],
            };
          }
          if (dd < e.radius * 2.2) {
            e.hp -= l.dmg;
            stats.hits++;
            flashMesh(l.mesh.position.clone(), "#a8f6ff", 4, 0.18, 4);
            hit = true;
            if (e.hp <= 0) killEnemy(e, j);
            break;
          }
        }
        if (hit) {
          l.mesh.dispose();
          l.mat.dispose();
          lasers.splice(i, 1);
        }
      }

      /* --- torpéda --- */
      for (let i = torpedoes.length - 1; i >= 0; i--) {
        const t = torpedoes[i];
        t.t += dt;

        if (!t.target || t.target.hp <= 0 || enemies.indexOf(t.target) === -1) {
          let best = null;
          let bestD = 1e9;
          for (const e of enemies) {
            const d = V3.Distance(e.node.position, t.mesh.position);
            if (d < 420 && d < bestD) {
              bestD = d;
              best = e;
            }
          }
          t.target = best;
        }

        if (t.target) {
          const want = t.target.node.position.subtract(t.mesh.position).normalize();
          t.dir = V3.Lerp(t.dir, want, Math.min(1, dt * 3.0)).normalize();
        }
        const tPrev = t.mesh.position.clone();
        t.mesh.position.addInPlace(t.dir.scale(t.speed * dt));
        orientTo(t.mesh, t.dir);

        let boom = false;
        for (let j = enemies.length - 1; j >= 0; j--) {
          const e = enemies[j];
          if (distToSegment(e.node.position, tPrev, t.mesh.position) < e.radius + 2.5) {
            boom = true;
            break;
          }
        }
        if (boom || t.t > t.life) {
          explosion(t.mesh.position.clone(), true);
          // plošný zásah
          for (let k = enemies.length - 1; k >= 0; k--) {
            const e2 = enemies[k];
            const d = V3.Distance(t.mesh.position, e2.node.position);
            if (d < t.radius) {
              e2.hp -= t.dmg * (1 - d / t.radius);
              if (e2.hp <= 0) killEnemy(e2, k);
            }
          }
          t.mesh.dispose();
          torpedoes.splice(i, 1);
        }
      }

      /* --- nepřátelské lasery --- */
      for (let i = enemyLasers.length - 1; i >= 0; i--) {
        const l = enemyLasers[i];
        l.t += dt;
        const ePrev = l.mesh.position.clone();
        l.mesh.position.addInPlace(l.dir.scale(l.speed * dt));

        if (distToSegment(playerLocal, ePrev, l.mesh.position) < 3.0) {
          const dmg = 8;
          const absorbed = Math.min(ship.shield, dmg * (0.5 + split.shields));
          ship.shield -= absorbed;
          const rest = dmg - absorbed;
          if (rest > 0) ship.hull = Math.max(0, ship.hull - rest);
          ship.lastHitAt = performance.now();
          onPlayerHit(dmg);
          flashMesh(l.mesh.position.clone(), "#ff8fb0", 6, 0.2, 5);
          l.mesh.dispose();
          l.mat.dispose();
          enemyLasers.splice(i, 1);
          continue;
        }
        if (l.t > l.life) {
          l.mesh.dispose();
          l.mat.dispose();
          enemyLasers.splice(i, 1);
        }
      }

      /* --- efekty --- */
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        f.t += dt;
        const k = f.t / f.life;
        if (f.mat) {
          f.mat.alpha = Math.max(0, 0.95 * (1 - k));
          f.mesh.scaling.setAll(f.size * (0.4 + k * f.grow));
        } else if (f.vel) {
          f.mesh.position.addInPlace(f.vel.scale(dt));
          f.vel = f.vel.scale(1 - 1.6 * dt);
          f.mesh.rotation.x += f.spin.x * dt;
          f.mesh.rotation.y += f.spin.y * dt;
          f.mesh.rotation.z += f.spin.z * dt;
        }
        if (f.t >= f.life) {
          f.mesh.dispose();
          if (f.mat) f.mat.dispose();
          fx.splice(i, 1);
        }
      }

      /* --- regenerace štítů --- */
      if (ship.lastHitAt && performance.now() - ship.lastHitAt > 3500) {
        ship.shield = Math.min(ship.maxShield, ship.shield + 6 * dt * (0.4 + split.shields));
      }
    }

    return {
      update: update,
      fireLaser: fireLaser,
      fireTorpedo: fireTorpedo,
      startWave: startWave,
      enemies: enemies,
      stats: stats,
    };
  };
})();
