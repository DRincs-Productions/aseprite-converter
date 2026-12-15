# Aseprite Converter

A Node.js converter for pixel-art animation files. It turns Aseprite, LibreSprite and Pixelorama files into PixiJS spritesheets (a PNG texture and a JSON) that `Assets.load`, `Spritesheet` and `AnimatedSprite` read. It also ships an [AssetPack](https://pixijs.io/assetpack/) plugin as the `assetpack` submodule, so conversion can run as part of your asset pipeline. It uses Node.js packages only; no editor or CLI is required.

> It replaces `@drincs/assetpack-plugin-aseprite`, which will be deprecated: change the import to `aseprite-converter/assetpack`.

## Installation

```bash
npm install -D aseprite-converter
# or
bun add -d aseprite-converter
```

`@assetpack/core` is an optional peer dependency: install it only if you use the `assetpack` submodule.

## Supported conversions

| Input                                                | Output                                        |
| ---------------------------------------------------- | --------------------------------------------- |
| `hero.ase` / `hero.aseprite` (Aseprite, LibreSprite) | `hero.png` + `hero.json` (PixiJS spritesheet) |
| `hero.pxo` (Pixelorama 1.0 and later)                | `hero.png` + `hero.json` (PixiJS spritesheet) |

## API

Everything runs in Node.

```ts
import { convertFile, toSpritesheet } from "aseprite-converter";
```

| Function                                                                        | What it does                                                                                                                                              |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toSpritesheet(bytes, filename, { layerPrefix?, maxTextureSize?, name? })`      | Converts the bytes of a file; `filename` picks the format (`.pxo` is Pixelorama) and is used in messages. Returns `{ png, json, warnings, name }`.        |
| `convertFile(path, { outDir?, indent?, layerPrefix?, maxTextureSize?, name? })` | Writes `<name>.png` and `<name>.json` into `outDir` (default: the input's folder; `indent` defaults to `2`) and returns the written paths and `warnings`. |

Anything that cannot be converted exactly is listed in `warnings`. Types: `ConvertOptions`, `ConvertFileOptions`, `ConvertFileResult`, `Conversion`.

```ts
await convertFile("raw/hero.ase", { outDir: "public" }); // hero.png + hero.json
const { png, json, warnings } = await toSpritesheet(bytes, "hero.aseprite"); // data already in memory
```

## AssetPack plugin

`aseprite(options)` from `aseprite-converter/assetpack` is an AssetPack pipe. It converts every `.ase`, `.aseprite` and `.pxo` file it finds into `<name>.png` and `<name>.json`, and leaves all other files untouched. Put the pipe before `pixiPipes()`.

```ts
// assetpack.config.js
import { pixiPipes } from "@assetpack/core/pixi";
import { aseprite } from "aseprite-converter/assetpack";

export default {
    entry: "public/assets",
    output: "public/assets-build",
    cache: true,
    cacheLocation: ".assetpack",
    pipes: [
        aseprite(),
        ...pixiPipes({ manifest: { createShortcuts: true, trimExtensions: true } }),
    ],
};
```

| Option           | Default | Meaning                                                                                                                                                                                                                           |
| ---------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layerPrefix`    | none    | Include only raster layers whose names start with this value. Parent group visibility and opacity still apply.                                                                                                                    |
| `maxTextureSize` | `4096`  | Maximum texture width. Frames are placed left to right and wrap to a new row when the next frame would go past this width. The build warns when the texture is still larger, for example when one frame is wider than this value. |

Types: `AsepritePluginOptions`.

### Using it with skeleton-converter

The best way to use both is `skeleton({ sources: ["dragonbones", "spriter"] })` next to `aseprite()`. Both pipes accept `.ase` and `.aseprite` and write a `<name>.json`, so with the default `sources` of `skeleton()` the pipe that comes first takes the file and the outputs collide. Restricting `sources` gives each pipe its own files.

```ts
pipes: [skeleton({ sources: ["dragonbones", "spriter"] }), aseprite(), ...pixiPipes()],
```

### Manifest, cache and output

Manifest aliases come from the source file name. AssetPack's `trimExtensions` removes `.ase` and `.pxo` (`walk.ase` → `walk`) but not `.aseprite`, because it skips extensions longer than six characters: a `walk.aseprite` file is only reachable as `walk.aseprite`. Save files with the `.ase` extension (same format) to get aliases without the extension.

AssetPack caches source content hashes and reuses unchanged conversions across builds. Keep the `.assetpack` directory between runs, including in CI, to retain that cache. A source content change, a change to plugin options, or a plugin upgrade invalidates the relevant cache. Setting `cache: false` forces conversion again.

Each source file produces a PNG texture and a PixiJS spritesheet JSON with frame rectangles, frame durations, and named animations from Aseprite tags. The JSON also retains JSON-safe Aseprite data under `meta.aseprite` (document header, layers, tags including playback/repeat settings, slices, palette, color profile, and durations). This data is available to game code after loading the spritesheet. Tags with finite repeats preserve the repeat count as metadata; PixiJS animation definitions themselves do not enforce per-tag repeat counts.

Frames are named after the source file and the frame index (`walk_0`, `walk_1`, ...). PixiJS caches every spritesheet texture globally by frame name, so this keeps the frames of different files from overwriting each other. AssetPack tags in the file name are removed (`walk{m}.aseprite` still gives `walk_0`).

A file without tags gets one animation with every frame, named after the source file (for example `walk.aseprite` exposes `animations.walk`), so it can be played without listing frame names. When a file has two tags with the same name, only the first becomes an animation and the build prints a warning.

Options can also be set for single files through AssetPack's `assetSettings`:

```ts
assetSettings: [{ files: ["**/hero.aseprite"], settings: { aseprite: { layerPrefix: "hero" } } }],
```

With `pixiPipes()`, the manifest entry of each source file points only to the spritesheet JSON files (one per compressed format, such as `.png.json` and `.webp.json`), like AssetPack's own texture packer output. Loading the alias gives a PixiJS `Spritesheet`, never the bare PNG strip.

The default output names replace the source extension, for example `walk.aseprite` becomes `walk.png` and `walk.json`. Use the generated JSON with PixiJS `Spritesheet` / `AnimatedSprite`; this package adds no runtime sprite component.

PixiJS resolves the named tag to textures, while each frame keeps its Aseprite duration in the `duration` field of its frame entry. Pass them to `AnimatedSprite` as timed frame objects when you need Aseprite timing:

```ts
const names = sheet.data.animations.walk;
const animation = new AnimatedSprite({
    textures: names.map((name) => ({
        texture: sheet.textures[name],
        time: sheet.data.frames[name].duration,
    })),
});
```

## Pixelorama projects

[Pixelorama](https://pixelorama.org/) 1.0 and later saves projects as `.pxo` files. The plugin reads them with the same pipe and options as Aseprite files and produces the same spritesheet:

- Tags become animations (Pixelorama tags always play forward).
- Frame durations are converted to milliseconds from the project's FPS and each frame's relative duration.
- Pixel layers and groups are composited with layer visibility and opacity, cel opacity and cel offsets. Groups in "pass through" mode draw their children directly; groups in normal mode are composited first and then drawn with the group opacity. Audio layers are ignored.
- Project data (Pixelorama version, FPS, layers, tags, frame durations and user data) is stored under `meta.pixelorama`.

Some Pixelorama features are rendered by the editor on the GPU and cannot be reproduced at build time: layer effects, clipping masks, animated layer opacity, blend modes other than normal, cel z-index, tilemap layers and 3D layers. For projects that use them, save the project with **Include blended images** enabled in Pixelorama's save dialog: the project then contains every frame already composited, and the plugin uses those images directly. Without them, a visible layer that uses one of these features fails the build with a descriptive error. `layerPrefix` always renders the layers, so it cannot be combined with the pre-composited frames.

Projects saved with Pixelorama 0.x (before the `.pxo` format became a ZIP archive) are not supported.

## Current limits

- Aseprite: only 32-bit RGBA documents, normal blend mode, and regular pixel layers are rendered. Other color depths, blend modes, tilemaps, and non-zero cel z-index values fail with a descriptive error rather than rendering incorrectly.
- Aseprite groups and layer/cel visibility and opacity are applied during compositing, following the header flags that mark layer and group opacity as valid. Linked cels are supported. Reference layers are skipped, as in Aseprite's own export.
- Color profile information is preserved as metadata, but the pixel output is not color-managed.
- Frames are not trimmed or packed: every frame takes the full canvas size, and the texture must fit Sharp's 16383-pixel maximum dimension.
- Palette, slices, tags, and other parsed metadata are preserved, but user-data chunks and every editor-specific feature are not currently interpreted.
