/* RIOSFARMA — Mapa do pulmão em 3D: longarinas, colunas, paletes e cargas (WebGL 2, sem biblioteca externa).
 * Só desenha o que a análise já calculou: cores, textos e situação vêm das mesmas fontes do mapa plano.
 * Um único canvas é reaproveitado por todas as páginas e só redesenha quando algo muda. */
(function (g) {
  'use strict';
  const RF = (g.RF = g.RF || {});
  const U = RF.util;
  const P = RF.physical;

  /* ---------------- Medidas (metros aproximados) ---------------- */
  const CW = 1.3;        // largura de uma posição
  const LH = 1.5;        // altura de um nível
  const D = 1.15;        // profundidade da longarina
  const AISLE = 3.2;     // rua (corredor)
  const PITCH = AISLE + 2 * D + 0.5; // distância entre ruas
  const GAP = 3;         // espaço entre os dois galpões
  const BASE = 0.2;      // topo da primeira longarina
  const FOV = 45 * Math.PI / 180;

  /* ---------------- Matemática ---------------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  /** Posição e eixos da câmera a partir de alvo, giro, inclinação e distância. */
  function camAxes(c) {
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const back = [Math.sin(c.yaw) * cp, sp, Math.cos(c.yaw) * cp];
    const eye = [c.x + back[0] * c.dist, Math.max(0.3, c.y + back[1] * c.dist), c.z + back[2] * c.dist];
    const f = norm(sub([c.x, c.y, c.z], eye));
    const r = norm(cross(f, [0, 1, 0]));
    return { eye, f, r, u: cross(r, f) };
  }

  function viewProj(c, aspect) {
    const { eye, f, r, u } = camAxes(c);
    const t = 1 / Math.tan(FOV / 2), n = 0.15, far = 400;
    const a = (far + n) / (n - far), b = (2 * far * n) / (n - far);
    const v = [[r, -dot(r, eye)], [u, -dot(u, eye)], [[-f[0], -f[1], -f[2]], dot(f, eye)]];
    const m = new Float32Array(16);
    for (let k = 0; k < 4; k++) {
      const c0 = k < 3 ? v[0][0][k] : v[0][1], c1 = k < 3 ? v[1][0][k] : v[1][1], c2 = k < 3 ? v[2][0][k] : v[2][1];
      m[k * 4] = (t / aspect) * c0;
      m[k * 4 + 1] = t * c1;
      m[k * 4 + 2] = a * c2 + (k === 3 ? b : 0);
      m[k * 4 + 3] = -c2;
    }
    return m;
  }

  /* ---------------- Cores: lidas das mesmas variáveis do mapa plano ---------------- */
  function hex(h) {
    h = String(h || '').trim().replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    const n = parseInt(h, 16);
    return isNaN(n) ? [0.5, 0.5, 0.5] : [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function palette() {
    const s = getComputedStyle(cur.wrap); // no portal as cores ficam no módulo, não na raiz da página
    const v = (k) => hex(s.getPropertyValue(k));
    const dark = document.documentElement.dataset.theme === 'escuro';
    return {
      dark,
      bg: dark ? hex('#131c2e') : hex('#dfe7f3'), floor: dark ? hex('#27324a') : hex('#c6ccd6'), aisle: dark ? hex('#33405c') : hex('#b3bac6'),
      post: hex('#1d4fa8'), beam: hex('#f07818'), brace: hex('#3f6cbd'), wood: hex('#b98a55'), wood2: hex('#8f6636'), yellow: hex('#f5c518'),
      plate: [1, 1, 1], ink: hex('#0f1d3a'), white: [1, 1, 1], sign: hex('#0b3b94'),
      ghost: dark ? hex('#8fa0c4') : hex('#6b7688'),
      occ: [v('--m-occ-bg'), v('--m-occ'), v('--m-occ-text')], pal: [v('--m-pal-bg'), v('--m-pal'), v('--m-pal-text')],
      alert: [v('--m-alert-bg'), v('--m-alert'), v('--m-alert-text')], empty: [v('--m-empty'), v('--m-empty-border'), dark ? hex('#eafff1') : v('--m-empty-text')],
      ctrl: [v('--m-ctrl-bg'), hex('#8b95a7'), [1, 1, 1]], fxEmpty: v('--m-fxempty-border'), fixed: hex('#111827'), red: v('--m-ctrl'),
    };
  }

  /* ---------------- WebGL ---------------- */
  const VS_BOX = `#version 300 es
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
  layout(location=2) in vec3 iC; layout(location=3) in vec3 iS; layout(location=4) in vec4 iCol; layout(location=5) in vec4 iEdge;
  uniform mat4 uM; uniform vec3 uEye;
  out vec3 vL; flat out vec3 vH; flat out vec3 vN; flat out vec4 vCol; flat out vec4 vEdge; out float vDist;
  void main(){ vec3 p = iC + aP*iS; vL = aP*iS; vH = iS*0.5; vN = aN; vCol = iCol; vEdge = iEdge; vDist = distance(p,uEye); gl_Position = uM*vec4(p,1.0); }`;
  const FS_BOX = `#version 300 es
  precision highp float;
  in vec3 vL; flat in vec3 vH; flat in vec3 vN; flat in vec4 vCol; flat in vec4 vEdge; in float vDist;
  uniform vec3 uBg; out vec4 o;
  void main(){
    vec3 an = abs(vN);
    vec3 d = vH - abs(vL) + an*1e3;
    float m = min(d.x, min(d.y, d.z));
    float fw = max(fwidth(m), 1e-4);
    float w = vEdge.a > 0.0 ? max(vEdge.a, min(fw, vEdge.a*2.0)) : 0.0;
    float e = vEdge.a > 0.0 ? 1.0 - smoothstep(w - fw*0.5, w + fw*0.5, m) : 0.0;
    float light = an.y > 0.5 ? (vN.y > 0.0 ? 1.04 : 0.55) : (an.x > 0.5 ? 0.97 : 0.80);
    light *= mix(0.90, 1.0, smoothstep(-1.0, 0.6, vL.y/max(vH.y, 0.001)));
    vec3 c = mix(vCol.rgb*light, vEdge.rgb, e);
    float a = mix(vCol.a, vCol.a < 1.0 ? min(1.0, vCol.a*2.6) : 1.0, e);
    o = vec4(mix(c, uBg, smoothstep(70.0, 190.0, vDist)*0.75), a);
  }`;
  const VS_Q = `#version 300 es
  layout(location=0) in vec2 aP; layout(location=2) in vec3 iC; layout(location=3) in vec3 iR; layout(location=4) in vec3 iU; layout(location=5) in vec4 iUV; layout(location=6) in vec4 iCol;
  uniform mat4 uM; out vec2 vT; flat out vec4 vCol;
  void main(){ vec3 p = iC + iR*aP.x + iU*aP.y; vT = iUV.xy + vec2(aP.x+0.5, 0.5-aP.y)*iUV.zw; vCol = iCol; gl_Position = uM*vec4(p,1.0); }`;
  const FS_Q = `#version 300 es
  precision mediump float; in vec2 vT; flat in vec4 vCol; uniform sampler2D uT; out vec4 o;
  void main(){ float a = texture(uT, vT).a*vCol.a; if (a < 0.03) discard; o = vec4(vCol.rgb, a); }`;

  let GL = null; // { gl, canvas, ... } — criado uma vez
  let suportado = null;

  function ok() {
    if (suportado !== null) return suportado;
    try {
      const c = document.createElement('canvas');
      suportado = !!(g.WebGL2RenderingContext && initGL(c));
    } catch (e) { suportado = false; }
    return suportado;
  }

  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    const u = (n) => gl.getUniformLocation(p, n);
    return { p, uM: u('uM'), uEye: u('uEye'), uBg: u('uBg'), uT: u('uT') };
  }

  /** Letras usadas nos rótulos, desenhadas uma vez numa textura. */
  const CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,-/()+:%·←★⚠█ÁÂÃÀÉÊÍÓÔÕÚÇáâãàéêíóôõúç°º?';
  function glyphs(gl) {
    const S = 64, cols = 16, W = 1024, H = 512;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left';
    x.font = '700 44px "Segoe UI", Roboto, Arial, sans-serif';
    const map = {};
    [...CHARS].forEach((ch, i) => {
      const px = (i % cols) * S, py = Math.floor(i / cols) * S;
      let w = Math.min(S - 8, x.measureText(ch).width);
      if (ch === '█') { x.fillRect(px, py, S, S); map[ch] = { uv: [(px + 24) / W, (py + 24) / H, 16 / W, 16 / H], w: 1 }; return; }
      if (ch === '⚠') {
        w = 52;
        x.beginPath(); x.moveTo(px + 30, py + 8); x.lineTo(px + 55, py + 54); x.lineTo(px + 5, py + 54); x.closePath(); x.fill();
        x.globalCompositeOperation = 'destination-out';
        x.fillRect(px + 27, py + 23, 6, 16); x.fillRect(px + 27, py + 43, 6, 6);
        x.globalCompositeOperation = 'source-over';
      } else x.fillText(ch, px + 4, py + S / 2 + 2);
      map[ch] = { uv: [px / W, py / H, (w + 8) / W, S / H], w: (w + 8) / S, adv: (w + (ch === '⚠' ? 6 : 1)) / S };
    });
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return { t, map };
  }

  function initGL(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const box = program(gl, VS_BOX, FS_BOX), quad = program(gl, VS_Q, FS_Q);
    // cubo unitário (posição + normal) e quadrado unitário
    const cube = [];
    for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
      const n = [0, 0, 0]; n[ax] = s;
      const a = (ax + 1) % 3, b = (ax + 2) % 3;
      const pt = (i, j) => { const q = [0, 0, 0]; q[ax] = s / 2; q[a] = i / 2; q[b] = j / 2; return q; };
      const q = s > 0 ? [pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1)] : [pt(-1, -1), pt(-1, 1), pt(1, 1), pt(1, -1)];
      for (const k of [0, 1, 2, 0, 2, 3]) cube.push(...q[k], ...n);
    }
    const vbo = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; };
    const cubeB = vbo(cube), quadB = vbo([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5]);
    /** Conjunto de instâncias: `attrs` = [local, tamanho] por instância. */
    const batch = (base, baseAttrs, attrs) => {
      const vao = gl.createVertexArray(), buf = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, base);
      const bs = baseAttrs.reduce((s, x) => s + x[1], 0) * 4;
      let off = 0;
      for (const [loc, n] of baseAttrs) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, bs, off); off += n * 4; }
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const st = attrs.reduce((s, x) => s + x[1], 0);
      off = 0;
      for (const [loc, n] of attrs) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, st * 4, off); gl.vertexAttribDivisor(loc, 1); off += n * 4; }
      gl.bindVertexArray(null);
      return { vao, buf, st, n: 0, set(arr) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW); this.n = arr.length / st; } };
    };
    const BOX = [[2, 3], [3, 3], [4, 4], [5, 4]], QUAD = [[2, 3], [3, 3], [4, 3], [5, 4], [6, 4]], CB = [[0, 3], [1, 3]];
    GL = {
      gl, canvas, box, quad, font: glyphs(gl),
      solid: batch(cubeB, CB, BOX), glass: batch(cubeB, CB, BOX), hover: batch(cubeB, CB, BOX), text: batch(quadB, [[0, 2]], QUAD),
    };
    if (gl.getError() && !gl.isContextLost()) return false;
    canvas.className = 'm3-canvas';
    canvas.tabIndex = 0;
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { initGLAgain(); });
    bindInput(canvas);
    return true;
  }
  let religando = false;
  function initGLAgain() {
    // o navegador devolveu o contexto (ex.: economia de memória): refaz tudo num canvas novo
    if (religando) return;
    religando = true;
    try {
      const old = GL.canvas, c = document.createElement('canvas');
      if (initGL(c) && cur) { old.replaceWith(c); build(); draw(); }
    } finally { religando = false; }
  }

  /* ---------------- Cena ---------------- */
  let cur = null;               // mapa em exibição
  const memo = {};              // câmera e vista de cada página, para redesenhar sem perder a posição
  let ladoMemo = 'o';

  /** Separa os endereços por rua e aplica o destaque, com a mesma regra do mapa plano. */
  function collect(an, opts) {
    const streets = [];
    let matched = 0, shown = 0;
    let gap = 0, ant = '';
    for (const t of P.trechos(opts.streets || an.streets, opts.galpao)) {
      const { rua, lado, galpao, nome, rotulo, id } = t;
      const st = P.STREETS[+rua];
      if (!st) continue;
      const cells = an.addresses.filter((a) => P.noTrecho(t, a.endereco)).map((a) => ({ a, pos: +a.endereco.slice(3, 5), h: +a.endereco.slice(6), on: !opts.match || !!opts.match(a) }));
      const m = cells.filter((c) => c.on).length;
      if (!cells.length || (opts.match && !m)) continue;
      matched += m; shown += cells.length;
      if (ant && ant !== galpao) gap += GAP; // espaço entre os galpões
      ant = galpao;
      streets.push({ rua, lado, galpao, nome, rotulo, id, st, cells, cx: streets.length * PITCH + gap });
    }
    return { streets, matched, shown };
  }

  const idx = (pos) => (pos % 2 ? (pos - 1) / 2 : pos / 2 - 1);
  const levels = (st) => 7 - st.min;
  const rackH = (st) => BASE + levels(st) * LH;
  const sideLen = (st, odd) => (odd ? (st.impar + 1) / 2 : st.par / 2);

  /** O trecho tem este lado? A Rua 03 tem só um em cada galpão. */
  const tem = (s, odd) => !s.lado || (s.lado === 'o') === odd;
  const runLen = (s) => Math.max(tem(s, true) ? sideLen(s.st, true) : 0, tem(s, false) ? sideLen(s.st, false) : 0) * CW;

  function build() {
    const { streets, an, opts, state } = cur;
    const C = palette();
    cur.C = C;
    const solid = [], glass = [], text = [];
    const F = GL.font.map;
    const box = (arr, x, y, z, sx, sy, sz, col, edge, ew, alpha) => arr.push(x, y, z, sx, sy, sz, col[0], col[1], col[2], alpha == null ? 1 : alpha, ...(edge || col), ew || 0);
    /** Quadrado solto, para as travas inclinadas e as faixas. */
    const flat = (c, r, u, col, a) => text.push(...c, ...r, ...u, ...F['█'].uv, ...col, a == null ? 1 : a);
    /** Texto centralizado em `c`; r = direita e u = para cima (unitários). */
    const write = (str, c, r, u, h, maxW, col) => {
      const gs = [...String(str)].map((ch) => F[ch] || F['?']);
      let w = gs.reduce((s, q) => s + (q.adv || q.w), 0) * h;
      if (maxW && w > maxW) { h *= maxW / w; w = maxW; }
      let x = -w / 2;
      for (const q of gs) {
        const gw = q.w * h, k = x + gw / 2 - 0.06 * h;
        text.push(c[0] + r[0] * k, c[1] + r[1] * k, c[2] + r[2] * k, r[0] * gw, r[1] * gw, r[2] * gw, u[0] * h, u[1] * h, u[2] * h, ...q.uv, ...col, 1);
        x += (q.adv || q.w) * h;
      }
    };
    const UP = [0, 1, 0];
    const picks = [];
    const lado = state.view === 'o' || state.view === 'e' ? state.view : '';
    const vis = lado ? streets.filter((s) => s.id === state.foc) : streets;
    const maxLen = Math.max(...vis.map(runLen));
    const x0 = vis[0].cx - PITCH / 2 - 0.6, x1 = vis[vis.length - 1].cx + PITCH / 2 + 0.6;
    box(solid, (x0 + x1) / 2, -0.06, -maxLen / 2 + 0.6, x1 - x0, 0.1, maxLen + 6, C.floor);

    // nome de cada galpão, no piso e suspenso na entrada
    if (!lado) for (const n of [...new Set(vis.map((s) => s.galpao))]) {
      const l = vis.filter((s) => s.galpao === n), a = l[0].cx, b = l[l.length - 1].cx, m = (a + b) / 2, y = Math.max(...l.map((s) => rackH(s.st))) + 2.15;
      write(l[0].nome.toUpperCase(), [m, 0.02, 2.85], [1, 0, 0], [0, 0, -1], 1.1, b - a + AISLE + 1, C.sign);
      box(solid, m, y, 0.1, 5.6, 1.05, 0.1, C.beam, C.white, 0.04);
      write(l[0].nome.toUpperCase(), [m, y, 0.17], [1, 0, 0], UP, 0.95, 5.2, C.ink);
      write(l[0].nome.toUpperCase(), [m, y, 0.03], [-1, 0, 0], UP, 0.95, 5.2, C.ink);
    }

    for (const s of vis) {
      const { cx, st } = s;
      const len = runLen(s);
      const H = rackH(st);
      // rua: piso, faixas amarelas e eixo tracejado
      box(solid, cx, -0.005, -len / 2 + 0.6, AISLE - 0.1, 0.02, len + 4.4, C.aisle);
      for (const k of [-1, 1]) box(solid, cx + k * (AISLE / 2 - 0.12), 0.008, -len / 2, 0.09, 0.012, len, C.yellow);
      for (let z = 0.4; z < len; z += 1.6) box(solid, cx, 0.008, -z, 0.07, 0.012, 0.8, C.white);
      write(`RUA ${s.rua}`, [cx, 0.02, 1.55], [1, 0, 0], [0, 0, -1], 1.0, AISLE - 0.4, C.white);
      if (!lado) {
        // placa suspensa na entrada
        box(solid, cx, H + 0.75, 0.1, 2.3, 0.75, 0.08, C.sign, C.white, 0.035);
        write(`RUA ${s.rua}`, [cx, H + 0.75, 0.15], [1, 0, 0], UP, 0.72, 2.0, C.white);
        write(`RUA ${s.rua}`, [cx, H + 0.75, 0.05], [-1, 0, 0], UP, 0.72, 2.0, C.white);
        for (const k of [-1, 1]) box(solid, cx + k * (AISLE / 2 + 0.03), (H + 1.12) / 2, 0.1, 0.09, H + 1.12, 0.09, C.post);
        box(solid, cx, H + 1.16, 0.1, AISLE + 0.15, 0.08, 0.09, C.post);
      }

      for (const odd of [true, false]) {
        if ((lado && (lado === 'o') !== odd) || !tem(s, odd)) continue;
        const n = odd ? 1 : -1;                       // para onde a frente olha
        const front = cx - n * (AISLE / 2), mid = front - n * D / 2;
        const right = [0, 0, -n];                     // direita de quem olha da rua
        const cnt = sideLen(st, odd);
        // colunas a cada duas posições, com travas
        for (let i = 0; i <= cnt; i += i + 2 > cnt && i < cnt ? cnt - i : 2) {
          const z = -i * CW;
          for (const k of [0, 1]) box(solid, front - n * (0.05 + k * (D - 0.1)), H / 2, z, 0.1, H, 0.09, C.post);
          for (const k of [0, 1]) box(solid, front - n * (0.05 + k * (D - 0.1)), 0.015, z, 0.2, 0.03, 0.2, C.brace);
          for (let l = 0; l < levels(st); l++) {
            const y = BASE + l * LH, dy = LH * (l % 2 ? -1 : 1), w = D - 0.2, L = Math.hypot(w, dy);
            const r = [w, dy, 0], u = [(-dy / L) * 0.06, (w / L) * 0.06, 0];
            for (const e of [-0.02, 0.02]) flat([mid, y + LH / 2, z + e], r, u, C.brace);
          }
        }
        // altura de cada nível, na ponta da longarina
        for (let l = 0; l < levels(st); l++) {
          const y = BASE + l * LH + 0.62;
          box(solid, front - n * 0.05, y, 0.46, 0.03, 0.34, 0.72, C.sign, C.white, 0.02);
          write(`Alt. ${U.pad2(l + st.min)}`, [front - n * 0.05 + n * 0.025, y, 0.46], right, UP, 0.27, 0.64, C.white);
          write(`Alt. ${U.pad2(l + st.min)}`, [front - n * 0.05 - n * 0.025, y, 0.46], [0, 0, n], UP, 0.27, 0.64, C.white);
        }
        const seen = new Set();
        for (const c of s.cells) {
          if ((c.pos % 2 === 1) !== odd) continue;
          const z = -(idx(c.pos) + 0.5) * CW, y = BASE + (c.h - st.min) * LH;
          if (!seen.has(c.pos)) {
            seen.add(c.pos);
            // número da posição: placa no alto e pintura no piso
            box(solid, front - n * 0.05, H + 0.2, z, 0.05, 0.36, 0.62, C.sign, C.white, 0.02);
            write(U.pad2(c.pos), [front - n * 0.05 + n * 0.035, H + 0.2, z], right, UP, 0.38, 0.5, C.white);
            write(U.pad2(c.pos), [front + n * 0.32, 0.02, z], [1, 0, 0], [0, 0, -1], 0.42, 0.4, C.white);
            picks.push({ pos: `${s.rua}.${U.pad2(c.pos)}`, on: true, min: [mid - D / 2, H, z - CW / 2], max: [mid + D / 2, H + 0.42, z + CW / 2] });
          }
          cell(c, z, y);
        }
        function cell(c, z, y) {
          const a = c.a, info = RF.ui.map.cellInfo(a, opts, true);
          // longarinas da frente e do fundo, com a placa do endereço
          box(solid, front - n * 0.03, y - 0.085, z, 0.07, 0.17, CW, C.beam);
          box(solid, front - n * (D - 0.03), y - 0.085, z, 0.07, 0.17, CW, C.beam);
          const pf = front + n * 0.008;
          box(solid, pf, y - 0.085, z, 0.02, 0.155, 0.84, C.plate);
          write(a.endereco, [pf + n * 0.014, y - 0.085, z], right, UP, 0.2, 0.8, C.ink);
          picks.push({ a, tip: info.tip, on: c.on, min: [mid - D / 2, y - 0.14, z - CW / 2], max: [mid + D / 2, y + LH - 0.14, z + CW / 2] });
          const w = CW - 0.2, dp = D - 0.12, f = front - n * 0.05; // frente da carga
          if (!c.on) { box(glass, mid, y + 0.5, z, dp, 0.85, w, C.ghost, C.ghost, 0.012, 0.13); return; }
          if (a.status === 'sem-info') { box(glass, mid, y + 0.5, z, dp, 0.95, w, C.ghost, C.ghost, 0.015, 0.16); return; }
          const occ = a.status === 'ocupado', ctrl = occ && (a.areaControlados || a.temControlado);
          const [bg, edge, ink] = ctrl ? C.ctrl : a.irregular ? C.alert : occ ? (a.paleteFechado ? C.pal : C.occ) : C.empty;
          const fx = f + n * 0.012;
          let y0 = y + 0.02, h = 1.12;
          if (!occ) {
            // vazio: vão livre, com moldura; o fixo vazio tem moldura grossa
            box(glass, mid, y + 0.02, z, dp, 0.035, w, bg, a.fixo ? C.fxEmpty : edge, a.fixo ? 0.07 : 0.03, 0.95);
            box(glass, mid, y0 + h / 2 + 0.02, z, dp, h, w, bg, a.fixo ? C.fxEmpty : edge, a.fixo ? 0.075 : 0.022, a.fixo ? 0.5 : 0.36);
          } else {
            // palete de madeira
            box(solid, mid, y + 0.125, z, dp, 0.035, w + 0.04, C.wood);
            for (const k of [-1, 0, 1]) box(solid, mid, y + 0.055, z + k * (w / 2 - 0.05), dp, 0.105, 0.1, C.wood2);
            y0 = y + 0.145;
            const few = a.paleteFechado || a.produtos.length < 2;
            h = few ? 1.0 : 0.76;
            const be = a.fixo && !ctrl ? C.fixed : edge, bw = a.fixo && !ctrl ? 0.05 : 0.024;
            box(solid, mid, y0 + h / 2, z, dp, h, w, bg, be, bw);
            if (!few) {
              // caixas de cima: uma por produto, até três
              const q = Math.min(3, a.produtos.length - 1 || 1), cw = w / 3;
              for (let i = 0; i < q; i++) {
                const hh = [0.25, 0.17, 0.21][(i + c.pos) % 3];
                box(solid, mid, y0 + h + hh / 2, z - n * (-w / 2 + cw * (i + 0.5)), dp - 0.06, hh, cw - 0.02, bg, edge, 0.018);
              }
            }
          }
          const main = info.main.replace(/^[★⚠]\s*/, ''), tall = h > 0.9;
          const ty = y0 + h * (info.qty ? 0.55 : 0.46);
          if (main) write(main, [fx, ty, z], right, UP, 0.27, w - (a.fixo && !occ ? 0.24 : 0.12), ink);
          if (info.qty) write(info.qty.replace(/^Fixo vazio (?=←)/, ''), [fx, ty - (tall ? 0.3 : 0.27), z], right, UP, 0.25, w - (a.fixo && !occ ? 0.24 : 0.12), ink);
          const top = y0 + h - 0.16;
          if (a.fixo) write('★', [fx, top, z - right[2] * (w / 2 - 0.17)], right, UP, 0.27, 0, ink);
          if (a.irregular) write('⚠', [fx, top, z + right[2] * (w / 2 - 0.18)], right, UP, 0.27, 0, ctrl ? [1, 0.36, 0.3] : C.red);
        }
      }
    }
    GL.solid.set(solid); GL.glass.set(glass); GL.text.set(text);
    cur.picks = picks; cur.vis = vis;
    cur.bounds = { x0: x0 - 2, x1: x1 + 2, len: maxLen, H: Math.max(...vis.map((s) => rackH(s.st))) };
    setHover(null);
  }

  /* ---------------- Câmera ---------------- */
  const aspect = () => { const r = cur.wrap.getBoundingClientRect(); return Math.max(0.3, (r.width || 800) / (r.height || 500)); };

  function homeCam() {
    const { streets, state } = cur;
    const s = streets.find((x) => x.id === state.foc) || streets[0];
    const H = rackH(s.st), as = aspect(), t = Math.tan(FOV / 2);
    if (state.view === 'o' || state.view === 'e') {
      const odd = state.view === 'o';
      const dist = (H + 2.3) / 2 / t, hw = dist * t * as, len = sideLen(s.st, odd) * CW, mg = Math.min(2.7, hw * 0.42);
      // com destaque, começa no primeiro endereço destacado deste lado
      const first = cur.opts.match ? Math.min(...s.cells.filter((c) => c.on && c.pos % 2 === (odd ? 1 : 0)).map((c) => idx(c.pos))) : 0;
      const z0 = isFinite(first) && first * CW > hw * 1.5 ? -(first + 0.5) * CW : -(hw - mg);
      const z = 2 * hw > len + 1.5 ? -len / 2 : clamp(z0, -(len - hw + 0.6), -(hw - mg));
      return { x: s.cx - (odd ? 1 : -1) * (AISLE / 2), y: H / 2 + 0.45, z, yaw: (odd ? 1 : -1) * (Math.PI / 2 - 0.2), pitch: 0.07, dist };
    }
    if (state.view === 'rua') return { x: s.cx, y: H * 0.46, z: -3, yaw: 0, pitch: 0.07, dist: clamp(9.5 / Math.min(1.5, as), 9.5, 15) };
    const len = cur.bounds.len;
    if (streets.length === 1) return { x: s.cx, y: H * 0.42, z: -len * 0.2, yaw: 0.36, pitch: 0.36, dist: 20 * Math.max(1, 1.15 / as) };
    // todas as ruas: afasta até caber tudo na tela
    const x0 = streets[0].cx - PITCH / 2, x1 = streets[streets.length - 1].cx + PITCH / 2, top = cur.bounds.H + 1.2;
    const c = { x: (x0 + x1) / 2, y: 0.5, z: -len * 0.45, yaw: 0.5, pitch: 0.62, dist: 15 };
    const fits = () => {
      const m = viewProj(c, as);
      for (const x of [x0, x1]) for (const y of [0, top]) for (const z of [1, -len]) {
        const w = m[3] * x + m[7] * y + m[11] * z + m[15];
        if (w <= 0 || Math.abs((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) > 0.96 || Math.abs((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) > 0.93) return false;
      }
      return true;
    };
    while (!fits() && c.dist < 128) c.dist *= 1.05;
    return c;
  }

  let anim = 0;
  function moveTo(target, instant) {
    cancelAnimationFrame(anim);
    limit(target);
    const st = cur.state, from = st.cam;
    if (instant || !from || document.hidden || (g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches)) { st.cam = { ...target }; draw(); return; }
    // gira pelo caminho mais curto
    const dyaw = Math.atan2(Math.sin(target.yaw - from.yaw), Math.cos(target.yaw - from.yaw));
    const a = { ...from }, t0 = performance.now(), me = cur;
    const step = (now) => {
      if (cur !== me) return;
      const k = clamp((now - t0) / 380, 0, 1), e = k * k * (3 - 2 * k), c = {};
      for (const p of ['x', 'y', 'z', 'pitch', 'dist']) c[p] = a[p] + (target[p] - a[p]) * e;
      c.yaw = a.yaw + dyaw * e;
      st.cam = c;
      draw();
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  function limit(c) {
    const b = cur.bounds;
    c.x = clamp(c.x, b.x0, b.x1); c.y = clamp(c.y, 0.3, b.H + 1); c.z = clamp(c.z, -b.len - 1, 3);
    c.pitch = clamp(c.pitch, -0.35, 1.45); c.dist = clamp(c.dist, 1.8, 130);
    return c;
  }

  function change(fn) { cancelAnimationFrame(anim); fn(cur.state.cam); limit(cur.state.cam); draw(); }
  function pan(dx, dy) {
    const r = cur.wrap.getBoundingClientRect();
    change((c) => {
      const k = (2 * Math.tan(FOV / 2) * c.dist) / (r.height || 1), { r: R, u: Up } = camAxes(c);
      if (c.pitch > 0.3) { const fw = [-Math.sin(c.yaw), 0, -Math.cos(c.yaw)]; c.x += (-dx * R[0] + dy * fw[0]) * k; c.z += (-dx * R[2] + dy * fw[2]) * k; } // vista de cima: anda pelo piso
      else { c.x += (-dx * R[0] + dy * Up[0]) * k; c.y += dy * Up[1] * k; c.z += (-dx * R[2] + dy * Up[2]) * k; }
    });
  }
  const rotate = (dx, dy) => change((c) => { c.yaw -= dx * 0.006; c.pitch += dy * 0.005; });
  const zoom = (f) => change((c) => { c.dist *= f; });
  /** Anda pela rua, no sentido de quem olha. */
  function walk(dir) {
    const v = cur.state.view, c = { ...cur.state.cam };
    if (v === 'o' || v === 'e') c.z += dir * (v === 'o' ? -1 : 1) * CW * 2;
    else { c.x += dir * Math.cos(c.yaw) * PITCH * 0.5; c.z -= dir * Math.sin(c.yaw) * PITCH * 0.5; }
    moveTo(c);
  }
  function forward(dir) {
    const c = { ...cur.state.cam }, v = cur.state.view;
    if (v === 'o' || v === 'e') c.y += dir * LH;
    else { c.x -= dir * Math.sin(c.yaw) * CW * 2; c.z -= dir * Math.cos(c.yaw) * CW * 2; }
    moveTo(c);
  }

  /* ---------------- Desenho ---------------- */
  let frame = 0;
  function draw() { if (!frame) frame = requestAnimationFrame(paint); }
  function paint() {
    frame = 0;
    if (!cur || !GL || !GL.canvas.isConnected || !cur.state.cam) return;
    const { gl, canvas, box, quad } = GL;
    const r = cur.wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(2, g.devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const m = (cur.vp = viewProj(cur.state.cam, W / H)), eye = camAxes(cur.state.cam).eye, bg = cur.C.bg;
    gl.viewport(0, 0, W, H);
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const part = (b, verts) => { if (b.n) { gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, verts, b.n); } };
    gl.useProgram(box.p);
    gl.uniformMatrix4fv(box.uM, false, m); gl.uniform3fv(box.uEye, eye); gl.uniform3fv(box.uBg, bg);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    part(GL.solid, 36);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    part(GL.glass, 36);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(quad.p);
    gl.uniformMatrix4fv(quad.uM, false, m);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, GL.font.t); gl.uniform1i(quad.uT, 0);
    part(GL.text, 6);
    gl.useProgram(box.p);
    part(GL.hover, 36);
    gl.bindVertexArray(null);
    gl.depthMask(true);
  }

  /* ---------------- Escolha de um endereço ---------------- */
  function pick(px, py) {
    const r = GL.canvas.getBoundingClientRect();
    const { eye, f, r: R, u } = camAxes(cur.state.cam), t = Math.tan(FOV / 2);
    const nx = ((px - r.left) / r.width * 2 - 1) * t * (r.width / r.height), ny = (1 - (py - r.top) / r.height * 2) * t;
    const d = [0, 1, 2].map((i) => f[i] + R[i] * nx + u[i] * ny);
    let best = null, bd = Infinity, off = null, od = Infinity;
    for (const p of cur.picks) {
      let a = 0.05, b = Infinity;
      for (let i = 0; i < 3; i++) {
        const q = 1 / (d[i] || 1e-9);
        const m = (p.min[i] - eye[i]) * q, n = (p.max[i] - eye[i]) * q;
        a = Math.max(a, Math.min(m, n)); b = Math.min(b, Math.max(m, n));
      }
      if (a > b) continue;
      if (p.on) { if (a < bd) { bd = a; best = p; } } else if (a < od) { od = a; off = p; }
    }
    return best || off; // o destacado vence o esmaecido que estiver na frente
  }

  function setHover(p, x, y) {
    const tip = cur.wrap.querySelector('.m3-tip');
    if (p !== cur.hover) {
      cur.hover = p;
      if (p) {
        const c = [0, 1, 2].map((i) => (p.min[i] + p.max[i]) / 2), s = [0, 1, 2].map((i) => p.max[i] - p.min[i] + 0.03);
        GL.hover.set([...c, ...s, 1, 0.85, 0.2, 0.1, 1, 0.72, 0, 0.05]);
      } else GL.hover.set([]);
      GL.canvas.style.cursor = p ? 'pointer' : 'grab';
      draw();
    }
    if (!tip) return;
    tip.hidden = !(p && x != null);
    if (!tip.hidden) {
      const r = cur.wrap.getBoundingClientRect();
      tip.textContent = p.tip || `Posição ${p.pos}`;
      tip.style.left = clamp(x - r.left + 14, 4, Math.max(4, r.width - tip.offsetWidth - 6)) + 'px';
      const below = y - r.top + 18;
      tip.style.top = (below + tip.offsetHeight > r.height ? Math.max(4, y - r.top - tip.offsetHeight - 10) : below) + 'px';
    }
  }

  function open(p) {
    if (!p) return;
    setHover(null);
    if (p.a) RF.ui.map.showAddress(p.a.endereco);
    else if (RF.layout.isMobile()) RF.mobile.openPosition(p.pos);
  }

  /* ---------------- Mouse, toque e teclado ---------------- */
  function bindInput(cv) {
    const pts = new Map();
    let moved = 0, start = null, pinch = null, panning = false;
    const lateral = () => cur.state.view === 'o' || cur.state.view === 'e';
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    cv.addEventListener('pointerdown', (e) => {
      if (!cur) return;
      cv.focus({ preventScroll: true });
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { moved = 0; start = { x: e.clientX, y: e.clientY }; panning = lateral() !== (e.button === 2 || e.shiftKey); }
      else { moved = 99; pinch = pts.size === 2 ? two() : null; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!cur) return;
      const p = pts.get(e.pointerId);
      if (!p) { if (e.pointerType === 'mouse') setHover(pick(e.clientX, e.clientY), e.clientX, e.clientY); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2 && pinch) {
        const n = two();
        if (n.d > 10 && pinch.d > 10) zoom(pinch.d / n.d);
        pan(n.x - pinch.x, n.y - pinch.y);
        pinch = n;
        return;
      }
      if (pts.size > 1) return;
      moved = Math.max(moved, Math.hypot(e.clientX - start.x, e.clientY - start.y));
      if (moved < (e.pointerType === 'mouse' ? 4 : 9)) return;
      setHover(null);
      if (panning) pan(dx, dy); else rotate(dx, dy);
    });
    const up = (e) => {
      const had = pts.delete(e.pointerId);
      pinch = null;
      if (!cur || !had || pts.size || e.type === 'pointercancel') return;
      if (moved < (e.pointerType === 'mouse' ? 4 : 9) && e.button === 0) open(pick(e.clientX, e.clientY));
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { if (cur && !pts.size) setHover(null); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    // A roda só aproxima depois de clicar no mapa (ou com Ctrl); antes disso, rola a página normalmente
    cv.addEventListener('wheel', (e) => {
      if (!cur || !(document.activeElement === cv || e.ctrlKey || cur.wrap.classList.contains('cheia'))) return;
      e.preventDefault();
      setHover(null);
      zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0014));
    }, { passive: false });
    cv.addEventListener('keydown', (e) => {
      if (!cur) return;
      const k = { ArrowLeft: () => walk(-1), ArrowRight: () => walk(1), ArrowUp: () => forward(1), ArrowDown: () => forward(-1), '+': () => zoom(0.85), '=': () => zoom(0.85), '-': () => zoom(1.18), Home: () => moveTo(homeCam()) }[e.key];
      if (k && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); k(); }
    });
  }
  if (g.document) document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cur && cur.wrap.isConnected && cur.wrap.classList.contains('cheia') && !document.querySelector('.modal-back')) cheia(false);
  });

  // troca de tema com o mapa aberto: refaz as cores
  if (g.MutationObserver && g.document) new MutationObserver(() => { if (cur && GL && GL.canvas.isConnected) { build(); draw(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function cheia(v) {
    cur.wrap.classList.toggle('cheia', v);
    cur.state.cheia = v;
    paintBar();
    draw();
  }

  /* ---------------- Barra ---------------- */
  const VIEWS = [['geral', 'Visão geral'], ['rua', 'Dentro da rua'], ['o', '◀ Lado ímpar'], ['e', 'Lado par ▶']];
  function paintBar() {
    const { wrap, state, streets } = cur;
    for (const b of wrap.querySelectorAll('[data-v]')) { const on = b.dataset.v === state.view; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const s = streets.find((x) => x.id === state.foc) || streets[0];
    for (const b of wrap.querySelectorAll('[data-r]')) { const on = b.dataset.r === state.foc && state.view !== 'geral'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const full = wrap.querySelector('[data-c="cheia"]'), on = wrap.classList.contains('cheia');
    full.textContent = on ? '✕' : '⛶';
    full.title = on ? 'Sair da tela cheia (Esc)' : 'Tela cheia';
    full.setAttribute('aria-label', full.title);
    GL.canvas.setAttribute('role', 'img');
    GL.canvas.setAttribute('aria-label', `Mapa do pulmão em 3D${state.view === 'geral' ? '' : `, ${s.nome}, ${s.rotulo}`}. Setas andam, + e − aproximam. Para leitor de tela, use o mapa plano.`);
  }
  function setView(v, id) {
    const { state, streets, opts } = cur;
    if (id) state.foc = id;
    if (v === 'lado') { // lado com destaque; na dúvida, o último usado
      const s = streets.find((x) => x.id === state.foc) || streets[0];
      const has = (k) => s.cells.some((c) => c.on && (c.pos % 2 === 1) === (k === 'o'));
      v = opts.match && !has(ladoMemo) && has(ladoMemo === 'o' ? 'e' : 'o') ? (ladoMemo === 'o' ? 'e' : 'o') : ladoMemo;
    } else if (!id && (v === 'o' || v === 'e')) ladoMemo = v;
    if (v === 'o' || v === 'e') {
      // Rua 03: o outro lado fica no outro galpão
      const s = streets.find((x) => x.id === state.foc) || streets[0];
      const par = s.lado && s.lado !== v && !id && streets.find((x) => x.rua === s.rua && x.lado === v);
      if (par) state.foc = par.id; else if (s.lado) v = s.lado;
    }
    state.view = v;
    build();
    paintBar();
  }

  /** Mostra o mapa 3D em `host`. Mesmas opções do mapa plano; devolve { matched, shown }. */
  function render(host, an, opts, id) {
    const data = collect(an, opts);
    if (!data.streets.length) {
      host.innerHTML = `<p class="muted">${U.esc(opts.emptyText || 'Nenhum endereço para exibir com estes filtros.')}</p>`;
      return { matched: 0, shown: 0 };
    }
    const mob = RF.layout.isMobile();
    const sig = data.streets.map((s) => s.id).join() + (mob ? 'm' : '');
    const state = memo[id] || (memo[id] = { view: mob ? 'lado' : 'geral' });
    const same = state.sig === sig && state.cam;
    state.sig = sig;
    if (!RF.router.auto) state.cheia = false; // a tela cheia só continua quando a própria página se atualiza sozinha
    if (!data.streets.some((s) => s.id === state.foc)) state.foc = data.streets[0].id;
    host.innerHTML = `<div class="m3${state.cheia ? ' cheia' : ''}">
      <div class="m3-bar" role="group" aria-label="Vista do mapa 3D">
        <div class="m3-seg">${VIEWS.map(([k, l]) => `<button type="button" data-v="${k}">${l}</button>`).join('')}</div>
        ${data.streets.length > 1 ? `<div class="m3-seg" role="group" aria-label="Galpão e rua">${data.streets.map((s, i) => `${i && data.streets[i - 1].galpao !== s.galpao || !i ? `<span class="m3-gal">${s.nome}</span>` : ''}<button type="button" data-r="${s.id}" title="Ir para a ${s.rotulo}">${s.rotulo}</button>`).join('')}</div>` : ''}
      </div>
      <div class="m3-area"></div>
      <div class="m3-ctl" role="group" aria-label="Mover e aproximar">
        <button type="button" data-c="mais" title="Aproximar" aria-label="Aproximar">+</button><button type="button" data-c="menos" title="Afastar" aria-label="Afastar">−</button>
        <button type="button" data-c="inicio" title="Voltar à posição inicial" aria-label="Voltar à posição inicial">⟲</button><button type="button" data-c="cheia">⛶</button>
      </div>
      <button type="button" class="m3-seta esq" data-c="esq" aria-label="Andar para a esquerda">‹</button><button type="button" class="m3-seta dir" data-c="dir" aria-label="Andar para a direita">›</button>
      <div class="m3-tip" hidden></div>
    </div>
    <p class="m3-dica small muted">${mob ? 'Toque num endereço para abrir. Arraste para andar e use dois dedos para aproximar.' : 'Clique num endereço para abrir. Arraste para girar (no lado ímpar ou par, para andar) e use a roda do mouse para aproximar depois de clicar no mapa. O botão direito alterna entre girar e andar.'}</p>`;
    const wrap = host.querySelector('.m3');
    cancelAnimationFrame(anim);
    cur = { ...data, an, opts, state, wrap, hover: null };
    wrap.querySelector('.m3-area').appendChild(GL.canvas);
    setView(state.view);
    if (!same) state.cam = null;
    limitOrHome();
    wrap.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || !cur || cur.wrap !== wrap) return;
      const { v, r, c } = b.dataset;
      if (v) { setView(v); moveTo(homeCam()); }
      else if (r) { setView(state.view === 'geral' ? 'rua' : state.view, r); moveTo(homeCam()); }
      else if (c) ({ mais: () => zoom(0.8), menos: () => zoom(1.25), inicio: () => moveTo(homeCam()), cheia: () => cheia(!wrap.classList.contains('cheia')), esq: () => walk(-1), dir: () => walk(1) })[c]();
    };
    if (g.ResizeObserver) {
      if (render.ro) render.ro.disconnect();
      render.ro = new ResizeObserver(() => { if (cur && cur.wrap === wrap) draw(); });
      render.ro.observe(wrap);
    }
    return { matched: data.matched, shown: data.shown };
  }
  function limitOrHome() { if (!cur.state.cam) moveTo(homeCam(), true); else { limit(cur.state.cam); draw(); } }

  /** Ponto da tela onde está um endereço (usado nos testes de navegador). */
  function onde(addr) {
    const p = cur && cur.picks.find((x) => x.a && x.a.endereco === addr);
    if (!p) return null;
    const r = GL.canvas.getBoundingClientRect(), m = viewProj(cur.state.cam, r.width / r.height);
    const c = [0, 1, 2].map((i) => (p.min[i] + p.max[i]) / 2);
    const o = [0, 1, 3].map((k) => m[k] * c[0] + m[4 + k] * c[1] + m[8 + k] * c[2] + m[12 + k]);
    return { x: r.left + (o[0] / o[2] + 1) / 2 * r.width, y: r.top + (1 - o[1] / o[2]) / 2 * r.height, frente: o[2] > 0 };
  }

  RF.ui = RF.ui || {};
  RF.ui.map3d = { ok, render, onde };
})(window);
