/**
 * Tool Routing Module
 *
 * Routes MCP tool calls to their corresponding handlers with proper context.
 */

import type { OptimizationConstraints } from "../types/optimization.js";
import { getAllToolSchemas } from "./toolSchemas.js";
import type { ToolGate } from "./toolGate.js";
import type { ContextBuilder } from "../utils/contextBuilder.js";
import type { TradeApiClient } from "../services/tradeClient.js";
import type { StatMapper } from "../services/statMapper.js";
import type { ItemRecommendationEngine } from "../services/itemRecommendationEngine.js";
import type { PoeNinjaClient } from "../services/poeNinjaClient.js";

// Import handlers
import { handleListBuilds, handleAnalyzeBuild, handleCompareBuilds, handleGetBuildStats, handleGetBuildNotes, handleSetBuildNotes } from "../handlers/buildHandlers.js";
import { handleStartWatching, handleStopWatching, handleGetRecentChanges, handleWatchStatus, handleRefreshTreeData } from "../handlers/watchHandlers.js";
import { handleCompareTrees, handleConnectNodes, handleGetNearbyNodes, handleFindPath, handlePlanTreePaths, handleGetPassiveUpgrades, handleSuggestMasteries, handleGetNodePower } from "../handlers/treeHandlers.js";
import { handleFindBestAnointment } from "../handlers/anointHandlers.js";
import { handleGetBuildIssues, handleGetPobWarnings, formatIssuesResponse } from "../handlers/buildGoalsHandlers.js";
import { handleLuaStart, handleLuaStop, handleLuaCloseBuild, handleLuaNewBuild, handleLuaSaveBuild, handleLuaLoadBuild, handleLuaGetAilments, handleParseItem, handleLuaStatWeights, handleExportFullStats, handleLuaGetTimelessJewels, handleLuaGetStats, handleLuaGetTree, handleLuaSetTree, handleSearchTreeNodes, handleLuaGetBuildInfo, handleGetGemDetail, handleLuaReloadBuild, handleUpdateTreeDelta, handleCreateSpec, handleListSpecs, handleSelectSpec, handleDeleteSpec, handleRenameSpec, handleListItemSets, handleSelectItemSet, handleCreateItemSet, handleListSkillSets, handleSelectSkillSet, handleListConfigSets, handleSelectConfigSet, handleListLoadouts, handleSelectLoadout, handleCreateLoadout, handleCopyLoadout, type CreateLoadoutParams } from "../handlers/luaHandlers.js";
import { handleListCharacters, handleImportCharacter, handleImportPobb, handleSharePobb } from "../handlers/importHandlers.js";
import { handleGetContextUsage } from "../handlers/contextHandlers.js";
import { handleComputeConstraintMargins, handleSyncCharacterCache } from "../handlers/characterDataHandlers.js";
import { handleComputeStatWeights } from "../handlers/statWeightsHandler.js";
import { handleMinionDpsBreakdown } from "../handlers/minionDpsBreakdownHandler.js";
import { handleCompareItems } from "../handlers/itemCompareHandler.js";
import { handleCompareGemQuality } from "../handlers/gemCompareHandler.js";
import { handleAddItem, handleClearItemSlot, handleGetEquippedItems, handleGetSocketColors, handleToggleFlask, handleGetSkillSetup, handleSetMainSkill, handleCreateSocketGroup, handleAddGem, handleSetGemLevel, handleSetGemQuality, handleRemoveSkill, handleRemoveGem, handleSetupSkillWithGems, handleAddMultipleItems, handleSetSocketGroupEnabled, handleSetGemEnabled, handleListSpectres, handleSetSpectres } from "../handlers/itemSkillHandlers.js";
import { handleAnalyzeDefenses, handleSuggestOptimalNodes, handleOptimizeTree } from "../handlers/optimizationHandlers.js";
import { handleAnalyzeItems, handleOptimizeSkillLinks, handleCreateBudgetBuild } from "../handlers/advancedOptimizationHandlers.js";
import { handleGetConfig, handleSetConfig, handleSetPobView, handleSetEnemyStats, handleSaveConfigPreset, handleLoadConfigPreset, handleListConfigPresets } from "../handlers/configHandlers.js";
import { PoBLuaTcpClient } from "../pobLuaBridge.js";
import { handleValidateBuild } from "../handlers/validationHandlers.js";
import { handleExportBuild, handleSaveTree, handleSnapshotBuild, handleListSnapshots, handleRestoreSnapshot, handleExportBuildSummary } from "../handlers/exportHandlers.js";
import { handleAnalyzeSkillLinks, handleSuggestSupportGems, handleCompareGemSetups, handleValidateGemQuality, handleFindOptimalLinks, handleGemUpgradePath } from "../handlers/skillGemHandlers.js";
import { handleSearchTradeItems, handleGetItemPrice, handleGetLeagues, handleSearchStats, handleFindItemUpgrades, handleCompareTradeItems, handleFindWeightedTradeItems, handleGenerateTradeUrl, handleGenerateTradeUrls, handleDecodeTradeUrl, handleSearchTradeListings, handleTradeRateLimit, handleGenerateWeightedTradeQuery } from "../handlers/tradeHandlers.js";
import { handleLuaSimulate, handleBatchModify } from "../handlers/simulateHandlers.js";
import { handleGetCurrencyRates, handleFindArbitrage, handleCalculateTradingProfit } from "../handlers/poeNinjaHandlers.js";
import { handleSearchClusterJewels, handleAnalyzeBuildClusterJewels } from "../handlers/clusterJewelHandlers.js";
import { handleGenerateShoppingList } from "../handlers/shoppingListHandlers.js";
import { handlePlanLeveling } from "../handlers/levelingHandlers.js";
import { handleCheckBossReadiness } from "../handlers/bossReadinessHandlers.js";
import { handleSuggestWatchersEye } from "../handlers/jewelAdvisorHandlers.js";
import { handleSuggestCrafting } from "../handlers/craftingAdvisorHandler.js";
import { handleFindItemUpgrades as handleFindItemUpgradesNew } from "../handlers/itemShoppingHandler.js";
import { handleGetTreeNode } from "../handlers/pobTreeDataHandlers.js";
import { handleReportTreeNodeDiscrepancy, handleListTreePatches, handleGetTreeNodePatch } from "../handlers/skilltreePatchesHandlers.js";
import { handleFindJewelAffectedNodes } from "../handlers/timelessJewelHandlers.js";
import { handleListClusterJewelNodes } from "../handlers/clusterJewelListHandler.js";
import { handleEvaluateThresholdJewels } from "../handlers/thresholdJewelHandler.js";
import { handleGetTreeNodeWithTimelessJewels } from "../handlers/transformedNodeHandler.js";
import { handleListRadiusEffectJewels } from "../handlers/radiusEffectJewelHandler.js";
import { handleGetAtlasNode, handleSearchAtlasNodes, handleFindAtlasPathToNode } from "../handlers/atlasTreeHandlers.js";
import { handleSearchCraftingMods } from "../handlers/craftingModSearchHandler.js";
import { handleListCraftableModsForBase } from "../handlers/listCraftableModsHandler.js";
import { resolveLeague } from "../services/leagueResolver.js";
import { handleGetActiveLeagues } from "../handlers/leagueStatusHandler.js";
import { handleAnalyzeItemMods } from "../handlers/analyzeItemModsHandler.js";
import { handleSearchMasterCrafts, handleGetEssenceDetail } from "../handlers/craftQueryHandlers.js";
import { handleSearchEldritchImplicits } from "../handlers/eldritchImplicitHandler.js";
import { handleGetStatBreakdown } from "../handlers/statBreakdownHandler.js";
import { handleGetCalcBreakdown } from "../handlers/calcBreakdownHandler.js";
import { handleCalculateModOdds } from "../handlers/calculateModOddsHandler.js";
import { handleClassifyItemAffixes, handleFindAffixTiers } from "../handlers/affixHandlers.js";

export interface ToolRouterDependencies {
  toolGate: ToolGate;
  contextBuilder: ContextBuilder;
  tradeClient: TradeApiClient | null;
  statMapper: StatMapper | null;
  recommendationEngine: ItemRecommendationEngine | null;
  ninjaClient: PoeNinjaClient;
  getLuaClient: () => import("../pobLuaBridge.js").AnyLuaClient | null;
  ensureLuaClient: () => Promise<void>;
}

export type ToolResponse = Promise<{
  content: Array<{
    type: string;
    text: string;
  }>;
}>;

/**
 * Routes a tool call to its handler with appropriate context
 */
/**
 * Tools that mutate the build → the PoB tab to auto-switch to *before* running
 * them, so a human watching the GUI sees the change happen live (TCP only).
 * Cosmetic; extend freely.
 */
const AUTO_VIEW_BY_TOOL: Record<string, string> = {
  lua_import_character: "TREE",
  lua_set_tree: "TREE",
  update_tree_delta: "TREE",
  add_gem: "SKILLS",
  remove_gem: "SKILLS",
  set_gem_level: "SKILLS",
  set_gem_quality: "SKILLS",
  toggle_gem: "SKILLS",
  create_socket_group: "SKILLS",
  remove_skill: "SKILLS",
  setup_skill_with_gems: "SKILLS",
  set_main_skill: "SKILLS",
  add_item: "ITEMS",
  compare_items: "ITEMS",
  compare_gem_quality: "SKILLS",
  add_multiple_items: "ITEMS",
  clear_item_slot: "ITEMS",
};

/**
 * name -> { required, declared } from every schema source, built once on first use.
 * Used only for pre-dispatch argument validation below.
 */
let argSpecByTool: Map<string, { required: string[]; declared: Set<string> }> | null = null;
function getArgSpecByTool() {
  if (!argSpecByTool) {
    argSpecByTool = new Map();
    // Every schema group: this check used to read only three of them, so tools in
    // the other eight (config, export, skill gems, trade, ...) skipped it.
    for (const tool of getAllToolSchemas()) {
      const schema = tool?.inputSchema;
      if (!schema) continue;
      argSpecByTool.set(tool.name, {
        required: Array.isArray(schema.required) ? schema.required : [],
        declared: new Set(Object.keys(schema.properties ?? {})),
      });
    }
  }
  return argSpecByTool;
}

/**
 * Contexts shared by many tools. Each is built on first use, so a call only
 * pays for the contexts its handler names.
 */
export interface RouteContexts {
  readonly handlerContext: ReturnType<ContextBuilder["buildHandlerContext"]>;
  readonly watchContext: ReturnType<ContextBuilder["buildWatchContext"]>;
  readonly treeContext: ReturnType<ContextBuilder["buildTreeContext"]>;
  readonly luaContext: ReturnType<ContextBuilder["buildLuaContext"]>;
  readonly itemSkillContext: ReturnType<ContextBuilder["buildItemSkillContext"]>;
  readonly optimizationContext: ReturnType<ContextBuilder["buildOptimizationContext"]>;
  readonly exportContext: ReturnType<ContextBuilder["buildExportContext"]>;
  readonly skillGemContext: ReturnType<ContextBuilder["buildSkillGemContext"]>;
}

function makeContexts(deps: ToolRouterDependencies): RouteContexts {
  const cache: { -readonly [K in keyof RouteContexts]?: RouteContexts[K] } = {};
  return {
    get handlerContext() { return (cache.handlerContext ??= deps.contextBuilder.buildHandlerContext()); },
    get watchContext() { return (cache.watchContext ??= deps.contextBuilder.buildWatchContext()); },
    get treeContext() { return (cache.treeContext ??= deps.contextBuilder.buildTreeContext()); },
    get luaContext() { return (cache.luaContext ??= deps.contextBuilder.buildLuaContext()); },
    get itemSkillContext() { return (cache.itemSkillContext ??= deps.contextBuilder.buildItemSkillContext()); },
    get optimizationContext() { return (cache.optimizationContext ??= deps.contextBuilder.buildOptimizationContext()); },
    get exportContext() { return (cache.exportContext ??= deps.contextBuilder.buildExportContext()); },
    get skillGemContext() { return (cache.skillGemContext ??= deps.contextBuilder.buildSkillGemContext()); },
  };
}

export type ToolArgs = Record<string, unknown>;
export type ToolHandler = (args: ToolArgs, deps: ToolRouterDependencies, ctx: RouteContexts) => ToolResponse;

/**
 * One handler per tool, keyed by the tool's name in toolSchemas.ts.
 * tests/unit/toolRegistry.test.ts checks that every declared tool has a handler
 * here and every handler has a declaration. Required arguments are checked in
 * routeToolCall from the schema, so handlers need not re-check them.
 */
export const TOOL_HANDLERS: Record<string, ToolHandler> = {
  list_builds: async (args, deps, ctx) => {
    const { handlerContext } = ctx;
    return await handleListBuilds(handlerContext);
  },
  analyze_build: async (args, deps, ctx) => {
    const { handlerContext } = ctx;
    return await handleAnalyzeBuild(handlerContext, args.build_name as string);
  },
  compare_builds: async (args, deps, ctx) => {
    const { handlerContext } = ctx;
    return await handleCompareBuilds(
      handlerContext,
      args.build1 as string,
      args.build2 as string
    );
  },
  get_build_stats: async (args, deps, ctx) => {
    const { handlerContext } = ctx;
    return await handleGetBuildStats(handlerContext, args.build_name as string);
  },
  start_watching: async (args, deps, ctx) => {
    const { watchContext } = ctx;
    return handleStartWatching(watchContext);
  },
  stop_watching: async (args, deps, ctx) => {
    const { watchContext } = ctx;
    return await handleStopWatching(watchContext);
  },
  get_recent_changes: async (args, deps, ctx) => {
    const { watchContext } = ctx;
    return handleGetRecentChanges(watchContext, args?.limit as number | undefined);
  },
  watch_status: async (args, deps, ctx) => {
    const { watchContext } = ctx;
    return handleWatchStatus(watchContext);
  },
  refresh_tree_data: async (args, deps, ctx) => {
    const { watchContext } = ctx;
    return await handleRefreshTreeData(watchContext, args?.version as string | undefined);
  },
  // Phase 3 tools
  compare_trees: async (args, deps, ctx) => {
    const { treeContext } = ctx;
    return await handleCompareTrees(
      treeContext,
      args.build1 as string,
      args.build2 as string
    );
  },
  get_nearby_nodes: async (args, deps, ctx) => {
    const { treeContext } = ctx;
    return await handleGetNearbyNodes(
      treeContext,
      args?.build_name as string | undefined,
      args?.max_distance as number | undefined,
      args?.filter as string | undefined
    );
  },
  plan_tree_paths: async (args, deps, ctx) => {
    const { treeContext } = ctx;
    return await handlePlanTreePaths(
      treeContext,
      args.build_name as string | undefined,
      args.target_node_ids as string[],
    );
  },
  connect_nodes: async (args, deps, ctx) => {
    const { treeContext, luaContext } = ctx;
    return await handleConnectNodes(
      { ...treeContext, ensureLuaClient: luaContext.ensureLuaClient },
      args.build_name as string | undefined,
      args.target_node_ids as string[],
      args.validate as boolean | undefined
    );
  },
  find_path_to_node: async (args, deps, ctx) => {
    const { treeContext } = ctx;
    return await handleFindPath(
      treeContext,
      args.build_name as string,
      args.target_node_id as string,
      args.show_alternatives as boolean | undefined,
      args.from_node_id as string | undefined
    );
  },
  get_tree_node: async (args, deps, ctx) => {
    return await handleGetTreeNode(
      args.node_id as string,
      args.tree_version as string | undefined,
      args.raw_json as boolean | undefined
    );
  },
  report_tree_node_discrepancy: async (args, deps, ctx) => {
    return await handleReportTreeNodeDiscrepancy(
      args.node_id as string,
      args.operation as string,
      args.value,
      args.verified_from as string,
      args.verified_by as string,
      args.note as string | undefined
    );
  },
  list_tree_patches: async (args, deps, ctx) => {
    return await handleListTreePatches(
      args?.filter_source as string | undefined,
      args?.min_age_days as number | undefined
    );
  },
  get_tree_node_patch: async (args, deps, ctx) => {
    return await handleGetTreeNodePatch(args.node_id as string);
  },
  get_node_power: async (args, deps, ctx) => {
    const { treeContext } = ctx;
    return await handleGetNodePower(
      treeContext,
      args?.mode as string | undefined,
      args?.filter as string | undefined,
      args?.max_depth as number | undefined,
      args?.limit as number | undefined,
      args?.recalculate as boolean | undefined,
    );
  },
  find_jewel_affected_nodes: async (args, deps, ctx) => {
    return await handleFindJewelAffectedNodes({
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    });
  },
  get_tree_node_with_timeless_jewels: async (args, deps, ctx) => {
    return await handleGetTreeNodeWithTimelessJewels(
      {
        getLuaClient: deps.getLuaClient,
        ensureLuaClient: deps.ensureLuaClient,
      },
      args.node_id as string
    );
  },
  list_cluster_jewel_nodes: async (args, deps, ctx) => {
    return await handleListClusterJewelNodes({
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    });
  },
  list_radius_effect_jewels: async (args, deps, ctx) => {
    return await handleListRadiusEffectJewels({
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    });
  },
  get_atlas_node: async (args, deps, ctx) => {
    return await handleGetAtlasNode(
      args.node_id as string,
      (args.variant as "default" | "league" | "ruthless" | "ruthless-league") ?? "default",
      args.raw_json as boolean | undefined
    );
  },
  search_atlas_nodes: async (args, deps, ctx) => {
    return await handleSearchAtlasNodes(
      args.query as string,
      args.node_type as string | undefined,
      (args.limit as number) ?? 30,
      (args.variant as "default" | "league" | "ruthless" | "ruthless-league") ?? "default"
    );
  },
  find_atlas_path_to_node: async (args, deps, ctx) => {
    return await handleFindAtlasPathToNode(
      args.target_node_id as string,
      args.from_node_id as string,
      (args.variant as "default" | "league" | "ruthless" | "ruthless-league") ?? "default"
    );
  },
  evaluate_threshold_jewels: async (args, deps, ctx) => {
    return await handleEvaluateThresholdJewels({
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    });
  },
  search_crafting_mods: async (args, deps, ctx) => {
    return await handleSearchCraftingMods({
      stat_contains: args?.stat_contains as string | undefined,
      item_tags: args?.item_tags as string[] | undefined,
      type: args?.type as string | undefined,
      min_level: args?.min_level as number | undefined,
      max_level: args?.max_level as number | undefined,
      group: args?.group as string | undefined,
      has_tags: args?.has_tags as string[] | undefined,
      affix_contains: args?.affix_contains as string | undefined,
      limit: args?.limit as number | undefined,
      raw_json: args?.raw_json as boolean | undefined,
    });
  },
  list_craftable_mods_for_base: async (args, deps, ctx) => {
    return await handleListCraftableModsForBase({
      base_name: args.base_name as string,
      ilvl: args.ilvl as number | undefined,
      type: args.type as string | undefined,
      tiers_per_group: args.tiers_per_group as number | undefined,
      hide_unrollable: args.hide_unrollable as boolean | undefined,
      stat_contains: args.stat_contains as string | undefined,
      raw_json: args.raw_json as boolean | undefined,
    });
  },
  analyze_item_mods: async (args, deps, ctx) => {
    return await handleAnalyzeItemMods(
      {
        mod_lines: args.mod_lines as string[] | undefined,
        item_slot: args.item_slot as string | undefined,
        base_name: args.base_name as string | undefined,
        ilvl: args.ilvl as number | undefined,
        raw_json: args.raw_json as boolean | undefined,
      },
      {
        getLuaClient: deps.getLuaClient,
        ensureLuaClient: deps.ensureLuaClient,
      }
    );
  },
  classify_item_affixes: async (args, deps, ctx) => {
    return await handleClassifyItemAffixes({ mod_lines: (args?.mod_lines as string[]) ?? [] });
  },
  find_affix_tiers: async (args, deps, ctx) => {
    return await handleFindAffixTiers({
      search: String(args?.search ?? ""),
      affix_type: args?.affix_type === undefined ? undefined : String(args.affix_type),
      slot_tags: (args?.slot_tags as string[]) ?? undefined,
      max_item_level: args?.max_item_level === undefined ? undefined : Number(args.max_item_level),
      include_unobtainable: Boolean(args?.include_unobtainable),
      max_results: args?.max_results === undefined ? undefined : Number(args.max_results),
    });
  },
  search_master_crafts: async (args, deps, ctx) => {
    return await handleSearchMasterCrafts({
      stat_contains: args?.stat_contains as string | undefined,
      item_type: args?.item_type as string | undefined,
      type: args?.type as string | undefined,
      has_tags: args?.has_tags as string[] | undefined,
      limit: args?.limit as number | undefined,
      raw_json: args?.raw_json as boolean | undefined,
    });
  },
  get_essence_detail: async (args, deps, ctx) => {
    return await handleGetEssenceDetail({
      essence_name: args?.essence_name as string | undefined,
      stat_contains: args?.stat_contains as string | undefined,
      item_type: args?.item_type as string | undefined,
      raw_json: args?.raw_json as boolean | undefined,
    });
  },
  search_eldritch_implicits: async (args, deps, ctx) => {
    return await handleSearchEldritchImplicits({
      base_name: args?.base_name as string | undefined,
      item_type: args?.item_type as string | undefined,
      source: args?.source as string | undefined,
      stat_contains: args?.stat_contains as string | undefined,
      include_conditional: args?.include_conditional as boolean | undefined,
      max_results: args?.max_results as number | undefined,
      raw_json: args?.raw_json as boolean | undefined,
    });
  },
  get_stat_breakdown: async (args, deps, ctx) => {
    return await handleGetStatBreakdown(
      { getLuaClient: deps.getLuaClient, ensureLuaClient: deps.ensureLuaClient },
      {
        stat: args.stat as string,
        actor: args.actor as "player" | "minion" | undefined,
        use_skill_config: args.use_skill_config as boolean | undefined,
        raw_json: args.raw_json as boolean | undefined,
      }
    );
  },
  get_calc_breakdown: async (args, deps, ctx) => {
    return await handleGetCalcBreakdown(
      { getLuaClient: deps.getLuaClient, ensureLuaClient: deps.ensureLuaClient },
      {
        stat: args?.stat as string | undefined,
        actor: args?.actor as "player" | "minion" | undefined,
        raw_json: args?.raw_json as boolean | undefined,
      }
    );
  },
  calculate_mod_odds: async (args, deps, ctx) => {
    return await handleCalculateModOdds({
      base_name: args.base_name as string,
      ilvl: args.ilvl as number,
      targets: args.targets as Array<{ stat?: string; group?: string; min_tier?: number }>,
      method: args.method as "chaos" | "alt" | "essence" | undefined,
      essence_name: args.essence_name as string | undefined,
      prefix_count: args.prefix_count as number | undefined,
      suffix_count: args.suffix_count as number | undefined,
      raw_json: args.raw_json as boolean | undefined,
    });
  },
  // Lua bridge tools
  lua_start: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaStart(luaContext);
  },
  lua_stop: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaStop(luaContext);
  },
  lua_close_build: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaCloseBuild(luaContext);
  },
  lua_new_build: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaNewBuild(luaContext, args?.class_name as string | undefined, args?.ascendancy as string | undefined);
  },
  lua_save_build: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaSaveBuild(luaContext, args.build_name as string, args.overwrite as boolean | undefined);
  },
  lua_load_build: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaLoadBuild(
      luaContext,
      args.build_name as string | undefined,
      args.build_xml as string | undefined,
      args.name as string | undefined
    );
  },
  lua_list_characters: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleListCharacters(
      luaContext,
      args?.account_name as string | undefined,
      args?.realm as string | undefined
    );
  },
  lua_import_character: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (!args?.character_name) throw new Error("Missing character_name");
    return await handleImportCharacter(
      luaContext,
      args.account_name as string | undefined,
      args.character_name as string,
      args.realm as string | undefined,
      {
        clearJewels: args.clear_jewels as boolean | undefined,
        clearItems: args.clear_items as boolean | undefined,
        clearSkills: args.clear_skills as boolean | undefined,
        ignoreWeaponSwap: args.ignore_weapon_swap as boolean | undefined,
        bandit: args.bandit as string | undefined,
      }
    );
  },
  lua_import_pobb: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (!args?.url_or_id) throw new Error("Missing url_or_id");
    return await handleImportPobb(luaContext, args.url_or_id as string);
  },
  lua_share_pobb: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleSharePobb(luaContext, args?.platform as string | undefined ?? "pobb.in");
  },
  get_context_usage: async (args, deps, ctx) => {
    return await handleGetContextUsage();
  },
  minion_dps_breakdown: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleMinionDpsBreakdown(luaContext);
  },
  compute_stat_weights: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleComputeStatWeights(
      luaContext,
      args?.slot as string | undefined,
      args?.mods as string[] | undefined
    );
  },
  compute_constraint_margins: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (!args?.profile_path) throw new Error("Missing profile_path");
    return await handleComputeConstraintMargins(
      luaContext,
      args.profile_path as string,
      (args.write_back as boolean | undefined) ?? false
    );
  },
  sync_character_cache: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (!args?.character_dir) throw new Error("Missing character_dir");
    return await handleSyncCharacterCache(
      luaContext,
      args.character_dir as string,
      (args.targets as string[] | undefined) ?? ["meta", "inventory"],
      (args.dry_run as boolean | undefined) ?? false
    );
  },
  set_character_level: async (args, deps, ctx) => {
    const level = args.level as number;
    if (!level || level < 1 || level > 100) throw new Error("level must be between 1 and 100");
    await deps.ensureLuaClient();
    const luaClient = deps.getLuaClient();
    if (!luaClient) throw new Error("Lua bridge not active. Use lua_start first.");
    await luaClient.setLevel(level);
    const stats = await luaClient.getStats(['Life', 'EnergyShield', 'Mana', 'ManaUnreserved']);
    return {
      content: [{
        type: "text" as const,
        text: `✅ Character level set to ${level}.\n\nUpdated stats:\n  Life: ${stats.Life ?? '-'}  |  ES: ${stats.EnergyShield ?? '-'}  |  Mana: ${stats.Mana ?? '-'}  |  Mana Unreserved: ${stats.ManaUnreserved ?? '-'}`,
      }],
    };
  },
  export_full_stats: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleExportFullStats(luaContext, args?.filter as string | undefined);
  },
  lua_get_timeless_jewels: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaGetTimelessJewels(luaContext, args?.include_unallocated === true);
  },
  parse_item: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleParseItem(luaContext, args?.text as string | undefined);
  },
  lua_stat_weights: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaStatWeights(luaContext, {
      focus: args?.focus as 'dps' | 'defence' | 'both' | undefined,
      slot: args?.slot as string | undefined,
    });
  },
  lua_get_ailments: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaGetAilments(luaContext);
  },
  batch_modify: async (args, deps, ctx) => {
    return await handleBatchModify(
      { getLuaClient: deps.getLuaClient, ensureLuaClient: deps.ensureLuaClient },
      args.changes as any,
    );
  },
  lua_simulate: async (args, deps, ctx) => {
    return await handleLuaSimulate(
      { getLuaClient: deps.getLuaClient, ensureLuaClient: deps.ensureLuaClient },
      args as any,
    );
  },
  generate_weighted_trade_query: async (args, deps, ctx) => {
    return await handleGenerateWeightedTradeQuery(
      { getLuaClient: deps.getLuaClient, ensureLuaClient: deps.ensureLuaClient },
      {
        slot: args.slot as string,
        league: args.league as string | undefined,
        options: args.options as Record<string, unknown> | undefined,
        weight_scale: args.weight_scale as number | undefined,
      },
    );
  },
  lua_get_stats: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaGetStats(luaContext, args?.category as string | undefined);
  },
  lua_get_tree: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaGetTree(luaContext, args?.include_node_ids as boolean | undefined);
  },
  lua_get_build_info: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaGetBuildInfo(luaContext);
  },
  get_gem_detail: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (!args?.gem_name) throw new Error("Missing gem_name");
    return await handleGetGemDetail(
      luaContext,
      args.gem_name as string,
      args.levels as number[] | undefined
    );
  },
  lua_reload_build: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaReloadBuild(luaContext, args?.build_name as string | undefined);
  },
  update_tree_delta: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleUpdateTreeDelta(
      luaContext,
      args.add_nodes as string[] | undefined,
      args.remove_nodes as string[] | undefined,
      args.mastery_effects as Record<string, number> | undefined
    );
  },
  create_spec: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleCreateSpec(
      luaContext,
      args?.title as string | undefined,
      args?.copyFrom as number | undefined,
      args?.activate as boolean | undefined
    );
  },
  list_specs: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleListSpecs(luaContext);
  },
  select_spec: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (args?.index == null) throw new Error("Missing index");
    return await handleSelectSpec(luaContext, args.index as number);
  },
  delete_spec: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (args?.index == null) throw new Error("Missing index");
    return await handleDeleteSpec(luaContext, args.index as number);
  },
  rename_spec: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (!args?.index || !args?.title) throw new Error("Missing index or title");
    return await handleRenameSpec(luaContext, args.index as number, args.title as string);
  },
  list_item_sets: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleListItemSets(luaContext);
  },
  select_item_set: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (args?.id == null) throw new Error("Missing id");
    return await handleSelectItemSet(luaContext, args.id as number);
  },
  create_item_set: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleCreateItemSet(
      luaContext,
      args?.title as string | undefined,
      args?.copyFrom as number | undefined,
      args?.activate as boolean | undefined,
    );
  },
  list_skill_sets: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleListSkillSets(luaContext);
  },
  select_skill_set: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (args?.id == null) throw new Error("Missing id");
    return await handleSelectSkillSet(luaContext, args.id as number);
  },
  list_config_sets: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleListConfigSets(luaContext);
  },
  select_config_set: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (args?.id == null) throw new Error("Missing id");
    return await handleSelectConfigSet(luaContext, args.id as number);
  },
  list_loadouts: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleListLoadouts(luaContext);
  },
  select_loadout: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (args?.name == null && args?.index == null) throw new Error("Missing name or index");
    return await handleSelectLoadout(
      luaContext,
      args?.name as string | undefined,
      args?.index as number | undefined,
      args?.allowPartial === true,
    );
  },
  create_loadout: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    if (args?.title == null) throw new Error("Missing title");
    return await handleCreateLoadout(luaContext, {
      title: args.title as string,
      copyFrom: args?.copyFrom as CreateLoadoutParams["copyFrom"],
      activate: args?.activate as boolean | undefined,
    });
  },
  copy_loadout: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleCopyLoadout(luaContext, {
      from: args?.from as string | number | undefined,
      to: args?.to as string | undefined,
      activate: args?.activate as boolean | undefined,
      allowIncomplete: args?.allowIncomplete as boolean | undefined,
    });
  },
  // Phase 9: Configuration Tools
  get_config: async (args, deps, ctx) => {
    const getConfigContext = {
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    };
    return await handleGetConfig(getConfigContext);
  },
  set_config: async (args, deps, ctx) => {
    const setConfigContext = {
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    };
    return await handleSetConfig(setConfigContext, {
      config_name: args.config_name as string,
      value: args.value as boolean | number | string,
    });
  },
  set_pob_view: async (args, deps, ctx) => {
    if (!args?.mode) throw new Error("Missing 'mode'");
    return await handleSetPobView(
      {
        getLuaClient: deps.getLuaClient,
        ensureLuaClient: deps.ensureLuaClient,
      },
      { mode: args.mode as string },
    );
  },
  set_enemy_stats: async (args, deps, ctx) => {
    const setEnemyContext = {
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    };
    return await handleSetEnemyStats(setEnemyContext, {
      level: args?.level as number | undefined,
      fire_resist: args?.fire_resist as number | undefined,
      cold_resist: args?.cold_resist as number | undefined,
      lightning_resist: args?.lightning_resist as number | undefined,
      chaos_resist: args?.chaos_resist as number | undefined,
      armor: args?.armor as number | undefined,
      evasion: args?.evasion as number | undefined,
    });
  },
  save_config_preset: async (args, deps, ctx) => {
    if (!args?.name) throw new Error("Missing preset name");
    return await handleSaveConfigPreset(deps.contextBuilder.buildConfigPresetContext(), args.name as string);
  },
  load_config_preset: async (args, deps, ctx) => {
    if (!args?.name) throw new Error("Missing preset name");
    return await handleLoadConfigPreset(deps.contextBuilder.buildConfigPresetContext(), args.name as string);
  },
  list_config_presets: async (args, deps, ctx) => {
    return await handleListConfigPresets(deps.contextBuilder.buildConfigPresetContext());
  },
  lua_set_tree: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    return await handleLuaSetTree(luaContext, args);
  },
  search_tree_nodes: async (args, deps, ctx) => {
    const { luaContext } = ctx;
    // Support both 'query' (schema name) and 'keyword' (legacy name)
    const searchQuery = (args.query ?? args.keyword ?? args.q) as string | undefined;
    if (!searchQuery || String(searchQuery).trim().length === 0) {
      throw new Error(`search_tree_nodes requires a 'query' parameter (received args: ${JSON.stringify(Object.keys(args))})`);
    }
    const rawNodeType = args.node_type as string | undefined;
    const nodeTypeFilter = (rawNodeType && rawNodeType.toLowerCase() !== 'any') ? rawNodeType : undefined;
    return await handleSearchTreeNodes(
      luaContext,
      String(searchQuery).trim(),
      nodeTypeFilter,
      (args.limit || args.max_results) as number | undefined,
      args.include_allocated as boolean | undefined
    );
  },
  // Phase 4: Item & Skill tools
  add_item: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleAddItem(itemSkillContext, args.item_text as string, args.slot_name as string | undefined, args.no_auto_equip as boolean | undefined);
  },
  clear_item_slot: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleClearItemSlot(itemSkillContext, args.slot_name as string);
  },
  get_equipped_items: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleGetEquippedItems(itemSkillContext);
  },
  compare_gem_quality: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleCompareGemQuality(itemSkillContext, {
      gem: args.gem as string,
      group_index: args.group_index as number | undefined,
      slot: args.slot as string | undefined,
      qualities: args.qualities as number[] | undefined,
    });
  },
  compare_items: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleCompareItems(itemSkillContext, {
      slot: args.slot as string,
      items: args.items as any,
      assume_quality: args.assume_quality as number | undefined,
      chaos_per_div: args.chaos_per_div as number | undefined,
      restore: args.restore as boolean | undefined,
    });
  },
  get_socket_colors: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleGetSocketColors(itemSkillContext);
  },
  toggle_flask: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleToggleFlask(itemSkillContext, args.flask_number as number, args.active as boolean);
  },
  get_skill_setup: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleGetSkillSetup(itemSkillContext, args?.main_only !== false);
  },
  set_main_skill: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleSetMainSkill(itemSkillContext, args.group_index as number, (args.active_skill_index ?? args.gem_index) as number | undefined, args.skill_part as number | undefined);
  },
  create_socket_group: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleCreateSocketGroup(itemSkillContext, args?.label as string | undefined, args?.slot as string | undefined, args?.enabled as boolean | undefined, args?.include_in_full_dps as boolean | undefined);
  },
  add_gem: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleAddGem(itemSkillContext, args.group_index as number, args.gem_name as string, args.level as number | undefined, args.quality as number | undefined, (args.quality_type ?? args.quality_id) as string | undefined, args.enabled as boolean | undefined);
  },
  set_gem_level: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleSetGemLevel(itemSkillContext, args.group_index as number, args.gem_index as number, args.level as number);
  },
  set_gem_quality: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleSetGemQuality(itemSkillContext, args.group_index as number, args.gem_index as number, args.quality as number, (args.quality_type ?? args.quality_id) as string | undefined);
  },
  remove_skill: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleRemoveSkill(itemSkillContext, args.group_index as number);
  },
  remove_gem: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleRemoveGem(itemSkillContext, args.group_index as number, args.gem_index as number);
  },
  toggle_socket_group: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleSetSocketGroupEnabled(
      itemSkillContext,
      args.group_index as number,
      args.enabled as boolean,
      args.include_in_full_dps as boolean | undefined,
      args.count as number | undefined,
    );
  },
  toggle_gem: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleSetGemEnabled(itemSkillContext, args.group_index as number, args.gem_index as number, args.enabled as boolean);
  },
  list_spectres: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleListSpectres(itemSkillContext, args?.search as string | undefined);
  },
  set_spectres: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleSetSpectres(
      itemSkillContext,
      args.spectres as string[],
      args.mode as "replace" | "add" | undefined,
    );
  },
  setup_skill_with_gems: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    // Schema exposes active_gem (string) + support_gems (string[]), build the gems array here
    const activeGemName = args.active_gem as string | undefined;
    const supportGemNames = args.support_gems as string[] | undefined;
    if (!activeGemName) throw new Error("active_gem is required");
    const gemsArray: Array<{name: string}> = [
      { name: activeGemName },
      ...(supportGemNames || []).map((n: string) => ({ name: n })),
    ];
    return await handleSetupSkillWithGems(
      itemSkillContext,
      gemsArray,
      args.label as string | undefined,
      args.slot as string | undefined,
      args.enabled as boolean | undefined,
      args.include_in_full_dps as boolean | undefined
    );
  },
  add_multiple_items: async (args, deps, ctx) => {
    const { itemSkillContext } = ctx;
    return await handleAddMultipleItems(
      itemSkillContext,
      args.items as Array<{item_text: string; slot_name?: string}>
    );
  },
  // Phase 6: Build Optimization tools
  analyze_defenses: async (args, deps, ctx) => {
    const { optimizationContext } = ctx;
    return await handleAnalyzeDefenses(optimizationContext, args?.build_name as string | undefined, args?.sweep_resistances as boolean | undefined);
  },
  suggest_optimal_nodes: async (args, deps, ctx) => {
    const { optimizationContext } = ctx;
    return await handleSuggestOptimalNodes(
      optimizationContext,
      args.build_name as string,
      args.goal as string,
      (args.points_available || args.max_points) as number | undefined
    );
  },
  optimize_tree: async (args, deps, ctx) => {
    const { optimizationContext } = ctx;
    return await handleOptimizeTree(
      optimizationContext,
      args.build_name as string,
      args.goal as string,
      args.max_points as number | undefined,
      args.max_iterations as number | undefined,
      args.constraints as OptimizationConstraints | undefined
    );
  },
  analyze_items: async (args, deps, ctx) => {
    const advancedOptContext = deps.contextBuilder.buildAdvancedOptimizationContext();
    return await handleAnalyzeItems(
      advancedOptContext,
      args?.build_name as string | undefined
    );
  },
  optimize_skill_links: async (args, deps, ctx) => {
    const skillLinkContext = deps.contextBuilder.buildAdvancedOptimizationContext();
    return await handleOptimizeSkillLinks(
      skillLinkContext,
      args?.build_name as string | undefined
    );
  },
  create_budget_build: async (args, deps, ctx) => {
    const budgetBuildContext = deps.contextBuilder.buildAdvancedOptimizationContext();
    return await handleCreateBudgetBuild(
      budgetBuildContext,
      args.build_name as string,
      (args.budget_tier || 'league-start') as string
    );
  },
  // Phase 7: Build Validation
  validate_build: async (args, deps, ctx) => {
    const validationContext = deps.contextBuilder.buildValidationContext();
    return await handleValidateBuild(validationContext, {
      build_name: args?.build_name as string | undefined,
    });
  },
  // Phase 8: Export and Persistence Tools
  export_build: async (args, deps, ctx) => {
    const { exportContext } = ctx;
    return await handleExportBuild(exportContext, {
      build_name: args.build_name as string,
      output_name: args.output_name as string,
      output_directory: args.output_directory as string | undefined,
      overwrite: args.overwrite as boolean | undefined,
      notes: args.notes as string | undefined,
    });
  },
  save_tree: async (args, deps, ctx) => {
    const { exportContext } = ctx;
    return await handleSaveTree(exportContext, {
      build_name: args.build_name as string,
      nodes: args.nodes as string[],
      mastery_effects: args.mastery_effects as Record<string, number> | undefined,
      backup: args.backup as boolean | undefined,
    });
  },
  snapshot_build: async (args, deps, ctx) => {
    const { exportContext } = ctx;
    return await handleSnapshotBuild(exportContext, {
      build_name: args.build_name as string,
      description: args.description as string | undefined,
      tag: args.tag as string | undefined,
    });
  },
  list_snapshots: async (args, deps, ctx) => {
    const { exportContext } = ctx;
    return await handleListSnapshots(exportContext, {
      build_name: args.build_name as string,
      limit: args.limit as number | undefined,
      tag_filter: args.tag_filter as string | undefined,
    });
  },
  restore_snapshot: async (args, deps, ctx) => {
    const { exportContext } = ctx;
    return await handleRestoreSnapshot(exportContext, {
      build_name: args.build_name as string,
      snapshot_id: args.snapshot_id as string,
      backup_current: args.backup_current as boolean | undefined,
    });
  },
  export_build_summary: async (args, deps, ctx) => {
    return await handleExportBuildSummary(deps.contextBuilder.buildExportContext());
  },
  // Skill Gem Analysis Tools (Phase 11)
  analyze_skill_links: async (args, deps, ctx) => {
    const { skillGemContext } = ctx;
    return await handleAnalyzeSkillLinks(skillGemContext, args);
  },
  suggest_support_gems: async (args, deps, ctx) => {
    const { skillGemContext } = ctx;
    return await handleSuggestSupportGems(skillGemContext, args);
  },
  compare_gem_setups: async (args, deps, ctx) => {
    const { skillGemContext } = ctx;
    return await handleCompareGemSetups(skillGemContext, {
      build_name: args.build_name as string,
      skill_index: args.skill_index as number | undefined,
      setups: args.setups as Array<{ name: string; gems: string[] }>,
    });
  },
  validate_gem_quality: async (args, deps, ctx) => {
    const { skillGemContext } = ctx;
    return await handleValidateGemQuality(skillGemContext, args);
  },
  find_optimal_links: async (args, deps, ctx) => {
    const { skillGemContext } = ctx;
    return await handleFindOptimalLinks(skillGemContext, {
      build_name: args.build_name as string,
      skill_index: args.skill_index as number | undefined,
      link_count: args.link_count as number,
      budget: args.budget as "league_start" | "mid_league" | "endgame" | undefined,
      optimize_for: args.optimize_for as "dps" | "clear_speed" | "bossing" | "defense" | undefined,
    });
  },
  // ========================================
  // Trade API Tools
  // ========================================
  generate_trade_urls: async (args, deps, ctx) => {
    return await handleGenerateTradeUrls(
      {
        league: resolveLeague(args.league as string | undefined),
        slots: args.slots as string[] | undefined,
        items: args.items as any,
        out_file: args.out_file as string | undefined,
        use_api: args.use_api as boolean | undefined,
        include_mods: args.include_mods as boolean | undefined,
        min_roll_pct: args.min_roll_pct as number | undefined,
      },
      {
        statMapper: deps.statMapper || undefined,
        getLuaClient: deps.getLuaClient,
        ensureLuaClient: deps.ensureLuaClient,
        tradeClient: deps.tradeClient || undefined,
      }
    );
  },
  decode_trade_url: async (args, deps, ctx) => {
    return await handleDecodeTradeUrl({
      url: args.url as string | undefined,
      payload: args.payload as string | undefined,
    });
  },
  generate_trade_url: async (args, deps, ctx) => {
    return await handleGenerateTradeUrl(
      {
        league: resolveLeague(args.league as string | undefined),
        query: args.query as Record<string, unknown> | undefined,
        item_name: args.item_name as string | undefined,
        item_type: args.item_type as string | undefined,
        category: args.category as string | undefined,
        rarity: args.rarity as any,
        min_links: args.min_links as number | undefined,
        stats: args.stats as any,
        online_only: args.online_only as boolean | undefined,
        item_slot: args.item_slot as string | undefined,
        item_text: args.item_text as string | undefined,
        min_roll_pct: args.min_roll_pct as number | undefined,
        same_base: args.same_base as boolean | undefined,
        corrupted: args.corrupted as boolean | undefined,
        use_api: args.use_api as boolean | undefined,
        needs: args.needs as any,
        or_mode: args.or_mode as boolean | undefined,
      },
      {
        statMapper: deps.statMapper || undefined,
        getLuaClient: deps.getLuaClient,
        ensureLuaClient: deps.ensureLuaClient,
        tradeClient: deps.tradeClient || undefined,
      }
    );
  },
  search_trade_listings: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      ninjaClient: deps.ninjaClient
    };
    const merged = { ...args, league: resolveLeague(args.league as string | undefined) };
    return await handleSearchTradeListings(tradeContext, merged as any);
  },
  trade_rate_limit: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      ninjaClient: deps.ninjaClient
    };
    return await handleTradeRateLimit(tradeContext);
  },
  search_trade_items: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      ninjaClient: deps.ninjaClient
    };
    const merged = { ...args, league: resolveLeague(args.league as string | undefined) };
    return await handleSearchTradeItems(tradeContext, merged as any);
  },
  find_weighted_trade_items: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    if (!args || !args.slot) {
      throw new Error("Missing required argument: slot");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      ninjaClient: deps.ninjaClient,
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    };
    const merged = { ...args, league: resolveLeague(args.league as string | undefined) };
    return await handleFindWeightedTradeItems(tradeContext, merged as any);
  },
  get_item_price: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      ninjaClient: deps.ninjaClient
    };
    return await handleGetItemPrice(tradeContext, {
      item_name: args.item_name as string,
      league: args.league as string | undefined,
      item_type: args.item_type as string | undefined,
      rarity: args.rarity as "unique" | "rare" | "magic" | "normal" | undefined,
    });
  },
  get_leagues: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      ninjaClient: deps.ninjaClient
    };
    return await handleGetLeagues(tradeContext);
  },
  get_active_leagues: async (args, deps, ctx) => {
    return await handleGetActiveLeagues({ tradeClient: deps.tradeClient ?? null });
  },
  search_stats: async (args, deps, ctx) => {
    if (!deps.tradeClient || !deps.statMapper) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper,
      ninjaClient: deps.ninjaClient
    };
    return await handleSearchStats(tradeContext, {
      query: args.query as string,
      limit: args.limit as number | undefined,
    });
  },
  find_item_upgrades: async (args, deps, ctx) => {
    return await handleFindItemUpgradesNew(
      { getLuaClient: deps.getLuaClient },
      args as any
    );
  },
  compare_trade_items: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      recommendationEngine: deps.recommendationEngine || undefined,
      ninjaClient: deps.ninjaClient
    };
    return await handleCompareTradeItems(tradeContext, args as any);
  },
  search_cluster_jewels: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const tradeContext = {
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      ninjaClient: deps.ninjaClient
    };
    return await handleSearchClusterJewels(tradeContext, args as any);
  },
  generate_shopping_list: async (args, deps, ctx) => {
    if (!deps.tradeClient) {
      throw new Error("Trade API is not enabled. Set POE_TRADE_ENABLED=true to enable.");
    }
    const shoppingContext = {
      buildService: deps.contextBuilder.buildHandlerContext().buildService,
      tradeClient: deps.tradeClient,
      statMapper: deps.statMapper || undefined,
      ninjaClient: deps.ninjaClient
    };
    return await handleGenerateShoppingList(shoppingContext, {
      build_name: args.build_name as string,
      league: resolveLeague(args.league as string | undefined),
      budget: args.budget as 'budget' | 'medium' | 'endgame' | undefined
    });
  },
  // ========================================
  // poe.ninja API Tools
  // ========================================
  get_currency_rates: async (args, deps, ctx) => {
    const ninjaContext = {
      ninjaClient: deps.ninjaClient
    };
    const merged = { ...(args ?? {}), league: resolveLeague(args?.league as string | undefined) };
    return await handleGetCurrencyRates(ninjaContext, merged as any);
  },
  find_arbitrage: async (args, deps, ctx) => {
    const ninjaContext = {
      ninjaClient: deps.ninjaClient
    };
    const merged = { ...(args ?? {}), league: resolveLeague(args?.league as string | undefined) };
    return await handleFindArbitrage(ninjaContext, merged as any);
  },
  calculate_trading_profit: async (args, deps, ctx) => {
    const ninjaContext = {
      ninjaClient: deps.ninjaClient
    };
    const merged = { ...args, league: resolveLeague(args.league as string | undefined) };
    return await handleCalculateTradingProfit(ninjaContext, merged as any);
  },
  // Build Goals Tools
  get_pob_warnings: async (args, deps, ctx) => {
    const warningsContext = {
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    };
    return await handleGetPobWarnings(warningsContext);
  },
  get_build_issues: async (args, deps, ctx) => {
    const goalsContext = {
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    };
    const { issues, stats } = await handleGetBuildIssues(goalsContext);
    return formatIssuesResponse(issues, stats);
  },
  get_passive_upgrades: async (args, deps, ctx) => {
    const upgradesContext = {
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    };
    const focus = (args?.focus as 'dps' | 'defence' | 'both') || 'both';
    const maxResults = (args?.max_results as number) || 10;
    return await handleGetPassiveUpgrades(upgradesContext, focus, maxResults);
  },
  find_best_anointment: async (args, deps, ctx) => {
    if (!args || typeof args.slot !== 'string') {
      throw new Error('find_best_anointment requires a "slot" argument');
    }
    const anointContext = {
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    };
    return await handleFindBestAnointment(anointContext, {
      slot: args.slot as string,
      focus: args.focus as 'dps' | 'defence' | 'both' | undefined,
      max_results: args.max_results as number | undefined,
    });
  },
  analyze_build_cluster_jewels: async (args, deps, ctx) => {
    return await handleAnalyzeBuildClusterJewels({
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    });
  },
  suggest_watchers_eye: async (args, deps, ctx) => {
    return await handleSuggestWatchersEye({
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    });
  },
  check_boss_readiness: async (args, deps, ctx) => {
    if (!args?.boss) throw new Error("Missing boss name");
    return await handleCheckBossReadiness(
      { getLuaClient: deps.getLuaClient, ensureLuaClient: deps.ensureLuaClient },
      args.boss as string
    );
  },
  plan_leveling: async (args, deps, ctx) => {
    return await handlePlanLeveling(
      { getLuaClient: deps.getLuaClient, ensureLuaClient: deps.ensureLuaClient, buildService: deps.contextBuilder.buildHandlerContext().buildService },
      args || {}
    );
  },
  suggest_masteries: async (args, deps, ctx) => {
    return await handleSuggestMasteries({
      getLuaClient: deps.getLuaClient,
      ensureLuaClient: deps.ensureLuaClient,
    });
  },
  get_build_notes: async (args, deps, ctx) => {
    if (!args?.build_name) throw new Error("Missing build_name");
    return await handleGetBuildNotes(deps.contextBuilder.buildHandlerContext(), args.build_name as string);
  },
  set_build_notes: async (args, deps, ctx) => {
    if (!args?.build_name) throw new Error("Missing build_name");
    if (args?.notes == null) throw new Error("Missing notes");
    return await handleSetBuildNotes(deps.contextBuilder.buildHandlerContext(), args.build_name as string, args.notes as string);
  },
  gem_upgrade_path: async (args, deps, ctx) => {
    return await handleGemUpgradePath(
      deps.contextBuilder.buildSkillGemContext(),
      args || {}
    );
  },
  suggest_crafting: async (args, deps, ctx) => {
    const craftingContext = {
      getLuaClient: deps.getLuaClient,
      ninjaClient: deps.ninjaClient,
    };
    return await handleSuggestCrafting(craftingContext, args as any);
  },
};

export async function routeToolCall(
  name: string,
  args: Record<string, unknown> | undefined,
  deps: ToolRouterDependencies
): ToolResponse {
  // Check tool gate first
  deps.toolGate.checkGate(name);

  // Validate declared-required arguments BEFORE dispatch.
  //
  // Without this, a missing required argument arrives as `undefined`, the handler
  // runs regardless, and the tool reports SUCCESS while having done nothing — the
  // worst failure mode a tool can have, because the caller believes the result.
  // Observed twice: add_item (called with `slot`, which is not the parameter name —
  // the real one is `slot_name` — so nothing was equipped yet it answered
  // "✅ Item added → Gloves"), and lua_save_build (reported a config update with
  // every field `undefined`).
  //
  // A misspelled or renamed parameter is the usual cause, so surface any argument
  // the schema doesn't declare: that is the clue which turns a baffling no-op into
  // an obvious typo. Unknown args are only *reported*, never rejected — some
  // handlers legitimately read args the schema omits (e.g. add_item's
  // `no_auto_equip`), and rejecting those would break working calls.
  const spec = getArgSpecByTool().get(name);
  if (spec && spec.required.length > 0) {
    const missing = spec.required.filter((key) => args?.[key] === undefined);
    if (missing.length > 0) {
      const extras = Object.keys(args ?? {}).filter((key) => !spec.declared.has(key));
      throw new Error(
        `${name}: missing required argument${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.` +
          (extras.length > 0
            ? ` Also received undeclared argument${extras.length > 1 ? "s" : ""}: ${extras.join(", ")}` +
              ` — likely a name mismatch. Declared: ${[...spec.declared].join(", ")}.`
            : ""),
      );
    }
  }

  // Auto-switch the visible PoB tab BEFORE a mutating op, so a human watching the
  // GUI sees the change land in real time. TCP/GUI only; skipped in headless mode
  // or when no live client is connected. Purely cosmetic — never fatal.
  const autoView = AUTO_VIEW_BY_TOOL[name];
  if (autoView) {
    const liveClient = deps.getLuaClient();
    if (liveClient instanceof PoBLuaTcpClient) {
      try {
        await liveClient.setViewMode(autoView);
      } catch {
        /* view switch is cosmetic — ignore failures */
      }
    }
  }

  const handler = Object.prototype.hasOwnProperty.call(TOOL_HANDLERS, name) ? TOOL_HANDLERS[name] : undefined;
  if (!handler) {
    throw new Error(`Unknown tool: ${name}`);
  }
  return await handler(args ?? {}, deps, makeContexts(deps));
}
