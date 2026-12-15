import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { convertFile, toSpritesheet } from "../src";
import { makeAsepriteFixture } from "./fixtures/aseprite-file";

test("toSpritesheet converts bytes without AssetPack", async () => {
    const { png, json, name } = await toSpritesheet(makeAsepriteFixture(), "walk{m}.aseprite");
    expect(name).toBe("walk");
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(Object.keys(json.frames as object)[0]).toBe("walk_0");
});

test("convertFile writes the PNG and the JSON", async () => {
    const dir = await mkdtemp(join(tmpdir(), "aseprite-convert-"));
    const input = join(dir, "hero.ase");
    await import("node:fs/promises").then((fs) => fs.writeFile(input, makeAsepriteFixture()));
    const result = await convertFile(input, { outDir: join(dir, "out") });
    expect(JSON.parse(await readFile(result.json, "utf8")).meta.image).toBe("hero.png");
    expect((await readFile(result.png)).length).toBeGreaterThan(0);
});
