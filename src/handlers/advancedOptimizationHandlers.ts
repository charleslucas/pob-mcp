import type { AnyLuaClient } from "../pobLuaBridge.js";
import { parsePobItemText, type BuildService } from "../services/buildService.js";
import {
  analyzeEquippedItems,
  formatItemAnalysis,
  inferBuildArchetype,
  type BuildStats,
} from "../itemAnalyzer.js";
import {
  analyzeSkillSetup,
  formatSkillOptimization,
  type SkillGroup,
} from "../skillLinkOptimizer.js";
import { BuildNotFoundError, openNamedBuild } from "../utils/liveBuild.js";
import { resolveBuildDps } from "../utils/buildDps.js";

export interface AdvancedOptimizationContext {
  buildService: BuildService;
  pobDirectory: string;
  getLuaClient: () => AnyLuaClient | null;
  ensureLuaClient: () => Promise<void>;
}

/**
 * Whether PoB's open build is the one to read. A named build is opened only when
 * PoB has nothing open; if a different build is open, it is left alone and the
 * caller reads the saved file (setNote explains why). An unknown name is an error.
 */
async function canUseLiveBuild(
  context: AdvancedOptimizationContext,
  luaClient: AnyLuaClient,
  buildName: string | undefined,
  setNote: (note: string) => void
): Promise<boolean> {
  if (!buildName) return true;
  try {
    const opened = await openNamedBuild(luaClient, context.pobDirectory, buildName, { replaceOpen: false });
    if (opened.status === 'other-open') {
      setNote(`Note: PoB has a different build open ("${opened.openName}"), so this reads the saved file. Open "${buildName}" in PoB for live data.\n\n`);
      return false;
    }
    return true;
  } catch (err) {
    if (err instanceof BuildNotFoundError) throw err;
    return false;
  }
}

/**
 * Analyze equipped items and suggest upgrades
 */
export async function handleAnalyzeItems(
  context: AdvancedOptimizationContext,
  buildName?: string
) {
  try {
    let items: Array<{ slot: string; name?: string; baseName?: string; rarity?: string }> = [];
    let className: string | undefined;
    let ascendClassName: string | undefined;
    let stats: BuildStats | undefined;

    // Try to use Lua client for accurate data if available
    const luaClient = context.getLuaClient();

    let note = '';
    const useLua = luaClient ? await canUseLiveBuild(context, luaClient, buildName, (n) => { note = n; }) : false;

    if (luaClient && useLua) {
      try {
        const luaItems = await luaClient.getItems();
        items = luaItems.map((item) => ({
          slot: item.slot,
          name: item.name,
          baseName: item.baseName,
          rarity: item.rarity,
        }));

        // Get stats from Lua
        const luaStats = await luaClient.getStats();
        stats = {
          life: luaStats.Life,
          energyShield: luaStats.EnergyShield,
          evasion: luaStats.Evasion,
          armour: luaStats.Armour,
          dps: resolveBuildDps(luaStats).value,
          fireRes: luaStats['FireResist'],
          coldRes: luaStats['ColdResist'],
          lightningRes: luaStats['LightningResist'],
          chaosRes: luaStats['ChaosResist'],
        };

        // Get class info from tree
        const tree = await luaClient.getTree();
        const classNames = ['Scion', 'Marauder', 'Ranger', 'Witch', 'Duelist', 'Templar', 'Shadow'];
        className = classNames[tree.classId] || 'Unknown';
      } catch (error) {
        if (!buildName) {
          throw new Error(
            'No build loaded in Lua client and no build_name provided. Load a build first or provide build_name.'
          );
        }
        // Fall through to XML parsing below
      }
    }

    // Fall back to XML if no Lua data
    if (items.length === 0 && buildName) {
      const build = await context.buildService.readBuild(buildName);

      className = className || build.Build?.className;
      ascendClassName = build.Build?.ascendClassName;

      // Extract items from XML: the active item set's slots point at <Item id=...>
      // elements by itemId (0 = empty), whether PoB wrote one set or several.
      const itemSet = context.buildService.getActiveItemSet(build);
      if (itemSet?.Slot) {
        const slots: any[] = Array.isArray(itemSet.Slot) ? itemSet.Slot : [itemSet.Slot];
        const textById = context.buildService.getItemTextById(build);
        items = slots.flatMap((slot) => {
          const text = textById.get(String(slot.itemId ?? ''));
          if (!slot.name || !text) return [];
          const parsed = parsePobItemText(text);
          return [{
            slot: String(slot.name),
            name: parsed.name || '(empty)',
            baseName: parsed.baseType || undefined,
            rarity: parsed.rarity || undefined,
          }];
        });
      }

      // Extract stats from XML
      if (!stats && build.Build?.PlayerStat) {
        const statsArray = Array.isArray(build.Build.PlayerStat)
          ? build.Build.PlayerStat
          : [build.Build.PlayerStat];

        const saved: Record<string, number> = {};
        for (const stat of statsArray) {
          if (stat?.stat) saved[String(stat.stat).replace(/\s+/g, '')] = parseFloat(stat.value) || 0;
        }
        // Same fields the live path fills, from PoB's saved stat names.
        stats = {
          life: saved.Life,
          energyShield: saved.EnergyShield,
          evasion: saved.Evasion,
          armour: saved.Armour,
          dps: resolveBuildDps(saved).value,
          fireRes: saved.FireResist,
          coldRes: saved.ColdResist,
          lightningRes: saved.LightningResist,
          chaosRes: saved.ChaosResist,
        };
      }
    }

    // Analyze items
    const analysis = analyzeEquippedItems(items, className, ascendClassName, stats);
    const formatted = formatItemAnalysis(analysis);

    return {
      content: [
        {
          type: "text" as const,
          text: note + formatted,
        },
      ],
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to analyze items: ${errorMsg}`);
  }
}

/**
 * Analyze skill links and suggest optimizations
 */
export async function handleOptimizeSkillLinks(
  context: AdvancedOptimizationContext,
  buildName?: string
) {
  try {
    let skillGroups: SkillGroup[] = [];
    let buildArchetype = 'unknown';

    // Try Lua client first for accurate data
    const luaClient = context.getLuaClient();

    let note = '';
    const useLua = luaClient ? await canUseLiveBuild(context, luaClient, buildName, (n) => { note = n; }) : false;

    if (luaClient && useLua) {
      try {
        const skillData = await luaClient.getSkills();

        if (skillData && skillData.groups) {
          skillGroups = skillData.groups.map((group: any) => ({
            index: group.index,
            label: group.label,
            slot: group.slot,
            enabled: group.enabled,
            isMainSkill: group.index === skillData.mainSocketGroup,
            gems: group.gems || group.skills?.map((skillName: string) => ({ name: skillName })) || [],
            includeInFullDPS: group.includeInFullDPS,
          }));
        }

        // Get build type from tree/stats
        const tree = await luaClient.getTree();
        const stats = await luaClient.getStats(['TotalDPS', 'Life', 'EnergyShield']);
        const classNames = ['Scion', 'Marauder', 'Ranger', 'Witch', 'Duelist', 'Templar', 'Shadow'];
        const className = classNames[tree.classId];

        buildArchetype = inferBuildArchetype(className, undefined, {
          life: stats.Life,
          energyShield: stats.EnergyShield,
          dps: stats.TotalDPS,
        });
      } catch (error) {
        if (!buildName) {
          throw new Error(
            'No build loaded in Lua client and no build_name provided. Load a build first or provide build_name.'
          );
        }
      }
    }

    // Fall back to XML if Lua data was unavailable
    if (buildName && skillGroups.length === 0) {
      const build = await context.buildService.readBuild(buildName);

      buildArchetype = inferBuildArchetype(
        build.Build?.className,
        build.Build?.ascendClassName
      );

      // Extract skills from XML
      const skills = context.buildService.getActiveSkills(build);
      if (skills.length > 0) {

        skillGroups = skills.map((skill: any, idx) => {
          const gems = Array.isArray(skill.Gem) ? skill.Gem : skill.Gem ? [skill.Gem] : [];

          return {
            index: idx + 1,
            label: skill.label,
            slot: skill.slot,
            enabled: skill.enabled !== 'false',
            isMainSkill: idx === 0, // Assume first is main
            gems: gems.map((gem: any) => ({
              name: gem.name || 'Unknown',
              level: parseInt(gem.level || '1', 10),
              quality: parseInt(gem.quality || '0', 10),
              enabled: gem.enabled !== 'false',
            })),
          };
        });
      }
    }

    if (skillGroups.length === 0) {
      return {
        content: [
          {
            type: "text" as const,
            text: "No skill groups found. Add skills to your build first.",
          },
        ],
      };
    }

    // Analyze skill setup
    const optimization = analyzeSkillSetup(skillGroups, buildArchetype);
    const formatted = formatSkillOptimization(optimization);

    return {
      content: [
        {
          type: "text" as const,
          text: note + formatted,
        },
      ],
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to optimize skill links: ${errorMsg}`);
  }
}

/**
 * Create a budget build from scratch based on requirements
 * This is a planning/guidance tool, not a full build generator
 */
export async function handleCreateBudgetBuild(
  context: AdvancedOptimizationContext,
  buildName: string,
  budgetTier: string = 'league-start'
) {
  try {
    // Map budget tier to internal level
    const budgetTierMap: Record<string, 'low' | 'medium' | 'high'> = {
      'league-start': 'low',
      'low': 'low',
      'medium': 'medium',
      'endgame': 'high',
      'high': 'high',
    };
    const budget_level = budgetTierMap[budgetTier] || 'low';

    // Read build info from XML
    const build = await context.buildService.readBuild(buildName);
    const class_name = build.Build?.className || 'Unknown';
    const ascendancy = build.Build?.ascendClassName;

    // Get main skill from first skill group
    let main_skill = 'your main skill';
    const skills = context.buildService.getActiveSkills(build);
    if (skills.length > 0) {
      const firstSkill = skills[0];
      if (firstSkill?.Gem) {
        const gems = Array.isArray(firstSkill.Gem) ? firstSkill.Gem : [firstSkill.Gem];
        const activeGem = gems.find((g: any) => g.enabled !== 'false' && !g.name?.includes('Support'));
        if (activeGem?.name) main_skill = activeGem.name;
      }
    }

    const outputLines: string[] = [
      '=== Budget Build Guide ===',
      '',
      `Build: ${buildName}`,
      `Class: ${class_name}${ascendancy ? ` (${ascendancy})` : ''}`,
      `Main Skill: ${main_skill}`,
      `Budget Tier: ${budgetTier}`,
      '',
      '=== Budget Guidelines ===',
    ];

    if (budget_level === 'low') {
      outputLines.push(
        '- Total budget: < 50 Chaos Orbs',
        '- Use mostly self-found or vendor recipe items',
        '- Focus on life/resistance capped gear first'
      );
    } else if (budget_level === 'medium') {
      outputLines.push(
        '- Total budget: 50-500 Chaos Orbs',
        '- Can afford some build-enabling uniques',
        '- Aim for 5-link main skill'
      );
    } else {
      outputLines.push(
        '- Total budget: 500+ Chaos Orbs',
        '- Access to most uniques and well-rolled rares',
        '- 6-link possible'
      );
    }
    outputLines.push('');

    // Skill setup recommendations
    outputLines.push(
      '=== Recommended Skill Links ===',
      `Main Skill (${budget_level === 'high' ? '6' : budget_level === 'medium' ? '5' : '4'}-link):`,
      `  1. ${main_skill}`,
      '  2. [Damage Support - e.g., Added Fire, Elemental Damage with Attacks]',
      '  3. [Multiplier Support - e.g., Multistrike, Spell Echo]',
      '  4. [Utility Support - e.g., Faster Attacks, Inspiration]'
    );

    if (budget_level !== 'low') {
      outputLines.push('  5. [Penetration or More Damage - e.g., Fire Penetration, Elemental Focus]');
    }
    if (budget_level === 'high') {
      outputLines.push('  6. [Advanced Support - e.g., Exceptional gems, Empower]');
    }
    outputLines.push('');

    // Defensive layers
    outputLines.push(
      '=== Defensive Layers ===',
      '- Aim for 75% all elemental resistances (MANDATORY)',
      '- Target 4000+ life for softcore, 5000+ for hardcore',
      '- Use defensive auras (Determination, Grace, or Defiance Banner)',
      '- Get spell suppression if on right side of tree (Ranger/Shadow)',
      '- Consider block/evasion/armour based on class',
      ''
    );

    // Gearing strategy
    outputLines.push('=== Budget Gearing Strategy ===', '**Weapons:**');
    if (budget_level === 'low') {
      outputLines.push(
        '  - Use vendor recipes or essence crafting',
        '  - For spells: +1 to gems wands/sceptres',
        '  - For attacks: high physical DPS rares'
      );
    } else {
      outputLines.push(
        '  - Budget uniques that enable the build',
        '  - Well-rolled rare weapons with good DPS'
      );
    }
    outputLines.push('**Armor:**');
    if (budget_level === 'low') {
      outputLines.push(
        '  - Prioritize life and resistances',
        '  - Use essences for guaranteed mods',
        '  - Tabula Rasa for temporary 6-link (1 chaos)'
      );
    } else {
      outputLines.push(
        '  - Build-enabling chest uniques if applicable',
        '  - Aim for 5-6 link rare with life and resistances'
      );
    }
    outputLines.push(
      '**Accessories:**',
      '  - Fill in missing resistances',
      '  - Add damage stats where possible',
      '  - Get unique ring/amulet if budget allows',
      ''
    );

    // Passive tree guidance
    outputLines.push(
      '=== Passive Tree Priorities ===',
      '1. Path to key damage clusters for your skill',
      '2. Grab life/ES nodes along the way',
      '3. Get important keystones for your build',
      '4. Fill in jewel sockets if you have good jewels',
      '',
      'Use the `suggest_optimal_nodes` or `get_passive_upgrades` tools for specific recommendations!',
      ''
    );

    // Leveling tips
    outputLines.push(
      '=== Leveling Tips ===',
      `- Level with ${main_skill} or a similar skill if available early`,
      '- Use vendor recipe weapons (magic/rare rustic sash + weapon + whetstone)',
      '- Grab life nodes while leveling, respec for damage later if needed',
      '- Get movement speed boots ASAP',
      "- Don't worry about resistances until Act 5+",
      ''
    );

    // Next steps
    outputLines.push(
      '=== Next Steps ===',
      '1. Use `lua_new_build` to create a new build with this class',
      '2. Use `setup_skill_with_gems` to configure your main skill',
      '3. Use `suggest_optimal_nodes` to get passive tree recommendations',
      '4. Use `add_item` or `add_multiple_items` to equip budget gear',
      '5. Use `analyze_defenses` to check for defensive gaps'
    );
    const output = outputLines.join('\n');

    return {
      content: [
        {
          type: "text" as const,
          text: output,
        },
      ],
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to create budget build plan: ${errorMsg}`);
  }
}
