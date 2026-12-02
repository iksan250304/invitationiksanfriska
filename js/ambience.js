/* Suasana opening: angin lembut + kicau burung, disintesis langsung (Web Audio) -> tanpa file audio, tanpa unduhan.
   Mulai pada interaksi pertama (aturan autoplay browser/iOS), fade-in halus, fade-out saat undangan dibuka. */
(() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const R = Math.random, rr = (a, b) => a + R() * (b - a);

  /* noise coklat (rendah, seperti angin) stereo, loop mulus */
  const brown = (ctx, sec) => {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec), X = 4096, b = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const tmp = new Float32Array(len + X); let last = 0;
      for (let i = 0; i < tmp.length; i++) { last = (last + .02 * (R() * 2 - 1)) / 1.02; tmp[i] = last * 3.5; }
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = i < X ? tmp[i] * (i / X) + tmp[len + i] * (1 - i / X) : tmp[i];
    }
    return b;
  };

  function engine(ctx, dest, level = 1) {
    const master = ctx.createGain(); master.gain.value = level; master.connect(dest);
    /* ---- angin: dua lapis (gemuruh rendah + desir udara), hembusan acak yang mengalir ---- */
    const buf = brown(ctx, 8), wind = ctx.createGain(); wind.gain.value = .5; wind.connect(master);
    const lay = (type, f, q, gain, lfoHz, lfoDepth, off) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      const l = ctx.createOscillator(), ld = ctx.createGain(); l.frequency.value = lfoHz; ld.gain.value = lfoDepth; l.connect(ld).connect(fl.frequency);
      s.connect(fl).connect(g).connect(wind); s.start(0, off); l.start(); return { s, l, g };
    };
    const w1 = lay('lowpass', 420, .7, 1, .07, 160, rr(0, 6)), w2 = lay('bandpass', 1300, .6, .16, .11, 520, rr(0, 6));
    const w3 = lay('highpass', 2600, .5, .018, .05, 0, rr(0, 6));
    let gustT = 0;
    const gust = t => { wind.gain.setTargetAtTime(rr(.28, .62), t, 1.8); w2.g.gain.setTargetAtTime(rr(.08, .22), t, 2.2); };
    /* ---- ruang terbuka: gema halus untuk burung ---- */
    const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    const dl = ctx.createDelay(.6), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
    dl.delayTime.value = .21; fb.gain.value = .34; lp.type = 'lowpass'; lp.frequency.value = 2800; wet.gain.value = .3;
    bus.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(master);
    /* ---- satu not kicau: sinus + harmonik, sapuan frekuensi, getar halus ---- */
    const note = (t, f, dur, glide, vol, pan, vib = 0) => {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain(), lpf = ctx.createBiquadFilter();
      o.type = o2.type = 'sine';
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(80, f * glide), t + dur);
      o2.frequency.setValueAtTime(f * 2, t); o2.frequency.exponentialRampToValueAtTime(Math.max(160, f * 2 * glide), t + dur); g2.gain.value = .16;
      if (vib) { const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = vib; vg.gain.value = f * .018; v.connect(vg); vg.connect(o.frequency); v.start(t); v.stop(t + dur + .05); }
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.03, dur * .3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      lpf.type = 'lowpass'; lpf.frequency.value = 6500;
      let out = lpf; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; lpf.connect(p); out = p; }
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(lpf); out.connect(bus);
      o.start(t); o2.start(t); o.stop(t + dur + .06); o2.stop(t + dur + .06);
    };
    const phrase = t => {
      const pan = rr(-.8, .8), v = rr(.05, .1), kind = R(), base = rr(2600, 4000);
      if (kind < .36) { const n = 2 + (R() * 3 | 0), up = R() < .4; for (let i = 0; i < n; i++) note(t + i * rr(.15, .22), base * (1 + i * .02), rr(.08, .13), up ? 1.3 : .72, v, pan, 32); return .6 + n * .2; }
      if (kind < .64) { const n = 6 + (R() * 7 | 0); for (let i = 0; i < n; i++) note(t + i * .062, base * (i % 2 ? 1.05 : .97), .04, 1.04, v * .8, pan); return n * .062 + .2; }
      if (kind < .9) { const f = rr(1800, 2500); note(t, f, rr(.34, .5), 1.55, v * 1.1, pan, 6); if (R() < .6) note(t + .55, f * 1.06, rr(.3, .45), 1.4, v, pan, 6); return 1.2; }
      for (let i = 0; i < 3; i++) note(t + i * .42, rr(400, 470), .3, .88, v * 1.2, pan, 5);      /* dekut jauh */
      return 1.5;
    };
    let next = 0;
    const schedule = until => {              /* jadwalkan burung & hembusan angin sampai waktu 'until' */
      if (!next) next = ctx.currentTime + rr(1.2, 2.5);
      while (next < until) { next += phrase(next) + rr(1.4, 5.5); if (R() < .35) phrase(next - rr(.2, 1.2)); }
      while (gustT < until) { gust(Math.max(gustT, ctx.currentTime)); gustT += rr(3, 6.5); }
    };
    return { master, schedule, stop() { [w1, w2, w3].forEach(w => { try { w.s.stop(); w.l.stop(); } catch (e) {} }); } };
  }

  /* ---- kontrol di halaman ---- */
  let ctx, eng, comp, out, timer, started = false, muted = false, ending = false, keep;
  const LEVEL = .55;
  const unlockIOS = () => {          /* iOS: Web Audio bisu bila tombol silent aktif; elemen audio senyap memindahkan sesi ke 'playback' */
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    try {
      const n = 4410, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
      b.setUint32(24, 44100, true); b.setUint32(28, 88200, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
      keep = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); keep.loop = true; keep.volume = .01; keep.play().catch(() => {});
    } catch (e) {}
  };
  const start = () => {
    if (started || ending || window.__noAmbience) return;
    try {
      ctx = new AC(); started = true; unlockIOS();
      comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      out = ctx.createGain(); out.gain.value = 0; out.connect(comp); comp.connect(ctx.destination);
      eng = engine(ctx, out, 1);
      ctx.resume && ctx.resume();
      out.gain.setValueAtTime(0, ctx.currentTime); out.gain.linearRampToValueAtTime(muted ? 0 : LEVEL, ctx.currentTime + 3.5);   /* fade-in halus */
      eng.schedule(ctx.currentTime + 6); timer = setInterval(() => ctx && ctx.state === 'running' && eng.schedule(ctx.currentTime + 6), 1500);
    } catch (e) { started = false; }
  };
  const evs = ['pointerup', 'touchend', 'click', 'keydown'], arm = e => { if (e.type === 'keydown' && e.key === 'Tab') return; start(); if (started && ctx && ctx.state === 'running') evs.forEach(n => removeEventListener(n, arm, true)); };
  evs.forEach(n => addEventListener(n, arm, true));
  document.addEventListener('visibilitychange', () => { if (!ctx || ending) return; document.hidden ? ctx.suspend() : ctx.resume(); });
  window.Ambience = {
    start,
    setMuted(m) { muted = !!m; if (ctx && !ending) { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(muted ? 0 : LEVEL, ctx.currentTime, .15); } },
    fadeOut(sec = 4) {            /* dipanggil saat undangan dibuka: musik utama menggantikan */
      if (!started || ending) { ending = true; return; } ending = true;
      const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + sec);
      clearInterval(timer); setTimeout(() => { try { eng.stop(); ctx.close(); if (keep) keep.pause(); } catch (e) {} }, sec * 1000 + 600);
    },
    /* uji: render offline N detik, kembalikan statistik */
    async _render(sec) {
      const oc = new OfflineAudioContext(2, 44100 * sec, 44100), e = engine(oc, oc.destination, LEVEL); e.schedule(sec);
      const buf = await oc.startRendering(), d = buf.getChannelData(0); let pk = 0, ss = 0;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; ss += d[i] * d[i]; }
      const sl = []; for (let s = 0; s < sec; s++) { let q = 0; for (let i = s * 44100; i < (s + 1) * 44100; i++) q += d[i] * d[i]; sl.push(+Math.sqrt(q / 44100).toFixed(4)); }
      return { peak: +pk.toFixed(3), rms: +Math.sqrt(ss / d.length).toFixed(4), perSecondRms: sl };
    }
  };
})();
