import * as THREE from 'three';
import {
  createCheckeredTexture,
  createCurbTexture,
  createGroundTexture,
  createRoadTexture,
  createSkyDomeTexture,
  createSoftParticleTexture,
} from '../textures';
import { TrackSampler } from '../tracks';
import { TrackSpec } from '../types';

export interface CoinCollectible {
  mesh: THREE.Group;
  position: THREE.Vector3;
  active: boolean;
  respawnTimer: number;
}

export interface BoostPad {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  mesh: THREE.Mesh;
}

export interface BuiltTrackWorld {
  group: THREE.Group;
  sampler: TrackSampler;
  coins: CoinCollectible[];
  boostPads: BoostPad[];
  animatedWater?: THREE.Mesh;
  waterfallMeshes: THREE.Mesh[];
  snowParticles?: THREE.Points;
  startLights: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export function buildTrackWorld(
  spec: TrackSpec,
  sampler: TrackSampler,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  isCoinRush: boolean,
): BuiltTrackWorld {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackD = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Sky Dome
  const skyTex = trackD(createSkyDomeTexture(spec.skyTop, spec.skyHorizon));
  const skyGeo = trackD(new THREE.SphereGeometry(680, 24, 16));
  const skyMat = trackD(
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(70, -40, 0);
  group.add(skyDome);

  // 2. Expansive Ground Terrain Plane
  const groundTex = trackD(createGroundTexture(spec.id, spec.groundColor, maxAnisotropy));
  const groundGeo = trackD(new THREE.PlaneGeometry(1400, 1400, 32, 32));
  groundGeo.rotateX(-Math.PI / 2);
  // Subtle perimeter rolling hills away from the road
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const z = gPos.getZ(i);
    const distFromCenter = Math.hypot(x - 75, z);
    if (distFromCenter > 220) {
      const hill =
        Math.sin(x * 0.022) * Math.cos(z * 0.022) * 14 +
        Math.min(28, (distFromCenter - 220) * 0.14);
      gPos.setY(i, hill - 1.2);
    } else {
      gPos.setY(i, -0.65);
    }
  }
  groundGeo.computeVertexNormals();
  const groundMat = trackD(
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Beach ocean surround
  let animatedWater: THREE.Mesh | undefined;
  if (spec.id === 'beach_racing') {
    const waterGeo = trackD(new THREE.PlaneGeometry(1400, 1400, 36, 36));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = trackD(
      new THREE.MeshPhysicalMaterial({
        color: 0x06b6d4,
        roughness: 0.18,
        metalness: 0.12,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.88,
      }),
    );
    animatedWater = new THREE.Mesh(waterGeo, waterMat);
    animatedWater.position.y = -0.35;
    group.add(animatedWater);
    // Elevate sandy island slightly so water rings outside
    groundMesh.position.y = 0.25;
  }

  // 3. Continuous 3D Road Ribbon + Curbs + Skirt
  const segCount = sampler.sampleCount;
  const halfW = spec.roadWidth * 0.5;
  const curbW = 1.25;

  const roadPositions: number[] = [];
  const roadNormals: number[] = [];
  const roadUVs: number[] = [];
  const roadIndices: number[] = [];

  const curbPositions: number[] = [];
  const curbNormals: number[] = [];
  const curbUVs: number[] = [];
  const curbIndices: number[] = [];

  const skirtPositions: number[] = [];
  const skirtNormals: number[] = [];
  const skirtIndices: number[] = [];

  const lengthPerSeg = sampler.totalLength / segCount;

  for (let i = 0; i <= segCount; i++) {
    const s = sampler.samples[i % segCount];
    const vCoord = (i * lengthPerSeg) / 14;

    const leftEdge = s.point.clone().addScaledVector(s.right, -halfW);
    const rightEdge = s.point.clone().addScaledVector(s.right, halfW);

    roadPositions.push(leftEdge.x, leftEdge.y + 0.04, leftEdge.z);
    roadPositions.push(rightEdge.x, rightEdge.y + 0.04, rightEdge.z);
    roadNormals.push(0, 1, 0, 0, 1, 0);
    roadUVs.push(0, vCoord, 1, vCoord);

    // Left & right curbs
    const leftOuter = s.point.clone().addScaledVector(s.right, -(halfW + curbW));
    const rightOuter = s.point.clone().addScaledVector(s.right, halfW + curbW);

    // 4 vertices per ring: [leftOuter, leftEdge, rightEdge, rightOuter]
    curbPositions.push(leftOuter.x, leftOuter.y + 0.09, leftOuter.z);
    curbPositions.push(leftEdge.x, leftEdge.y + 0.07, leftEdge.z);
    curbPositions.push(rightEdge.x, rightEdge.y + 0.07, rightEdge.z);
    curbPositions.push(rightOuter.x, rightOuter.y + 0.09, rightOuter.z);
    curbNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    const cv = (i * lengthPerSeg) / 6;
    curbUVs.push(0, cv, 1, cv, 0, cv, 1, cv);

    // Road embankment skirt down to terrain
    skirtPositions.push(leftOuter.x, leftOuter.y + 0.08, leftOuter.z);
    skirtPositions.push(leftOuter.x - s.right.x * 2.4, -2.5, leftOuter.z - s.right.z * 2.4);
    skirtPositions.push(rightOuter.x, rightOuter.y + 0.08, rightOuter.z);
    skirtPositions.push(rightOuter.x + s.right.x * 2.4, -2.5, rightOuter.z + s.right.z * 2.4);
    skirtNormals.push(-s.right.x, 0.4, -s.right.z, -s.right.x, 0.4, -s.right.z);
    skirtNormals.push(s.right.x, 0.4, s.right.z, s.right.x, 0.4, s.right.z);

    if (i < segCount) {
      const r0 = i * 2;
      roadIndices.push(r0, r0 + 1, r0 + 2, r0 + 1, r0 + 3, r0 + 2);

      const c0 = i * 4;
      curbIndices.push(c0, c0 + 1, c0 + 4, c0 + 1, c0 + 5, c0 + 4);
      curbIndices.push(c0 + 2, c0 + 3, c0 + 6, c0 + 3, c0 + 7, c0 + 6);

      const s0 = i * 4;
      skirtIndices.push(s0, s0 + 4, s0 + 1, s0 + 1, s0 + 4, s0 + 5);
      skirtIndices.push(s0 + 2, s0 + 3, s0 + 6, s0 + 3, s0 + 7, s0 + 6);
    }
  }

  const roadGeo = trackD(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUVs, 2));
  roadGeo.setIndex(roadIndices);

  const roadTex = trackD(createRoadTexture(spec.id, spec.roadColor, maxAnisotropy));
  const roadMat = trackD(
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: spec.id === 'snow_mountain' ? 0.34 : 0.78,
      metalness: spec.id === 'snow_mountain' ? 0.15 : 0.05,
    }),
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const curbGeo = trackD(new THREE.BufferGeometry());
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
  curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNormals, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUVs, 2));
  curbGeo.setIndex(curbIndices);
  const curbTex = trackD(createCurbTexture(spec.curbColorA, spec.curbColorB, maxAnisotropy));
  const curbMat = trackD(new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.6 }));
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  const skirtGeo = trackD(new THREE.BufferGeometry());
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPositions, 3));
  skirtGeo.setAttribute('normal', new THREE.Float32BufferAttribute(skirtNormals, 3));
  skirtGeo.setIndex(skirtIndices);
  const skirtMat = trackD(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.groundColor).multiplyScalar(0.85),
      roughness: 0.9,
    }),
  );
  group.add(new THREE.Mesh(skirtGeo, skirtMat));

  // 4. Start/Finish Line Strip + Gantry Arch + Countdown Lights
  const startSample = sampler.getSampleAtT(0);
  const checkerTex = trackD(createCheckeredTexture(maxAnisotropy));
  const finishStripGeo = trackD(new THREE.PlaneGeometry(spec.roadWidth, 4.2));
  finishStripGeo.rotateX(-Math.PI / 2);
  const finishStripMat = trackD(
    new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const finishStrip = new THREE.Mesh(finishStripGeo, finishStripMat);
  finishStrip.position.copy(startSample.point).setY(startSample.point.y + 0.065);
  finishStrip.rotation.y = Math.atan2(-startSample.tangent.x, -startSample.tangent.z);
  group.add(finishStrip);

  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(startSample.point);
  gantryGroup.rotation.y = Math.atan2(-startSample.tangent.x, -startSample.tangent.z);
  const pillarGeo = trackD(new THREE.CylinderGeometry(0.55, 0.7, 7.6, 12));
  const pillarMat = trackD(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2 }),
  );
  [-halfW - 1.1, halfW + 1.1].forEach((px) => {
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(px, 3.8, 0);
    pillar.castShadow = !isSoftwareGl;
    gantryGroup.add(pillar);
  });
  const bannerGeo = trackD(new THREE.BoxGeometry(spec.roadWidth + 3.2, 2.0, 0.9));
  const bannerMat = trackD(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentHex),
      roughness: 0.3,
      metalness: 0.2,
    }),
  );
  const banner = new THREE.Mesh(bannerGeo, bannerMat);
  banner.position.set(0, 7.4, 0);
  gantryGroup.add(banner);

  const checkStrip = new THREE.Mesh(
    trackD(new THREE.BoxGeometry(spec.roadWidth + 2.6, 0.7, 0.96)),
    trackD(new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.4 })),
  );
  checkStrip.position.set(0, 6.2, 0);
  gantryGroup.add(checkStrip);

  const startLights: THREE.MeshStandardMaterial[] = [];
  const lightGeo = trackD(new THREE.SphereGeometry(0.38, 12, 12));
  [-2.0, 0, 2.0].forEach((lx) => {
    const lMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x000000,
        emissiveIntensity: 1.5,
      }),
    );
    const bulb = new THREE.Mesh(lightGeo, lMat);
    bulb.position.set(lx, 5.4, 0.52);
    gantryGroup.add(bulb);
    startLights.push(lMat);
  });
  group.add(gantryGroup);

  // Subtle Checkpoint Arches at t = 0.25, 0.50, 0.75
  const cpMat = trackD(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentHex),
      roughness: 0.4,
      transparent: true,
      opacity: 0.85,
    }),
  );
  [0.25, 0.5, 0.75].forEach((cpT) => {
    const s = sampler.getSampleAtT(cpT);
    const cpGroup = new THREE.Group();
    cpGroup.position.copy(s.point);
    cpGroup.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z);
    const postGeo = trackD(new THREE.CylinderGeometry(0.26, 0.32, 5.2, 10));
    [-halfW - 0.9, halfW + 0.9].forEach((px) => {
      const p = new THREE.Mesh(postGeo, cpMat);
      p.position.set(px, 2.6, 0);
      cpGroup.add(p);
    });
    const archBar = new THREE.Mesh(
      trackD(new THREE.BoxGeometry(spec.roadWidth + 2.0, 0.55, 0.35)),
      cpMat,
    );
    archBar.position.set(0, 5.2, 0);
    cpGroup.add(archBar);
    group.add(cpGroup);
  });

  // 5. Speed Boost Pads on Track
  const boostPads: BoostPad[] = [];
  const boostGeo = trackD(new THREE.PlaneGeometry(4.2, 6.2));
  boostGeo.rotateX(-Math.PI / 2);
  const boostMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const boostTs = [0.14, 0.38, 0.62, 0.84];
  boostTs.forEach((bt, idx) => {
    const s = sampler.getSampleAtT(bt);
    const offset = idx % 2 === 0 ? -3.4 : 3.4;
    const pos = s.point.clone().addScaledVector(s.right, offset);
    const pad = new THREE.Mesh(boostGeo, boostMat);
    pad.position.set(pos.x, pos.y + 0.08, pos.z);
    pad.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z);
    group.add(pad);
    boostPads.push({ position: pos, tangent: s.tangent.clone(), mesh: pad });
  });

  // 6. Collectible Golden Coins along Track
  const coins: CoinCollectible[] = [];
  const coinGeo = trackD(new THREE.CylinderGeometry(0.82, 0.82, 0.2, 18));
  coinGeo.rotateX(Math.PI / 2);
  const coinInnerGeo = trackD(new THREE.CylinderGeometry(0.54, 0.54, 0.24, 14));
  coinInnerGeo.rotateX(Math.PI / 2);
  const coinMat = trackD(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.18,
    }),
  );

  const coinCount = isCoinRush ? 42 : 20;
  for (let i = 0; i < coinCount; i++) {
    const t = ((i + 0.5) / coinCount) * 0.92 + 0.04;
    const s = sampler.getSampleAtT(t);
    const lane = ((i % 3) - 1) * 4.2;
    const pos = s.point.clone().addScaledVector(s.right, lane);
    pos.y += 1.05;

    const cGroup = new THREE.Group();
    const rim = new THREE.Mesh(coinGeo, coinMat);
    const core = new THREE.Mesh(coinInnerGeo, coinMat);
    cGroup.add(rim, core);
    cGroup.position.copy(pos);
    group.add(cGroup);
    coins.push({ mesh: cGroup, position: pos, active: true, respawnTimer: 0 });
  }

  // 7. Biome-Specific 3D Landmarks & Instanced Scenery (Zero box walls!)
  const waterfallMeshes: THREE.Mesh[] = [];
  let snowParticles: THREE.Points | undefined;

  const isNearTrack = (x: number, z: number, minClearance: number): boolean => {
    const minSq = minClearance * minClearance;
    for (let i = 0; i < sampler.sampleCount; i += 3) {
      const p = sampler.samples[i].point;
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  };

  const propCount = 85;
  const dummy = new THREE.Object3D();

  if (spec.id === 'baby_city') {
    // Colorful Toy-Block Skyscrapers & Street Trees
    const bGeo = trackD(new THREE.BoxGeometry(1, 1, 1));
    bGeo.translate(0, 0.5, 0);
    const bMat = trackD(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1 }));
    const buildings = new THREE.InstancedMesh(bGeo, bMat, 55);
    buildings.castShadow = !isSoftwareGl;
    buildings.receiveShadow = true;

    const palette = [0xef4444, 0x3b82f6, 0xfacc15, 0xec4899, 0x22c55e, 0xa855f7, 0xf97316];
    let placed = 0;
    for (let attempt = 0; attempt < 500 && placed < 55; attempt++) {
      const x = -90 + Math.random() * 340;
      const z = -240 + Math.random() * 480;
      if (isNearTrack(x, z, halfW + 14)) continue;
      const w = 9 + Math.random() * 12;
      const h = 14 + Math.random() * 34;
      const d = 9 + Math.random() * 12;
      dummy.position.set(x, -0.6, z);
      dummy.scale.set(w, h, d);
      dummy.rotation.set(0, Math.random() * 0.4, 0);
      dummy.updateMatrix();
      buildings.setMatrixAt(placed, dummy.matrix);
      buildings.setColorAt(placed, new THREE.Color(palette[placed % palette.length]));
      placed++;
    }
    buildings.count = placed;
    buildings.instanceMatrix.needsUpdate = true;
    if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
    buildings.computeBoundingSphere();
    group.add(buildings);

    // Park lollipop trees
    const trunkGeo = trackD(new THREE.CylinderGeometry(0.45, 0.65, 3.2, 8));
    trunkGeo.translate(0, 1.6, 0);
    const crownGeo = trackD(new THREE.SphereGeometry(2.4, 12, 10));
    crownGeo.translate(0, 4.4, 0);
    const trunks = new THREE.InstancedMesh(
      trunkGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })),
      45,
    );
    const crowns = new THREE.InstancedMesh(
      crownGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 })),
      45,
    );
    let tp = 0;
    for (let attempt = 0; attempt < 400 && tp < 45; attempt++) {
      const x = -70 + Math.random() * 300;
      const z = -220 + Math.random() * 440;
      if (isNearTrack(x, z, halfW + 7)) continue;
      const sc = 0.85 + Math.random() * 0.45;
      dummy.position.set(x, -0.6, z);
      dummy.scale.setScalar(sc);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(tp, dummy.matrix);
      crowns.setMatrixAt(tp, dummy.matrix);
      crowns.setColorAt(tp, new THREE.Color().setHSL(0.34 + (Math.random() - 0.5) * 0.05, 0.72, 0.45));
      tp++;
    }
    trunks.count = tp;
    crowns.count = tp;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    group.add(trunks, crowns);
  } else if (spec.id === 'cartoon_jungle') {
    // Lush Jungle Trees + Waterfalls on Cliff Rock
    const trunkGeo = trackD(new THREE.CylinderGeometry(0.55, 0.9, 5.0, 8));
    trunkGeo.translate(0, 2.5, 0);
    const canopyGeo = trackD(new THREE.DodecahedronGeometry(3.4, 1));
    canopyGeo.translate(0, 6.2, 0);
    const trunks = new THREE.InstancedMesh(
      trunkGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })),
      propCount,
    );
    const canopies = new THREE.InstancedMesh(
      canopyGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 })),
      propCount,
    );
    let placed = 0;
    for (let attempt = 0; attempt < 600 && placed < propCount; attempt++) {
      const x = -80 + Math.random() * 320;
      const z = -230 + Math.random() * 460;
      if (isNearTrack(x, z, halfW + 8)) continue;
      const sc = 0.8 + Math.random() * 0.75;
      dummy.position.set(x, -0.6, z);
      dummy.scale.setScalar(sc);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      canopies.setMatrixAt(placed, dummy.matrix);
      canopies.setColorAt(
        placed,
        new THREE.Color().setHSL(0.32 + (Math.random() - 0.5) * 0.08, 0.78, 0.35 + Math.random() * 0.14),
      );
      placed++;
    }
    trunks.count = placed;
    canopies.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    group.add(trunks, canopies);

    // Scenic Twin Waterfalls Cliff inside infield
    const cliffMat = trackD(new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 }));
    const waterFallMat = trackD(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.4,
        roughness: 0.15,
      }),
    );
    [
      [58, -45],
      [68, 70],
    ].forEach(([cx, cz]) => {
      if (isNearTrack(cx, cz, halfW + 9)) return;
      const cliff = new THREE.Mesh(trackD(new THREE.ConeGeometry(16, 26, 7)), cliffMat);
      cliff.position.set(cx, 12, cz);
      group.add(cliff);

      const wf = new THREE.Mesh(trackD(new THREE.BoxGeometry(5.5, 22, 1.4)), waterFallMat);
      wf.position.set(cx, 11, cz + 6.5);
      wf.rotation.x = -0.22;
      group.add(wf);
      waterfallMeshes.push(wf);
    });
  } else if (spec.id === 'candy_land') {
    // Giant Lollipops & Candy Canes
    const stickGeo = trackD(new THREE.CylinderGeometry(0.35, 0.35, 6.5, 10));
    stickGeo.translate(0, 3.25, 0);
    const candyGeo = trackD(new THREE.CylinderGeometry(2.6, 2.6, 0.9, 20));
    candyGeo.rotateX(Math.PI / 2);
    candyGeo.translate(0, 7.6, 0);

    const sticks = new THREE.InstancedMesh(
      stickGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })),
      propCount,
    );
    const candies = new THREE.InstancedMesh(
      candyGeo,
      trackD(
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.18,
          clearcoat: 1.0,
        }),
      ),
      propCount,
    );
    const candyPalette = [0xf43f5e, 0xec4899, 0x38bdf8, 0xfacc15, 0xa855f7, 0x4ade80];
    let placed = 0;
    for (let attempt = 0; attempt < 600 && placed < propCount; attempt++) {
      const x = -80 + Math.random() * 320;
      const z = -230 + Math.random() * 460;
      if (isNearTrack(x, z, halfW + 7.5)) continue;
      const sc = 0.8 + Math.random() * 0.65;
      dummy.position.set(x, -0.6, z);
      dummy.scale.setScalar(sc);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.updateMatrix();
      sticks.setMatrixAt(placed, dummy.matrix);
      candies.setMatrixAt(placed, dummy.matrix);
      candies.setColorAt(placed, new THREE.Color(candyPalette[placed % candyPalette.length]));
      placed++;
    }
    sticks.count = placed;
    candies.count = placed;
    sticks.instanceMatrix.needsUpdate = true;
    candies.instanceMatrix.needsUpdate = true;
    if (candies.instanceColor) candies.instanceColor.needsUpdate = true;
    sticks.computeBoundingSphere();
    candies.computeBoundingSphere();
    group.add(sticks, candies);
  } else if (spec.id === 'beach_racing') {
    // Leaning Palm Trees & Colorful Beach Umbrellas
    const trunkGeo = trackD(new THREE.CylinderGeometry(0.32, 0.58, 7.2, 8));
    trunkGeo.translate(0, 3.6, 0);
    trunkGeo.rotateZ(0.14);
    const frondGeo = trackD(new THREE.ConeGeometry(3.4, 2.2, 7));
    frondGeo.translate(-0.9, 7.2, 0);

    const trunks = new THREE.InstancedMesh(
      trunkGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })),
      65,
    );
    const fronds = new THREE.InstancedMesh(
      frondGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 })),
      65,
    );
    let placed = 0;
    for (let attempt = 0; attempt < 550 && placed < 65; attempt++) {
      const x = -70 + Math.random() * 310;
      const z = -220 + Math.random() * 440;
      if (isNearTrack(x, z, halfW + 7.5)) continue;
      const sc = 0.85 + Math.random() * 0.5;
      dummy.position.set(x, -0.2, z);
      dummy.scale.setScalar(sc);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      fronds.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = placed;
    fronds.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    fronds.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    fronds.computeBoundingSphere();
    group.add(trunks, fronds);

    // Classic Red & White Lighthouse Landmark
    const lh = new THREE.Group();
    lh.position.set(78, 0, -25);
    if (!isNearTrack(78, -25, halfW + 10)) {
      const tower = new THREE.Mesh(
        trackD(new THREE.CylinderGeometry(2.6, 4.2, 22, 14)),
        trackD(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 })),
      );
      tower.position.y = 11;
      const band = new THREE.Mesh(
        trackD(new THREE.CylinderGeometry(3.2, 3.6, 6, 14)),
        trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })),
      );
      band.position.y = 12;
      const lamp = new THREE.Mesh(
        trackD(new THREE.SphereGeometry(2.2, 14, 14)),
        trackD(new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.5 })),
      );
      lamp.position.y = 23;
      lh.add(tower, band, lamp);
      group.add(lh);
    }
  } else if (spec.id === 'snow_mountain') {
    // Snow-Dusted Pine Trees + Towering Alpine Peaks + Falling Snow Particles
    const trunkGeo = trackD(new THREE.CylinderGeometry(0.42, 0.68, 3.5, 8));
    trunkGeo.translate(0, 1.75, 0);
    const pineGeo = trackD(new THREE.ConeGeometry(2.9, 7.6, 9));
    pineGeo.translate(0, 6.2, 0);
    const capGeo = trackD(new THREE.ConeGeometry(1.7, 3.6, 9));
    capGeo.translate(0, 8.3, 0);

    const trunks = new THREE.InstancedMesh(
      trunkGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 })),
      propCount,
    );
    const pines = new THREE.InstancedMesh(
      pineGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.8 })),
      propCount,
    );
    const caps = new THREE.InstancedMesh(
      capGeo,
      trackD(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })),
      propCount,
    );

    let placed = 0;
    for (let attempt = 0; attempt < 600 && placed < propCount; attempt++) {
      const x = -80 + Math.random() * 320;
      const z = -230 + Math.random() * 460;
      if (isNearTrack(x, z, halfW + 7.5)) continue;
      const sc = 0.8 + Math.random() * 0.7;
      dummy.position.set(x, -0.5, z);
      dummy.scale.setScalar(sc);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      pines.setMatrixAt(placed, dummy.matrix);
      caps.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunks.count = placed;
    pines.count = placed;
    caps.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    pines.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    pines.computeBoundingSphere();
    caps.computeBoundingSphere();
    group.add(trunks, pines, caps);

    // Distant Alpine Mountain Ring
    const mtnMat = trackD(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }));
    const snowTipMat = trackD(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const dist = 250 + (i % 3) * 35;
      const mx = 75 + Math.cos(ang) * dist;
      const mz = Math.sin(ang) * dist;
      const h = 48 + (i % 4) * 18;
      const mtn = new THREE.Mesh(trackD(new THREE.ConeGeometry(34, h, 7)), mtnMat);
      mtn.position.set(mx, h * 0.5 - 2, mz);
      const tip = new THREE.Mesh(trackD(new THREE.ConeGeometry(16, h * 0.45, 7)), snowTipMat);
      tip.position.set(mx, h * 0.78 - 2, mz);
      group.add(mtn, tip);
    }

    // Falling Snow Particles
    const snowCount = 700;
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = -100 + Math.random() * 360;
      snowPos[i * 3 + 1] = Math.random() * 60;
      snowPos[i * 3 + 2] = -240 + Math.random() * 480;
    }
    const snowGeo = trackD(new THREE.BufferGeometry());
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowTex = trackD(createSoftParticleTexture());
    const snowMat = trackD(
      new THREE.PointsMaterial({
        size: 1.1,
        map: snowTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    snowParticles = new THREE.Points(snowGeo, snowMat);
    group.add(snowParticles);
  }

  return {
    group,
    sampler,
    coins,
    boostPads,
    animatedWater,
    waterfallMeshes,
    snowParticles,
    startLights,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
