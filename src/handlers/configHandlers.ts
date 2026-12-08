import type { AnyLuaClient } from "../pobLuaBridge.js";
import fs from 'fs/promises';
import path from 'path';
import { wrapHandler } from "../utils/errorHandling.js";
import { sanitizeBuildName } from "../utils/pathSanitizer.js";
import { BUILD_DPS_FIELDS, buildDpsFor, resolveBuildDps } from "../utils/buildDps.js";

export interface ConfigHandlerContext {
  getLuaClient: () => AnyLuaClient | null;
  ensureLuaClient: () => Promise<void>;
}

export interface ConfigPresetContext {
  getLuaClient: () => AnyLuaClient | null;
  ensureLuaClient: () => Promise<void>;
  pobDirectory: string;
}

const PRESET_DIR_NAME = '.pob-mcp-presets';

async function getPresetPath(pobDirectory: string, name: string): Promise<string> {
  const dir = path.join(pobDirectory, PRESET_DIR_NAME);
  await fs.mkdir(dir, { recursive: true });
  return sanitizeBuildName(`${name}.json`, dir);
}

export async function handleSaveConfigPreset(context: ConfigPresetContext, name: string) {
  return wrapHandler('save config preset', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua bridge not active. Use lua_load_build first.');

  const config = await luaClient.getConfig();
  const filePath = await getPresetPath(context.pobDirectory, name);
  await fs.writeFile(filePath, JSON.stringify(config, null, 2), 'utf-8');

  return {
    content: [{
      type: 'text' as const,
      text: `✅ Config preset "${name}" saved with ${Object.keys(config).length} settings.\nPath: ${filePath}`,
    }],
  };
  });
}

export async function handleLoadConfigPreset(context: ConfigPresetContext, name: string) {
  return wrapHandler('load config preset', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) throw new Error('Lua bridge not active. Use lua_load_build first.');

  const filePath = await getPresetPath(context.pobDirectory, name);
  let config: Record<string, any>;
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    config = JSON.parse(raw);
  } catch {
    throw new Error(`Preset "${name}" not found. Use save_config_preset to create it first.`);
  }

  await luaClient.setConfig(config);

  return {
    content: [{
      type: 'text' as const,
      text: `✅ Config preset "${name}" loaded (${Object.keys(config).length} settings applied).`,
    }],
  };
  });
}

export async function handleListConfigPresets(context: ConfigPresetContext) {
  return wrapHandler('list config presets', async () => {
  const dir = path.join(context.pobDirectory, PRESET_DIR_NAME);
  let files: string[] = [];
  try {
    files = await fs.readdir(dir);
  } catch { /* dir doesn't exist yet */ }
  const presets = files.filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));

  return {
    content: [{
      type: 'text' as const,
      text: presets.length > 0
        ? `Available config presets:\n${presets.map((p, i) => `${i + 1}. ${p}`).join('\n')}`
        : 'No config presets saved yet. Use save_config_preset to create one.',
    }],
  };
  });
}

/**
 * Handle get_config tool call
 */
export async function handleGetConfig(context: ConfigHandlerContext) {
  return wrapHandler('get config', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) {
    throw new Error("Lua bridge not active. Use lua_start and lua_load_build first.");
  }

  const config = await luaClient.getConfig();
  const labels = await luaClient.getConfigLabels().catch(() => ({} as Record<string, string>));
  const formatted = formatConfigOutput(config, labels);

  return {
    content: [
      {
        type: "text" as const,
        text: formatted,
      },
    ],
  };
  });
}

/**
 * Handle set_config tool call
 */
export async function handleSetConfig(
  context: ConfigHandlerContext,
  args: { config_name: string; value: boolean | number | string }
) {
  return wrapHandler('set config', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) {
    throw new Error("Lua bridge not active. Use lua_start and lua_load_build first.");
  }

  // Get current config to show before/after
  const currentConfig = await luaClient.getConfig();
  const oldValue = currentConfig[args.config_name];

  // Set new value - build params object dynamically
  const params: Record<string, any> = {};
  params[args.config_name] = args.value;
  const setResult = await luaClient.setConfigDetail(params);

  // Read back and VERIFY the value actually landed. Reporting the requested value without
  // checking made unsupported options look like they applied while PoB silently ignored
  // them — sims then ran on stale config and nobody could tell.
  const afterConfig = await luaClient.getConfig();
  const storedValue = afterConfig?.[args.config_name];
  const isUnset = args.value === '__unset__';
  // Custom modifiers live in their own "pob-mcp" Custom Modifiers group, not in the
  // config inputs, so they never read back from get_config; trust what set_config applied.
  const isCustomMods = args.config_name === 'customMods';
  const matches =
    (isUnset && storedValue === undefined) ||
    (isCustomMods && setResult.applied?.customMods !== undefined) ||
    storedValue === args.value ||
    String(storedValue) === String(args.value) ||
    (typeof storedValue === "boolean" && storedValue === (args.value === true || args.value === "true"));

  // Get updated stats
  const newStats = await luaClient.getStats([...BUILD_DPS_FIELDS, 'Life', 'EnergyShield']);
  const newDps = resolveBuildDps(newStats);

  let output = matches ? `=== Configuration Updated ===\n\n` : `=== ⚠ Configuration NOT applied ===\n\n`;
  output += `${args.config_name}:\n`;
  output += `  Old Value: ${formatValue(oldValue)}\n`;
  output += `  Requested: ${formatValue(args.value)}\n`;
  output += isCustomMods
    ? `  Stored:    in the "pob-mcp" Custom Modifiers group${args.value === '' ? ' (removed)' : ''}\n`
    : `  Stored:    ${isUnset && storedValue === undefined ? '(PoB default)' : formatValue(storedValue)}\n`;
  if (!matches) {
    output += `\n⚠ PoB did not store the requested value — do NOT trust any simulation that assumes it applied.\n`;
    output += `  Check the option name against PoB's Config tab (it must match the internal var name).\n`;
  }
  output += `\n`;

  // Custom modifiers apply line by line; a line PoB cannot parse does nothing.
  const unparsed = setResult.rejected?.customModsUnparsed;
  if (isCustomMods && Array.isArray(unparsed) && unparsed.length > 0) {
    output += `⚠ Path of Building could not parse these lines, so they have NO effect: ${unparsed.map((l) => JSON.stringify(l)).join(', ')}\n\n`;
  }

  if (newDps.value > 0) {
    output += `=== Current Stats ===\n`;
    output += `${newDps.label}: ${formatNumber(newDps.value)}\n`;
    if (newStats.Life) output += `Life: ${formatNumber(newStats.Life)}\n`;
    if (newStats.EnergyShield) output += `Energy Shield: ${formatNumber(newStats.EnergyShield)}\n`;
  }

  return {
    content: [
      {
        type: "text" as const,
        text: output,
      },
    ],
  };
  });
}

/**
 * Handle set_pob_view tool call — switch the visible PoB GUI tab.
 */
export async function handleSetPobView(
  context: ConfigHandlerContext,
  args: { mode: string }
) {
  return wrapHandler('set view', async () => {
    await context.ensureLuaClient();
    const luaClient = context.getLuaClient();
    if (!luaClient) {
      throw new Error("Lua bridge not active (TCP mode + PoB running required).");
    }
    const mode = await luaClient.setViewMode(args.mode);
    return {
      content: [{ type: "text" as const, text: `PoB view switched to the ${mode} tab.` }],
    };
  });
}

/**
 * Handle set_enemy_stats tool call
 */
export async function handleSetEnemyStats(
  context: ConfigHandlerContext,
  args: {
    level?: number;
    fire_resist?: number;
    cold_resist?: number;
    lightning_resist?: number;
    chaos_resist?: number;
    armor?: number;
    evasion?: number;
  }
) {
  return wrapHandler('set enemy stats', async () => {
  await context.ensureLuaClient();
  const luaClient = context.getLuaClient();
  if (!luaClient) {
    throw new Error("Lua bridge not active. Use lua_start and lua_load_build first.");
  }

  // Get current DPS before changes
  const oldStats = await luaClient.getStats([...BUILD_DPS_FIELDS, 'Life', 'EnergyShield']);
  // Measure before and after on the same scale, chosen from the starting stats.
  const dpsBasis = resolveBuildDps(oldStats).label;

  // The values before this change, as PoB has them (unset = PoB's default).
  // These were hard-coded (84/40/40/40/20/0/0) whatever the build actually had.
  let oldConfig: Record<string, any> = {};
  try { oldConfig = (await luaClient.getConfig()) ?? {}; } catch { /* show "default" */ }
  const old = (key: string) => (oldConfig[key] ?? '(PoB default)');

  // Build config update params
  const params: Record<string, any> = {};
  const changesSummary: Array<{key: string; old: any; new: any}> = [];

  if (args.level !== undefined) {
    changesSummary.push({ key: "Enemy Level", old: old("enemyLevel"), new: args.level });
    params.enemyLevel = args.level;
  }
  if (args.fire_resist !== undefined) {
    changesSummary.push({ key: "Fire Resist", old: old("enemyFireResist"), new: args.fire_resist });
    params.enemyFireResist = args.fire_resist;
  }
  if (args.cold_resist !== undefined) {
    changesSummary.push({ key: "Cold Resist", old: old("enemyColdResist"), new: args.cold_resist });
    params.enemyColdResist = args.cold_resist;
  }
  if (args.lightning_resist !== undefined) {
    changesSummary.push({ key: "Lightning Resist", old: old("enemyLightningResist"), new: args.lightning_resist });
    params.enemyLightningResist = args.lightning_resist;
  }
  if (args.chaos_resist !== undefined) {
    changesSummary.push({ key: "Chaos Resist", old: old("enemyChaosResist"), new: args.chaos_resist });
    params.enemyChaosResist = args.chaos_resist;
  }
  if (args.armor !== undefined) {
    changesSummary.push({ key: "Armor", old: old("enemyArmour"), new: args.armor });
    params.enemyArmour = args.armor;
  }
  if (args.evasion !== undefined) {
    changesSummary.push({ key: "Evasion", old: old("enemyEvasion"), new: args.evasion });
    params.enemyEvasion = args.evasion;
  }

  // Apply changes
  await luaClient.setConfig(params);

  // Get updated stats
  const newStats = await luaClient.getStats([...BUILD_DPS_FIELDS, 'Life', 'EnergyShield']);

  // Format output
  let output = `=== Enemy Configuration Updated ===\n\n`;

  for (const change of changesSummary) {
    const suffix = change.key.includes("Resist") ? "%" : "";
    const oldText = typeof change.old === 'number' || /^-?\d+(\.\d+)?$/.test(String(change.old)) ? `${change.old}${suffix}` : String(change.old);
    output += `${change.key}: ${oldText} → ${change.new}${suffix}\n`;
  }

  output += `\n=== DPS Update ===\n`;
  const oldDPS = buildDpsFor(oldStats, dpsBasis);
  const newDPS = buildDpsFor(newStats, dpsBasis);
  const percentChange = oldDPS > 0 ? ((newDPS - oldDPS) / oldDPS * 100) : 0;

  output += `Previous ${dpsBasis}: ${formatNumber(oldDPS)}\n`;
  output += `New ${dpsBasis}: ${formatNumber(newDPS)}`;

  if (percentChange !== 0) {
    const sign = percentChange > 0 ? "+" : "";
    output += ` (${sign}${percentChange.toFixed(1)}%)\n`;
  } else {
    output += "\n";
  }

  // Add interpretation
  if (percentChange < -10) {
    output += `\n💡 Enemy configuration significantly reduced DPS. Consider:\n`;
    output += `   - Increasing penetration\n`;
    output += `   - Using exposure/curse\n`;
    output += `   - Checking resistance reduction effects\n`;
  } else if (percentChange > 10) {
    output += `\nDPS increased against this enemy configuration.\n`;
  }

  return {
    content: [
      {
        type: "text" as const,
        text: output,
      },
    ],
  };
  });
}

/**
 * Format configuration output
 */
function formatConfigOutput(config: any, labels: Record<string, string> = {}): string {
  if (!config || typeof config !== 'object') {
    return "=== Configuration State ===\n\nNo configuration data available.\n";
  }

  let output = "=== Configuration State ===\n\n";

  // Build settings
  output += "=== Build Settings ===\n";
  // Dropdowns store a val that differs from the GUI label: bandit "None" reads "Kill all",
  // which made a correct setting look unset.
  const shown = (key: string) =>
    labels[key] ? `${labels[key]} (${config[key]})` : (config[key] || 'None');
  output += `Bandit: ${shown('bandit')}\n`;
  output += `Pantheon Major God: ${shown('pantheonMajorGod')}\n`;
  output += `Pantheon Minor God: ${shown('pantheonMinorGod')}\n`;

  // Enemy settings
  output += "\n=== Enemy Settings ===\n";
  output += `Enemy Level: ${config.enemyLevel ?? 84}\n`;
  if (config.enemyFireResist != null)      output += `Fire Resist: ${config.enemyFireResist}%\n`;
  if (config.enemyColdResist != null)      output += `Cold Resist: ${config.enemyColdResist}%\n`;
  if (config.enemyLightningResist != null) output += `Lightning Resist: ${config.enemyLightningResist}%\n`;
  if (config.enemyChaosResist != null)     output += `Chaos Resist: ${config.enemyChaosResist}%\n`;
  if (config.enemyArmour != null)          output += `Armour: ${config.enemyArmour}\n`;
  if (config.enemyIsBoss != null)          output += `Is Boss: ${config.enemyIsBoss}\n`;

  // Charges
  const chargeFields = [
    ['usePowerCharges', 'Power Charges'],
    ['useFrenzyCharges', 'Frenzy Charges'],
    ['useEnduranceCharges', 'Endurance Charges'],
    ['useSiphoningCharges', 'Siphoning Charges'],
  ] as const;
  const activeCharges = chargeFields.filter(([key]) => config[key]);
  if (activeCharges.length > 0) {
    output += "\n=== Active Charges ===\n";
    for (const [, label] of activeCharges) {
      output += `${label}: enabled\n`;
    }
  }

  // Active conditions
  const conditionFields = Object.entries(config).filter(
    ([key, val]) => key.startsWith('condition') && val === true
  );
  if (conditionFields.length > 0) {
    output += "\n=== Active Conditions ===\n";
    for (const [key] of conditionFields) {
      output += `${key.replace('condition', '')}: true\n`;
    }
  }

  // Active buffs
  const buffFields = Object.entries(config).filter(
    ([key, val]) => key.startsWith('buff') && val === true
  );
  if (buffFields.length > 0) {
    output += "\n=== Active Buffs ===\n";
    for (const [key] of buffFields) {
      output += `${key.replace('buff', '')}: true\n`;
    }
  }

  // Any remaining non-null, non-false keys not already shown
  const knownKeys = new Set([
    'bandit', 'pantheonMajorGod', 'pantheonMinorGod',
    'enemyLevel', 'enemyFireResist', 'enemyColdResist', 'enemyLightningResist',
    'enemyChaosResist', 'enemyArmour', 'enemyIsBoss',
    'usePowerCharges', 'useFrenzyCharges', 'useEnduranceCharges', 'useSiphoningCharges',
  ]);
  const extra = Object.entries(config).filter(
    ([key, val]) =>
      !knownKeys.has(key) &&
      !key.startsWith('condition') &&
      !key.startsWith('buff') &&
      val != null && val !== false
  );
  if (extra.length > 0) {
    output += "\n=== Other Settings ===\n";
    for (const [key, val] of extra) {
      output += `${key}: ${val}\n`;
    }
  }

  output += "\n💡 Use set_config to modify values  |  set_enemy_stats to adjust enemy parameters\n";

  return output;
}

/**
 * Format a value for display
 */
function formatValue(value: any): string {
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (typeof value === 'number') {
    return formatNumber(value);
  }
  return String(value);
}

/**
 * Format a number with thousands separators
 */
function formatNumber(num: number): string {
  return Math.round(num).toLocaleString("en-US");
}
