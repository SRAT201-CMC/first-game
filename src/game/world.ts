import * as THREE from 'three';
import { BoxCollider } from './types';
import { MedinaTextures } from './textures';
import {
  createArchwayModel,
  createDocumentPlinthModel,
  createFountainModel,
  createLanternPostModel,
  createMarketStallModel,
  createPalmTreeModel,
  createSupplyCrateModel,
  createVintageRadioStand,
} from './models';

export interface MedinaWorld {
  group: THREE.Group;
  colliders: BoxCollider[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  fountainSplash: THREE.Object3D | null;
  documentPlinth: THREE.Group;
  supplyCrates: { id: number; group: THREE.Group; collected: boolean; pos: THREE.Vector3; label: string }[];
  leaderSpots: {
    driss: THREE.Vector3;
    mehdi: THREE.Vector3;
    allal: THREE.Vector3;
  };
  bossSpawn: THREE.Vector3;
  patrolSpawns: THREE.Vector3[];
  playerSpawn: THREE.Vector3;
}

export function buildMedinaWorld(textures: MedinaTextures): MedinaWorld {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];

  const bounds = { minX: -21.5, maxX: 21.5, minZ: -21.5, maxZ: 21.5 };

  const addCollider = (cx: number, cz: number, sx: number, sz: number) => {
    colliders.push({
      minX: cx - sx / 2,
      maxX: cx + sx / 2,
      minZ: cz - sz / 2,
      maxZ: cz + sz / 2,
    });
  };

  // Extended surrounding desert/city ground so world never floats in an empty void
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ map: textures.sandOuter, roughness: 0.96, metalness: 0 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  group.add(outerGround);

  // Main cobblestone medina floor
  const medinaFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.MeshStandardMaterial({ map: textures.cobblestone, roughness: 0.88, metalness: 0.02 })
  );
  medinaFloor.rotation.x = -Math.PI / 2;
  medinaFloor.position.y = 0;
  medinaFloor.receiveShadow = true;
  group.add(medinaFloor);

  // Central tiled courtyard inlaid slightly above cobbles (no z-fighting)
  const plazaTile = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({ map: textures.courtyardTile, roughness: 0.72, metalness: 0.04 })
  );
  plazaTile.rotation.x = -Math.PI / 2;
  plazaTile.position.y = 0.02;
  plazaTile.receiveShadow = true;
  group.add(plazaTile);

  // Helper to place Moroccan house/building block with parapet & optional door/windows
  const wallMaterials = [
    new THREE.MeshStandardMaterial({ map: textures.wallOchre, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: textures.wallTerracotta, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: textures.wallCream, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: textures.wallRose, roughness: 0.9 }),
  ];
  const cedarDoorMat = new THREE.MeshStandardMaterial({ map: textures.cedarDoor, roughness: 0.7 });
  const blueDoorMat = new THREE.MeshStandardMaterial({ map: textures.blueDoor, roughness: 0.65 });
  const windowMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.55 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xc9a074, roughness: 0.94 });

  const addHouse = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    matIdx: number,
    opts?: { doorSide?: 's' | 'n' | 'e' | 'w'; blueDoor?: boolean; collider?: boolean }
  ) => {
    const house = new THREE.Group();
    house.position.set(cx, 0, cz);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMaterials[matIdx % wallMaterials.length]);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);

    // Roof recessed cap / parapet lip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.35, d + 0.24), roofMat);
    lip.position.y = h + 0.1;
    house.add(lip);

    // Upper floor shuttered windows
    for (let i = -1; i <= 1; i += 2) {
      if (w >= 5) {
        const winS = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.05, 0.14), windowMat);
        winS.position.set(i * (w * 0.25), h * 0.68, d / 2 + 0.02);
        house.add(winS);
        const winN = winS.clone();
        winN.position.z = -d / 2 - 0.02;
        house.add(winN);
      }
    }

    if (opts?.doorSide) {
      const dm = opts.blueDoor ? blueDoorMat : cedarDoorMat;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 0.16), dm);
      if (opts.doorSide === 's') door.position.set(0, 1.25, d / 2 + 0.02);
      if (opts.doorSide === 'n') door.position.set(0, 1.25, -d / 2 - 0.02);
      if (opts.doorSide === 'e') {
        door.rotation.y = Math.PI / 2;
        door.position.set(w / 2 + 0.02, 1.25, 0);
      }
      if (opts.doorSide === 'w') {
        door.rotation.y = Math.PI / 2;
        door.position.set(-w / 2 - 0.02, 1.25, 0);
      }
      house.add(door);
    }

    group.add(house);
    if (opts?.collider !== false) {
      addCollider(cx, cz, w, d);
    }
  };

  // Perimeter medina walls & houses framing the neighborhood
  // North wall (with grand central gate where General Laurent enters)
  addHouse(-14.5, -23.5, 17, 3.6, 6.2, 0, { doorSide: 's' });
  addHouse(14.5, -23.5, 17, 3.6, 6.8, 1, { doorSide: 's', blueDoor: true });

  // Grand North Gate archway
  const northGate = createArchwayModel(textures.wallCream, textures.zellige, 12.2, 7.2, 2.2);
  northGate.position.set(0, 0, -22.2);
  group.add(northGate);
  // Closed gate backdrop behind archway so player cannot exit
  const northBackdrop = new THREE.Mesh(new THREE.BoxGeometry(11, 6.2, 0.8), cedarDoorMat);
  northBackdrop.position.set(0, 3.1, -23.8);
  group.add(northBackdrop);

  // South wall houses
  addHouse(-12.5, 23.5, 21, 3.6, 6.0, 2, { doorSide: 'n', blueDoor: true });
  addHouse(12.5, 23.5, 21, 3.6, 6.4, 3, { doorSide: 'n' });
  const southArch = createArchwayModel(textures.wallTerracotta, textures.zellige, 7.2, 5.8, 1.8);
  southArch.position.set(0, 0, 22.4);
  group.add(southArch);

  // East & West perimeter walls
  addHouse(-23.5, -10.5, 3.6, 22, 6.6, 3);
  addHouse(-23.5, 11.5, 3.6, 20, 5.8, 0);
  addHouse(23.5, -10.5, 3.6, 22, 6.2, 2);
  addHouse(23.5, 11.5, 3.6, 20, 6.9, 1);

  // Interior medina buildings creating cozy alleys & courtyards (wide corridors >= 5m for mobile comfort!)
  // NW house cluster (Market alley behind it)
  addHouse(-11.5, -10.5, 7.2, 5.2, 5.6, 2, { doorSide: 'e', blueDoor: true });
  // NE house cluster (Hadj Driss alley beside it)
  addHouse(11.5, -10.5, 7.2, 5.2, 6.0, 0, { doorSide: 'w' });
  // SW house cluster
  addHouse(-12.0, 11.5, 6.8, 5.6, 5.4, 1, { doorSide: 'n', blueDoor: true });
  // SE house cluster (Si Allal courtyard beside it)
  addHouse(12.0, 11.5, 6.8, 5.6, 5.8, 3, { doorSide: 'w' });

  // Signature Horseshoe Archways framing the central plaza entrances
  const archNorth = createArchwayModel(textures.wallOchre, textures.zellige, 6.4, 5.4, 1.3);
  archNorth.position.set(0, 0, -7.8);
  group.add(archNorth);

  const archEast = createArchwayModel(textures.wallCream, textures.zellige, 6.4, 5.2, 1.3);
  archEast.rotation.y = Math.PI / 2;
  archEast.position.set(8.2, 0, 0.5);
  group.add(archEast);

  const archWest = createArchwayModel(textures.wallTerracotta, textures.zellige, 6.4, 5.2, 1.3);
  archWest.rotation.y = Math.PI / 2;
  archWest.position.set(-8.2, 0, 0.5);
  group.add(archWest);

  // Overhead wooden shading slats across the North-West souk alley
  const slatMat = new THREE.MeshStandardMaterial({ color: 0x7d5533, roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.35), slatMat);
    slat.position.set(-15.5, 4.4, -5.2 + i * 1.15);
    group.add(slat);
  }

  // Central Zellige Fountain
  const fountain = createFountainModel(textures);
  fountain.position.set(0, 0, 0.5);
  group.add(fountain);
  addCollider(0, 0.5, 4.9, 4.9);
  const fountainSplash = fountain.getObjectByName('waterRing') ?? null;

  // Market stalls in the NW Souk & SW corner
  const stallA = createMarketStallModel(textures.awningStripeA, textures.rugPattern);
  stallA.position.set(-16.2, 0, -1.8);
  stallA.rotation.y = Math.PI / 2;
  group.add(stallA);
  addCollider(-16.2, -1.8, 1.6, 3.2);

  const stallB = createMarketStallModel(textures.awningStripeB, textures.rugPattern);
  stallB.position.set(-16.2, 0, 3.2);
  stallB.rotation.y = Math.PI / 2;
  group.add(stallB);
  addCollider(-16.2, 3.2, 1.6, 3.2);

  const stallC = createMarketStallModel(textures.awningStripeA, textures.rugPattern);
  stallC.position.set(16.2, 0, -2.2);
  stallC.rotation.y = -Math.PI / 2;
  group.add(stallC);
  addCollider(16.2, -2.2, 1.6, 3.2);

  // Vintage 1950s radio stand near the central square corner
  const radioStand = createVintageRadioStand();
  radioStand.position.set(-6.0, 0, 6.2);
  radioStand.rotation.y = Math.PI * 0.78;
  group.add(radioStand);
  addCollider(-6.0, 6.2, 1.1, 0.8);

  // Hanging Moroccan rugs/banners on walls for color pops
  const rugMat = new THREE.MeshStandardMaterial({ map: textures.rugPattern, roughness: 0.92, side: THREE.DoubleSide });
  const wallRug1 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), rugMat);
  wallRug1.position.set(-11.5, 3.2, -7.86);
  group.add(wallRug1);

  const wallRug2 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), rugMat);
  wallRug2.position.set(11.5, 3.2, -7.86);
  group.add(wallRug2);

  // Brass street lanterns around plaza & alleys
  const lanternCoords: [number, number, number][] = [
    [-5.8, -5.6, 0.3],
    [5.8, -5.6, Math.PI - 0.3],
    [-5.8, 6.2, -0.4],
    [5.8, 6.2, Math.PI + 0.4],
    [13.5, -16.8, -Math.PI / 2],
    [-13.5, -16.8, Math.PI / 2],
    [15.2, 17.2, Math.PI],
    [-15.2, 17.2, 0],
  ];
  for (const [lx, lz, rot] of lanternCoords) {
    const post = createLanternPostModel();
    post.position.set(lx, 0, lz);
    post.rotation.y = rot;
    group.add(post);
  }

  // Date palms inside courtyard corners & outside perimeter
  const innerPalms: [number, number, number][] = [
    [18.8, -18.5, 0.92],
    [-18.8, 18.8, 0.96],
    [18.6, 18.6, 0.88],
    [-18.8, -18.2, 0.84],
  ];
  for (const [px, pz, sc] of innerPalms) {
    const palm = createPalmTreeModel(sc);
    palm.position.set(px, 0, pz);
    group.add(palm);
  }

  // Distant horizon skyline (rooftops, Koutoubia-style minaret, oasis palms)
  const minaret = new THREE.Group();
  minaret.position.set(22, 0, -48);
  const mTower = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 28, 6.8),
    new THREE.MeshStandardMaterial({ map: textures.wallTerracotta, roughness: 0.92 })
  );
  mTower.position.y = 14;
  minaret.add(mTower);
  const mFrieze = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 1.8, 7.2),
    new THREE.MeshStandardMaterial({ map: textures.zellige, roughness: 0.5 })
  );
  mFrieze.position.y = 24;
  minaret.add(mFrieze);
  const mCap = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 5.2, 3.4),
    new THREE.MeshStandardMaterial({ map: textures.wallOchre, roughness: 0.9 })
  );
  mCap.position.y = 30.6;
  minaret.add(mCap);
  const mDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xdba53e, roughness: 0.3, metalness: 0.85 })
  );
  mDome.position.y = 34.2;
  minaret.add(mDome);
  group.add(minaret);

  // Outer low medina rooftops circling the skyline
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const dist = 36 + (i % 3) * 8;
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const bh = 6 + (i % 4) * 2.4;
    const bw = 9 + (i % 3) * 3;
    const bd = 9 + ((i + 1) % 3) * 2.5;
    addHouse(bx, bz, bw, bd, bh, i % 4, { collider: false });
  }

  // Interactive Mission 1 Document Plinth right near player start in the plaza
  const documentPlinth = createDocumentPlinthModel(textures);
  documentPlinth.position.set(0, 0, 5.2);
  group.add(documentPlinth);
  addCollider(0, 5.2, 1.1, 1.1);

  // Mission 3: 3 Hidden Supply Crates / Letters tucked in scenic medina corners
  const crateDefs: { pos: THREE.Vector3; label: string }[] = [
    { pos: new THREE.Vector3(-18.5, 0, -14.8), label: 'رسالة الدرب الشمالي' },
    { pos: new THREE.Vector3(18.2, 0, -5.5), label: 'صندوق المؤن الشرقي' },
    { pos: new THREE.Vector3(-16.5, 0, 17.5), label: 'وثائق الساحة الجنوبية' },
  ];

  const supplyCrates = crateDefs.map((def, idx) => {
    const crateGroup = createSupplyCrateModel(textures);
    crateGroup.position.copy(def.pos);
    crateGroup.visible = false; // Activated when Mission 3 begins
    group.add(crateGroup);
    return { id: idx + 1, group: crateGroup, collected: false, pos: def.pos.clone(), label: def.label };
  });

  // Key coordinates (wide open spaces around each leader so dialogue feels crisp)
  return {
    group,
    colliders,
    bounds,
    fountainSplash,
    documentPlinth,
    supplyCrates,
    leaderSpots: {
      driss: new THREE.Vector3(12.2, 0, -16.8), // NE alley
      mehdi: new THREE.Vector3(-11.8, 0, -2.2), // NW souk alley
      allal: new THREE.Vector3(12.5, 0, 16.5),  // SE arch courtyard
    },
    bossSpawn: new THREE.Vector3(0, 0, -17.2),
    patrolSpawns: [
      new THREE.Vector3(-5.2, 0, -11.5),
      new THREE.Vector3(5.2, 0, -11.5),
      new THREE.Vector3(0, 0, -13.8),
    ],
    playerSpawn: new THREE.Vector3(0, 0, 9.5),
  };
}
