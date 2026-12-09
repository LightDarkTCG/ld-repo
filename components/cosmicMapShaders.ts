import * as THREE from 'three';

/**
 * Custom GLSL Shaders & Sculpted Celestial Architecture for the 3D Cosmic Lore Map.
 * All shaders are 100% procedural (zero external texture 404s) and calibrated for ACESFilmic + UnrealBloomPass.
 */

const GLSL_NOISE_CHUNK = `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3D(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(
        mix(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x),
        f.y
      ),
      mix(
        mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm3D(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3D(p);
      p = p * 2.03 + vec3(17.1, 31.7, 11.3);
      a *= 0.5;
    }
    return v;
  }
`;

/**
 * 1. Volumetric 360° Deep-Space Nebula Sky Dome Shader
 * Creates a living medieval-cosmic firmament in obsidian, regal crimson-plum, antique bronze-gold, and amethyst.
 */
export function createCosmicNebulaDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTintPrimary: { value: new THREE.Color(0x4a1628) },
      uTintGold: { value: new THREE.Color(0x8c6222) },
      uTintAmethyst: { value: new THREE.Color(0x251342) }
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTintPrimary;
      uniform vec3 uTintGold;
      uniform vec3 uTintAmethyst;
      varying vec3 vWorldDir;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec3 dir = normalize(vWorldDir);
        float t = uTime * 0.018;

        // Equatorial cosmic band (tilted galactic plane across the sky)
        float bandPlane = abs(dir.y * 0.85 + dir.x * 0.25 - dir.z * 0.18);
        float galacticBand = exp(-bandPlane * 3.2);

        // Layered drifting FBM nebula clouds
        float n1 = fbm3D(dir * 2.6 + vec3(t, -t * 0.5, t * 0.7));
        float n2 = fbm3D(dir * 5.2 - vec3(t * 0.6, t * 0.4, -t * 0.8) + n1 * 0.9);
        float dustLane = smoothstep(0.38, 0.72, n2);

        // Base deep obsidian firmament
        vec3 col = vec3(0.020, 0.014, 0.032);

        // Deep amethyst cosmic clouds
        col += uTintAmethyst * smoothstep(0.28, 0.78, n1) * (0.42 + galacticBand * 0.65);

        // Royal crimson-velvet nebula wisps along the band
        col += uTintPrimary * smoothstep(0.42, 0.82, n2) * (0.28 + galacticBand * 0.85);

        // Warm gilded bronze-gold cosmic stardust filaments
        float goldFilament = pow(smoothstep(0.56, 0.88, n1 * 0.55 + n2 * 0.65), 1.6);
        col += uTintGold * goldFilament * (0.35 + galacticBand * 0.95);

        // Subtle dark obsidian dust rifts for contrast
        col *= 1.0 - dustLane * galacticBand * 0.34;

        // Ultra-distant twinkling star dust pinned to the firmament
        vec3 starGrid = floor(dir * 210.0);
        float sHash = hash31(starGrid);
        if (sHash > 0.992) {
          float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + fract(sHash * 97.3) * 4.0) + sHash * 120.0);
          vec3 starCol = mix(vec3(1.0, 0.92, 0.75), vec3(0.85, 0.78, 1.0), fract(sHash * 31.7));
          col += starCol * twinkle * smoothstep(0.992, 0.9995, sHash) * 0.95;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
}

/**
 * 2. Twinkling Multi-Scale Diffraction Starfield Shader
 * Renders crisp star cores with delicate 4-point optical starlight flares and organic GPU twinkling.
 */
export function createTwinklingStarfieldMaterial(pixelRatio: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio }
    },
    vertexShader: `
      attribute float aScale;
      attribute float aPhase;
      attribute vec3 color;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vBright;

      void main() {
        vColor = color;
        float tw = 0.68 + 0.32 * sin(uTime * (1.2 + mod(aPhase, 2.4)) + aPhase * 6.2831);
        vTwinkle = tw;
        vBright = step(1.45, aScale);

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp((aScale * 340.0 * uPixelRatio) / max(-mvPosition.z, 1.0), 1.5, 28.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vBright;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float dist = length(uv);
        if (dist > 0.5) discard;

        // Soft radiant core
        float core = exp(-dist * dist * 24.0);
        float halo = exp(-dist * 5.2) * 0.45;

        // Subtle 4-point medieval astrolabe star diffraction cross for bright stars
        float crossX = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 4.5);
        float crossY = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 4.5);
        float flare = (crossX + crossY) * 0.48 * vBright;

        float alpha = clamp((core + halo + flare) * vTwinkle, 0.0, 1.0);
        vec3 finalCol = mix(vColor, vec3(1.0, 0.98, 0.92), core * 0.65) * (1.0 + core * 0.55);
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

/**
 * 3. Relativistic Swirling Accretion Disc Shader (Black Holes & Inverse Macroverse)
 */
export function createAccretionDiscMaterial(
  primary: THREE.Color,
  secondary: THREE.Color
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: primary.clone() },
      uSecondary: { value: secondary.clone() }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      varying vec2 vUv;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r < 0.30 || r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float normR = (r - 0.30) / 0.70;

        // Differential Keplerian swirl speed (faster near the event horizon)
        float swirl = angle + (3.6 / (normR + 0.32)) - uTime * (1.85 - normR * 0.95);
        float bands = fbm3D(vec3(cos(swirl) * 2.4, sin(swirl) * 2.4, normR * 5.5 - uTime * 0.45));
        float streaks = 0.5 + 0.5 * sin(swirl * 3.0 + bands * 5.0);

        // Hot incandescent photon edge fading outward into fiery primary/secondary plasma
        float innerEdge = smoothstep(0.0, 0.08, normR);
        float outerFade = 1.0 - smoothstep(0.45, 1.0, normR);
        float photonRing = exp(-normR * 12.0) * 1.9;

        vec3 hotCore = vec3(1.0, 0.95, 0.82);
        vec3 col = mix(uPrimary, uSecondary, smoothstep(0.15, 0.92, normR));
        col = mix(col, hotCore, clamp(photonRing + streaks * (1.0 - normR) * 0.55, 0.0, 1.0));

        // Relativistic Doppler brightening on one side of the disc
        float doppler = 0.78 + 0.35 * cos(angle - 0.8);
        float alpha = clamp((innerEdge * outerFade * (0.35 + bands * 0.75 + streaks * 0.25) + photonRing * 0.6) * doppler, 0.0, 1.0);

        gl_FragColor = vec4(col * (1.35 * doppler), alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

/**
 * 4. Swirling Abyssal Dimensional Portal Shader (Corrupted Wells)
 */
export function createAbyssalPortalMaterial(
  primary: THREE.Color,
  secondary: THREE.Color
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: primary.clone() },
      uSecondary: { value: secondary.clone() }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      varying vec2 vUv;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float spiral = angle * 3.0 + 7.0 * (1.0 - r) - uTime * 2.4;
        float vortex = fbm3D(vec3(cos(spiral) * 1.6, sin(spiral) * 1.6, r * 4.0 + uTime * 0.8));

        // Dark abyssal center + blazing corrupted rim
        float coreDark = smoothstep(0.08, 0.42, r);
        float rimGlow = pow(smoothstep(0.55, 0.96, r), 2.0) * 1.5;
        float runePulse = 0.5 + 0.5 * sin(r * 22.0 - uTime * 4.0 + vortex * 4.0);

        vec3 col = mix(uSecondary * 0.5, uPrimary, vortex * 0.8 + rimGlow * 0.5);
        col += vec3(1.0, 0.72, 0.42) * rimGlow * 0.65;
        col *= (0.35 + coreDark * 0.95) * (0.85 + runePulse * 0.35);

        float alpha = (1.0 - smoothstep(0.88, 1.0, r)) * (0.42 + vortex * 0.52 + rimGlow * 0.45);
        gl_FragColor = vec4(col * 1.25, clamp(alpha, 0.0, 0.96));
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

/**
 * 5. Fresnel Stellar Corona / Arcane Aura Shell Shader
 * Wraps galactic sun nuclei, The Veil, and Macroversal Prison cores with living volumetric light.
 */
export function createStellarCoronaMaterial(
  primary: THREE.Color,
  secondary: THREE.Color,
  intensity = 1.35
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: primary.clone() },
      uSecondary: { value: secondary.clone() },
      uIntensity: { value: intensity }
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      ${GLSL_NOISE_CHUNK}

      void main() {
        float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.35);
        float plasma = fbm3D(normalize(vLocalPos) * 3.4 + vec3(uTime * 0.45, -uTime * 0.3, uTime * 0.25));

        vec3 col = mix(uPrimary, uSecondary, fresnel * 0.75 + plasma * 0.35);
        col += vec3(1.0, 0.94, 0.80) * pow(fresnel, 3.0) * 0.75;
        float alpha = clamp(fresnel * (0.55 + plasma * 0.65), 0.0, 0.92);

        gl_FragColor = vec4(col * uIntensity, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide
  });
}

/**
 * 6. Sculpted 3D Medieval Forged-Brass Celestial Orrery / Astrolabe War-Table Frame
 * Multi-part PBR architecture framing the entire Macroverse plane (R = 64–68).
 */
export function buildSculptedAstrolabeOrrery(glowTexture: THREE.Texture): THREE.Group {
  const orrery = new THREE.Group();

  const forgedBrassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4af37,
    emissive: 0x3b2608,
    emissiveIntensity: 0.38,
    metalness: 0.94,
    roughness: 0.18,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22
  });

  const darkBronzeMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a1f16,
    emissive: 0x180f08,
    emissiveIntensity: 0.22,
    metalness: 0.88,
    roughness: 0.38
  });

  const rubyBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xffd780,
    emissive: 0xe29f34,
    emissiveIntensity: 1.65,
    metalness: 0.3,
    roughness: 0.12
  });

  // Primary Heavy Beveled Forged Brass Rim
  const mainRim = new THREE.Mesh(new THREE.TorusGeometry(65.4, 0.52, 16, 128), forgedBrassMat);
  mainRim.rotation.x = Math.PI / 2;
  mainRim.position.y = -1.55;
  orrery.add(mainRim);

  // Inner Obsidian-Bronze Stepped Retaining Ring
  const innerCollar = new THREE.Mesh(new THREE.TorusGeometry(64.1, 0.24, 12, 128), darkBronzeMat);
  innerCollar.rotation.x = Math.PI / 2;
  innerCollar.position.y = -1.65;
  orrery.add(innerCollar);

  // Outer Counter-Rotating Engraved Celestial Degree Ring
  const outerRingGroup = new THREE.Group();
  outerRingGroup.userData.spinSpeedY = 0.018;
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(67.8, 0.22, 12, 128), forgedBrassMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = -1.55;
  outerRingGroup.add(outerRing);

  // 24 Small Brass Compass Studs around the Outer Degree Ring (InstancedMesh for 1 draw call)
  const studGeo = new THREE.OctahedronGeometry(0.32, 0);
  const studInst = new THREE.InstancedMesh(studGeo, forgedBrassMat, 24);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    m.makeTranslation(Math.cos(ang) * 67.8, -1.55, Math.sin(ang) * 67.8);
    studInst.setMatrixAt(i, m);
  }
  studInst.instanceMatrix.needsUpdate = true;
  studInst.computeBoundingSphere();
  outerRingGroup.add(studInst);
  orrery.add(outerRingGroup);

  // 8 Sculpted Cardinal Astrolabe Finials (North/South/East/West + Intercardinal)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const isCardinal = i % 2 === 0;
    const finial = new THREE.Group();
    finial.position.set(Math.cos(ang) * 65.4, -1.55, Math.sin(ang) * 65.4);
    finial.rotation.y = -ang;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(isCardinal ? 0.95 : 0.65, isCardinal ? 1.25 : 0.85, 0.85, 6),
      darkBronzeMat
    );
    finial.add(pedestal);

    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(isCardinal ? 0.55 : 0.38, isCardinal ? 2.6 : 1.65, 6),
      forgedBrassMat
    );
    spire.position.y = isCardinal ? 1.65 : 1.15;
    finial.add(spire);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(isCardinal ? 0.42 : 0.28, 0),
      rubyBeaconMat
    );
    gem.position.y = isCardinal ? 3.25 : 2.15;
    gem.userData.spinSpeedY = 0.8;
    finial.add(gem);

    orrery.add(finial);
  }

  // 2 Sweeping Under-Table Brass Meridian Cradle Arches (giving majestic 3D depth when tilting the camera)
  for (let a = 0; a < 2; a++) {
    const meridianArch = new THREE.Mesh(
      new THREE.TorusGeometry(65.4, 0.16, 10, 96, Math.PI),
      darkBronzeMat
    );
    meridianArch.rotation.x = Math.PI;
    meridianArch.rotation.y = (a * Math.PI) / 2;
    meridianArch.position.y = -1.6;
    orrery.add(meridianArch);
  }

  // Shimmering Golden Boundary Rune Particles hugging the Brass Rim
  const borderParticleCount = 720;
  const borderPos = new Float32Array(borderParticleCount * 3);
  for (let i = 0; i < borderParticleCount; i++) {
    const ang = (i / borderParticleCount) * Math.PI * 2;
    const r = 64.6 + (Math.random() - 0.5) * 1.6;
    borderPos[i * 3] = Math.cos(ang) * r;
    borderPos[i * 3 + 1] = -1.3 + (Math.random() - 0.5) * 0.9;
    borderPos[i * 3 + 2] = Math.sin(ang) * r;
  }
  const borderGeo = new THREE.BufferGeometry();
  borderGeo.setAttribute('position', new THREE.BufferAttribute(borderPos, 3));
  const borderMat = new THREE.PointsMaterial({
    size: 0.95,
    map: glowTexture,
    color: 0xe8c367,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  orrery.add(new THREE.Points(borderGeo, borderMat));

  // Floating Golden Aether Dust Motes drifting gently across the War-Table plane
  const dustCount = 420;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const rad = Math.sqrt(Math.random()) * 63;
    const theta = Math.random() * Math.PI * 2;
    dustPos[i * 3] = Math.cos(theta) * rad;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 18;
    dustPos[i * 3 + 2] = Math.sin(theta) * rad;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.55,
    map: glowTexture,
    color: 0xf4dc9b,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const aetherDust = new THREE.Points(dustGeo, dustMat);
  aetherDust.userData.spinSpeedY = 0.009;
  orrery.add(aetherDust);

  return orrery;
}

/**
 * 7. Pitch-Black Swirling Abyssal Void Pit Shader (Poço da Corrupção)
 * Renders an ominous pool of churning pitch-black shadow energy with faint dark-violet/obsidian smoke wisps.
 */
export function createDarkVoidPitMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float swirl = angle * 3.0 - (1.0 - r) * 5.5 + uTime * 1.4;
        float smoke = fbm3D(vec3(cos(swirl) * 1.8, sin(swirl) * 1.8, r * 3.5 - uTime * 0.65));

        // Pitch-black center with smoky dark charcoal/obsidian swirling edges
        float rimBand = smoothstep(0.58, 0.92, r) * (1.0 - smoothstep(0.92, 1.0, r));
        vec3 deepVoid = vec3(0.008, 0.006, 0.012);
        vec3 darkTendril = vec3(0.14, 0.04, 0.10) * smoke;
        vec3 col = mix(deepVoid, darkTendril, rimBand * 0.95 + smoke * 0.25 * r);

        float alpha = (1.0 - smoothstep(0.84, 1.0, r)) * (0.92 + smoke * 0.08);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.98));
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
  });
}

/**
 * 8. Relativistic Black Hole Gravitational Lensing Distortion Shader (Macroverso Inverso)
 * Billboard-friendly shell that renders curved gravitational light bending, Einstein photon ring,
 * and distorted upper/lower lensed accretion arcs around the pitch-black singularity shadow.
 */
export function createGravitationalLensingMaterial(
  primary: THREE.Color,
  secondary: THREE.Color
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: primary.clone() },
      uSecondary: { value: secondary.clone() }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      varying vec2 vUv;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);

        // Event horizon shadow radius (pure black void inside r < 0.36)
        float shadowRadius = 0.36;

        // Gravitational deflection warping coordinates radially around the photon sphere
        float deflect = 0.14 / max(r - shadowRadius * 0.72, 0.04);
        vec2 warped = p * (1.0 - clamp(deflect * 0.22, 0.0, 0.55));
        float warpNoise = fbm3D(vec3(warped * 4.2, uTime * 0.35));

        // Razor-sharp relativistic Einstein Photon Ring hugging the event horizon
        float einsteinRing = exp(-pow((r - 0.39) * 26.0, 2.0)) * 1.45;

        // Upper & lower gravitationally bent images of the back of the accretion disc
        float archShape = exp(-pow((r - 0.48 - 0.04 * abs(cos(angle))) * 10.5, 2.0));
        float verticalBend = pow(abs(sin(angle)), 1.35);
        float swirlBands = 0.55 + 0.45 * sin(angle * 4.0 - uTime * 2.2 + warpNoise * 5.0);
        float lensedArcs = archShape * (0.35 + verticalBend * 0.85) * swirlBands;

        // Outer subtle gravitational space-warp distortion ripple halo
        float spaceWarp = exp(-pow((r - 0.68) * 5.5, 2.0)) * (0.4 + 0.6 * warpNoise) * 0.32;

        // Doppler beaming asymmetry (slightly brighter on approaching left side)
        float doppler = 0.82 + 0.28 * cos(angle + 0.45);

        vec3 hotGoldWhite = vec3(1.0, 0.94, 0.82);
        vec3 col = mix(uSecondary, uPrimary, clamp(warpNoise * 1.15, 0.0, 1.0));
        col = mix(col, hotGoldWhite, clamp(einsteinRing * 0.85, 0.0, 1.0));

        float intensity = (einsteinRing + lensedArcs * 0.95 + spaceWarp) * doppler;

        // Keep interior strictly dark so the black hole shadow remains pitch-black
        float outsideShadow = smoothstep(shadowRadius - 0.015, shadowRadius + 0.025, r);
        float outerFade = 1.0 - smoothstep(0.75, 1.0, r);

        float alpha = clamp(intensity * outsideShadow * outerFade, 0.0, 0.95);
        gl_FragColor = vec4(col * intensity * outsideShadow, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

/**
 * 9. Waving 3D Free-Floating Cloth Mantle Shader (O Véu — Red, Blue & Purple)
 * Displaces vertices like free-floating silk fabric billowing organically in cosmic wind with shimmering crimson, royal blue & deep purple bands.
 */
export function createWavingVeilClothMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uRed: { value: new THREE.Color(0xdc2626) },
      uBlue: { value: new THREE.Color(0x2563eb) },
      uPurple: { value: new THREE.Color(0x7e22ce) }
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vWaveSlope;
      varying float vRipple;

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Free-floating cosmic silk fabric billowing naturally with no flagpole attachment
        float wave1 = sin(uv.x * 6.2 - uTime * 2.8 + uv.y * 2.4) * 0.46;
        float wave2 = cos(uv.x * 11.4 - uTime * 4.0 - uv.y * 3.5) * 0.17;
        float crossSwell = sin(uv.y * 4.5 + uTime * 1.9 + uv.x * 1.8) * 0.16;
        float verticalFlutter = sin(uv.x * 4.8 - uTime * 2.2 + uv.y * 1.4) * 0.18;

        pos.z += wave1 + wave2 + crossSwell;
        pos.y += verticalFlutter;

        vWaveSlope = cos(uv.x * 6.2 - uTime * 2.8 + uv.y * 2.4);
        vRipple = (wave1 + wave2 + crossSwell) * 0.55;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uRed;
      uniform vec3 uBlue;
      uniform vec3 uPurple;
      varying vec2 vUv;
      varying float vWaveSlope;
      varying float vRipple;
      ${GLSL_NOISE_CHUNK}

      void main() {
        // Flowing silk dye bands blending Red, Blue, and Purple across the cloth
        float n = fbm3D(vec3(vUv * 3.8, uTime * 0.22));
        float diag = clamp(vUv.y * 0.62 + vUv.x * 0.38 + (n - 0.5) * 0.34, 0.0, 1.0);

        vec3 col;
        if (diag < 0.5) {
          col = mix(uRed, uPurple, smoothstep(0.08, 0.48, diag));
        } else {
          col = mix(uPurple, uBlue, smoothstep(0.52, 0.92, diag));
        }

        // Woven silk fold shading & specular crest highlights
        float foldShade = 0.74 + 0.34 * vWaveSlope + 0.12 * vRipple;
        float silkSheen = pow(max(0.0, vWaveSlope), 3.0) * 0.32;
        col = col * foldShade + vec3(0.95, 0.90, 1.0) * silkSheen;

        // Delicate glowing silver-gold hem embroidery near top/bottom borders
        float hem = smoothstep(0.07, 0.025, vUv.y) + smoothstep(0.93, 0.975, vUv.y);
        col += vec3(0.85, 0.78, 0.95) * hem * 0.32;

        // Soft ethereal cloth fade on both outer sides and subtle top/bottom taper so it floats freely in space
        float noiseWarp = (n - 0.5) * 0.14;
        float leftEdge = smoothstep(0.0, 0.16, vUv.x + noiseWarp);
        float rightEdge = 1.0 - smoothstep(0.84, 1.0, vUv.x + noiseWarp);
        float verticalEdge = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.94, 1.0, vUv.y));
        float alpha = clamp(0.88 * leftEdge * rightEdge * verticalEdge, 0.0, 0.94);
        if (alpha < 0.03) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
  });
}

/**
 * 10. Trembling White-Silver Spiral Filament Shader (Caminho entre os Caminhos)
 * Gives the continuous spiral path a living delicate tremor with pure white core & gentle silver shimmer.
 */
export function createTremblingPathwayMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vPulse;

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Organic delicate trembling vibration along the spiral curve
        float tremorA = sin(uv.x * 160.0 - uTime * 5.2) * 0.075;
        float tremorB = cos(uv.x * 290.0 + uTime * 7.8) * 0.045;
        pos.y += tremorA + tremorB;
        pos.x += sin(uv.x * 210.0 + uTime * 4.6) * 0.04;
        pos.z += cos(uv.x * 190.0 - uTime * 4.1) * 0.04;

        vPulse = 0.78 + 0.22 * sin(uv.x * 48.0 - uTime * 3.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vPulse;

      void main() {
        // Pure white luminous filament with subtle soft silver glow around circumference
        float edge = abs(vUv.y - 0.5) * 2.0;
        vec3 pureWhite = vec3(1.0, 1.0, 1.0);
        vec3 softSilver = vec3(0.76, 0.81, 0.90);
        vec3 col = mix(pureWhite, softSilver, smoothstep(0.15, 0.85, edge)) * vPulse;

        float alpha = (0.72 + 0.25 * (1.0 - edge)) * vPulse;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
}

