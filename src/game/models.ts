import * as THREE from 'three';
import { MedinaTextures } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weapon?: THREE.Group;
  marker?: THREE.Group;
  hitMaterials: THREE.MeshStandardMaterial[];
  baseColors: number[];
}

export interface CharacterOptions {
  robeColor: number;
  accentColor: number;
  skinColor?: number;
  headwear: 'tarbouche' | 'turban' | 'razza' | 'pith' | 'officer' | 'scarf';
  headwearColor?: number;
  hasBeard?: boolean;
  beardColor?: number;
  hasMustache?: boolean;
  hasSelham?: boolean;
  hasSpectacles?: boolean;
  hasSatchel?: boolean;
  hasMarker?: boolean;
  markerColor?: number;
  weaponType?: 'cane' | 'staff' | 'baton' | 'saber' | 'lantern' | 'none';
  scale?: number;
  shadowTexture: THREE.Texture;
}

export function createContactShadow(texture: THREE.Texture, radius = 0.65, opacity = 0.5): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

export function createCharacterModel(opts: CharacterOptions): CharacterRig {
  const root = new THREE.Group();
  const s = opts.scale ?? 1;
  const hitMaterials: THREE.MeshStandardMaterial[] = [];
  const baseColors: number[] = [];

  const trackMat = (mat: THREE.MeshStandardMaterial) => {
    hitMaterials.push(mat);
    baseColors.push(mat.color.getHex());
    return mat;
  };

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: opts.skinColor ?? 0xd9a980,
      roughness: 0.72,
      metalness: 0.02,
    })
  );

  const robeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: opts.robeColor,
      roughness: 0.88,
      metalness: 0.03,
    })
  );

  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: opts.accentColor,
      roughness: 0.65,
      metalness: 0.08,
    })
  );

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x2a1d15,
    roughness: 0.78,
    metalness: 0.05,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a645,
    roughness: 0.28,
    metalness: 0.88,
  });

  root.add(createContactShadow(opts.shadowTexture, 0.58 * s, 0.48));

  const body = new THREE.Group();
  body.scale.setScalar(s);
  root.add(body);

  // Legs (grounded pivots at hip y=0.68)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.68, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.68, 0);

  const isMilitary = opts.headwear === 'pith' || opts.headwear === 'officer';
  const pantMat = isMilitary
    ? new THREE.MeshStandardMaterial({ color: opts.headwear === 'officer' ? 0x1e2c44 : 0x7c6e4e, roughness: 0.86 })
    : new THREE.MeshStandardMaterial({ color: 0xe6dac5, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: isMilitary ? 0x231a14 : 0xc99c38,
    roughness: isMilitary ? 0.45 : 0.65,
    metalness: isMilitary ? 0.1 : 0.05,
  });

  for (const leg of [leftLeg, rightLeg]) {
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.58, 8), pantMat);
    legMesh.position.y = -0.32;
    leg.add(legMesh);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), shoeMat);
    shoe.position.set(0, -0.63, 0.05);
    leg.add(shoe);
    body.add(leg);
  }

  // Primary silhouette: Moroccan djellaba or officer coat
  if (isMilitary) {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.72, 10), robeMat);
    torso.position.y = 1.02;
    torso.castShadow = true;
    body.add(torso);

    const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 0.32, 10), robeMat);
    coatSkirt.position.y = 0.62;
    body.add(coatSkirt);

    // Belt + brass buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.085, 10), darkMat);
    belt.position.y = 0.78;
    body.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.06), brassMat);
    buckle.position.set(0, 0.78, 0.25);
    body.add(buckle);

    if (opts.headwear === 'officer') {
      // Ceremonial sash & gold epaulets
      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.74, 0.04), accentMat);
      sash.position.set(0, 1.03, 0.255);
      sash.rotation.z = -0.45;
      body.add(sash);
      for (const side of [-1, 1]) {
        const ep = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.18), brassMat);
        ep.position.set(side * 0.29, 1.36, 0);
        body.add(ep);
      }
      // Red collar lapels
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.12, 10), accentMat);
      collar.position.y = 1.37;
      body.add(collar);
    } else {
      // Patrol red shoulder patch
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.14), accentMat);
      patch.position.set(0.26, 1.32, 0);
      body.add(patch);
    }
  } else {
    // Classic Moroccan djellaba (flared lower robe + structured chest + hood)
    const lowerRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 0.88, 12), robeMat);
    lowerRobe.position.y = 0.56;
    lowerRobe.castShadow = true;
    body.add(lowerRobe);

    const upperRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.24, 0.52, 12), robeMat);
    upperRobe.position.y = 1.15;
    upperRobe.castShadow = true;
    body.add(upperRobe);

    // Waist sash / belt trim
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.09, 12), accentMat);
    belt.position.y = 0.92;
    body.add(belt);

    // Vertical djellaba sfifa trim down chest
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.03), accentMat);
    trim.position.set(0, 1.16, 0.24);
    body.add(trim);

    // Pointed Moroccan hood (Qob) folded behind shoulders
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 8), robeMat);
    hood.position.set(0, 1.32, -0.22);
    hood.rotation.x = -0.95;
    body.add(hood);

    if (opts.hasSelham) {
      // Elder's flowing cloak
      const cloak = new THREE.Mesh(
        new THREE.CylinderGeometry(0.29, 0.46, 1.0, 12, 1, true, Math.PI * 0.2, Math.PI * 1.6),
        new THREE.MeshStandardMaterial({ color: 0xf4ebd8, roughness: 0.92, side: THREE.DoubleSide })
      );
      cloak.position.set(0, 0.88, -0.04);
      cloak.rotation.y = Math.PI;
      body.add(cloak);
    }

    if (opts.hasSatchel) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.04), darkMat);
      strap.position.set(-0.02, 1.06, 0.25);
      strap.rotation.z = 0.55;
      body.add(strap);
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.24, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.72 })
      );
      bag.position.set(0.32, 0.82, 0.02);
      body.add(bag);
    }
  }

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 1.56, 0);
  body.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  cranium.castShadow = true;
  head.add(cranium);

  // Eyes & eyebrows
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b120d });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), eyeMat);
    eye.position.set(side * 0.075, 0.03, 0.185);
    head.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.018, 0.02), darkMat);
    brow.position.set(side * 0.075, 0.075, 0.185);
    head.add(brow);
  }

  // Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.08, 6), skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.01, 0.22);
  head.add(nose);

  if (opts.hasMustache) {
    const stache = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.035, 0.04),
      new THREE.MeshStandardMaterial({ color: opts.beardColor ?? 0x261a12, roughness: 0.9 })
    );
    stache.position.set(0, -0.065, 0.195);
    head.add(stache);
  }

  if (opts.hasBeard) {
    const beard = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: opts.beardColor ?? 0xebe4d8, roughness: 0.95 })
    );
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.17, 0.09);
    head.add(beard);
  }

  if (opts.hasSpectacles) {
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.008, 6, 12), brassMat);
      rim.position.set(side * 0.075, 0.03, 0.205);
      head.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 0.01), brassMat);
    bridge.position.set(0, 0.03, 0.208);
    head.add(bridge);
  }

  // Headwear
  if (opts.headwear === 'tarbouche') {
    const fezMat = new THREE.MeshStandardMaterial({ color: opts.headwearColor ?? 0xb82722, roughness: 0.72 });
    const fez = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.18, 0.21, 14), fezMat);
    fez.position.y = 0.2;
    fez.castShadow = true;
    head.add(fez);

    // Silk tassel
    const tasselCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), darkMat);
    tasselCord.position.set(-0.08, 0.29, -0.04);
    tasselCord.rotation.z = 0.55;
    head.add(tasselCord);
    const tasselTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.1, 6), darkMat);
    tasselTip.position.set(-0.15, 0.21, -0.06);
    head.add(tasselTip);
  } else if (opts.headwear === 'turban') {
    const turbMat = new THREE.MeshStandardMaterial({ color: opts.headwearColor ?? 0xf3ead8, roughness: 0.9 });
    const turb = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.075, 8, 16), turbMat);
    turb.rotation.x = Math.PI / 2;
    turb.position.y = 0.15;
    head.add(turb);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.13, 12), new THREE.MeshStandardMaterial({ color: 0xb82722, roughness: 0.75 }));
    crown.position.y = 0.2;
    head.add(crown);
  } else if (opts.headwear === 'razza') {
    const rzMat = new THREE.MeshStandardMaterial({ color: opts.headwearColor ?? 0xe8c47a, roughness: 0.92 });
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.07, 8, 14), rzMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.y = 0.13;
    head.add(wrap);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), rzMat);
    cap.position.y = 0.12;
    head.add(cap);
  } else if (opts.headwear === 'pith') {
    const helmMat = new THREE.MeshStandardMaterial({ color: 0xb59c6b, roughness: 0.78 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.04, 14), helmMat);
    brim.position.y = 0.13;
    head.add(brim);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), helmMat);
    dome.position.y = 0.14;
    head.add(dome);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.04, 12), accentMat);
    band.position.y = 0.16;
    head.add(band);
  } else if (opts.headwear === 'officer') {
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1a263a, roughness: 0.55 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.18, 0.13, 14), capMat);
    crown.position.y = 0.2;
    head.add(crown);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.055, 14), accentMat);
    band.position.y = 0.145;
    head.add(band);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.025, 12, 1, false, -Math.PI * 0.35, Math.PI * 0.7), darkMat);
    visor.position.set(0, 0.125, 0.08);
    visor.rotation.x = 0.2;
    head.add(visor);
    const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), brassMat);
    emblem.position.set(0, 0.21, 0.21);
    head.add(emblem);
  } else if (opts.headwear === 'scarf') {
    const scMat = new THREE.MeshStandardMaterial({ color: opts.headwearColor ?? 0xd8a346, roughness: 0.85 });
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.225, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), scMat);
    wrap.position.set(0, 0.03, -0.02);
    head.add(wrap);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.31, 1.32, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.31, 1.32, 0);

  for (const arm of [leftArm, rightArm]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.52, 8), robeMat);
    sleeve.position.y = -0.24;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), skinMat);
    hand.position.y = -0.52;
    arm.add(hand);
    body.add(arm);
  }

  // Weapon / Prop in right hand
  let weapon: THREE.Group | undefined;
  if (opts.weaponType && opts.weaponType !== 'none') {
    weapon = new THREE.Group();
    weapon.position.set(0, -0.52, 0.05);
    if (opts.weaponType === 'cane') {
      // Marwan's olive-wood fighting nabbout with brass rings
      const wood = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.036, 1.15, 8),
        new THREE.MeshStandardMaterial({ color: 0x6f4321, roughness: 0.58 })
      );
      wood.rotation.x = Math.PI / 2;
      wood.position.z = 0.42;
      weapon.add(wood);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 8), brassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.z = 0.88;
      weapon.add(ring);
    } else if (opts.weaponType === 'staff') {
      const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.03, 1.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.72 })
      );
      staff.position.y = 0.25;
      weapon.add(staff);
    } else if (opts.weaponType === 'baton') {
      const baton = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.04, 0.78, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b2a1a, roughness: 0.45, metalness: 0.15 })
      );
      baton.rotation.x = Math.PI / 2;
      baton.position.z = 0.34;
      weapon.add(baton);
    } else if (opts.weaponType === 'saber') {
      // General Laurent's steel ceremonial saber
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.08, 1.18),
        new THREE.MeshStandardMaterial({ color: 0xd9e2ec, roughness: 0.18, metalness: 0.94 })
      );
      blade.position.z = 0.62;
      weapon.add(blade);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.05), brassMat);
      guard.position.z = 0.06;
      weapon.add(guard);
    } else if (opts.weaponType === 'lantern') {
      const lan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, 0.22, 6),
        new THREE.MeshStandardMaterial({
          color: 0xffd166,
          emissive: 0xffa62b,
          emissiveIntensity: 1.1,
          roughness: 0.3,
        })
      );
      lan.position.y = -0.14;
      weapon.add(lan);
    }
    rightArm.add(weapon);
  }

  // Clear overhead 3D marker for Resistance Leaders
  let marker: THREE.Group | undefined;
  if (opts.hasMarker) {
    marker = new THREE.Group();
    marker.position.y = 2.48 * s;
    const mMat = new THREE.MeshStandardMaterial({
      color: opts.markerColor ?? 0xe5a93c,
      emissive: opts.markerColor ?? 0xe5a93c,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.7,
    });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), mMat);
    marker.add(diamond);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 6, 18), mMat);
    ring.rotation.x = Math.PI / 2;
    marker.add(ring);
    root.add(marker);
  }

  return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, weapon, marker, hitMaterials, baseColors };
}

export function createCatModel(color: number, shadowTexture: THREE.Texture): { root: THREE.Group; tail: THREE.Mesh; legs: THREE.Mesh[] } {
  const root = new THREE.Group();
  root.add(createContactShadow(shadowTexture, 0.28, 0.35));

  const furMat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.44), furMat);
  body.position.y = 0.22;
  root.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.18), furMat);
  head.position.set(0, 0.32, 0.24);
  root.add(head);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 4), furMat);
    ear.position.set(side * 0.06, 0.42, 0.24);
    root.add(ear);
  }

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.3, 6), furMat);
  tail.position.set(0, 0.32, -0.25);
  tail.rotation.x = -0.7;
  root.add(tail);

  const legs: THREE.Mesh[] = [];
  const legOffsets = [
    [-0.08, 0.12],
    [0.08, 0.12],
    [-0.08, -0.14],
    [0.08, -0.14],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), furMat);
    leg.position.set(lx, 0.08, lz);
    root.add(leg);
    legs.push(leg);
  }

  return { root, tail, legs };
}

export function createPigeonModel(shadowTexture: THREE.Texture): { root: THREE.Group; body: THREE.Group } {
  const root = new THREE.Group();
  root.add(createContactShadow(shadowTexture, 0.18, 0.3));
  const body = new THREE.Group();
  root.add(body);

  const mat = new THREE.MeshStandardMaterial({ color: 0x7b8594, roughness: 0.78 });
  const chestMat = new THREE.MeshStandardMaterial({ color: 0x4b6e68, roughness: 0.6 });
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat);
  torso.scale.set(0.85, 0.85, 1.3);
  torso.position.y = 0.14;
  body.add(torso);

  const neck = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), chestMat);
  neck.position.set(0, 0.22, 0.09);
  body.add(neck);

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.022, 0.06, 4),
    new THREE.MeshStandardMaterial({ color: 0xd9a13b, roughness: 0.6 })
  );
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.22, 0.16);
  body.add(beak);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.14), new THREE.MeshStandardMaterial({ color: 0x47505c, roughness: 0.85 }));
  tail.position.set(0, 0.13, -0.16);
  tail.rotation.x = 0.25;
  body.add(tail);

  return { root, body };
}

export function createFountainModel(textures: MedinaTextures): THREE.Group {
  const g = new THREE.Group();
  const zelligeMat = new THREE.MeshStandardMaterial({ map: textures.zellige, roughness: 0.38, metalness: 0.08 });
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xebe0cc, roughness: 0.35, metalness: 0.05 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2e8e94,
    roughness: 0.12,
    metalness: 0.35,
    transparent: true,
    opacity: 0.86,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdba53e, roughness: 0.28, metalness: 0.88 });

  // Outer stepped octagonal basin
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.75, 0.72, 8), zelligeMat);
  outer.position.y = 0.36;
  outer.receiveShadow = true;
  outer.castShadow = true;
  g.add(outer);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(2.66, 2.66, 0.14, 8), marbleMat);
  rim.position.y = 0.74;
  g.add(rim);

  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.28, 2.28, 0.1, 8), waterMat);
  water.position.y = 0.7;
  g.add(water);

  // Inner carved marble pedestal & bowl
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.3, 10), marbleMat);
  pillar.position.y = 1.1;
  g.add(pillar);

  const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.42, 0.36, 10), zelligeMat);
  topBowl.position.y = 1.72;
  g.add(topBowl);

  const spout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 8), brassMat);
  spout.position.y = 2.08;
  g.add(spout);

  // Animated water crest placeholder (named for engine bobbing)
  const splash = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.045, 6, 16),
    new THREE.MeshBasicMaterial({ color: 0xd9f6f8, transparent: true, opacity: 0.65 })
  );
  splash.rotation.x = Math.PI / 2;
  splash.position.y = 0.78;
  splash.name = 'waterRing';
  g.add(splash);

  return g;
}

export function createPalmTreeModel(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5433, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7a44, roughness: 0.78, side: THREE.DoubleSide });

  const segs = 6;
  let y = 0;
  for (let i = 0; i < segs; i++) {
    const rBot = 0.28 - i * 0.025;
    const rTop = 0.25 - i * 0.025;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 0.95, 8), trunkMat);
    seg.position.set(Math.sin(i * 0.25) * 0.14, y + 0.45, Math.cos(i * 0.2) * 0.08);
    seg.rotation.z = -0.05 * Math.sin(i * 0.4);
    seg.castShadow = true;
    g.add(seg);
    y += 0.85;
  }

  const crown = new THREE.Group();
  crown.position.set(Math.sin(5 * 0.25) * 0.14, y + 0.15, Math.cos(5 * 0.2) * 0.08);
  g.add(crown);

  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.4, 4), leafMat);
    frond.scale.set(1, 1, 0.22);
    frond.rotation.z = Math.PI * 0.36;
    const pivot = new THREE.Group();
    pivot.rotation.y = angle;
    frond.position.set(1.05, 0.15 - (i % 2) * 0.2, 0);
    pivot.add(frond);
    crown.add(pivot);
  }

  g.scale.setScalar(scale);
  return g;
}

export function createLanternPostModel(): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2c241e, roughness: 0.45, metalness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9963c, roughness: 0.32, metalness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffdd85,
    emissive: 0xffa62e,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 8), ironMat);
  post.position.y = 1.8;
  g.add(post);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.06), ironMat);
  arm.position.set(0.3, 3.55, 0);
  g.add(arm);

  const lanternCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 6), glowMat);
  lanternCore.position.set(0.58, 3.28, 0);
  g.add(lanternCore);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 6), brassMat);
  cap.position.set(0.58, 3.54, 0);
  g.add(cap);

  return g;
}

export function createMarketStallModel(awningTex: THREE.Texture, rugTex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4729, roughness: 0.85 });
  const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.9, side: THREE.DoubleSide });
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92 });

  // Counter table
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 1.4), woodMat);
  counter.position.y = 0.425;
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  // Rug draped over front
  const rug = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 0.08), rugMat);
  rug.position.set(0, 0.45, 0.72);
  g.add(rug);

  // 4 corner posts
  for (const px of [-1.45, 1.45]) {
    for (const pz of [-0.6, 0.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6), woodMat);
      p.position.set(px, 1.35, pz);
      g.add(p);
    }
  }

  // Sloped striped awning
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(3.45, 2.2), awningMat);
  awning.position.set(0, 2.55, 0.12);
  awning.rotation.x = -Math.PI / 2 + 0.25;
  g.add(awning);

  // Brass teapots / spice bowls on counter
  const spiceColors = [0xc94228, 0xd99b26, 0x3b6e4c];
  spiceColors.forEach((col, i) => {
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.18, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: 0x8f5b32, roughness: 0.75 })
    );
    bowl.position.set(-0.9 + i * 0.9, 0.96, 0);
    g.add(bowl);

    const spice = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 0.28, 10),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.95 })
    );
    spice.position.set(-0.9 + i * 0.9, 1.15, 0);
    g.add(spice);
  });

  return g;
}

export function createArchwayModel(wallTex: THREE.Texture, zelligeTex: THREE.Texture, width = 6.2, height = 5.4, depth = 1.4): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88 });
  const zellMat = new THREE.MeshStandardMaterial({ map: zelligeTex, roughness: 0.42 });

  const archShape = new THREE.Shape();
  const hw = width / 2;
  archShape.moveTo(-hw, 0);
  archShape.lineTo(hw, 0);
  archShape.lineTo(hw, height);
  archShape.lineTo(-hw, height);
  archShape.closePath();

  // Horseshoe-inspired arch hole
  const hole = new THREE.Path();
  const openingW = Math.min(width * 0.56, 3.6);
  const r = openingW / 2;
  hole.moveTo(-r, 0);
  hole.lineTo(r, 0);
  hole.lineTo(r, 2.3);
  hole.absarc(0, 2.45, r * 1.04, -0.08, Math.PI + 0.08, false);
  hole.lineTo(-r, 0);
  archShape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(archShape, {
    depth,
    bevelEnabled: false,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth / 2);

  const mesh = new THREE.Mesh(geo, wallMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  // Decorative zellige frieze band along top
  const frieze = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, 0.52, depth + 0.14), zellMat);
  frieze.position.y = height - 0.55;
  g.add(frieze);

  // Stepped Moroccan crenellations (merlons) on parapet
  const merlonCount = 5;
  for (let i = 0; i < merlonCount; i++) {
    const mx = -hw + 0.65 + (i * (width - 1.3)) / (merlonCount - 1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, depth * 0.8), wallMat);
    m.position.set(mx, height + 0.23, 0);
    g.add(m);
  }

  return g;
}

export function createDocumentPlinthModel(textures: MedinaTextures): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xccb38e, roughness: 0.78 });
  const zellMat = new THREE.MeshStandardMaterial({ map: textures.zellige, roughness: 0.45 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.1), stoneMat);
  base.position.y = 0.425;
  base.castShadow = true;
  g.add(base);

  const band = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 1.16), zellMat);
  band.position.y = 0.76;
  g.add(band);

  // Floating parchment scroll group
  const scrollGroup = new THREE.Group();
  scrollGroup.name = 'floatingItem';
  scrollGroup.position.y = 1.38;

  const doc = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.04, 0.76),
    new THREE.MeshStandardMaterial({
      map: textures.parchment,
      emissive: 0x8f6b29,
      emissiveIntensity: 0.35,
      roughness: 0.65,
    })
  );
  doc.rotation.x = 0.42;
  scrollGroup.add(doc);

  const waxSeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.055, 10),
    new THREE.MeshStandardMaterial({ color: 0xb82b22, roughness: 0.35 })
  );
  waxSeal.position.set(0, 0.03, 0.14);
  waxSeal.rotation.x = 0.42;
  scrollGroup.add(waxSeal);

  g.add(scrollGroup);

  // Soft vertical golden beacon ring
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.65, 3.8, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffc64f,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beacon.position.y = 1.9;
  beacon.name = 'beacon';
  g.add(beacon);

  return g;
}

export function createSupplyCrateModel(textures: MedinaTextures): THREE.Group {
  const g = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.crateWood,
    emissive: 0x6b4714,
    emissiveIntensity: 0.28,
    roughness: 0.72,
  });

  const item = new THREE.Group();
  item.name = 'floatingItem';
  item.position.y = 0.52;

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.76, 0.95), crateMat);
  box.castShadow = true;
  item.add(box);

  // Tied parchment letter on top
  const letter = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.06, 0.34),
    new THREE.MeshStandardMaterial({ map: textures.parchment, roughness: 0.6 })
  );
  letter.position.set(0, 0.42, 0);
  letter.rotation.y = 0.25;
  item.add(letter);

  g.add(item);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.05, 6, 22),
    new THREE.MeshBasicMaterial({ color: 0xf4be47, transparent: true, opacity: 0.75 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.08;
  ring.name = 'beaconRing';
  g.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.68, 4.2, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf4be47,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 2.1;
  beam.name = 'beacon';
  g.add(beam);

  return g;
}

export function createVintageRadioStand(): THREE.Group {
  const g = new THREE.Group();
  const tableMat = new THREE.MeshStandardMaterial({ color: 0x623b20, roughness: 0.75 });
  const radioMat = new THREE.MeshStandardMaterial({ color: 0x4b2b18, roughness: 0.42 });
  const dialMat = new THREE.MeshStandardMaterial({
    color: 0xf6dca0,
    emissive: 0xdba042,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });

  const table = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 0.75), tableMat);
  table.position.y = 0.39;
  g.add(table);

  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.36), radioMat);
  radio.position.set(0, 0.99, 0);
  g.add(radio);

  const dial = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.04), dialMat);
  dial.position.set(-0.12, 1.0, 0.18);
  g.add(dial);

  const speaker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10),
    new THREE.MeshStandardMaterial({ color: 0x2a1b12, roughness: 0.9 })
  );
  speaker.rotation.x = Math.PI / 2;
  speaker.position.set(0.18, 0.99, 0.18);
  g.add(speaker);

  return g;
}
