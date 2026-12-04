// Rotating 3D robots (owner 2026-12-04): live WebGL (three.js) when the browser has it,
// otherwise a pre-rendered 72-view sprite that turns by itself and follows drag.
// ?angle=<deg>&still=1 on robots/render.html freezes a view (used to render the sprites).
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const N = 72, COLS = 12; // sprite grid: 12 x 6 views, 5 degrees apart

function hasWebGL() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch (e) { return false; }
}

// Drag-to-rotate on a sprite sheet. ponytail: no inertia, add if the owner asks.
function sprite(stage) {
  const img = new Image();
  img.src = stage.dataset.sprite;
  img.alt = "";
  const view = document.createElement("div");
  view.className = "spqr-robot-sprite";
  view.style.backgroundImage = `url("${img.src}")`;
  stage.replaceChildren(view);
  let a = 0, drag = null, last = performance.now();
  const show = () => {
    const i = ((Math.round(a / 5) % N) + N) % N;
    view.style.backgroundPosition = `${(i % COLS) * 100 / (COLS - 1)}% ${Math.floor(i / COLS) * 100 / (N / COLS - 1)}%`;
  };
  stage.addEventListener("pointerdown", (e) => { drag = e.clientX; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener("pointermove", (e) => { if (drag === null) return; a -= (e.clientX - drag) * 0.6; drag = e.clientX; show(); });
  stage.addEventListener("pointerup", () => { drag = null; });
  stage.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") a += 10; else if (e.key === "ArrowRight") a -= 10; else return; e.preventDefault(); show(); });
  const tick = (t) => { if (drag === null && !reduce) a += (t - last) * 0.012; last = t; show(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

async function live(stage, opts = {}) {
  const THREE = await import("./vendor/three.module.js");
  const { GLTFLoader } = await import("./vendor/GLTFLoader.js");
  const { OrbitControls } = await import("./vendor/OrbitControls.js");
  const w = stage.clientWidth, h = stage.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opts.still });
  renderer.setPixelRatio(opts.still ? 1 : Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a2a24, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(1.5, 3, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02; // no shadow acne (striped surfaces)
  Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 0.1, far: 8 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd4b06a, 1.4); // gold rim light from behind
  rim.position.set(-2, 2, -2.5);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.8, 64), new THREE.ShadowMaterial({ opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const gltf = await new GLTFLoader().loadAsync(stage.dataset.model);
  const robot = gltf.scene;
  robot.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(robot);
  const size = new THREE.Box3().setFromObject(robot).getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.05, 20);
  const dist = (size.y * 0.7) / Math.tan((30 * Math.PI) / 360) * Math.max(1, (h / w) * 0.75);
  cam.position.set(dist * 0.87, size.y * 0.62, dist * 0.5);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.target.set(0, size.y * 0.56, 0);
  controls.enablePan = false;
  controls.enableZoom = !opts.still;
  controls.minDistance = dist * 0.55;
  controls.maxDistance = dist * 1.6;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI / 2;
  controls.enableDamping = true;
  controls.autoRotate = !reduce && !opts.still;
  controls.autoRotateSpeed = 1.4;
  controls.update();
  stage.replaceChildren(renderer.domElement);
  if (opts.still) {
    window.renderAngle = (deg) => { robot.rotation.y = (deg * Math.PI) / 180; renderer.render(scene, cam); };
    window.renderAngle(opts.angle);
    return;
  }
  renderer.domElement.addEventListener("pointerdown", () => { controls.autoRotate = false; });
  renderer.domElement.addEventListener("pointerup", () => { controls.autoRotate = !reduce; });
  new ResizeObserver(() => {
    const W = stage.clientWidth, H = stage.clientHeight;
    renderer.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix();
  }).observe(stage);
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
  renderer.setAnimationLoop(() => { if (visible) { controls.update(); renderer.render(scene, cam); } });
}

const q = new URLSearchParams(location.search);
const gl = hasWebGL() && q.get("sprite") !== "1";
for (const stage of document.querySelectorAll(".spqr-robot-stage")) {
  if (q.has("still")) { live(stage, { still: true, angle: +q.get("angle") || 0 }).then(() => { document.body.dataset.ready = "1"; }); continue; }
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    (gl ? live(stage).catch(() => sprite(stage)) : Promise.resolve(sprite(stage)));
  }, { rootMargin: "300px" });
  io.observe(stage);
}
