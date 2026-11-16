import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ffmpeg from 'ffmpeg-static';
import ffprobe from 'ffprobe-static';

const root = resolve(import.meta.dirname, '..');
const apiKey = process.env.ELEVENLABS_API_KEY;
const mode = process.argv[2];

if (!apiKey || !['--voices', '--sample'].includes(mode)) {
  console.error('Set ELEVENLABS_API_KEY locally and run with --voices or --sample.');
  process.exit(1);
}

async function request(path, options = {}) {
  const response = await fetch(`https://api.elevenlabs.io/v1/${path}`, {
    ...options,
    headers: { 'xi-api-key': apiKey, ...options.headers },
  });
  if (!response.ok) throw new Error(`ElevenLabs request failed (HTTP ${response.status}). Check your key, voice access, and quota.`);
  return response;
}

if (mode === '--voices') {
  const response = await request('voices');
  const { voices } = await response.json();
  for (const voice of voices) console.log(`${voice.name}: ${voice.voice_id}`);
} else {
  const voiceIds = {
    Maya: process.env.ELEVENLABS_MAYA_VOICE_ID,
    Leo: process.env.ELEVENLABS_LEO_VOICE_ID,
  };
  if (!voiceIds.Maya || !voiceIds.Leo) {
    console.error('Set ELEVENLABS_MAYA_VOICE_ID and ELEVENLABS_LEO_VOICE_ID after choosing voices with --voices.');
    process.exit(1);
  }

  const turns = JSON.parse(readFileSync(resolve(root, 'dialogue.json'), 'utf8')).sample;
  mkdirSync(resolve(root, 'audio'), { recursive: true });
  mkdirSync(resolve(root, 'output'), { recursive: true });
  const inputs = [];
  const filters = [];
  const captions = [];
  const clock = frame => {
    const milliseconds = Math.round(frame * 1000 / 24);
    return `${String(Math.floor(milliseconds / 3600000)).padStart(2, '0')}:${String(Math.floor(milliseconds / 60000) % 60).padStart(2, '0')}:${String(Math.floor(milliseconds / 1000) % 60).padStart(2, '0')},${String(milliseconds % 1000).padStart(3, '0')}`;
  };

  for (const [index, turn] of turns.entries()) {
    const voiceId = voiceIds[turn.host];
    if (!voiceId) throw new Error(`No configured voice for ${turn.host}`);
    const response = await request(`text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: turn.spoken, model_id: 'eleven_multilingual_v2' }),
    });
    const source = resolve(root, `audio/elevenlabs-turn-${String(index + 1).padStart(2, '0')}.mp3`);
    writeFileSync(source, Buffer.from(await response.arrayBuffer()));
    const probe = spawnSync(ffprobe.path, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', source], { encoding: 'utf8' });
    const duration = Number(probe.stdout.trim());
    if (probe.status !== 0 || !Number.isFinite(duration) || duration <= 0) throw new Error(`Invalid audio for turn ${index + 1}`);
    const endFrame = turn.startFrame + Math.ceil(duration * 24);
    if (endFrame > (turns[index + 1]?.startFrame ?? 216)) {
      throw new Error(`Turn ${index + 1} ends at frame ${endFrame}, beyond its allotted time. Adjust dialogue or scene timing before mixing.`);
    }
    console.log(`${turn.host}: ${duration.toFixed(3)}s, frames ${turn.startFrame}-${endFrame}`);
    inputs.push('-i', source);
    const delay = Math.round(turn.startFrame * 1000 / 24);
    filters.push(`[${index}:a]aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=11,adelay=${delay}|${delay}[a${index}]`);
    captions.push(`${index + 1}\n${clock(turn.startFrame)} --> ${clock(endFrame)}\n${turn.caption}\n`);
  }

  const mixed = spawnSync(ffmpeg, [...inputs, '-filter_complex', `${filters.join(';')};${turns.map((_, index) => `[a${index}]`).join('')}amix=inputs=${turns.length}:duration=longest:normalize=0,apad,atrim=0:9[a]`,
    '-map', '[a]', '-ar', '48000', '-c:a', 'pcm_s16le', '-y', resolve(root, 'audio/sample-elevenlabs.wav')], { encoding: 'utf8' });
  if (mixed.status !== 0) throw new Error(`Unable to mix voice audio: ${mixed.stderr}`);
  writeFileSync(resolve(root, 'output/sample-elevenlabs.srt'), captions.join('\n'));
  console.log('Created audio/sample-elevenlabs.wav and output/sample-elevenlabs.srt');
}