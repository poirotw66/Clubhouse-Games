import * as THREE from 'three';
import {trackOffset} from './trackPath.ts';
import {FINISH} from './pursuit.ts';

// Lit office floors share a draw call, even as the district palette changes.
export function officeBlock(origin: number, finishZ = FINISH) {
  const districtSpan = Math.max(1, finishZ / 3);
  const group = new THREE.Group();
  group.userData.maxZ = origin + 80;
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1400);
  const color = new THREE.Color();
  let n = 0;
  function box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number) {
    boxes.setMatrixAt(n, new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
    boxes.setColorAt(n++, color.setHex(tint));
  }
  for (const side of [-1,1]) {
    for (let i = 0; i < 8; i++) {
      const z = origin + i * 10;
      const x = trackOffset(z) + side * (14 + 3 * Math.cos(z * .15));
      const floors = 7 + Math.floor(6 * (1 + Math.sin(z * side * .06)));
      const tint = [0xff9652,0xf25ccd,0x35f9ed][Math.max(0, Math.min(2,Math.floor(z/districtSpan)))];
      box(x,floors,z,6,floors*2,8,0x171334);
      box(x-side*3,floors,z-3.98,.21,floors*2,.21,tint);
      for (let j=1;j<floors;j++) {
        box(x-side*3,j*2,z,.05,.32,6,j%3 ? 0x3f406e : tint);
        for (let k=0;k<3;k++) {
          box(x+k*1.7-1.7,j*2,z-4,1.25,.67,.05,(j+k+i)%3 ? 0x334567 : tint);
        }
      }
    }
  }
  boxes.count = n;
  group.add(boxes);
  return group;
}

export function skyRail(scene: THREE.Scene, finishZ = FINISH) {
  const safeFinish = Math.max(1, finishZ);
  const duskStart = safeFinish * 0.25;
  const duskStep = safeFinish / 3;
  const group = new THREE.Group();
  const body = new THREE.MeshBasicMaterial({color:0x635999});
  const pulse = new THREE.MeshBasicMaterial({color:0xff3058});
  const sunset = new THREE.MeshBasicMaterial({color:0xff8240, fog:false});
  const box = (parent: THREE.Group, x: number,y: number,z: number,w: number,h: number,d: number, lit = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), lit ? pulse : body);
    mesh.position.set(x,y,z);
    parent.add(mesh);
  };
  const sun = new THREE.Mesh(new THREE.CircleGeometry(21,64), sunset);
  sun.rotation.y = Math.PI;
  group.add(sun);
  const train = new THREE.Group();
  for (let i=0;i<7;i++) {
    box(train,0,0,i*6,1.2,1.3,5.8);
    box(train,0,.2,i*6,1.24,.44,5.3,true);
  }
  const drone = new THREE.Group();
  box(drone,0,0,0,1.5,.53,1);
  box(drone,0,0,-.5,1.2,.18,.12,true);
  box(drone,0,.29,0,.95,.09,.7,true);
  box(drone,0,.43,0,.6,.18,.46);
  for (const side of [-1,1]) {
    box(drone,side,0,0,.9,.18,.5);
    const rotor = new THREE.Mesh(new THREE.TorusGeometry(.56,.075,5,20),pulse);
    rotor.position.set(side * 1.35,.18,0);
    rotor.rotation.x = Math.PI/2;
    drone.add(rotor);
    box(group,trackOffset(safeFinish)+side*4,4,safeFinish,.32,8,.35,true);
  }
  box(group,trackOffset(safeFinish),8,safeFinish,8,.48,.35,true);
  group.add(drone,train);
  scene.add(group);
  const dusk = [0x30132d,0x170b39,0x042340].map(c => new THREE.Color(c));
  const colors = [0xff864a,0xfd48c3,0x32ffc3].map(c => new THREE.Color(c));
  const sky = new THREE.Color();
  scene.background = sky;
  return {group, update(z:number, gap:number) {
    const t = Math.min(2,Math.max(0,(z-duskStart)/duskStep));
    const i = Math.floor(t), j = Math.min(2,i+1);
    const blend = Math.min(1,(t-i)*4);
    sky.copy(dusk[i]).lerp(dusk[j],blend);
    scene.fog?.color.copy(sky);
    sunset.color.copy(colors[i]).lerp(colors[j],blend);
    sun.position.set(trackOffset(z+20)-14,17,z+140);
    train.position.set(trackOffset(z)+8.8,5.4,z+99-(z*1.5%155));
    pulse.color.setHex(Math.sin(z*.55) > 0 ? 0xff335f : 0x88eaff);
    drone.position.set(trackOffset(z)-3.9,3+Math.cos(z*.13)*.35,z-3+Math.min(5,gap*.058));
    drone.rotation.z = .16*Math.sin(z*.12);
  }};
}
