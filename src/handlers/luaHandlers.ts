import { BUILD_DPS_FIELDS, resolveBuildDps } from "../utils/buildDps.js";
import type { AilmentReport, AnyLuaClient } from "../pobLuaBridge.js";
import { computeStatWeights, type ProbeResult, type StatWeightReport, type WeightFocus } from "../services/statWeights.js";
import { handleGetBuildIssues } from "./buildGoalsHandlers.js";
import fs from "fs/promises";
import path from "path";
import { wrapHandler } from "../utils/errorHandling.js";
import { sanitizeBuildName, buildFileName } from "../utils/pathSanitizer.js";

/**
 * Normalise CRLF/CR to LF before handing build XML to PoB, matching what PoB's own
 * loader gets from a text-mode io.open(path, "r") on Windows. PoB saves in text mode,
 * so every "\n" inside a text field (Notes, custom modifier blocks) is written as
 * "\r\n"; if the raw CRLF file is loaded back verbatim, the "\r" survives into the
 * field and the next save writes "\r\r\n" — one more CR per load/save cycle.
 */
export function normalizeEol(xml: string): string {
  return xml.replace(/\r+\n/g, "\n").replace(/\r/g, "\n");
}

export interface LuaHandlerContext {
  pobDirectory: string;
  luaEnabled: boolean;
  getLuaClient: () => AnyLuaClient | null;
  ensureLuaClient: () => Promise<void>;
  stopLuaClient: () => Promise<void>;
}

export async function handleLuaStart(context: LuaHandlerContext) {
  return wrapHandler('start Lua bridge', async () => {
    await context.ensureLuaClient();

    return {
      content: [
        {
          type: "text" as const,
          text: [
        'PoB Lua Bridge started successfully.',
        '',
        'The PoB calculation engine is now ready to load builds and compute stats.',
        '',
        '⚠️  IMPORTANT — PoB Update button: Because the TCP API patches Main.lua, PoB\'s',
        'integrity check will flag the file as modified and may show an update prompt.',
        'Do NOT click "Update" while Claude is working — it will replace Main.lua and',
        'break the MCP connection for the rest of this session.',
        '',
        'If you want to run a PoB update, close PoB and launch it normally (without',
        'LaunchPoBWithAPI.bat). After updating, relaunch via LaunchPoBWithAPI.bat and',
        'the patch will be re-applied automatically.',
      ].join('\n'),
        },
      ],
    };
  });
}

export async function handleLuaCloseBuild(context: LuaHandlerContext) {
  return wrapHandler('close build', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    await luaClient.closeBuild();
    return {
      content: [{ type: "text" as const, text: "Build closed. PoB returned to the build list." }],
    };
  });
}

export async function handleLuaStop(context: LuaHandlerContext) {
  return wrapHandler('stop Lua bridge', async () => {
    await context.stopLuaClient();

    return {
      content: [
        {
          type: "text" as const,
          text: "PoB Lua Bridge stopped successfully.",
        },
      ],
    };
  });
}

export async function handleLuaNewBuild(context: LuaHandlerContext, className?: string, ascendancy?: string) {
  return wrapHandler('create new build', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    await luaClient.newBuild(className || ascendancy ? { className, ascendancy } : undefined);

    const classDesc = className ? ` (${className}${ascendancy ? `/${ascendancy}` : ''})` : '';
    return {
      content: [
        {
          type: "text" as const,
          text: `✅ New empty build created${classDesc}.`,
        },
      ],
    };
  });
}

export async function handleLuaSaveBuild(
  context: LuaHandlerContext,
  buildName: string,
  overwrite?: boolean,
) {
  return wrapHandler('save build', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    if (!buildName || !buildName.trim()) {
      throw new Error('build_name is required');
    }

    const fileName = buildFileName(buildName);
    const filePath = sanitizeBuildName(fileName, context.pobDirectory);

    // Guard against clobbering someone else's build. Saving is a silent, unrecoverable
    // overwrite -- PoB keeps no backup -- and a build folder is often years of characters.
    // Re-saving the build you currently have open is the normal case and stays frictionless;
    // writing over any OTHER existing file requires overwrite: true.
    if (!overwrite) {
      let exists = true;
      try {
        await fs.access(filePath);
      } catch {
        exists = false;
      }
      if (exists) {
        let currentName: string | undefined;
        let currentPath: string | undefined;
        try {
          const info = await luaClient.getBuildInfo();
          currentName = typeof info?.name === 'string' ? info.name : undefined;
          currentPath = typeof info?.path === 'string' ? info.path : undefined;
        } catch {
          // If we cannot identify the open build, fail closed and make the caller confirm.
        }
        // Prefer the open build's file path (exact, works for builds in subfolders);
        // fall back to its name. Both compared case-insensitively.
        const isOpenBuild = currentPath
          ? path.resolve(currentPath).toLowerCase() === filePath.toLowerCase()
          : !!currentName && buildFileName(currentName).toLowerCase() === fileName.toLowerCase();
        if (!isOpenBuild) {
          throw new Error(
            `Refusing to overwrite existing build "${fileName}"` +
            (currentName ? ` (the open build is "${currentName}")` : ' (could not identify the open build)') +
            `. This would permanently replace that file — PoB keeps no backup. ` +
            `Pass overwrite: true if you really mean to replace it, or choose a new name ` +
            `(check list_builds first).`,
          );
        }
      }
    }

    const result = await luaClient.saveBuild(filePath);

    return {
      content: [
        {
          type: "text" as const,
          text: `✅ Build saved to "${fileName}" (${result?.size ?? '?'} bytes). File-based tools can now use this build.`,
        },
      ],
    };
  });
}

export async function handleLuaLoadBuild(
  context: LuaHandlerContext,
  buildName?: string,
  buildXml?: string,
  name?: string
) {
  return wrapHandler('load build', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    // If build_name is provided, read the file
    let xml = buildXml;
    let resolvedPath = '';
    if (buildName) {
      // Accept the bare build name PoB shows, as lua_save_build does.
      const fileName = buildFileName(buildName);
      resolvedPath = sanitizeBuildName(fileName, context.pobDirectory);
      xml = await fs.readFile(resolvedPath, 'utf-8');
      // Use the build filename as the name if not specified
      if (!name) {
        name = buildName.replace(/\.xml$/i, '');
      }
    } else if (!xml) {
      throw new Error('Either build_name or build_xml must be provided');
    }

    // Pass resolvedPath so TCP mode can update PoB's recent-files list.
    await luaClient.loadBuildXml(normalizeEol(xml), name, resolvedPath);

    // Check for multiple specs / item sets and inform the user (sequential — bridge is single-request)
    const extraLines: string[] = [];
    try {
      const specsResult = await luaClient.listSpecs();
      const itemSetsResult = await luaClient.listItemSets();
      if (specsResult?.specs?.length > 1) {
        extraLines.push('');
        extraLines.push(`📋 This build has ${specsResult.specs.length} passive tree specs:`);
        const maxNodes = Math.max(...specsResult.specs.map((s: any) => s.nodeCount ?? 0));
        for (const s of specsResult.specs) {
          const isEndgame = s.nodeCount === maxNodes && !s.active ? ' ← likely endgame' : '';
          extraLines.push(`  ${s.active ? '▶' : ' '} [${s.index}] ${s.title} — ${s.className}/${s.ascendClassName}, ${s.nodeCount} nodes${isEndgame}`);
        }
        // Warn if active spec is not the one with the most nodes
        const activeSpec = specsResult.specs.find((s: any) => s.active);
        if (activeSpec && activeSpec.nodeCount < maxNodes) {
          const endgameSpec = specsResult.specs.find((s: any) => s.nodeCount === maxNodes);
          extraLines.push(`⚠️  Active spec is a leveling tree (${activeSpec.nodeCount} nodes). For endgame analysis, run: select_spec(${endgameSpec?.index})`);
        }
        extraLines.push('Use select_spec to switch specs.');
      }
      if (itemSetsResult?.itemSets?.length > 1) {
        extraLines.push('');
        extraLines.push(`🎒 This build has ${itemSetsResult.itemSets.length} item sets:`);
        for (const s of itemSetsResult.itemSets) {
          extraLines.push(`  ${s.active ? '▶' : ' '} [${s.id}] ${s.title}`);
        }
        extraLines.push('Use select_item_set to switch item sets.');
      }
    } catch {
      // Non-fatal: spec/item set info is advisory only
    }
    const extra = extraLines.length > 0 ? '\n' + extraLines.join('\n') : '';

    // Auto-context: fetch stats + top issues after successful load (sequential — bridge is single-request)
    const summaryLines: string[] = [];
    try {
      const info = await luaClient.getBuildInfo().catch(() => null);
      if (info) {
        summaryLines.push(`**${info.name || name}** | Level ${info.level} ${info.className ?? ''}${info.ascendClassName ? ` (${info.ascendClassName})` : ''}`);
      }

      const s = await luaClient.getStats(['Life', ...BUILD_DPS_FIELDS,
        'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist', 'TotalEHP']).catch(() => null);
      if (s) {
        const { value: dps, label: dpsLabel } = resolveBuildDps(s);
        summaryLines.push(`Life: ${Number(s.Life ?? 0).toLocaleString("en-US")} | ${dpsLabel}: ${Math.round(dps).toLocaleString("en-US")} | EHP: ${Number(s.TotalEHP ?? 0).toLocaleString("en-US")}`);
        summaryLines.push(`Resists: F${s.FireResist}% C${s.ColdResist}% L${s.LightningResist}% Ch${s.ChaosResist}%`);
      }

      const issuesResult = await handleGetBuildIssues({ getLuaClient: context.getLuaClient, ensureLuaClient: async () => {} }).catch(() => null);
      if (issuesResult) {
        const { issues } = issuesResult;
        const topIssues = issues.filter((i: any) => i.severity === 'error' || i.severity === 'warning').slice(0, 3);
        if (topIssues.length > 0) {
          summaryLines.push('');
          summaryLines.push('**Top Issues:**');
          for (const issue of topIssues) {
            const icon = issue.severity === 'error' ? '🔴' : '🟡';
            summaryLines.push(`  ${icon} ${issue.message}`);
          }
        } else {
          summaryLines.push('');
          summaryLines.push('✅ No critical issues detected.');
        }
      }
    } catch { /* auto-context is best-effort */ }
    const summary = summaryLines.join('\n');

    const loadText = `✅ Build "${name || 'MCP Build'}" loaded.${extra}` + (summary ? '\n---\n' + summary : '');

    return {
      content: [
        {
          type: "text" as const,
          text: loadText,
        },
      ],
    };
  });
}

export async function handleLuaGetAilments(context: LuaHandlerContext) {
  return wrapHandler('get ailments', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    const { ailments } = await luaClient.getAilments();
    const lines: string[] = ['=== Non-Damaging Ailments ===', ''];

    if (ailments.length === 0) {
      lines.push('This build inflicts no non-damaging ailments.');
      return { content: [{ type: "text" as const, text: lines.join('\n') }] };
    }

    const inflicts = (a: AilmentReport) => a.chanceOnHit + a.chanceOnCrit > 0;
    const uncredited = ailments.filter(
      (a) => !a.creditedInCalc && a.landsOnConfiguredEnemy,
    );
    // A missing calculatedEffect must not read as a healthy build. Without this
    // the row shows a real ailment chance next to 0% applied and says nothing,
    // which is the exact silent failure this tool exists to remove.
    const unreadable = ailments.filter(
      (a) => !a.creditedInCalc && a.calculatedEffect == null && inflicts(a),
    );

    for (const a of ailments) {
      lines.push(`**${a.name}**`);
      lines.push(`  Chance: ${a.chanceOnHit}% on hit, ${a.chanceOnCrit}% on crit`);
      if (a.effectMod != null) lines.push(`  Effect modifier: ${a.effectMod.toFixed(2)}x`);
      const ignoringSomethingReal = !a.creditedInCalc && a.landsOnConfiguredEnemy;
      lines.push(
        `  Applied by the calculation: ${a.appliedEffect}%` +
          (ignoringSomethingReal ? '  ← contributing nothing' : ''),
      );
      if (a.calculatedEffect != null) {
        const lands = a.landsOnConfiguredEnemy
          ? ''
          : `  (below the ${a.minimumEffect}% minimum, so it does not land)`;
        lines.push(`  Would inflict on the configured enemy: ${a.calculatedEffect}%${lands}`);
      } else if (unreadable.includes(a)) {
        lines.push('  Would inflict on the configured enemy: could not be read from the calculation');
      }
      if (a.thresholdTable?.length) {
        const cap = a.thresholdTable.find((r) => r.note === 'maximum');
        if (cap) {
          lines.push(
            `  Reaches the ${cap.effect}% maximum against an ailment threshold of ${cap.ailmentThreshold.toLocaleString("en-US")} or less`,
          );
        }
      }
      lines.push('');
    }

    // Two scope limits worth stating, because both invite a wrong reading:
    // magnitude is the main skill's alone, and it collapses as enemy life rises.
    if (ailments.some((a) => a.calculatedEffect != null)) {
      lines.push(
        'Magnitude is for your main skill against the enemy currently configured. ' +
          'Ailments from other socket groups are not included, and the value falls steeply ' +
          'as enemy life rises, so do not reuse one figure across bosses and map trash.',
      );
      lines.push('');
    }

    if (uncredited.length > 0 || unreadable.length > 0) {
      lines.push('⚠️  Not counted in your DPS');
      for (const a of uncredited) {
        lines.push(
          `  ${a.name} would land for ${a.calculatedEffect}% but the calculation is using ${a.appliedEffect}%.`,
        );
      }
      for (const a of unreadable) {
        lines.push(
          `  ${a.name} has a ${a.chanceOnHit}%/${a.chanceOnCrit}% chance to apply but the calculation is using ${a.appliedEffect}%, ` +
            'and its magnitude could not be read. Treat this build\'s damage as unverified until it is set by hand.',
        );
      }
      lines.push('');
      lines.push(
        'PoB only applies a chance-based ailment when you enter its magnitude yourself, ' +
          'so every downstream number stays understated until you do. To fix:',
      );
      for (const a of [...uncredited, ...unreadable]) {
        // PoB names these vars inconsistently per ailment, so the engine reports
        // them rather than the handler deriving them.
        const parts: string[] = [];
        if (a.enabledConfigVar && !a.enabledOnEnemy) parts.push(`${a.enabledConfigVar}: true`);
        if (a.effectConfigVar) {
          parts.push(`${a.effectConfigVar}: ${a.calculatedEffect ?? '<magnitude>'}`);
        }
        lines.push(
          parts.length > 0
            ? `  set_config ${parts.join(', ')}`
            : `  ${a.name}: no config var found for this ailment`,
        );
      }
    }

    return { content: [{ type: "text" as const, text: lines.join('\n').trimEnd() }] };
  });
}

export async function handleLuaGetStats(context: LuaHandlerContext, category?: string) {
  return wrapHandler('get stats', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    // Map category to specific fields
    let fields: string[] | undefined;
    if (category === 'offense') {
      fields = [
        'FullDPS', 'FullDotDPS', 'TotalDPS', 'CombinedDPS', 'TotalDot', 'TotalDotDPS', 'WithBleedDPS', 'WithIgniteDPS',
        'WithPoisonDPS', 'IgniteDPS', 'BleedDPS', 'PoisonDPS', 'AverageDamage', 'AverageBurstDamage',
        'Speed', 'HitChance', 'CritChance', 'CritMultiplier', 'PreEffectiveCritChance',
        'EffectiveCritChance', 'MainHandAccuracy', 'OffHandAccuracy', 'ManaCost', 'ManaPerSecondCost',
        'LifeCost', 'LifePerSecondCost', 'ESCost', 'ESPerSecondCost', 'RageCost',
        // Minion stats (populated for summoner builds)
        'MinionTotalDPS', 'MinionCombinedDPS', 'MinionAverageDamage', 'MinionSpeed',
        'MinionLife', 'MinionArmour', 'MinionEnergyShield',
        'MinionFireResist', 'MinionColdResist', 'MinionLightningResist', 'MinionChaosResist',
      ];
    } else if (category === 'defense') {
      fields = [
        'Life', 'LifeRegen', 'LifeRegenRecovery', 'LifeLeechGainRate', 'LifeUnreserved',
        'Mana', 'ManaRegen', 'ManaRegenRecovery', 'ManaLeechGainRate', 'ManaUnreserved',
        'EnergyShield', 'EnergyShieldRegen', 'EnergyShieldRegenRecovery', 'EnergyShieldLeechGainRate',
        'Ward', 'Armour', 'Evasion', 'EvasionChance', 'PhysicalDamageReduction',
        'BlockChance', 'SpellBlockChance', 'AttackDodgeChance', 'SpellDodgeChance',
        'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist',
        'FireResistOverCap', 'ColdResistOverCap', 'LightningResistOverCap', 'ChaosResistOverCap',
        'TotalEHP', 'PhysicalMaximumHitTaken', 'FireMaximumHitTaken', 'ColdMaximumHitTaken',
        'LightningMaximumHitTaken', 'ChaosMaximumHitTaken', 'EffectiveSpellSuppressionChance'
      ];
    }
    // If category is 'all' or undefined, get all stats (fields = undefined)

    const stats = await luaClient.getStats(fields);

    const textLines: string[] = ['=== PoB Calculated Stats ===', ''];

    if (stats && typeof stats === 'object') {
      // A named category asked for specific fields, so show them even at 0
      // (0% chaos resistance is an answer, not noise). For 'all', drop zeros to cut
      // noise but always keep the resistances.
      const ALWAYS_SHOW = new Set(['FireResist', 'ColdResist', 'LightningResist', 'ChaosResist']);
      const nonZero = (v: unknown) => v != null && v !== 0 && v !== '0';
      const keep = fields
        ? ([, v]: [string, unknown]) => v != null
        : ([k, v]: [string, unknown]) => nonZero(v) || (v != null && ALWAYS_SHOW.has(k));
      // Stats only: skip internal fields such as _meta (an object, printed as [object Object]).
      const entries = Object.entries(stats).filter(([k, v]) => !k.startsWith('_') && (v == null || typeof v !== 'object')).filter(keep);

      // Group by offense/defense if showing all
      if (!category || category === 'all') {
        const offenseKeys = ['DPS', 'Damage', 'Speed', 'Crit', 'Hit', 'Accuracy', 'Cost'];
        const defenseKeys = ['Life', 'Mana', 'Energy', 'Shield', 'Resist', 'Block', 'Dodge', 'Evasion', 'Armour', 'Ward', 'EHP', 'Maximum', 'Regen', 'Leech', 'Recovery'];

        // Sort offense so DPS metrics appear first, then apply cap
        const offenseAll = entries.filter(([key]) => offenseKeys.some(ok => key.includes(ok)));
        offenseAll.sort(([keyA], [keyB]) => {
          const isDpsA = keyA.includes('TotalDPS') || keyA.includes('CombinedDPS') || keyA.includes('MinionTotalDPS') ? -1 : 0;
          const isDpsB = keyB.includes('TotalDPS') || keyB.includes('CombinedDPS') || keyB.includes('MinionTotalDPS') ? -1 : 0;
          return isDpsA - isDpsB;
        });
        const offense = offenseAll.slice(0, 15);
        const defenseAll = entries.filter(([key]) => defenseKeys.some(dk => key.includes(dk)));
        const defense = defenseAll.slice(0, 15);
        const other = entries.filter(([key]) => !offenseAll.some(([ok]) => ok === key) && !defenseAll.some(([dk]) => dk === key));

        if (offense.length > 0) {
          textLines.push('**Offense:**');
          for (const [key, value] of offense) {
            textLines.push(`${key}: ${value}`);
          }
          if (offenseAll.length > 15) {
            textLines.push(`  ... use category='offense' for full list (+${offenseAll.length - 15} more)`);
          }
          textLines.push('');
        }

        if (defense.length > 0) {
          textLines.push('**Defense:**');
          for (const [key, value] of defense) {
            textLines.push(`${key}: ${value}`);
          }
          if (defenseAll.length > 15) {
            textLines.push(`  ... use category='defense' for full list (+${defenseAll.length - 15} more)`);
          }
          textLines.push('');
        }

        if (other.length > 0 && other.length < 10) {
          textLines.push('**Other:**');
          for (const [key, value] of other) {
            textLines.push(`${key}: ${value}`);
          }
        }
      } else {
        // Just show the requested category, skip zeros
        const maxStats = 50;
        let shown = 0;
        for (const [key, value] of entries) {
          if (shown >= maxStats) break;
          textLines.push(`${key}: ${value}`);
          shown++;
        }

        if (entries.length > maxStats) {
          textLines.push('');
          textLines.push(`... and ${entries.length - maxStats} more stats`);
        }
      }
    } else {
      textLines.push('No stats available.');
    }
    const text = textLines.join('\n');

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

const CLASS_NAMES: Record<number, string> = { 0:'Scion', 1:'Marauder', 2:'Ranger', 3:'Witch', 4:'Duelist', 5:'Templar', 6:'Shadow' };
const ASCENDANCY_NAMES: Record<number, Record<number, string>> = {
  0: {1:'Ascendant'},
  1: {1:'Juggernaut', 2:'Berserker', 3:'Chieftain'},
  2: {1:'Raider', 2:'Deadeye', 3:'Pathfinder'},
  3: {1:'Occultist', 2:'Elementalist', 3:'Necromancer'},
  4: {1:'Slayer', 2:'Gladiator', 3:'Champion'},
  5: {1:'Inquisitor', 2:'Hierophant', 3:'Guardian'},
  6: {1:'Assassin', 2:'Trickster', 3:'Saboteur'},
};

export async function handleLuaGetTree(context: LuaHandlerContext, includeNodeIds?: boolean) {
  return wrapHandler('get passive tree', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    const tree = await luaClient.getTree();

    const textLines: string[] = ['=== PoB Passive Tree ===', ''];

    if (tree && typeof tree === 'object') {
      textLines.push(`Tree Version: ${tree.treeVersion ?? 'Unknown'}`);
      const classId = tree.classId != null ? tree.classId : undefined;
      const className = classId != null ? CLASS_NAMES[classId] : undefined;
      textLines.push(`Class: ${className ?? 'Unknown'} (ID: ${classId ?? 'Unknown'})`);
      const ascId = tree.ascendClassId != null ? tree.ascendClassId : undefined;
      const ascName = classId != null && ascId != null && ascId > 0 ? ASCENDANCY_NAMES[classId]?.[ascId] : (ascId === 0 ? 'None' : undefined);
      textLines.push(`Ascendancy: ${ascName ?? 'Unknown'} (ID: ${ascId ?? 'Unknown'})`);

      if (tree.secondaryAscendClassId) {
        textLines.push(`Secondary Ascendancy ID: ${tree.secondaryAscendClassId}`);
      }

      if (tree.nodes && Array.isArray(tree.nodes)) {
        textLines.push(`\nAllocated Nodes: ${tree.nodes.length} nodes`);
        if (includeNodeIds) {
          textLines.push(`Node IDs: ${tree.nodes.join(', ')}`);
        } else {
          textLines.push(`Node IDs: [omitted — use include_node_ids=true to see full list]`);
        }
      }

      if (tree.masteryEffects && typeof tree.masteryEffects === 'object') {
        const effectCount = Object.keys(tree.masteryEffects).length;
        textLines.push(`\nMastery Effects: ${effectCount} selected`);
      }
    } else {
      textLines.push('No tree data available.');
    }
    const text = textLines.join('\n');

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

export async function handleLuaSetTree(context: LuaHandlerContext, args: any) {
  return wrapHandler('set passive tree', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    if (!Array.isArray(args.nodes)) {
      throw new Error('nodes must be an array');
    }

    // If classId/ascendClassId not provided, read them from current build to preserve class
    let classId = args.classId;
    let ascendClassId = args.ascendClassId;
    let secondaryAscendClassId = args.secondaryAscendClassId;
    let treeVersion = args.treeVersion;

    if (classId === undefined || ascendClassId === undefined) {
      const currentTree = await luaClient.getTree();
      classId = classId ?? (currentTree?.classId || 0);
      ascendClassId = ascendClassId ?? (currentTree?.ascendClassId || 0);
      secondaryAscendClassId = secondaryAscendClassId ?? (currentTree?.secondaryAscendClassId || 0);
      treeVersion = treeVersion ?? currentTree?.treeVersion;
    }

    const tree = await luaClient.setTree({
      classId,
      ascendClassId,
      secondaryAscendClassId,
      nodes: (args.nodes as string[]).map(Number),
      masteryEffects: args.masteryEffects,
      treeVersion,
    });

    const actualCount = (tree && Array.isArray(tree.nodes)) ? tree.nodes.length : args.nodes.length;
    const requested = args.nodes.length;
    const dropped = requested - actualCount;
    let text = `✅ Passive tree updated. Allocated ${actualCount} nodes.`;
    if (dropped > 0) {
      text += `\n⚠️  ${dropped} of ${requested} requested nodes were dropped. Known cause: lua_set_tree uses PoB's ImportFromNodeList which has stricter connectivity validation than the game itself (e.g. removing isolated keystones may fail here but work in-game). Workaround: make this tree change in the PoB GUI, then re-import via lua_import_character to sync.`;
      text += `\nTip: Ensure the class is set correctly and nodes form a valid connected path from the starting node. Use find_path_to_node to discover intermediate travel nodes.`;
    }

    const ascUsed = tree?.ascendancyPointsUsed ?? 0;
    if (ascUsed > 8) {
      text += `\n🔴 ERROR: ${ascUsed} ascendancy points used (max 8). Remove ${ascUsed - 8} ascendancy node(s).`;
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

export async function handleLuaGetBuildInfo(context: LuaHandlerContext) {
  return wrapHandler('get build info', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    const info = await luaClient.getBuildInfo();

    if (!info) {
      return {
        content: [{ type: "text" as const, text: "No build currently loaded. Use lua_load_build or lua_new_build first." }],
      };
    }

    const text = [
      '=== Build Info ===',
      '',
      `Name: ${info.name || 'Unnamed'}`,
      `Level: ${info.level ?? 'Unknown'}`,
      `Class: ${info.className || 'Unknown'}`,
      `Ascendancy: ${info.ascendClassName || 'None'}`,
      `Tree Version: ${info.treeVersion || 'Unknown'}`,
    ].join('\n');

    return {
      content: [{ type: "text" as const, text }],
    };
  });
}

export async function handleGetGemDetail(context: LuaHandlerContext, gemName: string, levels?: number[]) {
  return wrapHandler('get gem detail', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    const gem = await luaClient.getGemDetail({ gemName, levels });
    if (!gem) {
      return {
        content: [{ type: "text" as const, text: `Gem not found: ${gemName}` }],
      };
    }

    const lines: string[] = [];
    lines.push(`# ${gem.name}`);
    lines.push('');
    if (gem.tags) lines.push(`**Tags:** ${gem.tags}`);
    lines.push(`**Type:** ${gem.support ? 'Support gem' : 'Active skill gem'}`);
    if (typeof gem.castTime === 'number' && gem.castTime > 0) {
      lines.push(`**Cast Time:** ${gem.castTime.toFixed(2)} sec`);
    }
    if (typeof gem.maxLevel === 'number') lines.push(`**Max Level:** ${gem.maxLevel}`);
    if (Array.isArray(gem.variants) && gem.variants.length > 1) {
      lines.push(`**Variants:** ${gem.variants.join(', ')}`);
    }
    if (gem.description) {
      lines.push('');
      lines.push(gem.description);
    }

    if (Array.isArray(gem.perLevel) && gem.perLevel.length > 0) {
      lines.push('');
      lines.push('**Level scaling (selected levels):**');
      for (const lv of gem.perLevel) {
        lines.push('');
        lines.push(`### Level ${lv.level} (req level ${lv.levelRequirement})`);
        const reqs: string[] = [];
        if (lv.reqStr) reqs.push(`Str ${lv.reqStr}`);
        if (lv.reqDex) reqs.push(`Dex ${lv.reqDex}`);
        if (lv.reqInt) reqs.push(`Int ${lv.reqInt}`);
        if (reqs.length) lines.push(`- Requirements: ${reqs.join(', ')}`);
        if (lv.cost) lines.push(`- Cost: ${lv.cost}`);
        if (typeof lv.critChance === 'number') {
          lines.push(`- Critical Strike Chance: ${lv.critChance.toFixed(2)}%`);
        }
        if (typeof lv.damageEffectiveness === 'number') {
          lines.push(`- Effectiveness of Added Damage: ${Math.round(lv.damageEffectiveness)}%`);
        }
        if (Array.isArray(lv.statLines)) {
          for (const s of lv.statLines) lines.push(`- ${String(s).replace(/\s+/g, ' ').trim()}`);
        }
      }
    }

    if (Array.isArray(gem.qualityLines) && gem.qualityLines.length > 0) {
      lines.push('');
      lines.push('**Quality bonus (at +20%):**');
      for (const q of gem.qualityLines) lines.push(`- ${String(q).replace(/\s+/g, ' ').trim()}`);
    }

    lines.push('');
    lines.push('_source: Path of Building game data_');

    return {
      content: [{ type: "text" as const, text: lines.join('\n') }],
    };
  });
}

export async function handleLuaReloadBuild(context: LuaHandlerContext, buildName?: string) {
  return wrapHandler('reload build', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    let targetName: string = buildName ?? '';

    // If no name provided, get it from the currently loaded build
    if (!targetName) {
      const info = await luaClient.getBuildInfo();
      if (!info?.name) {
        throw new Error('No build is currently loaded and no build_name was provided. Use lua_load_build first.');
      }
      targetName = String(info.name);
    }

    const fileName = buildFileName(targetName);
    const buildPath = sanitizeBuildName(fileName, context.pobDirectory);
    const xml = await fs.readFile(buildPath, 'utf-8');
    const name = fileName.replace(/\.xml$/i, '');
    // Pass the file path: without it PoB opens the XML as an UNSAVED build, records
    // that on exit (Settings.xml Mode args = false, name), and on next launch
    // recreates an empty build with the same name (a blank Level 1 Scion).
    await luaClient.loadBuildXml(normalizeEol(xml), name, buildPath);

    return {
      content: [{ type: "text" as const, text: `✅ Build "${fileName}" reloaded from disk.` }],
    };
  });
}

export async function handleUpdateTreeDelta(context: LuaHandlerContext, addNodes?: string[], removeNodes?: string[], masteryEffects?: Record<string, number>) {
  return wrapHandler('update tree delta', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    const hasMastery = !!masteryEffects && Object.keys(masteryEffects).length > 0;
    if (!addNodes?.length && !removeNodes?.length && !hasMastery) {
      throw new Error('At least one of add_nodes, remove_nodes or mastery_effects must be provided.');
    }

    const params: { addNodes?: number[]; removeNodes?: number[]; masteryEffects?: Record<string, number> } = {};
    if (addNodes?.length)    params.addNodes    = addNodes.map(Number);
    if (removeNodes?.length) params.removeNodes = removeNodes.map(Number);
    if (masteryEffects && Object.keys(masteryEffects).length) params.masteryEffects = masteryEffects;

    const result = await luaClient.updateTreeDelta(params);
    const tree = result?.tree;
    const autoPathedNodes = result?.autoPathedNodes ?? [];
    const skippedAsc = result?.skippedAscendancyNodes ?? [];
    const dropped = result?.droppedNodes ?? [];
    const masteryNoEffect = result?.masteryNoEffect ?? [];

    // Report what the backend says ACTUALLY landed. Reporting the requested counts here
    // meant a delta that allocated nothing still printed "Added: 1 node(s)" — a silent
    // no-op that read as success. Never infer success from the request.
    const actualAdded = result?.added ?? [];
    const actualRemoved = result?.removed ?? [];
    const requestedAdd = addNodes?.length ?? 0;
    const requestedRemove = removeNodes?.length ?? 0;
    const totalCount = Array.isArray(tree?.nodes) ? tree.nodes.length : '?';

    // An effect change on an already-allocated mastery is a real edit with no node delta.
    const masteryChanged = Object.keys(params.masteryEffects ?? {}).length > 0;
    const nothingLanded =
      actualAdded.length === 0 && actualRemoved.length === 0 && autoPathedNodes.length === 0 && !masteryChanged;

    let text = nothingLanded
      ? `❌ Tree delta applied NO changes.\n`
      : `✅ Tree delta applied.\n`;

    if (requestedAdd) {
      text += `  Added: ${actualAdded.length} of ${requestedAdd} requested\n`;
    }
    if (requestedRemove) {
      text += `  Removed: ${actualRemoved.length} of ${requestedRemove} requested\n`;
      if (actualRemoved.length > requestedRemove) {
        // Deallocating a node strands anything that reached the tree through it.
        text +=
          `    ↳ ${actualRemoved.length - requestedRemove} extra node(s) were deallocated as ` +
          `orphans (they reached the tree only through what you removed).\n`;
      }
    }
    text += `  Total allocated: ${totalCount} nodes\n`;

    if (autoPathedNodes.length > 0) {
      text += `\n🔗 Auto-pathed ${autoPathedNodes.length} intermediate node(s) to maintain connectivity (IDs: ${autoPathedNodes.join(', ')}).`;
    }

    if (dropped.length > 0) {
      text +=
        `\n🔴 DROPPED ${dropped.length} requested node(s): ${dropped.join(', ')}\n` +
        `   These could not be allocated — unreachable from the current tree, or invalid IDs. ` +
        `Use find_path_to_node to get the travel nodes, then pass the full path.`;
    }

    if (masteryNoEffect.length > 0) {
      text +=
        `\n🔴 REFUSED ${masteryNoEffect.length} Mastery node(s) with no effect chosen: ${masteryNoEffect.join(', ')}\n` +
        `   A Mastery grants nothing until an effect is selected. Pass mastery_effects ` +
        `({"<nodeId>": <effectId>}); get effect IDs from suggest_masteries or search_tree_nodes.`;
    }

    if (skippedAsc.length > 0) {
      text += `\n🔴 BLOCKED: ${skippedAsc.length} ascendancy node(s) skipped — would exceed 8-point ascendancy cap (IDs: ${skippedAsc.join(', ')}).`;
    }

    if (nothingLanded) {
      text +=
        `\n\n⚠️  The tree is UNCHANGED. Do not treat this as an applied edit — any stats you ` +
        `read now reflect the pre-existing tree.`;
    }

    const ascUsed = tree?.ascendancyPointsUsed ?? 0;
    if (ascUsed > 8) {
      text += `\n🔴 ERROR: ${ascUsed} ascendancy points used (max 8). Remove ${ascUsed - 8} ascendancy node(s).`;
    }

    return {
      content: [{ type: "text" as const, text }],
    };
  });
}

export async function handleSearchTreeNodes(
  context: LuaHandlerContext,
  keyword: string,
  nodeType?: string,
  maxResults?: number,
  includeAllocated?: boolean
) {
  return wrapHandler('search tree nodes', async () => {
    await context.ensureLuaClient();

    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized. Use lua_start first.');
    }

    if (!keyword || String(keyword).trim().length === 0) {
      throw new Error(`keyword/query cannot be empty (received: ${JSON.stringify(keyword)})`);
    }

    // Limit results to prevent large responses
    const effectiveMaxResults = Math.min(maxResults || 20, 30); // Default 20, max 30

    const results = await luaClient.searchNodes({
      keyword: keyword.trim(),
      nodeType,
      maxResults: effectiveMaxResults,
      includeAllocated,
    });

    const textLines: string[] = ['=== Passive Tree Node Search ===', ''];
    textLines.push(`Searching for: "${keyword}"`);
    if (nodeType) {
      textLines.push(`Node type filter: ${nodeType}`);
    }
    textLines.push('');

    if (!results.nodes || results.nodes.length === 0) {
      textLines.push('No matching nodes found.', '');
      textLines.push('Tips:');
      textLines.push('- Try a shorter or more general keyword');
      textLines.push('- Check spelling');
      textLines.push('- Remove the node type filter to see more results');
    } else {
      let countLine = `Found ${results.count} matching node${results.count === 1 ? '' : 's'}`;
      if (results.count >= effectiveMaxResults) {
        countLine += ` (showing top ${effectiveMaxResults})`;
      }
      countLine += ':';
      textLines.push(countLine, '');

      for (const node of results.nodes) {
        const allocatedTag = node.allocated ? " [ALLOCATED]" : "";
        const typeTag = node.type !== 'normal' ? ` [${node.type.toUpperCase()}]` : "";

        textLines.push(`**${node.name}**${typeTag}${allocatedTag}`);
        textLines.push(`  Node ID: ${node.id}`);

        if (node.ascendancyName) {
          textLines.push(`  Ascendancy: ${node.ascendancyName}`);
        }

        if (node.stats && node.stats.length > 0) {
          // Limit to first 3 stats to reduce response size
          const statsToShow = node.stats.slice(0, 3);
          textLines.push('  Stats:');
          for (const stat of statsToShow) {
            textLines.push(`    - ${stat}`);
          }
          if (node.stats.length > 3) {
            textLines.push(`    - ... and ${node.stats.length - 3} more`);
          }
        }

        textLines.push('');
      }
    }
    const text = textLines.join('\n');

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

export async function handleCreateSpec(context: LuaHandlerContext, title?: string, copyFrom?: number, activate?: boolean) {
  return wrapHandler('create spec', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const params: { title?: string; copyFrom?: number; activate?: boolean } = {};
    if (title != null) params.title = title;
    if (copyFrom != null) params.copyFrom = copyFrom;
    if (activate != null) params.activate = activate;
    const result = await luaClient.createSpec(params);
    if (!result?.specs?.length) {
      return { content: [{ type: "text" as const, text: "Failed to create spec." }] };
    }
    const newSpec = result.specs[result.specs.length - 1];
    let text = `✅ Created new spec [${newSpec.index}] "${newSpec.title}" (${newSpec.className}/${newSpec.ascendClassName}, ${newSpec.nodeCount} nodes).`;
    if (newSpec.active) text += '\nThis spec is now active.';
    text += `\n\nTotal specs: ${result.specs.length}. Use list_specs to see all, select_spec to switch.`;
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleListSpecs(context: LuaHandlerContext) {
  return wrapHandler('list specs', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua client not initialized');
  const result = await luaClient.listSpecs();
  if (!result?.specs?.length) {
    return { content: [{ type: "text" as const, text: `No specs found. Load a build first.` }] };
  }
  const textLines: string[] = [`=== Passive Tree Specs (${result.specs.length} total) ===`, ''];
  for (const s of result.specs) {
    textLines.push(`${s.active ? '▶' : ' '} [${s.index}] ${s.title}`);
    textLines.push(`      Class: ${s.className || 'Unknown'} / ${s.ascendClassName || 'None'}`);
    textLines.push(`      Nodes: ${s.nodeCount}  |  Tree: ${s.treeVersion || 'Unknown'}`);
  }
  textLines.push(`\nActive: Spec ${result.activeSpec}. Use select_spec to switch.`);
  const text = textLines.join('\n');
  return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleSelectSpec(context: LuaHandlerContext, index: number) {
  return wrapHandler('select spec', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua client not initialized');
  const result = await luaClient.selectSpec(index);
  const active = result?.specs?.find((s: any) => s.active);
  let text = `✅ Switched to Spec ${index}`;
  if (active) text += ` — ${active.title} (${active.className}/${active.ascendClassName}, ${active.nodeCount} nodes)`;
  text += `.\n\nStats have been recalculated for this spec.`;
  return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleDeleteSpec(context: LuaHandlerContext, index: number) {
  return wrapHandler('delete spec', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.deleteSpec(index);
    if (!result?.specs?.length) {
      return { content: [{ type: "text" as const, text: "Failed to delete spec." }] };
    }
    let text = `✅ Deleted spec ${index}. ${result.specs.length} spec(s) remaining.`;
    text += `\n\nActive: Spec ${result.activeSpec}. Use list_specs to see all.`;
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleRenameSpec(context: LuaHandlerContext, index: number, title: string) {
  return wrapHandler('rename spec', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.renameSpec(index, title);
    if (!result?.specs?.length) {
      return { content: [{ type: "text" as const, text: "Failed to rename spec." }] };
    }
    const renamed = result.specs.find((s: any) => s.index === index);
    let text = `✅ Spec ${index} renamed to "${renamed?.title ?? title}".`;
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleListItemSets(context: LuaHandlerContext) {
  return wrapHandler('list item sets', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua client not initialized');
  const result = await luaClient.listItemSets();
  if (!result?.itemSets?.length) {
    return { content: [{ type: "text" as const, text: "No item sets found. Load a build first." }] };
  }
  const textLines: string[] = [`=== Item Sets (${result.itemSets.length} total) ===`, ''];
  for (const s of result.itemSets) {
    let line = `${s.active ? '▶' : ' '} [${s.id}] ${s.title}`;
    if (s.useSecondWeaponSet) line += ` (swap weapon set)`;
    textLines.push(line);
  }
  textLines.push(`\nActive: Item Set ${result.activeItemSetId}. Use select_item_set to switch.`);
  const text = textLines.join('\n');
  return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleSelectItemSet(context: LuaHandlerContext, id: number) {
  return wrapHandler('select item set', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua client not initialized');
  const result = await luaClient.selectItemSet(id);
  const active = result?.itemSets?.find((s: any) => s.active);
  let text = `✅ Switched to Item Set ${id}`;
  if (active) text += ` — ${active.title}`;
  text += `.\n\nStats have been recalculated for this item set.`;
  return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleCreateItemSet(context: LuaHandlerContext, title?: string, copyFrom?: number, activate?: boolean) {
  return wrapHandler('create item set', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const params: { title?: string; copyFrom?: number; activate?: boolean } = {};
    if (title != null) params.title = title;
    if (copyFrom != null) params.copyFrom = copyFrom;
    if (activate != null) params.activate = activate;
    const result = await luaClient.createItemSet(params);
    if (!result?.itemSets?.length) {
      return { content: [{ type: "text" as const, text: "Failed to create item set." }] };
    }
    const newest = result.itemSets[result.itemSets.length - 1];
    let text = `✅ Created new item set [${newest.id}] "${newest.title}"`;
    if (copyFrom != null) text += ` (copied from Item Set ${copyFrom})`;
    text += `.`;
    if (activate) {
      text += `\n\nSwitched to the new item set. Stats have been recalculated.`;
    } else {
      text += `\n\nUse select_item_set with id ${newest.id} to switch to it.`;
    }
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleListSkillSets(context: LuaHandlerContext) {
  return wrapHandler('list skill sets', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.listSkillSets();
    if (!result?.skillSets?.length) {
      return { content: [{ type: "text" as const, text: "No skill sets found. Load a build first." }] };
    }
    const textLines: string[] = [`=== Skill Sets (${result.skillSets.length} total) ===`, ''];
    for (const s of result.skillSets) {
      textLines.push(`${s.active ? '▶' : ' '} [${s.id}] ${s.title} — ${s.socketGroupCount} socket group(s)`);
    }
    textLines.push(`\nActive: Skill Set ${result.activeSkillSetId}. Use select_skill_set to switch.`);
    return { content: [{ type: "text" as const, text: textLines.join('\n') }] };
  });
}

export async function handleSelectSkillSet(context: LuaHandlerContext, id: number) {
  return wrapHandler('select skill set', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.selectSkillSet(id);
    const active = result?.skillSets?.find((s: any) => s.active);
    let text = `✅ Switched to Skill Set ${id}`;
    if (active) text += ` — ${active.title} (${active.socketGroupCount} socket group(s))`;
    text += '.\n\nStats have been recalculated for this skill set.';
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleListConfigSets(context: LuaHandlerContext) {
  return wrapHandler('list config sets', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.listConfigSets();
    if (!result?.configSets?.length) {
      return { content: [{ type: "text" as const, text: "No config sets found. Load a build first." }] };
    }
    const textLines: string[] = [`=== Config Sets (${result.configSets.length} total) ===`, ''];
    for (const s of result.configSets) {
      let line = `${s.active ? '▶' : ' '} [${s.id}] ${s.title}`;
      if (s.customModCount) line += ` — ${s.customModCount} custom mod(s)`;
      textLines.push(line);
    }
    textLines.push(`\nActive: Config Set ${result.activeConfigSetId}. Use select_config_set to switch.`);
    return { content: [{ type: "text" as const, text: textLines.join('\n') }] };
  });
}

export async function handleSelectConfigSet(context: LuaHandlerContext, id: number) {
  return wrapHandler('select config set', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.selectConfigSet(id);
    const active = result?.configSets?.find((s: any) => s.active);
    let text = `✅ Switched to Config Set ${id}`;
    if (active) text += ` — ${active.title}`;
    text += '.\n\nStats have been recalculated with this config set.';
    return { content: [{ type: "text" as const, text }] };
  });
}

export async function handleListLoadouts(context: LuaHandlerContext) {
  return wrapHandler('list loadouts', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.listLoadouts();
    if (!result?.loadouts?.length) {
      return { content: [{ type: "text" as const, text: "No loadouts found. Load a build first." }] };
    }
    const textLines: string[] = [`=== Loadouts (${result.loadouts.length} total) ===`, ''];
    for (let i = 0; i < result.loadouts.length; i++) {
      const lo = result.loadouts[i];
      textLines.push(`${lo.active ? '▶' : ' '} [${i + 1}] ${lo.title ?? lo.name}`);
      if (!lo.complete) textLines.push('      ⚠ incomplete: not every set family has a matching title');
      const parts: string[] = [];
      parts.push(lo.treeSpec ? `tree "${lo.treeSpec.title}" (#${lo.treeSpec.id})` : 'tree — no match');
      parts.push(lo.itemSet ? `items "${lo.itemSet.title}" (#${lo.itemSet.id})` : 'items — no match');
      parts.push(lo.skillSet ? `skills "${lo.skillSet.title}" (#${lo.skillSet.id})` : 'skills — no match');
      parts.push(lo.configSet ? `config "${lo.configSet.title}" (#${lo.configSet.id})` : 'config — no match');
      textLines.push(`      ${parts.join('  |  ')}`);
    }
    const a = result.active ?? {};
    textLines.push(
      '',
      `Active: tree #${a.treeSpecIndex}, item set #${a.itemSetId}, skill set #${a.skillSetId}, config set #${a.configSetId}.`,
      'Use select_loadout with a loadout name to switch all four families at once.',
    );
    return { content: [{ type: "text" as const, text: textLines.join('\n') }] };
  });
}

export async function handleSelectLoadout(context: LuaHandlerContext, name?: string, index?: number, allowPartial = false) {
  return wrapHandler('select loadout', async () => {
    if (name == null && index == null) {
      throw new Error('Provide a loadout name (or index from list_loadouts)');
    }
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const params: { name?: string; index?: number; allowPartial?: boolean } = {};
    if (name != null) params.name = name;
    if (index != null) params.index = index;
    if (allowPartial) params.allowPartial = true;
    const result = await luaClient.selectLoadout(params);
    const sel = result?.selected;
    const lines: string[] = [`✅ Switched to loadout "${sel?.title ?? sel?.name ?? name ?? index}".`];
    if (sel) {
      const fmt = (label: string, set: any) =>
        `   ${label}: ${set ? `"${set.title}" (#${set.id})` : 'no matching set — left unchanged'}`;
      lines.push(
        fmt('tree spec ', sel.treeSpec),
        fmt('item set  ', sel.itemSet),
        fmt('skill set ', sel.skillSet),
        fmt('config set', sel.configSet),
      );
      if (!sel.complete) {
        const missing = Array.isArray(sel.missing) && sel.missing.length ? ` (no matching ${sel.missing.join(', ')})` : '';
        lines.push('', `⚠ This loadout is incomplete${missing}: the build is now in a mixed state across families.`);
      }
    }
    lines.push('', 'Stats have been recalculated for this loadout.');
    return { content: [{ type: "text" as const, text: lines.join('\n') }] };
  });
}

export interface CreateLoadoutParams {
  title: string;
  copyFrom?: { spec?: number; items?: number; skills?: number; config?: number };
  activate?: boolean;
}

export async function handleCreateLoadout(context: LuaHandlerContext, params: CreateLoadoutParams) {
  return wrapHandler('create loadout', async () => {
    if (!params?.title || !params.title.trim()) {
      throw new Error('Provide a loadout title');
    }
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    const result = await luaClient.createLoadout(params);

    // Single-set families are PoB's wildcard (shared by every loadout); the Lua
    // side reports them in `shared` instead of creating a set that would orphan
    // the other loadouts.
    const shared = result?.shared ?? {};
    const sharedList = Object.keys(shared).filter(k => shared[k]);

    // activate:false returns a bare summary instead of the loadout listing.
    if (!result?.selected) {
      const created = result?.created ?? {};
      const made = Object.keys(created).filter(k => created[k]);
      return {
        content: [{
          type: "text" as const,
          text: `✅ Created loadout "${params.title}" (not activated).\n` +
            `   sets created: ${made.length ? made.join(', ') : 'none — all four titles already existed'}` +
            (sharedList.length ? `\n   shared (only set in its family, used by every loadout): ${sharedList.join(', ')}` : ''),
        }],
      };
    }

    const sel = result.selected;
    const lines: string[] = [`✅ Created loadout "${sel.name}" and switched to it.`];
    const created = result.created ?? {};
    const made = Object.keys(created).filter(k => created[k]);
    lines.push(`   new sets: ${made.length ? made.join(', ') : 'none — existing sets reused'}`);
    if (sharedList.length) {
      lines.push(`   shared: ${sharedList.join(', ')} — the only set in that family, used by every loadout, so no new set was made.`);
    }
    const fmt = (label: string, set: any) =>
      `   ${label}: ${set ? `"${set.title}" (#${set.id})` : 'no matching set'}`;
    lines.push(
      fmt('tree spec ', sel.treeSpec),
      fmt('item set  ', sel.itemSet),
      fmt('skill set ', sel.skillSet),
      fmt('config set', sel.configSet),
    );
    if (!sel.complete) {
      lines.push('', '⚠ Incomplete: a set family has no matching title.');
    }
    lines.push('', 'Stats have been recalculated for this loadout.');
    return { content: [{ type: "text" as const, text: lines.join('\n') }] };
  });
}

export interface CopyLoadoutParams {
  from?: string | number;
  to?: string;
  activate?: boolean;
  allowIncomplete?: boolean;
}

/**
 * PoB derives a loadout name from a set title by stripping a "{a,b}" link block
 * (Modules/Build.lua, SyncLoadouts). Mirror that so collision checks see the same
 * name the loadout dropdown shows.
 */
function loadoutBaseName(title: string | undefined): string {
  const base = String(title ?? '').replace(/\{[^}]*\}/, '').trim();
  return base === '' ? 'Default' : base;
}

/**
 * Duplicate an existing loadout under a new name. create_loadout can already copy
 * from explicit set ids, but it is documented as "create", and its default source
 * is whatever is active — copying loadout A while B is active would silently copy B.
 * This resolves the source loadout's four set ids first, so the copy is taken from
 * the requested loadout regardless of what is currently selected.
 */
export async function handleCopyLoadout(context: LuaHandlerContext, params: CopyLoadoutParams) {
  return wrapHandler('copy loadout', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');

    const listing = await luaClient.listLoadouts();
    const loadouts: any[] = listing?.loadouts ?? [];
    if (loadouts.length === 0) {
      throw new Error('No loadouts in this build — load a build first.');
    }
    const available = loadouts.map((l: any) => l.name).join(', ');

    // Resolve the source loadout.
    let source: any;
    if (params?.from == null) {
      source = loadouts.find((l: any) => l.active);
      if (!source) {
        throw new Error(
          `No active loadout to copy from (the active sets are a mixed state). Pass from with one of: ${available}`,
        );
      }
    } else if (typeof params.from === 'number') {
      const index = Math.trunc(params.from);
      source = loadouts[index - 1];
      if (!source) {
        throw new Error(`Loadout index out of range: ${params.from} (1..${loadouts.length})`);
      }
    } else {
      const needle = String(params.from).trim().toLowerCase();
      const exact = loadouts.filter(
        (l: any) =>
          (l.name ?? '').toLowerCase() === needle ||
          (l.title ?? '').toLowerCase() === needle,
      );
      if (exact.length === 1) {
        source = exact[0];
      } else if (exact.length > 1) {
        throw new Error(
          `Loadout name "${params.from}" is ambiguous: ${exact.map((l: any) => l.name).join(', ')}. Use an index instead.`,
        );
      } else if (/^\d+$/.test(needle)) {
        // No loadout is named like that, so a numeric string is an index.
        const byIndex = loadouts[Number(needle) - 1];
        if (byIndex) {
          source = byIndex;
        }
      } else {
        const partial = loadouts.filter((l: any) => (l.name ?? '').toLowerCase().includes(needle));
        if (partial.length === 1) {
          source = partial[0];
        } else if (partial.length > 1) {
          throw new Error(
            `Loadout name "${params.from}" is ambiguous: ${partial.map((l: any) => l.name).join(', ')}. Use the exact name or an index.`,
          );
        }
      }
      if (!source) {
        throw new Error(`Loadout not found: "${params.from}" (available: ${available})`);
      }
    }

    const missing: string[] = [];
    if (!source.treeSpec) missing.push('tree spec');
    if (!source.itemSet) missing.push('item set');
    if (!source.skillSet) missing.push('skill set');
    if (!source.configSet) missing.push('config set');
    if (missing.length > 0 && params?.allowIncomplete !== true) {
      throw new Error(
        `Loadout "${source.name}" is incomplete — it has no ${missing.join(', ')}. ` +
        'Copying it would create those families EMPTY, not copy anything, so the result would not match the source. ' +
        'Pass allowIncomplete: true to do that anyway.',
      );
    }

    // Every title already in use, so create_loadout cannot silently REUSE a set
    // instead of copying (it reuses any family set whose title matches).
    const specs = await luaClient.listSpecs();
    const itemSets = await luaClient.listItemSets();
    const skillSets = await luaClient.listSkillSets();
    const configSets = await luaClient.listConfigSets();

    const taken = new Map<string, string>();
    const noteTaken = (title: unknown, where: string) => {
      const raw = String(title ?? '').trim();
      const keys = [loadoutBaseName(raw).toLowerCase()];
      if (raw) keys.push(raw.toLowerCase());
      for (const key of keys) {
        if (key && !taken.has(key)) taken.set(key, where);
      }
    };
    for (const s of specs?.specs ?? []) noteTaken(s.title, `tree spec #${s.index}`);
    for (const s of itemSets?.itemSets ?? []) noteTaken(s.title, `item set #${s.id}`);
    for (const s of skillSets?.skillSets ?? []) noteTaken(s.title, `skill set #${s.id}`);
    for (const s of configSets?.configSets ?? []) noteTaken(s.title, `config set #${s.id}`);

    const sourceBase = source.name ?? loadoutBaseName(source.title);
    let destination = typeof params?.to === 'string' ? params.to.trim() : '';
    if (destination === '') {
      const stem = `${sourceBase} (copy)`;
      destination = stem;
      let n = 2;
      while (taken.has(destination.toLowerCase())) {
        destination = `${stem} ${n}`;
        n += 1;
      }
    } else {
      const clash = taken.get(destination.toLowerCase());
      if (clash) {
        throw new Error(
          `Cannot copy to "${destination}": ${clash} already uses that title. Nothing was changed — ` +
          'pick another name, or omit "to" to auto-name the copy.',
        );
      }
    }

    const copyFrom = {
      spec: source.treeSpec?.id,
      items: source.itemSet?.id,
      skills: source.skillSet?.id,
      config: source.configSet?.id,
    };
    const activate = params?.activate !== false;
    const result = await luaClient.createLoadout({ title: destination, copyFrom, activate });

    // activate:false returns a bare summary, so re-list to report the new set ids.
    const destRow = (result?.loadouts ?? (await luaClient.listLoadouts())?.loadouts ?? [])
      .find((l: any) => l.name === destination);
    const selected = result?.selected;
    const created = result?.created ?? {};

    const fmt = (srcSet: any, dstSet: any) =>
      `${srcSet ? `"${srcSet.title}" (#${srcSet.id})` : '— (missing)'} → ${dstSet ? `"${dstSet.title}" (#${dstSet.id})` : 'not created'}`;
    const dstOf = (picked: any, row: any) => picked ?? row;

    const lines: string[] = [
      activate
        ? `✅ Copied loadout "${sourceBase}" → "${destination}" and switched to it.`
        : `✅ Copied loadout "${sourceBase}" → "${destination}" (not activated).`,
      `   tree spec : ${fmt(source.treeSpec, dstOf(selected?.treeSpec, destRow?.treeSpec))}`,
      `   item set  : ${fmt(source.itemSet, dstOf(selected?.itemSet, destRow?.itemSet))}`,
      `   skill set : ${fmt(source.skillSet, dstOf(selected?.skillSet, destRow?.skillSet))}`,
      `   config set: ${fmt(source.configSet, dstOf(selected?.configSet, destRow?.configSet))}`,
    ];

    const shared = result?.shared ?? {};
    const sharedList = (['items', 'skills', 'config'] as const).filter((k) => shared[k] === true);
    const reused = (['spec', 'items', 'skills', 'config'] as const).filter((k) => created[k] !== true && shared[k] !== true);
    if (sharedList.length > 0) {
      lines.push(
        '',
        `   Shared, not copied: ${sharedList.join(', ')}. That family has a single set, which PoB uses for every ` +
        'loadout; a second set would leave the other loadouts without one.',
      );
    }
    if (reused.length > 0) {
      lines.push(
        '',
        `⚠ Sets reused instead of copied for: ${reused.join(', ')}. The copy may share data with another loadout.`,
      );
    }
    if (destRow && destRow.complete === false) {
      lines.push('', '⚠ The copy is incomplete: a set family has no matching title.');
    }
    if (/\{[^}]*\}/.test(source.title ?? '')) {
      lines.push(
        '',
        `   Note: link identifiers in the source title (${source.title}) were not carried over — the copy binds by the plain title "${destination}".`,
      );
    }
    lines.push('', `   Source loadout "${sourceBase}" is unchanged.`);
    if (!activate) {
      lines.push(`   Use select_loadout with name "${destination}" to switch to it.`);
    }
    return { content: [{ type: "text" as const, text: lines.join('\n') }] };
  });
}

export async function handleParseItem(context: LuaHandlerContext, text: string | undefined) {
  return wrapHandler('parse item', async () => {
    if (typeof text !== 'string' || text.trim() === '') {
      throw new Error('item text is required');
    }
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    const item = await luaClient.parseItem(text);
    const lines = [`=== Parsed item: ${item.name ?? item.base} ===`, '', JSON.stringify(item, null, 2)];
    if (item.unparsed.length > 0) {
      lines.push(
        '',
        `WARNING: PoB could not turn ${item.unparsed.length} mod line(s) into modifiers, so they would calculate as nothing. Check the wording against the in-game text before relying on this item: ${item.unparsed.map((l) => JSON.stringify(l)).join(', ')}`,
      );
    }
    lines.push('', 'The loaded build is unchanged; this item was not added or equipped.');
    return { content: [{ type: "text" as const, text: lines.join('\n') }] };
  });
}

const formatPct = (value: number): string => `${value >= 0 ? '+' : ''}${value.toFixed(value !== 0 && Math.abs(value) < 0.1 ? 3 : 2)}%`;

const weightRow = (r: ProbeResult): string =>
  `  ${r.label}  (roll ${r.roll}): DPS ${formatPct(r.dpsPct)}, EHP ${formatPct(r.ehpPct)}${r.status === 'nonlinear' ? '  [nonlinear]' : ''}${r.note ? `  — ${r.note}` : ''}`;

export function formatStatWeights(report: StatWeightReport): string {
  const lines = [
    `=== Stat weights (${report.focus}) ===`,
    '',
    `Measured by substituting ${report.slot} with a copy carrying one extra line, one calculation per line. The loaded build is unchanged.`,
    `Baseline: ${Math.round(report.baseDps).toLocaleString("en-US")} ${report.dpsSource === 'minion' ? 'minion DPS (main skill is a minion skill)' : 'DPS'}, ${Math.round(report.baseEhp).toLocaleString("en-US")} EHP. Each row is the effect of ONE typical high-tier roll of that affix; they are not per-point values, so compare rows rather than scaling them.`,
    '',
  ];
  const offence = report.ranked.filter((r) => r.group === 'offence');
  const defence = report.ranked.filter((r) => r.group === 'defence');
  const section = (title: string, rows: ProbeResult[]) => {
    if (rows.length === 0) return;
    lines.push(`${title}:`, ...rows.map(weightRow), '');
  };
  if (report.focus === 'defence') { section('Defence', defence); section('Offence', offence); }
  else { section('Offence', offence); section('Defence', defence); }

  const unmeasured = report.inert.filter((r) => r.status === 'capped' || r.status === 'unrecognised');
  if (unmeasured.length > 0) {
    lines.push('Capped or not measurable:');
    for (const r of unmeasured) lines.push(`  ${r.label}${r.note ? `  — ${r.note}` : ''}`);
    lines.push('');
  }
  const irrelevant = report.inert.filter((r) => r.status === 'no_effect');
  if (irrelevant.length > 0) {
    lines.push(`No effect on this build (${irrelevant.length}): ${irrelevant.map((r) => r.label).join(', ')}.`);
    lines.push('A zero here means PoB parsed the line and DPS and EHP did not move: the build does not scale that affix, or something else already caps it. A stat outside DPS and EHP (movement speed, recovery, charges) would not show.');
  }
  return lines.join('\n').trimEnd();
}

export async function handleLuaStatWeights(
  context: LuaHandlerContext,
  args: { focus?: WeightFocus; slot?: string },
) {
  return wrapHandler('stat weights', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) throw new Error('Lua client not initialized');
    if (args.focus !== undefined && !['dps', 'defence', 'both'].includes(args.focus)) {
      throw new Error("focus must be 'dps', 'defence' or 'both'");
    }
    // The service needs calc_with's base stats and unparsed lines, which our plain
    // calcWith() does not return (it yields the output alone); adapt to calcWithDetail.
    const client = {
      getItems: () => luaClient.getItems(),
      calcWith: (params: Parameters<typeof luaClient.calcWithDetail>[0]) => luaClient.calcWithDetail(params),
    };
    const { report, note } = await computeStatWeights(client, { focus: args.focus, slot: args.slot });
    if (!report) throw new Error(note ?? 'stat weights produced no result');
    return { content: [{ type: "text" as const, text: formatStatWeights(report) }] };
  });
}

export async function handleExportFullStats(context: LuaHandlerContext, filter?: string) {
  return wrapHandler('export full stats', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    const all = await luaClient.exportFullStats();
    const needle = typeof filter === 'string' ? filter.trim().toLowerCase() : '';
    const picked: Record<string, unknown> = {};
    let total = 0;
    for (const [key, value] of Object.entries(all)) {
      if (key.startsWith('_')) {
        // The minion block is several hundred keys too; apply the filter inside it.
        if (key === '_minion' && needle && value && typeof value === 'object') {
          const sub = Object.fromEntries(
            Object.entries(value as Record<string, unknown>).filter(([k]) => k.toLowerCase().includes(needle)),
          );
          if (Object.keys(sub).length > 0) picked[key] = sub;
          continue;
        }
        picked[key] = value;
        continue;
      }
      total += 1;
      if (!needle || key.toLowerCase().includes(needle)) picked[key] = value;
    }
    const shown = Object.keys(picked).filter((k) => !k.startsWith('_')).length;
    const header = needle
      ? `=== Full PoB stats matching "${needle}": ${shown} of ${total} ===`
      : `=== Full PoB stats: ${total} numeric values ===`;
    return {
      content: [{ type: "text" as const, text: `${header}\n\n${JSON.stringify(picked, null, 2)}` }],
    };
  });
}

/**
 * Timeless jewels as the engine applied them: seed, conqueror, lookup-table status
 * and every conquered passive with its post-conquest stats. The silent failure this
 * exposes is a jewel that is socketed but does nothing (no zlib in a headless engine,
 * an unallocated socket, or a table that failed to load).
 */
export async function handleLuaGetTimelessJewels(context: LuaHandlerContext, includeUnallocated = false) {
  return wrapHandler('get timeless jewels', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error('Lua client not initialized');
    }

    const report = await luaClient.getTimelessJewels();
    const lines: string[] = ['=== Timeless Jewels ===', ''];

    if (!report.zlib) {
      lines.push('⚠️ This engine has no working Inflate (zlib), so NO timeless jewel can take effect.');
      lines.push('   Stats for any build with a timeless jewel are wrong until that is fixed.');
      lines.push('');
    }
    if (report.jewels.length === 0) {
      lines.push('No timeless jewels are socketed in the passive tree.');
      return { content: [{ type: "text" as const, text: lines.join('\n') }] };
    }

    for (const j of report.jewels) {
      const allocated = j.conquered.filter((n) => n.allocated);
      lines.push(`**${j.name}** in socket ${j.socketNodeId} (seed ${j.seed}, ${j.conqueror.type} #${j.conqueror.id})`);
      const problems: string[] = [];
      if (!j.socketAllocated) problems.push('socket not allocated, so the jewel has no effect');
      // PoB loads a lookup table lazily, on first use by an allocated socket, so an
      // unloaded table is only a fault once the socket is allocated.
      if (j.socketAllocated && !j.lutLoaded) problems.push('lookup table did not load, so conquered passives are vanilla');
      if (j.socketAllocated && j.conqueredCount === 0) problems.push('conquers nothing');
      for (const p of problems) lines.push(`  ⚠️ ${p}`);
      lines.push(`  Conquered passives in range: ${j.conqueredCount} (${allocated.length} allocated)`);
      const shown = includeUnallocated ? j.conquered : allocated;
      for (const n of shown) {
        const rename = n.originalName && n.originalName !== n.name ? `${n.originalName} → ${n.name}` : n.name;
        const stats = n.stats.filter((s) => s.trim() !== '').join('; ');
        lines.push(`  - [${n.nodeId}] ${rename}${n.allocated ? '' : ' (unallocated)'}: ${stats}`);
      }
      lines.push('');
    }
    return { content: [{ type: "text" as const, text: lines.join('\n') }] };
  });
}
