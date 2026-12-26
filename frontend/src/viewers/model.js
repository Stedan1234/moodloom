import {
  NeutralToneMapping, AnimationMixer, Box3, Color, DirectionalLight, Group, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Scene, Timer, Vector3, WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// A photographer's turntable: one model, soft studio light, a plain sweep.
// Clay shows the form without its materials, the way a modeller checks it.
export async function showModel(canvas, bytes, { width, height, spin = false, live = true } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !live })
  renderer.setPixelRatio(live ? Math.min(window.devicePixelRatio || 1, 2) : 1)
  renderer.toneMapping = NeutralToneMapping
  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  scene.environment = environment.texture
  const key = new DirectionalLight(0xffffff, 1.4)
  key.position.set(3, 5, 4)
  scene.add(key)

  const draco = new DRACOLoader().setDecoderPath('/draco/').setDecoderConfig({ type: 'wasm' })
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
  let gltf
  try {
    gltf = await loader.parseAsync(bytes, '')
  } catch (err) {
    environment.dispose()
    pmrem.dispose()
    renderer.dispose()
    draco.dispose()
    throw err
  }

  // Bring whatever scale and origin it was made at to the same place.
  const holder = new Group()
  holder.add(gltf.scene)
  const box = new Box3().setFromObject(gltf.scene)
  const size = box.getSize(new Vector3())
  const largest = Math.max(size.x, size.y, size.z) || 1
  gltf.scene.position.sub(box.getCenter(new Vector3()))
  holder.scale.setScalar(2 / largest)
  scene.add(holder)

  const camera = new PerspectiveCamera(32, 1, 0.01, 100)
  const home = new Vector3(2.6, 1.5, 4.4)
  const radius = size.length() / largest
  const controls = live ? new OrbitControls(camera, canvas) : null
  if (controls) Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, enablePan: true, autoRotate: spin, autoRotateSpeed: 1.1, minDistance: 0.6, maxDistance: 20 })
  controls?.addEventListener('start', () => (controls.autoRotate = false))

  const resize = (w, h) => {
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const frame = () => {
    const fit = (radius * 1.08) / Math.sin(((camera.fov / 2) * Math.PI) / 180) / Math.min(1, camera.aspect)
    camera.position.copy(home).setLength(fit)
    camera.lookAt(0, 0, 0)
    controls?.target.set(0, 0, 0)
  }
  resize(width, height)
  frame()

  let triangles = 0
  const materials = new Set()
  const clay = new MeshStandardMaterial({ color: new Color('#cfc8bb'), roughness: 0.85, metalness: 0 })
  const originals = new Map()
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return
    triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3
    originals.set(o, o.material)
    ;[].concat(o.material).forEach((m) => materials.add(m))
  })

  const mixer = gltf.animations.length ? new AnimationMixer(gltf.scene) : null
  if (mixer) mixer.clipAction(gltf.animations[0]).play()

  const timer = new Timer()
  let raf = 0
  let mode = 'finished'
  const loop = () => {
    raf = requestAnimationFrame(loop)
    timer.update()
    mixer?.update(timer.getDelta())
    controls.update()
    renderer.render(scene, camera)
  }
  if (live) loop()
  else renderer.render(scene, camera)

  return {
    facts: { triangles: Math.round(triangles), materials: materials.size, animated: Boolean(mixer) },
    resize,
    frame,
    stopTurning: () => controls && (controls.autoRotate = false),
    surface(next) {
      mode = next
      clay.wireframe = mode === 'wire'
      originals.forEach((material, mesh) => (mesh.material = mode === 'finished' ? material : clay))
    },
    turn(dx, dy) {
      const offset = camera.position.clone()
      offset.applyAxisAngle(new Vector3(0, 1, 0), dx)
      offset.y += dy * offset.length()
      camera.position.copy(offset)
      camera.lookAt(0, 0, 0)
      controls && (controls.autoRotate = false)
    },
    dispose() {
      cancelAnimationFrame(raf)
      controls?.dispose()
      originals.forEach((_, mesh) => mesh.geometry.dispose())
      materials.forEach((m) => {
        Object.values(m).forEach((v) => v?.isTexture && v.dispose())
        m.dispose()
      })
      clay.dispose()
      environment.dispose()
      pmrem.dispose()
      room.dispose?.()
      draco.dispose()
      renderer.dispose()
    },
  }
}
