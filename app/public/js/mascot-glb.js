// Login mascot: the puppy's 3D model (GLB). Drag to turn it all the way round;
// it does not move by itself. While the model loads a small loader is shown;
// the model then fades in. If WebGL or the download fails, a still picture is shown.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

async function start(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xb07050, 1.0));
  const key = new THREE.DirectionalLight(0xfff1e0, 1.6);
  key.position.set(-2, 4, 5);
  scene.add(key);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync('/models/dog.glb');
  const model = gltf.scene;
  model.traverse((o) => {
    if (!o.isMesh) return;
    // The exported tangents are all zero, which turns the normal map black;
    // without them three.js derives tangents in the shader.
    o.geometry.deleteAttribute('tangent');
    // Tripo's metalness factor is 1; keep the fur non-metallic so it is lit, not mirrored.
    o.material.metalness = 0;
    o.material.needsUpdate = true;
  });

  // Centre the model on the ground and scale it to a fixed height.
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
  const pivot = new THREE.Group();
  pivot.add(model);
  pivot.scale.setScalar(2 / size.y);
  pivot.position.y = -1;
  scene.add(pivot);

  // Soft contact shadow under the paws.
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(60,20,0,0.45)');
  grad.addColorStop(1, 'rgba(60,20,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.995;
  scene.add(shadow);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.05, 5);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, -0.1, 0);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.8;
  controls.minPolarAngle = Math.PI * 0.3;
  controls.maxPolarAngle = Math.PI * 0.55;
  // OrbitControls claims every touch; let vertical swipes scroll the page on phones
  // and keep sideways drags for turning the puppy.
  renderer.domElement.style.touchAction = 'pan-y';

  const resize = () => {
    const { width, height } = el.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  };
  const canvas = renderer.domElement;
  canvas.classList.add('mascot-canvas');
  el.replaceChildren(canvas);
  new ResizeObserver(resize).observe(el);
  resize();

  let shown = false;
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
    if (!shown) {
      shown = true;
      requestAnimationFrame(() => canvas.classList.add('is-ready'));
    }
  });
}

function showStill(el) {
  const img = Object.assign(document.createElement('img'), {
    src: '/img/mascot-dog.png', alt: '', width: 836, height: 919, draggable: false,
  });
  el.replaceChildren(img);
}

const host = document.querySelector('[data-mascot]');
if (host) {
  start(host).catch((err) => {
    console.warn('mascot-glb:', err);
    showStill(host);
  });
}
