// The loom behind the landing page: loose threads that weave themselves into
// cloth as the page is scrolled, with one project's references caught in
// them. Every thread is an instance of one tube, bent in the vertex shader,
// so the whole cloth is a single draw call.
import {
  BufferAttribute, CanvasTexture, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial,
  PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer,
} from 'three'

const WEFT = 30
const WARP = 34
const GAP = 0.27
const DYES = ['#f0b90b', '#c4472e', '#2f5fa8', '#5e8b3a', '#b5578a', '#17332d', '#d9793a', '#6a5aa0']
// The cloth ends up in the colours the references share.
const [DEEP, RUST, SUN, SAIL] = ['#12303a', '#b5532f', '#e9a23b', '#f6efe1']
const STRIPE = [DEEP, DEEP, DEEP, SAIL, DEEP, DEEP, RUST, RUST, SAIL, SUN, SAIL, RUST, RUST, DEEP, DEEP]

// name, aspect, where it floats before anyone sorts it: x, y, z, turn
const CARDS = [
  ['sea-horizon', 1.556, [1.9, 2.7, 0.5, -0.1]],
  ['harbour-poster', 0.75, [5.7, 1.5, 1.4, 0.09]],
  ['wave-pattern', 1, [3.4, 0.5, -2.5, 0.12]],
  ['cup-overhead', 1, [3.3, -1.5, 2.0, -0.14]],
  ['type-specimen', 1.376, [6.4, -2.6, -0.6, 0.06]],
  ['awning', 1.501, [-0.6, 3.4, -3.2, -0.06]],
  ['night-window', 1.747, [1.3, -3.5, 0.8, 0.07]],
  ['tote', 0.857, [-0.5, -1.5, -0.4, 0.13]],
  ['kelp-illustration', 0.727, [4.4, 3.9, -2.2, -0.12]],
  ['menu-board', 0.75, [8.3, 3.4, -3, 0.1]],
  ['label-sheet', 1.712, [6.4, -4.3, 0.6, -0.08]],
  ['badge-marks', 2.317, [0.3, 1.0, 1.2, 0.05]],
]

// The wall: four columns, each card under the shortest one so far.
const COLUMN = 1.98
const wallPlaces = (() => {
  const heights = [0, 0, 0, 0]
  const out = CARDS.map(([, aspect]) => {
    const col = heights.indexOf(Math.min(...heights))
    const h = COLUMN / aspect
    const y = heights[col] + h / 2
    heights[col] += h + 0.24
    return [(col - 1.5) * (COLUMN + 0.24), y]
  })
  const tall = Math.max(...heights)
  return out.map(([x, y]) => [x, tall / 2 - y])
})()

const VERT = /* glsl */ `
attribute float aIndex, aSeed, aWarp;
attribute vec3 aDye, aCloth;
uniform float uTime, uWeave, uCalm, uDye, uAspect;
uniform vec2 uPointer, uPluck;
varying vec3 vNormal, vColor;
varying vec2 vYarn;
varying vec4 vScreen;
varying float vShade;
const float PI = 3.14159265;
const float N = ${WEFT}.0, M = ${WARP}.0, GAP = ${GAP};
float woven;

float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }

vec3 path(float t) {
  float s = t - 0.5;
  if (aWarp < 0.5) {
    float off = aIndex - (N - 1.0) * 0.5;
    float k = woven;
    // loose: long slow curves right across the page
    vec3 a = vec3(s * 34.0, off * 0.42, -1.5);
    float lift = 1.0 - uCalm * 0.86;
    a.y += lift * (1.25 * sin(s * 5.2 + aSeed * 5.0 + uTime * 0.22) + 0.42 * sin(s * 13.0 + aSeed * 17.0 - uTime * 0.31));
    a.z += lift * 2.2 * sin(s * 4.0 + aSeed * 21.0 + uTime * 0.17);
    // tight: over one, under one
    float x = s * (M * GAP + 1.3);
    vec3 b = vec3(x, off * GAP, 0.072 * cos(PI * (x / GAP + (M - 1.0) * 0.5 + aIndex)));
    b.y += 0.012 * sin(x * 9.0 + aSeed * 30.0);
    return mix(a, b, k);
  }
  float off = aIndex - (M - 1.0) * 0.5;
  float y = s * (N * GAP + 1.3);
  vec3 b = vec3(off * GAP, y, -0.072 * cos(PI * (y / GAP + (N - 1.0) * 0.5 + aIndex)));
  // warps drop in from above the page
  vec3 a = b + vec3(0.3 * sin(y * 1.2 + aSeed * 9.0), 15.0 + aSeed * 5.0, -0.6);
  return mix(a, b, woven);
}

vec3 bent(float t) {
  vec3 p = path(t);
  vec2 d = p.xy - uPointer;
  float near = exp(-dot(d, d) * 0.55);
  p.xy += uPluck * near;
  p.z += length(uPluck) * near * 0.8;
  return p;
}

void main() {
  float order = aWarp > 0.5 ? aSeed * 0.35 : 0.25 + 0.4 * aIndex / N;
  woven = ease((uWeave - order) / (1.0 - 0.65) );
  float t = position.x;
  vec3 p = bent(t);
  vec3 tangent = normalize(bent(t + 0.002) - bent(t - 0.002));
  vec3 side = normalize(cross(tangent, vec3(0.0, 0.0, 1.0)));
  vec3 up = cross(side, tangent);
  // Pressed into cloth, a thread goes from round to flat.
  vec2 r = mix(vec2(0.072), vec2(0.128, 0.062), woven);
  vec3 n = side * position.y * r.x + up * position.z * r.y;
  vNormal = normalize(normalMatrix * (side * position.y / r.x + up * position.z / r.y));
  vShade = mix(1.0, smoothstep(-0.08, 0.045, p.z), woven);
  vColor = mix(aDye, aCloth, smoothstep(0.0, 0.25, uDye * 1.3 - t * 0.9 - aSeed * 0.15));
  float turns = aWarp > 0.5 ? N * GAP : mix(34.0, M * GAP, woven);
  vYarn = vec2(t * turns, atan(position.z, position.y));
  vec4 mv = modelViewMatrix * vec4(p + n, 1.0);
  gl_Position = projectionMatrix * mv;
  vScreen = gl_Position;
}`

const FRAG = /* glsl */ `
uniform vec4 uFade;
uniform float uTop;
varying vec3 vNormal, vColor;
varying vec2 vYarn;
varying vec4 vScreen;
varying float vShade;
void main() {
  vec2 s = vScreen.xy / vScreen.w;
  // Threads thin out behind the words.
  float seen = mix(1.0, smoothstep(uFade.x, uFade.y, dot(s, uFade.zw)), step(0.001, abs(uFade.y - uFade.x)));
  seen *= 1.0 - uTop * smoothstep(0.8, 0.94, s.y);
  if (seen < 0.01) discard;
  float light = dot(normalize(vNormal), normalize(vec3(-0.35, 0.65, 0.75)));
  float twist = sin(vYarn.x * 26.0 + vYarn.y * 2.0);
  float fibre = sin(vYarn.x * 190.0 + vYarn.y * 7.0);
  float v = 0.84 + 0.32 * light + 0.07 * twist + 0.025 * fibre;
  vec3 c = vColor * v * mix(0.62, 1.0, vShade);
  c += 0.05 * pow(max(light, 0.0), 10.0);
  gl_FragColor = vec4(c, seen);
}`

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t

function threads() {
  const geo = new InstancedBufferGeometry()
  const [along, round] = [window.innerWidth < 860 ? 260 : 380, 8]
  const pos = new Float32Array((along + 1) * (round + 1) * 3)
  const index = []
  for (let i = 0; i <= along; i++) {
    for (let j = 0; j <= round; j++) {
      const a = (j / round) * Math.PI * 2
      pos.set([i / along, Math.cos(a), Math.sin(a)], (i * (round + 1) + j) * 3)
      if (i < along && j < round) {
        const q = i * (round + 1) + j
        index.push(q, q + 1, q + round + 1, q + 1, q + round + 2, q + round + 1)
      }
    }
  }
  geo.setIndex(index)
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  const total = WEFT + WARP
  const [idx, seed, warp, dye, cloth] = [new Float32Array(total), new Float32Array(total), new Float32Array(total), new Float32Array(total * 3), new Float32Array(total * 3)]
  const c = new Color()
  for (let i = 0; i < total; i++) {
    const isWarp = i >= WEFT
    const n = isWarp ? i - WEFT : i
    idx[i] = n
    seed[i] = (n * 0.618034 + (isWarp ? 0.3 : 0)) % 1
    warp[i] = isWarp ? 1 : 0
    c.set(isWarp ? '#fcfcfa' : DYES[(n * 5 + (n >> 3)) % DYES.length]).convertLinearToSRGB().toArray(dye, i * 3)
    c.set(isWarp ? (Math.floor(n / 4) % 3 === 1 ? DEEP : SAIL) : STRIPE[n % STRIPE.length]).convertLinearToSRGB().toArray(cloth, i * 3)
  }
  geo.setAttribute('aIndex', new InstancedBufferAttribute(idx, 1))
  geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1))
  geo.setAttribute('aWarp', new InstancedBufferAttribute(warp, 1))
  geo.setAttribute('aDye', new InstancedBufferAttribute(dye, 3))
  geo.setAttribute('aCloth', new InstancedBufferAttribute(cloth, 3))
  geo.instanceCount = total
  return geo
}

function softShadow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')
  x.shadowColor = 'rgba(12,20,17,.55)'
  x.shadowBlur = 22
  x.shadowOffsetX = 200
  x.fillRect(-200 + 26, 26, 76, 76)
  return new CanvasTexture(c)
}

export default function createLoom(canvas, { onReady } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const scene = new Scene()
  const camera = new PerspectiveCamera(30, 1, 1, 80)
  camera.position.z = 20
  const back = new Color()
  const world = new Group()
  scene.add(world)

  const uniforms = {
    uTime: { value: 0 }, uWeave: { value: 0 }, uCalm: { value: 0 }, uDye: { value: 0 }, uAspect: { value: 1 },
    uPointer: { value: new Vector2(99, 99) }, uPluck: { value: new Vector2() }, uTop: { value: 1 }, uFade: { value: [0, 0, 1, 0] },
  }
  const geo = threads()
  const material = new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true })
  const cloth = new Mesh(geo, material)
  cloth.frustumCulled = false
  cloth.renderOrder = 2
  world.add(cloth)

  const loader = new TextureLoader()
  const plane = new PlaneGeometry(1, 1)
  const shadowMap = softShadow()
  const wall = new Group()
  world.add(wall)
  let waiting = CARDS.length
  const cards = CARDS.map(([name, aspect, loose], i) => {
    const g = new Group()
    const done = () => --waiting === 0 && onReady?.()
    const texture = loader.load(`/landing/${name}.webp`, done, undefined, done)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    const face = new Mesh(plane, new MeshBasicMaterial({ map: texture, transparent: true }))
    const paper = new Mesh(plane, new MeshBasicMaterial({ color: '#fcfcfa', transparent: true }))
    const shade = new Mesh(plane, new MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }))
    face.position.z = 0.012
    shade.position.set(0.05, -0.1, -0.05)
    g.add(shade, paper, face)
    wall.add(g)
    return { g, face, paper, shade, aspect, loose, pinned: wallPlaces[i], seed: (i * 0.618) % 1 }
  })

  const state = { chapter: 0, shown: 0, w: 1, h: 1, phone: false }
  const pointer = { x: 99, y: 99, px: 99, py: 99, vx: 0, vy: 0, dx: 0, dy: 0, nx: 0, ny: 0, tx: 0, ty: 0 }
  const paperColour = new Color('#e7e9e5')
  const spruce = new Color('#17332d')

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 700 ? 2 : 1.75))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    Object.assign(state, { w, h, phone: w < 860 })
  }

  function draw(time, dt) {
    const c = state.shown
    const phone = state.phone
    const halfH = 20 * Math.tan((15 * Math.PI) / 180)
    const halfW = halfH * camera.aspect
    // chapter 0 the page opens, 1 scattered, 2 on the wall, 3 woven, 4 away
    const scatter = smooth(0.1, 1, c)
    const settle = smooth(1.15, 1.95, c)
    const weave = clamp((c - 2.1) / 0.85)
    const leave = smooth(3.35, 4, c)
    uniforms.uTime.value = time
    uniforms.uCalm.value = settle
    uniforms.uWeave.value = weave
    uniforms.uDye.value = smooth(2.15, 3, c)
    back.copy(paperColour).lerp(spruce, smooth(2.25, 2.62, c))
    renderer.setClearColor(back)
    uniforms.uTop.value = 1 - smooth(0.2, 0.7, c)
    // Words sit on the left (or underneath); keep the threads off them.
    const t = smooth(2.3, 2.9, c)
    const away = smooth(3.1, 3.5, c) * -2.6
    uniforms.uFade.value = phone ? [lerp(lerp(0.2, -0.16, settle), -0.24, t) + away, lerp(lerp(0.42, 0.1, settle), -0.12, t) + away, 0, 1] : [lerp(-0.12, -0.34, t) + away, lerp(0.38, -0.2, t) + away, 1, 0]

    // where the composition sits beside (or above) the words
    const size = phone ? Math.min(0.62, (halfW * 2) / 10.2) : Math.min(1.02, halfW / 8.4)
    const x = phone ? 0 : halfW * 0.42
    const y = phone ? halfH * 0.4 : 0
    const placed = smooth(1.1, 2, c)
    world.scale.setScalar(lerp(phone ? 0.8 : 1, size, placed))
    world.position.set(lerp(phone ? 0 : 0.7, x, placed), lerp(phone ? 1.6 : 0, y, placed) + leave * 1.5, 0)
    pointer.tx += (pointer.nx - pointer.tx) * Math.min(1, dt * 3)
    pointer.ty += (pointer.ny - pointer.ty) * Math.min(1, dt * 3)
    world.rotation.set(-0.06 * pointer.ty - 0.5 * smooth(2.7, 3.2, c) - leave * 0.35, 0.09 * pointer.tx + 0.12 * weave, -0.24 * smooth(2.7, 3.3, c))
    world.scale.multiplyScalar(1 + leave * 1.9)

    // a plucked string: a damped spring that starts from the pointer's speed
    pointer.vx += (-90 * pointer.dx - 5 * pointer.vx) * dt
    pointer.vy += (-90 * pointer.dy - 5 * pointer.vy) * dt
    pointer.dx += pointer.vx * dt
    pointer.dy += pointer.vy * dt
    uniforms.uPluck.value.set(clamp(pointer.dx, -0.7, 0.7), clamp(pointer.dy, -0.7, 0.7)).multiplyScalar(1 - 0.75 * weave)

    cards.forEach((k, i) => {
      const [lx, ly, lz, lr] = k.loose
      const [wx, wy] = k.pinned
      const ww = COLUMN
      const hero = [1, 3, 4].includes(i)
      const come = hero ? 1 : clamp(scatter * 1.7 - k.seed * 0.7)
      const arrive = 1 - (1 - come) ** 3
      const p = smooth(k.seed * 0.35, k.seed * 0.35 + 0.65, settle)
      const gone = smooth(k.seed * 0.5, k.seed * 0.5 + 0.5, clamp((c - 2.12) / 0.5))
      const bob = (1 - p) * 0.13
      const drift = (1 - p) * (1 - scatter) * -0.6 + (1 - p) * scatter * (c - 1) * (1.4 + lz * 0.5)
      const spread = phone ? 0.42 : 1
      const sx = lx * spread + (phone ? -0.5 : 0)
      k.g.position.set(
        lerp(sx + bob * Math.sin(time * 0.5 + k.seed * 9) + (1 - arrive) * (lx < 1 ? -14 : 14), wx, p),
        lerp((phone ? ly * 0.42 + 2.1 : ly) + bob * Math.cos(time * 0.42 + k.seed * 12) + drift, wy, p),
        lerp(lz + 0.8, 0.42, p) - gone * 0.6
      )
      k.g.rotation.set(0, (1 - p) * 0.22 * Math.sin(k.seed * 20 + time * 0.2), lerp(lr * (1 + (1 - arrive) * 4), 0, p) + gone * 0.2)
      const w = lerp((k.aspect > 1.2 ? 2.7 : 2.0) * (phone ? 0.8 : 1), ww, p) * (1 - gone * 0.55)
      const h = w / k.aspect
      k.face.scale.set(w, h, 1)
      k.paper.scale.set(w + 0.12, h + 0.12, 1)
      k.shade.scale.set((w + 0.12) * 1.72, (h + 0.12) * 1.72, 1)
      const seen = (1 - gone) * (arrive > 0.001 ? 1 : 0)
      k.g.visible = seen > 0.004
      k.face.material.opacity = k.paper.material.opacity = seen
      k.shade.material.opacity = seen * lerp(0.42, 0.3, p)
    })
    renderer.render(scene, camera)
  }

  let frame = 0
  let last = 0
  let clock = 0
  let running = false
  function tick(now) {
    frame = requestAnimationFrame(tick)
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016)
    last = now
    clock += dt
    state.shown += (state.chapter - state.shown) * (1 - Math.exp(-dt * 7))
    draw(clock, dt)
  }
  const api = {
    set chapter(v) { state.chapter = v },
    jump(v) { state.chapter = state.shown = v },
    play(on) {
      if (on === running) return
      running = on
      if (on) { last = performance.now(); frame = requestAnimationFrame(tick) } else cancelAnimationFrame(frame)
    },
    still(v, time = 4) { state.shown = state.chapter = v; draw(time, 0.016) },
    resize,
    point(clientX, clientY) {
      const nx = (clientX / state.w) * 2 - 1
      const ny = 1 - (clientY / state.h) * 2
      const halfH = 20 * Math.tan((15 * Math.PI) / 180)
      const wx = (nx * halfH * camera.aspect - world.position.x) / world.scale.x
      const wy = (ny * halfH - world.position.y) / world.scale.x
      if (pointer.px < 90) {
        pointer.vx = clamp(pointer.vx + (wx - pointer.px) * 5, -7, 7)
        pointer.vy = clamp(pointer.vy + (wy - pointer.py) * 9, -9, 9)
      }
      Object.assign(pointer, { px: wx, py: wy, nx, ny })
      uniforms.uPointer.value.set(wx, wy)
    },
    dispose() {
      api.play(false)
      geo.dispose()
      material.dispose()
      plane.dispose()
      shadowMap.dispose()
      cards.forEach((k) => { k.face.material.map.dispose(); [k.face, k.paper, k.shade].forEach((m) => m.material.dispose()) })
      renderer.dispose()
    },
  }
  resize()
  return api
}
