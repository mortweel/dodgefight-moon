/* ============================================================
   audio.js — procedurální zvuk bez assetů (WebAudio)
   ============================================================ */
(function () {
  const DF = (window.DF = window.DF || {});

  const A = {
    ctx: null,
    master: null,
    muted: false,
  };

  A.init = function () {
    if (A.ctx) return A.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    A.ctx = new Ctx();
    A.master = A.ctx.createGain();
    A.master.gain.value = 0.35;
    A.master.connect(A.ctx.destination);
    return A.ctx;
  };

  A.resume = function () {
    if (A.ctx && A.ctx.state === "suspended") A.ctx.resume();
  };

  function tone(freq, dur, type, gain, slideTo) {
    if (!A.ctx || A.muted) return;
    const t = A.ctx.currentTime;
    const osc = A.ctx.createOscillator();
    const g = A.ctx.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(A.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (!A.ctx || A.muted) return;
    const t = A.ctx.currentTime;
    const len = Math.floor(A.ctx.sampleRate * dur);
    const buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = A.ctx.createBufferSource();
    src.buffer = buf;
    const lp = A.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = filterFreq || 900;
    const g = A.ctx.createGain();
    g.gain.value = gain || 0.3;
    src.connect(lp);
    lp.connect(g);
    g.connect(A.master);
    src.start(t);
  }

  A.laser = function () {
    tone(1250, 0.13, "square", 0.12, 240);
  };

  A.torpedo = function () {
    tone(320, 0.35, "sawtooth", 0.14, 90);
    noise(0.3, 0.12, 600);
  };

  A.explosion = function (big) {
    noise(big ? 0.7 : 0.35, big ? 0.5 : 0.3, big ? 700 : 1200);
    tone(big ? 120 : 200, big ? 0.5 : 0.25, "sine", 0.22, 45);
  };

  A.hit = function () {
    tone(160, 0.18, "triangle", 0.18, 70);
    noise(0.16, 0.16, 500);
  };

  A.click = function () {
    tone(760, 0.05, "square", 0.1, 520);
  };

  A.squeak = function () {
    // maňásek
    tone(880 + Math.random() * 260, 0.09, "sine", 0.14, 1500);
    setTimeout(() => tone(1500, 0.07, "sine", 0.09, 1000), 60);
  };

  A.powerDown = function () {
    tone(600, 0.5, "sawtooth", 0.14, 70);
  };

  DF.audio = A;
})();
