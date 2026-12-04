# Morph Studio

A browser-only three.js sculpting turntable for morph targets. The form sits on a turntable under a huge title word. Shapes sit on a carousel at the top and the timeline is a dope sheet with keyframe diamonds. There is no backend and no build step.

## Open locally

Serve this folder with any static server and open the address it prints:

```sh
cd morph
python3 -m http.server 8000
```

Do not open index.html with file://. The import map loads three.js 0.170.0 and its addons from jsDelivr, so the first load needs internet access. The page also asks Google Fonts for Archivo Black and IBM Plex Mono. If that fails, system fonts are used. Microphone access needs localhost or HTTPS.

## Use

- **Shapes.** Scroll, drag, use the arrow keys or click the carousel to pick Sphere, Rounded cube, Torus or Creature. Each has five morph targets. A local GLB with morph targets can also be loaded.
- **Mix.** One slider per target. The extended range allows values from −1 to 2. The formula line shows the keyed weights.
- **Dope sheet.** Set Key adds a diamond at the playhead on the Keys row and on each target row. Click a diamond to select it and drag it along the row to move it. Remove Key and Clear Keys delete diamonds. Playback uses Linear, Ease or Bounce curves, loops, and runs from two to twelve seconds. There are up to six keys.
- **Surface.** Roughness, metalness, a displacement heatmap, a wireframe overlay, a turntable switch and light themes. The night theme turns on bloom.
- **Motion.** Weight jitter, springy wobble, breathing blend, surface shiver, single-frame glitch and up to eight fading echo copies, each with amount and speed.
- **Glow.** Twinkle, Pulse, Chase, Audio hit and Firefly sync. Follow displacement masks the glow by how far each vertex has moved, so it follows the heatmap. Audio hit uses the bass band, so start an audio source first.
- **Emit.** Mist, Smoke, Fire, Sparks, Embers, Bubbles and Pollen leave the current deformed surface. They are stylized points with a budget of 1,200 particles. On bright backgrounds Fire and Sparks use normal blending, so they read best on the darker themes.
- **Audio.** A local file or the microphone can drive any target from the bass, mids or treble.
- **Export.** PNG at 1x or 2x, six-second WebM without audio, and GLB with the morph targets and keyed animation. Share copies a link with the shape, controls, keys, mappings and camera. Audio files and permissions are never stored in it.

On phones the panel is a bottom sheet. Drag the handle or tap it to open it. The title word fades and the carousel hides while it is open.

Add `?debug` to the address to expose `window.__morph` for testing.

## Limits

- Tested with headless Chrome using software rendering (SwiftShader). Every effect was checked for a visible change. Real GPU speed, microphone permission, WebM playback and GLB re-import have not been checked.
- Reduced-motion settings turn off automatic motion and the turntable. Timeline playback still works.
- Imported GLBs lose their original materials, skeletons and animations. Imported geometry cannot go into share links.
- The pixel ratio is capped at 2.

## License

Project code is MIT licensed. See LICENSE. three.js is also MIT and is loaded from jsDelivr. Fonts are optional and come from Google Fonts.
