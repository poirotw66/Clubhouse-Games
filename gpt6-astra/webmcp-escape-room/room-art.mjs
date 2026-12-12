// Artwork uses the same hit rectangles as the keyboard and pointer targets.
const ink = '#111825', brass = '#ecc38c', mint = '#8be7cb', steel = '#567188';
const repeat = (n, draw) => Array.from({length:n}, (_, i) => draw(i)).join('');
const box = (x,y,w,h,fill,r=3) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const line = (d,stroke=brass,width=3,fill='none') =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="${fill}" stroke-linejoin="round"/>`;
const dot = (x,y,r,color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const frame = (color=steel) => box(2,4,96,94,ink,6) + box(5,5,90,88,color,5) + box(10,11,80,75,ink);
const led = '<circle class="signal" cx="81" cy="17" r="4" fill="#ffb46d"/>';
const panel = frame() + box(16,19,54,16,'#3e736b') + led +
  repeat(3,i=>repeat(3,j=>box(20+j*21,42+i*14,14,8,'#aec1c8',1)));
const door = box(2,1,96,99,ink) + box(6,3,88,96,'#607884') +
  box(10,6,80,94,'#253b4c') + box(19,12,62,26,'#152334') +
  line('M21 13H79M50 13V37M20 25H80','#47687e',2) + box(19,64,62,30,'#1a2b39') +
  box(68,47,16,8,ink) + box(62,50,16,2,brass) + led;
const plant = line('M50 72Q48 22 14 15Q4 42 50 55Q32 22 54 3Q74 25 50 56Q67 14 95 23Q86 57 50 60Z','#62ad90',3,'#317968') +
  line('M22 62H78L70 96H30Z','#de9b70',3,'#9f5741') + box(17,59,66,10,'#df9a71');
const bench = box(7,16,8,82,'#98664d') + box(85,16,8,82,'#98664d') +
  box(11,18,78,48,'#664536') + box(1,6,98,14,'#c18f64') + box(2,20,96,7,'#493535');
const drawer = frame('#925e42') + box(13,15,74,67,'#754836') + box(34,30,32,9,brass) + dot(50,60,6,ink);
const crate = frame('#756152') + repeat(3,i=>box(14,16+i*23,72,18,'#997657')) + box(32,41,36,7,brass);
const screen = frame() + box(15,16,70,63,'#1f4853') + line('M20 49H30L38 25L49 70L58 41L63 49H80',mint,4);
const conduit = frame() + line('M19 14V55H42V29H66V75','#f19d6b',6) + line('M33 14V37M22 74H50V47H80',mint,5) + led;
const sign = frame('#bb9563') + line('M22 48H77M58 25L78 48L58 71',brass,8);
const flask = color => line('M39 9H61V39L87 83Q90 92 82 92H18Q10 92 13 83L39 39Z',mint,4,'#24434a') +
  line('M33 57H67L82 85H18Z',color,1,color);
const dial = dot(50,50,47,ink) + dot(50,50,43,brass) + dot(50,50,37,'#f1e1c1') +
  repeat(12,i=>dot(50+31*Math.sin(i*Math.PI/6),50-31*Math.cos(i*Math.PI/6),2,'#6a5041'));
const drawings = {
  clock: dial + '<path id="hour-hand" d="M50 50V31" stroke="#412b24" stroke-width="6"/><path id="minute-hand" d="M50 50V23" stroke="#412b24" stroke-width="3"/>' + dot(50,50,4,ink),
  painting: frame('#b38350') + box(13,14,74,69,'#49738b') + dot(66,32,11,brass) +
    line('M13 78L36 37L56 66L70 47L87 76V83H13Z','#78aaa0',2,'#1e4d51'),
  bookshelf: box(0,1,100,99,'#694737') + repeat(4,i=>box(5,i*24+4,90,20,ink) +
    repeat(8,j=>box(8+j*11,i*24+6+j%4,8,17-j%4,[brass,'#a55d42','#66a89b',steel][(i+j)%4],1))),
  plant, archive_plant:plant, atrium_plant:plant,
  exit_door:door, archive_gate:door, vault_exit:door, lab_door:door, nursery_door:door,
  lab_return:door, nursery_return:door, glass_elevator:door + box(14,8,72,82,'#69c5d659') + box(49,8,2,88,steel),
  safe:frame() + dot(44,49,27,steel) + dot(44,49,19,ink) + line('M44 30V43',brass,4) + box(77,35,6,29,brass) + led,
  desk:bench, desk_drawer:drawer, lab_bench:bench, potting_bench:bench,
  lamp:line('M50 40V92M21 92H79',brass,7) + line('M29 9H71L91 56H9Z',brass,4,'#f7b75f') + dot(50,57,9,'#fff1ab'),
  monitor:screen + box(39,86,22,12,steel), keypad_box:panel,
  rug:line('M13 4H87L99 95H1Z',brass,3,'#984f43') + line('M49 16L74 50L49 84L24 50Z',brass,4),
  chalkboard:frame('#9d7550') + box(11,13,78,72,'#23473e') + line('M17 70L38 28L55 69ZM64 28H80M64 44H80M64 60H78','#b9d6c5'),
  spare_bin:crate, fuse_panel:conduit, server_console:screen, filing_cabinet:frame() +
    repeat(3,i=>box(12,13+i*25,76,22,'#6e8391')+box(37,18+i*25,26,5,ink)),
  cable_tray:conduit, service_hatch:crate, evidence_locker:door, biometric_panel:panel, vault_sign:sign,
  hygrometer:dial + line('M50 50L66 32','#b64d33',6), mist_panel:panel, atrium_map:screen,
  specimen_case:frame()+flask('#9fc661'), rooftop_hatch:crate,
  reagent_fridge:frame('#b5ced5') + box(13,14,74,69,'#638393') + box(18,34,5,28,brass),
  lab_shelf:frame()+repeat(5,i=>box(15+i*15,25,10,50,'#a7dbdf')+box(15+i*15,40+i*4,10,35-i*4,'#379682')),
  spectrometer:screen, trellis:repeat(5,i=>box(6+i*21,0,4,98,'#826145')+box(1,4+i*20,98,3,'#ab835d')) +
    repeat(9,i=>dot(50+30*Math.sin(i),10+i*9,10,'#469769')),
  nursery_sign:sign, watering_can:box(29,35,50,59,'#63a797')+line('M29 57L5 22M38 35Q51 -18 68 35M80 39Q110 60 80 75','#9ad4ba',8),
  irrigation_panel:conduit, fire_ladder:box(20,1,6,98,brass)+box(74,1,6,98,brass)+repeat(7,i=>box(24,5+i*14,52,3,'#d9905c')),
  seed_vault:panel, rooftop_sign:sign, rooftop_return:crate,
};

export function decorateRooms() {
  for (const scene of document.querySelectorAll('.scene-layer')) {
    const first = scene.querySelector('.hotspot');
    if (scene.dataset.room === 'study') {
      first.insertAdjacentHTML('beforebegin', '<g pointer-events="none">' +
        box(506,208,103,8,'#a57952') + box(519,216,8,18,'#7c5940') + box(587,216,8,18,'#7c5940') +
        box(73,325,115,32,'#43444c') + box(68,323,125,7,'#987454') +
        box(222,350,146,60,'#684435') + box(223,410,145,6,'#3a2826') +
        line('M506 353V367H494','#966b46',6) + '</g>');
    }
    const greenhouse = ['atrium','lab','nursery'].includes(scene.dataset.room);
    const trim = greenhouse ? '#7bb8a1' : '#99b0c9';
    const wall = repeat(10,i=>box(i*95,0,3,350,trim)) + box(0,8,900,6,trim) +
      box(0,337,900,8,trim) + repeat(11,i=>line(`M${i*90} 360L${i*140-250} 520`,trim,2)) +
      repeat(3,i=>box(0,378+i*i*27,900,2,trim));
    first.insertAdjacentHTML('beforebegin', `<g opacity=".13" pointer-events="none">${wall}</g>`);
    for (const node of scene.querySelectorAll('.hotspot')) {
      const hit = node.querySelector('.hit');
      const [x,y,width,height] = ['x','y','width','height'].map(attr => Number(hit.getAttribute(attr)));
      const art = drawings[node.dataset.object];
      if (!art) continue;
      hit.insertAdjacentHTML('beforebegin', `<g class="prop" pointer-events="none" transform="translate(${x} ${y}) scale(${width/100} ${height/100})">${art}</g>`);
    }
  }
}

export function syncClock(display) {
  const [hours, minutes] = display.split(':').map(Number);
  document.getElementById('hour-hand').setAttribute('transform', `rotate(${hours*30+minutes/2} 50 50)`);
  document.getElementById('minute-hand').setAttribute('transform', `rotate(${minutes*6} 50 50)`);
}
