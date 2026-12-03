import * as THREE from 'three';
import { CarSpec } from '../types';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheels: THREE.Object3D[];
  steeringWheel: THREE.Object3D;
  driverGroup: THREE.Group;
  driverHead: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  flameCones: THREE.Mesh[];
  brakeLights: THREE.MeshStandardMaterial;
  policeLights?: { red: THREE.MeshStandardMaterial; blue: THREE.MeshStandardMaterial };
  paintMaterial: THREE.MeshPhysicalMaterial;
  helmetMaterial: THREE.MeshPhysicalMaterial;
}

export function buildBabyCarModel(
  spec: CarSpec,
  shadowTexture: THREE.Texture,
  options?: {
    customBodyColor?: string;
    customHelmetColor?: string;
    castShadow?: boolean;
  },
): CarRig {
  const bodyColor = options?.customBodyColor ?? spec.defaultColor;
  const helmetColor = options?.customHelmetColor ?? spec.driverHelmetColor;
  const castShadow = options?.castShadow ?? true;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isMonster = spec.bodyStyle === 'monster';
  const isFiretruck = spec.bodyStyle === 'firetruck';
  const isPolice = spec.bodyStyle === 'police';
  const isGolden = spec.bodyStyle === 'golden';
  const isLambo = spec.bodyStyle === 'lambo';
  const isPink = spec.bodyStyle === 'pink_cute';

  const wheelRadius = isMonster ? 0.64 : isFiretruck ? 0.48 : 0.42;
  const wheelWidth = isMonster ? 0.48 : 0.32;
  const chassisClearance = isMonster ? 0.52 : 0.24;

  // Ground contact shadow plane
  const shadowGeo = new THREE.PlaneGeometry(3.4, 5.1);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Materials with strong roughness/metalness contrast
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bodyColor),
    metalness: isGolden ? 0.85 : 0.35,
    roughness: isGolden ? 0.16 : 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const accentMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.accentColor),
    metalness: 0.25,
    roughness: 0.35,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.2,
    roughness: 0.78,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.14,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    metalness: 0.1,
    roughness: 0.06,
    transparent: true,
    opacity: 0.58,
    clearcoat: 1.0,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });

  const brakeLights = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.7,
    roughness: 0.25,
  });

  // 1. Primary Chassis Silhouette (sculpted ExtrudeGeometry along Z, rotated properly)
  // Car faces -Z in local space (forward = -Z)
  const chassisShape = new THREE.Shape();
  if (isFiretruck) {
    chassisShape.moveTo(-2.15, 0);
    chassisShape.lineTo(2.15, 0);
    chassisShape.lineTo(2.15, 0.92);
    chassisShape.lineTo(0.8, 0.96);
    chassisShape.lineTo(0.65, 1.15);
    chassisShape.lineTo(-1.35, 1.15);
    chassisShape.lineTo(-1.85, 0.78);
    chassisShape.lineTo(-2.15, 0.55);
    chassisShape.closePath();
  } else if (isLambo || isGolden) {
    chassisShape.moveTo(-2.2, 0.06);
    chassisShape.lineTo(2.15, 0.08);
    chassisShape.lineTo(2.2, 0.62);
    chassisShape.lineTo(1.25, 0.72);
    chassisShape.lineTo(-0.3, 0.68);
    chassisShape.lineTo(-1.6, 0.44);
    chassisShape.lineTo(-2.22, 0.22);
    chassisShape.closePath();
  } else {
    chassisShape.moveTo(-2.1, 0.04);
    chassisShape.lineTo(2.1, 0.06);
    chassisShape.lineTo(2.12, 0.66);
    chassisShape.lineTo(1.1, 0.74);
    chassisShape.lineTo(-0.6, 0.7);
    chassisShape.lineTo(-1.75, 0.54);
    chassisShape.lineTo(-2.12, 0.28);
    chassisShape.closePath();
  }

  const extrudeWidth = isMonster ? 1.85 : 1.72;
  const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
    depth: extrudeWidth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  // Center Z depth along X axis, and orient -X shape nose to -Z forward
  chassisGeo.translate(0, 0, -extrudeWidth / 2);
  chassisGeo.rotateY(-Math.PI / 2);
  chassisGeo.computeVertexNormals();

  const chassisMesh = new THREE.Mesh(chassisGeo, paintMaterial);
  chassisMesh.position.y = chassisClearance;
  chassisMesh.castShadow = castShadow;
  chassisMesh.receiveShadow = true;
  bodyGroup.add(chassisMesh);

  // Underbody skid plate / floorboard
  const underGeo = new THREE.BoxGeometry(extrudeWidth * 0.94, 0.14, 4.1);
  const underMesh = new THREE.Mesh(underGeo, darkTrimMat);
  underMesh.position.set(0, chassisClearance + 0.02, 0);
  bodyGroup.add(underMesh);

  // Racing hood stripe / side trim
  if (!isFiretruck && !isMonster) {
    const stripeGeo = new THREE.BoxGeometry(0.42, 0.06, 3.85);
    const stripe = new THREE.Mesh(stripeGeo, accentMaterial);
    stripe.position.set(0, chassisClearance + 0.66, -0.1);
    bodyGroup.add(stripe);
  }

  // Police side door white panels
  if (isPolice) {
    const doorGeo = new THREE.BoxGeometry(extrudeWidth + 0.28, 0.42, 1.5);
    const doorMesh = new THREE.Mesh(doorGeo, accentMaterial);
    doorMesh.position.set(0, chassisClearance + 0.38, 0.05);
    bodyGroup.add(doorMesh);
  }

  // Front grille & bumpers
  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(extrudeWidth + 0.22, 0.18, 0.28),
    isMonster || isFiretruck ? chromeMat : darkTrimMat,
  );
  frontBumper.position.set(0, chassisClearance + 0.15, -2.14);
  frontBumper.castShadow = castShadow;
  bodyGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(extrudeWidth + 0.22, 0.2, 0.26),
    darkTrimMat,
  );
  rearBumper.position.set(0, chassisClearance + 0.18, 2.12);
  bodyGroup.add(rearBumper);

  // Headlights (rounded toy racer eyes!)
  const hlGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.14, 16);
  hlGeo.rotateX(Math.PI / 2);
  [-0.64, 0.64].forEach((x) => {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(x, chassisClearance + 0.38, -2.14);
    bodyGroup.add(hl);
  });

  // Tail / brake lights
  const tlGeo = new THREE.BoxGeometry(0.42, 0.14, 0.1);
  [-0.62, 0.62].forEach((x) => {
    const tl = new THREE.Mesh(tlGeo, brakeLights);
    tl.position.set(x, chassisClearance + 0.44, 2.18);
    bodyGroup.add(tl);
  });

  // Windshield (curved visor frame so baby driver is clearly visible)
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.44, 0.12),
    glassMat,
  );
  windshield.position.set(0, chassisClearance + 0.88, -0.78);
  windshield.rotation.x = -0.52;
  bodyGroup.add(windshield);

  // Cockpit interior tub
  const seatBack = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.68, 0.22),
    darkTrimMat,
  );
  seatBack.position.set(0, chassisClearance + 0.78, 0.48);
  seatBack.rotation.x = 0.15;
  bodyGroup.add(seatBack);

  // Spoiler / Roof Attachments per car style
  if (spec.bodyStyle === 'super' || spec.bodyStyle === 'speedster' || isLambo || isGolden) {
    const wingY = chassisClearance + (isLambo ? 0.96 : 1.02);
    const pylonGeo = new THREE.BoxGeometry(0.1, 0.36, 0.28);
    [-0.56, 0.56].forEach((x) => {
      const pylon = new THREE.Mesh(pylonGeo, darkTrimMat);
      pylon.position.set(x, wingY - 0.18, 1.78);
      bodyGroup.add(pylon);
    });
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(1.92, 0.09, 0.42),
      isGolden ? chromeMat : paintMaterial,
    );
    wing.position.set(0, wingY, 1.84);
    wing.castShadow = castShadow;
    bodyGroup.add(wing);
  } else if (isPink) {
    // Cute star-crest wing on Pink Baby Car
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.2), accentMaterial);
    pylon.position.set(0, chassisClearance + 0.85, 1.75);
    bodyGroup.add(pylon);
    const cuteWing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.1, 5),
      accentMaterial,
    );
    cuteWing.rotation.x = Math.PI / 2;
    cuteWing.position.set(0, chassisClearance + 1.05, 1.82);
    bodyGroup.add(cuteWing);
  } else if (isMonster) {
    // Tubular roll bar behind baby
    const barGeo = new THREE.TorusGeometry(0.68, 0.07, 10, 20, Math.PI);
    const rollBar = new THREE.Mesh(barGeo, chromeMat);
    rollBar.position.set(0, chassisClearance + 0.72, 0.65);
    bodyGroup.add(rollBar);
  }

  let policeLights: { red: THREE.MeshStandardMaterial; blue: THREE.MeshStandardMaterial } | undefined;
  if (isPolice) {
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.28), darkTrimMat);
    barBase.position.set(0, chassisClearance + 1.12, 0.65);
    bodyGroup.add(barBase);
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
    });
    const blueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 1.5,
    });
    const redBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), redMat);
    redBeacon.position.set(-0.28, chassisClearance + 1.24, 0.65);
    const blueBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), blueMat);
    blueBeacon.position.set(0.28, chassisClearance + 1.24, 0.65);
    bodyGroup.add(redBeacon, blueBeacon);
    policeLights = { red: redMat, blue: blueMat };
  }

  if (isFiretruck) {
    // Chrome ladder mounted at rear + golden siren dome
    const ladderGroup = new THREE.Group();
    [-0.24, 0.24].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.55), chromeMat);
      rail.position.x = x;
      ladderGroup.add(rail);
    });
    for (let z = -0.6; z <= 0.6; z += 0.3) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.06), chromeMat);
      rung.position.z = z;
      ladderGroup.add(rung);
    }
    ladderGroup.position.set(0, chassisClearance + 1.04, 1.32);
    ladderGroup.rotation.x = 0.08;
    bodyGroup.add(ladderGroup);

    const siren = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 0.2, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.2,
      }),
    );
    siren.position.set(0, chassisClearance + 1.24, -0.35);
    bodyGroup.add(siren);
  }

  // Twin Chrome Exhausts + Nitro Flame Cones
  const flameCones: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.16, 0.95, 12);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.48);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  const exhaustGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.36, 12);
  exhaustGeo.rotateX(Math.PI / 2);

  [-0.38, 0.38].forEach((x) => {
    const pipe = new THREE.Mesh(exhaustGeo, chromeMat);
    pipe.position.set(x, chassisClearance + 0.2, 2.2);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(x, chassisClearance + 0.2, 2.34);
    flame.visible = false;
    bodyGroup.add(flame);
    flameCones.push(flame);
  });

  // Steering Wheel
  const steeringWheel = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 20), darkTrimMat);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.04), chromeMat);
  steeringWheel.add(rim, spoke);
  steeringWheel.position.set(0, chassisClearance + 0.86, -0.45);
  steeringWheel.rotation.x = -0.35;
  bodyGroup.add(steeringWheel);

  // ==============================================================
  // ADORABLE 3D BABY DRIVER
  // ==============================================================
  const driverGroup = new THREE.Group();
  driverGroup.position.set(0, chassisClearance + 0.52, 0.08);
  bodyGroup.add(driverGroup);

  const suitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.driverSuitColor),
    roughness: 0.65,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.skinTone),
    roughness: 0.55,
    metalness: 0.02,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(helmetColor),
    metalness: 0.25,
    roughness: 0.18,
    clearcoat: 1.0,
  });

  // Baby torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.28, 6, 14), suitMat);
  torso.position.y = 0.24;
  torso.castShadow = castShadow;
  driverGroup.add(torso);

  // White racing collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 16), accentMaterial);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.44;
  driverGroup.add(collar);

  // Arms reaching forward toward steering wheel
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.28, 0.36, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 5, 10), suitMat);
    sleeve.rotation.x = Math.PI / 2.3;
    sleeve.position.set(-side * 0.06, -0.02, -0.18);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), skinMat);
    hand.position.set(-side * 0.1, -0.04, -0.38);
    armPivot.add(sleeve, hand);
    driverGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Baby Head Group (for cute head turns & celebration bounce)
  const driverHead = new THREE.Group();
  driverHead.position.set(0, 0.68, -0.02);
  driverGroup.add(driverHead);

  // Chubby head sphere
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 18), skinMat);
  headSphere.castShadow = castShadow;
  driverHead.add(headSphere);

  // Rosy cheeks
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.6 });
  [-0.18, 0.18].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), cheekMat);
    cheek.scale.set(1.1, 0.7, 0.5);
    cheek.position.set(cx, -0.04, -0.3);
    driverHead.add(cheek);
  });

  // Glossy baby eyes with bright white catchlights
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1 });
  const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  [-0.12, 0.12].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), eyeMat);
    eye.position.set(ex, 0.04, -0.31);
    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), catchMat);
    catchlight.position.set(ex - 0.015, 0.06, -0.355);
    driverHead.add(eye, catchlight);
  });

  // Cute button nose & happy grin
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), skinMat);
  nose.position.set(0, -0.01, -0.34);
  driverHead.add(nose);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.018, 8, 14, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xbe123c }),
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.07, -0.325);
  driverHead.add(smile);

  // Racing Helmet dome + brim + goggles
  const helmetShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.385, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.62),
    helmetMat,
  );
  helmetShell.position.y = 0.04;
  helmetShell.rotation.x = 0.18;
  helmetShell.castShadow = castShadow;
  driverHead.add(helmetShell);

  // Helmet racing stripe
  const hStripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.388, 0.035, 8, 22, Math.PI * 0.9),
    accentMaterial,
  );
  hStripe.rotation.y = Math.PI / 2;
  hStripe.rotation.x = 0.18;
  hStripe.position.y = 0.04;
  driverHead.add(hStripe);

  // Cute raised racing goggles on helmet forehead
  const goggleFrameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 });
  const goggleLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.2,
    roughness: 0.05,
    clearcoat: 1.0,
  });
  [-0.13, 0.13].forEach((gx) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 16), goggleFrameMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(gx, 0.2, -0.32);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 14), goggleLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(gx, 0.2, -0.325);
    driverHead.add(ring, lens);
  });

  // ==============================================================
  // 4 DETAILED WHEELS (with steer pivots on front pair)
  // ==============================================================
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: isGolden ? 0xfacc15 : 0xe2e8f0,
    metalness: 0.88,
    roughness: 0.18,
  });

  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.6, wheelRadius * 0.6, wheelWidth + 0.02, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelRadius * 0.22, wheelRadius * 0.22, wheelWidth + 0.06, 12);
  hubGeo.rotateZ(Math.PI / 2);

  const wheelX = extrudeWidth * 0.5 + 0.12;
  const wheelCoords: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -wheelX, z: -1.28, isFront: true },
    { x: wheelX, z: -1.28, isFront: true },
    { x: -wheelX, z: 1.28, isFront: false },
    { x: wheelX, z: 1.28, isFront: false },
  ];

  const frontWheelPivots: THREE.Group[] = [];
  const wheels: THREE.Object3D[] = [];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wheelRadius, wc.z);
    root.add(pivot);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = castShadow;
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    const hubMesh = new THREE.Mesh(hubGeo, paintMaterial);
    // Spoke cross for visible rotation spin
    const spokeA = new THREE.Mesh(
      new THREE.BoxGeometry(wheelWidth + 0.04, wheelRadius * 1.05, 0.08),
      darkTrimMat,
    );
    const spokeB = new THREE.Mesh(
      new THREE.BoxGeometry(wheelWidth + 0.04, 0.08, wheelRadius * 1.05),
      darkTrimMat,
    );
    spinGroup.add(tire, rimMesh, hubMesh, spokeA, spokeB);
    pivot.add(spinGroup);

    wheels.push(spinGroup);
    if (wc.isFront) {
      frontWheelPivots.push(pivot);
    }
  }

  return {
    root,
    bodyGroup,
    frontWheelPivots,
    wheels,
    steeringWheel,
    driverGroup,
    driverHead,
    leftArm,
    rightArm,
    flameCones,
    brakeLights,
    policeLights,
    paintMaterial,
    helmetMaterial: helmetMat,
  };
}
