/* Shared scene selection. The preview is the next run, even in shuffle mode. */
window.WallFlipScenes = (() => {
  const places = {
    alpine: ['雪峰山口', 'Alpine Pass', '#dcfaff', '#ff643b'],
    canyon: ['赤岩峽谷', 'Red Mesa', '#ffe8ae', '#ff982f'],
    city: ['霓虹雨夜', 'Neon Rain', '#24ddf2', '#f23e91'],
  };
  const ids = Object.keys(places);
  const key = 'wallflip.scenery.v1';
  let choice = 'shuffle';
  try {
    const saved = localStorage.getItem(key);
    if (ids.includes(saved)) choice = saved;
  } catch {}
  function pick(previous) {
    const pool = ids.filter(id => id !== previous);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  let current = choice === 'shuffle' ? pick() : choice;
  let refresh = () => {};
  function change(next) {
    current = next;
    document.body.dataset.scenery = next;
    refresh();
  }

  // Cache a wide, layered travel-poster landscape for Canvas and WebGL.
  const paintings = new Map();
  function panorama() {
    if (paintings.has(current)) return paintings.get(current);
    const snow = current === 'alpine';
    const canvas = document.createElement('canvas');
    canvas.width = 3072;
    canvas.height = 1024;
    const c = canvas.getContext('2d');
    let seed = 173;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    function poly(color, ...points) {
      c.fillStyle = color;
      c.beginPath();
      for (const [x,y] of points) c.lineTo(x,y);
      c.closePath();
      c.fill();
    }
    const sky = c.createLinearGradient(0,0,0,740);
    const palette = snow ? ['#1464af','#59bdef','#d7f8ff','#fffcdf'] : ['#462457','#bf4869','#ff9862','#ffe9a2'];
    palette.forEach((color,i) => sky.addColorStop(i/3,color));
    c.fillStyle = sky;
    c.fillRect(0,0,3072,1024);
    const sunY = snow ? 248 : 417;
    c.fillStyle = snow ? '#fffef2' : '#ffec9c';
    c.shadowColor = '#ffe897';
    c.shadowBlur = 65;
    c.beginPath();
    c.arc(1130,sunY,snow ? 56 : 131,0,Math.PI*2);
    c.fill();
    c.shadowBlur = 0;
    for (let i=0;i<36;i++) {
      const x=rand()*3072, y=105+rand()*362, w=60+rand()*215;
      poly(snow?'#ffffff94':'#ffb67170',[x,y],[x+w*.35,y-6],[x+w*.48,y-14],[x+w*.65,y-5],[x+w,y]);
    }
    for (let layer=0;layer<3;layer++) {
      const base=725+layer*87;
      const rock=(snow?['#99cbe1','#548db9','#285b81']:['#db6b50','#ab4240','#642c42'])[layer];
      const shade=(snow?['#71adcf','#376b98','#19456a']:['#bc5051','#823245','#44253a'])[layer];
      for (let x=-300;x<3400;x+=215+rand()*162) {
        const height=180+rand()*240+(snow?85:0);
        const y=base-height;
        if (snow) {
          poly(rock,[x-470,base],[x-136,y+131],[x-78,y+109],[x,y],[x+390,base]);
          poly(shade,[x,y],[x+390,base],[x+44,base-98],[x+88,y+213],[x+12,y+94]);
          poly('#effaff',[x-136,y+131],[x-78,y+109],[x,y],[x+390*98/height,y+98],[x+16,y+59],[x+24,y+115],[x-19,y+71],[x-91,y+153],[x-68,y+109]);
        } else {
          const w=34+rand()*99;
          poly(rock,[x-302,base],[x-108,y+height*.58],[x-77,y+height*.55],[x-58,y+35],[x-40,y+32],[x-37,y],[x+w,y],[x+w+29,y+height*.62],[x+320,base]);
          poly(shade,[x+w*.34,y],[x+w,y],[x+w+29,y+height*.62],[x+320,base],[x+w*.5,base-43]);
          for (let j=0;j<5;j++) {
            const yy=y+45+rand()*height*.4;
            poly('#ffbe7538',[x-53,yy],[x+w+4,yy],[x+w+4,yy+4],[x-53,yy+9]);
          }
        }
      }
      c.fillStyle=shade;
      c.fillRect(0,base-1,3072,1025-base);
    }
    for (let x=0;x<3072;x+=snow?10:68+rand()*130) {
      const y=876+32*Math.sin(x*.012), h=48+rand()*120;
      if (snow) {
        for (let i=0;i<3;i++) {
          const w=h*(.11+i*.046), bottom=y-i*h*.24;
          poly('#113f53',[x-w,bottom],[x,bottom-h*.55],[x+w,bottom]);
        }
      } else {
        c.strokeStyle='#361e36';
        c.lineCap='round';
        c.lineWidth=12;
        c.beginPath();
        c.moveTo(x,y); c.lineTo(x,y-h);
        c.moveTo(x-22,y-h*.78); c.lineTo(x-22,y-h*.52); c.lineTo(x+21,y-h*.52); c.lineTo(x+21,y-h*.68);
        c.stroke();
      }
    }
    paintings.set(current,canvas);
    return canvas;
  }

  // All roadside geometry stays behind the stunt plane. Batch repeated
  // silhouettes so a full forest costs the same draw calls as one tree.
  function landscape(THREE, snow) {
    const group = new THREE.Group();
    const transform = new THREE.Object3D();
    function batch(geometry, color, items) {
      const material = new THREE.MeshStandardMaterial({color, flatShading:true});
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      items.forEach(([x,y,z,r,h],i) => {
        transform.position.set(x,y,z);
        transform.rotation.y = x;
        transform.scale.set(r,h,r);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
      });
      group.add(mesh);
    }
    const main = [], trim = [], base = [];
    for (let i=0; i< (snow ? 420 : 76); i++) {
      const x = 110 - i * (snow ? 3.8 : 21) + 3*Math.sin(i*97);
      const z = -(snow ? 23 : 48) - 28*(1+Math.cos(i*41));
      const h = (snow ? 8 : 23) * (1 + .46*Math.sin(i*17));
      if (snow) {
        base.push([x,h*.18,z,h*.036,h*.36]);
        for (let j=0;j<3;j++) {
          const y = h*(.38+j*.23), r = h*(.26-j*.05);
          main.push([x,y,z,r,h*.47]);
          trim.push([x,y+h*.07,z,r*.81,h*.37]);
        }
      } else {
        const r = 5 + 3*Math.sin(i*67);
        base.push([x,h*.17,z,r*2.5,h*.34]);
        main.push([x,h*.55,z,r,h*.9]);
        trim.push([x,h*.94,z,r*.84,h*.08]);
      }
    }
    const taper = (ratio) => new THREE.CylinderGeometry(ratio,1,1,7);
    batch(taper(snow ? 1 : .35),snow ? 0x473f3b : 0x963d32,base);
    batch(taper(snow ? 0 : .78),snow ? 0x15485b : 0xb74c35,main);
    batch(taper(snow ? 0 : 1),snow ? 0xeefaff : 0xff9756,trim);
    return group;
  }

  function mount(root) {
    const select = root.querySelector('.wf-scene-select');
    let english = false;
    refresh = () => {
      const name = places[current][+english];
      root.querySelector('.wf-launch-caption span').textContent = name;
      select.options[0].textContent = (english?'Shuffle · ':'隨機 · ') + name;
      ids.forEach((id,i) => select.options[i+1].textContent = places[id][+english]);
      select.value = choice;
    };
    for (const id of ['shuffle', ...ids]) select.add(new Option('',id));
    select.onchange = () => {
      choice = select.value;
      try { localStorage.setItem(key,choice); } catch {}
      change(choice === 'shuffle' ? pick(current) : choice);
      select.blur();
    };
    change(current);
    return en => { english = en; refresh(); };
  }
  return {
    mount, panorama, landscape,
    get id() { return current; },
    get edges() { return places[current].slice(2); },
    begin(retry) { if (retry && choice === 'shuffle') change(pick(current)); },
  };
})();
