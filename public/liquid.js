// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// Liquid green background: domain-warped noise drawn as glossy satin bands, animated slowly on the GPU.
// A canvas with data-wake also parts around the pointer like water around a ship's bow.
// Any <canvas class="liquid"> gets one. Renders at reduced resolution and only while on screen;
// with reduced motion (or no WebGL) it shows a still frame or the CSS gradient behind the canvas.
(() => {
  const FRAG = `
precision highp float;
uniform vec2 r; uniform float t; uniform float seed; uniform float u; uniform vec4 trail[64]; uniform float n;
vec2 hash(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return -1.0 + 2.0 * fract(sin(p) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dot(hash(i), f), dot(hash(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
             mix(dot(hash(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(hash(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 3; i++) { v += a * noise(p); p = m * p; a *= 0.5; } return v; }
void main(){
  // Ship's wake: each recent pointer position pushes the liquid aside and sends out a ring
  vec2 m = gl_FragCoord.xy / u, disp = vec2(0.0); // trail: x, y, age (s), strength
  for (int i = 0; i < 64; i++) {
    if (float(i) >= n) break; // only the live trail points; none at all on phones
    vec4 k = trail[i];
    vec2 dv = m - k.xy; float d = length(dv) + 1e-4, a = k.z, fade = k.w * exp(-a * 0.85);
    float wd = 0.035 + a * 0.05, push = exp(-d * d / (wd * wd)); // the wake widens as it ages
    float rr = 0.015 + a * 0.09, rw = 0.012 + a * 0.02, ring = exp(-(d - rr) * (d - rr) / (rw * rw));
    disp += dv * push * (1.0 / (1.0 + a * 1.6)) * fade + dv / (d + 0.02) * ring * 0.01 * fade / (1.0 + a);
  }
  vec2 p = (m + disp) * 0.85 + seed;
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
  col *= shade;
  vec2 c = gl_FragCoord.xy / r - 0.5; col *= 1.0 - 0.3 * dot(c, c);
  gl_FragColor = vec4(col, 1.0);
}`;
  const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SCALE = 0.5; // half resolution: the pattern is soft, so this costs nothing visible

  function setup(canvas, i) {
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) return;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(pr, "r"), uT = gl.getUniformLocation(pr, "t"), uU = gl.getUniformLocation(pr, "u"), uTrail = gl.getUniformLocation(pr, "trail"), uN = gl.getUniformLocation(pr, "n");
    const fine = matchMedia("(pointer: fine)").matches; // a mouse: phones and tablets get no wake and a lighter render
    const wake = "wake" in canvas.dataset && !still && fine, pts = [], buf = new Float32Array(256);
    const sc = wake ? 0.8 : fine ? SCALE : 0.35; // the wake has fine detail, so its canvas renders sharper
    let unit = 1;
    gl.uniform1f(gl.getUniformLocation(pr, "seed"), Number(canvas.dataset.seed || i * 3.7));
    canvas.classList.add("on");

    let visible = false, raf = 0;
    const t0 = performance.now() - (Number(canvas.dataset.start) || 12) * 1000;
    function size() {
      const w = Math.max(2, Math.round(canvas.clientWidth * sc)), h = Math.max(2, Math.round(canvas.clientHeight * sc));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(uR, w, h);
      unit = Math.min(h, Math.round(innerHeight * sc)); gl.uniform1f(uU, unit); // pattern scale follows the screen, not the canvas
    }
    if (wake) addEventListener("pointermove", (e) => {
      const b = canvas.getBoundingClientRect();
      if (e.clientY < b.top || e.clientY > b.bottom) return;
      const x = (e.clientX - b.left) * sc, y = (b.bottom - e.clientY) * sc, now = performance.now(), last = pts[pts.length - 1];
      const dist = last ? Math.hypot(x - last.x, y - last.y) : 99;
      if (dist < 9) return;
      const speed = last ? dist / Math.max(16, now - last.t) : 0.5;
      pts.push({ x, y, t: now, s: Math.min(1, Math.max(0.3, speed * 1.4)) }); if (pts.length > 64) pts.shift();
    }, { passive: true });
    function trail(now) {
      let k = 0;
      // taper the tail so the wake has no visible end: the oldest points and the last seconds of life fade to nothing
      pts.forEach((q, j) => {
        const a = (now - q.t) / 1000; if (a >= 5) return;
        const tail = Math.min(1, (j + 1) / 20), late = Math.min(1, (5 - a) / 2);
        buf.set([q.x / unit, q.y / unit, a, q.s * tail * late * late], 4 * k++);
      });
      gl.uniform4fv(uTrail, buf); gl.uniform1f(uN, k);
    }
    function draw(now) {
      size(); if (wake) trail(now); gl.uniform1f(uT, (now - t0) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (visible && !still) raf = requestAnimationFrame(draw);
    }
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting; cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(draw);
    }).observe(canvas);
    addEventListener("resize", () => { if (still || !visible) requestAnimationFrame(draw); });
    document.addEventListener("visibilitychange", () => { cancelAnimationFrame(raf); if (!document.hidden && visible) raf = requestAnimationFrame(draw); });
  }
  document.querySelectorAll("canvas.liquid").forEach(setup);
})();
