/* ============================================================
   toon.js — komiksový pastelový shading
   Vlastní toon shader (tvrdé pásy + rim light) + inkový obrys.
   ============================================================ */
(function () {
  const DF = (window.DF = window.DF || {});

  /* ---------- pastelová paleta ---------- */
  DF.palette = {
    ink: "#2a1c3d",
    hull: "#f6d9e6",
    hull2: "#cbb0e0",
    hull3: "#9fdcd2",
    trim: "#ffe6a7",
    metal: "#d8e6f7",
    dark: "#4a3a63",
    screen: "#101a30",
    pink: "#ff9ecb",
    mint: "#8ef0d2",
    lav: "#c3a9ff",
    sun: "#ffd79a",
    laser: "#a8f6ff",
    enemyLaser: "#ff8fb0",
    danger: "#ff7a8a",
    moon: "#cfc4e6",
    moonDark: "#a99bc9",
  };

  /* ---------- shadery ---------- */
  if (!BABYLON.Effect.ShadersStore["dfToonVertexShader"]) {
    BABYLON.Effect.ShadersStore["dfToonVertexShader"] = `
      precision highp float;
      attribute vec3 position;
      attribute vec3 normal;
      uniform mat4 world;
      uniform mat4 worldViewProjection;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main(void) {
        vec4 wp = world * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(world) * normal);
        gl_Position = worldViewProjection * vec4(position, 1.0);
      }`;

    BABYLON.Effect.ShadersStore["dfToonFragmentShader"] = `
      precision highp float;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      uniform vec3 lightDirection;
      uniform vec3 baseColor;
      uniform vec3 shadowColor;
      uniform vec3 rimColor;
      uniform vec3 cameraPosition;
      uniform float bands;
      uniform float rimPower;
      uniform float rimStrength;
      uniform float emissiveBoost;

      void main(void) {
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(cameraPosition - vPosW);
        vec3 l = normalize(-lightDirection);

        // tvrdé pásy = komiks
        float ndl = dot(n, l) * 0.5 + 0.5;
        float b = clamp(floor(ndl * bands) / max(bands - 1.0, 1.0), 0.0, 1.0);

        vec3 col = mix(shadowColor, baseColor, b);

        // rim / protisvětlo
        float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), rimPower);
        col += rimColor * rim * rimStrength;

        // jemné "papírové" zrno, ať to není plastové
        float grain = fract(sin(dot(vPosW.xy * 12.9898, vec2(78.233, 37.719))) * 43758.5453);
        col *= 0.97 + grain * 0.06;

        col = mix(col, baseColor * 1.35 + 0.08, emissiveBoost);

        gl_FragColor = vec4(col, 1.0);
      }`;
  }

  /* ---------- barvy ---------- */
  DF.hex2rgb = function (hex) {
    const h = hex.replace("#", "");
    return new BABYLON.Color3(
      parseInt(h.substring(0, 2), 16) / 255,
      parseInt(h.substring(2, 4), 16) / 255,
      parseInt(h.substring(4, 6), 16) / 255
    );
  };

  DF.shade = function (hex, f) {
    const c = DF.hex2rgb(hex);
    return new BABYLON.Color3(
      Math.min(1, c.r * f),
      Math.min(1, c.g * f),
      Math.min(1, c.b * f)
    );
  };

  DF.mix = function (hexA, hexB, t) {
    const a = DF.hex2rgb(hexA);
    const b = DF.hex2rgb(hexB);
    return new BABYLON.Color3(
      a.r + (b.r - a.r) * t,
      a.g + (b.g - a.g) * t,
      a.b + (b.b - a.b) * t
    );
  };

  /* ---------- materiál ---------- */
  const cache = new Map();

  /**
   * Komiksový materiál.
   * @param {BABYLON.Scene} scene
   * @param {string} color hex
   * @param {object} opts { bands, rim, rimPower, emissive, shadow, light }
   */
  DF.toon = function (scene, color, opts) {
    opts = opts || {};
    const key = [color, opts.bands, opts.rim, opts.rimPower, opts.emissive, opts.shadow].join("|");
    if (cache.has(key)) return cache.get(key);

    const mat = new BABYLON.ShaderMaterial(
      "toon_" + key,
      scene,
      { vertex: "dfToon", fragment: "dfToon" },
      {
        attributes: ["position", "normal"],
        uniforms: [
          "world",
          "worldViewProjection",
          "lightDirection",
          "baseColor",
          "shadowColor",
          "rimColor",
          "cameraPosition",
          "bands",
          "rimPower",
          "rimStrength",
          "emissiveBoost",
        ],
      }
    );

    mat.setVector3("lightDirection", opts.light || new BABYLON.Vector3(-0.45, -0.75, -0.55));
    mat.setColor3("baseColor", DF.hex2rgb(color));
    mat.setColor3("shadowColor", opts.shadow ? DF.hex2rgb(opts.shadow) : DF.shade(color, 0.52));
    mat.setColor3("rimColor", DF.hex2rgb(opts.rim || DF.palette.trim));
    mat.setFloat("bands", opts.bands || 4.0);
    mat.setFloat("rimPower", opts.rimPower || 3.0);
    mat.setFloat("rimStrength", opts.rimStrength !== undefined ? opts.rimStrength : 0.45);
    mat.setFloat("emissiveBoost", opts.emissive || 0.0);
    mat.backFaceCulling = opts.doubleSided ? false : true;

    mat.onBindObservable.add(() => {
      const cam = scene.activeCamera;
      if (cam) mat.setVector3("cameraPosition", cam.globalPosition);
    });

    cache.set(key, mat);
    return mat;
  };

  /** Nanesení komiksového vzhledu + inkový obrys. */
  DF.ink = function (mesh, width, color) {
    mesh.renderOutline = true;
    mesh.outlineWidth = width || 0.012;
    mesh.outlineColor = DF.hex2rgb(color || DF.palette.ink);
    return mesh;
  };

  /** Zkratka: mesh + materiál + obrys. */
  DF.paint = function (mesh, color, opts) {
    opts = opts || {};
    mesh.material = DF.toon(mesh.getScene(), color, opts);
    if (opts.outline !== false) DF.ink(mesh, opts.outlineWidth);
    return mesh;
  };
})();
