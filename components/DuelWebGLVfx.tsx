import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function getMotionTimeScale(): number {
  if (typeof window === 'undefined') return 1;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0.55 : 1;
}

function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  setTimer: (id: number) => void
) {
  const gl = renderer.getContext();
  if ('fenceSync' in gl) {
    const gl2 = gl as WebGL2RenderingContext;
    const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl2.flush();
    const poll = () => {
      const state = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.SIGNALED;
      if (state === gl2.UNSIGNALED) {
        setTimer(window.setTimeout(poll, 5));
      } else {
        if (sync) gl2.deleteSync(sync);
        setTimer(window.setTimeout(cb, 65));
      }
    };
    setTimer(window.setTimeout(poll, 5));
  } else {
    setTimer(window.setTimeout(cb, 65));
  }
}

const FULLSCREEN_QUAD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/* ============================================================================
 * 1. DIABLO-STYLE LIQUID BLOOD LIFE ORB + COMPACT CRIMSON PARTICLES (WebGL GLSL)
 *    - Always shows living sloshing liquid meniscus (84% at 20 HP down to 14% at 1 HP)
 *    - Internal swirling arterial blood currents, rising micro-bubbles, glass reflection
 *    - Compact crimson blood-mote particles orbiting softly around the orb
 * ============================================================================ */

const DIABLO_ORB_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uFill;
  uniform float uSlosh;
  uniform float uLowLife;

  varying vec2 vUv;

  float sq(float x) {
    return x * x;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.02 + vec2(2.3, 5.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float orbR = 0.475;
    float r = length(p);
    vec2 q = p / orbR;

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    float bt = fract(uTime * 1.15);
    float lub = exp(-sq((bt - 0.12) / 0.072));
    float dub = 0.72 * exp(-sq((bt - 0.29) / 0.082));
    float beat = clamp(lub + dub, 0.0, 1.0) * uLowLife;

    // A. Inside Diablo glass blood sphere
    float insideMask = 1.0 - smoothstep(0.96, 1.015, length(q));
    if (insideMask > 0.001) {
      float z = sqrt(max(0.0, 1.0 - dot(q, q)));

      vec3 emptyGlass = mix(vec3(0.05, 0.012, 0.018), vec3(0.14, 0.025, 0.035), z * 0.65);

      // Sloshing liquid blood surface height (-1.04 empty .. +1.16 brim-full at 100%)
      float clampedFill = clamp(uFill, 0.0, 1.0);
      float fillY = mix(-1.04, 1.16, clampedFill);
      float surfaceRoom = smoothstep(1.0, 0.91, clampedFill);
      float sloshAmp = (0.058 + abs(uSlosh) * 0.24 + beat * 0.032) * (0.22 + 0.78 * surfaceRoom);
      float tilt = uSlosh * 0.28 * q.x * (0.2 + 0.8 * surfaceRoom);
      float wave1 = sin(q.x * 3.8 + uTime * 2.9) * sloshAmp;
      float wave2 = sin(q.x * 7.6 - uTime * 4.3) * (sloshAmp * 0.42);
      float surfaceY = fillY + tilt + wave1 + wave2;
      float backSurfaceY = fillY - tilt * 0.65 + sin(q.x * 4.4 - uTime * 2.3 + 1.4) * (sloshAmp * 0.8);

      float frontLiquid = 1.0 - smoothstep(-0.042, 0.042, q.y - surfaceY);
      float backLiquid = (1.0 - smoothstep(-0.048, 0.048, q.y - backSurfaceY)) * (1.0 - frontLiquid);

      vec2 flowUv = q * 2.2 + vec2(sin(uTime * 0.55) * 0.22, -uTime * 0.58);
      float swirl1 = fbm(flowUv);
      float swirl2 = fbm(flowUv * 1.65 + vec2((swirl1 - 0.5) * 1.85, -uTime * 0.78));

      float bGrid = vnoise(vec2(q.x * 11.5, q.y * 11.5 - uTime * 2.8));
      float bubbles = smoothstep(0.77, 0.92, bGrid) * frontLiquid * 0.48;

      float depthGrad = smoothstep(-0.95, 0.75, q.y);
      vec3 deepBlood = vec3(0.24, 0.01, 0.024);
      vec3 arterialRed = vec3(0.78, 0.045, 0.058);
      vec3 brightCrimson = vec3(1.0, 0.17, 0.13);

      vec3 bloodCol = mix(deepBlood, arterialRed, clamp(depthGrad * 0.68 + swirl2 * 0.58, 0.0, 1.0));
      bloodCol = mix(bloodCol, brightCrimson, smoothstep(0.48, 0.88, swirl2 + z * 0.26 + beat * 0.22));
      bloodCol += vec3(1.0, 0.48, 0.36) * bubbles;

      vec3 backBloodCol = vec3(0.38, 0.02, 0.04) * (0.75 + 0.35 * swirl1);

      float meniscusBand = exp(-sq((q.y - surfaceY) / 0.055)) * smoothstep(0.01, 0.07, clampedFill) * smoothstep(0.995, 0.90, clampedFill);
      vec3 meniscusGlow = vec3(1.0, 0.54, 0.42) * meniscusBand * (0.85 + beat * 0.35);

      vec3 interior = emptyGlass;
      interior = mix(interior, backBloodCol, backLiquid * 0.86);
      interior = mix(interior, bloodCol, frontLiquid);
      interior += meniscusGlow;

      float fresnel = pow(max(1.0 - z, 0.0001), 2.3);
      interior *= (0.48 + 0.58 * z);
      interior += vec3(0.95, 0.18, 0.16) * fresnel * (0.34 + frontLiquid * 0.36 + beat * 0.48);

      vec2 specP = q - vec2(-0.34, 0.36);
      float crescent = exp(-dot(specP * vec2(1.4, 2.2), specP * vec2(1.4, 2.2)) * 5.2) * smoothstep(0.0, 0.45, z);
      vec2 spec2 = q - vec2(0.32, -0.44);
      float bottomBounce = exp(-dot(spec2, spec2) * 8.0) * frontLiquid * 0.28;
      interior += vec3(1.0, 0.90, 0.88) * crescent * 0.58;
      interior += vec3(1.0, 0.26, 0.18) * bottomBounce;

      col += interior * insideMask;
      alpha = max(alpha, insideMask * 0.98);
    }

    // B. Compact crimson rim aura + low-life heartbeat pulse
    float dRim = r - orbR;
    if (dRim > -0.02) {
      float rimGlow = exp(-max(dRim, 0.0) * mix(18.0, 10.5, uLowLife)) * (0.32 + uLowLife * 0.54 + beat * 0.58);
      float ang = atan(p.y, p.x);
      float mist = fbm(vec2(ang * 2.2 + uTime * 0.8, r * 5.2 - uTime * 1.4));
      float mistBand = smoothstep(-0.01, 0.04, dRim) * (1.0 - smoothstep(0.04, mix(0.24, 0.42, uLowLife), dRim));
      float wisps = pow(max(mist, 0.0001), 1.8) * mistBand * (0.28 + uLowLife * 0.88 + beat * 0.58);

      float pulseR = orbR + bt * 0.38;
      float ring = exp(-sq((r - pulseR) / 0.018)) * (1.0 - bt) * smoothstep(0.0, 0.07, bt) * uLowLife * 0.78;

      vec3 auraCol = mix(vec3(0.75, 0.04, 0.06), vec3(1.0, 0.26, 0.18), mist);
      vec3 outer = vec3(0.95, 0.10, 0.10) * rimGlow + auraCol * wisps + vec3(1.0, 0.42, 0.32) * ring;
      float edgeFade = 1.0 - smoothstep(0.76, 0.98, r);
      outer *= edgeFade;

      col += outer * (1.0 - insideMask * 0.85);
      float outerLum = max(outer.r, max(outer.g, outer.b));
      alpha = max(alpha, clamp(outerLum * 1.35, 0.0, 0.92) * (1.0 - insideMask * 0.5));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
  }
`;

const DIABLO_PARTICLES_VERT = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform float uLowLife;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vWarmth;

  void main() {
    float speed = aSeed.z * mix(0.52, 0.95, uLowLife);
    float t = fract(aSeed.y + uTime * speed * 0.48);

    float ang = aSeed.x + sin(uTime * 1.6 + aSeed.y * 12.0) * 0.35;
    float baseR = 0.44 + fract(aSeed.x * 7.31) * 0.12;
    vec2 origin = vec2(cos(ang), sin(ang)) * baseR;

    float sway = sin(t * 7.5 + aSeed.y * 22.0) * 0.08;
    float rise = t * mix(0.30, 0.44, uLowLife);
    float radialOut = t * mix(0.10, 0.18, uLowLife);

    vec2 ndc = vec2(
      origin.x + cos(ang) * radialOut + sway,
      origin.y + sin(ang) * (radialOut * 0.5) + rise
    );

    vAlpha = sin(t * 3.14159265) * mix(0.62, 0.98, uLowLife);
    vWarmth = fract(aSeed.x * 11.3) * (1.0 - t * 0.4);

    gl_Position = vec4(ndc, 0.0, 1.0);
    gl_PointSize = (mix(4.2, 8.4, fract(aSeed.x * 13.7)) * (1.0 - t * 0.45)) * uPixelRatio;
  }
`;

const DIABLO_PARTICLES_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vWarmth;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 24.0);
    float halo = exp(-d * d * 6.5);
    vec3 col = mix(vec3(0.95, 0.08, 0.10), vec3(1.0, 0.44, 0.28), vWarmth);
    col = mix(col, vec3(1.0, 0.88, 0.82), core * 0.85);

    vec3 premult = clamp(col * (halo * 0.95 + core * 0.9) * vAlpha, 0.0, 1.0);
    float alpha = clamp((halo * 0.85 + core * 0.5) * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(premult, alpha);
  }
`;

export interface DiabloLifeOrbVfxProps {
  life: number;
  maxLife?: number;
  isLowLife: boolean;
  isDefeated: boolean;
}

export const DiabloLifeOrbVfx: React.FC<DiabloLifeOrbVfxProps> = ({
  life,
  maxLife = 20,
  isLowLife,
  isDefeated
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevLifeRef = useRef<number>(life);
  const computeFill = (hp: number, defeated: boolean) => {
    if (defeated || hp <= 0) return 0.0;
    return Math.max(0.08, Math.min(1.0, hp / maxLife));
  };
  const fillRef = useRef({ value: computeFill(life, isDefeated) });
  const sloshRef = useRef({ value: 0 });
  const lowLifeRef = useRef({ value: isLowLife ? 1 : 0 });

  useEffect(() => {
    const targetFill = computeFill(life, isDefeated);
    const delta = life - prevLifeRef.current;
    prevLifeRef.current = life;

    gsap.to(fillRef.current, {
      value: targetFill,
      duration: 0.62,
      ease: 'power2.out'
    });

    if (delta !== 0) {
      const kick = Math.max(-1, Math.min(1, delta / 5)) * -1.0;
      gsap.killTweensOf(sloshRef.current);
      gsap.fromTo(
        sloshRef.current,
        { value: kick },
        { value: 0, duration: 1.4, ease: 'elastic.out(1.2, 0.28)' }
      );
    }
  }, [life, maxLife, isDefeated]);

  useEffect(() => {
    gsap.to(lowLifeRef.current, {
      value: isLowLife && !isDefeated ? 1 : 0,
      duration: 0.45,
      ease: 'power2.out'
    });
  }, [isLowLife, isDefeated]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance'
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    if (!gl || gl.isContextLost()) {
      renderer.dispose();
      return;
    }

    const softwareGl = isSoftwareRenderer(gl);
    const S = 148;
    const dpr = softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(S, S, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const domEl = renderer.domElement;
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.style.display = 'block';
    mount.innerHTML = '';
    mount.appendChild(domEl);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 1;

    const orbUniforms = {
      uTime: { value: 0 },
      uFill: { value: fillRef.current.value },
      uSlosh: { value: sloshRef.current.value },
      uLowLife: { value: lowLifeRef.current.value }
    };

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const orbMat = new THREE.ShaderMaterial({
      uniforms: orbUniforms,
      vertexShader: FULLSCREEN_QUAD_VERT,
      fragmentShader: DIABLO_ORB_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending
    });
    const quadMesh = new THREE.Mesh(quadGeo, orbMat);
    quadMesh.frustumCulled = false;
    scene.add(quadMesh);

    const particleCount = 30;
    const positions = new Float32Array(particleCount * 3);
    const seeds = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      seeds[i * 3] = Math.random() * Math.PI * 2;
      seeds[i * 3 + 1] = Math.random();
      seeds[i * 3 + 2] = 0.55 + Math.random() * 0.85;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

    const pUniforms = {
      uTime: { value: 0 },
      uLowLife: { value: lowLifeRef.current.value },
      uPixelRatio: { value: dpr }
    };

    const pMat = new THREE.ShaderMaterial({
      uniforms: pUniforms,
      vertexShader: DIABLO_PARTICLES_VERT,
      fragmentShader: DIABLO_PARTICLES_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor
    });
    const pPoints = new THREE.Points(pGeo, pMat);
    pPoints.frustumCulled = false;
    scene.add(pPoints);

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    const startMs = performance.now();
    const timeScale = getMotionTimeScale();

    const tick = () => {
      if (disposed || !renderer) return;
      const elapsed = ((performance.now() - startMs) / 1000) * timeScale;
      orbUniforms.uTime.value = elapsed;
      orbUniforms.uFill.value = fillRef.current.value;
      orbUniforms.uSlosh.value = sloshRef.current.value;
      orbUniforms.uLowLife.value = lowLifeRef.current.value;
      pUniforms.uTime.value = elapsed;
      pUniforms.uLowLife.value = lowLifeRef.current.value;

      renderer.render(scene, camera);

      if (softwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          timerId = id;
        });
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      quadGeo.dispose();
      orbMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer?.dispose();
      if (domEl.parentNode === mount) mount.removeChild(domEl);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-duel-vfx="true"
      className="lor-diablo-orb-wrap"
      aria-hidden="true"
    />
  );
};

/* ============================================================================
 * 2. DIABLO-STYLE LIQUID ARCANE MANA ORB + PURPLE PARTICLES (WebGL GLSL)
 *    - Matches the Diablo Life Globe in rich royal purple/amethyst arcane liquid
 *    - 100% brim-full at 12 Mana down to 0% empty dark glass at 0 Mana
 *    - Swirling arcane currents, rising micro-bubbles, sloshing meniscus & glass dome
 *    - Continuous ambient purple motes + extra spend/renew burst & vortex flare
 * ============================================================================ */

const DIABLO_MANA_ORB_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uFill;
  uniform float uSlosh;
  uniform float uPulse;
  uniform float uMode; // -1.0 = spend, +1.0 = renew

  varying vec2 vUv;

  float sq(float x) {
    return x * x;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 41.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.02 + vec2(2.7, 4.9);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float orbR = 0.472;
    float r = length(p);
    vec2 q = p / orbR;

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    float clampedFill = clamp(uFill, 0.0, 1.0);
    float insideMask = 1.0 - smoothstep(0.955, 1.015, length(q));

    // A. Inside Diablo glass mana sphere
    if (insideMask > 0.001) {
      float z = sqrt(max(0.0, 1.0 - dot(q, q)));

      vec3 emptyGlass = mix(vec3(0.032, 0.012, 0.062), vec3(0.11, 0.04, 0.20), z * 0.65);

      float fillY = mix(-1.04, 1.16, clampedFill);
      float surfaceRoom = smoothstep(1.0, 0.91, clampedFill);
      float sloshAmp = (0.056 + abs(uSlosh) * 0.24 + uPulse * 0.04) * (0.22 + 0.78 * surfaceRoom);
      float tilt = uSlosh * 0.28 * q.x * (0.2 + 0.8 * surfaceRoom);
      float wave1 = sin(q.x * 4.0 - uTime * 3.0) * sloshAmp;
      float wave2 = sin(q.x * 7.8 + uTime * 4.4) * (sloshAmp * 0.42);
      float surfaceY = fillY + tilt + wave1 + wave2;
      float backSurfaceY = fillY - tilt * 0.65 + sin(q.x * 4.6 + uTime * 2.4 + 1.1) * (sloshAmp * 0.8);

      float frontLiquid = 1.0 - smoothstep(-0.044, 0.044, q.y - surfaceY);
      float backLiquid = (1.0 - smoothstep(-0.05, 0.05, q.y - backSurfaceY)) * (1.0 - frontLiquid);

      vec2 flowUv = q * 2.25 + vec2(cos(uTime * 0.62) * 0.22, -uTime * 0.64);
      float swirl1 = fbm(flowUv);
      float swirl2 = fbm(flowUv * 1.7 + vec2((swirl1 - 0.5) * 1.9, -uTime * 0.82));

      float bGrid = vnoise(vec2(q.x * 11.2, q.y * 11.2 - uTime * 3.1));
      float bubbles = smoothstep(0.76, 0.91, bGrid) * frontLiquid * 0.52;

      float depthGrad = smoothstep(-0.95, 0.75, q.y);
      vec3 deepMana = vec3(0.15, 0.025, 0.32);
      vec3 royalViolet = vec3(0.46, 0.14, 0.84);
      vec3 brightAmethyst = vec3(0.78, 0.40, 1.0);

      vec3 manaCol = mix(deepMana, royalViolet, clamp(depthGrad * 0.65 + swirl2 * 0.60, 0.0, 1.0));
      manaCol = mix(manaCol, brightAmethyst, smoothstep(0.46, 0.88, swirl2 + z * 0.26 + uPulse * 0.32));
      manaCol += vec3(0.92, 0.78, 1.0) * bubbles;

      vec3 backManaCol = vec3(0.24, 0.05, 0.46) * (0.75 + 0.35 * swirl1);

      float meniscusBand = exp(-sq((q.y - surfaceY) / 0.056)) * smoothstep(0.01, 0.07, clampedFill) * smoothstep(0.995, 0.90, clampedFill);
      vec3 meniscusGlow = vec3(0.90, 0.68, 1.0) * meniscusBand * (0.85 + uPulse * 0.45);

      vec3 interior = emptyGlass;
      interior = mix(interior, backManaCol, backLiquid * 0.86);
      interior = mix(interior, manaCol, frontLiquid);
      interior += meniscusGlow;

      float fresnel = pow(max(1.0 - z, 0.0001), 2.3);
      interior *= (0.48 + 0.58 * z);
      interior += vec3(0.74, 0.36, 1.0) * fresnel * (0.34 + frontLiquid * 0.38 + uPulse * 0.55);

      vec2 specP = q - vec2(-0.34, 0.36);
      float crescent = exp(-dot(specP * vec2(1.4, 2.2), specP * vec2(1.4, 2.2)) * 5.2) * smoothstep(0.0, 0.45, z);
      vec2 spec2 = q - vec2(0.32, -0.44);
      float bottomBounce = exp(-dot(spec2, spec2) * 8.0) * frontLiquid * 0.30;
      interior += vec3(0.96, 0.92, 1.0) * crescent * 0.58;
      interior += vec3(0.72, 0.34, 1.0) * bottomBounce;

      col += interior * insideMask;
      alpha = max(alpha, insideMask * 0.98);
    }

    // B. Compact amethyst rim aura + spend/renew arcane pulse ring
    float dRim = r - orbR;
    if (dRim > -0.02) {
      float fillPresence = 0.25 + 0.75 * clampedFill;
      float rimGlow = exp(-max(dRim, 0.0) * 16.5) * (0.30 * fillPresence + uPulse * 0.65);
      float ang = atan(p.y, p.x);
      float mist = fbm(vec2(ang * 2.2 - uTime * 0.85, r * 5.2 - uTime * 1.45));
      float mistBand = smoothstep(-0.01, 0.04, dRim) * (1.0 - smoothstep(0.04, 0.28 + uPulse * 0.14, dRim));
      float wisps = pow(max(mist, 0.0001), 1.8) * mistBand * (0.28 * fillPresence + uPulse * 0.85);

      // Brief arcane ring on spend (expanding) or renew (contracting)
      float ring = 0.0;
      if (uPulse > 0.005) {
        float t = 1.0 - uPulse;
        float ringR = uMode > 0.0 ? mix(0.90, orbR, t) : mix(orbR, 0.90, t);
        float runes = 0.72 + 0.28 * sin(ang * 6.0 + uTime * 6.0 * uMode);
        ring = exp(-sq((r - ringR) / 0.042)) * runes * uPulse * 1.15;
      }

      vec3 auraCol = mix(vec3(0.42, 0.12, 0.84), vec3(0.84, 0.48, 1.0), mist);
      vec3 ringCol = uMode > 0.0 ? vec3(0.94, 0.78, 1.0) : vec3(0.78, 0.36, 1.0);
      vec3 outer = vec3(0.62, 0.22, 0.98) * rimGlow + auraCol * wisps + ringCol * ring;
      float edgeFade = 1.0 - smoothstep(0.78, 0.98, r);
      outer *= edgeFade;

      col += outer * (1.0 - insideMask * 0.85);
      float outerLum = max(outer.r, max(outer.g, outer.b));
      alpha = max(alpha, clamp(outerLum * 1.35, 0.0, 0.92) * (1.0 - insideMask * 0.5));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
  }
`;

const DIABLO_MANA_PARTICLES_VERT = /* glsl */ `
  attribute vec4 aSeed; // x: angle, y: phase/jitter, z: speed, w: isBurst (0 ambient, 1 burst)
  uniform float uTime;
  uniform float uFill;
  uniform float uProgress;
  uniform float uMode; // -1.0 = spend, +1.0 = renew
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vShade;
  varying float vBurst;

  void main() {
    float isBurst = aSeed.w;
    vBurst = isBurst;
    vShade = fract(aSeed.x * 11.3 + aSeed.y * 5.7);

    if (isBurst < 0.5) {
      // Continuous Diablo ambient purple motes drifting gently around the mana orb
      float speed = aSeed.z * 0.56;
      float t = fract(aSeed.y + uTime * speed * 0.46);
      float ang = aSeed.x + sin(uTime * 1.5 + aSeed.y * 12.0) * 0.36;
      float baseR = 0.44 + fract(aSeed.x * 7.31) * 0.12;
      vec2 origin = vec2(cos(ang), sin(ang)) * baseR;

      float sway = sin(t * 7.2 + aSeed.y * 22.0) * 0.08;
      float rise = t * 0.32;
      float radialOut = t * 0.11;

      vec2 ndc = vec2(
        origin.x + cos(ang) * radialOut + sway,
        origin.y + sin(ang) * (radialOut * 0.5) + rise
      );

      vAlpha = sin(t * 3.14159265) * mix(0.22, 0.78, clamp(uFill, 0.0, 1.0));
      gl_Position = vec4(ndc, 0.0, 1.0);
      gl_PointSize = (mix(4.0, 7.8, fract(aSeed.x * 13.7)) * (1.0 - t * 0.42)) * uPixelRatio;
    } else {
      // Spend/Renew reactive arcane sparks burst or spiral
      if (uProgress >= 0.995) {
        vAlpha = 0.0;
        gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }
      float t = clamp(uProgress * (0.85 + aSeed.z * 0.45), 0.0, 1.0);
      float ang = aSeed.x;
      vec2 ndc;
      if (uMode < 0.0) {
        float startR = 0.40 + aSeed.y * 0.12;
        float r = startR + pow(t, 0.68) * (0.42 + aSeed.y * 0.22);
        float swirl = ang + t * (aSeed.y - 0.5) * 1.6;
        ndc = vec2(cos(swirl) * r, sin(swirl) * r + t * 0.22);
      } else {
        float startR = 0.80 + aSeed.y * 0.18;
        float r = mix(startR, 0.24, pow(t, 0.78));
        float swirl = ang + t * (2.6 + aSeed.y * 1.5);
        ndc = vec2(cos(swirl) * r, sin(swirl) * r);
      }
      vAlpha = sin(t * 3.14159265) * 0.95;
      gl_Position = vec4(ndc, 0.0, 1.0);
      gl_PointSize = (mix(6.5, 13.0, aSeed.y) * (1.0 - t * 0.42)) * uPixelRatio;
    }
  }
`;

const DIABLO_MANA_PARTICLES_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vShade;
  varying float vBurst;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 24.0);
    float halo = exp(-d * d * 7.0);
    float star = vBurst > 0.5
      ? (exp(-abs(uv.x) * 14.0 - abs(uv.y) * 5.0) + exp(-abs(uv.y) * 14.0 - abs(uv.x) * 5.0)) * 0.65
      : 0.0;

    vec3 col = mix(vec3(0.58, 0.18, 0.98), vec3(0.90, 0.58, 1.0), vShade);
    col = mix(col, vec3(0.98, 0.92, 1.0), clamp(core * 0.82 + star * 0.5, 0.0, 1.0));

    vec3 premult = clamp(col * (halo * 0.92 + core * 0.88 + star * 0.75) * vAlpha, 0.0, 1.0);
    float alpha = clamp((halo * 0.86 + core * 0.48 + star * 0.42) * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(premult, alpha);
  }
`;

export interface ManaParticlesVfxProps {
  mana: number;
  maxMana?: number;
  isDefeated?: boolean;
}

export const ManaParticlesVfx: React.FC<ManaParticlesVfxProps> = ({
  mana,
  maxMana = 12,
  isDefeated = false
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevManaRef = useRef<number>(mana);
  const computeFill = (mp: number, defeated: boolean) => {
    if (defeated || mp <= 0) return 0.0;
    return Math.max(0.08, Math.min(1.0, mp / maxMana));
  };
  const fillRef = useRef({ value: computeFill(mana, isDefeated) });
  const sloshRef = useRef({ value: 0 });
  const animRef = useRef({ progress: 1, pulse: 0, mode: 1 });

  useEffect(() => {
    const targetFill = computeFill(mana, isDefeated);
    const prev = prevManaRef.current;
    const delta = mana - prev;
    prevManaRef.current = mana;

    gsap.to(fillRef.current, {
      value: targetFill,
      duration: 0.58,
      ease: 'power2.out'
    });

    if (delta !== 0) {
      const kick = Math.max(-1, Math.min(1, delta / 4)) * -1.0;
      gsap.killTweensOf(sloshRef.current);
      gsap.fromTo(
        sloshRef.current,
        { value: kick },
        { value: 0, duration: 1.35, ease: 'elastic.out(1.2, 0.28)' }
      );

      animRef.current.mode = delta > 0 ? 1.0 : -1.0;
      gsap.killTweensOf(animRef.current);
      gsap.fromTo(
        animRef.current,
        { progress: 0.0, pulse: 1.0 },
        { progress: 1.0, pulse: 0.0, duration: 0.88, ease: 'power2.out' }
      );
    }
  }, [mana, maxMana, isDefeated]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance'
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    if (!gl || gl.isContextLost()) {
      renderer.dispose();
      return;
    }

    const softwareGl = isSoftwareRenderer(gl);
    const S = 124;
    const dpr = softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(S, S, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const domEl = renderer.domElement;
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.style.display = 'block';
    mount.innerHTML = '';
    mount.appendChild(domEl);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 1;

    const orbUniforms = {
      uTime: { value: 0 },
      uFill: { value: fillRef.current.value },
      uSlosh: { value: sloshRef.current.value },
      uPulse: { value: animRef.current.pulse },
      uMode: { value: animRef.current.mode }
    };
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const orbMat = new THREE.ShaderMaterial({
      uniforms: orbUniforms,
      vertexShader: FULLSCREEN_QUAD_VERT,
      fragmentShader: DIABLO_MANA_ORB_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending
    });
    const orbMesh = new THREE.Mesh(quadGeo, orbMat);
    orbMesh.frustumCulled = false;
    scene.add(orbMesh);

    const AMBIENT_COUNT = 26;
    const BURST_COUNT = 32;
    const TOTAL = AMBIENT_COUNT + BURST_COUNT;
    const positions = new Float32Array(TOTAL * 3);
    const seeds = new Float32Array(TOTAL * 4);
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      seeds[i * 4] = Math.random() * Math.PI * 2;
      seeds[i * 4 + 1] = Math.random();
      seeds[i * 4 + 2] = 0.55 + Math.random() * 0.85;
      seeds[i * 4 + 3] = 0.0; // ambient mote
    }
    for (let i = 0; i < BURST_COUNT; i++) {
      const idx = AMBIENT_COUNT + i;
      seeds[idx * 4] = (i / BURST_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      seeds[idx * 4 + 1] = Math.random();
      seeds[idx * 4 + 2] = 0.55 + Math.random() * 0.8;
      seeds[idx * 4 + 3] = 1.0; // spend/renew burst spark
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

    const pUniforms = {
      uTime: { value: 0 },
      uFill: { value: fillRef.current.value },
      uProgress: { value: 1 },
      uMode: { value: 1 },
      uPixelRatio: { value: dpr }
    };
    const pMat = new THREE.ShaderMaterial({
      uniforms: pUniforms,
      vertexShader: DIABLO_MANA_PARTICLES_VERT,
      fragmentShader: DIABLO_MANA_PARTICLES_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor
    });
    const pPoints = new THREE.Points(pGeo, pMat);
    pPoints.frustumCulled = false;
    scene.add(pPoints);

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    const startMs = performance.now();
    const timeScale = getMotionTimeScale();

    const tick = () => {
      if (disposed || !renderer) return;
      const elapsed = ((performance.now() - startMs) / 1000) * timeScale;
      const a = animRef.current;

      orbUniforms.uTime.value = elapsed;
      orbUniforms.uFill.value = fillRef.current.value;
      orbUniforms.uSlosh.value = sloshRef.current.value;
      orbUniforms.uPulse.value = a.pulse;
      orbUniforms.uMode.value = a.mode;

      pUniforms.uTime.value = elapsed;
      pUniforms.uFill.value = fillRef.current.value;
      pUniforms.uProgress.value = a.progress;
      pUniforms.uMode.value = a.mode;

      renderer.render(scene, camera);

      if (softwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          timerId = id;
        });
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      quadGeo.dispose();
      orbMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer?.dispose();
      if (domEl.parentNode === mount) mount.removeChild(domEl);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-duel-vfx="true"
      className="lor-mana-vfx-wrap"
      aria-hidden="true"
    />
  );
};

/* ============================================================================
 * 3. UNIFIED RESOURCE WING WEBGL GLSL SHADER + GPU PARTICLES
 *    100% Real Three.js GLSL Domain-Warped FBM Shaders across all 4 cells
 *    in ONE single WebGL context per player (bottom strictly anchored at 0px!):
 *      - Col 0 (0.00..0.25) CT:         Volumetric Purple Arcane Magic Plasma & Vortex
 *      - Col 1 (0.25..0.50) PRIMORDIAL: Volumetric Blackbody Molten Flames (no box clip!)
 *      - Col 2 (0.50..0.75) RUNAS:      Volumetric Abyssal Dark-Magic Shadow Flames
 *      - Col 3 (0.75..1.00) SANIDADE:   Volumetric Lovecraftian Eldritch Green Miasma
 * ============================================================================ */

const WING_MAGIC_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uCt;         // raw CT value (neg = light pink-violet, pos = deep royal purple)
  uniform float uPrim;       // 0..1 intensity
  uniform float uRunes;      // 0..1 intensity
  uniform float uSanity;     // 0..1 madness intensity ((100 - sanity) / 100)
  uniform vec4 uPulse;       // brief GSAP flare on change for (ct, prim, runes, sanity)

  varying vec2 vUv;

  float sq(float x) {
    return x * x;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.54;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.04 + vec2(1.9, 6.7);
      a *= 0.5;
    }
    return v;
  }

  // Smooth horizontal confinement strictly inside a single 25% column (no harsh seams!)
  float colEnvelope(float lx) {
    return smoothstep(0.0, 0.16, lx) * smoothstep(1.0, 0.84, lx);
  }

  void main() {
    vec2 uv = vUv; // y = 0 at bottom gold rail, y = 0.72 at top gold rail, y = 1.0 is +18px soft headroom
    float colIdx = floor(uv.x * 4.0);
    float lx = fract(uv.x * 4.0);
    float ly = uv.y;
    float hEnv = colEnvelope(lx);
    float topFade = smoothstep(1.0, 0.68, ly);
    float botSoft = smoothstep(0.0, 0.04, ly);

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // ---------------------------------------------------------
    // COL 0: CT -> MAGIA ROXA (Domain-Warped Arcane Violet Plasma)
    // ---------------------------------------------------------
    if (colIdx < 0.5 && (abs(uCt) > 0.01 || uPulse.x > 0.01)) {
      float strength = clamp(0.45 + abs(uCt) * 0.16, 0.0, 1.0) + uPulse.x * 0.45;
      vec2 q = vec2((lx - 0.5) * 2.2, (ly - 0.34) * 2.0);
      float rad = length(q);
      float ang = atan(q.y, q.x);

      float n1 = fbm(vec2(q.x * 2.6 + uTime * 0.55, q.y * 2.8 - uTime * 1.15));
      float swirl = fbm(vec2(ang * 2.2 - uTime * 1.5, rad * 4.2 - uTime * 1.8) + n1 * 1.15);

      float aura = smoothstep(1.15, 0.15, rad) * hEnv * topFade;
      float plasma = pow(max(swirl, 0.0001), 1.5) * aura * (1.2 + uPulse.x * 0.75);

      float ringD = abs(rad - (0.54 + 0.08 * sin(ang * 3.0 + uTime * 2.4)));
      float filament = exp(-sq(ringD / 0.11)) * (0.55 + 0.45 * n1) * hEnv * topFade * 0.82;

      // Keep the center digit effortlessly readable while letting purple energy blaze around the rim & top
      float textPocket = 1.0 - 0.52 * exp(-sq((lx - 0.5) / 0.28) - sq((ly - 0.30) / 0.22));

      vec3 deepViolet = uCt < 0.0 ? vec3(0.62, 0.14, 0.54) : vec3(0.38, 0.05, 0.68);
      vec3 brightArcane = uCt < 0.0 ? vec3(0.96, 0.46, 0.82) : vec3(0.72, 0.26, 0.98);
      vec3 coreViolet = vec3(0.92, 0.70, 1.0);

      vec3 c = mix(deepViolet, brightArcane, smoothstep(0.12, 0.64, plasma + filament));
      c = mix(c, coreViolet, smoothstep(0.74, 1.24, plasma + filament));
      c *= clamp((plasma + filament) * strength * textPocket, 0.0, 1.15);

      col += c;
      alpha = max(alpha, clamp(max(c.r, max(c.g, c.b)) * 1.15, 0.0, 0.88));
    }

    // ---------------------------------------------------------
    // COL 1: PRIMORDIAL -> CHAMAS VOLUMÉTRICAS (GLSL Blackbody Fire)
    // ---------------------------------------------------------
    if (colIdx > 0.5 && colIdx < 1.5 && (uPrim > 0.01 || uPulse.y > 0.01)) {
      float strength = clamp(0.46 + uPrim * 0.54, 0.0, 1.02) + uPulse.y * 0.35;
      vec2 p = vec2((lx - 0.5) * 2.0, ly);
      vec2 flow = vec2(p.x * 3.2, p.y * 2.6 - uTime * 2.75);
      float n1 = fbm(flow + vec2(0.0, -uTime * 0.9));
      float n2 = fbm(flow * 1.65 + vec2((n1 - 0.5) * 2.3, -uTime * 1.5));

      float centerPeak = 1.0 - sq(p.x * 0.92);
      float maxHeight = mix(0.48, 0.84, clamp(strength, 0.0, 1.0)) * clamp(centerPeak + 0.30, 0.0, 1.15);
      float flameShape = (1.0 - smoothstep(0.0, maxHeight, ly - (n2 - 0.42) * 0.52)) * hEnv * topFade * botSoft;
      float fire = clamp(flameShape * (1.05 + n2 * 1.25) * strength, 0.0, 1.65);

      // Soft darker readability pocket strictly behind the number/label so white text NEVER washes out!
      float textPocket = 1.0 - 0.60 * exp(-sq((lx - 0.5) / 0.30) - sq((ly - 0.32) / 0.24));

      // Rich crimson -> blazing orange -> warm amber (no blinding white wash behind the white digit)
      vec3 deepEmber = vec3(0.48, 0.03, 0.01);
      vec3 crimsonFlame = vec3(0.86, 0.14, 0.02);
      vec3 moltenOrange = vec3(1.0, 0.44, 0.05);
      vec3 warmAmber = vec3(1.0, 0.72, 0.18);

      vec3 c = mix(deepEmber, crimsonFlame, smoothstep(0.05, 0.34, fire));
      c = mix(c, moltenOrange, smoothstep(0.34, 0.82, fire));
      c = mix(c, warmAmber, smoothstep(0.88, 1.48, fire + (1.0 - textPocket) * -0.45));
      c *= clamp(fire * 0.88 * textPocket, 0.0, 1.05);

      col += c;
      alpha = max(alpha, clamp(max(c.r, max(c.g, c.b)) * 1.12, 0.0, 0.90));
    }

    // ---------------------------------------------------------
    // COL 2: RUNAS -> MAGIA NEGRA (GLSL Abyssal Void Smoke + Shadow Rim)
    // ---------------------------------------------------------
    if (colIdx > 1.5 && colIdx < 2.5 && (uRunes > 0.01 || uPulse.z > 0.01)) {
      float strength = clamp(0.50 + uRunes * 0.54, 0.0, 1.05) + uPulse.z * 0.4;
      vec2 p = vec2((lx - 0.5) * 2.0, ly);
      vec2 flow = vec2(p.x * 2.8, p.y * 2.4 - uTime * 1.45);
      float n1 = fbm(flow);
      float n2 = fbm(flow * 1.7 + vec2((n1 - 0.5) * 2.5, -uTime * 0.9));

      float plume = (1.0 - smoothstep(0.05, 0.86, ly - (n2 - 0.44) * 0.55)) * hEnv * topFade * botSoft;
      float density = clamp(plume * (0.95 + n2 * 1.1) * strength, 0.0, 1.5);

      // Shadow-flame edge luminescence: dark abyssal core with eerie cold-indigo & silver-ash eclipse rim!
      float rimEdge = exp(-sq((density - 0.46) / 0.16)) * (0.65 + 0.35 * n1);
      float darkCore = smoothstep(0.38, 0.95, density);

      vec3 voidBlack = vec3(0.03, 0.01, 0.06);
      vec3 abyssViolet = vec3(0.38, 0.16, 0.68);
      vec3 coldSilver = vec3(0.76, 0.80, 0.92);

      vec3 c = mix(abyssViolet * 0.55, voidBlack, darkCore);
      c += mix(abyssViolet, coldSilver, smoothstep(0.45, 0.85, n1)) * rimEdge * (1.15 + uPulse.z * 0.65);

      float outA = clamp((darkCore * 0.72 + rimEdge * 0.92) * hEnv * topFade * strength, 0.0, 0.92);
      col += c * outA;
      alpha = max(alpha, outA);
    }

    // ---------------------------------------------------------
    // COL 3: SANIDADE -> MAGIA VERDE LOVECRAFTIANA (GLSL Eldritch Miasma & Abyssal Tendrils)
    // ---------------------------------------------------------
    if (colIdx > 2.5 && (uSanity > 0.01 || uPulse.w > 0.01)) {
      float madness = clamp(uSanity, 0.0, 1.0);
      float strength = clamp(0.36 + madness * 0.74, 0.0, 1.1) + uPulse.w * 0.35;
      vec2 p = vec2((lx - 0.5) * 2.1, ly);

      // Organic domain-warped eldritch tendrils sculpted in fluid noise (NOT thin lines!)
      float warp = fbm(vec2(p.x * 2.5 + sin(uTime * 0.9) * 0.4, p.y * 2.2 - uTime * 1.05));
      float tendrilWave = sin((p.x * 7.5 + (warp - 0.5) * 5.2) + sin(ly * 5.0 - uTime * 2.4) * 1.35);
      float tendrils = pow(max(0.5 + 0.5 * tendrilWave, 0.0001), 3.2);

      float miasma = fbm(vec2(p.x * 3.1 + (warp - 0.5) * 1.9, p.y * 2.6 - uTime * 1.35));
      float heightMask = (1.0 - smoothstep(0.06, mix(0.48, 0.88, madness), ly - (miasma - 0.44) * 0.48));
      float eldritch = (tendrils * 0.72 + pow(max(miasma, 0.0001), 1.4) * 0.85) * heightMask * hEnv * topFade * botSoft;

      // Subtle eerie cosmic pulse wave
      float pulseWave = 0.84 + 0.16 * sin(uTime * (2.2 + madness * 2.0) - ly * 4.0);
      eldritch *= strength * pulseWave * 1.25;

      vec3 abyssalTeal = vec3(0.02, 0.26, 0.18);
      vec3 eldritchGreen = vec3(0.10, 0.86, 0.46);
      vec3 spectralMint = vec3(0.68, 1.0, 0.78);

      vec3 c = mix(abyssalTeal, eldritchGreen, smoothstep(0.06, 0.48, eldritch));
      c = mix(c, spectralMint, smoothstep(0.58, 1.15, eldritch + tendrils * 0.25));
      c *= clamp(eldritch, 0.0, 1.22);

      col += c;
      alpha = max(alpha, clamp(max(c.r, max(c.g, c.b)) * 1.22, 0.0, 0.92));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(alpha, 0.0, 0.95));
  }
`;

const WING_SPARKS_VERT = /* glsl */ `
  attribute vec4 aSeed; // x: colIndex(0..3), y: localX(0..1), z: phase(0..1), w: speed
  uniform float uTime;
  uniform vec4 uActive; // (ctActive, primActive, runesActive, sanityActive)
  uniform float uCtSign;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float col = aSeed.x;
    float activeAmt =
      col < 0.5 ? uActive.x :
      col < 1.5 ? uActive.y :
      col < 2.5 ? uActive.z : uActive.w;

    if (activeAmt <= 0.01) {
      vAlpha = 0.0;
      vColor = vec3(0.0);
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }

    float t = fract(aSeed.z + uTime * aSeed.w * 0.46);
    float lx = 0.14 + aSeed.y * 0.72 + sin(t * 7.5 + aSeed.z * 24.0) * 0.09;
    float gx = (col + clamp(lx, 0.06, 0.94)) * 0.25;
    float gy = t * (0.58 + activeAmt * 0.36);

    vec2 ndc = vec2(gx * 2.0 - 1.0, gy * 2.0 - 1.0);
    vAlpha = sin(t * 3.14159265) * clamp(0.45 + activeAmt * 0.55, 0.0, 1.0);

    if (col < 0.5) {
      vColor = uCtSign < 0.0 ? vec3(1.0, 0.62, 0.88) : vec3(0.78, 0.38, 1.0);
    } else if (col < 1.5) {
      vColor = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.88, 0.45), 1.0 - t);
    } else if (col < 2.5) {
      vColor = mix(vec3(0.56, 0.36, 0.88), vec3(0.84, 0.88, 0.96), fract(aSeed.y * 7.0));
    } else {
      vColor = mix(vec3(0.18, 0.92, 0.52), vec3(0.76, 1.0, 0.84), 1.0 - t * 0.6);
    }

    gl_Position = vec4(ndc, 0.0, 1.0);
    gl_PointSize = (mix(4.0, 7.6, fract(aSeed.y * 13.3)) * (1.0 - t * 0.45)) * uPixelRatio;
  }
`;

const WING_SPARKS_FRAG = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 24.0);
    float halo = exp(-d * d * 7.0);
    vec3 col = mix(vColor, vec3(1.0), core * 0.65);
    vec3 premult = clamp(col * (halo * 0.95 + core * 0.85) * vAlpha, 0.0, 1.0);
    float alpha = clamp((halo * 0.88 + core * 0.45) * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(premult, alpha);
  }
`;

export interface ResourceWingWebGLVfxProps {
  ct: number;
  prim: number;
  runes: number;
  sanity: number;
}

export const ResourceWingWebGLVfx: React.FC<ResourceWingWebGLVfxProps> = ({
  ct,
  prim,
  runes,
  sanity
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevRef = useRef({ ct, prim, runes, sanity });
  const valsRef = useRef({
    ct,
    prim: Math.min(1, prim / 5),
    runes: Math.min(1, runes / 5),
    sanity: Math.max(0, Math.min(1, (100 - sanity) / 100)),
    pulseX: 0,
    pulseY: 0,
    pulseZ: 0,
    pulseW: 0
  });
  const wakeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const p = prevRef.current;
    const v = valsRef.current;

    if (ct !== p.ct) {
      gsap.fromTo(v, { pulseX: 1 }, { pulseX: 0, duration: 0.6, ease: 'power2.out' });
    }
    if (prim !== p.prim) {
      gsap.fromTo(v, { pulseY: 1 }, { pulseY: 0, duration: 0.6, ease: 'power2.out' });
    }
    if (runes !== p.runes) {
      gsap.fromTo(v, { pulseZ: 1 }, { pulseZ: 0, duration: 0.6, ease: 'power2.out' });
    }
    if (sanity !== p.sanity) {
      gsap.fromTo(v, { pulseW: 1 }, { pulseW: 0, duration: 0.6, ease: 'power2.out' });
    }
    prevRef.current = { ct, prim, runes, sanity };

    gsap.to(v, {
      ct,
      prim: prim > 0 ? Math.min(1, 0.35 + prim * 0.14) : 0,
      runes: runes > 0 ? Math.min(1, 0.35 + runes * 0.14) : 0,
      sanity: sanity < 100 ? Math.max(0.18, Math.min(1, (100 - sanity) / 100)) : 0,
      duration: 0.42,
      ease: 'power2.out'
    });

    if (ct !== 0 || prim > 0 || runes > 0 || sanity < 100) {
      wakeRef.current?.();
    }
  }, [ct, prim, runes, sanity]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        premultipliedAlpha: true,
        powerPreference: 'high-performance'
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    if (!gl || gl.isContextLost()) {
      renderer.dispose();
      return;
    }

    const softwareGl = isSoftwareRenderer(gl);
    const dpr = softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const domEl = renderer.domElement;
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.style.display = 'block';
    mount.innerHTML = '';
    mount.appendChild(domEl);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 1;

    const magicUniforms = {
      uTime: { value: 0 },
      uCt: { value: valsRef.current.ct },
      uPrim: { value: valsRef.current.prim },
      uRunes: { value: valsRef.current.runes },
      uSanity: { value: valsRef.current.sanity },
      uPulse: { value: new THREE.Vector4(0, 0, 0, 0) }
    };

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const magicMat = new THREE.ShaderMaterial({
      uniforms: magicUniforms,
      vertexShader: FULLSCREEN_QUAD_VERT,
      fragmentShader: WING_MAGIC_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending
    });
    const quadMesh = new THREE.Mesh(quadGeo, magicMat);
    quadMesh.frustumCulled = false;
    scene.add(quadMesh);

    // 64 GPU particles (16 per stat column)
    const COUNT = 64;
    const positions = new Float32Array(COUNT * 3);
    const seeds = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      seeds[i * 4] = Math.floor(i / 16); // column 0..3
      seeds[i * 4 + 1] = Math.random();
      seeds[i * 4 + 2] = Math.random();
      seeds[i * 4 + 3] = 0.55 + Math.random() * 0.85;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

    const pUniforms = {
      uTime: { value: 0 },
      uActive: { value: new THREE.Vector4(0, 0, 0, 0) },
      uCtSign: { value: 0 },
      uPixelRatio: { value: dpr }
    };
    const pMat = new THREE.ShaderMaterial({
      uniforms: pUniforms,
      vertexShader: WING_SPARKS_VERT,
      fragmentShader: WING_SPARKS_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor
    });
    const pPoints = new THREE.Points(pGeo, pMat);
    pPoints.frustumCulled = false;
    scene.add(pPoints);

    const updateSize = () => {
      if (!renderer || !mount) return;
      const w = Math.max(120, mount.clientWidth);
      const h = Math.max(48, mount.clientHeight);
      renderer.setSize(w, h, false);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(mount);

    let rafId = 0;
    let timerId = 0;
    let running = false;
    let disposed = false;
    const startMs = performance.now();
    const timeScale = getMotionTimeScale();

    const hasAnyActive = () => {
      const v = valsRef.current;
      return (
        Math.abs(v.ct) > 0.01 ||
        v.prim > 0.01 ||
        v.runes > 0.01 ||
        v.sanity > 0.01 ||
        v.pulseX > 0.01 ||
        v.pulseY > 0.01 ||
        v.pulseZ > 0.01 ||
        v.pulseW > 0.01
      );
    };

    const tick = () => {
      if (disposed || !renderer) return;
      const elapsed = ((performance.now() - startMs) / 1000) * timeScale;
      const v = valsRef.current;

      magicUniforms.uTime.value = elapsed;
      magicUniforms.uCt.value = v.ct;
      magicUniforms.uPrim.value = v.prim;
      magicUniforms.uRunes.value = v.runes;
      magicUniforms.uSanity.value = v.sanity;
      magicUniforms.uPulse.value.set(v.pulseX, v.pulseY, v.pulseZ, v.pulseW);

      pUniforms.uTime.value = elapsed;
      pUniforms.uActive.value.set(
        Math.abs(v.ct) > 0.01 ? Math.min(1, 0.4 + Math.abs(v.ct) * 0.16) : 0,
        v.prim,
        v.runes,
        v.sanity
      );
      pUniforms.uCtSign.value = v.ct < 0 ? -1 : 1;

      renderer.render(scene, camera);

      if (hasAnyActive()) {
        if (softwareGl) {
          scheduleAfterDraw(renderer, tick, (id) => {
            timerId = id;
          });
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
      } else {
        renderer.clear();
        running = false;
      }
    };

    const wake = () => {
      if (disposed || running) return;
      running = true;
      tick();
    };
    wakeRef.current = wake;
    if (hasAnyActive()) wake();

    return () => {
      disposed = true;
      running = false;
      wakeRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      ro.disconnect();
      quadGeo.dispose();
      magicMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer?.dispose();
      if (domEl.parentNode === mount) mount.removeChild(domEl);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-duel-vfx="true"
      className="lor-wing-vfx-wrap"
      aria-hidden="true"
    />
  );
};

/* ============================================================================
 * 4. STAGE WEBGL CINEMATIC SHADER + REAL 3D SHATTERING GLASS/CRYSTAL EXPLOSION
 *    - DEFEAT: Bold razor-bright procedural Voronoi + radial glass spiderweb
 *      fractures exploding across the ENTIRE viewport + 90 high-contrast 3D
 *      reflective jagged glass shards (custom GLSL mirror/fresnel shard shader!)
 *      blasting outward & tumbling across the foreground with specular flashes!
 *    - ZERO PNGs anywhere!
 * ============================================================================ */

const STAGE_FX_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDamage;
  uniform float uHeal;
  uniform float uAura;
  uniform float uDefeat;
  uniform float uDefeatAge;
  uniform float uVictory;
  uniform float uAspect;

  varying vec2 vUv;

  float sq(float x) {
    return x * x;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.05 + vec2(3.1, 7.4);
      a *= 0.5;
    }
    return v;
  }

  // True 2D Voronoi edge distance for bold crystalline shattered glass fissures
  float voronoiCrackEdge(vec2 x) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    vec2 mg = vec2(0.0);
    vec2 mr = vec2(0.0);
    float md = 8.0;

    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md) {
          md = d;
          mr = r;
          mg = g;
        }
      }
    }

    float edgeDist = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = mg + vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        vec2 r = g + o - f;
        vec2 diff = r - mr;
        if (dot(diff, diff) > 0.0001) {
          edgeDist = min(edgeDist, dot(0.5 * (mr + r), normalize(diff)));
        }
      }
    }
    return edgeDist;
  }

  void main() {
    vec2 p = vUv - 0.5;
    p.x *= uAspect;
    float r = length(p);
    float ang = atan(p.y, p.x);

    vec3 col = vec3(0.0);
    float alpha = 0.0;

    // 1. DAMAGE: Crisp Crimson Slash + Shockwave Ring
    if (uDamage > 0.001) {
      float t = 1.0 - uDamage;
      float ringR = 0.05 + t * 0.90;
      float wave = exp(-sq((r - ringR) / 0.068)) * uDamage;
      float slashDist = abs(p.x * 0.64 - p.y * 0.77);
      float slashNoise = (vnoise(vec2(r * 10.0, uTime * 9.0)) - 0.5) * 0.045;
      float slashCore = exp(-sq((slashDist + slashNoise) / (0.020 * uDamage + 0.006)))
                      * smoothstep(0.95, 0.0, r) * pow(max(uDamage, 0.0001), 1.15);
      float slashGlow = exp(-sq((slashDist + slashNoise) / 0.10))
                      * smoothstep(0.95, 0.0, r) * uDamage;
      float edgeHit = smoothstep(0.32, 0.98, r) * uDamage * 0.56;

      col += vec3(1.0, 0.14, 0.14) * wave * 1.15;
      col += vec3(0.95, 0.18, 0.12) * slashGlow * 0.85;
      col += vec3(1.0, 0.92, 0.80) * slashCore * 1.4;
      col += vec3(0.85, 0.06, 0.08) * edgeHit;
      alpha = max(alpha, clamp(wave * 0.75 + slashCore * 0.92 + slashGlow * 0.52 + edgeHit * 0.55, 0.0, 0.92));
    }

    // 2. HEAL: Refined Golden-Celestial Caustics Wave
    if (uHeal > 0.001) {
      float t = 1.0 - uHeal;
      float waveY = smoothstep(0.36, 0.0, abs(vUv.y - t * 1.12));
      float caustics = pow(max(fbm(vec2(vUv.x * 6.5, vUv.y * 3.8 - uTime * 2.8)), 0.0001), 1.5);
      float pillars = (0.45 + 0.55 * sin(vUv.x * 18.0 + caustics * 5.0)) * waveY * uHeal;
      vec3 healCol = mix(vec3(0.96, 0.74, 0.22), vec3(1.0, 0.97, 0.82), caustics) * (pillars * 1.1 + waveY * uHeal * 0.68);
      col += healCol;
      alpha = max(alpha, clamp((pillars * 0.72 + waveY * 0.48) * uHeal, 0.0, 0.84));
    }

    // 3. AURA TRIGGER: Expanding Arcane Gold-Violet Runic Ring
    if (uAura > 0.001) {
      float t = 1.0 - uAura;
      float ringR = 0.05 + t * 0.86;
      float spokes = 0.65 + 0.35 * sin(ang * 12.0 + uTime * 5.0);
      float ring = exp(-sq((r - ringR) / 0.052)) * spokes * uAura;
      vec3 auraCol = mix(vec3(0.98, 0.78, 0.30), vec3(0.76, 0.42, 1.0), 0.35 + 0.35 * sin(ang * 4.0));
      col += auraCol * ring * 1.35;
      alpha = max(alpha, clamp(ring * 0.88, 0.0, 0.92));
    }

    // 4. DEFEAT: BOLD PROCEDURAL SPIDERWEB GLASS FRACTURE & SHATTER IMPACT (ZERO PNG!)
    if (uDefeat > 0.001) {
      // Explosive crack propagation from impact center (0.0s -> 0.22s)
      float expand = smoothstep(0.0, 0.22, uDefeatAge);
      float crackFront = expand * 1.65;
      float insideFracture = 1.0 - smoothstep(crackFront - 0.16, crackFront + 0.02, r);

      // Bold Voronoi glass-shard fractures + jagged radial spiderweb cracks
      vec2 shatterUv = p * 4.2 + vec2(sin(ang * 5.0) * 0.10, cos(ang * 4.0) * 0.10);
      float vEdge = voronoiCrackEdge(shatterUv);
      float vEdgeFine = voronoiCrackEdge(p * 8.6 + 2.1);

      float rayAng = ang + (vnoise(vec2(ang * 3.5, r * 5.5)) - 0.5) * 0.26;
      float radialLines = abs(sin(rayAng * 6.5));
      float radialCrack = (1.0 - smoothstep(0.0, 0.068 / (0.28 + r * 1.15), radialLines)) * smoothstep(1.3, 0.01, r);

      // Concentric glass fracture rings around impact epicenter
      float ringCrack = (1.0 - smoothstep(0.0, 0.032, abs(fract(r * 3.8 + vEdge * 0.35) - 0.5))) * smoothstep(0.95, 0.08, r) * 0.65;

      // Wide crisp glowing fracture edges + blinding white glass-cut core
      float mainCrack = 1.0 - smoothstep(0.0, 0.055, vEdge);
      float mainCore = 1.0 - smoothstep(0.0, 0.022, vEdge);
      float fineCrack = (1.0 - smoothstep(0.0, 0.036, vEdgeFine)) * 0.72;
      float crackGlow = clamp((mainCrack + fineCrack * 0.75 + radialCrack * 0.95 + ringCrack) * insideFracture, 0.0, 1.35);
      float crackCore = clamp((mainCore + radialCrack * 0.65) * insideFracture, 0.0, 1.0);

      // Explosive shatter flash & pressure wave right at impact
      float impactFlash = exp(-uDefeatAge * 5.2) * exp(-r * r * 2.4);
      float shockR = uDefeatAge * 2.4;
      float shockRing = exp(-sq((r - shockR) / 0.07)) * exp(-uDefeatAge * 2.8);

      // Keep crisp shattered-glass fissures visible around viewport frame after center blasts open
      float frameMask = mix(1.0, 0.42 + 0.58 * smoothstep(0.18, 0.56, r), smoothstep(0.32, 1.05, uDefeatAge));
      float glint = 0.80 + 0.20 * sin(uTime * 3.2 + ang * 4.0);

      vec3 crimsonEdge = vec3(1.0, 0.18, 0.22);
      vec3 glassWhite = vec3(1.0, 0.96, 0.94);
      vec3 fractureCol = crimsonEdge * crackGlow * frameMask * glint * 1.15;
      fractureCol += glassWhite * crackCore * frameMask * 1.25;
      fractureCol += vec3(1.0, 0.90, 0.86) * (impactFlash * 1.55 + shockRing * 1.15);

      col += fractureCol * uDefeat;
      alpha = max(
        alpha,
        clamp((crackGlow * frameMask * 0.90 + impactFlash * 0.95 + shockRing * 0.82) * uDefeat, 0.0, 0.96)
      );
    }

    // 5. VICTORY: Rotating Volumetric Golden Sunburst God-Rays
    if (uVictory > 0.001) {
      float ray1 = 0.5 + 0.5 * sin(ang * 9.0 + uTime * 0.6);
      float ray2 = 0.5 + 0.5 * sin(ang * 15.0 - uTime * 0.42);
      float rays = sq(ray1 * 0.6 + ray2 * 0.4) * smoothstep(1.12, 0.04, r);
      float halo = exp(-r * r * 3.8) * (0.7 + 0.2 * sin(uTime * 2.2));
      vec3 goldCol = mix(vec3(0.96, 0.72, 0.22), vec3(1.0, 0.96, 0.74), halo);
      col += goldCol * (rays * 0.92 + halo * 0.65) * uVictory;
      alpha = max(alpha, clamp((rays * 0.65 + halo * 0.52) * uVictory, 0.0, 0.86));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(alpha, 0.0, 0.96));
  }
`;

// Custom high-contrast GLSL reflective glass/crystal shader for 3D InstancedMesh shards!
// Guarantees EVERY tumbling 3D shard gleams with icy-silver mirror reflections & bright ruby/gold edges
// against dark backgrounds (never invisible dark-on-dark!).
const SHARD_3D_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SHARD_3D_FRAG = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uEdgeColor;
  uniform vec3 uSpecColor;
  uniform float uOpacity;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalView);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(vViewDir);

    // Dual virtual studio lights for sharp mirror-glass flash as each shard spins in 3D
    vec3 L1 = normalize(vec3(0.55, 0.72, 0.85));
    vec3 L2 = normalize(vec3(-0.68, -0.35, 0.75));
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);

    float diff = max(dot(N, L1), 0.0) * 0.72 + max(dot(N, L2), 0.0) * 0.45;
    float spec1 = pow(max(dot(N, H1), 0.0), 18.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 12.0);
    float fresnel = pow(max(1.0 - abs(dot(N, V)), 0.0001), 1.85);

    // Highlight broken shard silhouette bevels brightly so every shard reads like shattered glass
    float edgeHighlight = smoothstep(0.18, 0.42, length(vLocalPos.xy));

    vec3 col = uBaseColor * (0.48 + diff * 0.95);
    col += uEdgeColor * (fresnel * 1.15 + edgeHighlight * 0.65);
    col += uSpecColor * (spec1 * 1.65 + spec2 * 0.95);

    float outAlpha = clamp(uOpacity * (0.82 + fresnel * 0.18 + spec1 * 0.18), 0.0, 0.98);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0) * outAlpha, outAlpha);
  }
`;

// Razor-sharp asymmetrical broken glass shard polygon
function createShatteredGlassShardGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.36, -0.22);
  shape.lineTo(0.48, -0.05);
  shape.lineTo(0.16, 0.56);
  shape.lineTo(-0.30, 0.24);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 1
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

const _dummyObj = new THREE.Object3D();

interface ShardBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  sx: number;
  sy: number;
  sz: number;
  delay: number;
  suspended: boolean;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
}

interface StageVfxState {
  uDamage: number;
  uHeal: number;
  uAura: number;
  uDefeat: number;
  uDefeatAge: number;
  uVictory: number;
  defeatedActive: boolean;
  victoryActive: boolean;
  shatterMode: 'none' | 'damage' | 'defeat' | 'victory';
  shatterElapsed: number;
}

export interface StageWebGLVfxProps {
  flashKind: 'damage' | 'heal' | null;
  impactKey: string;
  auraPulseKey: number;
  isDefeated: boolean;
  isGameWinner: boolean;
}

export const StageWebGLVfx: React.FC<StageWebGLVfxProps> = ({
  flashKind,
  impactKey,
  auraPulseKey,
  isDefeated,
  isGameWinner
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<StageVfxState>({
    uDamage: 0,
    uHeal: 0,
    uAura: 0,
    uDefeat: isDefeated ? 1 : 0,
    uDefeatAge: 0,
    uVictory: isGameWinner ? 1 : 0,
    defeatedActive: isDefeated,
    victoryActive: isGameWinner,
    shatterMode: 'none',
    shatterElapsed: 0
  });
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const resetShardsRef = useRef<((mode: 'damage' | 'defeat' | 'victory') => void) | null>(null);

  useEffect(() => {
    if (flashKind === 'damage') {
      gsap.killTweensOf(stateRef.current, 'uDamage');
      gsap.fromTo(
        stateRef.current,
        { uDamage: 1.0 },
        { uDamage: 0.0, duration: 0.82, ease: 'power3.out' }
      );
      if (!isDefeated && !isGameWinner) {
        resetShardsRef.current?.('damage');
      }
      wakeLoopRef.current?.();
    } else if (flashKind === 'heal') {
      gsap.killTweensOf(stateRef.current, 'uHeal');
      gsap.fromTo(
        stateRef.current,
        { uHeal: 1.0 },
        { uHeal: 0.0, duration: 0.92, ease: 'power2.out' }
      );
      wakeLoopRef.current?.();
    }
  }, [flashKind, impactKey, isDefeated, isGameWinner]);

  useEffect(() => {
    if (auraPulseKey <= 0) return;
    gsap.killTweensOf(stateRef.current, 'uAura');
    gsap.fromTo(
      stateRef.current,
      { uAura: 1.0 },
      { uAura: 0.0, duration: 0.88, ease: 'power2.out' }
    );
    wakeLoopRef.current?.();
  }, [auraPulseKey]);

  useEffect(() => {
    stateRef.current.defeatedActive = isDefeated;
    gsap.killTweensOf(stateRef.current, 'uDefeat');
    if (isDefeated) {
      stateRef.current.uDefeatAge = 0;
      // Set non-zero synchronously via fromTo so wakeLoop NEVER sees uDefeat === 0 on frame 0!
      gsap.fromTo(
        stateRef.current,
        { uDefeat: 0.25 },
        { uDefeat: 1.0, duration: 0.16, ease: 'power2.out' }
      );
      resetShardsRef.current?.('defeat');
      wakeLoopRef.current?.();
    } else {
      gsap.to(stateRef.current, { uDefeat: 0.0, duration: 0.35, ease: 'power2.out' });
      if (!isGameWinner) {
        stateRef.current.shatterMode = 'none';
      }
      wakeLoopRef.current?.();
    }
  }, [isDefeated, isGameWinner]);

  useEffect(() => {
    stateRef.current.victoryActive = isGameWinner;
    gsap.killTweensOf(stateRef.current, 'uVictory');
    if (isGameWinner) {
      gsap.fromTo(
        stateRef.current,
        { uVictory: 0.15 },
        { uVictory: 1.0, duration: 0.65, ease: 'power2.out' }
      );
      resetShardsRef.current?.('victory');
      wakeLoopRef.current?.();
    } else {
      gsap.to(stateRef.current, { uVictory: 0.0, duration: 0.4, ease: 'power2.out' });
      if (!isDefeated) {
        stateRef.current.shatterMode = 'none';
      }
      wakeLoopRef.current?.();
    }
  }, [isGameWinner, isDefeated]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance'
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    if (!gl || gl.isContextLost()) {
      renderer.dispose();
      return;
    }

    const softwareGl = isSoftwareRenderer(gl);
    const dpr = softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const domEl = renderer.domElement;
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.style.display = 'block';
    domEl.style.opacity = '0';
    mount.innerHTML = '';
    mount.appendChild(domEl);

    // 1. 2D Procedural Shatter Cracks & Impact Shader Pass
    const shaderScene = new THREE.Scene();
    const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    orthoCam.position.z = 1;

    const fxUniforms = {
      uTime: { value: 0 },
      uDamage: { value: 0 },
      uHeal: { value: 0 },
      uAura: { value: 0 },
      uDefeat: { value: 0 },
      uDefeatAge: { value: 0 },
      uVictory: { value: 0 },
      uAspect: { value: 1.6 }
    };
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const fxMat = new THREE.ShaderMaterial({
      uniforms: fxUniforms,
      vertexShader: FULLSCREEN_QUAD_VERT,
      fragmentShader: STAGE_FX_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending
    });
    const quadMesh = new THREE.Mesh(quadGeo, fxMat);
    quadMesh.frustumCulled = false;
    shaderScene.add(quadMesh);

    // 2. Real 3D High-Contrast Shattered Glass Shards Scene (90 jagged reflective plates!)
    const shardsScene = new THREE.Scene();
    const perspCam = new THREE.PerspectiveCamera(48, 1.6, 0.1, 50);
    perspCam.position.set(0, 0, 8.6);

    const SHARD_COUNT = 90;
    const shardGeo = createShatteredGlassShardGeometry();
    const shardUniforms = {
      uBaseColor: { value: new THREE.Color(0x521822) },
      uEdgeColor: { value: new THREE.Color(0xff5252) },
      uSpecColor: { value: new THREE.Color(0xfff5f5) },
      uOpacity: { value: 0.96 }
    };
    const shardMat = new THREE.ShaderMaterial({
      uniforms: shardUniforms,
      vertexShader: SHARD_3D_VERT,
      fragmentShader: SHARD_3D_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: true,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending
    });

    const instancedShards = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
    instancedShards.frustumCulled = false;
    instancedShards.visible = false;
    shardsScene.add(instancedShards);

    const bodies: ShardBody[] = Array.from({ length: SHARD_COUNT }, () => ({
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      sx: 1,
      sy: 1,
      sz: 1,
      delay: 0,
      suspended: false,
      anchorX: 0,
      anchorY: 0,
      anchorZ: 0
    }));

    const initShards = (mode: 'damage' | 'defeat' | 'victory') => {
      stateRef.current.shatterMode = mode;
      stateRef.current.shatterElapsed = 0;

      if (mode === 'damage') {
        shardUniforms.uBaseColor.value.setHex(0xb91c1c);
        shardUniforms.uEdgeColor.value.setHex(0xff6b35);
        shardUniforms.uSpecColor.value.setHex(0xfff4d6);
        shardUniforms.uOpacity.value = 0.94;
      } else if (mode === 'defeat') {
        shardUniforms.uBaseColor.value.setHex(0x4a1622);
        shardUniforms.uEdgeColor.value.setHex(0xff4d58);
        shardUniforms.uSpecColor.value.setHex(0xf8fafc);
        shardUniforms.uOpacity.value = 0.96;
      } else {
        shardUniforms.uBaseColor.value.setHex(0xd4a028);
        shardUniforms.uEdgeColor.value.setHex(0xfde047);
        shardUniforms.uSpecColor.value.setHex(0xfffbeb);
        shardUniforms.uOpacity.value = 0.92;
      }

      const cols = 10;
      const rows = 9;

      for (let i = 0; i < SHARD_COUNT; i++) {
        const b = bodies[i];
        const ang = (i / SHARD_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        b.suspended = false;

        if (mode === 'defeat') {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const gx = ((col + 0.5) / cols - 0.5) * 9.8 + (Math.random() - 0.5) * 0.65;
          const gy = ((row + 0.5) / rows - 0.5) * 6.8 + (Math.random() - 0.5) * 0.55;
          const dist = Math.max(0.2, Math.hypot(gx, gy));

          // 28 outer-ring shards stay suspended in slow-motion zero-gravity around the shattered void
          // while 62 inner shards violently blast outward & rain downward!
          const isOuterRing = i >= 62;
          b.suspended = isOuterRing;

          if (isOuterRing) {
            const ringAng = ((i - 62) / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
            const ringRx = 3.2 + Math.random() * 2.2;
            const ringRy = 2.0 + Math.random() * 1.5;
            b.anchorX = Math.cos(ringAng) * ringRx;
            b.anchorY = Math.sin(ringAng) * ringRy + 0.35;
            b.anchorZ = -0.2 + (Math.random() - 0.5) * 2.4;
            b.x = Math.cos(ringAng) * 0.8;
            b.y = Math.sin(ringAng) * 0.6;
            b.z = -0.4;
            b.vx = 0;
            b.vy = 0;
            b.vz = 0;
            b.rx = Math.random() * Math.PI * 2;
            b.ry = Math.random() * Math.PI * 2;
            b.rz = Math.random() * Math.PI * 2;
            b.vrx = (Math.random() - 0.5) * 0.85;
            b.vry = (Math.random() - 0.5) * 0.85;
            b.vrz = (Math.random() - 0.5) * 0.65;
            b.sx = 0.68 + Math.random() * 1.05;
            b.sy = 0.58 + Math.random() * 0.95;
            b.sz = 0.8;
            b.delay = 0.04;
          } else {
            const blast = 2.2 + Math.random() * 3.6 + 1.4 / (0.55 + dist);
            b.x = gx;
            b.y = gy;
            b.z = -0.25 + (Math.random() - 0.5) * 0.25;
            b.vx = (gx / dist) * blast + (Math.random() - 0.5) * 1.3;
            b.vy = (gy / dist) * blast + 1.85 + (Math.random() - 0.5) * 1.1;
            b.vz = 1.2 + Math.random() * 2.4 - dist * 0.2;
            b.rx = (Math.random() - 0.5) * 0.22;
            b.ry = (Math.random() - 0.5) * 0.22;
            b.rz = Math.random() * Math.PI * 2;
            b.vrx = (Math.random() - 0.5) * 8.2;
            b.vry = (Math.random() - 0.5) * 8.2;
            b.vrz = (Math.random() - 0.5) * 6.5;
            b.sx = 0.95 + Math.random() * 1.45;
            b.sy = 0.80 + Math.random() * 1.35;
            b.sz = 0.9 + Math.random() * 0.6;
            b.delay = 0.06 + dist * 0.022;
          }
        } else if (mode === 'damage') {
          const speed = 3.0 + Math.random() * 5.2;
          b.x = (Math.random() - 0.5) * 0.6;
          b.y = (Math.random() - 0.5) * 0.6;
          b.z = (Math.random() - 0.5) * 0.4;
          b.vx = Math.cos(ang) * speed * 1.3;
          b.vy = Math.sin(ang) * speed;
          b.vz = 1.0 + Math.random() * 2.0;
          b.rx = Math.random() * Math.PI * 2;
          b.ry = Math.random() * Math.PI * 2;
          b.rz = Math.random() * Math.PI * 2;
          b.vrx = (Math.random() - 0.5) * 7.0;
          b.vry = (Math.random() - 0.5) * 7.0;
          b.vrz = (Math.random() - 0.5) * 4.5;
          b.sx = 0.30 + Math.random() * 0.42;
          b.sy = 0.26 + Math.random() * 0.38;
          b.sz = 0.55;
          b.delay = 0;
        } else {
          b.x = (Math.random() - 0.5) * 8.2;
          b.y = -4.0 + Math.random() * 7.2;
          b.z = (Math.random() - 0.5) * 2.4;
          b.vx = (Math.random() - 0.5) * 0.35;
          b.vy = 0.65 + Math.random() * 1.05;
          b.vz = (Math.random() - 0.5) * 0.2;
          b.rx = Math.random() * Math.PI * 2;
          b.ry = Math.random() * Math.PI * 2;
          b.rz = Math.random() * Math.PI * 2;
          b.vrx = (Math.random() - 0.5) * 4.2;
          b.vry = (Math.random() - 0.5) * 4.2;
          b.vrz = (Math.random() - 0.5) * 3.0;
          b.sx = 0.32 + Math.random() * 0.44;
          b.sy = 0.42 + Math.random() * 0.52;
          b.sz = 0.6;
          b.delay = 0;
        }
      }
    };
    resetShardsRef.current = initShards;

    if (isDefeated) initShards('defeat');
    else if (isGameWinner) initShards('victory');

    const updateSize = () => {
      if (!renderer || !mount) return;
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      renderer.setSize(w, h, false);
      const aspect = w / h;
      fxUniforms.uAspect.value = aspect;
      perspCam.aspect = aspect;
      perspCam.updateProjectionMatrix();
    };
    updateSize();

    const ro = new ResizeObserver(() => updateSize());
    ro.observe(mount);

    let rafId = 0;
    let timerId = 0;
    let running = false;
    let disposed = false;
    let lastMs = performance.now();
    const startMs = lastMs;
    const timeScale = getMotionTimeScale();

    const hasActiveEffect = () => {
      const s = stateRef.current;
      return (
        s.defeatedActive ||
        s.victoryActive ||
        s.uDamage > 0.005 ||
        s.uHeal > 0.005 ||
        s.uAura > 0.005 ||
        s.uDefeat > 0.005 ||
        s.uVictory > 0.005
      );
    };

    const tick = () => {
      if (disposed || !renderer) return;
      const now = performance.now();
      const dt = Math.min((now - lastMs) / 1000, 0.05) * timeScale;
      lastMs = now;
      const elapsed = ((now - startMs) / 1000) * timeScale;

      const s = stateRef.current;
      if (s.defeatedActive || s.uDefeat > 0.01) {
        s.uDefeatAge += dt;
      }

      fxUniforms.uTime.value = elapsed;
      fxUniforms.uDamage.value = s.uDamage;
      fxUniforms.uHeal.value = s.uHeal;
      fxUniforms.uAura.value = s.uAura;
      fxUniforms.uDefeat.value = s.uDefeat;
      fxUniforms.uDefeatAge.value = s.uDefeatAge;
      fxUniforms.uVictory.value = s.uVictory;

      const showShards =
        (s.shatterMode === 'damage' && s.uDamage > 0.02) ||
        (s.shatterMode === 'defeat' && (s.defeatedActive || s.uDefeat > 0.02)) ||
        (s.shatterMode === 'victory' && (s.victoryActive || s.uVictory > 0.02));
      instancedShards.visible = showShards;

      if (showShards) {
        s.shatterElapsed += dt;

        for (let i = 0; i < SHARD_COUNT; i++) {
          const b = bodies[i];
          if (s.shatterMode === 'defeat') {
            if (b.suspended) {
              // Blast swiftly out to outer perimeter, then hover & slowly rotate catching glass glints!
              const easeOut = 1 - Math.exp(-s.shatterElapsed * 4.2);
              b.x = b.anchorX * easeOut + Math.sin(elapsed * 0.9 + i) * 0.14;
              b.y = b.anchorY * easeOut + Math.cos(elapsed * 0.75 + i * 1.3) * 0.16;
              b.z = b.anchorZ * easeOut;
              b.rx += b.vrx * dt;
              b.ry += b.vry * dt;
              b.rz += b.vrz * dt;
            } else if (s.shatterElapsed > b.delay) {
              const drag = Math.exp(-0.88 * dt);
              b.vx *= drag;
              b.vy = b.vy * Math.exp(-0.46 * dt) - 5.2 * dt;
              b.vz *= Math.exp(-1.12 * dt);
              b.x += b.vx * dt;
              b.y += b.vy * dt;
              b.z = Math.min(5.2, b.z + b.vz * dt);
              b.rx += b.vrx * dt;
              b.ry += b.vry * dt;
              b.rz += b.vrz * dt;
            }
          } else if (s.shatterMode === 'damage') {
            const drag = Math.exp(-3.1 * dt);
            b.vx *= drag;
            b.vy = b.vy * drag - 1.8 * dt;
            b.vz *= drag;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.z += b.vz * dt;
            b.rx += b.vrx * dt;
            b.ry += b.vry * dt;
            b.rz += b.vrz * dt;
          } else {
            b.x += (b.vx + Math.sin(elapsed * 1.6 + i) * 0.2) * dt;
            b.y += b.vy * dt;
            if (b.y > 4.2) {
              b.y = -4.0;
              b.x = (Math.random() - 0.5) * 8.2;
            }
            b.rx += b.vrx * dt * 0.45;
            b.ry += b.vry * dt * 0.45;
          }

          _dummyObj.position.set(b.x, b.y, b.z);
          _dummyObj.rotation.set(b.rx, b.ry, b.rz);

          let fadeScale = 1.0;
          if (s.shatterMode === 'damage') {
            fadeScale = s.uDamage;
          } else if (s.shatterMode === 'defeat') {
            const appear = Math.min(1, s.shatterElapsed * 24);
            const fadeOut = b.suspended
              ? 1.0
              : Math.max(0, 1 - Math.max(0, s.shatterElapsed - 2.4) * 0.55);
            fadeScale = appear * fadeOut * s.uDefeat;
          } else {
            fadeScale = s.uVictory;
          }

          _dummyObj.scale.set(b.sx * fadeScale, b.sy * fadeScale, b.sz * fadeScale);
          _dummyObj.updateMatrix();
          instancedShards.setMatrixAt(i, _dummyObj.matrix);
        }
        instancedShards.instanceMatrix.needsUpdate = true;
      }

      renderer.autoClear = true;
      renderer.render(shaderScene, orthoCam);
      if (showShards) {
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(shardsScene, perspCam);
      }

      if (hasActiveEffect()) {
        if (softwareGl) {
          scheduleAfterDraw(renderer, tick, (id) => {
            timerId = id;
          });
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
      } else {
        renderer.clear();
        domEl.style.opacity = '0';
        running = false;
      }
    };

    const wake = () => {
      if (disposed || running) return;
      running = true;
      domEl.style.opacity = '1';
      lastMs = performance.now();
      tick();
    };
    wakeLoopRef.current = wake;
    if (hasActiveEffect()) {
      wake();
    } else {
      renderer.clear();
      domEl.style.opacity = '0';
    }

    return () => {
      disposed = true;
      running = false;
      wakeLoopRef.current = null;
      resetShardsRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      ro.disconnect();
      quadGeo.dispose();
      fxMat.dispose();
      shardGeo.dispose();
      shardMat.dispose();
      renderer?.dispose();
      if (domEl.parentNode === mount) mount.removeChild(domEl);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-duel-vfx="true"
      className="lor-stage-vfx-wrap"
      aria-hidden="true"
    />
  );
};
