// Where the generator scripts find Path of Building's source: POB_PATH (or
// POB_FORK_PATH) pointing at a checkout's src/, else this suite's PathOfBuilding
// submodule. Replaces upstream's resolvePoBLayout(), which searches for an
// installed PoB (macOS app layouts included); the suite always has a checkout.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export function resolvePoBLayout(explicitSrc) {
  const src = path.resolve(explicitSrc || path.join(here, "..", "..", "PathOfBuilding", "src"));
  const base = src.replace(/[\\/]src$/, "");
  const runtime = path.join(base, "runtime");
  const runtimeLua = path.join(runtime, "lua");
  const ext = process.platform === "win32" ? "dll" : "so";
  const luaRocks = path.join(os.homedir(), ".luarocks", "lib", "lua", "5.1");
  if (!fs.existsSync(path.join(src, "Classes", "Item.lua"))) {
    throw new Error(`No Path of Building source at ${src} (expected Classes/Item.lua). Set POB_PATH to a checkout's src/.`);
  }
  return {
    kind: "checkout",
    src,
    luaPath: [path.join(runtimeLua, "?.lua"), path.join(runtimeLua, "?", "init.lua")],
    luaCPath: [path.join(runtime, `?.${ext}`), path.join(luaRocks, `?.${ext}`)],
  };
}
