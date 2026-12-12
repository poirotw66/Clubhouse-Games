// Edit the local gameplay masters. Run after recording all four collections.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { renderScore } from './score.mjs';
import { lineup, secondsPerCut } from './lineup.mjs';

const work = mkdtempSync(join(tmpdir(), 'club-trailer-'));
const games = JSON.parse(readFileSync('data/games.json')).categories.flatMap(category => category.games);
const fps = 20, frames = secondsPerCut * fps, duration = 30;
const intro = 'Clubhouse Games';
const font = name => readFileSync('assets/fonts/files/' + name + '.woff2').toString('base64');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width:960, height:540 } });
  await page.setContent(`<style>
    @font-face{font-family:club;src:url(data:font/woff2;base64,${font('gallery-titles')})}
    @font-face{font-family:tc;src:url(data:font/woff2;base64,${font('noto-sans-tc-chinese-traditional-600-normal')})}
    body{margin:0;color:#fff6e5;font:30px tc,system-ui;display:grid;align-content:end;height:100vh;
      background:radial-gradient(ellipse 560px 152px at 0 100%,#030713 10%,#050915ac 53%,transparent)}
    section{position:relative;padding:0 0 28px 46px;text-shadow:0 2px 8px #000}
    section:before{content:'';position:absolute;left:30px;bottom:35px;width:3px;height:57px;background:#fbd486}
    small{font:600 14px Arial;letter-spacing:4px;color:#ffdb98}
    .end{background:radial-gradient(ellipse at top,#243459,#080d19 74%);place-content:center;text-align:center}
    .end section{padding:0;font:68px club,serif}
    .end small{display:block;margin-bottom:25px;letter-spacing:9px}
    .end section:before{left:42%;bottom:-26px;width:16%;height:2px}
    </style><section><small></small><div></div></section>`);
  async function caption(index, name, label, end = false) {
    await page.evaluate(async ({name, label, end}) => {
      document.body.classList.toggle('end', end);
      document.querySelector('small').textContent = label;
      document.querySelector('div').textContent = name;
      await document.fonts.ready;
    }, {name, label, end});
    const path = join(work, index + '.png');
    await page.screenshot({ path, omitBackground: true });
    return path;
  }
  const args = ['-y', '-loglevel', 'error', '-filter_complex_threads', '2'];
  const filters = [];
  for (const [i, id] of lineup.entries()) {
    const { name } = games.find(g => g.gameFolder === id);
    const label = await caption(i, name, 'CLUBHOUSE    /    ' + String(i + 1).padStart(2, '0'));
    args.push('-threads','1','-i', 'assets/previews/' + id + '.webm', '-i', label);
    const start = [8, 39, 20, 36, 12, 42, 27, 36, 35, 28, 34, 18][i];
    filters.push(`[${2*i}:v]fps=${fps},trim=start_frame=${start}:end_frame=${start+frames},setpts=PTS-STARTPTS,` +
      `scale=960:540:flags=lanczos,setsar=1,format=yuv420p[shot${i}]`);
    filters.push(`[shot${i}][${2*i+1}:v]overlay=0:0,fade=in:n=3,fade=out:s=${frames-3}:n=3[v${i}]`);
  }
  const endCard = await caption('end', intro, 'THE COLLECTION', true);
  const n = lineup.length;
  args.push('-loop','1','-framerate',String(fps),'-t',String((duration*fps-n*frames)/fps),'-i',endCard);
  filters.push(`[${2*n}:v]setsar=1,format=yuv420p,fade=in:n=4,fade=out:s=20:n=4[v${n}]`);
  filters.push(Array.from({length:n+1}, (_,i) => '[v'+i+']').join('') + 'concat=n='+(n+1)+':v=1:a=0[film]');
  const audio = join(work, 'score.pcm');
  writeFileSync(audio, renderScore(secondsPerCut, duration));
  args.push('-f','s16le','-ar','48000','-ac','2','-i',audio,
    '-filter_complex',filters.join(';'),'-map','[film]','-map',(n*2+1)+':a',
    '-threads','4','-c:v','libvpx-vp9','-crf','30','-b:v','0','-row-mt','1','-speed','3',
    '-g',String(frames),'-c:a','libopus','-b:a','96k',join(work,'trailer.webm'));
  execFileSync('ffmpeg', args, {stdio:'inherit'});
  const count = execFileSync('ffprobe', ['-v','error','-count_frames','-select_streams','v:0',
    '-show_entries','stream=nb_read_frames','-of','csv=p=0',join(work,'trailer.webm')]);
  if (Number(count) !== duration*fps) throw new Error('Incomplete montage. Check the source clip lengths.');
  writeFileSync('assets/flagship/trailer.webm', readFileSync(join(work,'trailer.webm')));
} finally {
  await browser.close();
  rmSync(work, { recursive:true, force:true });
}
