# Developing Aseprite Converter

This repository converts Aseprite and LibreSprite source files into PixiJS spritesheets through
PixiJS AssetPack. It has no Pixi'VN runtime component. Keep changes focused on build-time asset
conversion and export public APIs from `src/index.ts` (Node API, no AssetPack dependency) and
`src/assetpack/index.ts` (the AssetPack pipe, published as `aseprite-converter/assetpack`).

## Tests

Use Vitest for conversion behavior that can be observed without a browser. Tests belong in `tests/`
and should cover generated PNG pixels, spritesheet JSON, and preserved Aseprite metadata. Prefer
small synthetic fixtures; use a real Aseprite/LibreSprite file when a parser behavior cannot be
represented by a synthetic fixture. Run the suite with:

```bash
bun run test
```

The project also provides `bun run build`, `bun run lint`, and `bun run check` for build and code
quality checks. Keep tests focused on the library behavior rather than the example application.
