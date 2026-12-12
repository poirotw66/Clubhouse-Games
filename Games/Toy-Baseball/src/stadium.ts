import {ROUNDS, type Series} from './postseason';

export function drawGrandstand(ctx: CanvasRenderingContext2D, series: Series, crowd: number, reduced: boolean) {
  ctx.save();
  const {color, name} = ROUNDS[series.round];
  const time = reduced ? 0 : performance.now() / 1000;
  const night = ctx.createLinearGradient(0,0,0,136);
  night.addColorStop(0,'#081025');
  night.addColorStop(.56,'#292354');
  night.addColorStop(1,'#0d1828');
  ctx.fillStyle=night;
  ctx.fillRect(0,0,800,126);
  for (let side=0;side<2;side++) {
    ctx.save();
    ctx.translate(side*800,0);
    ctx.scale(side ? -1:1,1);
    ctx.fillStyle='#202842';
    ctx.beginPath();ctx.moveTo(0,100);ctx.lineTo(176,100);ctx.lineTo(0,430);ctx.fill();
    const colors=['#6382b5','#e3af7a','#bf5669',color,'#6d6192','#e4e6d2'];
    for (let row=0;row<16;row++) {
      for (let i=0;i<23;i++) {
        const x=9+i*17;
        const y=45+row*20;
        if(x > 176-(y-100)*.52 && y>116)continue;
        const pulse = reduced ? 0 : Math.sin(time*(crowd ? 16 : 4) + i*.6 + row*.4) * (crowd ? 6 : 1.6);
        ctx.fillStyle=colors[(i*i+row*7+side)%colors.length];
        ctx.beginPath();ctx.arc(x,y+pulse,5,0,2*Math.PI);ctx.fill();
        ctx.fillRect(x-5,y+5+pulse,10,7);
      }
    }
    ctx.lineWidth=8;ctx.strokeStyle=color;
    ctx.beginPath();ctx.moveTo(-8,454);ctx.lineTo(176,123);ctx.lineTo(400,123);ctx.stroke();
    ctx.fillStyle='#192544';
    ctx.fillRect(186,12,97,32);
    ctx.shadowColor='#caefff';ctx.shadowBlur=10;
    ctx.fillStyle='#effeff';
    for(let k=0;k<16;k++) ctx.fillRect(191+(k%8)*11,17+Math.floor(k/8)*12,8,9);
    ctx.shadowBlur=0;
    const beam = ctx.createLinearGradient(202,40,270,185);
    beam.addColorStop(0,'#affaff61');beam.addColorStop(1,'#cefbff00');
    ctx.fillStyle=beam;
    ctx.beginPath();ctx.moveTo(190,41);ctx.lineTo(280,41);ctx.lineTo(380,190);ctx.lineTo(140,190);ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle='#081529';ctx.strokeStyle=color;ctx.lineWidth=3;
  ctx.beginPath();ctx.roundRect(298,18,204,79,8);ctx.fill();ctx.stroke();
  ctx.textAlign='center';ctx.fillStyle=color;ctx.font='bold 15px monospace';ctx.fillText('★  PLAYOFFS  ★',400,45);
  ctx.font='900 29px sans-serif';ctx.fillStyle='white';ctx.fillText(series.extra ? '延長賽 '+series.extra : name,400,80);
  ctx.restore();
}

export function drawTurf(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.beginPath();ctx.moveTo(0,412);ctx.lineTo(179,120);ctx.lineTo(620,120);ctx.lineTo(800,412);
  ctx.lineTo(800,600);ctx.lineTo(0,600);ctx.closePath();ctx.clip();
  ctx.fillStyle='#087361';ctx.fillRect(0,90,800,510);
  ctx.fillStyle='#12856a';
  ctx.translate(400,450);
  for(let i=0;i<16;i++) {
    ctx.rotate(Math.PI/8);ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,670,0,.195);ctx.fill();
  }
  ctx.restore();
}
