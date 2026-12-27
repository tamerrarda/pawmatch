import * as THREE from 'three';

// The head and coat share one baked texture. Leave the dark nose and eyes glossy.
export function softenCoat(material) {
  material.normalScale.setScalar(0.48);
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      float coat = smoothstep(0.11, 0.39, diffuseColor.r);
      roughnessFactor = mix(0.18, 0.89, coat);
      // Fine grain follows the original UVs when the dog turns.
      vec2 cell = floor(vMapUv * vec2(3200., 1550.));
      vec3 hash = fract(cell.xyx * .1031);
      hash += dot(hash, hash.yzx + 33.33);
      float grain = fract((hash.x + hash.y) * hash.z) - .5;
      diffuseColor.rgb *= 1. + .12 * grain * coat;
    `).replace('#include <opaque_fragment>', `
      // Grazing light from the window, strongest on the upper left outline.
      float edge = 1. - saturate(dot(normal, normalize(vViewPosition)));
      float sun = saturate(dot(normal, vec3(-.81, .58, 0.)));
      outgoingLight += vec3(1., .75, .39) * edge * edge * sun * coat * 1.35;
      #include <opaque_fragment>
    `);
  };
}

// A short repeating strip of grained leather and recessed saddle stitches.
function leather() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 96 });
  const ctx = canvas.getContext('2d');
  const shade = ctx.createLinearGradient(0, 0, 0, 96);
  for (const [stop, color] of [
    [0, '#0d312e'], [.09, '#297269'], [.25, '#429284'],
    [.5, '#317e74'], [.78, '#1d5b55'], [.94, '#144842'], [1, '#0c312e'],
  ]) shade.addColorStop(stop, color);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 512, 96);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = i % 2 ? '#ffedc61c' : '#0d211f26';
    ctx.fillRect((i * 137.27) % 512, (i * 49.33) % 96, 3, 1.5);
  }
  ctx.lineCap = 'round';
  for (const y of [16, 80]) {
    for (const [width, color] of [[6, '#163f38'], [3.5, '#f1d196']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let x = 8; x < 512; x += 32) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + 16, y - 1);
      }
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = 7;
  return map;
}

// The rig has no separate neck joint. The band sits on the upper chest,
// below the jaw, and follows the same bone as the breathing animation.
export function addCollar(model) {
  const chest = model.getObjectByName('Chest');
  if (!chest) return;
  const collar = new THREE.Group();
  collar.position.copy(chest.position).negate();
  chest.add(collar);
  const teal = new THREE.MeshStandardMaterial({ map: leather(), roughness: .77, side: THREE.DoubleSide });
  const trim = new THREE.MeshStandardMaterial({ color: 0x193e36, roughness: .84 });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffce73, emissive: 0x78400b, metalness: .38, roughness: .29,
  });
  const enamel = new THREE.MeshStandardMaterial({ color: 0x104e48, roughness: .29 });
  function add(geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    collar.add(mesh);
    return mesh;
  }

  // The shoulders flare out below the neck. Sample separate upper and
  // lower circumferences at 15-degree intervals from throat to nape.
  function edge(radii, offset) {
    const points = [...radii, ...radii.slice(1, -1).reverse()].map((r, i) => {
      const a = i * Math.PI / 12;
      return new THREE.Vector3(r * Math.sin(a), .343 - .047 * Math.cos(a) + offset, .05 + r * Math.cos(a));
    });
    const curve = new THREE.CatmullRomCurve3(points, true);
    add(new THREE.TubeGeometry(curve, 96, .0016, 6, true), trim);
    return curve.getPoints(96);
  }
  const lower = edge([.194,.195,.196,.206,.208,.205,.2,.199,.202,.211,.23,.24,.244], -.015);
  const upper = edge([.187,.188,.193,.204,.206,.198,.189,.186,.181,.182,.186,.182,.181], .015);
  const pos = [], indices = [], uv = [];
  for (let i = 0; i < lower.length; i++) {
    const { x, y, z } = upper[i];
    // Fold the dark inner edge into the coat as the neck moves.
    pos.push(...lower[i].toArray(), x, y, z, .82 * x, y - .007, .82 * z);
    const u = i / (lower.length - 1);
    uv.push(u, 0, u, 1, u, 1);
    const a = 3 * i;
    if (i) indices.push(a-3, a, a+1, a+1, a-2, a-3, a-2, a+1, a+2, a+2, a-1, a-2);
  }
  const strap = new THREE.BufferGeometry();
  strap.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  strap.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  strap.setIndex(indices);
  strap.computeVertexNormals();
  add(strap, teal);
  // A leather loop with a brass pin holds a raised paw on a recessed enamel face.
  const keeper = add(new THREE.CapsuleGeometry(.01, .022, 5, 12), trim, 0, .294, .242);
  keeper.rotation.x = -.25;
  const stud = new THREE.SphereGeometry(.0042, 12, 8);
  add(stud, gold, 0, .299, .251);
  for (const side of [-1, 1]) {
    const index = side < 0 ? 92 : 4;
    const pin = lower[index].clone().lerp(upper[index], .5);
    add(stud, gold, pin.x, pin.y, pin.z + .001);
  }
  add(new THREE.TorusGeometry(.009, .0028, 8, 24), gold, 0, .274, .253).rotation.x = -.5;
  const disc = new THREE.CylinderGeometry(.029, .029, .007, 48);
  add(disc, gold, 0, .238, .259).rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(.027, .0027, 10, 48), gold, 0, .238, .262);
  const pad = new THREE.SphereGeometry(1, 20, 12);
  add(pad, enamel, 0, .238, .2625).scale.set(.025, .025, .0025);
  add(pad, gold, 0, .231, .265).scale.set(.0115, .0088, .0028);
  for (const x of [-.015, -.0055, .0055, .015]) {
    const toe = add(pad, gold, x, Math.abs(x) > .01 ? .241 : .248, .265);
    toe.scale.set(.0039, .0053, .0024);
    toe.rotation.z = -x * 25;
  }
}

// Local contact shadows use the existing soft shadow texture. The moving
// paw loses contact as its upper joint rotates, without another render pass.
export function addContacts(model, map) {
  const plane = new THREE.PlaneGeometry(1, 1);
  function patch(x, z, width, depth, opacity) {
    const material = new THREE.MeshBasicMaterial({ map, opacity, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(plane, material);
    mesh.position.set(x, -.003, z);
    mesh.scale.set(width, depth, 1);
    mesh.rotation.x = -Math.PI / 2;
    model.add(mesh);
    return material;
  }
  patch(0, -.119, .64, .62, 1);
  patch(0, -.025, .51, .4, .9);
  patch(-.14, .149, .23, .22, 1);
  const right = patch(.14, .149, .23, .22, 1);
  const paw = model.getObjectByName('Paw');
  return () => { right.opacity = Math.max(0, 1 - Math.abs(paw.quaternion.x) * 3); };
}
