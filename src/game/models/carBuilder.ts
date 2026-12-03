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
  const isHondaCity = spec.bodyStyle === 'honda_city';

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
    metalness: isGolden ? 0.85 : isHondaCity ? 0.58 : 0.35,
    roughness: isGolden ? 0.16 : isHondaCity ? 0.14 : 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: isHondaCity ? 0.04 : 0.08,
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
  } else if (isHondaCity) {
    // Sleek 3-box Honda City compact sedan profile
    chassisShape.moveTo(-2.16, 0.05);
    chassisShape.lineTo(2.16, 0.07);
    chassisShape.lineTo(2.22, 0.62);
    chassisShape.lineTo(2.06, 0.74);
    chassisShape.lineTo(1.24, 0.78);
    chassisShape.lineTo(0.76, 0.8);
    chassisShape.lineTo(-0.78, 0.73);
    chassisShape.lineTo(-1.8, 0.56);
    chassisShape.lineTo(-2.15, 0.34);
    chassisShape.lineTo(-2.21, 0.15);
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

  const extrudeWidth = isMonster ? 1.85 : isHondaCity ? 1.76 : 1.72;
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
  if (!isFiretruck && !isMonster && !isHondaCity) {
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
    new THREE.BoxGeometry(extrudeWidth + 0.22, isHondaCity ? 0.14 : 0.18, 0.28),
    isMonster || isFiretruck ? chromeMat : darkTrimMat,
  );
  frontBumper.position.set(0, chassisClearance + (isHondaCity ? 0.11 : 0.15), isHondaCity ? -2.2 : -2.14);
  frontBumper.castShadow = castShadow;
  bodyGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(extrudeWidth + 0.22, 0.2, 0.26),
    darkTrimMat,
  );
  rearBumper.position.set(0, chassisClearance + 0.18, isHondaCity ? 2.18 : 2.12);
  bodyGroup.add(rearBumper);

  if (isHondaCity) {
    // Honda Solid-Wing Chrome Grille & Honeycomb Intake
    const grilleInsert = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.2, 0.08),
      darkTrimMat,
    );
    grilleInsert.position.set(0, chassisClearance + 0.33, -2.27);
    bodyGroup.add(grilleInsert);

    const wingBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 0.075, 0.09),
      chromeMat,
    );
    wingBar.position.set(0, chassisClearance + 0.43, -2.28);
    bodyGroup.add(wingBar);

    // Honda "H" emblem on front grille
    const emblemBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.04), darkTrimMat);
    emblemBack.position.set(0, chassisClearance + 0.36, -2.31);
    const hLeft = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.05), chromeMat);
    hLeft.position.set(-0.055, chassisClearance + 0.36, -2.32);
    const hRight = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.05), chromeMat);
    hRight.position.set(0.055, chassisClearance + 0.36, -2.32);
    const hCross = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.05), chromeMat);
    hCross.position.set(0, chassisClearance + 0.355, -2.32);
    bodyGroup.add(emblemBack, hLeft, hRight, hCross);

    // Sleek Angular LED Headlights
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.5,
      roughness: 0.1,
    });
    [-0.74, 0.74].forEach((x) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.14), darkTrimMat);
      housing.position.set(x, chassisClearance + 0.42, -2.22);
      housing.rotation.y = x < 0 ? 0.18 : -0.18;
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.075, 0.06), ledMat);
      drl.position.set(x, chassisClearance + 0.42, -2.27);
      drl.rotation.y = x < 0 ? 0.18 : -0.18;
      bodyGroup.add(housing, drl);
    });

    // Wide Honda City LED Tail-lights + Trunk Chrome Accent
    [-0.64, 0.64].forEach((x) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.1), brakeLights);
      tl.position.set(x, chassisClearance + 0.49, 2.25);
      bodyGroup.add(tl);
    });
    const rearTrim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.05), chromeMat);
    rearTrim.position.set(0, chassisClearance + 0.53, 2.26);
    bodyGroup.add(rearTrim);

    // Side skirts, chrome window beltline, door handles & aerodynamic mirrors
    [-1, 1].forEach((side) => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 2.55), darkTrimMat);
      skirt.position.set(side * (extrudeWidth * 0.5 + 0.08), chassisClearance + 0.08, 0.0);
      const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 2.15), chromeMat);
      beltTrim.position.set(side * (extrudeWidth * 0.5 + 0.11), chassisClearance + 0.78, 0.05);
      const handleFront = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.22), chromeMat);
      handleFront.position.set(side * (extrudeWidth * 0.5 + 0.13), chassisClearance + 0.62, -0.22);
      const handleRear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.22), chromeMat);
      handleRear.position.set(side * (extrudeWidth * 0.5 + 0.13), chassisClearance + 0.62, 0.58);

      const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.08), darkTrimMat);
      mirrorStalk.position.set(side * 0.98, chassisClearance + 0.83, -0.62);
      const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.16), paintMaterial);
      mirrorCap.position.set(side * 1.07, chassisClearance + 0.87, -0.6);
      bodyGroup.add(skirt, beltTrim, handleFront, handleRear, mirrorStalk, mirrorCap);
    });

    // Sleek Sedan A-Pillars, Side Roof Rails & C-Pillars (open panoramic top so driver stays crisp)
    [-0.78, 0.78].forEach((px) => {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.74, 0.095), darkTrimMat);
      aPillar.position.set(px, chassisClearance + 1.06, -0.58);
      aPillar.rotation.x = -0.58;

      const roofRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 1.05), paintMaterial);
      roofRail.position.set(px, chassisClearance + 1.36, 0.16);

      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.11), paintMaterial);
      cPillar.position.set(px, chassisClearance + 1.08, 1.0);
      cPillar.rotation.x = 0.74;
      bodyGroup.add(aPillar, roofRail, cPillar);
    });
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.075, 0.14), paintMaterial);
    headerBar.position.set(0, chassisClearance + 1.35, -0.34);
    bodyGroup.add(headerBar);

    // Subtle Sporty RS Trunk Lip Spoiler
    const rsLip = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.08, 0.22), darkTrimMat);
    rsLip.position.set(0, chassisClearance + 0.85, 2.1);
    rsLip.rotation.x = -0.14;
    rsLip.castShadow = castShadow;
    bodyGroup.add(rsLip);
  } else {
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
  }

  // Windshield (curved visor frame so driver is clearly visible)
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(isHondaCity ? 1.52 : 1.48, isHondaCity ? 0.56 : 0.44, 0.1),
    glassMat,
  );
  windshield.position.set(0, chassisClearance + (isHondaCity ? 0.99 : 0.88), isHondaCity ? -0.62 : -0.78);
  windshield.rotation.x = isHondaCity ? -0.62 : -0.52;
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
  // 3D DRIVER (Stylish Racer for Honda City / Baby Driver for others)
  // ==============================================================
  const driverGroup = new THREE.Group();
  driverGroup.position.set(0, chassisClearance + 0.52, 0.08);
  bodyGroup.add(driverGroup);

  const suitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.driverSuitColor),
    roughness: isHondaCity ? 0.48 : 0.65,
    metalness: isHondaCity ? 0.15 : 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.skinTone),
    roughness: 0.52,
    metalness: 0.02,
  });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(helmetColor),
    metalness: 0.25,
    roughness: 0.18,
    clearcoat: 1.0,
  });

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.28, 6, 14), suitMat);
  torso.position.y = 0.24;
  torso.castShadow = castShadow;
  driverGroup.add(torso);

  // Racing collar / jacket lapel
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.05, 8, 16),
    isHondaCity ? helmetMat : accentMaterial,
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.44;
  driverGroup.add(collar);

  if (isHondaCity) {
    // Crisp white inner tee zipper strip on racing jacket
    const jacketStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.34, 0.1),
      accentMaterial,
    );
    jacketStripe.position.set(0, 0.26, -0.24);
    driverGroup.add(jacketStripe);
  }

  // Arms reaching forward toward steering wheel
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.28, 0.36, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 5, 10), suitMat);
    sleeve.rotation.x = Math.PI / 2.3;
    sleeve.position.set(-side * 0.06, -0.02, -0.18);
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 12, 12),
      isHondaCity ? gloveMat : skinMat,
    );
    hand.position.set(-side * 0.1, -0.04, -0.38);
    armPivot.add(sleeve, hand);
    driverGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Driver Head Group (for head turns & celebration bounce)
  const driverHead = new THREE.Group();
  driverHead.position.set(0, 0.68, -0.02);
  driverGroup.add(driverHead);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 18), skinMat);
  if (isHondaCity) {
    headSphere.scale.set(0.94, 1.02, 0.96);
  }
  headSphere.castShadow = castShadow;
  driverHead.add(headSphere);

  if (isHondaCity) {
    // Stylish Hair + Cool Reflective Sport Sunglasses + Backwards Snapback Racing Cap
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55 });
    const hairBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.352, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat,
    );
    hairBase.position.y = 0.03;
    hairBase.rotation.x = 0.16;
    driverHead.add(hairBase);

    // Swept stylish front hair quiff peeking out front
    const quiff = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.2), hairMat);
    quiff.position.set(0.02, 0.22, -0.25);
    quiff.rotation.x = -0.35;
    quiff.rotation.z = -0.14;
    driverHead.add(quiff);

    // Expressive eyebrows
    [-0.12, 0.12].forEach((bx) => {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.03), hairMat);
      brow.position.set(bx, 0.12, -0.32);
      brow.rotation.z = bx < 0 ? 0.12 : -0.12;
      driverHead.add(brow);
    });

    // Cool Wraparound Sport Sunglasses
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.5 });
    const shadeMat = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.25,
      metalness: 0.85,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.028, 0.04), frameMat);
    bridge.position.set(0, 0.055, -0.355);
    driverHead.add(bridge);

    [-0.125, 0.125].forEach((gx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.095, 0.045), frameMat);
      frame.position.set(gx, 0.04, -0.345);
      frame.rotation.y = gx < 0 ? 0.18 : -0.18;
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.072, 0.052), shadeMat);
      lens.position.set(gx, 0.04, -0.35);
      lens.rotation.y = gx < 0 ? 0.18 : -0.18;
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.28), frameMat);
      temple.position.set(gx * 2.1, 0.05, -0.2);
      driverHead.add(frame, lens, temple);
    });

    // Nose & confident smirk/smile
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), skinMat);
    nose.position.set(0, -0.02, -0.335);
    driverHead.add(nose);

    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.078, 0.018, 8, 14, Math.PI * 0.9),
      new THREE.MeshBasicMaterial({ color: 0x9f1239 }),
    );
    smile.rotation.z = Math.PI + 0.1;
    smile.position.set(0, -0.09, -0.318);
    driverHead.add(smile);

    // Stylish Backwards Snapback Cap (customizable via helmetMat!)
    const capCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.365, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      helmetMat,
    );
    capCrown.position.set(0, 0.07, 0.02);
    capCrown.rotation.x = 0.22;
    capCrown.castShadow = castShadow;
    driverHead.add(capCrown);

    const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.035, 16), helmetMat);
    capBrim.scale.set(1.0, 1.0, 0.9);
    capBrim.position.set(0, 0.07, 0.36);
    capBrim.rotation.x = 0.24;
    driverHead.add(capBrim);

    const capEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.04), darkTrimMat);
    capEmblem.position.set(0, 0.18, -0.32);
    capEmblem.rotation.x = -0.28;
    driverHead.add(capEmblem);
  } else {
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
  }

  // ==============================================================
  // 4 DETAILED WHEELS (with steer pivots on front pair)
  // ==============================================================
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: isGolden ? 0xfacc15 : isHondaCity ? 0xd1d5db : 0xe2e8f0,
    metalness: 0.88,
    roughness: isHondaCity ? 0.14 : 0.18,
  });

  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(
    wheelRadius * (isHondaCity ? 0.66 : 0.6),
    wheelRadius * (isHondaCity ? 0.66 : 0.6),
    wheelWidth + 0.02,
    18,
  );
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
    const hubMesh = new THREE.Mesh(hubGeo, isHondaCity ? chromeMat : paintMaterial);
    spinGroup.add(tire, rimMesh, hubMesh);

    if (isHondaCity) {
      // Sporty 5-spoke RS alloy rim pattern
      for (let s = 0; s < 5; s++) {
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(wheelWidth + 0.04, wheelRadius * 0.54, 0.065),
          darkTrimMat,
        );
        const angle = (s * Math.PI * 2) / 5;
        spoke.rotation.x = angle;
        spoke.position.set(0, Math.cos(angle) * wheelRadius * 0.3, Math.sin(angle) * wheelRadius * 0.3);
        spinGroup.add(spoke);
      }
    } else {
      // Spoke cross for visible rotation spin
      const spokeA = new THREE.Mesh(
        new THREE.BoxGeometry(wheelWidth + 0.04, wheelRadius * 1.05, 0.08),
        darkTrimMat,
      );
      const spokeB = new THREE.Mesh(
        new THREE.BoxGeometry(wheelWidth + 0.04, 0.08, wheelRadius * 1.05),
        darkTrimMat,
      );
      spinGroup.add(spokeA, spokeB);
    }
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
