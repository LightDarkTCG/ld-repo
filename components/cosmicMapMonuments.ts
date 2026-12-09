import * as THREE from 'three';
import {
  createAccretionDiscMaterial,
  createDarkVoidPitMaterial,
  createGravitationalLensingMaterial,
  createTremblingPathwayMaterial,
  createWavingVeilClothMaterial
} from './cosmicMapShaders';

/**
 * Procedural 3D Sculpted Monuments & Universe Center Emblems for the Cosmic Lore Map.
 * Every monument is a composite multi-part THREE.Group with varied PBR roughness/metalness
 * and zero external file dependencies.
 */

// ==================== 1. POÇO DA CORRUPÇÃO: BURACO DE ENERGIA PRETA + MÃOS PRETAS ====================
export function buildCorruptedWellMonument(
  dynamicShaders: THREE.ShaderMaterial[]
): THREE.Group {
  const wellGroup = new THREE.Group();

  // Pitch-black obsidian void pit floor
  const pitMat = createDarkVoidPitMaterial();
  dynamicShaders.push(pitMat);
  const pitDisc = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), pitMat);
  pitDisc.rotation.x = -Math.PI / 2;
  pitDisc.position.y = -0.1;
  wellGroup.add(pitDisc);

  // Solid pitch-black abyssal core depression underneath
  const darkCore = new THREE.Mesh(
    new THREE.CylinderGeometry(2.25, 1.15, 1.4, 24),
    new THREE.MeshBasicMaterial({ color: 0x020104 })
  );
  darkCore.position.y = -0.82;
  wellGroup.add(darkCore);

  // Cracked dark charcoal-obsidian crater rim ring (very subtle dark purple/crimson undertone)
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x09060c,
    emissive: 0x1a040c,
    emissiveIntensity: 0.4,
    metalness: 0.55,
    roughness: 0.65,
    flatShading: true
  });
  const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.28, 10, 28), rimMat);
  rimTorus.rotation.x = Math.PI / 2;
  rimTorus.position.y = -0.08;
  wellGroup.add(rimTorus);

  // Pitch-black shadow-flesh material for the clawing hands emerging from the void
  const shadowHandMat = new THREE.MeshStandardMaterial({
    color: 0x050408,
    emissive: 0x120518,
    emissiveIntensity: 0.25,
    metalness: 0.35,
    roughness: 0.58
  });

  // Helper to sculpt a reaching pitch-black arm + palm + 5 clawed splayed fingers
  const createReachingShadowHand = (armHeight: number, scaleFactor: number, phase: number) => {
    const handRoot = new THREE.Group();
    handRoot.userData.clawSwayPhase = phase;

    // Slender twisted forearm emerging from the dark pit
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scaleFactor, 0.21 * scaleFactor, armHeight, 8),
      shadowHandMat
    );
    forearm.position.y = armHeight * 0.5;
    handRoot.add(forearm);

    // Palm / wrist joint
    const palm = new THREE.Mesh(
      new THREE.BoxGeometry(0.42 * scaleFactor, 0.44 * scaleFactor, 0.16 * scaleFactor),
      shadowHandMat
    );
    palm.position.y = armHeight + 0.16 * scaleFactor;
    handRoot.add(palm);

    // 4 Long Clawed Fingers curling slightly inward as if grasping upward
    for (let f = 0; f < 4; f++) {
      const fx = (-0.15 + f * 0.1) * scaleFactor;
      const fingerLen = (0.48 + (f === 1 || f === 2 ? 0.14 : 0)) * scaleFactor;

      const fingerGroup = new THREE.Group();
      fingerGroup.position.set(fx, armHeight + 0.36 * scaleFactor, 0);
      fingerGroup.rotation.z = (1.5 - f) * 0.16;
      fingerGroup.rotation.x = 0.25;

      const lowerSeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036 * scaleFactor, 0.048 * scaleFactor, fingerLen * 0.62, 6),
        shadowHandMat
      );
      lowerSeg.position.y = fingerLen * 0.31;
      fingerGroup.add(lowerSeg);

      const clawTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.036 * scaleFactor, fingerLen * 0.58, 5),
        shadowHandMat
      );
      clawTip.position.set(0, fingerLen * 0.78, 0.06 * scaleFactor);
      clawTip.rotation.x = 0.48;
      fingerGroup.add(clawTip);

      handRoot.add(fingerGroup);
    }

    // Opposable clawed thumb
    const thumb = new THREE.Mesh(
      new THREE.ConeGeometry(0.045 * scaleFactor, 0.42 * scaleFactor, 6),
      shadowHandMat
    );
    thumb.position.set(-0.24 * scaleFactor, armHeight + 0.22 * scaleFactor, 0.08 * scaleFactor);
    thumb.rotation.z = 0.68;
    thumb.rotation.x = 0.35;
    handRoot.add(thumb);

    return handRoot;
  };

  // 7 Reaching Black Hands bursting upward at varied angles & heights from the black void pit
  const handConfigs = [
    { r: 0.25, ang: 0.4, h: 2.35, s: 1.15, tilt: 0.12 },
    { r: 0.95, ang: 1.1, h: 1.85, s: 1.0, tilt: 0.28 },
    { r: 1.15, ang: 2.25, h: 1.65, s: 0.95, tilt: 0.34 },
    { r: 0.85, ang: 3.35, h: 2.05, s: 1.05, tilt: 0.24 },
    { r: 1.25, ang: 4.35, h: 1.55, s: 0.92, tilt: 0.38 },
    { r: 1.05, ang: 5.3, h: 1.78, s: 0.98, tilt: 0.3 },
    { r: 1.48, ang: 0.0, h: 1.25, s: 0.86, tilt: 0.46 }
  ];

  handConfigs.forEach((cfg, idx) => {
    const hand = createReachingShadowHand(cfg.h, cfg.s, idx * 1.15);
    hand.position.set(Math.cos(cfg.ang) * cfg.r, -0.35, Math.sin(cfg.ang) * cfg.r);
    hand.rotation.y = -cfg.ang + Math.PI / 2;
    hand.rotation.x = cfg.tilt;
    wellGroup.add(hand);
  });

  // Dark smoke / abyssal energy embers rising around the black hole
  const smokeCount = 260;
  const sPos = new Float32Array(smokeCount * 3);
  for (let i = 0; i < smokeCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 0.4 + Math.random() * 2.2;
    sPos[i * 3] = Math.cos(a) * rad;
    sPos[i * 3 + 1] = -0.3 + Math.random() * 2.9;
    sPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const sMat = new THREE.PointsMaterial({
    color: 0x160a1c,
    size: 0.36,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const darkMist = new THREE.Points(sGeo, sMat);
  darkMist.userData.spinSpeedY = 0.25;
  wellGroup.add(darkMist);

  return wellGroup;
}

// ==================== 2. CASTELO EXTRAVERSO: CASTELO MEDIEVAL FLUTUANTE ====================
export function buildFloatingCastleMonument(): THREE.Group {
  const castleGroup = new THREE.Group();
  castleGroup.userData.floatBob = true;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    emissive: 0x1e1b2e,
    emissiveIntensity: 0.18,
    metalness: 0.22,
    roughness: 0.72
  });

  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0x0f172a,
    emissiveIntensity: 0.15,
    metalness: 0.25,
    roughness: 0.85,
    flatShading: true
  });

  const roofMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4ed8,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.28,
    metalness: 0.42,
    roughness: 0.34,
    clearcoat: 0.4
  });

  const goldTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4af37,
    emissive: 0x7c5812,
    emissiveIntensity: 0.32,
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.7
  });

  const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

  // 1. Floating Craggy Rock Island Base (layered faceted rock + floating debris)
  const mainIsland = new THREE.Mesh(new THREE.ConeGeometry(2.85, 3.1, 9), darkStoneMat);
  mainIsland.rotation.x = Math.PI;
  mainIsland.position.y = -1.65;
  castleGroup.add(mainIsland);

  const subRockA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), darkStoneMat);
  subRockA.position.set(-1.35, -1.15, 0.9);
  castleGroup.add(subRockA);

  const subRockB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), darkStoneMat);
  subRockB.position.set(1.25, -1.35, -0.8);
  castleGroup.add(subRockB);

  for (let d = 0; d < 5; d++) {
    const ang = (d / 5) * Math.PI * 2;
    const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + (d % 2) * 0.1, 0), darkStoneMat);
    chunk.position.set(Math.cos(ang) * 2.9, -1.2 - (d % 3) * 0.55, Math.sin(ang) * 2.9);
    castleGroup.add(chunk);
  }

  // Flat Stone Foundation Platform
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 3.4), darkStoneMat);
  foundation.position.y = 0.02;
  castleGroup.add(foundation);

  // 2. Fortified Outer Curtain Walls + Battlement Merlons
  const wallHeight = 1.15;
  const wallPositions = [
    { x: 0, z: 1.45, w: 3.0, d: 0.26 },
    { x: 0, z: -1.45, w: 3.0, d: 0.26 },
    { x: 1.45, z: 0, w: 0.26, d: 3.0 },
    { x: -1.45, z: 0, w: 0.26, d: 3.0 }
  ];
  wallPositions.forEach((wp) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(wp.w, wallHeight, wp.d), stoneMat);
    wall.position.set(wp.x, 0.2 + wallHeight * 0.5, wp.z);
    castleGroup.add(wall);
  });

  // Battlement Crenelations (Merlons) along all 4 outer castle walls
  for (let side = 0; side < 4; side++) {
    for (let m = -2; m <= 2; m++) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.28), stoneMat);
      const offset = m * 0.52;
      if (side === 0) merlon.position.set(offset, 1.46, 1.45);
      else if (side === 1) merlon.position.set(offset, 1.46, -1.45);
      else if (side === 2) merlon.position.set(1.45, 1.46, offset);
      else merlon.position.set(-1.45, 1.46, offset);
      castleGroup.add(merlon);
    }
  }

  // Front Grand Gatehouse + Golden Arched Portal
  const gatehouse = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.55, 0.55), stoneMat);
  gatehouse.position.set(0, 0.95, 1.52);
  castleGroup.add(gatehouse);

  const gateArch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.62), windowGlowMat);
  gateArch.position.set(0, 0.56, 1.54);
  castleGroup.add(gateArch);

  // 3. Four Tall Corner Watchtowers with Conical Roofs & Golden Finials
  const cornerCoords = [
    [-1.48, -1.48],
    [1.48, -1.48],
    [-1.48, 1.48],
    [1.48, 1.48]
  ];
  cornerCoords.forEach(([cx, cz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 2.25, 12), stoneMat);
    tower.position.set(cx, 1.3, cz);
    castleGroup.add(tower);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.16, 12), goldTrimMat);
    collar.position.set(cx, 2.42, cz);
    castleGroup.add(collar);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.05, 12), roofMat);
    roof.position.set(cx, 3.0, cz);
    castleGroup.add(roof);

    const spireTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 6), goldTrimMat);
    spireTip.position.set(cx, 3.7, cz);
    castleGroup.add(spireTip);
  });

  // 4. Grand Central Medieval Keep + Twin Side Turrets + High Peaked Roof
  const keepBody = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.55, 1.55), stoneMat);
  keepBody.position.set(0, 1.45, -0.05);
  castleGroup.add(keepBody);

  // Glowing Castle Windows on all 4 faces of the Keep
  for (let face = 0; face < 4; face++) {
    const ang = (face * Math.PI) / 2;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.08), windowGlowMat);
    win.position.set(Math.sin(ang) * 0.79, 1.85, -0.05 + Math.cos(ang) * 0.79);
    win.rotation.y = ang;
    castleGroup.add(win);
  }

  const keepCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 1.25, 8), stoneMat);
  keepCrown.position.set(0, 3.3, -0.05);
  castleGroup.add(keepCrown);

  const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(0.86, 1.65, 8), roofMat);
  keepRoof.position.set(0, 4.72, -0.05);
  castleGroup.add(keepRoof);

  const royalFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldTrimMat);
  royalFinial.position.set(0, 5.72, -0.05);
  royalFinial.userData.spinSpeedY = 0.8;
  castleGroup.add(royalFinial);

  return castleGroup;
}

// ==================== 3. O FESTIVAL: COLISEU ====================
export function buildFestivalColiseumMonument(): THREE.Group {
  const coliseum = new THREE.Group();

  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xe6dac4,
    emissive: 0x2b1f10,
    emissiveIntensity: 0.18,
    metalness: 0.18,
    roughness: 0.62
  });

  const warmGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4af37,
    emissive: 0x7a5410,
    emissiveIntensity: 0.35,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.6
  });

  const sandArenaMat = new THREE.MeshStandardMaterial({
    color: 0xc29b61,
    emissive: 0x3a2409,
    emissiveIntensity: 0.2,
    metalness: 0.1,
    roughness: 0.88
  });

  const darkArchMat = new THREE.MeshBasicMaterial({ color: 0x160e0a });

  // 1. Sunken Colosseum Battle Arena Floor + Engraved Combat Ring
  const arenaFloor = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 0.28, 32), sandArenaMat);
  arenaFloor.position.y = -0.55;
  coliseum.add(arenaFloor);

  const duelRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.045, 8, 40), warmGoldMat);
  duelRing.rotation.x = Math.PI / 2;
  duelRing.position.y = -0.39;
  coliseum.add(duelRing);

  // 2. Stepped Inner Amphitheater Seating Tiers (3 concentric bowls)
  for (let tier = 0; tier < 3; tier++) {
    const rOuter = 2.25 + tier * 0.34;
    const rInner = 2.02 + tier * 0.32;
    const tierWall = new THREE.Mesh(
      new THREE.CylinderGeometry(rOuter, rInner, 0.42, 28, 1, true),
      marbleMat
    );
    tierWall.material.side = THREE.DoubleSide;
    tierWall.position.y = -0.32 + tier * 0.4;
    coliseum.add(tierWall);

    const tierRim = new THREE.Mesh(new THREE.TorusGeometry(rOuter, 0.08, 10, 36), marbleMat);
    tierRim.rotation.x = Math.PI / 2;
    tierRim.position.y = -0.11 + tier * 0.4;
    coliseum.add(tierRim);
  }

  // 3. Outer Iconic Colosseum Facade with 16 Classical Columns & Arched Bays
  const facadeRadius = 3.02;
  const colCount = 16;

  // Lower, middle & upper continuous horizontal cornices
  [-0.55, 0.25, 1.08].forEach((cy, idx) => {
    const cornice = new THREE.Mesh(
      new THREE.TorusGeometry(facadeRadius, idx === 2 ? 0.14 : 0.1, 10, 48),
      idx === 2 ? warmGoldMat : marbleMat
    );
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = cy;
    coliseum.add(cornice);
  });

  // Dark inner backdrop band so the arches pop with real depth
  const archBackdrop = new THREE.Mesh(
    new THREE.CylinderGeometry(facadeRadius - 0.14, facadeRadius - 0.14, 1.56, 32, 1, true),
    darkArchMat
  );
  archBackdrop.material.side = THREE.DoubleSide;
  archBackdrop.position.y = 0.26;
  coliseum.add(archBackdrop);

  // 16 Outer Pilaster Columns + Upper Arch Lintels
  for (let i = 0; i < colCount; i++) {
    const ang = (i / colCount) * Math.PI * 2;
    const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.65, 8), marbleMat);
    colMesh.position.set(Math.cos(ang) * facadeRadius, 0.26, Math.sin(ang) * facadeRadius);
    coliseum.add(colMesh);
  }

  // 4. Four Ceremonial Tournament Brazier Pillars with Warm Golden Flames
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  for (let b = 0; b < 4; b++) {
    const ang = (b / 4) * Math.PI * 2 + Math.PI / 4;
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.35, 8), warmGoldMat);
    brazier.position.set(Math.cos(ang) * facadeRadius, 1.32, Math.sin(ang) * facadeRadius);
    coliseum.add(brazier);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 6), flameMat);
    flame.position.set(Math.cos(ang) * facadeRadius, 1.72, Math.sin(ang) * facadeRadius);
    coliseum.add(flame);
  }

  // Hovering Golden Tournament Crest above the Arena Center
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), warmGoldMat);
  crest.position.y = 1.25;
  crest.userData.spinSpeedY = 0.7;
  coliseum.add(crest);

  return coliseum;
}

// ==================== 4. PRISÃO MACROVERSAL: UM CUBO COM GRADES ====================
export function buildPrisonCubeMonument(primary: THREE.Color): THREE.Group {
  const prison = new THREE.Group();
  prison.userData.spinSpeedY = 0.12;

  const ironMat = new THREE.MeshPhysicalMaterial({
    color: 0x334155,
    emissive: 0x0f172a,
    emissiveIntensity: 0.25,
    metalness: 0.92,
    roughness: 0.3,
    clearcoat: 0.35
  });

  const barMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x1e293b,
    emissiveIntensity: 0.22,
    metalness: 0.88,
    roughness: 0.28
  });

  const half = 1.85;
  const size = half * 2;
  const beamThick = 0.18;

  // 1. Heavy Forged-Iron Outer Cube Frame (12 structural edge beams)
  const edges: [number, number, number, number, number, number][] = [
    // 4 Vertical corner posts
    [-half, 0, -half, beamThick, size, beamThick],
    [half, 0, -half, beamThick, size, beamThick],
    [-half, 0, half, beamThick, size, beamThick],
    [half, 0, half, beamThick, size, beamThick],
    // 4 Top horizontal beams
    [0, half, -half, size, beamThick, beamThick],
    [0, half, half, size, beamThick, beamThick],
    [-half, half, 0, beamThick, beamThick, size],
    [half, half, 0, beamThick, beamThick, size],
    // 4 Bottom horizontal beams
    [0, -half, -half, size, beamThick, beamThick],
    [0, -half, half, size, beamThick, beamThick],
    [-half, -half, 0, beamThick, beamThick, size],
    [half, -half, 0, beamThick, beamThick, size]
  ];
  edges.forEach(([x, y, z, w, h, d]) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ironMat);
    beam.position.set(x, y, z);
    prison.add(beam);
  });

  // 8 Reinforced Corner Lock Plates
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), ironMat);
        corner.position.set(sx * half, sy * half, sz * half);
        prison.add(corner);
      }
    }
  }

  // 2. Prison Bars on All 4 Vertical Faces + Top & Bottom Faces (5 bars per face)
  const barOffsets = [-1.2, -0.6, 0, 0.6, 1.2];
  const barGeoV = new THREE.CylinderGeometry(0.055, 0.055, size - 0.15, 8);
  const barGeoH = new THREE.CylinderGeometry(0.05, 0.05, size - 0.15, 8);

  barOffsets.forEach((off) => {
    // Front (+Z) & Back (-Z) vertical bars
    for (const sz of [-half, half]) {
      const b = new THREE.Mesh(barGeoV, barMat);
      b.position.set(off, 0, sz);
      prison.add(b);
    }
    // Left (-X) & Right (+X) vertical bars
    for (const sx of [-half, half]) {
      const b = new THREE.Mesh(barGeoV, barMat);
      b.position.set(sx, 0, off);
      prison.add(b);
    }
    // Top (+Y) & Bottom (-Y) horizontal grating bars
    for (const sy of [-half, half]) {
      const b = new THREE.Mesh(barGeoH, barMat);
      b.rotation.z = Math.PI / 2;
      b.position.set(0, sy, off);
      prison.add(b);
    }
  });

  // Mid-height horizontal locking crossbars around all 4 sides
  for (const sz of [-half, half]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(size, 0.09, 0.09), ironMat);
    cross.position.set(0, 0, sz);
    prison.add(cross);
  }
  for (const sx of [-half, half]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, size), ironMat);
    cross.position.set(sx, 0, 0);
    prison.add(cross);
  }

  // 3. Trapped Dark Singularity Entity locked inside the Barred Cube
  const trappedCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.82, 1),
    new THREE.MeshStandardMaterial({
      color: 0x090412,
      emissive: primary,
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.4,
      flatShading: true
    })
  );
  trappedCore.userData.spinSpeedY = -0.55;
  trappedCore.userData.spinSpeedX = 0.35;
  prison.add(trappedCore);

  return prison;
}

// ==================== 5. ZONA CAÓTICA DO SÁBIO: UM TESSERACT ROXO ====================
export function buildPurpleTesseractMonument(): THREE.Group {
  const tesseract = new THREE.Group();

  const purpleEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xc084fc,
    emissive: 0x9333ea,
    emissiveIntensity: 0.85,
    metalness: 0.65,
    roughness: 0.18
  });

  const innerEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xe9d5ff,
    emissive: 0xa855f7,
    emissiveIntensity: 1.05,
    metalness: 0.55,
    roughness: 0.15
  });

  const nodeMat = new THREE.MeshStandardMaterial({
    color: 0xf3e8ff,
    emissive: 0xa855f7,
    emissiveIntensity: 1.1
  });

  // Helper to create a cylinder segment connecting two 3D points
  const createEdge = (a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  };

  const makeCubeVerts = (h: number) => [
    new THREE.Vector3(-h, -h, -h),
    new THREE.Vector3(h, -h, -h),
    new THREE.Vector3(h, h, -h),
    new THREE.Vector3(-h, h, -h),
    new THREE.Vector3(-h, -h, h),
    new THREE.Vector3(h, -h, h),
    new THREE.Vector3(h, h, h),
    new THREE.Vector3(-h, h, h)
  ];

  const cubeEdgePairs: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];

  const outerH = 1.65;
  const innerH = 0.82;
  const outerVerts = makeCubeVerts(outerH);
  const innerVerts = makeCubeVerts(innerH);

  const hyperStructure = new THREE.Group();
  hyperStructure.userData.spinSpeedY = 0.42;
  hyperStructure.userData.spinSpeedX = 0.24;

  // Outer Hypercube Edges + Vertices
  cubeEdgePairs.forEach(([i, j]) => {
    hyperStructure.add(createEdge(outerVerts[i], outerVerts[j], 0.065, purpleEdgeMat));
  });
  outerVerts.forEach((v) => {
    const dot = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), nodeMat);
    dot.position.copy(v);
    hyperStructure.add(dot);
  });

  // Inner Hypercube Edges + Vertices
  cubeEdgePairs.forEach(([i, j]) => {
    hyperStructure.add(createEdge(innerVerts[i], innerVerts[j], 0.055, innerEdgeMat));
  });
  innerVerts.forEach((v) => {
    const dot = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), nodeMat);
    dot.position.copy(v);
    hyperStructure.add(dot);
  });

  // 8 Diagonal 4D Projection Struts linking Outer Cube <-> Inner Cube
  for (let i = 0; i < 8; i++) {
    hyperStructure.add(createEdge(outerVerts[i], innerVerts[i], 0.04, purpleEdgeMat));
  }

  // Translucent Purple Arcane Energy Cube Core
  const glassInner = new THREE.Mesh(
    new THREE.BoxGeometry(innerH * 1.92, innerH * 1.92, innerH * 1.92),
    new THREE.MeshStandardMaterial({
      color: 0x7e22ce,
      emissive: 0x9333ea,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    })
  );
  hyperStructure.add(glassInner);

  tesseract.add(hyperStructure);

  // Preserved Dimensional Teleportation Shockwave Ring
  const shockwaveRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.1, 12, 48),
    new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  shockwaveRing.name = 'teleport_shockwave';
  shockwaveRing.rotation.x = Math.PI / 2;
  tesseract.add(shockwaveRing);

  return tesseract;
}

// ==================== 6. MACROVERSO INVERSO: BURACO NEGRO COM DISTORÇÃO DE LUZ ====================
export function buildGravitationalBlackHoleMonument(
  primary: THREE.Color,
  secondary: THREE.Color,
  dynamicShaders: THREE.ShaderMaterial[]
): THREE.Group {
  const bhGroup = new THREE.Group();

  // 1. Absolute Pitch-Black Event Horizon Singularity
  const eventHorizon = new THREE.Mesh(
    new THREE.SphereGeometry(1.82, 40, 40),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  bhGroup.add(eventHorizon);

  // 2. Relativistic Gravitational Lensing Shell (always billboards toward camera so Einstein ring
  //    and upper/lower gravitationally bent light arches wrap around the shadow from ANY viewing angle!)
  const lensingMat = createGravitationalLensingMaterial(primary, secondary);
  dynamicShaders.push(lensingMat);
  const lensingBillboard = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 10.4), lensingMat);
  lensingBillboard.userData.faceCamera = true;
  bhGroup.add(lensingBillboard);

  // 3. Relativistic Swirling Equatorial Accretion Disc
  const accretionMat = createAccretionDiscMaterial(primary, secondary);
  dynamicShaders.push(accretionMat);
  const accretionDisc = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 12.2), accretionMat);
  accretionDisc.rotation.x = Math.PI / 2.15;
  bhGroup.add(accretionDisc);

  // 4. Secondary Subtle Bent Light Ring tilted perpendicular for extra 3D parallax depth
  const bentHalo = new THREE.Mesh(
    new THREE.TorusGeometry(2.04, 0.045, 16, 72),
    new THREE.MeshBasicMaterial({
      color: 0xfff0d4,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  bentHalo.rotation.x = 0.25;
  bentHalo.userData.spinSpeedZ = 0.25;
  bhGroup.add(bentHalo);

  return bhGroup;
}

// ==================== 7. O VÉU: MANTO DE TECIDO FLUTUANTE EM MOVIMENTO (VERMELHO, AZUL E ROXO) ====================
export function buildWavingVeilBannerMonument(
  dynamicShaders: THREE.ShaderMaterial[]
): THREE.Group {
  const veilGroup = new THREE.Group();

  // Flowing 3D Free-Floating Silk Cloth Mantle displaced in real time by GLSL wind waves (no pole/staff)
  const clothGeo = new THREE.PlaneGeometry(6.2, 3.6, 48, 28);
  const clothMat = createWavingVeilClothMaterial();
  dynamicShaders.push(clothMat);

  const clothMesh = new THREE.Mesh(clothGeo, clothMat);
  clothMesh.position.set(0, 0.25, 0);
  veilGroup.add(clothMesh);

  // Gentle vertical floating bob
  veilGroup.userData.floatBob = true;

  return veilGroup;
}

// ==================== 8. CAMINHO ENTRE OS CAMINHOS: LINHA TRÊMULA EM ESPIRAL BRANCA COM LUZ PRATA ====================
export function buildSpiralPathwayMonument(
  nodePos: { x: number; y: number; z: number },
  baseScale: number,
  glowTexture: THREE.Texture,
  dynamicShaders: THREE.ShaderMaterial[]
): THREE.Group {
  const pathGroup = new THREE.Group();

  const invScale = 1 / baseScale;
  const rMin = 2.5;
  const rMax = 63.0;
  const turns = 4.25;
  const totalAngle = turns * Math.PI * 2;

  const nodeR = Math.max(rMin, Math.min(rMax, Math.hypot(nodePos.x, nodePos.z) || 38));
  const nodeAngle = Math.atan2(nodePos.z, nodePos.x);
  const tNode = (nodeR - rMin) / (rMax - rMin);

  const curvePoints: THREE.Vector3[] = [];
  const sampleCount = 340;

  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const r = rMin + t * (rMax - rMin);
    const theta = nodeAngle + (t - tNode) * totalAngle;

    const bell = Math.exp(-Math.pow((t - tNode) * 2.6, 2));
    const wy = nodePos.y * bell + 2.2 * (1 - bell);
    const wx = Math.cos(theta) * r;
    const wz = Math.sin(theta) * r;

    // Slight natural organic hand-drawn wave along the spiral
    const wobble = Math.sin(t * Math.PI * 46) * 0.18 * invScale;
    curvePoints.push(
      new THREE.Vector3(
        (wx - nodePos.x) * invScale,
        (wy - nodePos.y) * invScale + wobble,
        (wz - nodePos.z) * invScale
      )
    );
  }

  const spiralCurve = new THREE.CatmullRomCurve3(curvePoints);

  // 1. Vertex-Animated Trembling Pure-White & Soft-Silver Spiral Filament
  const pathMat = createTremblingPathwayMaterial();
  dynamicShaders.push(pathMat);
  const tubeGeo = new THREE.TubeGeometry(spiralCurve, 440, 0.075 * invScale, 6, false);
  pathGroup.add(new THREE.Mesh(tubeGeo, pathMat));

  // 2. Delicate Pure-White Core Thread
  const coreLineGeo = new THREE.BufferGeometry().setFromPoints(spiralCurve.getPoints(480));
  const coreLineMat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9
  });
  pathGroup.add(new THREE.Line(coreLineGeo, coreLineMat));

  // 3. Soft Silver Light Motes emanating gently from the spiral
  const moteCount = 640;
  const mPos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const u = i / (moteCount - 1);
    const pt = spiralCurve.getPointAt(u);
    mPos[i * 3] = pt.x + (Math.random() - 0.5) * 0.36;
    mPos[i * 3 + 1] = pt.y + (Math.random() - 0.5) * 0.36;
    mPos[i * 3 + 2] = pt.z + (Math.random() - 0.5) * 0.36;
  }
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const mMat = new THREE.PointsMaterial({
    color: 0xdbe4f0,
    size: 0.42,
    map: glowTexture,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  pathGroup.add(new THREE.Points(mGeo, mMat));

  // Compact Silver Anchor Ring at node origin
  const anchorRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.035, 12, 36),
    new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.8
    })
  );
  anchorRing.rotation.x = Math.PI / 2;
  anchorRing.userData.spinSpeedZ = 0.5;
  pathGroup.add(anchorRing);

  return pathGroup;
}

// ===================================================================================================
// ==================== 3D UNIVERSE CENTER EMBLEMS (PLACED IN THE HEART OF EACH GALAXY) ==============
// ===================================================================================================

// A. UNIVERSO PRIMORDIAL (VERMELHO): UM TRONO REAL 3D
export function buildPrimordialThroneEmblem(): THREE.Group {
  const throne = new THREE.Group();
  throne.userData.spinSpeedY = 0.28;

  const crimsonGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    emissive: 0x5c0a0a,
    emissiveIntensity: 0.45,
    metalness: 0.65,
    roughness: 0.24,
    clearcoat: 0.7
  });

  const sovereignGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe5b94c,
    emissive: 0x6b470c,
    emissiveIntensity: 0.38,
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.8
  });

  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.5,
    roughness: 0.78,
    metalness: 0.08
  });

  // Stepped circular royal dais
  const stepLower = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.22, 8), crimsonGoldMat);
  stepLower.position.y = -1.1;
  throne.add(stepLower);

  const stepUpper = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.35, 0.22, 8), sovereignGoldMat);
  stepUpper.position.y = -0.88;
  throne.add(stepUpper);

  // Throne Seat Pedestal + Crimson Velvet Cushion
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.58, 1.08), crimsonGoldMat);
  seatBase.position.set(0, -0.48, 0.05);
  throne.add(seatBase);

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, 0.88), velvetMat);
  cushion.position.set(0, -0.1, 0.08);
  throne.add(cushion);

  // Ornate Left & Right Armrests with Golden Lions/Finials
  [-0.64, 0.64].forEach((ax) => {
    const armSide = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 1.06), sovereignGoldMat);
    armSide.position.set(ax, 0.12, 0.05);
    throne.add(armSide);

    const armCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), sovereignGoldMat);
    armCap.position.set(ax, 0.54, 0.54);
    throne.add(armCap);
  });

  // Towering Gothic Sovereign Backrest + Velvet Panel
  const backFrame = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.35, 0.22), sovereignGoldMat);
  backFrame.position.set(0, 0.92, -0.45);
  throne.add(backFrame);

  const backVelvet = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.02, 0.26), velvetMat);
  backVelvet.position.set(0, 0.92, -0.42);
  throne.add(backVelvet);

  // 5 Royal Crown Spires crowning the top of the Throne Backrest
  [-0.56, -0.28, 0, 0.28, 0.56].forEach((sx, idx) => {
    const isCenter = idx === 2;
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(isCenter ? 0.16 : 0.1, isCenter ? 0.82 : 0.52, 6),
      sovereignGoldMat
    );
    spire.position.set(sx, 2.1 + (isCenter ? 0.4 : 0.25), -0.45);
    throne.add(spire);
  });

  // Glowing Crimson Sovereign Ruby set into the Crown of the Throne
  const ruby = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: 0xef4444,
      emissiveIntensity: 1.15,
      roughness: 0.1
    })
  );
  ruby.position.set(0, 1.85, -0.28);
  throne.add(ruby);

  return throne;
}

// B. MUNDO DOS HERÓIS (AZUL VIVO): ESCUDO DE HERÓI 3D
export function buildHeroShieldEmblem(): THREE.Group {
  const shieldGroup = new THREE.Group();
  shieldGroup.userData.spinSpeedY = 0.38;

  // Classic Heroic Heater/Kite Shield Silhouette extruded with crisp bevels
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.48);
  shape.quadraticCurveTo(0.85, 1.42, 1.18, 1.18);
  shape.lineTo(1.12, 0.12);
  shape.quadraticCurveTo(0.95, -0.88, 0, -1.55);
  shape.quadraticCurveTo(-0.95, -0.88, -1.12, 0.12);
  shape.lineTo(-1.18, 1.18);
  shape.quadraticCurveTo(-0.85, 1.42, 0, 1.48);

  const shieldBodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3
  });
  shieldBodyGeo.center();

  const heroBlueMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4ed8,
    emissive: 0x1e40af,
    emissiveIntensity: 0.42,
    metalness: 0.65,
    roughness: 0.22,
    clearcoat: 0.9
  });

  const silverRimMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    emissive: 0x60a5fa,
    emissiveIntensity: 0.28,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 0.8
  });

  const goldStarMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.48,
    metalness: 0.9,
    roughness: 0.18
  });

  // Outer Metallic Border Shield (slightly larger backing)
  const rimMesh = new THREE.Mesh(shieldBodyGeo, silverRimMat);
  rimMesh.scale.set(1.08, 1.07, 0.85);
  shieldGroup.add(rimMesh);

  // Vivid Blue Heroic Front Plate
  const plateMesh = new THREE.Mesh(shieldBodyGeo, heroBlueMat);
  plateMesh.position.z = 0.06;
  shieldGroup.add(plateMesh);

  // Raised 3D 5-Pointed Heroic Star Emblem on Front & Back
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.62 : 0.26;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();

  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2
  });
  starGeo.center();

  const frontStar = new THREE.Mesh(starGeo, goldStarMat);
  frontStar.position.set(0, 0.12, 0.26);
  shieldGroup.add(frontStar);

  const backStar = new THREE.Mesh(starGeo, goldStarMat);
  backStar.position.set(0, 0.12, -0.22);
  shieldGroup.add(backStar);

  return shieldGroup;
}

// C. CLAIRE DE LUNE (BRANCO LUA): LUA CHEIA 3D COM CRATERAS PROCEDURAIS
export function buildFullMoonEmblem(): THREE.Group {
  const moonGroup = new THREE.Group();

  // Procedural 512x256 Lunar Albedo Texture with realistic maria & craters
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 256);

  // Soft lunar maria (darker silver-slate seas)
  const maria = [
    [130, 95, 58], [210, 115, 48], [295, 88, 62], [375, 130, 52],
    [170, 155, 40], [320, 165, 44], [85, 145, 36]
  ];
  maria.forEach(([mx, my, mr]) => {
    const grad = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
    grad.addColorStop(0, 'rgba(148, 163, 184, 0.58)');
    grad.addColorStop(0.65, 'rgba(180, 192, 208, 0.32)');
    grad.addColorStop(1, 'rgba(241, 245, 249, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  });

  // Crisp lunar impact craters with bright rims
  for (let c = 0; c < 48; c++) {
    const cx = ((c * 97 + 41) % 480) + 16;
    const cy = ((c * 61 + 29) % 210) + 22;
    const cr = 4 + (c % 7) * 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.stroke();
  }

  const moonTex = new THREE.CanvasTexture(canvas);
  moonTex.colorSpace = THREE.SRGBColorSpace;

  const moonSphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.48, 36, 36),
    new THREE.MeshStandardMaterial({
      map: moonTex,
      color: 0xffffff,
      emissive: 0xdbeafe,
      emissiveIntensity: 0.36,
      roughness: 0.72,
      metalness: 0.05
    })
  );
  moonSphere.userData.spinSpeedY = 0.22;
  moonGroup.add(moonSphere);

  // Subtle Lunar Silver Orbital Halo Ring
  const lunarHalo = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.038, 10, 56),
    new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.55
    })
  );
  lunarHalo.rotation.x = Math.PI / 2.4;
  lunarHalo.userData.spinSpeedZ = 0.2;
  moonGroup.add(lunarHalo);

  return moonGroup;
}

// D. TECMA E LONGINUS (LARANJA VIVO): A CABEÇA DE UM MECH 3D
export function buildMechHeadEmblem(): THREE.Group {
  const mech = new THREE.Group();
  mech.userData.spinSpeedY = 0.36;

  const orangeArmorMat = new THREE.MeshPhysicalMaterial({
    color: 0xff6b00,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.32,
    metalness: 0.72,
    roughness: 0.24,
    clearcoat: 0.75
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0f172a,
    emissiveIntensity: 0.2,
    metalness: 0.88,
    roughness: 0.32
  });

  const goldFinMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    emissive: 0xa16207,
    emissiveIntensity: 0.4,
    metalness: 0.92,
    roughness: 0.16
  });

  const visorGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // 1. Armored Main Cranium Helmet
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.32, 1.56), orangeArmorMat);
  cranium.position.y = 0.18;
  mech.add(cranium);

  // Top Mohawk Sensor Crest
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 1.72), orangeArmorMat);
  crest.position.set(0, 0.94, 0.02);
  mech.add(crest);

  const foreheadCam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.14), visorGlowMat);
  foreheadCam.position.set(0, 0.96, 0.88);
  mech.add(foreheadCam);

  // 2. Iconic Swept Twin V-Fin Mecha Antennae
  [-1, 1].forEach((side) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 0.1), goldFinMat);
    fin.position.set(side * 0.68, 0.92, 0.86);
    fin.rotation.z = side * 0.48;
    fin.rotation.y = -side * 0.18;
    mech.add(fin);
  });

  const finJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), orangeArmorMat);
  finJewel.position.set(0, 0.62, 0.9);
  mech.add(finJewel);

  // 3. Recessed Dark Visor Channel + Twin Glowing Mecha Eyes
  const visorSlot = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.34, 0.18), darkSteelMat);
  visorSlot.position.set(0, 0.16, 0.74);
  mech.add(visorSlot);

  [-0.34, 0.34].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.14), visorGlowMat);
    eye.position.set(ex, 0.16, 0.82);
    eye.rotation.z = ex < 0 ? -0.14 : 0.14;
    mech.add(eye);
  });

  // 4. Lower Armored Faceplate Mask + Chin Guard + Side Ear Thruster Vents
  const faceplate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.58, 0.62), darkSteelMat);
  faceplate.position.set(0, -0.34, 0.52);
  mech.add(faceplate);

  const chinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.32), orangeArmorMat);
  chinGuard.position.set(0, -0.58, 0.76);
  mech.add(chinGuard);

  // Cheek Armor Plates & Side Ear Pods
  [-0.86, 0.86].forEach((cx) => {
    const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.26, 8), darkSteelMat);
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(cx, 0.12, 0.05);
    mech.add(earPod);

    const earAntenna = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.95, 6), goldFinMat);
    earAntenna.position.set(cx * 1.12, 0.65, -0.15);
    earAntenna.rotation.x = -0.22;
    mech.add(earAntenna);
  });

  return mech;
}

// E. FÁBRICA DO VON (VERDE ÁGUA): UMA INDÚSTRIA 3D
export function buildFactoryIndustryEmblem(): THREE.Group {
  const factory = new THREE.Group();
  factory.userData.spinSpeedY = 0.28;

  const tealMetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x14b8a6,
    emissive: 0x0f766e,
    emissiveIntensity: 0.35,
    metalness: 0.78,
    roughness: 0.28,
    clearcoat: 0.45
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0f172a,
    emissiveIntensity: 0.18,
    metalness: 0.85,
    roughness: 0.38
  });

  const aquaGlowMat = new THREE.MeshBasicMaterial({ color: 0x5eead4 });

  // Industrial Base Plate
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 2.3), darkSteelMat);
  base.position.y = -0.82;
  factory.add(base);

  // Main Industrial Factory Hall
  const mainHall = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.15, 1.55), tealMetalMat);
  mainHall.position.set(-0.32, -0.12, 0.1);
  factory.add(mainHall);

  // Classic 3-Bay Sawtooth Industrial Roof Ridges
  for (let bay = 0; bay < 3; bay++) {
    const roofPrism = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.52, 3), darkSteelMat);
    roofPrism.rotation.x = Math.PI / 2;
    roofPrism.rotation.z = Math.PI / 6;
    roofPrism.position.set(-1.0 + bay * 0.68, 0.62, 0.1);
    factory.add(roofPrism);
  }

  // Glowing Industrial Furnace Windows along Front Wall
  for (let w = 0; w < 4; w++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.08), aquaGlowMat);
    win.position.set(-1.05 + w * 0.48, -0.05, 0.89);
    factory.add(win);
  }

  // 3 Tall Industrial Smokestacks with Glowing Aqua Collar Rings
  const stackX = [-0.95, -0.32, 0.3];
  stackX.forEach((sx, idx) => {
    const h = 1.95 + (idx === 1 ? 0.38 : 0);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, h, 10), darkSteelMat);
    stack.position.set(sx, 0.45 + h * 0.5 - 0.15, -0.58);
    factory.add(stack);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 16), aquaGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx, 0.45 + h - 0.38, -0.58);
    factory.add(ring);

    // Subtle rising steam cloud puff above each smokestack
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.24, 1),
      new THREE.MeshBasicMaterial({
        color: 0x99f6e4,
        transparent: true,
        opacity: 0.38,
        depthWrite: false
      })
    );
    puff.position.set(sx + 0.12, 0.45 + h + 0.12, -0.58);
    factory.add(puff);
  });

  // Side Pressurized Storage Silo Tank + Connecting Conduit Pipe
  const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.35, 14), tealMetalMat);
  silo.position.set(1.06, -0.02, 0.18);
  factory.add(silo);

  const siloDome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), darkSteelMat);
  siloDome.position.set(1.06, 0.65, 0.18);
  factory.add(siloDome);

  // Spinning External Industrial Cogwheel on Side Wall
  const gearGroup = new THREE.Group();
  gearGroup.position.set(-1.42, -0.08, 0.12);
  gearGroup.rotation.y = Math.PI / 2;
  gearGroup.userData.spinSpeedZ = 1.1;

  const gearRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 18), aquaGlowMat);
  gearGroup.add(gearRing);
  for (let t = 0; t < 8; t++) {
    const ang = (t / 8) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), tealMetalMat);
    tooth.position.set(Math.cos(ang) * 0.52, Math.sin(ang) * 0.52, 0);
    tooth.rotation.z = ang;
    gearGroup.add(tooth);
  }
  factory.add(gearGroup);

  return factory;
}

// F. ARKHAM (VERDE): SÍMBOLO 3D GÓTICO-ARCANO DE ARKHAM
export function buildArkhamEmblem(): THREE.Group {
  const arkham = new THREE.Group();
  arkham.userData.spinSpeedY = 0.32;

  const emeraldMat = new THREE.MeshPhysicalMaterial({
    color: 0x16a34a,
    emissive: 0x14532d,
    emissiveIntensity: 0.45,
    metalness: 0.72,
    roughness: 0.2,
    clearcoat: 0.85
  });

  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x0f1f17,
    emissive: 0x052e16,
    emissiveIntensity: 0.25,
    metalness: 0.5,
    roughness: 0.55
  });

  const brightEmeraldMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

  // Outer Sculpted Gothic Pointed-Arch Seal Ring (Octagonal Arcane Frame)
  const outerSeal = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.14, 12, 8), darkStoneMat);
  arkham.add(outerSeal);

  const innerRuneRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.06, 10, 32), emeraldMat);
  innerRuneRing.userData.spinSpeedZ = -0.5;
  arkham.add(innerRuneRing);

  // 4 Cardinal Gothic Spires on the Arkham Seal
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 4), emeraldMat);
    spire.position.set(Math.cos(ang) * 1.78, Math.sin(ang) * 1.78, 0);
    spire.rotation.z = ang - Math.PI / 2;
    arkham.add(spire);
  }

  // Central Eldritch Arkham Eye-Diamond Sigil
  const eyeOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.74, 0), emeraldMat);
  eyeOuter.scale.set(1.25, 0.78, 0.55);
  arkham.add(eyeOuter);

  const eyePupil = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.62), new THREE.MeshBasicMaterial({ color: 0x020804 }));
  arkham.add(eyePupil);

  const eyeIris = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 24), brightEmeraldMat);
  eyeIris.position.z = 0.26;
  arkham.add(eyeIris);

  const eyeIrisBack = eyeIris.clone();
  eyeIrisBack.position.z = -0.26;
  arkham.add(eyeIrisBack);

  return arkham;
}

// G. FALLEN GODS (PRETO COM ROXO): DOIS CHIFRES PRETOS EM UMA SILHUETA PRETA DE CABEÇA
export function buildFallenGodsHornedHeadEmblem(): THREE.Group {
  const fallen = new THREE.Group();
  fallen.userData.spinSpeedY = 0.3;

  // Pitch-black obsidian silhouette material with subtle deep-purple rim undertone
  const pitchBlackMat = new THREE.MeshStandardMaterial({
    color: 0x050308,
    emissive: 0x1e0630,
    emissiveIntensity: 0.24,
    metalness: 0.45,
    roughness: 0.42
  });

  const hornMat = new THREE.MeshPhysicalMaterial({
    color: 0x040206,
    emissive: 0x2e0a4d,
    emissiveIntensity: 0.22,
    metalness: 0.62,
    roughness: 0.26,
    clearcoat: 0.65
  });

  const purpleEyeMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });

  // 1. Sculpted Pitch-Black Head Silhouette (Cranium + Tapered Jaw + Neck Bust)
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 24), pitchBlackMat);
  cranium.scale.set(0.88, 1.05, 0.92);
  cranium.position.y = 0.25;
  fallen.add(cranium);

  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.68, 1.05, 10), pitchBlackMat);
  jaw.rotation.x = Math.PI;
  jaw.position.set(0, -0.45, 0.1);
  fallen.add(jaw);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.56, 0.72, 12), pitchBlackMat);
  neck.position.set(0, -0.92, -0.05);
  fallen.add(neck);

  // Subtle Glowing Violet Slit Eyes cutting through the pitch-black head silhouette
  [-0.3, 0.3].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.1), purpleEyeMat);
    eye.position.set(ex, 0.14, 0.8);
    eye.rotation.z = ex < 0 ? -0.22 : 0.22;
    fallen.add(eye);
  });

  // 2. Two Bold Sweeping Curved Pitch-Black Horns rising from both temples
  [-1, 1].forEach((side) => {
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.58, 0.62, 0.08),
      new THREE.Vector3(side * 1.18, 0.98, 0.02),
      new THREE.Vector3(side * 1.48, 1.65, -0.14),
      new THREE.Vector3(side * 1.15, 2.38, -0.02),
      new THREE.Vector3(side * 0.78, 2.72, 0.18)
    ]);

    // Tapered horn made of smooth overlapping segmented cones/tubes along the curve
    const segs = 14;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const p0 = hornCurve.getPoint(t0);
      const p1 = hornCurve.getPoint(t1);
      const r0 = 0.26 * (1 - t0 * 0.88);
      const r1 = 0.26 * (1 - t1 * 0.88);
      const dir = new THREE.Vector3().subVectors(p1, p0);
      const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, dir.length() * 1.12, 8), hornMat);
      segMesh.position.copy(p0).add(p1).multiplyScalar(0.5);
      segMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      fallen.add(segMesh);
    }
  });

  // Dark Purple Backlit Eclipse Halo Ring behind the black silhouette so the black horns read crisply against space
  const purpleBackHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.065, 10, 48),
    new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.78
    })
  );
  purpleBackHalo.position.set(0, 0.55, -0.35);
  fallen.add(purpleBackHalo);

  return fallen;
}

// ==================== 16. NAVE MACROVERSAL: MEGAESTRUTURA ESTELAR DE 5 BRAÇOS & ANEL-CIDADE ====================
function createCitadelCityLightsTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep gunmetal steel structural base
    ctx.fillStyle = '#0d1018';
    ctx.fillRect(0, 0, 512, 256);

    // Subtle metallic hull deck plates
    ctx.fillStyle = '#151a26';
    for (let y = 0; y < 256; y += 32) {
      ctx.fillRect(0, y, 512, 2);
    }
    for (let x = 0; x < 512; x += 48) {
      ctx.fillRect(x, 0, 2, 256);
    }

    // Deterministic pseudo-random generator for dense warm amber/gold city districts
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Warm golden ambient district underglow patches
    for (let i = 0; i < 42; i++) {
      const gx = rand() * 512;
      const gy = rand() * 256;
      const gr = 14 + rand() * 34;
      const grad = ctx.createRadialGradient(gx, gy, 1, gx, gy, gr);
      grad.addColorStop(0, 'rgba(255, 198, 92, 0.55)');
      grad.addColorStop(0.5, 'rgba(235, 148, 42, 0.22)');
      grad.addColorStop(1, 'rgba(235, 148, 42, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    }

    // Luminous golden boulevards / transit avenues
    for (let i = 0; i < 14; i++) {
      const y = Math.floor(rand() * 240) + 8;
      ctx.fillStyle = rand() > 0.35 ? 'rgba(255, 214, 128, 0.72)' : 'rgba(255, 168, 66, 0.6)';
      ctx.fillRect(0, y, 512, 1.5 + rand() * 1.8);
    }
    for (let i = 0; i < 18; i++) {
      const x = Math.floor(rand() * 496) + 8;
      ctx.fillStyle = 'rgba(255, 200, 102, 0.55)';
      ctx.fillRect(x, 0, 1.2 + rand() * 1.6, 256);
    }

    // Dense skyscraper window clusters & micro-lights
    for (let i = 0; i < 1100; i++) {
      const x = Math.floor(rand() * 508);
      const y = Math.floor(rand() * 252);
      const w = 1 + Math.floor(rand() * 5);
      const h = 1 + Math.floor(rand() * 3);
      const pick = rand();
      if (pick > 0.85) {
        ctx.fillStyle = '#fff5d6'; // bright ivory-white core tower lights
      } else if (pick > 0.35) {
        ctx.fillStyle = '#ffbe55'; // rich warm golden-amber windows
      } else {
        ctx.fillStyle = '#d97724'; // deep amber industrial glow
      }
      ctx.fillRect(x, y, w, h);
    }

    // Dark structural cross-girders slicing across the city grid for megastructure scale
    ctx.fillStyle = 'rgba(10, 12, 20, 0.82)';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(i * 64, 0, 5, 256);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMacroversalStarshipMonument(
  primary: THREE.Color,
  secondary: THREE.Color,
  glowTexture: THREE.Texture
): THREE.Group {
  const shipHullGroup = new THREE.Group();
  shipHullGroup.name = 'starship_hull';

  const cityTex = createCitadelCityLightsTexture();

  // Armored Dark Slate-Titanium Hull Materials (matching the reference's cool dark gunmetal)
  const hullDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a3144,
    emissive: 0x0f1422,
    emissiveIntensity: 0.25,
    metalness: 0.88,
    roughness: 0.28,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25
  });

  const hullMidMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b445e,
    emissive: 0x161c2e,
    emissiveIntensity: 0.28,
    metalness: 0.85,
    roughness: 0.24,
    clearcoat: 0.5
  });

  const hullDeepTrimMat = new THREE.MeshStandardMaterial({
    color: 0x181d2b,
    emissive: 0x090c14,
    emissiveIntensity: 0.2,
    metalness: 0.92,
    roughness: 0.35
  });

  // Glowing Warm Golden-Amber Cityscape Material (interior ring + ward inner decks)
  const cityDeckMat = new THREE.MeshStandardMaterial({
    color: 0x2b241c,
    map: cityTex,
    emissive: 0xffb84d,
    emissiveMap: cityTex,
    emissiveIntensity: 1.45,
    metalness: 0.35,
    roughness: 0.42,
    side: THREE.DoubleSide
  });

  // Subtle Warm Amber Trim Strips along arm flanks
  const armLightStripMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xf59e0b,
    emissiveMap: cityTex,
    emissiveIntensity: 1.55,
    metalness: 0.2,
    roughness: 0.3
  });

  // Pale Lavender-Silver Glassy Canopy / Dome Material (top-right dome in reference)
  const canopyGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc7d2fe,
    emissive: 0x6366f1,
    emissiveIntensity: 0.38,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.78
  });

  // ==================== 1. AFT PRESIDIUM HABITAT RING (z = -1.65) ====================
  const ringZ = -1.65;
  const ringRadius = 1.42;
  const ringGroup = new THREE.Group();
  ringGroup.position.z = ringZ;

  // Outer Heavy Armored Ring Hull
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius, 0.21, 18, 56),
    hullDarkMat
  );
  ringGroup.add(outerRing);

  // Forward & Aft Chamfered Metallic Bezel Rings
  [-0.22, 0.22].forEach((zOff) => {
    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(ringRadius - 0.04, 0.065, 12, 48),
      hullMidMat
    );
    bezel.position.z = zOff;
    ringGroup.add(bezel);
  });

  // Inner Illuminated Presidium City Cylinder (curved golden cityscape inside the ring!)
  const ringCityCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(ringRadius - 0.14, ringRadius - 0.14, 0.72, 48, 1, true),
    cityDeckMat
  );
  ringCityCylinder.rotation.x = Math.PI / 2;
  ringGroup.add(ringCityCylinder);

  // Glowing Golden Inner Rim Halo Strip inside the Presidium Ring
  const innerRimGlow = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius - 0.15, 0.032, 10, 56),
    new THREE.MeshBasicMaterial({
      color: 0xffd78a,
      transparent: true,
      opacity: 0.85
    })
  );
  innerRimGlow.position.z = 0.24;
  ringGroup.add(innerRimGlow);

  // 20 Structural Radial Ribs & Docking Clamps around the Presidium Ring
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.62), hullDeepTrimMat);
    rib.position.set(Math.cos(a) * (ringRadius + 0.08), Math.sin(a) * (ringRadius + 0.08), 0);
    rib.rotation.z = a + Math.PI / 2;
    ringGroup.add(rib);
  }

  // Aft Curved Illuminated City Flanges behind the Ring (right-side glowing wings in reference)
  const aftFlangeMat = cityDeckMat.clone();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(
        ringRadius + 0.42,
        ringRadius + 0.28,
        0.58,
        10,
        1,
        true,
        -0.36,
        0.72
      ),
      aftFlangeMat
    );
    flange.rotation.x = Math.PI / 2;
    flange.rotation.y = a;
    flange.position.z = -0.45;
    ringGroup.add(flange);

    // Armored Outer Backing Cap over each Aft Flange
    const flangeCap = new THREE.Mesh(
      new THREE.CylinderGeometry(
        ringRadius + 0.46,
        ringRadius + 0.34,
        0.62,
        10,
        1,
        true,
        -0.38,
        0.76
      ),
      hullDarkMat
    );
    flangeCap.rotation.x = Math.PI / 2;
    flangeCap.rotation.y = a;
    flangeCap.position.z = -0.46;
    ringGroup.add(flangeCap);
  }

  // Signature Slender White-Silver Citadel Tower Spire piercing radially into the Ring Center!
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.9,
    metalness: 0.7,
    roughness: 0.15
  });
  const spireLength = ringRadius * 1.18;
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.075, spireLength, 10),
    spireMat
  );
  // Angle from bottom-left rim up into the center hub (matching the reference diagonal needle)
  const spireAngle = -Math.PI * 0.68;
  spire.position.set(
    Math.cos(spireAngle) * (ringRadius - spireLength * 0.48),
    Math.sin(spireAngle) * (ringRadius - spireLength * 0.48),
    0.04
  );
  spire.rotation.z = spireAngle + Math.PI / 2;
  ringGroup.add(spire);

  // Subtle Luminous Core Beacon at the Spire Tip
  const spireBeacon = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xe0e7ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  spireBeacon.scale.set(0.75, 0.75, 1);
  spireBeacon.position.set(0, 0, 0.06);
  ringGroup.add(spireBeacon);

  // Soft Pale Lavender-Blue Atmospheric Halo behind the Presidium Ring (matching reference mist)
  const ringNebulaAura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xa5b4fc,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  ringNebulaAura.scale.set(6.2, 6.2, 1);
  ringNebulaAura.position.set(0, 0, -0.55);
  ringGroup.add(ringNebulaAura);

  shipHullGroup.add(ringGroup);

  // ==================== 2. FIVE SCULPTED FORWARD WARD ARMS (+Z) ====================
  // 5 long graceful curved armored hull petals extending forward from the Presidium Ring
  const armCount = 5;
  for (let i = 0; i < armCount; i++) {
    const armAngle = (i / armCount) * Math.PI * 2 + Math.PI / 2; // Top arm sits cleanly at dorsal 12 o'clock
    const armPivot = new THREE.Group();
    armPivot.rotation.z = armAngle;

    const armRadialDist = ringRadius + 0.08;

    // 2A. Sculpted Armored Hinge Knuckle / Shoulder Cowl anchoring the arm to the Ring
    const shoulderCowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.56, 0.92, 10),
      hullMidMat
    );
    shoulderCowl.rotation.x = Math.PI / 2;
    shoulderCowl.scale.set(1.25, 0.65, 1);
    shoulderCowl.position.set(armRadialDist + 0.06, 0, ringZ + 0.55);
    armPivot.add(shoulderCowl);

    // Armored Shoulder Fin/Shield Cheek Plates (rounded gunmetal shield flanking the ring hinge)
    const shoulderShield = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 12, 10),
      hullDarkMat
    );
    shoulderShield.scale.set(0.65, 1.38, 1.35);
    shoulderShield.position.set(armRadialDist + 0.14, 0, ringZ + 0.42);
    armPivot.add(shoulderShield);

    // 2B. Multi-Segment Tapered Sweeping Ward Arm (extending from z = -1.0 to z = +3.15)
    const segSpecs: { z: number; len: number; width: number; thick: number; rOffset: number }[] = [
      { z: -0.55, len: 1.15, width: 0.86, thick: 0.34, rOffset: 0.06 },
      { z: 0.52, len: 1.18, width: 0.78, thick: 0.3, rOffset: 0.02 },
      { z: 1.56, len: 1.1, width: 0.6, thick: 0.24, rOffset: -0.06 },
      { z: 2.48, len: 0.92, width: 0.36, thick: 0.16, rOffset: -0.18 }
    ];

    segSpecs.forEach((seg, sIdx) => {
      // Main Armored Outer Hull Segment
      const outerHull = new THREE.Mesh(
        new THREE.BoxGeometry(seg.thick, seg.width, seg.len),
        sIdx % 2 === 0 ? hullDarkMat : hullMidMat
      );
      outerHull.position.set(armRadialDist + seg.rOffset, 0, seg.z);
      // Slight graceful inward aerodynamic taper toward forward prow
      outerHull.rotation.y = sIdx >= 2 ? 0.12 : 0.04;
      armPivot.add(outerHull);

      // Raised Central Spine Ridge along outer face of the arm
      const ridge = new THREE.Mesh(
        new THREE.BoxGeometry(seg.thick * 0.55, seg.width * 0.34, seg.len * 0.98),
        hullDeepTrimMat
      );
      ridge.position.set(armRadialDist + seg.rOffset + seg.thick * 0.45, 0, seg.z);
      ridge.rotation.y = sIdx >= 2 ? 0.12 : 0.04;
      armPivot.add(ridge);

      // Illuminated Inner Golden-Amber City Deck facing the central axis
      const innerCityPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, seg.width * 0.84, seg.len * 0.96),
        cityDeckMat
      );
      innerCityPlate.position.set(
        armRadialDist + seg.rOffset - seg.thick * 0.48,
        0,
        seg.z
      );
      innerCityPlate.rotation.y = sIdx >= 2 ? 0.12 : 0.04;
      armPivot.add(innerCityPlate);

      // Glowing Amber Window Seam Trenches along BOTH sides (flanks) of each arm!
      [-1, 1].forEach((sideSign) => {
        const flankSeam = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.04, seg.len * 0.94),
          armLightStripMat
        );
        flangePositionHelper(flankSeam, armRadialDist + seg.rOffset - 0.02, sideSign * (seg.width * 0.49), seg.z);
        flankSeam.rotation.y = sIdx >= 2 ? 0.12 : 0.04;
        armPivot.add(flankSeam);
      });
    });

    // 2C. Sleek Pointed Curved Armored Prow Tip (+Z) with subtle inward hook (like reference tips)
    const prowTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.95, 4),
      hullMidMat
    );
    prowTip.rotation.x = Math.PI / 2;
    prowTip.rotation.z = Math.PI / 4;
    prowTip.scale.set(0.75, 1.0, 1.3);
    prowTip.position.set(armRadialDist - 0.31, 0, 3.22);
    armPivot.add(prowTip);

    // Delicate Curved Antenna / Prow Hook Fin at tip
    const prowHook = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.36),
      hullDeepTrimMat
    );
    prowHook.position.set(armRadialDist - 0.36, 0, 3.36);
    prowHook.rotation.y = 0.45;
    armPivot.add(prowHook);

    // 2D. Translucent Pale-Blue Observation Canopy Dome perched on the Top Dorsal Arm's Ring Base
    if (i === 0) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        canopyGlassMat
      );
      dome.rotation.z = -Math.PI / 2;
      dome.scale.set(1.25, 0.85, 1.65);
      dome.position.set(armRadialDist + 0.18, 0, ringZ + 0.22);
      armPivot.add(dome);
    }

    shipHullGroup.add(armPivot);
  }

  // ==================== 3. SUBTLE RING DRIVE THRUSTERS (COMPATIBLE WITH FLIGHT WAKE) ====================
  // Preserves thruster_flame_L and thruster_flame_R names for smooth pulsing in CosmicLoreMap animation loop
  [-0.72, 0.72].forEach((xOff, idx) => {
    const flameCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 1.35, 10),
      new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0xe0e7ff : 0xfde68a,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    flameCone.name = idx === 0 ? 'thruster_flame_L' : 'thruster_flame_R';
    flameCone.rotation.x = -Math.PI / 2;
    flameCone.position.set(xOff, 0, ringZ - 1.05);
    shipHullGroup.add(flameCone);
  });

  // Slightly refine overall scale so the 5-arm megastructure reads majestically on the 3D map
  shipHullGroup.scale.setScalar(1.08);
  // Store colors on userData just in case any inspection needs them
  shipHullGroup.userData.primaryColor = primary.clone();
  shipHullGroup.userData.secondaryColor = secondary.clone();

  return shipHullGroup;
}

function flangePositionHelper(mesh: THREE.Object3D, x: number, y: number, z: number) {
  mesh.position.set(x, y, z);
}

