import { writeFile, mkdir, readFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import { decodeAseprite } from "./aseprite";
import { decodePixelorama } from "./pixelorama";
import { createSpritesheet } from "./spritesheet";

export interface ConvertOptions {
    /** Include only pixel layers whose names begin with this value. */
    layerPrefix?: string;
    /**
     * Maximum width of the generated texture. Frames are laid out left to right and wrap to a new
     * row when the next frame would exceed this width.
     * @default 4096
     */
    maxTextureSize?: number;
    /** Base name of the output files and prefix of the frame names. @default the file name without extension */
    name?: string;
}

export interface Conversion {
    /** The texture. */
    png: Buffer;
    /** The PixiJS spritesheet JSON. */
    json: Record<string, unknown>;
    /** Things that could not be converted exactly. */
    warnings: string[];
    /** Name of the written files without extension. */
    name: string;
}

/** Source file extensions the converter reads. */
export const SOURCE_EXTENSION = /\.(aseprite|ase|pxo)$/i;

/** Removes AssetPack tags (`{m}`) from a name. */
export function stripName(name: string): string {
    return name.replace(/\{[^}]*\}/g, "");
}

/**
 * Converts the bytes of an Aseprite/LibreSprite (`.ase`, `.aseprite`) or Pixelorama (`.pxo`) file
 * into a PNG texture and a PixiJS spritesheet JSON.
 * @param bytes File content.
 * @param filename File name, used to pick the format (`.pxo` is Pixelorama) and in messages.
 */
export async function toSpritesheet(
    bytes: Buffer | Uint8Array,
    filename: string,
    options: ConvertOptions = {},
): Promise<Conversion> {
    const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
    const decodeOptions = { layerPrefix: options.layerPrefix };
    const document =
        extname(filename).toLowerCase() === ".pxo"
            ? decodePixelorama(buffer, filename, decodeOptions)
            : decodeAseprite(buffer, filename, decodeOptions);
    const name = options.name ?? stripName(basename(filename).replace(SOURCE_EXTENSION, ""));
    const { png, json, warnings } = await createSpritesheet(document, {
        name,
        imageName: `${name}.png`,
        filename,
        maxTextureSize: options.maxTextureSize ?? 4096,
    });
    return { png, json, warnings, name };
}

export interface ConvertFileOptions extends ConvertOptions {
    /** Folder the files are written to. @default the input's folder */
    outDir?: string;
    /** Spaces used to indent the written JSON. @default 2 */
    indent?: number;
}

export interface ConvertFileResult {
    /** Written paths. */
    json: string;
    png: string;
    warnings: string[];
}

/** Reads a file, converts it and writes `<name>.png` and `<name>.json` into `outDir`. */
export async function convertFile(
    path: string,
    options: ConvertFileOptions = {},
): Promise<ConvertFileResult> {
    const input = resolve(path);
    const { png, json, warnings, name } = await toSpritesheet(
        await readFile(input),
        input,
        options,
    );
    const outDir = resolve(options.outDir ?? dirname(input));
    await mkdir(outDir, { recursive: true });
    const jsonPath = join(outDir, `${name}.json`);
    const pngPath = join(outDir, `${name}.png`);
    await writeFile(pngPath, png);
    await writeFile(jsonPath, JSON.stringify(json, null, options.indent ?? 2));
    return { json: jsonPath, png: pngPath, warnings };
}
