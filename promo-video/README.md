# SmartyAI podcast promo

This folder is a standalone, local promo project. It does not change the SmartyAI app. The approval sample is `output/sample-with-sound.mp4` (9 seconds, 720x1280, 24 fps, H.264/AAC). `output/sample.srt` is the separate caption file. The illustrated Response Studio screen is labeled as a mockup with dummy data; it is not an app recording.

The sample targets job interview candidates provisionally. Its two spoken turns introduce the interview moment and the compact desktop overlay with approved answers. The longer script in `dialogue.json` is a draft only: do not render the full promo until the sample is approved. The final CTA URL is not known, so do not invent one.

The proposed 60-second story, current feature boundaries, and visual direction are in `storyboard.md`. It is a production plan, not a rendered minute-long video. A revised sound-enabled sample using actual product styling must be approved before the full render.

## ElevenLabs voices

The existing sample uses local system voices. To produce a separate ElevenLabs soundtrack, rotate any key previously pasted into chat and set the replacement `ELEVENLABS_API_KEY` only in your own terminal session. Do not add it to source, the desktop application, or a committed env file. Choose two accessible voice IDs:

```sh
npm run voices:elevenlabs
export ELEVENLABS_MAYA_VOICE_ID=YOUR_SELECTED_VOICE_ID
export ELEVENLABS_LEO_VOICE_ID=YOUR_OTHER_SELECTED_VOICE_ID
npm run audio:elevenlabs
```

The script measures each generated MP3 and refuses to mix if speech overruns its shot. If that happens, adjust the words or scene timing and regenerate. A successful run creates `audio/sample-elevenlabs.wav` and `output/sample-elevenlabs.srt`, leaving the original soundtrack and sample untouched. After exporting revised visuals, mux the new soundtrack with the same FFmpeg command below, substituting `audio/sample-elevenlabs.wav` and a new output filename. Synthesized speech consumes ElevenLabs quota; `--voices` only lists your available voices.

## Rebuild the sample

From this directory, with Node.js 22+ and Google Chrome installed at the path in `hypit.runtime.json`:

```sh
npm ci
npm run scene:build
npm run audio:sample
npm run check
export PATH="$PWD/node_modules/ffmpeg-static:$PWD/node_modules/ffprobe-static/bin/darwin/arm64:$PATH"
./node_modules/.bin/hypit plan sample.svrun --workspace "$PWD" --runtime "$PWD/hypit.runtime.json"
./node_modules/.bin/hypit build sample.svrun --workspace "$PWD" --runtime "$PWD/hypit.runtime.json" --follow
```

Copy the completed build ID from the build output, then export and add the soundtrack:

```sh
./node_modules/.bin/hypit get BUILD_ID --output final.video --workspace "$PWD" --to "$PWD/output/sample-silent.mp4"
./node_modules/ffmpeg-static/ffmpeg -y -i output/sample-silent.mp4 -i audio/sample.wav -map 0:v:0 -map 1:a:0 -c:v libx264 -pix_fmt yuv420p -r 24 -c:a aac -b:a 192k -t 9 -movflags +faststart output/sample-with-sound.mp4
./node_modules/ffprobe-static/bin/darwin/arm64/ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,nb_frames -of json output/sample-with-sound.mp4
```

Hypit/HyperFrames produces the visual render; the measured voices and caption timing are generated separately by `scripts/sample-audio.mjs`. Render requests in `hypit.runtime.json` use local providers only. Generated audio and output files are ignored by Git.