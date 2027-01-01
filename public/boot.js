// The loading screen: a painting (boot.webp) that breathes and purrs through a noisy glass lens.
// Runs before the game's code and needs none of it. Without WebGL the painting just stays still.
(() => {
  const VERTEX = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const FRAGMENT = `precision highp float;
varying vec2 v; uniform sampler2D art; uniform vec2 view; uniform float t;
const float PICTURE = 768. / 1376.;
const vec2 CHEST = vec2(.485, .47);
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.3); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 uv = vec2(v.x, 1. - v.y);
  float screen = view.x / view.y;                       // like object-fit: cover, 50% 42%
  if (screen > PICTURE) uv.y = .42 + (uv.y - .42) * PICTURE / screen; else uv.x = .5 + (uv.x - .5) * screen / PICTURE;
  vec2 d = (uv - CHEST) / vec2(1., PICTURE);            // round distances on the painting
  float r = length(d), breath = .5 - .5 * cos(t * 2.1);
  uv -= (uv - CHEST) * breath * .03 * smoothstep(.36, .08, r);            // chest and head swell
  uv.x += sin(t * 1.3) * .006 * smoothstep(.34, .24, uv.y) * smoothstep(.12, .17, uv.y) * smoothstep(.16, .05, abs(uv.x - .55)); // tail
  float purr = .55 + .45 * sin(t * 2.1 - 1.2);
  float lens = smoothstep(.52, .1, r) * purr;
  float ring = sin(r * 62. - t * 13.) * smoothstep(.5, .14, r) * smoothstep(.02, .16, r) * purr;
  vec2 grain = vec2(noise(uv * 26. + t * 1.7), noise(uv * 26. - t * 1.5 + 40.)) - .5;
  vec2 bend = grain * .0075 * lens + normalize(d + 1e-4) * vec2(1., PICTURE) * ring * .0024;
  vec3 c = vec3(texture2D(art, uv + bend * 1.35).r, texture2D(art, uv + bend).g, texture2D(art, uv + bend * .65).b);
  c += vec3(1., .72, .42) * (max(ring, 0.) * .05 + (grain.x + .5) * lens * .035);
  c *= 1. + .05 * breath * smoothstep(.45, .1, length((uv - vec2(.5, .3)) * vec2(1.6, 1.)));   // the doorway glows
  for (int i = 0; i < 14; i++) {                                                               // dust in the light
    float n = float(i), s = hash(vec2(n, 7.));
    vec2 m = vec2(.15 + .7 * hash(vec2(n, 3.)) + .03 * sin(t * .5 + n), fract(hash(vec2(n, 5.)) - t * (.012 + .02 * s)) * .7);
    float k = length((uv - m) / vec2(1., PICTURE));
    c += vec3(1., .78, .45) * smoothstep(.004 + .005 * s, 0., k) * (.35 + .35 * sin(t * (1. + s) + n));
  }
  gl_FragColor = vec4(c, 1.);
}`;

  function purr(box) {
    const img = box.querySelector('img');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, value);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    const view = gl.getUniformLocation(program, 'view'), t = gl.getUniformLocation(program, 't');
    const start = performance.now();
    let last = 0;
    img.after(canvas);
    requestAnimationFrame(function frame(now) {
      if (!canvas.isConnected) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return; }
      requestAnimationFrame(frame);
      if (now - last < 30) return; // 30 frames a second leave time for the game to load
      last = now;
      const k = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(view, w, h);
      gl.uniform1f(t, (now - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  const PAWS = '<div class="boot-paws" aria-hidden="true">' + '<svg viewBox="-16 -17 32 32"><path d="M-10 6C-10 3 -7 1 -5 -2Q0 -8 5 -2C7 1 10 3 10 6C10 13 4 9 0 9S-10 13 -10 6"/><ellipse cx="-11" cy="-4" rx="3" ry="4.3"/><ellipse cx="-4" cy="-10" rx="3.2" ry="4.6"/><ellipse cx="4" cy="-10" rx="3.2" ry="4.6"/><ellipse cx="11" cy="-4" rx="3" ry="4.3"/></svg>'.repeat(5) + '</div>';
  /** Show the painting with a caption. mode: 'wait' (paws walk), 'retry' (a button), 'close' (a button that closes the app:
   *  a day-old login, app.js staleLogin; a reload would keep it) or nothing. */
  window.bootScreen = (text, mode) => {
    const box = document.createElement('div');
    box.className = 'boot';
    box.innerHTML = '<img src="boot.webp" alt=""><div class="boot-text"><b role="status"></b></div>';
    const words = box.querySelector('.boot-text');
    words.firstChild.textContent = text;
    const retry = () => {
      const button = document.createElement('button');
      button.textContent = 'Позвать ещё раз';
      button.onclick = () => location.reload();
      words.append(button);
    };
    if (mode === 'wait') {
      words.insertAdjacentHTML('beforeend', PAWS);
      for (const [ms, line] of [[2500, 'Остановилась умыться…'], [5500, 'Проверяет миску…'], [8500, 'Уже почти. Наверное.'], [14000, 'Кошка застряла по дороге']]) {
        setTimeout(() => {
          if (!box.isConnected) return;
          words.firstChild.textContent = line;
          if (ms === 14000) { words.lastChild.remove(); retry(); }
        }, ms);
      }
    }
    if (mode === 'retry') retry();
    if (mode === 'close') {
      const button = document.createElement('button');
      button.textContent = 'Закрыть игру';
      button.onclick = () => { const app = window.Telegram?.WebApp; if (app?.close) app.close(); else location.reload(); };
      words.append(button);
    }
    document.getElementById('app').replaceChildren(box);
    box.querySelector('img').decode().then(() => box.isConnected && purr(box)).catch(() => {});
  };
  window.bootScreen('Кошка идёт…', 'wait');
})();
