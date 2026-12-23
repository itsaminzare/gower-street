// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// Liquid green background: domain-warped noise drawn as glossy satin bands, animated slowly on the GPU.
// With a mouse, every liquid canvas also parts around the pointer like water around a ship's bow.
// Two passes keep it cheap: the noise pattern is drawn small, 30 times a second, into a texture; the canvas then
// stretches that texture and bends it around the pointer. Any <canvas class="liquid"> gets one, only while on screen;
// with reduced motion (or no WebGL) it shows a still frame or the CSS gradient behind the canvas.
(() => {
  const FRAG = `
precision highp float;
uniform float t; uniform float seed; uniform float u;
vec2 hash(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return -1.0 + 2.0 * fract(sin(p) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dot(hash(i), f), dot(hash(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
             mix(dot(hash(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(hash(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 3; i++) { v += a * noise(p); p = m * p; a *= 0.5; } return v; }
void main(){
  vec2 p = gl_FragCoord.xy / u * 0.85 + seed;
  float s = t * 0.045;
  vec2 q = vec2(fbm(p + vec2(0.0, s)), fbm(p + vec2(5.2, 1.3) - s));
  vec2 w = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + 0.7 * s), fbm(p + 3.0 * q + vec2(8.3, 2.8) - 0.6 * s));
  float f = fbm(p + 2.6 * w);
  float b = 0.5 + 0.5 * sin(f * 15.0 + w.x * 5.0 - t * 0.14);
  b = smoothstep(0.1, 0.9, b);
  float shade = 0.55 + 0.45 * smoothstep(-0.35, 0.35, f);
  vec3 dark = vec3(0.02, 0.13, 0.085), mid = vec3(0.05, 0.47, 0.30), lite = vec3(0.34, 0.84, 0.60), glow = vec3(0.88, 1.0, 0.94);
  vec3 col = mix(dark, mid, smoothstep(0.0, 0.5, b));
  col = mix(col, lite, smoothstep(0.5, 0.9, b));
  col += glow * pow(b, 7.0) * 0.4;
  gl_FragColor = vec4(col * shade, 1.0);
}`;
  const VIEW = `
precision highp float;
uniform vec2 r; uniform float u; uniform vec4 trail[64]; uniform float n; uniform sampler2D tex;
void main(){
  // Ship's wake: each recent pointer position pushes the liquid aside and sends out a ring
  vec2 m = gl_FragCoord.xy / u, disp = vec2(0.0); // trail: x, y, age (s), strength
  for (int i = 0; i < 64; i++) {
    if (float(i) >= n) break; // only the live trail points; none at all on phones
    vec4 k = trail[i];
    vec2 dv = m - k.xy; float d = length(dv) + 1e-4, a = k.z, fade = k.w * exp(-a * 0.85);
    float wd = 0.035 + a * 0.05, push = exp(-d * d / (wd * wd)); // the wake widens as it ages
    float rr = 0.015 + a * 0.09, rw = 0.012 + a * 0.02, ring = exp(-(d - rr) * (d - rr) / (rw * rw));
    disp += dv * push * (1.5 / (1.0 + a * 1.6)) * fade + dv / (d + 0.02) * ring * 0.016 * fade / (1.0 + a);
  }
  vec3 col = texture2D(tex, (m + disp) * u / r).rgb;
  vec2 c = gl_FragCoord.xy / r - 0.5; col *= 1.0 - 0.3 * dot(c, c);
  gl_FragColor = vec4(col, 1.0);
}`;
  const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function setup(canvas, i) {
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) return;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const program = (frag) => {
      const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, frag); if (!vs || !fs) return null;
      const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
      return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
    };
    const pat = program(FRAG), view = program(VIEW);
    if (!pat || !view) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(), fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const uT = gl.getUniformLocation(pat, "t"), uPU = gl.getUniformLocation(pat, "u");
    const uR = gl.getUniformLocation(view, "r"), uU = gl.getUniformLocation(view, "u"), uTrail = gl.getUniformLocation(view, "trail"), uN = gl.getUniformLocation(view, "n");
    const fine = matchMedia("(pointer: fine)").matches; // a mouse: phones and tablets get no wake and a lighter render
    const wake = !still && fine, pts = [], buf = new Float32Array(256);
    const sc = fine ? 0.6 : 0.4, psc = fine ? 0.4 : 0.3; // canvas and pattern resolution, per CSS pixel
    let unit = 1, pw = 2, ph = 2;
    gl.useProgram(pat); gl.uniform1f(gl.getUniformLocation(pat, "seed"), Number(canvas.dataset.seed || i * 3.7));
    canvas.classList.add("on");

    let visible = false, raf = 0;
    const t0 = performance.now() - (Number(canvas.dataset.start) || 12) * 1000;
    let resized = true, lastPat = -1e9, lastView = -1e9;
    function size() {
      resized = false;
      const cw = canvas.clientWidth, ch = canvas.clientHeight, w = Math.max(2, Math.round(cw * sc)), h = Math.max(2, Math.round(ch * sc));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      pw = Math.max(2, Math.round(cw * psc)); ph = Math.max(2, Math.round(ch * psc));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, pw, ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const screen = Math.min(ch, innerHeight); unit = screen * sc; // pattern scale follows the screen, not the canvas
      gl.useProgram(pat); gl.uniform1f(uPU, screen * psc);
      gl.useProgram(view); gl.uniform2f(uR, w, h); gl.uniform1f(uU, unit);
      lastPat = -1e9;
    }
    if (wake) addEventListener("pointermove", (e) => {
      const b = canvas.getBoundingClientRect();
      if (e.clientY < b.top || e.clientY > b.bottom) return;
      const x = (e.clientX - b.left) * sc, y = (b.bottom - e.clientY) * sc, now = performance.now(), last = pts[pts.length - 1];
      const dist = last ? Math.hypot(x - last.x, y - last.y) : 99;
      if (dist < 11 * sc) return;
      const speed = last ? (dist * 0.8) / sc / Math.max(16, now - last.t) : 0.5;
      pts.push({ x, y, t: now, s: Math.min(1, Math.max(0.3, speed * 1.4)) }); if (pts.length > 64) pts.shift();
    }, { passive: true });
    function trail(now) {
      let k = 0;
      while (pts.length && now - pts[0].t >= 5000) pts.shift();
      // taper the tail so the wake has no visible end: the oldest points and the last seconds of life fade to nothing
      pts.forEach((q, j) => {
        const a = (now - q.t) / 1000; if (a >= 5) return;
        const tail = Math.min(1, (j + 1) / 20), late = Math.min(1, (5 - a) / 2);
        buf.set([q.x / unit, q.y / unit, a, q.s * tail * late * late], 4 * k++);
      });
      gl.uniform4fv(uTrail, buf); gl.uniform1f(uN, k);
    }
    function draw(now) {
      if (visible && !still) raf = requestAnimationFrame(draw);
      if (resized) size();
      const newPat = now - lastPat > 31; // the pattern drifts slowly, so 30 a second is plenty
      if (!newPat && (!pts.length || now - lastView < 15)) return; // nothing to redraw, or already at 60 a second
      if (newPat) {
        lastPat = now; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, pw, ph);
        gl.useProgram(pat); gl.uniform1f(uT, (now - t0) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      lastView = now; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(view); if (wake) trail(now); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting; cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(draw);
    }).observe(canvas);
    const onSize = () => { resized = true; if (still) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } };
    if ("ResizeObserver" in window) new ResizeObserver(onSize).observe(canvas);
    addEventListener("resize", onSize);
    document.addEventListener("visibilitychange", () => { cancelAnimationFrame(raf); if (!document.hidden && visible) raf = requestAnimationFrame(draw); });
  }
  document.querySelectorAll("canvas.liquid").forEach(setup);
})();
