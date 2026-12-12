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
    const id = current;
    const canvas = document.createElement('canvas');
    canvas.width = 2172;
    canvas.height = 724;
    const c = canvas.getContext('2d');
    const sky = c.createLinearGradient(0,0,0,canvas.height);
    sky.addColorStop(0, id === 'alpine' ? '#408fbc' : '#a54060');
    sky.addColorStop(1, id === 'alpine' ? '#ecfbff' : '#ffc06d');
    c.fillStyle = sky;
    c.fillRect(0,0,canvas.width,canvas.height);
    const art = new Image();
    art.onload = () => {
      c.drawImage(art,0,0,canvas.width,canvas.height);
      window.dispatchEvent(new CustomEvent('wallflip-art-ready', {detail:id}));
    };
    art.src = 'assets/' + id + '.webp';
    paintings.set(id,canvas);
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
    for (let i=0; i< (snow ? 235 : 49); i++) {
      const x = 110 - i * (snow ? 6.8 : 32) + 3*Math.sin(i*97);
      const z = -(snow ? 38 : 65) - 28*(1+Math.cos(i*41));
      const h = (snow ? 4.8 : 12) * (1 + .46*Math.sin(i*17));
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
