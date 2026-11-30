# Backdrop

A browser tool for gradient backgrounds, still or looping. Everything is drawn by one WebGL2 shader, so every slider updates the preview live.

**Patterns:** Bars (height patterns: random, rising, falling, peak, valley, wave; one row or split into two rows with a movable, blurrable seam), Stripes, Rings, Burst, Mesh, Halo, Beam, Flow, Curtains, Fluted glass, plus 18 built-in looks and your own saved ones.
**Controls:** count, fill, shape, scale, angle, centre, randomness, softness, colour direction and offset, speed, loop length, warp, glow, grain (amount, size, colour), vignette, brightness, contrast, saturation. Up to 8 palette colours, blended in OKLab. Undo/redo, shuffle, reseed.
**Sizes:** aspect presets, full phone screens (iPhone 17 / 17 Pro, 17 Pro Max, Air, 16 / 15, a 1080×2400 Android, and "This phone" when opened on one), custom W×H, rotate.
**Export:** PNG and JPG at any size up to 8192 px, at 0.5×, 1× or 2×. MP4 (H.264, encoded frame by frame with WebCodecs, so it loops seamlessly) or WebM (recorded in real time). Settings copy and paste as JSON.

## Run

Open `index.html` in a browser. No build step is needed for the web app.

## Figma plugin

`figma-plugin/` holds the same editor as a Figma plugin. Its exports land in Figma instead of downloading: an image fill, or a video fill (Figma only allows video on paid plans), on the selected layers. With nothing selected it creates a new frame at the export size. "Match selection size" sets the canvas to the selected layer.

The plugin also lists the file's colour variables (resolved in each collection's default mode), solid colour styles, colours in the current selection, and variable collections from enabled libraries (loaded on request; loading imports those variables into the file). Click a swatch to add it to the palette, replace a palette slot or set the background, or use a whole group as the palette.

The plugin remembers your last design, saved looks and size between runs (Figma clientStorage, per user). Every placed layer stores its settings, so selecting it later shows "Edit this layer's design".

Video: Figma's plugin window has no WebCodecs, so the plugin records the loop live as WebM (VP8, which Figma accepts) instead of MP4.

Install: Figma desktop app → Plugins → Development → Import plugin from manifest → `figma-plugin/manifest.json`.

After changing anything in `index.html` or `src/`, rebuild the plugin UI and zip:

```bash
node scripts/build.mjs
```

## Files

- `src/gradient.js`: the renderer (shader, parameters, defaults). Used by both the web app and the plugin.
- `src/presets.js`: built-in looks.
- `src/app.js`: UI, history, export, Figma bridge.
- `vendor/mp4-muxer.js`: [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.2.2, MIT.
