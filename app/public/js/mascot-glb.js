// Login and candidate home share one interactive room.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { addCollar, addContacts, softenCoat } from './puppy-room.js';
import { addPuppyFur } from './puppy-fur.js';

// Resolves once the GPU has really finished the work queued so far.
function gpuIdle(gl) {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((resolve) => {
    (function poll() {
      if (gl.isContextLost() || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED) resolve();
      else requestAnimationFrame(poll);
    })();
  });
}

// A busy GPU may never report that it is ready; carry on after a while.
const atMost = (ms, work) => Promise.race([work, new Promise((resolve) => setTimeout(resolve, ms))]);

async function start(el) {
  const login = !!el.closest('.login-hero');
  // Keep a tap made during the greeting until the skeleton is ready.
  let queuedPaw = false;
  const queuePaw = () => { queuedPaw = true; };
  el.addEventListener('click', queuePaw, { once: true });
  const scene = new THREE.Scene();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Use direct window and bounce lighting so the first frame doesn't need
  // to render and filter a separate environment cubemap.
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xd4a37b, 1.23));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.05);
  key.position.set(-5, 5, 3);
  const rim = new THREE.DirectionalLight(0xffe0ab, 3.3);
  rim.position.set(-4, 3, -3);
  const fill = new THREE.DirectionalLight(0xfff9f3, .93);
  fill.position.set(4, 2, 5);
  scene.add(key, rim, fill);

  const gltf = await loader.loadAsync('/models/dog-animated.glb');
  const intro = el.querySelector('.puppy-intro img');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const model = gltf.scene;
  let coat;
  model.traverse((o) => {
    if (!o.isMesh) return;
    // Tripo's metalness factor is 1; keep the fur non-metallic so it is lit, not mirrored.
    o.material.metalness = 0;
    if (o.isSkinnedMesh && o.material.map) {
      coat = o;
      softenCoat(o.material);
    }
    o.material.needsUpdate = true;
  });

  // Centre the model on the ground and scale it to a fixed height.
  model.updateMatrixWorld(true);
  // The login intro was baked with these rest bounds. Avoid a synchronous
  // CPU skinning pass over the entire puppy while that intro is playing.
  const box = login
    ? new THREE.Box3(new THREE.Vector3(-.345439, -.005, -.5), new THREE.Vector3(.345439, .799893, .5))
    : new THREE.Box3().setFromObject(model);
  if (login) {
    model.traverse((o) => {
      if (o.isSkinnedMesh) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .4, 0), .8);
    });
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
  const pivot = new THREE.Group();
  pivot.add(model);
  pivot.scale.setScalar(2 / size.y);
  pivot.position.y = -1;
  scene.add(pivot);
  const fur = coat && addPuppyFur(coat);
  addCollar(model);

  const mixer = new THREE.AnimationMixer(model);
  const action = (name) => mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, name));
  const welcome = action('Merhaba');
  const paw = action('Pati').setLoop(THREE.LoopOnce, 1);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const head = model.getObjectByName('Head');
  const animatedHead = head.quaternion.clone();
  const look = new THREE.Vector2();
  const target = new THREE.Vector2();
  let staticPose = reduced.matches;
  function playGreeting() {
    if (staticPose && !login) return;
    welcome.reset();
    welcome.paused = staticPose;
    if (login) welcome.time = 21 / 24;
    welcome.play();
  }
  playGreeting();

  function givePaw() {
    if (paw.isRunning()) return;
    paw.reset().play();
    if (login || !staticPose) paw.crossFadeFrom(welcome, 0.22, false);
  }

  // Soft contact shadow under the paws.
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(63,26,4,0.86)');
  grad.addColorStop(.52, 'rgba(70,30,5,0.54)');
  grad.addColorStop(1, 'rgba(60,20,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.48, 2.55),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: .62 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(.18, -.995, 0);
  scene.add(shadow);
  const updateContacts = addContacts(model, shadow.material.map);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, .62, 5.2);
  camera.lookAt(0, -.024, 0);

  // Keep the room viewpoint and sunlight fixed. Use the orbit angle to turn
  // only the puppy.
  const controls = new OrbitControls(camera.clone(), renderer.domElement);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.8;
  controls.minPolarAngle = controls.maxPolarAngle = Math.PI / 2;
  // OrbitControls claims every touch; let vertical swipes scroll the page on phones
  // and keep sideways drags for turning the puppy.
  renderer.domElement.style.touchAction = 'pan-y';
  let down;
  el.addEventListener('pointerdown', (e) => {
    if (e.isPrimary && e.button === 0) down = [e.clientX, e.clientY];
  });
  el.addEventListener('pointermove', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) down = null;
  });
  el.addEventListener('pointercancel', () => { down = null; });
  el.removeEventListener('click', queuePaw);
  el.addEventListener('click', (e) => {
    if (down || e.detail === 0) givePaw();
    down = null;
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) givePaw();
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - rect.left) / rect.width - 0.5;
    const dy = (e.clientY - rect.top) / rect.height - 0.38;
    target.set(Math.tanh(dy * 2) * 0.09, Math.tanh(dx * 2) * 0.18);
  });
  document.addEventListener('pointerleave', () => target.set(0, 0));

  const resize = () => {
    const { width, height } = el.getBoundingClientRect();
    if (fur) fur.setDrawRange(0, width < 520 ? 3 : 6);
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    // Keep the paws planted on the rug when the panel narrows.
    camera.zoom = Math.min(1, camera.aspect / 1.1);
    camera.setViewOffset(width, height, 0, -.38 * height * (1 - camera.zoom), width, height);
  };
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.setAttribute('aria-label', 'Yavru köpeğe pati verdir');
  new ResizeObserver(resize).observe(el);
  resize();

  let previous = 0;
  let visible = true;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(el);
  function render(now) {
    const dt = THREE.MathUtils.clamp((now - previous) / 1000, 0, 0.05);
    previous = now;
    if (!visible) return;
    controls.update();
    pivot.rotation.y = -controls.getAzimuthalAngle();
    head.quaternion.copy(animatedHead);
    if (staticPose !== reduced.matches) {
      staticPose = reduced.matches;
      mixer.stopAllAction();
      look.set(0, 0);
      playGreeting();
    }
    if (paw.isRunning() && !welcome.enabled && (login || !staticPose) &&
        paw.time >= paw.getClip().duration - 0.34) {
      // Three disables an action after fading it out. Resume at the same pose.
      welcome.enabled = true;
      welcome.crossFadeFrom(paw, 0.28, false);
    }
    mixer.update(dt);
    updateContacts();
    animatedHead.copy(head.quaternion);
    if (!staticPose) {
      look.lerp(target, 1 - Math.exp(-5 * dt));
      const front = Math.max(0, Math.cos(controls.getAzimuthalAngle()));
      head.rotateY(look.y * front);
      head.rotateX(look.x * front);
    }
    renderer.render(scene, camera);
  }
  // Prepare shaders, textures and the fur draw behind the still picture. This
  // blocks the GPU for a moment, so nothing on screen may be moving meanwhile.
  await atMost(2500, renderer.compileAsync(scene, camera));
  renderer.render(scene, camera);
  await atMost(1500, gpuIdle(renderer.getContext()));
  if (!staticPose) {
    // Start from the pose in the picture and ease into the movement. Login
    // starts at frame 21 of 24 fps, past the initial blink and head snap.
    welcome.time = login ? 21 / 24 : 0;
    welcome.warp(0, 1, 0.5);
  }
  previous = performance.now();
  render(previous);
  if (login && !staticPose) {
    // The live coat has finer detail than the compressed opening frames.
    // Keep the last matched pose above it briefly as the detail resolves.
    const layer = intro.parentElement;
    el.prepend(renderer.domElement);
    layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' })
      .finished.then(() => layer.remove());
  } else {
    el.replaceChildren(renderer.domElement);
  }
  if (queuedPaw) givePaw();
  renderer.setAnimationLoop(render);
}

const host = document.querySelector('[data-mascot]');
if (host) start(host).catch((err) => {
  console.warn('mascot-glb:', err);
  // Play the matching picture strip instead if WebGL is unavailable.
  host.querySelector('.puppy-intro')?.classList.add('is-playing');
  host.removeAttribute('tabindex');
  host.setAttribute('role', 'img');
  host.setAttribute('aria-label', 'Golden retriever yavrusu');
  host.closest('.puppy-scene').nextElementSibling.hidden = true;
});
