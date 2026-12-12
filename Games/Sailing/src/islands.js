import { ISLANDS } from './archipelago.js';
import { createMesh } from './gl.js';
import { SOLID_ATTRIBUTES } from './solid.js';
import { mat4 } from './math.js';

// A single static mesh for the entire archipelago, including its beacons and pine groves.
export function createIslands(gl, solid) {
  const vertices = [];
  const indices = [];
  function taper(x, z, y, height, bottom, top, color, sides = 9) {
    const slope = (bottom - top) / height;
    const magnitude = Math.hypot(1, slope);
    for (let j = 0; j < sides; j++) {
      const a = j * Math.PI * 2 / sides;
      const b = (j + 1) * Math.PI * 2 / sides;
      const mid = (a + b) / 2;
      const i = vertices.length / 11;
      for (const angle of [a,b]) {
        for (const upper of [false,true]) {
          const radius = upper ? top : bottom;
          vertices.push(x + Math.cos(angle)*radius, y + (upper ? height : 0), z + Math.sin(angle)*radius,
            Math.cos(mid)/magnitude, slope/magnitude, Math.sin(mid)/magnitude, 0, 0, ...color);
        }
      }
      indices.push(i, i+1, i+2, i+1, i+3, i+2);
    }
  }
  const dark = [.09,.21,.27], coral = [.92,.18,.08], pearl = [.95,.96,.83];
  for (const {x,z,radius:r,kind} of ISLANDS) {
    taper(x,z,-2,3.7,r,r*.83,[.94,.72,.41]);
    taper(x,z,1.7,3,r*.83,r*.65,[.26,.45,.22]);
    taper(x,z,4.7,1.4,r*.65,0,[.51,.66,.25]);
    if (kind === 'light') {
      for (let i=0;i<5;i++) taper(x,z,5+i*3,3,3.4-i*.35,3.05-i*.35,i%2 ? coral : pearl);
      taper(x,z,20,1.2,2.6,2.6,dark);
      taper(x,z,21.2,2.6,1.7,1.7,[1,.78,.18]);
      taper(x,z,23.8,2.3,2.6,0,coral);
    }
    if (kind === 'spire') {
      taper(x-r*.2,z,4,19,r*.42,0,[.23,.38,.4],6);
      taper(x+r*.29,z,4,13,r*.36,0,[.32,.55,.53],6);
    }
    const trees = kind === 'pine' ? 19 : 7;
    for (let i=0;i<trees;i++) {
      const d = r * (.28+.3*(i%4)/3);
      const px = x+d*Math.sin(i*2.4), pz = z+d*Math.cos(i*2.4);
      taper(px,pz,4,6+i%5,2.3,0,[.05,.34+i%4*.045,.22],6);
      taper(px,pz,7,5+i%5,1.9,0,[.12,.49,.28],6);
    }
  }
  const mesh = createMesh(gl, solid.program, new Float32Array(vertices), new Uint32Array(indices), SOLID_ATTRIBUTES);
  const model = mat4.create(), normal = new Float32Array(9);
  mat4.normalMatrix(normal, model);
  return pass => {
    pass.setTransform(model, normal);
    pass.setMaterial({roughness:.87});
    mesh.draw();
  };
}
