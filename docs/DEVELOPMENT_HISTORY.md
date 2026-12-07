# Development History

This document captures the major engineering decisions, bugs discovered, and solutions implemented during the development of pob-mcp. It's intended to give future contributors context on *why* things work the way they do.

---

## Origin (ianderse/pob-mcp fork)

Started as a fork of `ianderse/pob-mcp`. The original had a working skeleton but significant issues:
- The Lua bridge would freeze on timeout — the process died but its buffered response data would be consumed by the next request, causing silent wrong answers
- Write-back to PoB was broken
- Several handlers were missing or returning wrong field names
- No TCP/live-GUI mode

---

## Phase 1 — Bridge Stabilization

### Ghost response bug
On timeout, the old code killed the LuaJIT process but left its stdout buffer intact. The next request would read stale data from the dead process as if it were a valid response. Fixed by clearing the buffer and setting a `killed` flag on timeout, forcing a fresh process spawn.

### Missing tree version 3.28 (Mirage)
Builds saved in PoB 3.28 have `treeVersion="3_28"` which wasn't in the fork's `treeVersionList`. PoB's `Init()` returned early, leaving `self.savers` nil and crashing `export_build_xml`. Fixed by adding 3.28 to `GameVersions.lua` and copying tree data.

### `mainEnv` nil crash in `Build:Save()`
The `calcsTab.mainEnv` chain could be nil if a build hadn't been calculated yet. Added a nil guard for `mainSkillFlags` and ensured `BuildOutput()` runs before `SaveDB()`.

### Timeless Jewel crash
`DataLegionLookUpTableHelper.lua` had an `assert()` that fired when Timeless Jewel data was unavailable in headless mode. Changed to a soft return `{}` so the spec loads without jewel effects.

### `PassiveSpec:Load` throwing for all specs
One bad spec in the spec list would abort loading all specs. Wrapped `PassiveSpec:Load` in `pcall` in `TreeTab.lua`.

### Wrong field names
`list_item_sets` was using `itemSetList` — the actual fields are `itemSets` + `itemSetOrderList`. Found by reading the PoB source.

---

## Phase 2 — Upstream PR Merges

Evaluated and merged several PRs from `ianderse/pob-mcp`:
- **PR #8** — `lua_list_characters` / `lua_import_character` (live character import via PoE API)
- **PR #9, #10** — Various build handler improvements
- **PR #11** — `find_best_anointment` handler
- **PR #12** — `POE_SESSION_ID` support in trade client

---

## Phase 3 — TCP Mode (Live PoB GUI Connection)

### Architecture
Instead of spawning headless LuaJIT, connect to a running PoB GUI via a persistent TCP socket. The GUI runs the API server in its frame loop via `onFrameFuncs`. Both Claude and the user can work on the same build simultaneously.

### LuaSocket entry point mismatch
PoB ships `socket.dll` with entry point `luaopen_socket_core` (not `luaopen_socket`). `require('socket')` fails with "specified procedure could not be found." Fixed by falling back to `package.loadlib('./socket.dll', 'luaopen_socket_core')` and adding a `socket.bind()` shim since `socket.core` lacks the convenience wrapper.

### Main.lua patch placement
The TCP server initialization must be INSIDE `main:Init()` so `self.onFrameFuncs` is in scope. First version inserted AFTER the closing `end`, breaking the frame hook. Fixed regex to insert BEFORE the bare `end`: `($tcpBlock + 'end$1$2')`.

### `apiBase` path bug
`GetScriptPath()` is not defined in standard GUI mode (only headless). The fallback was `''`, making `dofile('' .. '/API/Handlers.lua')` into `/API/Handlers.lua` (absolute Unix path). Changed fallback to `'.'`.

### PoB integrity check
PoB's updater compares every file against a remote SHA1 manifest. Our `Modules/Main.lua` patch always fails this check and the console shows "integrity check failed, it will be replaced." This is expected and harmless — the TCP server is already running in memory. `LaunchPoBWithAPI.bat` re-patches on every launch, so PoB updates self-heal.

### Background frame rate — WM_TIMER vs WM_NULL
SimpleGraphic calls `GetMessageW` (blocking) when PoB loses focus, freezing the frame loop and the TCP pump. We tried `SetTimer` (WM_TIMER) first — it fires but is a low-priority synthesized message that does NOT trigger SimpleGraphic's render path. `PostMessageA(WM_NULL)` does, because it posts a real message to the queue. Solution: `LaunchSubScript` background thread posts WM_NULL every 16ms.

### Keepalive shutdown hang
The keepalive subscript ran an infinite `while true` loop. PoB waits for subscripts before exiting, so it would hang forever after the user closed PoB. Fixed with a three-part approach:
1. **Sentinel file** (`pob-api.run`) created on init, deleted by `M.stop()`
2. **`main.Shutdown` hook** — `M.init()` wraps `main.Shutdown` so `M.stop()` fires at the start of shutdown, deleting the sentinel within 16ms
3. **`RegisterSubScript`** — the subscript ID is registered via `launch:RegisterSubScript` so `OnSubFinished` doesn't crash when the subscript exits cleanly
4. **PostMessageA == 0 fallback** — detects window destruction for hard kills

### VSCode MCP config location
Claude Code's VSCode extension reads MCP servers from a **workspace-level `.mcp.json`** (not `~/.claude/mcp.json` which is for the CLI). Creating `.mcp.json` in the project root made the tools appear in the IDE.

### Auto-reconnect
When the TCP connection is lost, the MCP server retries every 2 s for up to `POB_RECONNECT_TIMEOUT_MS` (default 5 minutes). Transient errors (ECONNREFUSED, banner timeout) trigger retries; protocol errors fail immediately.

### Lua scoping bugs (repeated pattern)
Several bugs were caused by defining helper functions (`diag`, `client_count`, etc.) AFTER the public API functions that need them. In Lua, a local is only visible to code defined AFTER it in the same block. Moving helpers above `M.init()` fixed all of these.

---

## Phase 4 — Robustness & Polish

### ConPrintf console logging
All TCP API events now show in PoB's in-game console (`~` key): connect, disconnect, `>> action`, `<< action ok`, `!! action failed`. Makes it immediately visible what Claude is doing to the build.

### Any-node tree routing
The existing `find_path_to_node` seeds its BFS from all currently allocated nodes. Added `from_node_id` parameter: when provided, seeds from a single specific node instead, enabling arbitrary node-to-node routing without a build context. Output includes a type breakdown (X keystone, Y notable, Z travel).

---

## Phase 5 — Passive Tree Simulation (`get_passive_upgrades`, `suggest_masteries`)

Both tools evaluated candidates but always returned 0 results. Three independent root causes, each one hiding the next.

### Root cause 1: `calcFullDPS` runs unconditionally when passive tree tab is open

`calcs.getMiscCalculator` returns a cached `calcFunc` closure. When called, the closure checks:

```lua
if (useFullDPS ~= false or build.viewMode == "TREE") and usedFullDPS then
    calcs.calcFullDPS(...)  -- expensive: 30+ seconds for a complex build
end
```

The second branch fires whenever the user has the passive tree tab visible, regardless of `useFullDPS`. This made every `calcWith` call time out (10 s limit) when PoB was sitting on its default tab.

**Fix:** Temporarily set `build.viewMode = "CALCULATOR"` before calling `calcFunc(override, false)` and restore it after. The closure reads `build.viewMode` dynamically at call time (Lua upvalue captures the table reference, not a snapshot), so the bypass works. Passing `false` as `useFullDPS` also satisfies the `useFullDPS ~= false` half.

**Key insight:** `calcs.getMiscCalculator` runs `calcs.initEnv + calcs.perform + calcFullDPS` once to build the base, then caches a closure. `GetMiscCalculator()` (the CalcsTab method) just `unpack(self.miscCalculator)` — no rebuild. Each `calcFunc(override, false)` call with our bypass is ~0.1–1 s.

### Root cause 2: `pcall(write_line, ...)` in TcpServer.lua silently swallows JSON failures

TcpServer.lua sends responses with:

```lua
local ok3, res = pcall(handler, params)
if not ok3 then
    pcall(write_line, c.sock, { ok = false, error = ... })
else
    ConPrintf('[PoB API] << %s ok', action)
    pcall(write_line, c.sock, res)  -- ← error here is silently swallowed
end
```

`handlers.calc_with` was returning `{ ok = true, output = env.player.output }` — the raw output table from `calcs.perform`. That table contains Lua function values and userdata that dkjson cannot serialize. `json.encode` threw, `pcall` caught it, nothing was sent. TypeScript waited 10 s, timed out, killed the socket. All subsequent `calcWith` calls in the same tool invocation immediately failed on `isAlive()` check. Result: "showing top 0."

The silent `[PoB API] << calc_with ok` console message with no corresponding TypeScript response was the tell.

**Fix:** Extract only the JSON-safe scalar fields in the handler before returning:

```lua
local slim = { CombinedDPS = out.CombinedDPS, TotalDPS = out.TotalDPS, Life = out.Life, TotalEHP = out.TotalEHP, EnergyShield = out.EnergyShield }
if type(out.Minion) == 'table' then slim.Minion = { CombinedDPS = out.Minion.CombinedDPS, TotalDPS = out.Minion.TotalDPS } end
return { ok = true, output = slim }
```

**Lesson:** Any handler that returns a large PoB internal table is silently broken. Always extract scalars.

### Root cause 3: `get_mastery_options` used wrong field names

In PassiveTree.lua, mastery effect objects look like this after processing:

```lua
-- in tree.masteryEffects[effectId]:  { id = effectId, sd = processedStats }
-- on node.masteryEffects[i]:  { effect = effectId, stats = processedStats }
```

The `M.get_mastery_options` implementation used `effect.id` (nil) and `effect.sd` (nil), so every `effectId` came back as nil and every stat array was empty. The mastery node flag check was also wrong: `node.isMastery` vs the correct `node.m or node.isMastery`.

**Fix:** Use `effect.effect` for the ID, `effect.stats` for the stat text, and `(node.m or node.isMastery)` for the type check.

### Root cause 4: `calcs.initEnv` ignores `override.masteryEffects`

For mastery simulation, we tried passing `override = { masteryEffects = {[nodeId] = effectId} }` to `calcFunc`. Looking at `CalcSetup.lua`, `calcs.initEnv` handles `override.addNodes`, `override.removeNodes`, `override.spec`, `override.conditions`, and item replacement overrides — but has no code path for `masteryEffects`. The override was silently ignored; every mastery option simulated to the same DPS as the base.

**How mastery mods actually flow:** During `PassiveSpec:ImportFromNodeList`, each allocated mastery node has `node.sd = effect.sd` set from `masterySelections[nodeId]`, and `ProcessStats(node)` rebuilds `node.modList`. `calcs.initEnv` then reads `allocNodes[id].modList` when building the player's mod database.

**Fix:** For each mastery node in the override, save `node.sd` and `node.modList`, set `node.sd = effect.sd`, call `tree:ProcessStats(node)` to rebuild `modList`, call `calcFunc({}, false)`, then restore both fields. The `calcFunc({}, false)` with no override reads `allocNodes` directly, picking up the patched `modList`.

**Note:** JSON round-trips object keys as strings; mastery node IDs must be coerced back to numbers with `tonumber(k)` before looking up `allocNodes[nodeId]` or `tree.masteryEffects[effectId]`.

---

## Phase 6 — Reliability, Update Safety, and poe-mcp-server Gap Fill

### TCP timeout diagnostics

When the final TCP reconnect attempt fails, `luaClientManager.ts` now runs a Windows-specific diagnostic before throwing. It checks `tasklist` for `PathOfBuilding.exe` and tests for the keepalive sentinel file (`%APPDATA%\Path of Building Community\pob-api.run`). The error message is tailored to three cases:

- **PoB not running** → launch via `LaunchPoBWithAPI.bat`
- **PoB running, no sentinel** → launched without the batch file; TCP API not active
- **PoB running, sentinel present** → keepalive stalled; bring window to foreground

### Keepalive install reliability

`LaunchPoBWithAPI.bat` previously only checked for the `[pob-mcp TCP API patch]` marker in `Modules\Main.lua`. Added a second check for `API\TcpServer.lua` — the API Lua files can be absent on a fresh machine even if Main.lua looks patched. Either missing condition triggers the installer. Install failures now `pause` the terminal so the user sees the error instead of silently launching without TCP.

### PoB Update button suppression

PoB's updater hash-checks every file and flags our `Modules\Main.lua` patch as modified, showing an "Update Ready" button. Clicking it mid-session replaces Main.lua and breaks the MCP connection.

Three-layer defence:
1. **`M.init()` banner** — `TcpServer.lua` prints a clearly delimited warning in PoB's console (`~` key) on every TCP server startup explaining not to click Update and how to update safely.
2. **Frame-pump detection** — `M._pump_inner()` watches `launch.updateAvailable` and prints a louder per-occurrence warning the moment PoB detects a pending update.
3. **Button hidden** — In the Main.lua patch block (both `InstallTcpApi.ps1` and `src/Modules/Main.lua`), after `TcpServer.init()` succeeds, `self.controls.applyUpdate.shown` is overridden to `function() return false end`. The button never renders while the TCP API is active. The update is still downloaded; the user can apply it by launching without the batch file.

`lua_start`'s success message also includes the update warning so Claude surfaces it in chat on every connect.

### Console open on startup

Investigated whether the PoB console could be opened programmatically on TCP server start so users automatically see the warnings. The console toggle (`~` key) is handled entirely inside the SimpleGraphic C++ runtime — `ConPrintf`, `ConClear`, `ConExecute`, and `ConPrintTable` are the only Lua-exposed console functions, and none of them control visibility. No clean solution; the user must press `~` manually.

### poe-mcp-server gap fill

The server previously depended on `poe_lib.py`, `stash_cache.py`, and `rare_scorer.py` from a sibling `buildstuff/poe_monitor/` directory that was never part of the repo (user-specific hardcoded paths). All three are now implemented in the repo:

**`poe_lib.py`** — `PoeApi` wraps the four PoE character-window endpoints (`get-items`, `get-passive-skills`, `get-stash-items` list, `get-stash-items` tab) with POESESSID cookie auth and a 1.5 s inter-request rate limit. `load_config()` reads from `POE_SESSION_ID` / `POE_ACCOUNT_NAME` env vars first, with `config.json` fallback. Account discriminator (`#1234`) is stripped before API calls. `build_pob_xml` and `PobAnalyzer` are stubs pointing to pob-mcp.

**`stash_cache.py`** — `StashCache` writes JSON to `~/.cache/poe-mcp-server/{league}/` with 300-second TTL. Implements `get_tab`, `get_tab_by_name`, `get_tab_list`, `get_tabs`, `cache_age`, and the module-level `_cache_path`/`_tab_list_path` functions `poe_stash.py` imports directly.

**`rare_scorer.py`** — Regex-based mod triage against PoE API mod text strings. ~25 weighted rules covering life, resistances, crit multiplier/chance, attack/cast speed, physical and elemental damage, movement speed, leech, and open affixes. Returns `ScoreResult` with `total_score`, `good_mod_count`, `junk_count`, per-mod `breakdown`, and `should_trade_check` flag. `price_estimate` is always 0 — the score is a relative triage signal, not a chaos value. Also handles in-game clipboard text via `score_item_text`.

Import paths in `poe_stash.py`, `poe_char.py`, `poe_pricer.py`, and `poe_all.py` updated to add the server's own directory to `sys.path` instead of the hardcoded `buildstuff` path. Fixed an undefined `POE_DIR` variable in `poe_char.py` (now `~/.cache/poe-mcp-server/price_history.db`).

**RePoE** was evaluated as a data source for mod tier classification (roll ranges, mod weights). It is not on PyPI and must be installed from GitHub along with brather1ng's PyPoE fork. The JSON data files are not bundled — they must be extracted from the user's local PoE GGPK by the user (GGG copyright). For the current triage scorer the extraction is not needed; added to `requirements.txt` for future use.

---

## Phase 7 — Loadouts, Skill Sets, and Config Sets

### The loadout model: a derived view, not stored data

There is no loadout object anywhere in PoB. `buildMode:SyncLoadouts()` (`src/Modules/Build.lua`, ~line 771) rebuilds the dropdown from four independent families — `treeTab.specList`, `itemsTab.itemSets` + `itemSetOrderList`, `skillsTab.skillSets` + `skillSetOrderList`, `configTab.configSets` + `configSetOrderList` — and offers a loadout for every tree spec title that also exists in the other three. Details that matter for any tool touching this:

- A family with **exactly one** set is a wildcard (`oneItem or itemList[tree]`), so a build with one item set shows every tree spec as a live loadout.
- Titles containing `{id1,id2}` are **link identifiers**, not names: they match by shared id instead of by title, and the loadout is displayed as `name {id}`. Sets with a link identifier are excluded from plain title matching.
- The switch itself is just four `SetActive*` calls in the GUI's dropdown handler (`SetActiveSpec` → `SetActiveItemSet` → `SetActiveSkillSet` → `SetActiveConfigSet`), and each one calls `SyncLoadouts()` again.
- Jewels belong to the spec (`<Tree><Spec><Sockets>`), so `SetActiveSpec` also re-sockets jewels per spec. A spec with an empty `<Sockets/>` (like the live-character spec in this build) carries no jewels at all.

`list_loadouts` / `select_loadout` (plus `list_skill_sets` / `select_skill_set`, `list_config_sets` / `select_config_set`) implement exactly this derivation in `src/API/BuildOps.lua`, and report per family with a `complete` flag rather than assuming all four matched.

### Stale `active` flags in the selection result

First version computed the per-family report before switching, so `select_loadout("ME")` returned `{"treeSpec": {"id": 2, "active": false}, ...}` for the sets it had just activated — the switch worked but the report contradicted it. Fix: rebuild the flags after `get_main_output()` (the freshly computed `result.active` block was already correct, which is what exposed the inconsistency). Any new `select_*` action that returns a report must derive it **after** the mutation.

### Matching must not be "forgiving"

`select_loadout` resolves strictly like the GUI: exact title (case-insensitive) for plain titles, shared identifier for link titles, wildcard only for single-set families. A looser rule (substring, prefix, or falling back to a plain-title set for a linked tree) would let two different loadouts cross-match and reintroduce the mixed-state bug the tool exists to prevent.

Follow-up review fixes:

- **Set-to-set matching is exact and case-sensitive**, as in `SyncLoadouts`; only the user's input to `select_loadout` is compared case-insensitively, and against the loadout rows rather than the raw sets. Selecting a linked loadout by its plain name ("Mapping" for `Mapping {1}`) previously dropped the link and switched only the tree.
- **One row per link id**: a tree titled `Name {1,2}` yields `Name {1}` and `Name {2}`, like the GUI. A bare name matching several rows is reported as ambiguous.
- **Incomplete loadouts are refused** unless `allowPartial` is passed, and the error names the missing families. Nothing is switched on refusal.
- **Colour codes** (`^4`, `^xRRGGBB`) are stripped from titles in every set listing and from the user's input.
- **`select_spec` calls `SetActiveSpec`**: assigning `activeSpec`/`build.spec` directly kept the previous spec's jewels socketed.
- Tests: `PathOfBuilding/src/API/tests/loadouts_test.lua` (stub build, run with `luajit` from the PoB root) and `tests/unit/loadoutHandlers.test.ts`.

### Loadout creation, trade links, comparisons, eldritch pool (2026-11-19, adopted from a community fork)

Adopted with review fixes:

- **`create_loadout` / `copy_loadout`** (Lua `create_skill_set`, `create_config_set`, `create_loadout`). Fixes: a family with a single set is PoB's wildcard (`SyncLoadouts` treats it as belonging to every loadout), so it is now shared and reported in `shared` — creating a second set there left every existing loadout incomplete. The Lua result now carries `created` (the handlers previously always reported "existing sets reused"). Config-set copies are deep, so custom-mod entries are not shared between sets. An unknown `copyFrom` id is an error instead of a silent empty set.
- **`create_spec` with `copyFrom`** (pre-existing, found by the live test of `copy_loadout`): the copy skipped `BuildClusterJewelGraphs()`, which `TreeTab:ConvertToVersion` calls after `RestoreUndoState`. Cluster-subgraph nodes and nodes reached through them are only queued by `ImportFromNodeList`, so the copy lost them — on the test build two jewel sockets and five cluster nodes, FullDPS 155.5M → 86.5M. With the call the copy reproduces the source exactly.
- **`get_pob_warnings`** (Lua `get_warnings`). Fix: the original called a nonexistent `calcsTab:BuildWarnings()` and so returned the previous frame's lines; it now calls `buildMode:RefreshStatList()`, which is what clears and refills `controls.warnings.lines`.
- **`compare_items`**. Fix: restoring re-added the original's text as a new item and left every candidate in the item list; a slot that started empty kept the last candidate equipped. New Lua action `restore_item_slot` re-selects the original by id (0 = empty) and deletes the candidates; an older PoB API falls back to the previous behaviour and says so. Tests: `tests/unit/itemCompareHandler.test.ts`.
- **`generate_trade_url(s)` / `decode_trade_url`** build links offline (default); `use_api: true` makes one trade API request per link. A doc comment claimed the API was the default and that local links no longer load; both were wrong and are corrected. `search_trade_listings` and `use_api: true` fall under the suite's trade-API consent rule.
- **`compare_gem_quality`**, **`search_eldritch_implicits`** (runtime read of PoB's `Data/ModEldritch.lua`; nothing redistributed), `Verify-PoBRuntime.ps1`: adopted as written.

### Character import: Wickerman items, Full DPS flags, poe.ninja links (2026-11-25, from community-fork reports)

- **Re-imports deleted Wickerman (3.30 Viscera) items.** `lua_import_character` uses the legacy `character-window/get-items` endpoint; PoB's clear pass deletes every equipped item, and its import only re-creates Viscera from `charData.wickerman` (the OAuth shape) or items with a `Viscera*` inventoryId. A community fork reported the legacy response carries none, so every re-import silently removed Head/Body/Arm/Leg. Lua `import_items_skills` now detaches the equipped Viscera before the clear pass when the response has no Viscera at all, and reattaches them (even if the import throws) into slots the import left empty. The result carries `keptWickerman`; the import report lists them. It also passes `guardian` and `wickerman` arrays through when present, as PoB's own `DownloadItems` does. Verified live 2026-11-25 on PoB 2.69.0: two Viscera equipped in a scratch build survived a real character import (the legacy response carried none). Still untested: a character that has Viscera equipped in game, to see whether the legacy endpoint ever sends them. Tests: `PathOfBuilding/src/API/tests/import_wickerman_test.lua`.
- **Full DPS flag warning.** PoB re-applies "include in Full DPS" only to groups whose gems still match, so a group changed in game comes back unflagged and FullDPS drops (reported as ~660k → ~150k). The import report now lists flagged groups with no flagged counterpart afterwards (matched on the active skill) and the FullDPS change. Tests: `tests/unit/lostFullDpsGroups.test.ts`.
- **`lua_import_pobb` accepts poe.ninja PoB links** (`/poe1/pob/{id}`; its `/raw/` endpoint serves an export code, decoded locally). Same change in poe-data-mcp's `parse_pob`. Tests: `tests/unit/parsePobImportInput.test.ts`.

### Bare build names everywhere; skill-gem tools read the live build (2026-12-04)

- **`.xml` added in one place.** `buildFileName()` (in `utils/pathSanitizer.ts`) appends `.xml` unless the name already ends in it. `buildService.readBuild` and the two handlers that open build files directly use it, so every file-based tool accepts the bare name PoB shows. Before, only `lua_load_build`, `lua_save_build`, snapshots and notes did.
- **`analyze_skill_links` / `suggest_support_gems` read the build open in PoB** when `build_name` is omitted (TCP-first). `liveSkillsAsBuild()` turns `get_skills` into the saved-build `Skills` shape the service reads: disabled groups and gems dropped, each group's active gem first (PoB keeps socket order, so a support can come first), and the default index is the main socket group. With `build_name` they read the file as before. Both outputs name their source.

### Upstream sync batch 5: offline item parser, tree drawing (2026-12-07)

From `docs/UPSTREAM_SYNC.md` (F5, F6).

- **Item parser (F5, upstream #27 / #37):** `src/services/itemParser.ts` with format tables generated from PoB's `Classes/Item.lua` (`npm run generate:item-format`; `:check` fails when the checked-in tables are stale). Handles every variant slot, variant groups, versions, catalysts, wrapped lines and rolled ranges, and lists lines it can't account for in `unknown`. `buildService.parsePobItemText()` now takes name/base/rarity/mods from it. Over the 35 local builds: 988 items, 0 unknown lines. Generators find PoB through `scripts/pobPaths.mjs` (POB_PATH, else the PathOfBuilding submodule) instead of upstream's installed-app search. The oracle test (`npm run generate:item-oracle`, then the test compares our parser with PoB's own parse) uses a fixture of complete unique item texts, so the fixture is generated locally and gitignored; the test skips without it (legal_considerations.md).
- **Tree drawing (F6, upstream #35):** `scripts/dossier-tree.mjs` draws a build's allocated tree and ascendancy as SVG from PoB's tree data for the spec's version. With `--icons`, the art comes from the suite's fork of GGG's skilltree-export (`reference_data/skilltree`, the art GGG publishes for tools), not PoB's local copies as upstream did; current-patch art only. Icons are clipped through a wrapping `<g>` (Chromium ignores clip-path on a nested `<svg>`, so upstream's icons rendered blank in a browser). Cluster-jewel nodes (ids from 65536) aren't in the tree data and are reported, not drawn.
- **analyze_items / optimize_skill_links (found while checking F5):** the saved-file fallback assumed one item set and read item text off the slot, so a build with several sets showed every slot empty; it now takes the active set's slots by itemId, parses them with the item parser, and maps the saved stat names (FireResist → fireRes) the analyzer reads, which had made resistances always read 0%. Both tools now go through `openNamedBuild(..., { replaceOpen: false })` instead of loading the named build over whatever PoB has open; with a different build open they read the saved file and say so.

### Upstream sync batch 4: features (2026-12-05)

From `docs/UPSTREAM_SYNC.md` (F1–F4).

- **`lua_simulate` (F1, upstream #36):** a what-if on `calc_with` (item into a slot, flask toggle, nodes added/removed, mastery choices), nothing changed. Reports DPS/EHP/life/resists/max hits/attributes before → after, a warning when nothing moved (an ignored override looks the same), item lines PoB didn't recognise, and attribute requirements the change leaves unmet. The Lua side (`repItem`, `toggleFlask`) was already ported.
- **Binding constraint (F1):** `analyze_defenses` lists the max hit per damage type, lowest first, with a recommendation keyed to it (resistance is not the lever when physical is lowest; capped resistances count for nothing). The default stat set has no `*MaximumHitTaken`, so they are requested by name. `sweep_resistances` steps the weakest resistance up 5% at a time through a copy of an equipped item in `calc_with` and reports where the floor changes hands. `build_name` is now optional (defaults to the open build).
- **`generate_weighted_trade_query` (F2, upstream #41):** PoB's stat-weighted query as a verified offline link (no API call, no session id, no ToS prompt), with `weight_scale`. Upstream returned the raw request body.
- **`batch_modify` (F3, upstream #58):** up to 25 changes (equip_item, set_config, set_tree, update_tree_delta, set_flask_active, set_level), validated first, SaveDB snapshot, first failure restores it. Headless: reloaded and verified in Lua. Live window: PoB reloads on its next frame, so Lua starts the reload (through the same preparation `open_build_xml` uses) and returns the pre-batch stats; the server polls until they match and says whether the rollback verified. `set_tree` reports no dropped nodes, so the batch checks every requested node landed. A rolled-back build reopens from XML, so PoB shows it as unsaved.
- **Playbook notes (F4):** `build-optimization-sim.md` gained: simulate before changing, rank defences by weakest max hit (not TotalEHP), `remove_gem` renumbers later gems, a one-hander swap is not a dual-wield swap; the Animate Guardian item-set and chance-ailment notes are marked unverified (upstream findings).

### Upstream sync batch 3: remaining bugs (2026-12-05)

From `docs/UPSTREAM_SYNC.md` (B5, B7, B9–B17, B19).

- **Saved-file items (B13) found almost nothing.** Tree jewels live in the active spec's `<Sockets><Socket nodeId itemId/>`, not in item-set slots; the parser read only slots with inline item text, which PoB never writes. Upstream's fix (resolve `itemId` in slots) still misses them. Now: tree sockets + gear abyssal sockets, the active item set for flasks, and one `parsePobItemText()` for both (magic items have no base line, mod lines keep their `{crafted}` / `{range:}` / selected `{variant:}` tags stripped, PoB's metadata keys skipped). Abyss jewels are the four "Eye Jewel" bases. Over the 35 local builds: 154 flasks, 158 jewels, 0 errors.
- **Build names (B7):** every remaining `.endsWith('.xml')` ternary is `buildFileName()`; the build cache keys by normalised name; the watcher invalidates by path relative to the builds folder; `list_builds` lists `.XML` too; `lua_save_build` identifies the open build by file path.
- **`analyze_defenses` (B5)** guards on Life + ES + Ward, so Chaos Inoculation builds aren't "empty".
- **`plan_leveling` (B9)** reads `build_name` (an unknown name errors instead of defaulting to Witch); `getActiveSkills()` reads the active skill set when a build has several.
- **`lua_get_stats` (B10)** keeps zero values for a named category, and resistances always.
- **Spell suppression (B11)** caps at 100%, not 50%; the Acrobatics advice ("30% dodge, disables block") was years out of date (text lake: it converts suppression into spell dodge at half value, max 75%).
- **`set_enemy_stats` (B12)** reports the previous values from PoB's config instead of hard-coded 84/40/40/40/20.
- **`compare_builds` (B14)** requests crit fields.
- **Bridge (B16):** concurrent calls join one start/reconnect; a reply lost among non-JSON lines drops the connection (as a timeout does) so a late reply can't answer the next request; a failed stdio start kills its LuaJIT process and leaves no half-initialised client.
- **`find_path_to_node` (B17):** with `from_node_id`, an allocated target is routed, not refused. A named file that doesn't exist stays an error (upstream falls back to the live build; that contradicts B6).
- **B19:** `get_warnings` now sits behind the failed-load guard (it was defined after the wrapping loop); `add_item` with an unknown slot errors before adding anything; corrupt snapshot metadata is skipped, not fatal; `lua_import_pobb` follows redirects only to https pobb.in / poedb.tw / poe.ninja (3 hops) and caps the body at 2 MB; the deprecated link optimizer's Exceptional-gem sets are lowercase like the names they're matched against; `optimize_tree` says plainly that it only suggests additions and doesn't check Life/ES minimums (its description claimed it removed and reallocated nodes); `find_arbitrage` says arbitrage can't be detected (poe.ninja's current API has no buy/sell spread, and the legacy endpoint upstream switched to returns 404); undeclared options now in the schemas: `generate_trade_url` `use_api` / `or_mode`, `optimize_tree` `max_points`, `add_item` `no_auto_equip`, `set_main_skill` `skill_part`, `create_socket_group` / `setup_skill_with_gems` `include_in_full_dps` / `enabled`. `optimize_tree`'s `preserve_keystones` was declared but never read: removed. Legacy argument aliases stay undeclared. Snapshot ids already include milliseconds, so no change.

### Upstream sync batch 2: trade fixes (2026-12-05)

From `docs/UPSTREAM_SYNC.md` (B1, B8, B15, B18).

- **`find_weighted_trade_items` posted a body with no `query`.** PoB's TradeQueryGenerator returns the bare `{filters, status, stats}` table; PoB wraps it as `{query, sort: {"statgroup.0": "desc"}, engine: "new"}` before searching (`TradeQuery.lua`). `toWeightedSearchBody()` now does the same and sets status to online.
- **Weighted search found nothing on strong gear.** PoB's weight floor is half the equipped item's score, and PoB's own UI then halves it and re-searches up to 5 times; we search once. Verified live: the wrapped query is accepted, and on a well-geared build the default floor returns 0. An empty result now explains the floor and still returns the link, and `weight_scale` (e.g. 0.5) lowers the floor for a single search.
- **Price filters dropped the currency** ("max 5 divine" searched 5 chaos). `priceOption()` sends `option: <currency>`; chaos stays without an option, which the trade site reads as chaos-equivalent (upstream sends `option: "chaos"`, which means Chaos Orb listings only).
- **Trade requests time out** after `POE_TRADE_TIMEOUT_MS` (default 30 s) instead of hanging the tool call.
- **Stat mapper keeps curated names after the API data loads.** `loadFromTradeAPI` used to clear every map first, so lookups like "Life" stopped resolving. It now merges (curated entries win), and the mod-line matching index (`getTradeStatIndex`) uses the full, unmerged API list as before. Upstream deleted the loader instead.
- **Smaller:** a listing without `account` no longer throws; negative resistance mods count as negative; truncation applies to every text block; cost/benefit counts "+X% to all (Elemental) Resistances".
- **`compare_trade_items`** takes `item_ids` + `search_id` (upstream's schema); `search_trade_items` prints listing ids and the search id.

### Upstream sync batch 1: open-build safety, save_tree masteries, field names (2026-12-05)

From the upstream triage in `docs/UPSTREAM_SYNC.md` (B2, B3, B4, B6). Upstream's fixes were the starting point; ours differ where TCP mode (the user's live PoB window) changes the risk.

- **Unsaved-changes guard, in Lua.** Every tool that loads a build in TCP mode goes through `open_build_xml`, which switched PoB's open build with no "save changes?" prompt, silently discarding unsaved edits. `BuildOps.open_build_xml` now refuses with `UNSAVED_CHANGES: ...` when the open build has unsaved changes (`build_has_unsaved_changes()` mirrors `Build:OnFrame`'s flag OR, evaluated now). `force` skips it; only `restore_snapshot` uses it, and only when the open build is the one being restored. Upstream instead refused `compare_builds` whenever any other build was open, saved or not.
- **Builds opened by the API no longer look unsaved.** PoB marks a build opened from XML text as modified (`Build:Init`, as for an import), and `open_build_xml` always passed XML, so every build Claude opened was flagged unsaved (and PoB asked to save on close). The TCP bridge now sends `fromFile` when the XML equals the file on disk (line ends normalised), and Lua lets PoB open the file itself, as its build list does.
- **`get_build_info` returns `path` and `unsaved`.**
- **`compare_builds`** loads via the safe path helper, falls back to the files' saved stats with the reason when PoB refuses, and reopens the user's build afterwards.
- **One helper for "analyse the named build":** `utils/liveBuild.ts` `openNamedBuild()`. A name with no file is a `BuildNotFoundError`, never a silent analysis of whatever build is open (was: `suggest_optimal_nodes`, `optimize_tree`, `validate_build`). `analyze_build` and `validate_build` leave a different open build alone and then use the saved file only; before, they read that other build's live stats into the report.
- **`save_tree` kept no masteries.** It wrote `<MasteryEffect>` elements PoB never reads (PoB reads only `masteryEffects="{node,effect},..."`) and reformatted the whole file. `utils/buildXml.ts` now edits the active `<Spec>` tag's text in place; all 35 local builds round-trip byte-for-byte. Without `mastery_effects`, choices for masteries no longer allocated are dropped.
- **Field names** our Lua actually returns: `baseName` (not `base`), `className` / `ascendClassName` (not `class` / `ascendancy`), `skills.groups` (not `socketGroups`), in six handlers.

### Router: one handler map, every schema group validated (2026-12-04)

Suggested by a community contributor (suite issue #3: "each tool is declared twice").

- **`switch` → `TOOL_HANDLERS`.** The 162-case switch in `toolRouter.ts` became a map of `(args, deps, ctx) => ...` handlers, converted mechanically (case bodies unchanged apart from dropping 65 redundant `if (!args)` checks; `args` is now always an object). The eight shared handler contexts are built on first use instead of all eight on every call.
- **Required-argument check covered 3 of 11 schema groups.** It read only the general, Lua and optimization groups, so config, export, skill-gem, trade, build-goals and poe.ninja tools ran with a missing required argument (the "succeeds while doing nothing" failure the check exists to stop). New `getAllToolSchemas()` feeds both the listing (with the Lua/trade switches) and the check.
- **`league` no longer required** on nine trade/poe.ninja tools whose handlers default it from `POE_LEAGUE`; the wider check would otherwise have rejected calls that used to work.
- **Two hidden tools removed.** `find_resistance_gear` and `analyze_cluster_jewels` were still routed although upstream had removed their definitions in March 2026 (replaced by the shopping-spec `find_item_upgrades` and by `analyze_build_cluster_jewels`), so no client could see them. Routes, handlers and the README / quick-reference rows are gone.
- **Deprecated:** `analyze_skill_links`, `suggest_support_gems`, `compare_gem_setups`, `find_optimal_links` — they rate gems from upstream's small hand-written table, not PoB's calculations. Their descriptions now say so and point to the swap-and-measure loop and `compare_gem_quality`.
- **`tests/unit/toolRegistry.test.ts`:** every definition has a handler and vice versa, names are unique, every required argument is a declared property, and the check covers the late groups.

### Lua parse check in CI-less environments

The repo's Lua uses `goto continue` (LuaJIT / 5.2+), so `luaparse` must be told `{ luaVersion: "5.3" }` — the default 5.1 parser fails with `'=' expected near 'continue'` on untouched, working code. A quick syntax gate before restarting PoB:

```bash
node -e "require('luaparse').parse(require('fs').readFileSync('../PathOfBuilding/src/API/BuildOps.lua','utf8'),{luaVersion:'5.3'})"
```

### Verifying without the MCP session

Adding tools to a running session is awkward: the tool list is fixed per process. Two checks that avoid one:

1. Direct bridge probe — import `build/pobLuaBridge.js`, construct `PoBLuaTcpClient({ port: 59166 })`, call the new methods, then `stop()`. Proves Lua + bridge in isolation.
2. Standalone MCP handshake — spawn `build/index.js` and send `initialize` → `tools/list` → `tools/call` over stdio. Proves schema/registry/router wiring (the tool count is a quick sanity signal: 143 → 149).

---

- **PoB's Lua environment**: LuaJIT 2.x, standard libs available. `os.clock()` works. `io.open` works with paths relative to the PoB install directory.
- **socket.dll**: Ships with PoB, entry point `luaopen_socket_core`. Not a standard LuaSocket install.
- **WM_TIMER vs WM_NULL**: Timer messages are synthesized and low-priority; real posted messages trigger the render loop.
- **LaunchSubScript**: Runs Lua in a background thread. Subscripts have their own Lua state (no shared globals). Communication via `OnSubCall` callbacks and files.
- **Sentinel file pattern**: Reliable cross-Lua-state signaling without shared memory. File existence = "keep running"; deletion = "stop".
