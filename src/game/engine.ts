import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import {
  CharacterRig,
  createCatModel,
  createCharacterModel,
  createPigeonModel,
} from './models';
import { createMedinaTextures, MedinaTextures } from './textures';
import { BoxCollider, DialogueMessage, GamePhase, HudSnapshot, MissionId, WorldLabel } from './types';
import { buildMedinaWorld, MedinaWorld } from './world';

// Module-scope reusable math helpers (zero GC inside render loop)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _proj = new THREE.Vector3();

interface LeaderEntity {
  id: 'driss' | 'mehdi' | 'allal';
  name: string;
  role: string;
  rig: CharacterRig;
  pos: THREE.Vector3;
  baseYaw: number;
}

interface TownsfolkEntity {
  id: string;
  rig: CharacterRig;
  waypoints: THREE.Vector3[];
  wpIndex: number;
  speed: number;
  pos: THREE.Vector3;
  yaw: number;
  line: string;
  bubbleTimer: number;
  cooldown: number;
  walkPhase: number;
}

interface EnemyEntity {
  id: string;
  name: string;
  isBoss: boolean;
  rig: CharacterRig;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  alive: boolean;
  active: boolean;
  state: 'idle' | 'chase' | 'windup' | 'attack' | 'recover' | 'slam_windup';
  stateTimer: number;
  hitFlash: number;
  walkPhase: number;
  attackRange: number;
  damage: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  radius: number;
  maxRadius: number;
  life: number;
  hitPlayer: boolean;
}

interface HealthDrop {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  life: number;
}

const TOWNSFOLK_LINES = [
  'هي مرحبا يا أخي، كيف حالك؟',
  'صباح النور أ سي مروان!',
  'الله ينصر أولاد البلاد!',
  'انتبه من الدورية فالساحة!',
  'الحي اليوم عامر بالعيون… رد البال!',
];

export class MoroccanGameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: MedinaTextures;
  private world!: MedinaWorld;
  private audio = new GameAudio();
  private isSoftwareGl = false;

  // Entities
  private playerRig!: CharacterRig;
  private playerPos = new THREE.Vector3(0, 0, 9.5);
  private playerYaw = Math.PI;
  private playerHp = 100;
  private readonly playerMaxHp = 100;
  private playerWalkPhase = 0;
  private footstepTimer = 0;
  private playerHitFlash = 0;

  // Direction chevron around Marwan pointing to active objective
  private playerChevron!: THREE.Group;
  private slashArc!: THREE.Mesh;
  private slashTimer = 0;

  // Combat / Dash timers
  private attackCooldown = 0;
  private attackAnimTimer = 0;
  private dashCooldown = 0;
  private dashTimer = 0;
  private dashDir = new THREE.Vector3();
  private invulnTimer = 0;
  private screenShake = 0;
  private damageFlash = 0;

  // Camera orbit state
  private camYaw = 0; // 0 = behind south looking north
  private camPitch = 0.42;
  private readonly camDist = 9.2;
  private camCurrentPos = new THREE.Vector3(0, 6, 18);
  private camCurrentLook = new THREE.Vector3(0, 1.5, 6);
  private titleOrbitAngle = 0.35;

  // NPCs, Enemies, Animals
  private leaders: LeaderEntity[] = [];
  private townsfolk: TownsfolkEntity[] = [];
  private patrol: EnemyEntity[] = [];
  private boss!: EnemyEntity;
  private cats: { root: THREE.Group; tail: THREE.Mesh; legs: THREE.Mesh[]; center: THREE.Vector3; angle: number; speed: number; radius: number }[] = [];
  private pigeons: { root: THREE.Group; body: THREE.Group; home: THREE.Vector3; phase: number }[] = [];
  private particles: Particle[] = [];
  private particleGeo = new THREE.SphereGeometry(0.09, 6, 6);
  private shockwaves: ShockwaveRing[] = [];
  private healthDrops: HealthDrop[] = [];

  // Input state
  private joyX = 0;
  private joyY = 0;
  private keys = new Set<string>();

  // Game & Mission state
  private phase: GamePhase = 'title';
  private mission: MissionId = 1;
  private documentCollected = false;
  private passwordLearned = false;
  private cratesCollected = 0;
  private cratesDelivered = false;
  private allalTalked = false;
  private patrolDefeated = 0;
  private bossIntroduced = false;
  private hitsLanded = 0;
  private elapsedSec = 0;

  private dialogueQueue: DialogueMessage[] = [];
  private dialogueIndex = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;

  // Interact state
  private activeInteract: { prompt: string; action: () => void } | null = null;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private snapshotAccum = 0;
  private animTime = 0;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    try {
      this.initScene();
    } catch {
      this.onSnapshot(this.buildSnapshot(true));
      return;
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.onSnapshot(this.buildSnapshot(false));
    this.tick();
  }

  private initScene(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // Cap pixel ratio at 1.75 for crisp mobile perf, 1.0 on software WebGL
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.container.innerHTML = '';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    // Warm late-afternoon Moroccan golden sky + matching horizon fog
    const skyColor = 0xe9c496;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0155);

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.2, 160);

    // Zero-dependency procedural studio environment reflections for brass/water/saber
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Balanced 3-point warm/cool lighting (single shadow caster for mobile perf)
    const hemi = new THREE.HemisphereLight(0xaad1f0, 0xb8844c, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe0ad, 2.05);
    sun.position.set(22, 34, 18);
    sun.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      sun.shadow.mapSize.width = 1024;
      sun.shadow.mapSize.height = 1024;
      sun.shadow.camera.near = 4;
      sun.shadow.camera.far = 90;
      const d = 28;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xffb36b, 0.45);
    rim.position.set(-20, 14, -22);
    this.scene.add(rim);

    // Procedural textures & Moroccan medina world
    this.textures = createMedinaTextures(this.renderer);
    this.world = buildMedinaWorld(this.textures);
    this.scene.add(this.world.group);

    this.initPlayer();
    this.initLeaders();
    this.initTownsfolk();
    this.initEnemies();
    this.initAnimals();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleContextRestored = () => {
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
  };

  private initPlayer(): void {
    this.playerRig = createCharacterModel({
      robeColor: 0x22634c, // Emerald-olive Moroccan djellaba
      accentColor: 0xdba53e,
      headwear: 'tarbouche',
      headwearColor: 0xc22b22,
      hasMustache: true,
      weaponType: 'cane',
      shadowTexture: this.textures.contactShadow,
    });
    this.playerPos.copy(this.world.playerSpawn);
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.scene.add(this.playerRig.root);

    // Objective pointer chevron hovering around Marwan at ankle height
    this.playerChevron = new THREE.Group();
    const chevMat = new THREE.MeshBasicMaterial({ color: 0xffc845, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 3), chevMat);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0.16, 1.38);
    this.playerChevron.add(arrow);
    this.scene.add(this.playerChevron);

    // Golden cane-slash arc effect
    this.slashArc = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.85, 16, 1, -Math.PI * 0.42, Math.PI * 0.84),
      new THREE.MeshBasicMaterial({
        color: 0xffcf5e,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.slashArc.rotation.x = -Math.PI / 2;
    this.slashArc.position.y = 1.05;
    this.playerRig.root.add(this.slashArc);
  }

  private initLeaders(): void {
    const defs: {
      id: 'driss' | 'mehdi' | 'allal';
      name: string;
      role: string;
      pos: THREE.Vector3;
      yaw: number;
      opts: Parameters<typeof createCharacterModel>[0];
    }[] = [
      {
        id: 'driss',
        name: 'الحاج إدريس',
        role: 'شيخ المقاومة',
        pos: this.world.leaderSpots.driss,
        yaw: -Math.PI * 0.72,
        opts: {
          robeColor: 0xf0e8d6,
          accentColor: 0xc99c3c,
          headwear: 'turban',
          hasBeard: true,
          beardColor: 0xebe4d8,
          hasSelham: true,
          hasMarker: true,
          markerColor: 0xebb038,
          weaponType: 'staff',
          shadowTexture: this.textures.contactShadow,
        },
      },
      {
        id: 'mehdi',
        name: 'سي المهدي',
        role: 'مسؤول الإمداد',
        pos: this.world.leaderSpots.mehdi,
        yaw: Math.PI * 0.52,
        opts: {
          robeColor: 0x224a78,
          accentColor: 0xe3ad3e,
          headwear: 'tarbouche',
          headwearColor: 0xb82722,
          hasMustache: true,
          hasSpectacles: true,
          hasSatchel: true,
          hasMarker: true,
          markerColor: 0x4fb3ff,
          weaponType: 'none',
          shadowTexture: this.textures.contactShadow,
        },
      },
      {
        id: 'allal',
        name: 'سي علال',
        role: 'قائد الميدان',
        pos: this.world.leaderSpots.allal,
        yaw: -Math.PI * 0.85,
        opts: {
          robeColor: 0x7c4f2e,
          accentColor: 0xdba53e,
          headwear: 'razza',
          headwearColor: 0xe8c47a,
          hasBeard: true,
          beardColor: 0x2f241c,
          hasMarker: true,
          markerColor: 0x43c98a,
          weaponType: 'lantern',
          shadowTexture: this.textures.contactShadow,
        },
      },
    ];

    this.leaders = defs.map((d) => {
      const rig = createCharacterModel(d.opts);
      rig.root.position.copy(d.pos);
      rig.root.rotation.y = d.yaw;
      this.scene.add(rig.root);
      return { id: d.id, name: d.name, role: d.role, rig, pos: d.pos.clone(), baseYaw: d.yaw };
    });
  }

  private initTownsfolk(): void {
    const configs = [
      {
        id: 'tf1',
        robe: 0xa64531,
        accent: 0xe8c578,
        hw: 'tarbouche' as const,
        pts: [new THREE.Vector3(-4.5, 0, -3.5), new THREE.Vector3(4.5, 0, -3.5), new THREE.Vector3(4.5, 0, 5.5), new THREE.Vector3(-4.5, 0, 5.5)],
      },
      {
        id: 'tf2',
        robe: 0x3b6e78,
        accent: 0xf0e0b6,
        hw: 'scarf' as const,
        pts: [new THREE.Vector3(-12.5, 0, -16.5), new THREE.Vector3(4.5, 0, -16.5)],
      },
      {
        id: 'tf3',
        robe: 0xd4a24e,
        accent: 0x7a3820,
        hw: 'razza' as const,
        pts: [new THREE.Vector3(16.2, 0, 5.5), new THREE.Vector3(16.2, 0, 14.5)],
      },
      {
        id: 'tf4',
        robe: 0x6b476e,
        accent: 0xf2d99b,
        hw: 'scarf' as const,
        pts: [new THREE.Vector3(-5.2, 0, 15.8), new THREE.Vector3(5.8, 0, 15.8)],
      },
      {
        id: 'tf5',
        robe: 0x806a4a,
        accent: 0xebe1c7,
        hw: 'tarbouche' as const,
        pts: [new THREE.Vector3(12.2, 0, -5.2), new THREE.Vector3(12.2, 0, 5.2)],
      },
    ];

    this.townsfolk = configs.map((c, idx) => {
      const rig = createCharacterModel({
        robeColor: c.robe,
        accentColor: c.accent,
        headwear: c.hw,
        headwearColor: idx % 2 === 0 ? 0xc22b22 : 0xdcb45c,
        hasMustache: c.hw !== 'scarf',
        weaponType: 'none',
        shadowTexture: this.textures.contactShadow,
      });
      rig.root.position.copy(c.pts[0]);
      this.scene.add(rig.root);
      return {
        id: c.id,
        rig,
        waypoints: c.pts,
        wpIndex: 1 % c.pts.length,
        speed: 1.55 + (idx % 3) * 0.25,
        pos: c.pts[0].clone(),
        yaw: 0,
        line: TOWNSFOLK_LINES[idx % TOWNSFOLK_LINES.length],
        bubbleTimer: 0,
        cooldown: 2 + idx * 1.1,
        walkPhase: idx * 1.3,
      };
    });
  }

  private initEnemies(): void {
    this.patrol = this.world.patrolSpawns.map((spawn, idx) => {
      const rig = createCharacterModel({
        robeColor: 0x6f6848, // Vintage colonial khaki
        accentColor: 0xa62a24,
        headwear: 'pith',
        hasMustache: true,
        weaponType: 'baton',
        shadowTexture: this.textures.contactShadow,
      });
      rig.root.position.copy(spawn);
      rig.root.visible = false;
      this.scene.add(rig.root);
      return {
        id: `patrol-${idx}`,
        name: `جندي الدورية ${idx + 1}`,
        isBoss: false,
        rig,
        pos: spawn.clone(),
        yaw: 0,
        hp: 45,
        maxHp: 45,
        speed: 3.1,
        alive: true,
        active: false,
        state: 'idle',
        stateTimer: 0,
        hitFlash: 0,
        walkPhase: idx,
        attackRange: 1.9,
        damage: 11,
      };
    });

    const bossRig = createCharacterModel({
      robeColor: 0x1c2a42, // Imposing navy ceremonial coat
      accentColor: 0xc4262e,
      headwear: 'officer',
      hasMustache: true,
      beardColor: 0x211915,
      weaponType: 'saber',
      scale: 1.28,
      shadowTexture: this.textures.contactShadow,
    });
    bossRig.root.position.copy(this.world.bossSpawn);
    bossRig.root.visible = false;
    this.scene.add(bossRig.root);

    this.boss = {
      id: 'boss-laurent',
      name: 'الجنرال لوران',
      isBoss: true,
      rig: bossRig,
      pos: this.world.bossSpawn.clone(),
      yaw: 0,
      hp: 200,
      maxHp: 200,
      speed: 3.45,
      alive: true,
      active: false,
      state: 'idle',
      stateTimer: 0,
      hitFlash: 0,
      walkPhase: 0,
      attackRange: 2.55,
      damage: 16,
    };
  }

  private initAnimals(): void {
    const catDefs = [
      { color: 0xc97b38, center: new THREE.Vector3(-4.2, 0, 2.2), r: 2.1, spd: 0.75 },
      { color: 0xebe3d5, center: new THREE.Vector3(6.8, 0, -14.2), r: 1.8, spd: 0.65 },
    ];
    this.cats = catDefs.map((cd, i) => {
      const cat = createCatModel(cd.color, this.textures.contactShadow);
      cat.root.position.copy(cd.center);
      this.scene.add(cat.root);
      return { ...cat, center: cd.center, angle: i * 2.2, speed: cd.spd, radius: cd.r };
    });

    const pHomes = [
      new THREE.Vector3(2.9, 0, 2.4),
      new THREE.Vector3(-2.9, 0, 1.8),
      new THREE.Vector3(2.2, 0, -2.5),
    ];
    this.pigeons = pHomes.map((h, i) => {
      const p = createPigeonModel(this.textures.contactShadow);
      p.root.position.copy(h);
      this.scene.add(p.root);
      return { ...p, home: h, phase: i * 1.9 };
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (this.phase === 'playing') {
      if (e.code === 'Space' || e.code === 'KeyJ') this.triggerAttack();
      if (e.code === 'ShiftLeft' || e.code === 'KeyK') this.triggerDash();
      if (e.code === 'KeyE' || e.code === 'Enter') this.triggerInteract();
    } else if (this.phase === 'dialogue' && (e.code === 'Enter' || e.code === 'Space')) {
      this.advanceDialogue();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  // --- Public UI Controls ---
  public startGame(): void {
    this.audio.unlock();
    this.audio.playMissionFanfare();
    this.resetState(false);
    this.phase = 'playing';
    this.showBanner('المهمة 1: اكتشف المنشور الوطني في الساحة');
    this.onSnapshot(this.buildSnapshot(false));
  }

  public restartGame(): void {
    this.audio.unlock();
    this.audio.playMissionFanfare();
    this.resetState(false);
    this.phase = 'playing';
    this.showBanner('المهمة 1: اكتشف المنشور الوطني في الساحة');
    this.onSnapshot(this.buildSnapshot(false));
  }

  private resetState(toTitle: boolean): void {
    this.phase = toTitle ? 'title' : 'playing';
    this.mission = 1;
    this.documentCollected = false;
    this.passwordLearned = false;
    this.cratesCollected = 0;
    this.cratesDelivered = false;
    this.allalTalked = false;
    this.patrolDefeated = 0;
    this.bossIntroduced = false;
    this.hitsLanded = 0;
    this.elapsedSec = 0;
    this.dialogueQueue = [];
    this.dialogueIndex = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.activeInteract = null;

    this.playerPos.copy(this.world.playerSpawn);
    this.playerYaw = Math.PI;
    this.playerHp = this.playerMaxHp;
    this.playerHitFlash = 0;
    this.attackCooldown = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.invulnTimer = 0;
    this.screenShake = 0;
    this.damageFlash = 0;
    this.camYaw = 0;
    this.camPitch = 0.42;

    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.resetCharacterTint(this.playerRig);

    // Reset Document plinth
    this.world.documentPlinth.visible = true;
    const beacon = this.world.documentPlinth.getObjectByName('beacon');
    if (beacon) beacon.visible = true;

    // Reset Supply Crates
    this.world.supplyCrates.forEach((c) => {
      c.collected = false;
      c.group.visible = false;
    });

    // Reset Patrol
    this.patrol.forEach((e, i) => {
      e.pos.copy(this.world.patrolSpawns[i]);
      e.hp = e.maxHp;
      e.alive = true;
      e.active = false;
      e.state = 'idle';
      e.hitFlash = 0;
      e.rig.root.position.copy(e.pos);
      e.rig.root.visible = false;
      e.rig.body.rotation.x = 0;
      this.resetCharacterTint(e.rig);
    });

    // Reset Boss
    this.boss.pos.copy(this.world.bossSpawn);
    this.boss.hp = this.boss.maxHp;
    this.boss.alive = true;
    this.boss.active = false;
    this.boss.state = 'idle';
    this.boss.hitFlash = 0;
    this.boss.rig.root.position.copy(this.boss.pos);
    this.boss.rig.root.visible = false;
    this.boss.rig.body.rotation.x = 0;
    this.resetCharacterTint(this.boss.rig);

    // Clear shockwaves & drops
    this.shockwaves.forEach((s) => this.scene.remove(s.mesh));
    this.shockwaves = [];
    this.healthDrops.forEach((h) => this.scene.remove(h.mesh));
    this.healthDrops = [];
  }

  public setJoystick(nx: number, ny: number): void {
    this.joyX = THREE.MathUtils.clamp(nx, -1, 1);
    this.joyY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  public rotateCamera(deltaX: number, deltaY: number): void {
    if (this.phase !== 'playing' && this.phase !== 'dialogue') return;
    this.camYaw -= deltaX * 0.0068;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + deltaY * 0.0038, 0.24, 0.72);
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.onSnapshot(this.buildSnapshot(false));
    return muted;
  }

  public triggerAttack(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.attackCooldown > 0) return;

    this.attackCooldown = 0.42;
    this.attackAnimTimer = 0.26;
    this.slashTimer = 0.22;
    this.audio.playAttackSwing();

    // Small forward combat lunge
    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);
    this.moveWithCollision(fwdX * 0.48, fwdZ * 0.48);

    // Hit check against active patrol & boss
    const targets: EnemyEntity[] = [...this.patrol, this.boss];
    let hitAny = false;
    for (const enemy of targets) {
      if (!enemy.alive || !enemy.active) continue;
      const dx = enemy.pos.x - this.playerPos.x;
      const dz = enemy.pos.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      const maxRange = enemy.isBoss ? 3.15 : 2.7;
      if (dist <= maxRange) {
        // Generous arc check so mobile melee feels snappy & gratifying
        const toEnemyAngle = Math.atan2(dx, dz);
        let diff = toEnemyAngle - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < 1.35 || dist < 1.45) {
          this.damageEnemy(enemy, 25, dx / (dist || 1), dz / (dist || 1));
          hitAny = true;
        }
      }
    }
    if (hitAny) {
      this.screenShake = Math.max(this.screenShake, 0.22);
    }
  }

  public triggerDash(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.dashCooldown > 0) return;

    this.dashCooldown = 1.05;
    this.dashTimer = 0.2;
    this.invulnTimer = 0.28;
    this.audio.playDash();

    const move = this.getCameraRelativeInput();
    if (move.len > 0.1) {
      this.dashDir.set(move.x, 0, move.z).normalize();
      this.playerYaw = Math.atan2(this.dashDir.x, this.dashDir.z);
    } else {
      this.dashDir.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    }

    this.spawnParticles(this.playerPos.x, 0.4, this.playerPos.z, 0xe8cfb0, 7, 3.2);
  }

  public triggerInteract(): void {
    this.audio.unlock();
    if (this.phase === 'dialogue') {
      this.advanceDialogue();
      return;
    }
    if (this.phase !== 'playing' || !this.activeInteract) return;
    this.activeInteract.action();
  }

  private openDialogue(messages: DialogueMessage[]): void {
    if (messages.length === 0) return;
    this.dialogueQueue = messages;
    this.dialogueIndex = 0;
    this.phase = 'dialogue';
    this.joyX = 0;
    this.joyY = 0;
    const first = messages[0];
    this.audio.playDialogueChime();
    this.audio.speak(first.voiceText ?? first.text);
    this.onSnapshot(this.buildSnapshot(false));
  }

  public advanceDialogue(): void {
    if (this.phase !== 'dialogue') return;
    const current = this.dialogueQueue[this.dialogueIndex];
    if (this.dialogueIndex + 1 < this.dialogueQueue.length) {
      this.dialogueIndex++;
      const next = this.dialogueQueue[this.dialogueIndex];
      this.audio.playDialogueChime();
      this.audio.speak(next.voiceText ?? next.text);
      this.onSnapshot(this.buildSnapshot(false));
    } else {
      this.phase = 'playing';
      this.dialogueQueue = [];
      this.dialogueIndex = 0;
      if (current?.onCloseAction) {
        current.onCloseAction();
      }
      this.onSnapshot(this.buildSnapshot(false));
    }
  }

  private showBanner(text: string): void {
    this.bannerText = text;
    this.bannerTimer = 3.6;
  }

  private damageEnemy(enemy: EnemyEntity, dmg: number, dirX: number, dirZ: number): void {
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.hitFlash = 0.16;
    this.hitsLanded++;
    this.audio.playHit(enemy.isBoss);
    this.spawnParticles(enemy.pos.x, 1.25, enemy.pos.z, 0xffd059, 8, 4.5);

    // Slight knockback
    const kb = enemy.isBoss ? 0.32 : 0.72;
    this.moveEntityWithCollision(enemy.pos, dirX * kb, dirZ * kb, enemy.isBoss ? 0.65 : 0.48);

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.active = false;
      this.spawnParticles(enemy.pos.x, 1.0, enemy.pos.z, enemy.isBoss ? 0xffa62e : 0xd9b890, 14, 5.2);

      if (!enemy.isBoss) {
        this.patrolDefeated++;
        // Drop a glowing mint-tea/medkit heal pickup occasionally
        if (this.patrolDefeated <= 2) {
          this.spawnHealthDrop(enemy.pos.x, enemy.pos.z);
        }
        if (this.patrolDefeated >= this.patrol.length) {
          this.audio.playMissionFanfare();
          this.mission = 5;
          this.startMissionFive();
        }
      } else {
        // Boss defeated — VICTORY!
        this.audio.playVictory();
        this.phase = 'victory';
        this.onSnapshot(this.buildSnapshot(false));
      }
    }
  }

  private damagePlayer(dmg: number, sourceX: number, sourceZ: number): void {
    if (this.invulnTimer > 0 || this.phase !== 'playing') return;
    this.playerHp = Math.max(0, this.playerHp - dmg);
    this.invulnTimer = 0.55;
    this.playerHitFlash = 0.2;
    this.damageFlash = 0.65;
    this.screenShake = Math.max(this.screenShake, 0.35);
    this.audio.playHurt();

    const dx = this.playerPos.x - sourceX;
    const dz = this.playerPos.z - sourceZ;
    const d = Math.hypot(dx, dz) || 1;
    this.moveWithCollision((dx / d) * 0.65, (dz / d) * 0.65);

    if (this.playerHp <= 0) {
      this.phase = 'defeat';
      this.onSnapshot(this.buildSnapshot(false));
    }
  }

  private spawnHealthDrop(x: number, z: number): void {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({
        color: 0x3ad18f,
        emissive: 0x1e8c5b,
        emissiveIntensity: 0.7,
        roughness: 0.25,
      })
    );
    mesh.position.set(x, 0.55, z);
    this.scene.add(mesh);
    this.healthDrops.push({ mesh, pos: new THREE.Vector3(x, 0.55, z), life: 35 });
  }

  private spawnParticles(x: number, y: number, z: number, color: number, count: number, speed: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat.clone());
      m.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.65);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 3.0, Math.sin(ang) * spd),
        life: 0.48 + Math.random() * 0.2,
        maxLife: 0.68,
      });
    }
  }

  private spawnShockwave(x: number, z: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: 0xe64833, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.08, z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, radius: 0.6, maxRadius: 6.2, life: 0.75, hitPlayer: false });
    this.audio.playBossSlam();
    this.screenShake = Math.max(this.screenShake, 0.42);
  }

  private startMissionFive(): void {
    this.boss.pos.copy(this.world.bossSpawn);
    this.boss.rig.root.position.copy(this.boss.pos);
    this.boss.rig.root.visible = true;
    this.boss.hp = this.boss.maxHp;
    this.boss.alive = true;
    this.boss.active = true;
    this.boss.state = 'chase';
    this.bossIntroduced = true;

    // Give Marwan a small resistance stamina boost before the finale
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 35);

    this.openDialogue([
      {
        speaker: 'الجنرال لوران',
        role: 'قائد الحامية',
        text: 'وقّفوا! هاد الحي ولا تحت السيطرة ديالي… شكون لي كيتجرأ يقاوم؟',
        accent: 'crimson',
      },
      {
        speaker: 'مروان',
        role: 'ابن الحي',
        text: 'هاد الدرب عندو مولاه أ الجنرال! كلمة السر دارت… وغادي تخرج من هنا!',
        accent: 'emerald',
        onCloseAction: () => {
          this.showBanner('المهمة 5: اهزم الجنرال لوران لتحرير الحي!');
        },
      },
    ]);
  }

  private getCameraRelativeInput(): { x: number; z: number; len: number } {
    let rawX = this.joyX;
    let rawY = this.joyY; // negative = up/forward

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) rawY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) rawY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rawX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rawX += 1;

    const len = Math.hypot(rawX, rawY);
    if (len < 0.08) return { x: 0, z: 0, len: 0 };

    const nx = rawX / Math.max(1, len);
    const ny = rawY / Math.max(1, len);

    // Camera forward vector on XZ plane
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const worldX = rightX * nx + fwdX * (-ny);
    const worldZ = rightZ * nx + fwdZ * (-ny);
    return { x: worldX, z: worldZ, len: Math.min(1, len) };
  }

  private moveWithCollision(dx: number, dz: number): void {
    this.moveEntityWithCollision(this.playerPos, dx, dz, 0.52);
  }

  private moveEntityWithCollision(pos: THREE.Vector3, dx: number, dz: number, radius: number): void {
    const b = this.world.bounds;
    pos.x = THREE.MathUtils.clamp(pos.x + dx, b.minX + radius, b.maxX - radius);
    pos.z = THREE.MathUtils.clamp(pos.z + dz, b.minZ + radius, b.maxZ - radius);

    // Resolve circle vs AABB colliders smoothly
    for (let i = 0; i < this.world.colliders.length; i++) {
      const c: BoxCollider = this.world.colliders[i];
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const diffX = pos.x - closestX;
      const diffZ = pos.z - closestZ;
      const distSq = diffX * diffX + diffZ * diffZ;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = radius - dist;
          pos.x += (diffX / dist) * overlap;
          pos.z += (diffZ / dist) * overlap;
        } else {
          // Inside box edge fallback: push out smallest axis
          const dLeft = Math.abs(pos.x - c.minX);
          const dRight = Math.abs(c.maxX - pos.x);
          const dTop = Math.abs(pos.z - c.minZ);
          const dBot = Math.abs(c.maxZ - pos.z);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) pos.x = c.minX - radius;
          else if (m === dRight) pos.x = c.maxX + radius;
          else if (m === dTop) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      }
    }
  }

  private resetCharacterTint(rig: CharacterRig): void {
    for (let i = 0; i < rig.hitMaterials.length; i++) {
      rig.hitMaterials[i].color.setHex(rig.baseColors[i]);
      rig.hitMaterials[i].emissive.setHex(0x000000);
    }
  }

  private applyHitFlash(rig: CharacterRig, active: boolean): void {
    for (let i = 0; i < rig.hitMaterials.length; i++) {
      rig.hitMaterials[i].emissive.setHex(active ? 0xff4b33 : 0x000000);
    }
  }

  private getCurrentObjectiveTarget(): { pos: THREE.Vector3; label: string } | null {
    if (this.mission === 1 && !this.documentCollected) {
      return { pos: this.world.documentPlinth.position, label: 'الوثيقة الوطنية' };
    }
    if (this.mission === 2) {
      return { pos: this.world.leaderSpots.driss, label: 'الحاج إدريس' };
    }
    if (this.mission === 3) {
      // Closest uncollected crate, else Si El Mehdi
      let best: THREE.Vector3 | null = null;
      let bestDist = Infinity;
      let bestLabel = 'سي المهدي';
      for (const c of this.world.supplyCrates) {
        if (c.collected) continue;
        const d = this.playerPos.distanceTo(c.pos);
        if (d < bestDist) {
          bestDist = d;
          best = c.pos;
          bestLabel = c.label;
        }
      }
      return best ? { pos: best, label: bestLabel } : { pos: this.world.leaderSpots.mehdi, label: 'سي المهدي' };
    }
    if (this.mission === 4) {
      if (!this.allalTalked) {
        return { pos: this.world.leaderSpots.allal, label: 'سي علال' };
      }
      let nearest: EnemyEntity | null = null;
      let bestDist = Infinity;
      for (const e of this.patrol) {
        if (!e.alive || !e.active) continue;
        const d = this.playerPos.distanceTo(e.pos);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      return nearest ? { pos: nearest.pos, label: nearest.name } : null;
    }
    if (this.mission === 5 && this.boss.alive) {
      return { pos: this.boss.pos, label: 'الجنرال لوران' };
    }
    return null;
  }

  private updateInteractables(): void {
    this.activeInteract = null;
    if (this.phase !== 'playing') return;

    // 1. Mission 1 Document Plinth
    if (this.mission === 1 && !this.documentCollected) {
      if (this.playerPos.distanceTo(this.world.documentPlinth.position) < 2.8) {
        this.activeInteract = {
          prompt: 'التقط الوثيقة',
          action: () => {
            this.documentCollected = true;
            this.world.documentPlinth.getObjectByName('floatingItem')!.visible = false;
            this.world.documentPlinth.getObjectByName('beacon')!.visible = false;
            this.audio.playPickup();
            this.spawnParticles(this.world.documentPlinth.position.x, 1.3, this.world.documentPlinth.position.z, 0xffcc4a, 12, 3.6);
            this.openDialogue([
              {
                speaker: 'منشور سري',
                role: 'وثيقة المرحلة',
                text: 'يا أولاد الدرب، الوقت قريب! الحاج إدريس كيتسناك قرب الباب الشرقي باش يعطيك كلمة السر ديال المقاومة.',
                accent: 'gold',
                onCloseAction: () => {
                  this.mission = 2;
                  this.audio.playMissionFanfare();
                  this.showBanner('المهمة 2: توجّه إلى الحاج إدريس لأخذ كلمة السر');
                },
              },
            ]);
          },
        };
        return;
      }
    }

    // 2. Mission 3 Auto-collect Supply Crates when very close or via Interact
    if (this.mission === 3) {
      for (const c of this.world.supplyCrates) {
        if (c.collected) continue;
        const d = this.playerPos.distanceTo(c.pos);
        if (d < 1.55) {
          this.collectCrate(c);
          return;
        }
        if (d < 2.9) {
          this.activeInteract = {
            prompt: 'اجمع الصندوق',
            action: () => this.collectCrate(c),
          };
          return;
        }
      }
    }

    // 3. Leaders interaction
    for (const leader of this.leaders) {
      if (this.playerPos.distanceTo(leader.pos) < 3.1) {
        if (leader.id === 'driss' && this.mission === 2) {
          this.activeInteract = {
            prompt: 'تكلّم مع الحاج إدريس',
            action: () => {
              this.passwordLearned = true;
              this.openDialogue([
                {
                  speaker: 'الحاج إدريس',
                  role: 'شيخ المقاومة',
                  text: 'مرحبا بولدي مروان! وصلاتني خبارك. خُذ كلمة السر: «الفجر قريب».',
                  accent: 'gold',
                },
                {
                  speaker: 'الحاج إدريس',
                  role: 'شيخ المقاومة',
                  text: 'دابا سير جمع 3 صناديق ورسائل مخبية فالدروب، وسلّمهم لسي المهدي فالسوق!',
                  accent: 'gold',
                  onCloseAction: () => {
                    this.mission = 3;
                    this.world.supplyCrates.forEach((sc) => (sc.group.visible = true));
                    this.audio.playMissionFanfare();
                    this.showBanner('المهمة 3: اجمع 3 صناديق ثم سلّمها إلى سي المهدي');
                  },
                },
              ]);
            },
          };
          return;
        }

        if (leader.id === 'mehdi' && this.mission === 3) {
          if (this.cratesCollected >= 3) {
            this.activeInteract = {
              prompt: 'سلّم الإمدادات لسي المهدي',
              action: () => {
                this.cratesDelivered = true;
                this.openDialogue([
                  {
                    speaker: 'سي المهدي',
                    role: 'مسؤول الإمداد',
                    text: 'بارك الله فيك أ مروان! «الفجر قريب»… الوصل ديال الأمانة كامل.',
                    accent: 'indigo',
                  },
                  {
                    speaker: 'سي المهدي',
                    role: 'مسؤول الإمداد',
                    text: 'سير دابا عند سي علال فالساحة الشرقية، الدورية ديال الاستعمار راها ناوية تطوّق الحومة!',
                    accent: 'indigo',
                    onCloseAction: () => {
                      this.mission = 4;
                      this.audio.playMissionFanfare();
                      this.showBanner('المهمة 4: تحدّث مع سي علال لتأمين الممر');
                    },
                  },
                ]);
              },
            };
          } else {
            this.activeInteract = {
              prompt: 'تكلّم مع سي المهدي',
              action: () => {
                this.openDialogue([
                  {
                    speaker: 'سي المهدي',
                    role: 'مسؤول الإمداد',
                    text: `باقي ليك ${3 - this.cratesCollected} صناديق مخبية فالحومة. تبع السهم الذهبي ورجعهم ليا!`,
                    accent: 'indigo',
                  },
                ]);
              },
            };
          }
          return;
        }

        if (leader.id === 'allal' && this.mission === 4 && !this.allalTalked) {
          this.activeInteract = {
            prompt: 'تكلّم مع سي علال',
            action: () => {
              this.allalTalked = true;
              this.openDialogue([
                {
                  speaker: 'سي علال',
                  role: 'قائد الميدان',
                  text: 'مزيان ملي وصلتي أ مروان! دخلات دورية صغيرة للساحة… خاصنا نأمنو الممر دابا!',
                  accent: 'emerald',
                  onCloseAction: () => {
                    this.patrol.forEach((e, i) => {
                      e.pos.copy(this.world.patrolSpawns[i]);
                      e.rig.root.position.copy(e.pos);
                      e.rig.root.visible = true;
                      e.active = true;
                      e.state = 'chase';
                    });
                    this.showBanner('اقضِ على الدورية في الساحة (3 جنود)');
                  },
                },
              ]);
            },
          };
          return;
        }

        // Casual greeting if talking out of sequence
        this.activeInteract = {
          prompt: `سلّم على ${leader.name}`,
          action: () => {
            const line =
              leader.id === 'driss'
                ? 'الله يعاونك أولدي، رد البال فالدروب!'
                : leader.id === 'mehdi'
                ? 'السوق هادئ دابا، ولكن العين خاصها تبقى محلولة.'
                : 'الشباب كاملين واجدين… الفجر قريب!';
            this.openDialogue([{ speaker: leader.name, role: leader.role, text: line, accent: 'gold' }]);
          },
        };
        return;
      }
    }
  }

  private collectCrate(crate: { id: number; group: THREE.Group; collected: boolean; pos: THREE.Vector3; label: string }): void {
    if (crate.collected) return;
    crate.collected = true;
    crate.group.visible = false;
    this.cratesCollected++;
    this.audio.playPickup();
    this.spawnParticles(crate.pos.x, 0.9, crate.pos.z, 0xffd152, 12, 4.0);
    if (this.cratesCollected >= 3) {
      this.showBanner('جمعتِ الصناديق الثلاثة! سلّمها الآن إلى سي المهدي');
      this.audio.playMissionFanfare();
    } else {
      this.showBanner(`تم جمع صندوق (${this.cratesCollected}/3) — ${crate.label}`);
    }
  }

  private updatePlayer(dt: number): void {
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.playerHitFlash > 0) {
      this.playerHitFlash = Math.max(0, this.playerHitFlash - dt);
      this.applyHitFlash(this.playerRig, this.playerHitFlash > 0);
    }

    if (this.phase === 'playing') {
      if (this.dashTimer > 0) {
        this.dashTimer = Math.max(0, this.dashTimer - dt);
        const dashSpeed = 16.5;
        this.moveWithCollision(this.dashDir.x * dashSpeed * dt, this.dashDir.z * dashSpeed * dt);
      } else {
        const move = this.getCameraRelativeInput();
        const speed = 6.9;
        if (move.len > 0.08) {
          this.moveWithCollision(move.x * speed * move.len * dt, move.z * speed * move.len * dt);
          const targetYaw = Math.atan2(move.x, move.z);
          let diff = targetYaw - this.playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerYaw += diff * Math.min(1, dt * 13);

          this.playerWalkPhase += dt * 11.5 * move.len;
          this.footstepTimer -= dt;
          if (this.footstepTimer <= 0) {
            this.audio.playFootstep();
            this.footstepTimer = 0.34;
          }
        } else {
          this.playerWalkPhase = 0;
        }
      }

      // Collect nearby health drops
      for (let i = this.healthDrops.length - 1; i >= 0; i--) {
        const hd = this.healthDrops[i];
        hd.life -= dt;
        hd.mesh.rotation.y += dt * 2.5;
        hd.mesh.position.y = 0.55 + Math.sin(this.animTime * 4 + i) * 0.12;
        if (this.playerPos.distanceTo(hd.pos) < 1.35) {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 28);
          this.audio.playPickup();
          this.spawnParticles(hd.pos.x, 0.7, hd.pos.z, 0x3ad18f, 9, 3.2);
          this.scene.remove(hd.mesh);
          this.healthDrops.splice(i, 1);
          continue;
        }
        if (hd.life <= 0) {
          this.scene.remove(hd.mesh);
          this.healthDrops.splice(i, 1);
        }
      }
    }

    // Update rig transform & animations
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    const stride = this.phase === 'playing' && this.playerWalkPhase > 0 ? Math.sin(this.playerWalkPhase) : 0;
    this.playerRig.leftLeg.rotation.x = stride * 0.6;
    this.playerRig.rightLeg.rotation.x = -stride * 0.6;
    this.playerRig.leftArm.rotation.x = -stride * 0.45;
    this.playerRig.body.position.y = Math.abs(stride) * 0.055;

    if (this.attackAnimTimer > 0) {
      const p = 1 - this.attackAnimTimer / 0.26;
      this.playerRig.rightArm.rotation.x = -1.1;
      this.playerRig.rightArm.rotation.z = -1.1 + p * 2.2;
      this.playerRig.body.rotation.y = (p - 0.5) * 0.55;
    } else {
      this.playerRig.rightArm.rotation.x = THREE.MathUtils.lerp(this.playerRig.rightArm.rotation.x, stride * 0.45, Math.min(1, dt * 12));
      this.playerRig.rightArm.rotation.z = THREE.MathUtils.lerp(this.playerRig.rightArm.rotation.z, 0, Math.min(1, dt * 12));
      this.playerRig.body.rotation.y = THREE.MathUtils.lerp(this.playerRig.body.rotation.y, 0, Math.min(1, dt * 12));
    }

    // Slash arc visual fade
    if (this.slashTimer > 0) {
      this.slashTimer = Math.max(0, this.slashTimer - dt);
      const t = this.slashTimer / 0.22;
      (this.slashArc.material as THREE.MeshBasicMaterial).opacity = t * 0.85;
      this.slashArc.rotation.z = (1 - t) * 1.4 - 0.7;
    } else {
      (this.slashArc.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Update golden ground chevron pointing to active objective
    const obj = this.getCurrentObjectiveTarget();
    if (obj && this.phase === 'playing') {
      this.playerChevron.visible = true;
      this.playerChevron.position.set(this.playerPos.x, 0.04, this.playerPos.z);
      const ang = Math.atan2(obj.pos.x - this.playerPos.x, obj.pos.z - this.playerPos.z);
      this.playerChevron.rotation.y = ang;
    } else {
      this.playerChevron.visible = false;
    }
  }

  private updateEnemies(dt: number): void {
    const all: EnemyEntity[] = [...this.patrol, this.boss];
    for (const e of all) {
      if (!e.alive) {
        if (e.rig.root.visible) {
          // Collapse animation
          e.rig.body.rotation.x = THREE.MathUtils.lerp(e.rig.body.rotation.x, -Math.PI / 2, Math.min(1, dt * 6));
          e.rig.body.position.y = THREE.MathUtils.lerp(e.rig.body.position.y, -0.35, Math.min(1, dt * 6));
          if (e.rig.body.rotation.x < -1.45) e.rig.root.visible = false;
        }
        continue;
      }
      if (!e.active) continue;

      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        this.applyHitFlash(e.rig, e.hitFlash > 0);
      }

      if (this.phase !== 'playing') {
        e.rig.root.position.copy(e.pos);
        continue;
      }

      const dx = this.playerPos.x - e.pos.x;
      const dz = this.playerPos.z - e.pos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const targetYaw = Math.atan2(dx, dz);

      if (e.state === 'chase') {
        e.yaw = targetYaw;
        if (dist > e.attackRange * 0.85) {
          const mx = (dx / dist) * e.speed * dt;
          const mz = (dz / dist) * e.speed * dt;
          this.moveEntityWithCollision(e.pos, mx, mz, e.isBoss ? 0.65 : 0.48);
          e.walkPhase += dt * 8.5;
        } else {
          if (e.isBoss && Math.random() < 0.38) {
            e.state = 'slam_windup';
            e.stateTimer = 0.72;
          } else {
            e.state = 'windup';
            e.stateTimer = e.isBoss ? 0.55 : 0.48;
          }
          e.walkPhase = 0;
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        e.yaw = targetYaw;
        e.rig.rightArm.rotation.x = -1.6;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.22;
          if (dist < e.attackRange + 0.55) {
            this.damagePlayer(e.damage, e.pos.x, e.pos.z);
          }
        }
      } else if (e.state === 'slam_windup') {
        e.stateTimer -= dt;
        e.rig.rightArm.rotation.x = -2.2;
        e.rig.leftArm.rotation.x = -2.2;
        e.rig.body.position.y = Math.sin((1 - e.stateTimer / 0.72) * Math.PI) * 0.55;
        if (e.stateTimer <= 0) {
          e.rig.body.position.y = 0;
          e.rig.leftArm.rotation.x = 0;
          this.spawnShockwave(e.pos.x, e.pos.z);
          e.state = 'recover';
          e.stateTimer = 0.65;
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        e.rig.rightArm.rotation.x = 0.85;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.isBoss ? 0.52 : 0.68;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        e.rig.rightArm.rotation.x = THREE.MathUtils.lerp(e.rig.rightArm.rotation.x, 0, Math.min(1, dt * 8));
        if (e.stateTimer <= 0) {
          e.state = 'chase';
        }
      }

      // Soft separation between patrol soldiers
      if (!e.isBoss) {
        for (const other of this.patrol) {
          if (other === e || !other.alive || !other.active) continue;
          const sx = e.pos.x - other.pos.x;
          const sz = e.pos.z - other.pos.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.01 && sd < 1.35) {
            e.pos.x += (sx / sd) * dt * 1.6;
            e.pos.z += (sz / sd) * dt * 1.6;
          }
        }
      }

      const stride = e.walkPhase > 0 ? Math.sin(e.walkPhase) : 0;
      e.rig.leftLeg.rotation.x = stride * 0.55;
      e.rig.rightLeg.rotation.x = -stride * 0.55;
      e.rig.leftArm.rotation.x = e.state === 'slam_windup' ? -2.2 : -stride * 0.38;
      e.rig.root.position.copy(e.pos);
      e.rig.root.rotation.y = e.yaw;
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const progress = 1 - Math.max(0, sw.life / 0.75);
      sw.radius = 0.6 + progress * (sw.maxRadius - 0.6);
      sw.mesh.scale.setScalar(sw.radius);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - progress) * 0.9);
      const dist = Math.hypot(this.playerPos.x - sw.mesh.position.x, this.playerPos.z - sw.mesh.position.z);
      if (!sw.hitPlayer && Math.abs(dist - sw.radius) < 0.75) {
        sw.hitPlayer = true;
        this.damagePlayer(18, sw.mesh.position.x, sw.mesh.position.z);
      }
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        sw.mesh.geometry.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  private updateAmbientWorld(dt: number): void {
    // Rotate leader overhead markers & gentle idle bob
    for (const l of this.leaders) {
      if (l.rig.marker) {
        l.rig.marker.rotation.y += dt * 1.8;
        l.rig.marker.position.y = 2.48 + Math.sin(this.animTime * 2.8) * 0.14;
      }
      l.rig.head.rotation.y = Math.sin(this.animTime * 0.8 + l.baseYaw) * 0.14;
    }

    // Animate fountain splash ring
    if (this.world.fountainSplash) {
      const s = 0.85 + Math.sin(this.animTime * 3.5) * 0.18;
      this.world.fountainSplash.scale.set(s, s, 1);
    }

    // Animate Mission 1 parchment scroll & Mission 3 supply crates
    const docItem = this.world.documentPlinth.getObjectByName('floatingItem');
    if (docItem && docItem.visible) {
      docItem.position.y = 1.38 + Math.sin(this.animTime * 2.6) * 0.12;
      docItem.rotation.y += dt * 1.1;
    }
    for (const c of this.world.supplyCrates) {
      if (!c.group.visible) continue;
      const item = c.group.getObjectByName('floatingItem');
      const ring = c.group.getObjectByName('beaconRing');
      if (item) {
        item.position.y = 0.52 + Math.sin(this.animTime * 3 + c.id) * 0.1;
        item.rotation.y += dt * 0.9;
      }
      if (ring) {
        const rs = 0.92 + Math.sin(this.animTime * 4 + c.id) * 0.1;
        ring.scale.set(rs, rs, 1);
      }
    }

    // Townsfolk patrolling & proximity Darija speech bubbles
    for (const tf of this.townsfolk) {
      const target = tf.waypoints[tf.wpIndex];
      const dx = target.x - tf.pos.x;
      const dz = target.z - tf.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.45) {
        tf.wpIndex = (tf.wpIndex + 1) % tf.waypoints.length;
      } else {
        tf.pos.x += (dx / d) * tf.speed * dt;
        tf.pos.z += (dz / d) * tf.speed * dt;
        tf.yaw = Math.atan2(dx, dz);
        tf.walkPhase += dt * 6.5;
      }
      const st = Math.sin(tf.walkPhase);
      tf.rig.leftLeg.rotation.x = st * 0.42;
      tf.rig.rightLeg.rotation.x = -st * 0.42;
      tf.rig.leftArm.rotation.x = -st * 0.3;
      tf.rig.rightArm.rotation.x = st * 0.3;
      tf.rig.root.position.copy(tf.pos);
      tf.rig.root.rotation.y = tf.yaw;

      if (tf.bubbleTimer > 0) tf.bubbleTimer = Math.max(0, tf.bubbleTimer - dt);
      if (tf.cooldown > 0) tf.cooldown = Math.max(0, tf.cooldown - dt);

      if (this.phase === 'playing' && tf.cooldown <= 0 && this.playerPos.distanceTo(tf.pos) < 5.6) {
        tf.bubbleTimer = 3.8;
        tf.cooldown = 12 + Math.random() * 5;
      }
    }

    // Street cats wandering & swaying tails
    for (const c of this.cats) {
      c.angle += dt * c.speed * 0.55;
      const nx = c.center.x + Math.cos(c.angle) * c.radius;
      const nz = c.center.z + Math.sin(c.angle) * c.radius;
      c.root.rotation.y = Math.atan2(nx - c.root.position.x, nz - c.root.position.z);
      c.root.position.set(nx, 0, nz);
      c.tail.rotation.z = Math.sin(this.animTime * 4.5 + c.angle) * 0.4;
      c.legs.forEach((leg, li) => {
        leg.rotation.x = Math.sin(this.animTime * 7 + li * Math.PI) * 0.35;
      });
    }

    // Pigeons hopping around fountain
    for (const p of this.pigeons) {
      p.phase += dt * 3.2;
      p.root.position.x = p.home.x + Math.sin(p.phase * 0.35) * 0.85;
      p.root.position.z = p.home.z + Math.cos(p.phase * 0.28) * 0.85;
      p.root.rotation.y = p.phase * 0.5;
      p.body.position.y = Math.max(0, Math.sin(p.phase * 2.2)) * 0.08;
      p.body.rotation.x = Math.max(0, Math.sin(p.phase * 1.1)) * 0.28;
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const ratio = Math.max(0, p.life / p.maxLife);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
      p.mesh.scale.setScalar(0.5 + ratio * 0.8);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      // Sweeping scenic orbit showcasing the sunlit Moroccan medina, fountain & Marwan
      this.titleOrbitAngle += dt * 0.16;
      const r = 13.5;
      _vec3.set(Math.sin(this.titleOrbitAngle) * r, 6.2, 2.5 + Math.cos(this.titleOrbitAngle) * r);
      _vec3b.set(0, 1.8, 1.5);
      this.camCurrentPos.lerp(_vec3, Math.min(1, dt * 3));
      this.camCurrentLook.lerp(_vec3b, Math.min(1, dt * 3));
    } else {
      const horDist = Math.cos(this.camPitch) * this.camDist;
      const height = Math.sin(this.camPitch) * this.camDist + 1.4;
      _vec3.set(
        this.playerPos.x + Math.sin(this.camYaw) * horDist,
        height,
        this.playerPos.z + Math.cos(this.camYaw) * horDist
      );
      // Keep camera within outer bounds slightly so walls don't block view badly
      _vec3.x = THREE.MathUtils.clamp(_vec3.x, -21.2, 21.2);
      _vec3.z = THREE.MathUtils.clamp(_vec3.z, -21.2, 21.2);
      _vec3b.set(this.playerPos.x, 1.45, this.playerPos.z);

      const damp = 1 - Math.exp(-8.5 * dt);
      this.camCurrentPos.lerp(_vec3, damp);
      this.camCurrentLook.lerp(_vec3b, damp);
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 1.4);
      shakeX = (Math.random() - 0.5) * this.screenShake * 0.65;
      shakeY = (Math.random() - 0.5) * this.screenShake * 0.55;
    }

    this.camera.position.set(this.camCurrentPos.x + shakeX, this.camCurrentPos.y + shakeY, this.camCurrentPos.z);
    this.camera.lookAt(this.camCurrentLook);
  }

  private projectToScreen(worldPos: THREE.Vector3, yOffset: number): { x: number; y: number; visible: boolean } {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    _proj.set(worldPos.x, worldPos.y + yOffset, worldPos.z);
    _proj.project(this.camera);
    const inFront = _proj.z >= -1 && _proj.z <= 1;
    const x = (_proj.x * 0.5 + 0.5) * w;
    const y = (-_proj.y * 0.5 + 0.5) * h;
    const visible = inFront && x > -40 && x < w + 40 && y > -40 && y < h + 40;
    return { x, y, visible };
  }

  private getMissionMeta(): { title: string; objective: string } {
    switch (this.mission) {
      case 1:
        return { title: 'اكتشاف القصة', objective: 'التقط الوثيقة الوطنية من الساحة' };
      case 2:
        return { title: 'التعارف', objective: 'توجّه إلى الحاج إدريس لأخذ كلمة السر' };
      case 3:
        return this.cratesCollected < 3
          ? { title: 'الإمداد', objective: `اجمع الصناديق المخبأة (${this.cratesCollected}/3)` }
          : { title: 'الإمداد', objective: 'سلّم الصناديق إلى سي المهدي' };
      case 4:
        return !this.allalTalked
          ? { title: 'تأمين الممر', objective: 'توجّه إلى سي علال في الساحة الشرقية' }
          : { title: 'تأمين الممر', objective: `اقضِ على الدورية (${this.patrolDefeated}/${this.patrol.length})` };
      case 5:
        return { title: 'المواجهة الأخيرة', objective: 'اهزم الجنرال لوران لتحرير الحي' };
    }
  }

  private buildSnapshot(webglError: boolean): HudSnapshot {
    const meta = this.getMissionMeta();
    const labels: WorldLabel[] = [];

    if (this.phase === 'playing') {
      // Leader labels
      for (const l of this.leaders) {
        const isTarget =
          (this.mission === 2 && l.id === 'driss') ||
          (this.mission === 3 && this.cratesCollected >= 3 && l.id === 'mehdi') ||
          (this.mission === 4 && !this.allalTalked && l.id === 'allal');
        const dist = this.playerPos.distanceTo(l.pos);
        if (dist < 26 || isTarget) {
          const p = this.projectToScreen(l.pos, 2.95);
          if (p.visible) {
            labels.push({
              id: `leader-${l.id}`,
              text: l.name,
              subtext: isTarget ? 'هدف المهمة' : l.role,
              kind: 'leader',
              x: p.x,
              y: p.y,
              visible: true,
              isCurrentTarget: isTarget,
            });
          }
        }
      }

      // Townsfolk Darija speech bubbles
      for (const tf of this.townsfolk) {
        if (tf.bubbleTimer <= 0) continue;
        const p = this.projectToScreen(tf.pos, 2.35);
        if (p.visible) {
          labels.push({
            id: `speech-${tf.id}`,
            text: tf.line,
            kind: 'speech',
            x: p.x,
            y: p.y,
            visible: true,
          });
        }
      }

      // Active patrol enemy mini HP bars
      for (const e of this.patrol) {
        if (!e.alive || !e.active) continue;
        const p = this.projectToScreen(e.pos, 2.35);
        if (p.visible) {
          labels.push({
            id: e.id,
            text: e.name,
            kind: 'enemy',
            x: p.x,
            y: p.y,
            visible: true,
            hpRatio: e.hp / e.maxHp,
          });
        }
      }

      // Collectibles (document & supply crates)
      if (this.mission === 1 && !this.documentCollected) {
        const p = this.projectToScreen(this.world.documentPlinth.position, 2.25);
        if (p.visible) {
          labels.push({ id: 'doc', text: 'الوثيقة الوطنية', kind: 'item', x: p.x, y: p.y, visible: true, isCurrentTarget: true });
        }
      }
      if (this.mission === 3) {
        for (const c of this.world.supplyCrates) {
          if (c.collected) continue;
          const p = this.projectToScreen(c.pos, 1.85);
          if (p.visible) {
            labels.push({ id: `crate-${c.id}`, text: c.label, kind: 'item', x: p.x, y: p.y, visible: true, isCurrentTarget: true });
          }
        }
      }
    }

    // Compass direction toward current objective relative to camera forward
    let targetAngleDeg: number | null = null;
    let targetDistance: number | null = null;
    const obj = this.getCurrentObjectiveTarget();
    if (obj && this.phase === 'playing') {
      const dx = obj.pos.x - this.playerPos.x;
      const dz = obj.pos.z - this.playerPos.z;
      targetDistance = Math.round(Math.hypot(dx, dz));
      const worldAngle = Math.atan2(dx, -dz); // 0 = north (-Z)
      const camFwdAngle = -this.camYaw;
      let rel = worldAngle - camFwdAngle;
      targetAngleDeg = (rel * 180) / Math.PI;
    }

    const activeDialogue =
      this.phase === 'dialogue' && this.dialogueQueue[this.dialogueIndex]
        ? {
            speaker: this.dialogueQueue[this.dialogueIndex].speaker,
            role: this.dialogueQueue[this.dialogueIndex].role,
            text: this.dialogueQueue[this.dialogueIndex].text,
            accent: this.dialogueQueue[this.dialogueIndex].accent ?? 'gold',
            stepIndex: this.dialogueIndex,
            totalSteps: this.dialogueQueue.length,
          }
        : null;

    return {
      phase: this.phase,
      mission: this.mission,
      missionTitle: meta.title,
      missionObjective: meta.objective,
      cratesCollected: this.cratesCollected,
      totalCrates: 3,
      patrolDefeated: this.patrolDefeated,
      patrolTotal: this.patrol.length,
      playerHp: Math.round(this.playerHp),
      playerMaxHp: this.playerMaxHp,
      bossActive: this.bossIntroduced && this.boss.active && this.boss.alive && (this.phase === 'playing' || this.phase === 'dialogue'),
      bossName: this.boss.name,
      bossHp: Math.round(this.boss.hp),
      bossMaxHp: this.boss.maxHp,
      interactPrompt: this.activeInteract?.prompt ?? null,
      interactAvailable: !!this.activeInteract,
      attackCooldownRatio: Math.min(1, this.attackCooldown / 0.42),
      dashCooldownRatio: Math.min(1, this.dashCooldown / 1.05),
      targetAngleDeg,
      targetDistance,
      muted: this.audio.isMuted(),
      dialogue: activeDialogue,
      bannerText: this.bannerTimer > 0 ? this.bannerText : null,
      labels,
      stats: {
        elapsedSec: Math.round(this.elapsedSec),
        hitsLanded: this.hitsLanded,
        cratesCollected: this.cratesCollected,
      },
      passwordLearned: this.passwordLearned,
      damageFlash: this.damageFlash,
      webglError,
    };
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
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

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.animTime += dt;

    if (this.phase === 'playing') {
      this.elapsedSec += dt;
    }
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);

    this.updatePlayer(dt);
    this.updateInteractables();
    this.updateEnemies(dt);
    this.updateAmbientWorld(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    // Emit HUD snapshots ~20fps to keep React silky fast on mobile
    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.05) {
      this.snapshotAccum = 0;
      this.onSnapshot(this.buildSnapshot(false));
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.audio.dispose();
    if (this.textures) this.textures.dispose();
    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.renderer.dispose();
    }
  }
}
