import { type AssetPipe, BuildReporter, createNewAssetAt, stripTags } from "@assetpack/core";
import { version } from "../../package.json";
import { type ConvertOptions, SOURCE_EXTENSION, toSpritesheet } from "../convert";

export interface AsepritePluginOptions
    extends Pick<ConvertOptions, "layerPrefix" | "maxTextureSize"> {}

/**
 * Converts Aseprite/LibreSprite (`.ase`, `.aseprite`) and Pixelorama (`.pxo`) files into a PNG
 * texture and a PixiJS spritesheet JSON while AssetPack builds the project.
 * @example
 * ```ts
 * import { aseprite } from "aseprite-converter/assetpack";
 * export default { entry: "./raw", output: "./public", pipes: [aseprite(), ...pixiPipes()] };
 * ```
 */
export function aseprite(options: AsepritePluginOptions = {}): AssetPipe {
    return {
        name: "aseprite",
        // AssetPack hashes defaultOptions into its cache name, so including the plugin version
        // makes a plugin upgrade convert the files again instead of reusing old output.
        defaultOptions: { maxTextureSize: 4096, ...options, pluginVersion: version },
        test(asset) {
            return !asset.isFolder && SOURCE_EXTENSION.test(asset.filename);
        },
        async transform(asset, pipeOptions: AsepritePluginOptions, pipeSystem) {
            const baseName = asset.filename.replace(SOURCE_EXTENSION, "");
            const { png, json, warnings } = await toSpritesheet(asset.buffer, asset.filename, {
                layerPrefix: pipeOptions.layerPrefix,
                maxTextureSize: pipeOptions.maxTextureSize,
                name: stripTags(baseName),
                // keeps AssetPack tags in the output file names, as before
            });
            for (const warning of warnings) BuildReporter.warn(`[aseprite] ${warning}`);
            // the texture is referenced by its name in the JSON, which must match the written file
            (json.meta as { image: string }).image = `${baseName}.png`;

            const imageAsset = createNewAssetAt(asset, `${baseName}.png`, pipeSystem.outputPath);
            imageAsset.buffer = png;
            imageAsset.metaData.nomip = true;
            // The texture is only consumed through the spritesheet JSON, so keep it (and its
            // compressed variants) out of the manifest entry, as AssetPack's texturePacker does.
            imageAsset.metaData.mIgnore = true;

            const jsonAsset = createNewAssetAt(asset, `${baseName}.json`, pipeSystem.outputPath);
            jsonAsset.buffer = Buffer.from(JSON.stringify(json, null, 2));
            jsonAsset.metaData.tps = true;
            return [imageAsset, jsonAsset];
        },
    };
}
