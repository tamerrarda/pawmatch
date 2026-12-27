import * as THREE from 'three';

// One tuft per vertex of the existing coat. Keep its exact UV, normal and
// skin weights, so even the ear tips follow the original animation.
export function addPuppyFur(body) {
  const geometry = new THREE.InstancedBufferGeometry();
  const attrs = body.geometry.attributes;
  for (const name of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
    const a = attrs[name];
    const attr = a.isInterleavedBufferAttribute
      ? new THREE.InterleavedBufferAttribute(
          new THREE.InstancedInterleavedBuffer(a.data.array, a.data.stride), a.itemSize, a.offset, a.normalized)
      : new THREE.InstancedBufferAttribute(a.array, a.itemSize, a.normalized);
    geometry.setAttribute(name === 'position' ? 'root' : name, attr);
  }
  geometry.instanceCount = attrs.position.count;
  // One or two tapered ribbons. X is width, Y runs root to tip, Z picks a seed.
  const tuft = [-1,0,0, 1,0,0, 0,1,0, -1,0,1, 1,0,1, 0,1,1];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(tuft, 3));

  const material = new THREE.MeshStandardMaterial({
    map: body.material.map, roughness: .94, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec3 root; varying vec3 vHair;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', groom)
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        // Widen the base perpendicular to the projected strand.
        vec3 viewFibre = mat3(modelViewMatrix) * mat3(skinMatrix) * fibre;
        vec2 side = normalize(vec2(-viewFibre.y, viewFibre.x) + vec2(1.e-7));
        mvPosition.xy += side * position.x * mix(.0028, .0017, position.z) * vHair.z;
        gl_Position = projectionMatrix * mvPosition;
      `);
    shader.fragmentShader = 'varying vec3 vHair;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        if (diffuseColor.r < .12 || diffuseColor.g < .035 || diffuseColor.b > diffuseColor.g) discard;
        diffuseColor.rgb *= .84 + vHair.y * .32 + .36 * vHair.x;
        diffuseColor.a *= (.62 - .27 * vHair.x) * vHair.z;
      `)
      .replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        normal *= faceDirection;
      `)
      .replace('#include <opaque_fragment>', `
        float light = saturate(dot(normal, vec3(-.82,.57,0.)));
        float edge = 1. - saturate(dot(normal, normalize(vViewPosition)));
        float silk = pow(light, 3.) * (.35 + vHair.x);
        outgoingLight += vec3(.087, .047, .016) * (.45 + vHair.x + silk);
        outgoingLight += vec3(1., .76, .41) * light * edge * edge * (1. + .65 * vHair.x);
        #include <opaque_fragment>
      `);
  };
  const fur = new THREE.SkinnedMesh(geometry, material);
  fur.name = 'PuppyFur';
  fur.bind(body.skeleton, body.bindMatrix);
  fur.frustumCulled = false;
  body.add(fur);
  return geometry;
}

// Measurements use the rest pose of dog-animated.glb in metres. Groom the
// cheeks outwards, ears and chest downwards, and crown towards the back.
const groom = `
  vec3 p = root * .5 + vec3(0., .39993, 0.);
  vec3 n = normalize(normal);
  vec3 seed = fract((float(gl_InstanceID) + 137. * position.z) * vec3(.1031,.1030,.0973));
  seed += dot(seed, seed.yzx + 33.33);
  vec3 rand = fract((seed.xxy + seed.yzz) * seed.zyx);
  float face = smoothstep(.17,.29,p.z) * smoothstep(.33,.45,p.y);
  float ear = smoothstep(.19,.27,abs(p.x)) * smoothstep(.36,.48,p.y);
  float crown = smoothstep(.60,.76,p.y);
  float eye = length(vec2(abs(p.x)-.11,p.y-.577-.055*p.x));
  float mask = mix(1., smoothstep(.068,.092,eye), face);
  mask *= 1. - smoothstep(.356,.396,p.z);
  mask *= 1. - smoothstep(.29,.33,p.z) * (1. - smoothstep(.413,.46,p.y));
  mask *= smoothstep(.01,.049,p.y);
  float collar = p.y - .343 + .24 * (p.z - .05);
  mask *= mix(.18, 1., smoothstep(.013,.036,abs(collar)));
  // Comb neighbouring strands in locks. The longer outer hairs follow
  // the same flow as the dense undercoat, with a little curl at the ears.
  float locks = sin(105. * p.x + 35. * p.y + 58. * p.z);
  float bib = (1. - smoothstep(.08,.18,abs(p.x))) * smoothstep(.12,.21,p.z)
            * (1. - smoothstep(.225,.3,p.y));
  vec3 comb = vec3(p.x * (2. + face * 3.), -1., -.32);
  comb = mix(comb, vec3(p.x*3., .65, -1.), crown);
  comb = mix(comb, vec3(.35*p.x + .17*sin(40.*p.y), -1., -.16), ear);
  comb.x += locks * (.085 + .09 * ear);
  comb += (rand - .5) * .36;
  vec3 tangent = comb - n * dot(n, comb);
  float len = mix(.026, .013, face) + .018 * ear + .004 * crown + .014 * bib;
  len *= .88 + .42 * position.z + .1 * locks;
  vec3 fibre = normalize(tangent + n * (.28 + .42 * rand.x)) * len * (.72 + rand.z * .67);
  vHair = vec3(position.y, rand.y, mask);
  vec3 scatter = vec3(rand.yzx - .5);
  scatter -= dot(scatter,n)*n;
  vec3 transformed = root + mask * (scatter * .009 + position.y * fibre + n * .0006);
`;
