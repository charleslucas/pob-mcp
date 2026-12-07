# Upstream sync: ianderse/pob-mcp

Our pob-mcp forked from [ianderse/pob-mcp](https://github.com/ianderse/pob-mcp) at `80cfb3b` (2026-04-25). This file records what upstream has done since and what we did with it, so the next sync starts from here instead of from the commit log. The `upstream` remote is already configured in this repo.

**Last reviewed:** 2026-12-04, up to upstream `1acd6d8` (2026-11-15/16, PR #62). 88 non-merge commits.

**How to re-run:** `git fetch upstream && git log --no-merges main..upstream/main`. Then triage only the commits newer than the one above. Patch IDs won't match our ports, so `git cherry` overstates the gap.

## Architecture: keep ours

In July 2026 upstream dropped its PathOfBuilding fork (`73dee33`). It now drives an unmodified PoB install headlessly through `lua/pob_ops.lua` and `lua/vanilla_stdio_bridge.lua`. We keep our design: repo-owned Lua in `PathOfBuilding/src/API/`, copied into the user's own PoB by `LaunchPoBWithAPI.bat` and driven over TCP inside the live GUI. That is what lets the user watch every change and work on the build they actually have open, unsaved edits included. Switching would mean re-porting about 70 Lua actions for a worse user experience. Consequences:

- Upstream **Lua** changes need translating into `PathOfBuilding/src/API/*.lua`. Upstream **TS** changes usually apply more directly, but our router is a `TOOL_HANDLERS` map (2026-12-04), not a switch.
- Guards against replacing the user's open build matter *more* for us than for upstream.

## Already ported before this review

Upstream PRs #33 (tree-data part), #38, #42, #43, #47, #48, #51, #54, #55, #61, #62. Commits `0afeadc` (affix tools), `a7d1b6b` (lua_get_ailments), `7d6557c` (tree edits keep masteries), `b36a9b4` (upgrade scoring skips unallocatable nodes), `767410d` (set_config validated against PoB's option list). Upstream #39, #44, #46, #49, #52, #57 and #59 are covered in our Lua already, some by our own design. Upstream #40 and #50 came *from* our fork.

## To take: bugs (all small unless marked)

**Done 2026-12-05 (batch 1):** B2, B3, B4, B6, plus the bare-name part of B7 for the handlers B6 touched and `save_tree`. Details in `DEVELOPMENT_HISTORY.md`.
**Done 2026-12-07 (batch 5):** F5, F6. Everything in this review is now handled.
**Done 2026-12-05 (batch 4, features):** F1–F4.
**Done 2026-12-05 (batch 3):** B5, B7, B9–B14, B16, B17, B19. Deviations from upstream: B13 reads tree jewels from the spec's sockets (upstream's slot fix still finds none); B17 keeps a missing named file an error; B19 `find_arbitrage` is reported as unable to detect arbitrage (upstream's legacy endpoint is gone). All bugs in this table are now handled; features below remain.
**Done 2026-12-05 (batch 2, trade):** B1, B8, B15, B18. B15's stat-mapper fix merges instead of deleting `loadFromTradeAPI` as upstream did, because our item-mod matching uses the API's stat text.

| # | Upstream | Our bug | Where |
|---|----------|---------|-------|
| B1 | #33 (wrap) | `find_weighted_trade_items` sends the inner query without its `query` wrapper since PoB 2.68, so the "online" status isn't set and the search is probably malformed. **Confirm live first.** | `BuildOps.generate_weighted_trade_query`, `tradeHandlers.ts` ~1605 |
| B2 | 584a89e | `compare_builds` loads both builds into the live PoB window with no check, silently replacing the open (possibly unsaved) build. Also builds paths with `path.join` (traversal). | `buildHandlers.ts` ~241–290; `advancedOptimizationHandlers.ts` ~176 |
| B3 | 584a89e | TS reads field names our own Lua doesn't return: `item.base` (Lua sends `baseName`), `info.class` / `.ascendancy` (`className` / `ascendClassName`), `skills.socketGroups` (`groups`). As a result `analyze_build_cluster_jewels` finds nothing, `plan_leveling` and `export_build_summary` get the class wrong, `suggest_crafting` gets no base, and node suggestions lose gem keywords. | `clusterJewelHandlers.ts` 574/606, `levelingHandlers.ts` 62–63, `exportHandlers.ts` 252–255, `optimizationHandlers.ts` 132, `craftingAdvisorHandler.ts` 125, `itemShoppingHandler.ts` 200/235 |
| B4 | 7a75042 (M) | `save_tree` writes masteries as `<MasteryEffect>` elements; PoB reads only the `masteryEffects="{n,e},…"` attribute, so **saving a tree drops mastery choices**. The parse/rebuild round trip also reformats the whole file. | `buildExportService.ts` 118–136 |
| B5 | 1d57716, 8791550 | `analyze_defenses` rejects any build with Life ≤ 60 as "empty", i.e. every Chaos Inoculation build. | `optimizationHandlers.ts` ~60 |
| B6 | 5f3e5d2, 7a75042 | A missing or mistyped build name quietly analyses whatever build PoB has open (`suggest_optimal_nodes`, `optimize_tree`, `validate_build`). `analyze_build` mixes the live build's stats and selections into a different file's report. | `optimizationHandlers.ts` ~115/281, `validationHandlers.ts` ~41–60, `buildHandlers.ts` 74–119 |
| B7 | 4a3f16f, 4f5e424, 7a75042 | Bare/`.XML` names still fail in ~15 call sites (my 2026-12-04 `buildFileName()` fix only reached `readBuild` and two handlers), including the case-sensitive check in `lua_reload_build` and snapshots. The build cache is keyed by raw name, so `Foo` and `Foo.xml` go stale separately. | `optimizationHandlers.ts`, `validationHandlers.ts`, `buildExportService.ts`, `luaHandlers.ts` 124/147/759, `buildService.ts` 59/77/233 |
| B8 | bb05e8e | Trade price filter drops the currency, so a "max 5 divine" search goes out as 5 chaos. | `tradeQueryBuilder.ts` 151–165 |
| B9 | f61b74d | `plan_leveling` ignores `build_name` and defaults to Witch. Skill readers treat `SkillSet` as one object, so builds with several skill sets show no skills. | `levelingHandlers.ts` 43, `advancedOptimizationHandlers.ts` 226/307 |
| B10 | 584a89e | `lua_get_stats` drops zero values even for a named category, hiding 0% chaos res. | `luaHandlers.ts` 437 |
| B11 | 7a75042, #50 | Spell suppression described as "capped at 50%" (it caps at 100%). | `defensiveAnalyzer.ts` 542/546/679, `validationService.ts` 455 |
| B12 | 584a89e | `set_enemy_stats` reports hard-coded "old" values (84/40/40/40). | `configHandlers.ts` 246–258 |
| B13 | 584a89e, 5f17aa5 | File-based item parsing: flasks vanish when `ItemSet` is an array; jewels never found (PoB writes `itemId` refs); item name shown as "Rarity: X"; lines tagged `{range:}` / `{variant:}` / `{crafted}` dropped. | `buildService.ts` 155/440/641/788/818/994 |
| B14 | b03868d | `compare_builds` crit rows always N/A (crit fields not requested). | `buildHandlers.ts` |
| B15 | 584a89e, 5c6e97e | Trade robustness: `fetch` has no timeout (a tool can hang forever); `account.online` read without `?.`; resist regex drops negatives; stat-mapper load wipes curated aliases (merge, don't delete); truncation only touches the first text block; all-res ignored in cost/benefit. | `tradeClient.ts` 254, `tradeHandlers.ts` 1062/1274/1339/1430/1561, `statMapper.ts` 452, `responseUtils.ts` 49, `costBenefitAnalyzer.ts` 120 |
| B16 | 584a89e, 67c3404, 3e71c14 | Bridge: concurrent tool calls while PoB is down each run their own reconnect loop (join one start); after a flood of non-JSON lines the bridge isn't torn down, so a late reply can answer the next request; failed stdio start leaves LuaJIT running. | `luaClientManager.ts` 84–104, `pobLuaBridge.ts` 97/833 |
| B17 | #40, 584a89e | `find_path_to_node` with `from_node_id` wrongly says "already allocated" when the target is in the build; a missing named file throws instead of using the live build. | `treeHandlers.ts` ~253/286/426 |
| B18 | 584a89e | `compare_trade_items`: upstream's schema fix (`item_ids` + `search_id`). Logged in suite ISSUES.md. | `toolSchemas.ts`, `tradeHandlers.ts` |
| B19 | various | Smaller: `get_warnings` escapes the stale-build guard (`Handlers.lua` 933); snapshot IDs collide within one second; unknown `add_item` slot is a silent skip (`BuildOps.lua` 1150); `lua_import_pobb` follows redirects anywhere with no size cap (#45 guards); Exceptional-gem names compared case-sensitively; watcher invalidates by basename; `optimize_tree` ignores `protectedNodes`; corrupt snapshot metadata breaks the list; `find_arbitrage` always 0% (buy = sell); router reads six args the schemas don't declare. | — |

## To take: features

| # | Upstream | What it adds | Effort |
|---|----------|--------------|--------|
| F1 | #36 `e8e8add` | `lua_simulate` (what-if that changes nothing; Lua side already ported) and `analyze_defenses` ranking damage types by lowest max hit, plus a resistance sweep. Our analysis never reads per-type max hit. | M (`lua_simulate` alone S) |
| F2 | #41 `e6b41d6` | `generate_weighted_trade_query`: PoB's weighted best-in-slot query and link with no trade API call (Lua exists; needs B1). | S |
| F3 | #58 `9f7b382` | `batch_modify`: up to 25 edits applied all-or-nothing with rollback. In TCP mode reloads are asynchronous, so rollback needs care. | M–L |
| F4 | cd63ce6, 601ea1e | Analysis-trap notes worth folding into `playbooks/`: rank resistance choices by weakest max hit not TotalEHP; chained `remove_gem` renumbers later gems; Animate Guardian gear lives in a separate item set; a one-hander swap is not a dual-wield swap. | S (docs) |
| F5 | 5f17aa5 etc. | Full offline item-text parser generated from PoB's Item.lua, checked against PoB itself. B13 covers the quick wins. | L |
| F6 | #35 `fb975a3` | Draw a build's passive tree as an image for build docs. | M, optional |

## Skipped

Vanilla stdio bridge, fork removal and their smoke-test plumbing (`03035e5`, `60143e7`, `aa227a8`, `73dee33`, `1b018a1`, `fb73165`, `9c76329`, `7b20eb6`, `b1314bc`); macOS installed-app setup (`9510482`, `281c8cf`, `220ede8`); headless launch options (#53, #56); upstream's typing/strictness sweep in `5c6e97e` (large churn against our router); docs, README and contributor-bot commits.
