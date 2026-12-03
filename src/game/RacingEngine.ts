import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudioEngine } from './audio';
import { CARS_CATALOG, getCarById, getTrackById } from './catalog';
import { buildBabyCarModel, CarRig } from './models/carBuilder';
import { buildTrackWorld, BuiltTrackWorld } from './models/trackBuilder';
import { createContactShadowTexture } from './textures';
import { getTrackWaypoints, TrackSampler } from './tracks';
import {
  CarSpec,
  Difficulty,
  GameMode,
  HudSnapshot,
  RacerResultEntry,
  RaceResultsPayload,
  TrackId,
} from './types';

export interface TouchInputState {
  left: boolean;
  right: boolean;
  accelerate: boolean;
  brake: boolean;
  nitro: boolean;
  drift: boolean;
}

interface RacerEntity {
  id: string;
  spec: CarSpec;
  rig: CarRig;
  isPlayer: boolean;
  position: THREE.Vector3;
  heading: number; // radians, 0 = -Z
  speed: number; // units/s
  lateralVel: number;
  steerAngle: number;
  wheelSpin: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  boostTimer: number;
  isDrifting: boolean;
  driftCharge: number;
  trackIndex: number;
  t: number; // 0..1
  lap: number; // 1..totalLaps
  highestCheckpoint: number; // 0, 1 (0.25), 2 (0.50), 3 (0.75)
  totalProgress: number;
  finished: boolean;
  finishTimeSec: number;
  lapStartTimeSec: number;
  bestLapSec: number;
  // AI properties
  aiLaneOffset: number;
  aiTargetLaneOffset: number;
  aiPaceMultiplier: number;
  aiOvertakeTimer: number;
}

interface PooledParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
  spin: number;
}

// Pre-allocated math helpers (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _camLook = new THREE.Vector3();

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRaceFinish: (results: RaceResultsPayload) => void;
}

export class RacingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;

  private shadowTexture: THREE.Texture;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;

  // Active Mode
  private mode: 'showroom' | 'race' | 'results' = 'showroom';
  private paused = false;
  private gameMode: GameMode = 'quick_race';
  private trackId: TrackId = 'baby_city';
  private difficulty: Difficulty = 'medium';
  private cameraDistanceSetting: 'close' | 'medium' | 'far' = 'medium';

  // Showroom state
  private showroomGroup = new THREE.Group();
  private showroomRig: CarRig | null = null;
  private showroomTurntableYaw = 0.55;
  private isDraggingShowroom = false;
  private lastPointerX = 0;

  // Race state
  private trackWorld: BuiltTrackWorld | null = null;
  private racers: RacerEntity[] = [];
  private playerRacer: RacerEntity | null = null;
  private raceElapsedSec = 0;
  private countdownTimer = 0;
  private lastCountdownBeep = 4;
  private coinRushTimeRemaining = 60;
  private coinsCollectedInRun = 0;
  private lapBannerText: string | null = null;
  private lapBannerTimer = 0;
  private cameraShake = 0;
  private hudEmitAccum = 0;
  private lastBrakeSfxTime = 0;

  // Championship tracking
  private champRound = 1;
  private champPoints: Record<string, number> = {};

  // Input
  private heldKeys = new Set<string>();
  public touchInput: TouchInputState = {
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    nitro: false,
    drift: false,
  };

  // Particle Pool
  private particleGroup = new THREE.Group();
  private particles: PooledParticle[] = [];

  private audio: GameAudioEngine;
  private callbacks: EngineCallbacks;

  constructor(container: HTMLElement, audio: GameAudioEngine, callbacks: EngineCallbacks) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xbae6fd);
    this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.0028);

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      950,
    );

    // Studio Environment Reflection Map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm Key + Cool Sky/Ground Fill + Rim
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x475569, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    this.keyLight.position.set(40, 68, 35);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    const d = 55;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 175;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.5);
    rimLight.position.set(-45, 25, -40);
    this.scene.add(rimLight);

    this.shadowTexture = createContactShadowTexture();

    // Initialize particle pool
    this.initParticlePool();
    this.scene.add(this.particleGroup);
    this.scene.add(this.showroomGroup);

    // Build initial showroom turntable podium
    this.buildShowroomStage();

    this.bindListeners();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock.start();
    this.tick();
  }

  private initParticlePool(): void {
    const pGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    for (let i = 0; i < 130; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        active: false,
        spin: 0,
      });
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    scale: number,
    maxLife: number,
  ): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.life = 0;
        p.maxLife = maxLife;
        p.vel.set(vx, vy, vz);
        p.spin = (Math.random() - 0.5) * 10;
        p.mesh.position.set(x, y, z);
        p.mesh.scale.setScalar(scale);
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.95;
        p.mesh.visible = true;
        return;
      }
    }
  }

  private buildShowroomStage(): void {
    // Ground floor + glowing racing turntable podium
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(90, 48),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.3;
    floor.receiveShadow = true;
    this.showroomGroup.add(floor);

    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 4.1, 0.32, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0x1e293b,
        roughness: 0.25,
        metalness: 0.55,
        clearcoat: 0.8,
      }),
    );
    podium.position.y = -0.16;
    podium.receiveShadow = true;
    this.showroomGroup.add(podium);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.65, 0.08, 12, 48),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.4,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    this.showroomGroup.add(ring);
  }

  public showShowroom(
    carId: string,
    customBodyColor?: string,
    customHelmetColor?: string,
    trackAccentHex = '#38bdf8',
  ): void {
    this.clearRaceWorld();
    this.mode = 'showroom';
    this.paused = false;
    this.audio.stopEngine();

    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.FogExp2(0x0f172a, 0.018);
    this.hemiLight.color.set(0xbae6fd);
    this.hemiLight.groundColor.set(0x1e293b);

    // Update podium neon ring to match track/car vibe
    const ringMesh = this.showroomGroup.children[2] as THREE.Mesh | undefined;
    if (ringMesh) {
      const m = ringMesh.material as THREE.MeshStandardMaterial;
      m.color.set(trackAccentHex);
      m.emissive.set(trackAccentHex);
    }

    if (this.showroomRig) {
      this.showroomGroup.remove(this.showroomRig.root);
      this.showroomRig = null;
    }

    const spec = getCarById(carId);
    this.showroomRig = buildBabyCarModel(spec, this.shadowTexture, {
      customBodyColor,
      customHelmetColor,
      castShadow: !this.isSoftwareGl,
    });
    this.showroomGroup.add(this.showroomRig.root);
    this.showroomGroup.visible = true;

    this.keyLight.position.set(12, 22, 14);
    this.keyLight.target.position.set(0, 0.6, 0);
  }

  public updateShowroomColors(bodyColor?: string, helmetColor?: string): void {
    if (!this.showroomRig) return;
    if (bodyColor) {
      this.showroomRig.paintMaterial.color.set(bodyColor);
    }
    if (helmetColor) {
      this.showroomRig.helmetMaterial.color.set(helmetColor);
    }
  }

  public startRace(options: {
    trackId: TrackId;
    carId: string;
    customBodyColor?: string;
    customHelmetColor?: string;
    gameMode: GameMode;
    difficulty: Difficulty;
    cameraDistance: 'close' | 'medium' | 'far';
    championshipRound?: number;
    championshipPoints?: Record<string, number>;
  }): void {
    this.clearRaceWorld();
    this.showroomGroup.visible = false;
    this.mode = 'race';
    this.paused = false;
    this.gameMode = options.gameMode;
    this.trackId = options.trackId;
    this.difficulty = options.difficulty;
    this.cameraDistanceSetting = options.cameraDistance;

    if (options.gameMode === 'championship') {
      this.champRound = options.championshipRound ?? 1;
      this.champPoints = options.championshipPoints ? { ...options.championshipPoints } : {};
    } else {
      this.champRound = 1;
      this.champPoints = {};
    }

    const trackSpec = getTrackById(options.trackId);
    const waypoints = getTrackWaypoints(options.trackId);
    const sampler = new TrackSampler(waypoints);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const isCoinRush = options.gameMode === 'coin_rush';

    this.trackWorld = buildTrackWorld(
      trackSpec,
      sampler,
      maxAniso,
      this.isSoftwareGl,
      isCoinRush,
    );
    this.scene.add(this.trackWorld.group);

    this.scene.background = new THREE.Color(trackSpec.fogColor);
    this.scene.fog = new THREE.FogExp2(trackSpec.fogColor, 0.0024);
    this.hemiLight.color.set(trackSpec.skyTop);
    this.hemiLight.groundColor.set(trackSpec.groundColor);

    // Spawn racers
    const playerSpec = getCarById(options.carId);
    const includeAI = options.gameMode === 'quick_race' || options.gameMode === 'championship';

    const gridSpecs: Array<{
      id: string;
      spec: CarSpec;
      isPlayer: boolean;
      bodyColor?: string;
      helmetColor?: string;
    }> = [];

    if (includeAI) {
      const aiCandidates = CARS_CATALOG.filter((c) => c.id !== playerSpec.id).slice(0, 5);
      aiCandidates.forEach((c, idx) => {
        gridSpecs.push({ id: `ai_${c.id}_${idx}`, spec: c, isPlayer: false });
      });
      // Player starts in slot 5 (back-right of 6-car grid) for exciting overtakes!
      gridSpecs.push({
        id: 'player',
        spec: playerSpec,
        isPlayer: true,
        bodyColor: options.customBodyColor,
        helmetColor: options.customHelmetColor,
      });
    } else {
      gridSpecs.push({
        id: 'player',
        spec: playerSpec,
        isPlayer: true,
        bodyColor: options.customBodyColor,
        helmetColor: options.customHelmetColor,
      });
    }

    const diffBasePace =
      this.difficulty === 'easy' ? 0.78 : this.difficulty === 'medium' ? 0.9 : 1.01;

    gridSpecs.forEach((entry, idx) => {
      const rig = buildBabyCarModel(entry.spec, this.shadowTexture, {
        customBodyColor: entry.bodyColor,
        customHelmetColor: entry.helmetColor,
        castShadow: !this.isSoftwareGl,
      });
      this.scene.add(rig.root);

      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -1 : 1;
      // Place just behind start line (t near 0.985 - row * 0.015)
      const startT = (0.986 - row * 0.016 + 1) % 1;
      const sample = sampler.getSampleAtT(startT);
      const laneOffset = includeAI ? col * 3.2 : 0;
      const pos = sample.point.clone().addScaledVector(sample.right, laneOffset);
      const heading = Math.atan2(-sample.tangent.x, -sample.tangent.z);

      rig.root.position.copy(pos);
      rig.root.rotation.y = heading;

      const racer: RacerEntity = {
        id: entry.id,
        spec: entry.spec,
        rig,
        isPlayer: entry.isPlayer,
        position: pos,
        heading,
        speed: 0,
        lateralVel: 0,
        steerAngle: 0,
        wheelSpin: 0,
        nitro: 100,
        isBoosting: false,
        boostTimer: 0,
        isDrifting: false,
        driftCharge: 0,
        trackIndex: Math.floor(startT * sampler.sampleCount),
        t: startT,
        lap: 1,
        highestCheckpoint: 0,
        totalProgress: -0.05 + startT - 1, // slightly negative before crossing start line
        finished: false,
        finishTimeSec: 0,
        lapStartTimeSec: 0,
        bestLapSec: Infinity,
        aiLaneOffset: laneOffset,
        aiTargetLaneOffset: laneOffset,
        aiPaceMultiplier: diffBasePace + (4 - idx) * 0.025 + (Math.random() - 0.5) * 0.03,
        aiOvertakeTimer: 0,
      };
      this.racers.push(racer);
      if (entry.isPlayer) this.playerRacer = racer;
    });

    // Snap camera immediately behind player
    if (this.playerRacer) {
      const p = this.playerRacer.position;
      const fwdX = -Math.sin(this.playerRacer.heading);
      const fwdZ = -Math.cos(this.playerRacer.heading);
      this.camera.position.set(p.x - fwdX * 11, p.y + 4.8, p.z - fwdZ * 11);
      this.camera.lookAt(p.x + fwdX * 8, p.y + 1.5, p.z + fwdZ * 8);
    }

    this.raceElapsedSec = 0;
    this.coinRushTimeRemaining = 60;
    this.coinsCollectedInRun = 0;
    this.lapBannerText = null;
    this.lapBannerTimer = 0;
    this.cameraShake = 0;

    // Free drive starts immediately without countdown
    this.countdownTimer = options.gameMode === 'free_drive' ? -0.5 : 3.4;
    this.lastCountdownBeep = 4;

    this.audio.startEngine();
    this.audio.startMusic('race');
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.audio.updateEngine(0, false, false, false);
    }
  }

  public setCameraDistance(dist: 'close' | 'medium' | 'far'): void {
    this.cameraDistanceSetting = dist;
  }

  private clearRaceWorld(): void {
    if (this.trackWorld) {
      this.scene.remove(this.trackWorld.group);
      this.trackWorld.dispose();
      this.trackWorld = null;
    }
    for (const r of this.racers) {
      this.scene.remove(r.rig.root);
    }
    this.racers = [];
    this.playerRacer = null;
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  private bindListeners(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (this.mode === 'race') e.preventDefault();
    }
    this.heldKeys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.heldKeys.clear();
    this.touchInput.left = false;
    this.touchInput.right = false;
    this.touchInput.accelerate = false;
    this.touchInput.brake = false;
    this.touchInput.nitro = false;
    this.touchInput.drift = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.mode === 'showroom') {
      this.isDraggingShowroom = true;
      this.lastPointerX = e.clientX;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.isDraggingShowroom && this.mode === 'showroom') {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.showroomTurntableYaw += dx * 0.01;
    }
  };

  private handlePointerUp = (): void => {
    this.isDraggingShowroom = false;
  };

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);

    if (this.mode === 'showroom') {
      this.updateShowroom(dt);
    } else if (this.mode === 'race' || this.mode === 'results') {
      if (!this.paused) {
        this.updateRace(dt);
      }
    }

    this.updateParticles(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateShowroom(dt: number): void {
    if (!this.isDraggingShowroom) {
      this.showroomTurntableYaw += dt * 0.42;
    }
    if (this.showroomRig) {
      this.showroomRig.root.rotation.y = this.showroomTurntableYaw;
      // Subtle baby driver idle head bob & flashing lights
      const t = this.clock.elapsedTime;
      this.showroomRig.driverHead.rotation.y = Math.sin(t * 1.4) * 0.14;
      this.showroomRig.driverHead.position.y = 0.68 + Math.sin(t * 3.0) * 0.015;
      if (this.showroomRig.policeLights) {
        const flash = Math.floor(t * 6) % 2 === 0;
        this.showroomRig.policeLights.red.emissiveIntensity = flash ? 2.2 : 0.2;
        this.showroomRig.policeLights.blue.emissiveIntensity = flash ? 0.2 : 2.2;
      }
    }
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46, 8, dt);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 2.35, 6.4);
    this.camera.lookAt(0, 0.72, 0);
  }

  private updateRace(dt: number): void {
    if (!this.trackWorld || !this.playerRacer) return;

    const trackSpec = getTrackById(this.trackId);
    const sampler = this.trackWorld.sampler;

    // Animate environment (water, waterfalls, snow)
    if (this.trackWorld.animatedWater) {
      this.trackWorld.animatedWater.position.y = -0.35 + Math.sin(this.clock.elapsedTime * 1.6) * 0.12;
    }
    for (const wf of this.trackWorld.waterfallMeshes) {
      wf.scale.x = 1 + Math.sin(this.clock.elapsedTime * 8) * 0.05;
    }
    if (this.trackWorld.snowParticles) {
      const posAttr = this.trackWorld.snowParticles.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) - dt * 9.5;
        if (y < 0) y = 58;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // Countdown handling
    let countdownDisplay = -1;
    if (this.countdownTimer > 0) {
      this.countdownTimer -= dt;
      const ceilSec = Math.ceil(this.countdownTimer);
      if (ceilSec >= 1 && ceilSec <= 3) {
        countdownDisplay = ceilSec;
        if (ceilSec < this.lastCountdownBeep) {
          this.lastCountdownBeep = ceilSec;
          this.audio.playCountdown(false);
        }
        // Update gantry lights
        this.trackWorld.startLights.forEach((mat, idx) => {
          const lit = 3 - ceilSec >= idx;
          mat.color.setHex(lit ? 0xef4444 : 0x334155);
          mat.emissive.setHex(lit ? 0xef4444 : 0x000000);
        });
      }
      if (this.countdownTimer <= 0) {
        this.countdownTimer = -0.7; // GO banner window
        this.audio.playCountdown(true);
        this.trackWorld.startLights.forEach((mat) => {
          mat.color.setHex(0x22c55e);
          mat.emissive.setHex(0x22c55e);
        });
      }
    } else if (this.countdownTimer > -0.7 && this.countdownTimer <= 0) {
      countdownDisplay = 0; // "GO!"
      this.countdownTimer -= dt;
    }

    const raceActive = this.countdownTimer <= 0 && this.mode === 'race';
    if (raceActive) {
      this.raceElapsedSec += dt;
      if (this.gameMode === 'coin_rush') {
        this.coinRushTimeRemaining = Math.max(0, this.coinRushTimeRemaining - dt);
        if (this.coinRushTimeRemaining <= 0) {
          this.finishRace();
          return;
        }
      }
    }

    if (this.lapBannerTimer > 0) {
      this.lapBannerTimer -= dt;
      if (this.lapBannerTimer <= 0) this.lapBannerText = null;
    }

    // Update coins spin & respawn
    for (const c of this.trackWorld.coins) {
      if (c.active) {
        c.mesh.rotation.y += dt * 2.8;
      } else if (this.gameMode === 'coin_rush' || this.gameMode === 'free_drive') {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.active = true;
          c.mesh.visible = true;
        }
      }
    }

    // Input for player
    const accelIn =
      this.heldKeys.has('KeyW') ||
      this.heldKeys.has('ArrowUp') ||
      this.touchInput.accelerate;
    const brakeIn =
      this.heldKeys.has('KeyS') ||
      this.heldKeys.has('ArrowDown') ||
      this.touchInput.brake;
    const leftIn =
      this.heldKeys.has('KeyA') ||
      this.heldKeys.has('ArrowLeft') ||
      this.touchInput.left;
    const rightIn =
      this.heldKeys.has('KeyD') ||
      this.heldKeys.has('ArrowRight') ||
      this.touchInput.right;
    const nitroIn = this.heldKeys.has('Space') || this.touchInput.nitro;
    const driftKey =
      this.heldKeys.has('ShiftLeft') ||
      this.heldKeys.has('ShiftRight') ||
      this.touchInput.drift;

    let wrongWay = false;

    // Update each racer
    for (const r of this.racers) {
      if (raceActive && !r.finished) {
        if (r.isPlayer && this.mode === 'race') {
          this.stepRacerPhysics(
            r,
            dt,
            accelIn,
            brakeIn,
            leftIn,
            rightIn,
            nitroIn,
            driftKey,
            trackSpec.gripMultiplier,
            trackSpec.roadWidth,
            sampler,
          );
        } else {
          this.stepAIRacer(r, dt, trackSpec.gripMultiplier, trackSpec.roadWidth, sampler);
        }
      } else if (this.mode === 'results' && r.isPlayer) {
        // Gentle celebratory idle + baby wave!
        r.speed = THREE.MathUtils.damp(r.speed, 0, 4, dt);
        this.animateCarVisuals(r, dt, 0, false, true);
      } else if (r.finished) {
        // AI slows smoothly past finish line
        r.speed = THREE.MathUtils.damp(r.speed, 16, 2, dt);
        this.stepAIRacer(r, dt, trackSpec.gripMultiplier, trackSpec.roadWidth, sampler);
      }

      // Check track progress & lap checkpoints
      const closest = sampler.findClosest(r.position, r.trackIndex);
      r.trackIndex = closest.index;
      const prevT = r.t;
      r.t = closest.t;

      // Ground car cleanly onto track elevation & orient pitch along road slope
      r.position.y = closest.point.y;
      r.rig.root.position.copy(r.position);
      r.rig.root.rotation.y = r.heading;

      // Road slope pitch
      const fwdX = -Math.sin(r.heading);
      const fwdZ = -Math.cos(r.heading);
      const slopeDot = fwdX * closest.tangent.x + fwdZ * closest.tangent.z;
      const roadPitch = closest.tangent.y * slopeDot;
      r.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(
        r.rig.bodyGroup.rotation.x,
        roadPitch * 0.9,
        10,
        dt,
      );

      if (r.isPlayer && raceActive) {
        wrongWay = slopeDot < -0.35 && r.speed > 4;
      }

      // Checkpoint & Lap logic
      if (raceActive && !r.finished && this.gameMode !== 'free_drive' && this.gameMode !== 'coin_rush') {
        if (r.t > 0.22 && r.t < 0.35 && r.highestCheckpoint === 0) r.highestCheckpoint = 1;
        if (r.t > 0.47 && r.t < 0.62 && r.highestCheckpoint === 1) r.highestCheckpoint = 2;
        if (r.t > 0.72 && r.t < 0.88 && r.highestCheckpoint === 2) r.highestCheckpoint = 3;

        // Crossed start/finish line forward
        if (prevT > 0.85 && r.t < 0.15) {
          if (r.highestCheckpoint >= 3) {
            const lapDur = this.raceElapsedSec - r.lapStartTimeSec;
            if (lapDur < r.bestLapSec) r.bestLapSec = lapDur;
            r.lapStartTimeSec = this.raceElapsedSec;
            r.highestCheckpoint = 0;

            if (r.lap >= trackSpec.laps) {
              r.finished = true;
              r.finishTimeSec = this.raceElapsedSec;
              if (r.isPlayer) {
                this.finishRace();
                return;
              }
            } else {
              r.lap += 1;
              if (r.isPlayer) {
                this.audio.playLapComplete();
                this.lapBannerText =
                  r.lap === trackSpec.laps ? 'FINAL LAP!' : `LAP ${r.lap} / ${trackSpec.laps}`;
                this.lapBannerTimer = 2.2;
              }
            }
          }
        }
      }

      // Compute smooth race progress for live rankings
      const effectiveT = r.lap === 1 && r.totalProgress < 0 && r.t > 0.8 ? r.t - 1 : r.t;
      r.totalProgress = (r.lap - 1) + effectiveT + (r.finished ? 100 - r.finishTimeSec * 0.001 : 0);

      // Boost Pads check
      if (raceActive) {
        for (const bp of this.trackWorld.boostPads) {
          const dx = r.position.x - bp.position.x;
          const dz = r.position.z - bp.position.z;
          if (dx * dx + dz * dz < 11.5) {
            if (r.boostTimer < 0.4) {
              r.boostTimer = 1.1;
              r.nitro = Math.min(100, r.nitro + 18);
              if (r.isPlayer) this.audio.playBoost();
            }
          }
        }
      }

      // Coins pickup (player collects coins)
      if (r.isPlayer && raceActive) {
        for (const coin of this.trackWorld.coins) {
          if (!coin.active) continue;
          const dx = r.position.x - coin.position.x;
          const dz = r.position.z - coin.position.z;
          if (dx * dx + dz * dz < 8.5) {
            coin.active = false;
            coin.mesh.visible = false;
            coin.respawnTimer = 8;
            this.coinsCollectedInRun += 1;
            r.nitro = Math.min(100, r.nitro + 12);
            this.audio.playCoin();
            for (let k = 0; k < 7; k++) {
              this.spawnParticle(
                coin.position.x,
                coin.position.y,
                coin.position.z,
                (Math.random() - 0.5) * 9,
                3 + Math.random() * 6,
                (Math.random() - 0.5) * 9,
                0xfacc15,
                0.75,
                0.55,
              );
            }
          }
        }
      }
    }

    // Car-to-car collisions
    if (raceActive) {
      for (let i = 0; i < this.racers.length; i++) {
        for (let j = i + 1; j < this.racers.length; j++) {
          const a = this.racers[i];
          const b = this.racers[j];
          const dx = b.position.x - a.position.x;
          const dz = b.position.z - a.position.z;
          const distSq = dx * dx + dz * dz;
          const minDist = 2.85;
          if (distSq > 0.0001 && distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const nz = dz / dist;
            const overlap = (minDist - dist) * 0.52;
            a.position.x -= nx * overlap;
            a.position.z -= nz * overlap;
            b.position.x += nx * overlap;
            b.position.z += nz * overlap;
            a.speed *= 0.94;
            b.speed *= 0.94;
            if (a.isPlayer || b.isPlayer) {
              this.cameraShake = Math.min(0.45, this.cameraShake + 0.25);
              this.audio.playCollision(0.75);
              this.spawnParticle(
                (a.position.x + b.position.x) * 0.5,
                a.position.y + 0.7,
                (a.position.z + b.position.z) * 0.5,
                (Math.random() - 0.5) * 8,
                4,
                (Math.random() - 0.5) * 8,
                0xfef08a,
                0.8,
                0.35,
              );
            }
          }
        }
      }
    }

    // Engine Audio update
    if (this.mode === 'race' && this.playerRacer) {
      const topSpeed = this.getMaxSpeed(this.playerRacer.spec);
      const speedRatio = THREE.MathUtils.clamp(Math.abs(this.playerRacer.speed) / topSpeed, 0, 1.3);
      this.audio.updateEngine(
        speedRatio,
        accelIn,
        this.playerRacer.isBoosting,
        this.playerRacer.isDrifting,
      );
      if (brakeIn && this.playerRacer.speed > 18 && this.raceElapsedSec - this.lastBrakeSfxTime > 0.65) {
        this.lastBrakeSfxTime = this.raceElapsedSec;
        this.audio.playBrake();
      }
    }

    // Update Chase Camera or Victory Orbit Camera
    this.updateCamera(dt);

    // Emit throttled HUD snapshot (~20Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05 && this.mode === 'race') {
      this.hudEmitAccum = 0;
      const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
      const playerPos = sorted.findIndex((x) => x.isPlayer) + 1;
      const scaleInv = 1 / Math.max(80, sampler.boundsRadius);

      this.callbacks.onHudUpdate({
        speedKmh: Math.round(Math.abs(this.playerRacer.speed) * 3.1),
        nitro: Math.round(this.playerRacer.nitro),
        isBoosting: this.playerRacer.isBoosting,
        isDrifting: this.playerRacer.isDrifting,
        driftCharge: this.playerRacer.driftCharge,
        lap: this.playerRacer.lap,
        totalLaps: trackSpec.laps,
        position: Math.max(1, playerPos),
        totalRacers: this.racers.length,
        elapsedSec: this.raceElapsedSec,
        countdownValue: countdownDisplay,
        wrongWay,
        coinsCollectedInRun: this.coinsCollectedInRun,
        coinRushRemainingSec: this.coinRushTimeRemaining,
        lapBannerText: this.lapBannerText,
        minimapRacers: this.racers.map((r) => ({
          id: r.id,
          x: (r.position.x - 75) * scaleInv,
          z: r.position.z * scaleInv,
          isPlayer: r.isPlayer,
          color: r.spec.defaultColor,
        })),
      });
    }
  }

  private getMaxSpeed(spec: CarSpec): number {
    return 44 + (spec.stats.speed / 100) * 18; // ~56 to 62 units/s (~180 km/h)
  }

  private stepRacerPhysics(
    r: RacerEntity,
    dt: number,
    accelIn: boolean,
    brakeIn: boolean,
    leftIn: boolean,
    rightIn: boolean,
    nitroIn: boolean,
    driftKey: boolean,
    gripMult: number,
    roadWidth: number,
    sampler: TrackSampler,
  ): void {
    const maxSpeed = this.getMaxSpeed(r.spec);
    const accelPower = 26 + (r.spec.stats.accel / 100) * 16;
    const handlingRate = (2.1 + (r.spec.stats.handling / 100) * 1.15) * gripMult;

    // Nitro boost logic
    const wantsNitro = nitroIn && r.nitro > 4 && r.speed > 5;
    if (wantsNitro && !r.isBoosting && r.boostTimer <= 0) {
      this.audio.playBoost();
    }
    if (r.boostTimer > 0) r.boostTimer -= dt;
    r.isBoosting = wantsNitro || r.boostTimer > 0;
    if (wantsNitro) {
      const drain = 32 - (r.spec.stats.nitro / 100) * 12;
      r.nitro = Math.max(0, r.nitro - drain * dt);
    } else {
      const recharge = this.gameMode === 'free_drive' ? 24 : 7.5;
      r.nitro = Math.min(100, r.nitro + recharge * dt);
    }

    const activeMaxSpeed = r.isBoosting ? maxSpeed * 1.32 : maxSpeed;

    if (accelIn) {
      r.speed += (r.isBoosting ? accelPower * 1.55 : accelPower) * dt;
    } else if (brakeIn) {
      if (r.speed > 1.5) {
        r.speed -= 48 * dt;
      } else {
        r.speed -= 20 * dt; // Reverse
      }
    } else {
      r.speed = THREE.MathUtils.damp(r.speed, 0, 1.35, dt);
    }

    if (r.isBoosting && r.speed < maxSpeed * 1.05) {
      r.speed += 36 * dt;
    }
    r.speed = THREE.MathUtils.clamp(r.speed, -16, activeMaxSpeed);

    // Steering & Drifting
    const steerInput = (leftIn ? 1 : 0) - (rightIn ? 1 : 0);
    r.steerAngle = THREE.MathUtils.damp(r.steerAngle, steerInput * 0.48, 12, dt);

    const isTurningHard = Math.abs(steerInput) > 0 && r.speed > 26;
    const canDrift = (driftKey && isTurningHard) || (isTurningHard && gripMult < 0.9);
    if (canDrift) {
      r.isDrifting = true;
      r.driftCharge = Math.min(1, r.driftCharge + dt * 0.75);
      r.nitro = Math.min(100, r.nitro + dt * 11);
      // Spawn tire drift smoke
      if (Math.random() < 0.55) {
        this.spawnParticle(
          r.position.x + (Math.random() - 0.5) * 1.4,
          r.position.y + 0.25,
          r.position.z + (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 2,
          1.2,
          (Math.random() - 0.5) * 2,
          r.driftCharge > 0.7 ? 0x38bdf8 : 0xe2e8f0,
          0.65,
          0.35,
        );
      }
    } else {
      if (r.isDrifting && r.driftCharge > 0.55) {
        // Drift exit mini-boost!
        r.boostTimer = Math.max(r.boostTimer, 0.75);
        this.audio.playBoost();
      }
      r.isDrifting = false;
      r.driftCharge = Math.max(0, r.driftCharge - dt * 2.5);
    }

    const speedTurnScale = THREE.MathUtils.clamp(Math.abs(r.speed) / 14, 0.22, 1.0);
    const reverseFlip = r.speed < -0.5 ? -1 : 1;
    const driftTurnMult = r.isDrifting ? 1.24 : 1.0;
    r.heading += steerInput * handlingRate * speedTurnScale * driftTurnMult * reverseFlip * dt;

    // Lateral velocity / slide
    const targetLateral = r.isDrifting ? -steerInput * 4.5 : 0;
    r.lateralVel = THREE.MathUtils.damp(r.lateralVel, targetLateral, 6 * gripMult, dt);

    const fwdX = -Math.sin(r.heading);
    const fwdZ = -Math.cos(r.heading);
    const rightX = Math.cos(r.heading);
    const rightZ = -Math.sin(r.heading);

    r.position.x += (fwdX * r.speed + rightX * r.lateralVel) * dt;
    r.position.z += (fwdZ * r.speed + rightZ * r.lateralVel) * dt;

    // Boundary containment along track ribbon
    const closest = sampler.findClosest(r.position, r.trackIndex);
    const maxOffset = roadWidth * 0.5 + 0.55;
    if (Math.abs(closest.lateralOffset) > maxOffset) {
      const sign = Math.sign(closest.lateralOffset);
      const excess = Math.abs(closest.lateralOffset) - maxOffset;
      r.position.x -= closest.right.x * sign * excess;
      r.position.z -= closest.right.z * sign * excess;
      r.speed *= 0.9;
      if (excess > 0.35) {
        this.cameraShake = Math.min(0.3, this.cameraShake + 0.12);
      }
    }

    // Nitro exhaust particles
    if (r.isBoosting && Math.random() < 0.7) {
      this.spawnParticle(
        r.position.x - fwdX * 2.2 + (Math.random() - 0.5) * 0.6,
        r.position.y + 0.5,
        r.position.z - fwdZ * 2.2 + (Math.random() - 0.5) * 0.6,
        -fwdX * 6,
        0.8,
        -fwdZ * 6,
        0x38bdf8,
        0.6,
        0.28,
      );
    }

    this.animateCarVisuals(r, dt, steerInput, brakeIn, false);
  }

  private stepAIRacer(
    r: RacerEntity,
    dt: number,
    gripMult: number,
    roadWidth: number,
    sampler: TrackSampler,
  ): void {
    // Overtaking lane logic: check if another car is directly ahead
    r.aiOvertakeTimer -= dt;
    if (r.aiOvertakeTimer <= 0) {
      r.aiOvertakeTimer = 0.6 + Math.random() * 0.6;
      let blocked = false;
      for (const other of this.racers) {
        if (other.id === r.id) continue;
        const dtProgress = (other.t - r.t + 1) % 1;
        if (dtProgress > 0 && dtProgress < 0.045) {
          if (Math.abs(other.aiLaneOffset - r.aiLaneOffset) < 3.4) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) {
        r.aiTargetLaneOffset = r.aiLaneOffset > 0 ? -4.5 : 4.5;
      }
    }
    r.aiLaneOffset = THREE.MathUtils.damp(r.aiLaneOffset, r.aiTargetLaneOffset, 2.5, dt);

    // Lookahead target point on spline
    const lookT = (r.t + 0.032) % 1;
    const targetSample = sampler.getSampleAtT(lookT);
    const maxSafeOffset = roadWidth * 0.36;
    const clampedLane = THREE.MathUtils.clamp(r.aiLaneOffset, -maxSafeOffset, maxSafeOffset);
    _v1.copy(targetSample.point).addScaledVector(targetSample.right, clampedLane);

    const dx = _v1.x - r.position.x;
    const dz = _v1.z - r.position.z;
    const desiredHeading = Math.atan2(-dx, -dz);

    let angleDiff = desiredHeading - r.heading;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    const steerCmd = THREE.MathUtils.clamp(angleDiff * 2.1, -1, 1);
    r.steerAngle = THREE.MathUtils.damp(r.steerAngle, steerCmd * 0.42, 10, dt);
    r.heading += steerCmd * 2.8 * gripMult * dt;

    // Corner speed modulation + rubber-banding fairness
    const curveSlow = 1 - Math.min(0.32, targetSample.curvature * 1.15);
    let rubberBand = 1.0;
    if (this.playerRacer && !r.finished) {
      const gap = this.playerRacer.totalProgress - r.totalProgress;
      if (gap > 0.18) rubberBand = 1.11;
      else if (gap < -0.22) rubberBand = 0.91;
    }

    const baseMax = this.getMaxSpeed(r.spec) * r.aiPaceMultiplier * curveSlow * rubberBand;
    r.isBoosting = targetSample.curvature < 0.08 && Math.sin(this.raceElapsedSec * 0.7 + r.spec.cost) > 0.72;
    const targetSpeed = r.isBoosting ? baseMax * 1.12 : baseMax;
    r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, 2.4, dt);

    const fwdX = -Math.sin(r.heading);
    const fwdZ = -Math.cos(r.heading);
    r.position.x += fwdX * r.speed * dt;
    r.position.z += fwdZ * r.speed * dt;

    // Keep AI inside track walls
    const closest = sampler.findClosest(r.position, r.trackIndex);
    const maxOffset = roadWidth * 0.5;
    if (Math.abs(closest.lateralOffset) > maxOffset) {
      const sign = Math.sign(closest.lateralOffset);
      const excess = Math.abs(closest.lateralOffset) - maxOffset;
      r.position.x -= closest.right.x * sign * excess;
      r.position.z -= closest.right.z * sign * excess;
    }

    this.animateCarVisuals(r, dt, steerCmd, false, false);
  }

  private animateCarVisuals(
    r: RacerEntity,
    dt: number,
    steerInput: number,
    isBraking: boolean,
    celebrate: boolean,
  ): void {
    // Wheel spin & front wheel steering pivot
    r.wheelSpin -= r.speed * dt * 1.85;
    for (const w of r.rig.wheels) {
      w.rotation.x = r.wheelSpin;
    }
    for (const fp of r.rig.frontWheelPivots) {
      fp.rotation.y = r.steerAngle;
    }

    // Steering wheel & baby hands/head animation
    r.rig.steeringWheel.rotation.z = r.steerAngle * 1.9;
    r.rig.leftArm.rotation.z = r.steerAngle * 0.45;
    r.rig.rightArm.rotation.z = r.steerAngle * 0.45;

    // Body roll into corners + suspension bounce
    const targetRoll = -steerInput * Math.min(1, Math.abs(r.speed) / 35) * 0.08;
    r.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(r.rig.bodyGroup.rotation.z, targetRoll, 8, dt);

    if (celebrate) {
      const t = this.clock.elapsedTime * 7;
      r.rig.driverGroup.position.y = 0.78 + Math.abs(Math.sin(t)) * 0.25;
      r.rig.leftArm.rotation.x = -1.2 + Math.sin(t) * 0.45;
      r.rig.rightArm.rotation.x = -1.2 - Math.sin(t) * 0.45;
      r.rig.driverHead.rotation.y = Math.sin(t * 0.5) * 0.3;
    } else {
      r.rig.driverHead.rotation.y = THREE.MathUtils.damp(
        r.rig.driverHead.rotation.y,
        r.steerAngle * 0.6,
        8,
        dt,
      );
      r.rig.driverGroup.position.y =
        (r.spec.bodyStyle === 'monster' ? 1.04 : 0.76) +
        Math.sin(this.clock.elapsedTime * 18) * Math.min(0.02, Math.abs(r.speed) * 0.0004);
    }

    // Brake lights & Nitro exhaust flames
    r.rig.brakeLights.emissiveIntensity = isBraking ? 2.4 : 0.65;
    for (const flame of r.rig.flameCones) {
      flame.visible = r.isBoosting;
      if (r.isBoosting) {
        flame.scale.set(
          0.9 + Math.random() * 0.25,
          0.9 + Math.random() * 0.25,
          0.85 + Math.random() * 0.55,
        );
      }
    }

    // Police flashing lightbar
    if (r.rig.policeLights) {
      const flash = Math.floor(this.clock.elapsedTime * 8) % 2 === 0;
      r.rig.policeLights.red.emissiveIntensity = flash ? 2.4 : 0.2;
      r.rig.policeLights.blue.emissiveIntensity = flash ? 0.2 : 2.4;
    }
  }

  private updateCamera(dt: number): void {
    if (!this.playerRacer) return;
    const p = this.playerRacer.position;

    if (this.mode === 'results') {
      // Smooth celebration orbit around winning car
      const ang = this.clock.elapsedTime * 0.75;
      _camGoal.set(p.x + Math.cos(ang) * 7.5, p.y + 3.2, p.z + Math.sin(ang) * 7.5);
      this.camera.position.lerp(_camGoal, 1 - Math.exp(-4 * dt));
      this.camera.lookAt(p.x, p.y + 1.1, p.z);
      return;
    }

    const distMult =
      this.cameraDistanceSetting === 'close'
        ? 0.82
        : this.cameraDistanceSetting === 'far'
        ? 1.24
        : 1.0;

    const fwdX = -Math.sin(this.playerRacer.heading);
    const fwdZ = -Math.cos(this.playerRacer.heading);

    const chaseBack = (10.2 + (this.playerRacer.isBoosting ? 1.4 : 0)) * distMult;
    const chaseHeight = 4.35 * distMult;

    _camGoal.set(p.x - fwdX * chaseBack, p.y + chaseHeight, p.z - fwdZ * chaseBack);

    // Camera shake decay
    if (this.cameraShake > 0.005) {
      _camGoal.x += (Math.random() - 0.5) * this.cameraShake * 2;
      _camGoal.y += (Math.random() - 0.5) * this.cameraShake * 2;
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 10, dt);
    }

    const smooth = 1 - Math.exp(-9.5 * dt);
    this.camera.position.lerp(_camGoal, smooth);

    _camLook.set(p.x + fwdX * 9.5, p.y + 1.45, p.z + fwdZ * 9.5);
    this.camera.lookAt(_camLook);

    // Dynamic FOV boost sensation
    const speedRatio = THREE.MathUtils.clamp(Math.abs(this.playerRacer.speed) / 60, 0, 1);
    const targetFov = 60 + speedRatio * 7 + (this.playerRacer.isBoosting ? 8 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();

    // Move keyLight shadow frustum along with player so shadows stay crisp across entire track!
    this.keyLight.position.set(p.x + 35, p.y + 62, p.z + 30);
    this.keyLight.target.position.copy(p);
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      if (this.mode === 'results') {
        p.vel.y -= 6.5 * dt; // Confetti gravity
      }
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * dt;
      const alpha = 1 - p.life / p.maxLife;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
    }
  }

  private finishRace(): void {
    if (!this.playerRacer) return;
    this.mode = 'results';
    this.audio.stopEngine();
    this.audio.playVictoryFanfare();

    // Burst 3D confetti over the player car!
    const confettiColors = [0xef4444, 0xfacc15, 0x3b82f6, 0xec4899, 0x22c55e, 0xa855f7];
    const p = this.playerRacer.position;
    for (let i = 0; i < 85; i++) {
      this.spawnParticle(
        p.x + (Math.random() - 0.5) * 4,
        p.y + 2.5 + Math.random() * 2,
        p.z + (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 14,
        7 + Math.random() * 11,
        (Math.random() - 0.5) * 14,
        confettiColors[i % confettiColors.length],
        0.85,
        2.6,
      );
    }

    const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
    const playerPos = sorted.findIndex((x) => x.isPlayer) + 1;
    const pointsTable = [10, 6, 4, 3, 2, 1];

    const standings: RacerResultEntry[] = sorted.map((r, idx) => {
      const estFinish = r.finished
        ? r.finishTimeSec
        : this.raceElapsedSec + (1 - Math.min(0.99, r.t)) * 18 + idx * 1.1;
      const pts = pointsTable[idx] ?? 1;
      if (this.gameMode === 'championship') {
        this.champPoints[r.id] = (this.champPoints[r.id] ?? 0) + pts;
      }
      return {
        id: r.id,
        name: r.isPlayer ? `You (${r.spec.driverName})` : r.spec.driverName,
        carName: r.spec.name,
        color: r.spec.defaultColor,
        isPlayer: r.isPlayer,
        position: idx + 1,
        finishTimeSec: estFinish,
        pointsAwarded: pts,
      };
    });

    const diffBonus = this.difficulty === 'hard' ? 1.4 : this.difficulty === 'medium' ? 1.15 : 1.0;
    let coinsEarned = this.coinsCollectedInRun * 5;
    if (this.gameMode === 'coin_rush') {
      coinsEarned += this.coinsCollectedInRun * 8 + 40;
    } else if (this.gameMode === 'time_trial') {
      const trackSpec = getTrackById(this.trackId);
      coinsEarned += this.raceElapsedSec <= trackSpec.goldTimeSec ? 160 : 85;
    } else {
      const placeBonus = [140, 95, 65, 45, 30, 20][playerPos - 1] ?? 20;
      coinsEarned += Math.round(placeBonus * diffBonus);
    }

    let trophyEarned: string | null = null;
    if (this.gameMode === 'coin_rush' && this.coinsCollectedInRun >= 18) {
      trophyEarned = 'Golden Coin Master';
    } else if (this.gameMode === 'time_trial') {
      const trackSpec = getTrackById(this.trackId);
      if (this.raceElapsedSec <= trackSpec.goldTimeSec) trophyEarned = 'Gold Time Trophy';
    } else if (playerPos === 1) {
      trophyEarned =
        this.gameMode === 'championship' && this.champRound === 3
          ? 'Grand Prix Champion Cup'
          : '1st Place Gold Cup';
    } else if (playerPos === 2) {
      trophyEarned = '2nd Place Silver Cup';
    } else if (playerPos === 3) {
      trophyEarned = '3rd Place Bronze Cup';
    }

    const champStandings =
      this.gameMode === 'championship'
        ? sorted
            .map((r) => ({
              id: r.id,
              name: r.isPlayer ? `You (${r.spec.driverName})` : r.spec.driverName,
              color: r.spec.defaultColor,
              isPlayer: r.isPlayer,
              points: this.champPoints[r.id] ?? 0,
            }))
            .sort((a, b) => b.points - a.points)
        : undefined;

    this.callbacks.onRaceFinish({
      mode: this.gameMode,
      trackId: this.trackId,
      difficulty: this.difficulty,
      playerPosition: playerPos,
      playerTimeSec: this.raceElapsedSec,
      bestLapSec:
        this.playerRacer.bestLapSec === Infinity
          ? this.raceElapsedSec
          : this.playerRacer.bestLapSec,
      coinsEarned,
      trophyEarned,
      standings,
      championshipRound: this.gameMode === 'championship' ? this.champRound : undefined,
      championshipStandings: champStandings,
      coinRushCount: this.gameMode === 'coin_rush' ? this.coinsCollectedInRun : undefined,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.clearRaceWorld();
    this.shadowTexture.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
