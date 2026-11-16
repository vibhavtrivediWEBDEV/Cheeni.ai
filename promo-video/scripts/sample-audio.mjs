import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ffmpeg from 'ffmpeg-static';
import ffprobe from 'ffprobe-static';

const root = resolve(import.meta.dirname, '..');
const turns = JSON.parse(readFileSync(resolve(root, 'dialogue.json'), 'utf8')).sample;
mkdirSync(resolve(root, 'audio'), { recursive: true });
mkdirSync(resolve(root, 'output'), { recursive: true });
const run = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${command}: ${result.stderr || result.stdout}`);
  return result.stdout.trim();
};
const clock = frame => {
  const milliseconds = Math.round(frame * 1000 / 24);
  return `${String(Math.floor(milliseconds / 3600000)).padStart(2, '0')}:${String(Math.floor(milliseconds / 60000) % 60).padStart(2, '0')}:${String(Math.floor(milliseconds / 1000) % 60).padStart(2, '0')},${String(milliseconds % 1000).padStart(3, '0')}`;
};
const filter = [];
const inputs = [];
const srt = [];
turns.forEach((turn, index) => {
  const source = resolve(root, `audio/turn-${String(index + 1).padStart(2, '0')}.aiff`);
  run('say', ['-v', turn.voice, '-o', source, turn.spoken]);
  const duration = Number(run(ffprobe.path, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', source]));
  const endFrame = turn.startFrame + Math.ceil(duration * 24);
  if (endFrame > (turns[index + 1]?.startFrame ?? 216)) throw new Error(`Dialogue overlaps after turn ${index + 1}`);
  console.log(`${turn.host}: ${duration.toFixed(3)}s, frames ${turn.startFrame}-${endFrame}`);
  inputs.push('-i', source);
  filter.push(`[${index}:a]aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=11,adelay=${Math.round(turn.startFrame * 1000 / 24)}|${Math.round(turn.startFrame * 1000 / 24)}[a${index}]`);
  srt.push(`${index + 1}\n${clock(turn.startFrame)} --> ${clock(endFrame)}\n${turn.caption}\n`);
});
writeFileSync(resolve(root, 'output/sample.srt'), srt.join('\n'));
run(ffmpeg, [...inputs, '-filter_complex', `${filter.join(';')};${turns.map((_, index) => `[a${index}]`).join('')}amix=inputs=${turns.length}:duration=longest:normalize=0,apad,atrim=0:9[a]`,
  '-map', '[a]', '-ar', '48000', '-c:a', 'pcm_s16le', '-y', resolve(root, 'audio/sample.wav')]);