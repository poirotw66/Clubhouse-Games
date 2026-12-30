/* Shared scene selection. The preview is the next run, even in shuffle mode. */
window.WallFlipScenes = (() => {
  const places = {
    alpine: ['雪峰山口', 'Alpine Pass', '#28e6ff', '#ff5b36'],
    canyon: ['赤岩峽谷', 'Red Mesa', '#ffbe3d', '#ff5526'],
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
    if (id === 'alpine') {
      sky.addColorStop(0, '#164675');
      sky.addColorStop(0.55, '#3b7fb3');
      sky.addColorStop(1, '#8cc2e2');
    } else {
      sky.addColorStop(0, '#6a2344');
      sky.addColorStop(0.52, '#c85b42');
      sky.addColorStop(1, '#f0a668');
    }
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
  // silhouettes so a full forest and distant ridges cost minimal draw calls.
  function landscape(THREE, snow) {
    const group = new THREE.Group();
    const transform = new THREE.Object3D();
    function batch(geometry, color, items, roughness = 0.84) {
      if (!items.length) return;
      const material = new THREE.MeshStandardMaterial({color, flatShading:true, roughness, metalness:0.04});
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
    const ridgeRock = [], ridgeCap = [];
    for (let i=0; i< (snow ? 235 : 54); i++) {
      const x = 110 - i * (snow ? 6.8 : 30) + 3*Math.sin(i*97);
      const z = -(snow ? 36 : 62) - 28*(1+Math.cos(i*41));
      const h = (snow ? 5.2 : 13.5) * (1 + .46*Math.sin(i*17));
      if (snow) {
        base.push([x,h*.18,z,h*.04,h*.36]);
        for (let j=0;j<3;j++) {
          const y = h*(.38+j*.23), r = h*(.27-j*.05);
          main.push([x,y,z,r,h*.48]);
          trim.push([x,y+h*.08,z,r*.78,h*.34]);
        }
      } else {
        const r = 5.4 + 3.2*Math.sin(i*67);
        base.push([x,h*.17,z,r*2.5,h*.34]);
        main.push([x,h*.55,z,r,h*.92]);
        trim.push([x,h*.95,z,r*.84,h*.09]);
      }
    }
    // Distant alpine mountain peaks or towering red-rock mesas for bold horizon depth.
    if (snow) {
      for (let i = 0; i < 34; i++) {
        const px = 160 - i * 48 + 14 * Math.sin(i * 31);
        const pz = -132 - 38 * (0.5 + 0.5 * Math.cos(i * 19));
        const ph = 36 + 28 * (0.5 + 0.5 * Math.sin(i * 23));
        const pr = 22 + 12 * (0.5 + 0.5 * Math.cos(i * 13));
        ridgeRock.push([px, ph * 0.45, pz, pr, ph * 0.9]);
        ridgeCap.push([px, ph * 0.84, pz, pr * 0.44, ph * 0.34]);
      }
    } else {
      for (let i = 0; i < 24; i++) {
        const px = 150 - i * 68 + 16 * Math.sin(i * 29);
        const pz = -142 - 34 * (0.5 + 0.5 * Math.cos(i * 17));
        const ph = 28 + 20 * (0.5 + 0.5 * Math.sin(i * 11));
        const pr = 16 + 9 * (0.5 + 0.5 * Math.cos(i * 23));
        base.push([px, ph * 0.2, pz, pr * 1.9, ph * 0.4]);
        main.push([px, ph * 0.56, pz, pr * 1.15, ph * 0.72]);
        trim.push([px, ph * 0.94, pz, pr * 1.02, ph * 0.1]);
      }
    }
    const taper = (ratio, segs = 7) => new THREE.CylinderGeometry(ratio,1,1,segs);
    batch(taper(snow ? 1 : .35), snow ? 0x3b2d26 : 0x6b281c, base, 0.9);
    batch(taper(snow ? 0 : .78), snow ? 0x11453e : 0xa83e26, main, 0.84);
    batch(taper(snow ? 0 : 1),   snow ? 0xd4eefc : 0xee924e, trim, snow ? 0.62 : 0.78);
    if (snow) {
      batch(taper(0.06, 6), 0x263f57, ridgeRock, 0.88);
      batch(taper(0, 6),    0xdcf0fa, ridgeCap,  0.58);
    }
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
