import * as THREE from "three";
import type { Look } from "./types";

export type CharacterRig = {
  group: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  top: THREE.Mesh;
  bottom: THREE.Mesh;
  hair: THREE.Mesh;
  head: THREE.Mesh;
};

function mat(color: string): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color });
}

export function createCharacter(look: Look): CharacterRig {
  const group = new THREE.Group();

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.32), mat(look.bottom));
  bottom.position.y = 0.72;
  group.add(bottom);

  const top = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.36), mat(look.top));
  top.position.y = 1.22;
  group.add(top);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), mat(look.skin));
  head.position.y = 1.74;
  group.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.46), mat(look.hair));
  hair.position.y = 1.98;
  group.add(hair);
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.12), mat(look.hair));
  hairBack.position.set(0, 1.72, -0.22);
  hairBack.name = "hairBack";
  group.add(hairBack);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), mat(look.top));
  leftArm.position.set(-0.42, 1.18, 0);
  group.add(leftArm);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), mat(look.top));
  rightArm.position.set(0.42, 1.18, 0);
  group.add(rightArm);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.22), mat(look.bottom));
  leftLeg.position.set(-0.14, 0.28, 0);
  group.add(leftLeg);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.22), mat(look.bottom));
  rightLeg.position.set(0.14, 0.28, 0);
  group.add(rightLeg);

  return { group, leftArm, rightArm, leftLeg, rightLeg, top, bottom, hair, head };
}

export function applyLook(rig: CharacterRig, look: Look): void {
  (rig.head.material as THREE.MeshLambertMaterial).color.set(look.skin);
  (rig.hair.material as THREE.MeshLambertMaterial).color.set(look.hair);
  const back = rig.group.getObjectByName("hairBack") as THREE.Mesh | undefined;
  if (back) (back.material as THREE.MeshLambertMaterial).color.set(look.hair);
  (rig.top.material as THREE.MeshLambertMaterial).color.set(look.top);
  (rig.leftArm.material as THREE.MeshLambertMaterial).color.set(look.top);
  (rig.rightArm.material as THREE.MeshLambertMaterial).color.set(look.top);
  (rig.bottom.material as THREE.MeshLambertMaterial).color.set(look.bottom);
  (rig.leftLeg.material as THREE.MeshLambertMaterial).color.set(look.bottom);
  (rig.rightLeg.material as THREE.MeshLambertMaterial).color.set(look.bottom);
}

export function animateWalk(rig: CharacterRig, time: number, moving: boolean): void {
  const swing = moving ? Math.sin(time * 10) * 0.55 : 0;
  rig.leftArm.rotation.x = swing;
  rig.rightArm.rotation.x = -swing;
  rig.leftLeg.rotation.x = -swing;
  rig.rightLeg.rotation.x = swing;
}

export function createNpc(color: string, accent: string): THREE.Group {
  const look: Look = { skin: "#e8b894", hair: accent, top: color, bottom: "#2c3e50" };
  return createCharacter(look).group;
}
