/* The build course for a maker spec: an animation of the build, made from the design itself, step by
   step (each step's pieces come down into place, outlined, with what to do written under them), and the
   same as GIFs (one per step, or the whole build) and as a video, made on the device.

   Scenes: an intro turning the finished piece, one scene per build step, and the stress test.
   window.SimCourse = { scenes, drawFrame, player, makeGif, makeVideo }. Needs SimEngine and SimUI.renderTo. */
(function () {
  'use strict';
  const S = window.SimEngine;
  const STEP_S = 2.4, INTRO_S = 2.2, TEST_S = 2.6;

  function closed(d) {
    const c = S.load(JSON.parse(JSON.stringify(d)));
    for (const j of c.joints) if (j.motion) j.motion.open = 0;
    return S.applyMotion(c);
  }
  function scenes(spec) {
    const n = spec.steps.length;
    return [{ kind: 'intro', dur: INTRO_S, caption: spec.title, sub: `${spec.size[0]} × ${spec.size[2]} × ${spec.size[1]} mm · ${n} steps. Every piece is cut and drilled by an adult first.` }]
      .concat(spec.steps.map((s, i) => ({ kind: 'step', i, dur: STEP_S, caption: `Step ${i + 1} of ${n}: ${s.title}`, sub: s.joins[0] ? s.joins[0] : s.why })))
      .concat([{ kind: 'test', dur: TEST_S, caption: 'Test it', sub: `${spec.test.headline} Then finish it with beeswax.` }]);
  }
  const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  function wrap(ctx, text, maxW) {
    const words = String(text).split(/\s+/), lines = [];
    let line = '';
    for (const w of words) { const tryL = line ? line + ' ' + w : w; if (ctx.measureText(tryL).width > maxW && line) { lines.push(line); line = w; } else line = tryL; }
    if (line) lines.push(line);
    return lines;
  }
  /* One frame: scene k of the course, t from 0 to 1 through it. */
  function drawFrame(canvas, d, spec, k, t, o) {
    o = o || {};
    const sc = scenes(spec)[k], base = o.base || closed(d), cam0 = o.cam || window.SimUI.fitCam(base);
    const all = spec.steps;
    let show = base, hl = [], res = null, yaw = -35;
    if (sc.kind === 'intro') { yaw = -35 - 50 + 100 * t; }
    else if (sc.kind === 'test') { res = S.test(base, { kg: spec.test.kg }); yaw = -35 + 12 * Math.sin(t * Math.PI); }
    else {
      const ids = new Set(all.slice(0, sc.i + 1).flatMap(s => s.ids)), now = new Set(all[sc.i].ids);
      const c = JSON.parse(JSON.stringify(base));
      c.pieces = c.pieces.filter(p => ids.has(p.id));
      c.joints = c.joints.filter(j => ids.has(j.a) && ids.has(j.b));
      const lift = (1 - ease(Math.min(1, t / 0.5))) * Math.max(160, cam0.dist * 0.18);
      for (const p of c.pieces) if (now.has(p.id)) p.pos = [p.pos[0], p.pos[1] + lift, p.pos[2]];
      show = S.load(c); hl = [...now];
      yaw = -35 + 30 * ((sc.i + t) / Math.max(1, all.length)) - 15;
    }
    window.SimUI.renderTo(canvas, show, { cam: Object.assign({}, cam0, { yaw, pitch: 24 }), highlight: hl, res, dark: o.dark });
    // The words under the picture.
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height, fs = Math.max(11, Math.round(Math.min(W, H) / 17));
    ctx.font = `700 ${fs}px Inter,system-ui,sans-serif`;
    const l1 = wrap(ctx, sc.caption, W - fs * 1.6).slice(0, 2);
    ctx.font = `400 ${Math.round(fs * 0.82)}px Inter,system-ui,sans-serif`;
    const l2 = wrap(ctx, sc.sub || '', W - fs * 1.6).slice(0, 3);
    const bandH = fs * 0.7 + l1.length * fs * 1.2 + l2.length * fs * 1.0 + fs * 0.5;
    ctx.fillStyle = 'rgba(20,28,38,.86)'; ctx.fillRect(0, H - bandH, W, bandH);
    let y = H - bandH + fs * 1.15;
    ctx.fillStyle = '#fff'; ctx.font = `700 ${fs}px Inter,system-ui,sans-serif`;
    for (const l of l1) { ctx.fillText(l, fs * 0.8, y); y += fs * 1.2; }
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `400 ${Math.round(fs * 0.82)}px Inter,system-ui,sans-serif`;
    for (const l of l2) { ctx.fillText(l, fs * 0.8, y - fs * 0.1); y += fs * 1.0; }
    ctx.font = `600 ${Math.round(fs * 0.7)}px Inter,system-ui,sans-serif`; ctx.fillStyle = 'rgba(60,40,20,.55)';
    ctx.fillText('Learning by Making', fs * 0.6, fs * 1.1);
  }

  /* A player on a canvas: plays the course, or holds one scene. onScene(k) is told each scene change. */
  function player(canvas, d, spec, onScene) {
    const sc = scenes(spec), base = closed(d), cam = window.SimUI.fitCam(base);
    let k = 0, t0 = 0, playing = false, raf = 0, last = -1;
    const at = (kk, t) => { drawFrame(canvas, d, spec, kk, t, { base, cam }); if (kk !== last) { last = kk; onScene && onScene(kk); } };
    const tick = now => {
      if (!playing) return;
      const t = (now - t0) / 1000 / sc[k].dur;
      if (t >= 1) { if (k < sc.length - 1) { k++; t0 = now; } else { playing = false; at(k, 1); return; } }
      at(k, Math.min(1, Math.max(0, t)));
      raf = requestAnimationFrame(tick);
    };
    const api = {
      get scene() { return k; }, get playing() { return playing; }, count: sc.length,
      play() { if (k >= sc.length - 1 && !playing) k = 0; playing = true; t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); },
      pause() { playing = false; cancelAnimationFrame(raf); },
      go(i) { k = Math.max(0, Math.min(sc.length - 1, i)); if (playing) t0 = performance.now(); else at(k, 1); },
      stop() { playing = false; cancelAnimationFrame(raf); },
    };
    at(0, 0.5);
    return api;
  }

  // ---------- GIF (GIF89a, 256 fixed colours with ordered dithering, LZW) ----------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v / 16 - 0.5));
  const PAL = (() => { const p = new Uint8Array(768); let i = 0; for (let r = 0; r < 6; r++) for (let g = 0; g < 7; g++) for (let b = 0; b < 6; b++) { p[i++] = r * 51; p[i++] = Math.round(g * 42.5); p[i++] = b * 51; } return p; })();
  function indexFrame(rgba, w, h) {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, j = i * 4, t = BAYER[(y & 3) * 4 + (x & 3)];
      const r = Math.max(0, Math.min(5, Math.round(rgba[j] / 51 + t))), g = Math.max(0, Math.min(6, Math.round(rgba[j + 1] / 42.5 + t))), b = Math.max(0, Math.min(5, Math.round(rgba[j + 2] / 51 + t)));
      out[i] = r * 42 + g * 6 + b;
    }
    return out;
  }
  function lzw(ix, out) {
    const minSize = 8, clear = 256, eoi = 257;
    let size = 9, next = 258, dict = new Map(), cur = 0, bits = 0, buf = [];
    const emit = c => { cur |= c << bits; bits += size; while (bits >= 8) { buf.push(cur & 255); cur >>>= 8; bits -= 8; } };
    out.push(minSize);
    emit(clear);
    let prefix = ix[0];
    for (let i = 1; i < ix.length; i++) {
      const k = ix[i], key = (prefix << 8) | k, v = dict.get(key);
      if (v !== undefined) { prefix = v; continue; }
      emit(prefix);
      if (next === 4096) { emit(clear); dict = new Map(); next = 258; size = 9; }
      else { if (next >= (1 << size)) size++; dict.set(key, next++); }
      prefix = k;
    }
    emit(prefix); emit(eoi);
    if (bits > 0) buf.push(cur & 255);
    for (let i = 0; i < buf.length; i += 255) { const n = Math.min(255, buf.length - i); out.push(n); for (let k = 0; k < n; k++) out.push(buf[i + k]); }
    out.push(0);
  }
  function gifEncoder(w, h) {
    const out = [];
    const s = t => { for (const c of t) out.push(c.charCodeAt(0)); }, u16 = v => out.push(v & 255, (v >> 8) & 255);
    s('GIF89a'); u16(w); u16(h); out.push(0xF7, 0, 0);
    for (const v of PAL) out.push(v);
    out.push(0x21, 0xFF, 0x0B); s('NETSCAPE2.0'); out.push(3, 1, 0, 0, 0);  // loop forever
    return {
      frame(rgba, delayCs) {
        out.push(0x21, 0xF9, 4, 0); u16(delayCs); out.push(0, 0);
        out.push(0x2C); u16(0); u16(0); u16(w); u16(h); out.push(0);
        lzw(indexFrame(rgba, w, h), out);
      },
      finish() { out.push(0x3B); return new Blob([new Uint8Array(out)], { type: 'image/gif' }); },
    };
  }
  const pause = () => new Promise(r => setTimeout(r, 0));
  /* A GIF of one scene (o.scene), or of the whole course. */
  async function makeGif(d, spec, o) {
    o = o || {};
    const w = o.w || 360, h = o.h || 270, fps = o.fps || 10, sc = scenes(spec);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const base = closed(d), cam = window.SimUI.fitCam(base), enc = gifEncoder(w, h), ctx = cv.getContext('2d', { willReadFrequently: true });
    const list = o.scene != null ? [o.scene] : sc.map((_, i) => i);
    const total = list.reduce((n, k) => n + Math.round(sc[k].dur * fps), 0);
    let done = 0;
    for (const k of list) {
      const n = Math.round(sc[k].dur * fps);
      for (let f = 0; f < n; f++) {
        drawFrame(cv, d, spec, k, f / (n - 1), { base, cam, dark: false });
        enc.frame(ctx.getImageData(0, 0, w, h).data, f === n - 1 ? 120 : Math.round(100 / fps));
        done++;
        if (done % 4 === 0) { o.onProgress && o.onProgress(done / total); await pause(); }
      }
    }
    return enc.finish();
  }
  /* A video of the whole course, recorded from a canvas as it plays (mp4 where the browser can, else webm). */
  function makeVideo(d, spec, o) {
    o = o || {};
    return new Promise((resolve, reject) => {
      const cv = document.createElement('canvas'); cv.width = o.w || 720; cv.height = o.h || 540;
      if (!cv.captureStream || !window.MediaRecorder) { reject(new Error('This browser cannot record video. The GIF works everywhere.')); return; }
      const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
      if (!type) { reject(new Error('This browser cannot record video. The GIF works everywhere.')); return; }
      const sc = scenes(spec), base = closed(d), cam = window.SimUI.fitCam(base), parts = [];
      const rec = new MediaRecorder(cv.captureStream(30), { mimeType: type, videoBitsPerSecond: 2.5e6 });
      rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      rec.onstop = () => resolve({ blob: new Blob(parts, { type: type.split(';')[0] }), type: type.split(';')[0] });
      const total = sc.reduce((n, s) => n + s.dur, 0);
      let k = 0, t0 = 0, spent = 0;
      drawFrame(cv, d, spec, 0, 0, { base, cam, dark: false });
      rec.start();
      const tick = now => {
        if (!t0) t0 = now;
        const t = (now - t0) / 1000 / sc[k].dur;
        if (t >= 1) { spent += sc[k].dur; if (k === sc.length - 1) { drawFrame(cv, d, spec, k, 1, { base, cam, dark: false }); setTimeout(() => rec.stop(), 400); return; } k++; t0 = now; }
        drawFrame(cv, d, spec, k, Math.min(1, t), { base, cam, dark: false });
        o.onProgress && o.onProgress(Math.min(1, (spent + Math.min(1, t) * sc[k].dur) / total));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  window.SimCourse = { scenes, drawFrame, player, makeGif, makeVideo };
})();
