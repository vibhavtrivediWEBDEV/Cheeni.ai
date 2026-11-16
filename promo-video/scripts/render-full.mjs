import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ffmpeg from 'ffmpeg-static';
import ffprobe from 'ffprobe-static';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'output');
const audio = resolve(root, 'audio');
mkdirSync(output, { recursive: true });
mkdirSync(audio, { recursive: true });
const turns = JSON.parse(readFileSync(resolve(root, 'dialogue.json'), 'utf8')).full;
const beats = [
  { start: 0, end: 6, image: 'overlay-demo.png', title: 'THE QUESTION LANDS', detail: 'A clearer way to find your words.' },
  { start: 6, end: 14, image: 'features.png', title: 'PREPARE YOUR WAY', detail: 'Response Studio / Configure and compare' },
  { start: 14, end: 22, image: 'features.png', title: 'MAKE IT YOURS', detail: 'Teach AI / Approved examples / Library' },
  { start: 22, end: 29, image: 'overlay-demo.png', title: 'ADD YOUR CONTEXT', detail: 'Your resume and role details, shared by you' },
  { start: 29, end: 38, image: 'overlay-source.png', title: 'CAPTURE ON YOUR TERMS', detail: 'Permissions / Microphone / System audio' },
  { start: 38, end: 46, image: 'overlay-demo.png', title: 'SEE THE QUESTION', detail: 'Screen capture is a deliberate action' },
  { start: 46, end: 54, image: 'overlay-demo.png', title: 'KEEP THE THREAD', detail: 'Answers and conversation history in view' },
  { start: 54, end: 60, image: 'features.png', title: 'SMARTYAI', detail: 'Prepare with intention. Explore SmartyAI.' },
];

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 2 ** 20 });
  if (result.status !== 0) throw new Error(`${command} failed: ${result.stderr?.slice(-4000) || result.error}`);
  return result.stdout.trim();
}

function time(frame) {
  const ms = Math.round(frame * 1000 / 24);
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

const captions = turns.map((turn, index) => `${index + 1}\n${time(turn.startFrame)} --> ${time(turn.endFrame)}\n${turn.spoken}\n`).join('\n');
writeFileSync(resolve(output, 'full.srt'), captions);
const font = '/System/Library/Fonts/Supplemental/Arial.ttf';
const fontBold = '/System/Library/Fonts/Supplemental/Arial Bold.ttf';
const escape = text => text.replaceAll('\\', '\\\\').replaceAll(':', '\\:').replaceAll("'", "\\'").replaceAll('%', '\\%').replaceAll(',', '\\,');
const clips = [];
for (const [index, beat] of beats.entries()) {
  const image = resolve(output, beat.image);
  if (!existsSync(image)) throw new Error(`Missing product capture: ${image}`);
  const clip = resolve(output, `scene-${String(index + 1).padStart(2, '0')}.mp4`);
  const duration = beat.end - beat.start;
  const lines = turns.filter(turn => turn.startFrame / 24 >= beat.start && turn.startFrame / 24 < beat.end);
  const filters = [
    beat.image === 'features.png' ? 'crop=740:590:680:410' : 'crop=1740:1150:150:95',
    'scale=660:750:force_original_aspect_ratio=decrease',
    'pad=660:750:(ow-iw)/2:(oh-ih)/2:color=0x151411',
    'pad=720:1280:30:280:color=0x0b0b0a',
    'drawbox=x=30:y=277:w=660:h=3:color=0xc9a35b:t=fill',
    `drawtext=fontfile='${fontBold}':text='SMARTYAI  /  ${String(index + 1).padStart(2, '0')}':x=42:y=48:fontsize=22:fontcolor=0xc9a35b`,
    `drawtext=fontfile='${fontBold}':text='${escape(beat.title)}':x=42:y=112:fontsize=35:fontcolor=0xf5f0e6`,
    `drawtext=fontfile='${font}':text='${escape(beat.detail)}':x=42:y=183:fontsize=21:fontcolor=0xc9a35b`,
    'drawbox=x=0:y=1040:w=720:h=240:color=0x151411:t=fill',
    'drawbox=x=30:y=1040:w=660:h=2:color=0xc9a35b:t=fill',
    `drawtext=fontfile='${fontBold}':text='DEMONSTRATION  /  SAMPLE DATA':x=42:y=1060:fontsize=15:fontcolor=0xc9a35b`,
  ];
  for (const turn of lines) {
    const words = turn.spoken.split(' ');
    const captionLines = [];
    let row = '';
    for (const word of words) {
      if (`${row} ${word}`.trim().length > 39) { captionLines.push(row); row = word; }
      else row = `${row} ${word}`.trim();
    }
    if (row) captionLines.push(row);
    const from = (turn.startFrame / 24 - beat.start).toFixed(3);
    const to = (Math.min(turn.endFrame / 24, beat.end) - beat.start).toFixed(3);
    captionLines.forEach((line, lineIndex) => {
      const captionFile = resolve(output, `caption-${String(turn.startFrame)}-${lineIndex}.txt`);
      writeFileSync(captionFile, line);
      filters.push(`drawtext=fontfile='${fontBold}':textfile='${captionFile}':x=42:y=${1100 + lineIndex * 41}:fontsize=29:fontcolor=0xf5f0e6:enable='between(t\\,${from}\\,${to})'`);
    });
  }
  filters.push(`fade=t=in:st=0:d=0.22,fade=t=out:st=${duration - 0.22}:d=0.22,format=yuv420p`);
  run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-loop', '1', '-framerate', '24', '-i', image, '-t', String(duration), '-vf', filters.join(','), '-r', '24', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22', '-an', '-y', clip]);
  clips.push(clip);
  console.log(`Rendered scene ${index + 1}/${beats.length}`);
}

const voiceInputs = [];
const voiceFilters = [];
for (const [index, turn] of turns.entries()) {
  const source = resolve(audio, `full-${String(index + 1).padStart(2, '0')}.aiff`);
  run('say', ['-v', turn.voice, '-o', source, turn.spoken]);
  const duration = Number(run(ffprobe.path, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', source]));
  const slot = (turn.endFrame - turn.startFrame) / 24;
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`Invalid audio for turn ${index + 1}`);
  const speed = Math.max(1, duration / slot).toFixed(3);
  if (Number(speed) > 2) throw new Error(`Turn ${index + 1} exceeds its allotted time`);
  voiceInputs.push('-i', source);
  const delay = Math.round(turn.startFrame * 1000 / 24);
  voiceFilters.push(`[${index}:a]aresample=48000,atempo=${speed},atrim=0:${slot},adelay=${delay}|${delay}[v${index}]`);
  console.log(`${turn.host}: ${duration.toFixed(2)}s in ${slot.toFixed(2)}s slot`);
}
run(ffmpeg, [...voiceInputs, '-filter_complex', `${voiceFilters.join(';')};${turns.map((_, index) => `[v${index}]`).join('')}amix=inputs=${turns.length}:duration=longest:normalize=0,apad,atrim=0:60[a]`, '-map', '[a]', '-ar', '48000', '-c:a', 'pcm_s16le', '-y', resolve(audio, 'full.wav')]);

const concatList = resolve(output, 'full-scenes.txt');
writeFileSync(concatList, clips.map(clip => `file '${clip}'`).join('\n') + '\n');
run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', concatList, '-i', resolve(audio, 'full.wav'), '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', '60', '-movflags', '+faststart', '-y', resolve(output, 'smartyai-60s.mp4')]);
console.log('Rendered output/smartyai-60s.mp4 (local Samantha/Daniel voices)');