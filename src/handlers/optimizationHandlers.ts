import { resolveBuildDps } from "../utils/buildDps.js";
import type { AnyLuaClient } from "../pobLuaBridge.js";
import type { BuildService } from "../services/buildService.js";
import type { TreeService } from "../services/treeService.js";
import type { OptimizationConstraints } from "../types/optimization.js";
import { DEFENSIVE_STAT_FIELDS, MAX_HIT_STAT_FIELDS, analyzeDefenses, formatDefensiveAnalysis, formatResistanceSweep } from "../defensiveAnalyzer.js";
import { runResistanceSweep } from "../services/resistanceSweep.js";
import { wrapHandler } from "../utils/errorHandling.js";
import { openNamedBuild } from "../utils/liveBuild.js";

/** Life + Energy Shield + Ward of PoB's blank level 1 character. */
const BLANK_CHARACTER_POOL = 60;

export interface OptimizationHandlerContext {
  buildService: BuildService;
  treeService: TreeService;
  pobDirectory: string;
  getLuaClient: () => AnyLuaClient | null;
  ensureLuaClient: () => Promise<void>;
}

export async function handleAnalyzeDefenses(
  context: OptimizationHandlerContext,
  buildName?: string,
  sweepResistances?: boolean
) {
  return wrapHandler('analyze defenses', async () => {

    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized.');
    }

    // Keeps the live state (unsaved edits included) when this build is already open;
    // errors on a name with no file instead of analysing whichever build is open.
    const opened = await openNamedBuild(luaClient, context.pobDirectory, buildName, { replaceOpen: true });
    if (!buildName) buildName = opened.openName || 'the open build';

    // The default stat set has no *MaximumHitTaken, so ask for those by name and
    // merge: the binding damage type is invisible without them.
    const stats = {
      ...(await luaClient.getStats()),
      ...(await luaClient.getStats([...DEFENSIVE_STAT_FIELDS, ...MAX_HIT_STAT_FIELDS])),
    };

    // Guard on the whole pool, not Life: PoB's blank level 1 character has 60 Life
    // and nothing else, but a Chaos Inoculation build has 1 Life and its pool as
    // Energy Shield, and was rejected as "empty". (Upstream 1d57716 / 8791550.)
    const effectivePool = (Number(stats.Life) || 0) + (Number(stats.EnergyShield) || 0) + (Number(stats.Ward) || 0);
    if (effectivePool <= BLANK_CHARACTER_POOL) {
      throw new Error(
        `Build "${buildName}" appears to be in default/empty state. The build may not have loaded correctly.`
      );
    }

    // Collect active spec / item set context for the header
    let contextHeader = `Analyzing: ${buildName}`;
    try {
      const specsResult = await luaClient.listSpecs();
      const itemSetsResult = await luaClient.listItemSets();
      const activeSpec = specsResult?.specs?.find((s: any) => s.active);
      const activeItemSet = itemSetsResult?.itemSets?.find((s: any) => s.active);
      const parts: string[] = [];
      if (activeSpec && specsResult?.specs?.length > 1) {
        parts.push(`Spec ${activeSpec.index}/${specsResult.specs.length}: "${activeSpec.title}" (${activeSpec.nodeCount} nodes)`);
      }
      if (activeItemSet && itemSetsResult?.itemSets?.length > 1) {
        parts.push(`Item Set ${activeItemSet.id}/${itemSetsResult.itemSets.length}: "${activeItemSet.title}"`);
      }
      if (parts.length > 0) {
        contextHeader += `\n[${parts.join(' | ')}]`;
      }
    } catch { /* advisory only */ }

    // Analyze defenses
    const analysis = analyzeDefenses(stats);

    let text = `${contextHeader}\n\n`;
    text += formatDefensiveAnalysis(analysis);

    if (sweepResistances) {
      const { binding, resistedBinding } = analysis.maxHits;
      if (!resistedBinding) {
        text += '\n**Resistance Sweep:** skipped. PoB reported no resisted max hit to sweep against.\n';
      } else {
        // The analysis is already in hand; a failed sweep must not discard it.
        let sweep: Awaited<ReturnType<typeof runResistanceSweep>>;
        try {
          sweep = await runResistanceSweep(luaClient as any, resistedBinding.type);
        } catch (error) {
          sweep = { note: `Sweep failed: ${error instanceof Error ? error.message : String(error)}` };
        }
        if (sweep.summary) text += `\n${formatResistanceSweep(sweep.summary)}\n`;
        if (sweep.summary && binding?.type === 'Physical') {
          text += `\nPhysical still owns the overall floor at ${Math.round(binding.maxHit).toLocaleString("en-US")}. ` +
            'This sweep ranks resistance purchases against each other, not against what kills you first.\n';
        }
        if (sweep.note) text += `\n${sweep.note}\n`;
      }
    }

    return {
      content: [
        {
          type: "text" as const,
          text,
        },
      ],
    };
  });
}

export async function handleSuggestOptimalNodes(
  context: OptimizationHandlerContext,
  buildName: string,
  goalString: string,
  pointsAvailable?: number
) {
  return wrapHandler('suggest optimal nodes', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    // No name: use the open build. A name with no file is an error rather than a
    // silent analysis of whichever build is open.
    if (buildName) {
      await openNamedBuild(luaClient, context.pobDirectory, buildName, { replaceOpen: true });
    }

    const points = pointsAvailable || 10;

    // Detect build archetype from active skills to improve relevance
    let buildKeywords: string[] = [];
    try {
      const skills = await luaClient.getSkills();
      const allGemNames: string[] = [];
      if (skills && skills.groups) {
        for (const group of skills.groups) {
          for (const gem of (group.gems || [])) {
            if (gem.name) allGemNames.push(gem.name.toLowerCase());
          }
        }
      }
      const gemText = allGemNames.join(' ');
      // Detect archetypes from gem names and inject relevant keywords
      if (gemText.includes('minion') || gemText.includes('summon') || gemText.includes('golem') || gemText.includes('skeleton') || gemText.includes('zombie')) {
        buildKeywords.push('minion');
      }
      if (gemText.includes('lightning') || gemText.includes('thunder') || gemText.includes('storm') || gemText.includes('arc ')) {
        buildKeywords.push('lightning');
      }
      if (gemText.includes('fire') || gemText.includes('flame') || gemText.includes('ignite') || gemText.includes('burning')) {
        buildKeywords.push('fire');
      }
      if (gemText.includes('cold') || gemText.includes('ice') || gemText.includes('freeze') || gemText.includes('frost')) {
        buildKeywords.push('cold');
      }
      if (gemText.includes('chaos') || gemText.includes('poison') || gemText.includes('blight')) {
        buildKeywords.push('chaos');
      }
      if (gemText.includes('spell') || gemText.includes('arcane') || gemText.includes('cast')) {
        buildKeywords.push('spell');
      }
      if (!gemText.includes('summon') && !gemText.includes('minion') &&
          (gemText.includes('strike') || gemText.includes('slash') || gemText.includes('attack'))) {
        buildKeywords.push('attack');
      }
    } catch {}

    // Map goal to search keywords, prioritising build archetype
    const goalKeywords: Record<string, string[]> = {
      damage: buildKeywords.length > 0
        ? [...buildKeywords.map(k => `${k} damage`), 'damage', 'critical']
        : ['damage', 'critical', 'elemental', 'spell'],
      dps: buildKeywords.length > 0
        ? [...buildKeywords, 'cast speed', 'critical']
        : ['damage', 'critical', 'cast speed'],
      defense: ['life', 'armour', 'evasion', 'block', 'energy shield'],
      life: ['life', 'maximum life', 'life regeneration'],
      es: ['energy shield', 'maximum energy shield'],
      resist: ['resistance', 'elemental resistance'],
      speed: ['attack speed', 'cast speed', 'movement speed'],
    };

    const goal = goalString.toLowerCase();
    const keywords = goalKeywords[goal] || (buildKeywords.length > 0 ? [...buildKeywords, goal] : [goal]);

    // Search for relevant notable/keystone nodes
    let allNodes: any[] = [];
    for (const keyword of keywords.slice(0, 3)) {
      try {
        const results = await luaClient.searchNodes({
          keyword,
          nodeType: 'notable',
          maxResults: 10,
          includeAllocated: false,
        });
        if (results && results.nodes) {
          allNodes.push(...results.nodes);
        }
      } catch {}
    }

    // Also search for keystones
    try {
      const keystoneResults = await luaClient.searchNodes({
        keyword: keywords[0],
        nodeType: 'keystone',
        maxResults: 5,
        includeAllocated: false,
      });
      if (keystoneResults && keystoneResults.nodes) {
        allNodes.push(...keystoneResults.nodes);
      }
    } catch {}

    // Deduplicate by id
    const seen = new Set<string>();
    const uniqueNodes = allNodes.filter(n => {
      const id = String(n.id);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });

    // Get current stats for context
    const stats = await luaClient.getStats();

    let text = `=== Suggested Nodes for Goal: ${goalString} ===\n\n`;
    text += `Build: ${buildName}\n`;
    text += `Points to spend: ${points}\n\n`;

    // Show current relevant stats
    if (goal === 'life' || goal === 'defense') {
      text += `Current Life: ${stats.Life || 'N/A'}\n`;
    }
    if (goal === 'damage' || goal === 'dps') {
      const current = resolveBuildDps(stats);
      text += `Current ${current.label}: ${current.value ? Math.round(current.value).toLocaleString("en-US") : 'N/A'}\n`;
    }
    if (goal === 'es') {
      text += `Current Energy Shield: ${stats.EnergyShield || 'N/A'}\n`;
    }
    text += '\n';

    if (uniqueNodes.length === 0) {
      text += `No unallocated nodes found matching "${goalString}".\n`;
      text += `Try a different goal: damage, defense, life, es, resist, speed\n`;
    } else {
      text += `**Recommended Nodes (top ${Math.min(uniqueNodes.length, points)} unallocated):**\n\n`;
      for (const node of uniqueNodes.slice(0, points)) {
        const typeTag = node.type === 'keystone' ? ' [KEYSTONE]' : node.type === 'notable' ? ' [Notable]' : '';
        text += `**${node.name}**${typeTag}\n`;
        text += `  Node ID: ${node.id}\n`;
        if (node.stats && node.stats.length > 0) {
          for (const stat of node.stats.slice(0, 3)) {
            text += `  - ${stat}\n`;
          }
        }
        text += '\n';
      }
      text += `\n💡 Use get_nearby_nodes to find nodes reachable from your current tree.\n`;
      text += `💡 Use lua_set_tree with updated node IDs to apply changes.\n`;
    }

    return {
      content: [{ type: "text" as const, text }],
    };
  });
}

export async function handleOptimizeTree(
  context: OptimizationHandlerContext,
  buildName: string,
  goalString: string,
  maxPoints?: number,
  maxIterations?: number,
  constraints?: OptimizationConstraints
) {
  return wrapHandler('optimize tree', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    // No name: use the open build. A name with no file is an error.
    if (buildName) {
      await openNamedBuild(luaClient, context.pobDirectory, buildName, { replaceOpen: true });
    }

    const points = maxPoints || 10;
    const goal = (goalString || 'balanced').toLowerCase();

    // Get current stats
    const stats = await luaClient.getStats();

    // Get allocated nodes count
    const tree = await luaClient.getTree();
    const allocatedCount = tree?.nodes?.length || 0;

    // Get nearby notable/keystone recommendations via TreeService
    // For in-memory builds (no file on disk), fall back to the node IDs from the Lua bridge
    let allocatedNodes: Set<string>;
    let treeData: any;
    try {
      const build = await context.buildService.readBuild(buildName);
      const allocatedNodeIds = context.buildService.parseAllocatedNodes(build);
      allocatedNodes = new Set<string>(allocatedNodeIds);
      const treeVersion = context.buildService.extractBuildVersion(build);
      treeData = await context.treeService.getTreeData(treeVersion);
    } catch {
      // Build not on disk — use node IDs already loaded from Lua bridge
      const luaNodeIds: string[] = tree?.nodes?.map((n: any) => String(n.id ?? n)) ?? [];
      allocatedNodes = new Set<string>(luaNodeIds);
      treeData = await context.treeService.getTreeData(undefined);
    }

    // Get nearby nodes within reach
    const goalFilter = goal === 'damage' || goal === 'dps' ? 'damage' :
                       goal === 'defense' ? 'life' :
                       goal === 'life' ? 'life' :
                       goal === 'es' ? 'energy shield' :
                       undefined;

    const nearbyNodes = context.treeService.findNearbyNodes(allocatedNodes, treeData, 3, goalFilter);

    let text = `=== Tree Optimization: ${buildName} ===\n\n`;
    text += `Goal: ${goalString}\n`;
    text += `Points to optimize: ${points}\n`;
    text += `Currently allocated: ${allocatedCount} nodes\n\n`;

    // Current stats summary
    text += `=== Current Stats ===\n`;
    text += `Life: ${stats.Life || 'N/A'}\n`;
    text += `Energy Shield: ${stats.EnergyShield || 'N/A'}\n`;
    const buildDps = resolveBuildDps(stats);
    text += `${buildDps.label}: ${buildDps.value ? Math.round(buildDps.value).toLocaleString("en-US") : 'N/A'}\n`;
    text += `Fire/Cold/Lightning Resist: ${stats.FireResist || 0}%/${stats.ColdResist || 0}%/${stats.LightningResist || 0}%\n\n`;

    // Recommendations based on nearby nodes
    if (nearbyNodes.length > 0) {
      text += `=== Recommended Allocations (within 3 nodes) ===\n\n`;
      let count = 0;
      for (const { node, nodeId } of nearbyNodes.slice(0, points)) {
        const typeTag = node.isKeystone ? ' [KEYSTONE]' : node.isNotable ? ' [Notable]' : '';
        text += `${count + 1}. **${node.name || 'Unnamed'}**${typeTag} [${nodeId}]\n`;
        if (node.stats && node.stats.length > 0) {
          for (const stat of (node.stats as string[]).slice(0, 2)) {
            text += `   - ${stat}\n`;
          }
        }
        count++;
      }
      text += `\n💡 Use lua_set_tree with the node IDs to apply changes.\n`;
    } else {
      text += `No nearby nodes found matching the goal "${goalString}".\n`;
      text += `Try get_nearby_nodes for unfiltered nearby node suggestions.\n`;
    }

    // This tool only suggests nodes to ADD, so nothing is ever removed (protected
    // nodes are safe by construction) and the suggestions are not simulated, so
    // minimum Life/ES are not checked. Say so rather than claim they were applied.
    if (constraints && (constraints.minLife || constraints.minES || constraints.protectedNodes?.length)) {
      text += `\n=== Constraints ===\n`;
      if (constraints.protectedNodes?.length) text += `- Protected nodes (${constraints.protectedNodes.join(', ')}): kept — this tool only suggests additions.\n`;
      if (constraints.minLife || constraints.minES) {
        text += `- Minimum Life/ES NOT checked: suggestions are not simulated. Sim them (lua_set_tree / update_tree_delta, then lua_get_stats) before applying.\n`;
      }
    }

    return {
      content: [{ type: "text" as const, text }],
    };
  });
}
