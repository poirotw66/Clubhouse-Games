import { VOYAGES, ISLANDS, makeVoyage } from './archipelago.js';

export function buildChart(container, select) {
  const chart = document.createElement('canvas');
  chart.width = 640;
  chart.height = 440;
  chart.setAttribute('aria-label', '群島航線與各航門順序');
  const choices = document.createElement('div');
  const buttons = VOYAGES.map((voyage, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'journey-option';
    button.innerHTML = '<b>0' + (i+1) + '　' + voyage.name + '</b><span></span><small></small>';
    button.onclick = () => select(i);
    choices.append(button);
    return button;
  });
  container.append(chart, choices);
  return (index, log) => {
    buttons.forEach((button,i) => {
      const route = VOYAGES[i];
      const stars = Math.max(log[route.id+'-easy']?.stars || 0, log[route.id+'-pro']?.stars || 0);
      button.querySelector('span').textContent = '★'.repeat(stars) + '☆'.repeat(3-stars);
      button.querySelector('small').textContent = route.note;
      button.setAttribute('aria-pressed', String(i === index));
    });
    paintChart(chart, makeVoyage(VOYAGES[index]));
  };
}

function paintChart(chart, course) {
  const ctx = chart.getContext('2d');
  ctx.save();
  const deep = ctx.createLinearGradient(0,0,640,440);
  deep.addColorStop(0,'#124d5d');
  deep.addColorStop(1,'#072033');
  ctx.fillStyle = deep;
  ctx.fillRect(0,0,640,440);
  ctx.translate(320,269);
  ctx.scale(1.65,1.65);
  ctx.strokeStyle = '#b4e7e426';
  for (let i=-200;i<=200;i+=32) {
    ctx.beginPath();
    ctx.moveTo(i,-200); ctx.lineTo(i,200);
    ctx.moveTo(-200,i); ctx.lineTo(200,i);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffde99';
  ctx.font = 'bold 13px serif';
  ctx.fillText('N',155,-125);
  ctx.beginPath();
  ctx.moveTo(155,-118); ctx.lineTo(162,-92); ctx.lineTo(155,-96); ctx.lineTo(148,-92);
  ctx.fill();
  for (const {x,z,radius} of ISLANDS) {
    ['#288a8870','#55c2a692','#f2ca88','#75aa64','#346f58'].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      const r = radius * [1.35,1.12,.95,.78,.53][i];
      for (let k=0;k<20;k++) {
        const a = Math.PI*k/10;
        const h = r*(1+.12*Math.cos(a*5+x));
        ctx.lineTo(x+h*Math.cos(a),z+h*Math.sin(a));
      }
      ctx.fill();
    });
  }
  ctx.setLineDash([5,4]);
  ctx.strokeStyle = '#ffe6a3';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const g of course.gates) ctx.lineTo(g.x,g.z);
  ctx.stroke();
  for (const g of course.gates) {
    if (g.isFinish) continue;
    ctx.fillStyle = g.isStart ? '#88ffd6' : '#ffe6a3';
    ctx.beginPath(); ctx.arc(g.x,g.z,10,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#102d3d';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(g.id || '起',g.x,g.z+4.5);
  }
  ctx.fillStyle = '#f0f7ed';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('松林岬', -105, 26);
  ctx.fillText('雙峰礁', -48, -119);
  ctx.fillText('赤燈塔', 111, 17);
  ctx.restore();
}
