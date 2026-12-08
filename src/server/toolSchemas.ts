/**
 * Tool Schemas
 *
 * Defines all MCP tool schemas for the PoB server.
 * These schemas describe the available tools, their parameters, and documentation.
 */

export interface JsonSchemaProp {
  type: string;
  description?: string;
  enum?: string[];
  items?: JsonSchemaProp;
  properties?: Record<string, JsonSchemaProp>;
  required?: string[];
  default?: unknown;
}

export interface ToolSchema {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, JsonSchemaProp>;
    required?: string[];
  };
}

/**
 * Get all tool schemas for registration with the MCP server
 */
export function getToolSchemas(): ToolSchema[] {
  return [
    {
      name: "analyze_build",
      description: "Analyze a Path of Building build file and extract detailed information including stats, skills, gear, passive skill tree analysis with keystones, notables, jewel sockets, build archetype detection, and optimization suggestions",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Name of the build file (e.g., 'MyBuild.xml')",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "compare_builds",
      description: "Compare two Path of Building builds side by side",
      inputSchema: {
        type: "object",
        properties: {
          build1: {
            type: "string",
            description: "First build file name",
          },
          build2: {
            type: "string",
            description: "Second build file name",
          },
        },
        required: ["build1", "build2"],
      },
    },
    {
      name: "list_builds",
      description: "List all available Path of Building builds",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "lua_list_characters",
      description: "List all characters on a PoE account via the official API. Does not require the Lua bridge to be enabled. Use this to find a character to import. Account name needs the discriminator (e.g., account#1234). If omitted, falls back to POE_ACCOUNT_NAME.",
      inputSchema: {
        type: "object",
        properties: {
          account_name: {
            type: "string",
            description: "PoE account name including discriminator (e.g., 'account#1234'). Optional when POE_ACCOUNT_NAME is set.",
          },
          realm: {
            type: "string",
            description: "Realm: 'pc', 'xbox', or 'sony' (default: 'pc').",
            enum: ["pc", "xbox", "sony"],
            default: "pc",
          },
        },
      },
    },
    {
      name: "get_build_stats",
      description: "Extract specific stats from a build (Life, DPS, resistances, etc.)",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Name of the build file",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "start_watching",
      description: "Start monitoring the builds directory for changes. Builds will be auto-reloaded when saved in PoB.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "stop_watching",
      description: "Stop monitoring the builds directory for changes.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "get_recent_changes",
      description: "Get a list of recently changed build files.",
      inputSchema: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "Maximum number of recent changes to return (default: 10)",
          },
        },
      },
    },
    {
      name: "watch_status",
      description: "Check if file watching is currently enabled.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "refresh_tree_data",
      description: "Force refresh the passive skill tree data cache. Use this if tree data seems outdated.",
      inputSchema: {
        type: "object",
        properties: {
          version: {
            type: "string",
            description: "Specific tree version to refresh (optional, defaults to all versions)",
          },
        },
      },
    },
    {
      name: "compare_trees",
      description: "Compare passive skill trees between two builds, showing differences in allocated nodes",
      inputSchema: {
        type: "object",
        properties: {
          build1: {
            type: "string",
            description: "First build file name",
          },
          build2: {
            type: "string",
            description: "Second build file name",
          },
        },
        required: ["build1", "build2"],
      },
    },
    {
      name: "get_nearby_nodes",
      description: "Find notable and keystone passives near your current tree allocation. Uses loaded Lua bridge build when no build_name is provided.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build file to analyze (optional if a build is loaded via lua_load_build)",
          },
          max_distance: {
            type: "number",
            description: "Maximum path distance to search (default: 5)",
          },
          filter: {
            type: "string",
            description: "Optional text filter for node names/stats",
          },
        },
      },
    },
    {
      name: "plan_tree_paths",
      description: "Plan the minimum combined passive node cost to reach multiple target notables at once. Finds the shortest path to each target from the current tree, merges shared path prefixes (de-duplicating nodes that lie on multiple paths), and returns the combined node list ready for lua_set_tree. Replaces N separate find_path_to_node calls when planning a milestone build.",
      inputSchema: {
        type: "object",
        properties: {
          target_node_ids: {
            type: "array",
            items: { type: "string" },
            description: "IDs of the destination passive nodes (2–20 targets)",
          },
          build_name: {
            type: "string",
            description: "Build file to route from (optional if a build is loaded via lua_load_build)",
          },
        },
        required: ["target_node_ids"],
      },
    },
    {
      name: "connect_nodes",
      description: "Find the cheapest connected set of passive nodes that links several target nodes (keystones, notables, jewel sockets) to your current tree, sharing travel nodes between targets instead of pathing to each separately. Minimum-point Steiner tree: proven optimal for up to 8 targets, near-optimal above that. Reports points spent, points saved versus separate paths, allocation order, and the stat change via PoB when the Lua bridge is running. Does not modify the build. For a single target use find_path_to_node.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build file to path from (optional). Omit to use the build open in PoB, which also enables the stat preview.",
          },
          target_node_ids: {
            type: "array",
            items: { type: "string" },
            description: "IDs of the passive nodes to connect (max 40)",
          },
          validate: {
            type: "boolean",
            description: "Preview the stat change with PoB calcWith when the Lua bridge is running (default: true)",
          },
        },
        required: ["target_node_ids"],
      },
    },
    {
      name: "find_path_to_node",
      description: "Find the shortest path of passive nodes between two points on the tree. By default routes from the build's current allocation frontier to the target. Supply from_node_id to route between any two arbitrary nodes regardless of the current build — useful for measuring distance between keystones, planning routes across the tree, etc. Each node in the result includes its name, type (Keystone/Notable/travel), and full stat descriptions.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to analyze (optional if a build is loaded via lua_load_build)",
          },
          target_node_id: {
            type: "string",
            description: "ID of the destination passive node",
          },
          from_node_id: {
            type: "string",
            description: "Route from this specific node instead of the build's allocated frontier. Enables any-node-to-any-node routing independent of the current build (e.g. 'how many nodes between Resolute Technique and Iron Reflexes?').",
          },
          show_alternatives: {
            type: "boolean",
            description: "Return up to 3 alternative paths instead of just the shortest (default: false)",
          },
        },
        required: ["target_node_id"],
      },
    },
    {
      name: "get_tree_node",
      description: "Look up a single passive tree node by ID, sourced from PoB community's `tree.lua` (parsed locally, always-current with each PoE league). Returns the node's name, type (Notable/Keystone/Jewel Socket/Mastery/Travel), stats (already rendered to human-readable strings), positional fields (group/orbit/orbitIndex), and in/out connection lists. The schema matches GGG's published data.json EXCEPT for `group`, which uses PoB's internal numbering (stable per-load but differs from GGG). Node IDs and connection IDs ARE stable across both — only group IDs differ. This tool does NOT apply Timeless Jewel transformations; pass through to in-game tooltip for jewel-transformed nodes. See `tree-analysis.md` pitfall on Timeless Jewels.",
      inputSchema: {
        type: "object",
        properties: {
          node_id: {
            type: "string",
            description: "Passive node ID (e.g., '11730' for Endurance)",
          },
          tree_version: {
            type: "string",
            description: "PoE tree version directory under PathOfBuilding/src/TreeData/ (e.g., '3_28'). Optional — defaults to the latest version directory present.",
          },
          raw_json: {
            type: "boolean",
            description: "Return the raw JSON node object instead of a human-readable summary (default: false).",
          },
        },
        required: ["node_id"],
      },
    },
    {
      name: "report_tree_node_discrepancy",
      description: "Record a correction to GGG's passive tree data for a single node — writes to the skilltree fork's `data_patches.json` overlay file. Use only after applying the verification protocol in `reference_data/skilltree/PATCHES.md`: in particular, confirm the discrepancy is NOT a Timeless Jewel transformation (the blank-line tooltip test). After this tool writes to disk, the maintainer must commit and push the fork submodule to share the correction with the community — this tool only modifies the local file. Stamps `verified_date` with today's date automatically.",
      inputSchema: {
        type: "object",
        properties: {
          node_id: {
            type: "string",
            description: "Passive node ID (e.g., '11730').",
          },
          operation: {
            type: "string",
            enum: ["stats_add", "stats_replace", "name_replace", "flags_set"],
            description: "stats_add appends to the existing stats array. stats_replace replaces the whole stats array. name_replace replaces the node's name. flags_set updates flag values like isNotable/isKeystone. See PATCHES.md for guidance on when to use each.",
          },
          value: {
            // Shape depends on operation — see description. Schema validator
            // accepts the broadest type; the handler enforces operation-specific
            // shape with a clear error message.
            type: "string",
            description: "Operation-specific value. For stats_add/stats_replace: pass an array of stat strings (the schema lists type=string for broad compatibility, but the handler accepts arrays/objects too). For name_replace: a single string. For flags_set: an object mapping flag names to values.",
          },
          verified_from: {
            type: "string",
            enum: ["in-game tooltip", "PoB tree data", "PoB lua_get_passive_detail", "wiki", "reddit/forum"],
            description: "Where the correct value was verified. In-game tooltip is the most authoritative source.",
          },
          verified_by: {
            type: "string",
            description: "Who verified the correction (e.g., 'Memophage#4428' or 'Claude').",
          },
          note: {
            type: "string",
            description: "Optional context — why this patch is needed, any caveats.",
          },
        },
        required: ["node_id", "operation", "value", "verified_from", "verified_by"],
      },
    },
    {
      name: "list_tree_patches",
      description: "Audit the current patches in `reference_data/skilltree/data_patches.json`. Lists each entry with its operations, verification metadata, and age in days. Useful for finding stale patches that should be re-verified after a GGG export refresh, or for collecting candidates to submit upstream to GGG.",
      inputSchema: {
        type: "object",
        properties: {
          filter_source: {
            type: "string",
            description: "Only return patches verified from this source (e.g., 'in-game tooltip').",
          },
          min_age_days: {
            type: "number",
            description: "Only return patches older than this many days. Useful for finding stale entries.",
          },
        },
      },
    },
    {
      name: "evaluate_threshold_jewels",
      description: "Evaluate each socketed jewel's 'With at least N <Attribute> in Radius' threshold mods against the build's current tree. Reports whether each threshold is triggered, the current attribute sum in radius, and the margin (positive = triggered with headroom, negative = short by N points). Useful for jewel shopping ('would this Brawn fit my tree?') and for diagnosing missing effects ('I think I have +6% Reservation Efficiency from Conqueror's Efficiency, but the threshold isn't met'). Phase-1 scope: handles Str/Dex/Int attribute thresholds; 'Notable in Radius' and 'Total Attributes' patterns are Phase-2. Reads from the live build via PoB.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "search_crafting_mods",
      description: "Search PoB's structured item-mod table (parsed from `PathOfBuilding/src/Data/ModItem.lua`) for prefixes/suffixes matching combined filters. Returns the *actual* mod entries — affix name, stat lines with roll ranges, mod group (conflict key), minimum ilvl, mod tags, and per-item-class spawn weights. This is the concrete-numbers complement to `suggest_crafting`: use it for 'what mods can roll for +Life on a body armour at ilvl 75?', 'what's the highest tier of fire resistance on a ring?', 'all mods in the IncreasedLife group sorted by level', etc. Require at least one filter — the table has thousands of entries.\n\n`item_tags` carries the item's PoE tag hierarchy in priority order. For accuracy pass the full chain — body armours, helmets, gloves, boots, and shields all carry `armour` plus a base-specific tag like `body_armour` plus an attribute tag like `str_armour` / `str_dex_armour` / `int_armour`. Examples: an Astral Plate is `[\"body_armour\",\"armour\",\"str_armour\"]`; a Sapphire Ring is `[\"ring\"]`; a Hubris Circlet is `[\"helmet\",\"armour\",\"int_armour\"]`; a Vaal Axe is `[\"two_hand_weapon\",\"weapon\",\"axe\"]`. The mod's first weight-entry matching any of these tags wins; if none match, the mod's `default` weight applies.\n\n`type`: 'Prefix' or 'Suffix'. `has_tags` examples: `attribute`, `resource`, `life`, `mana`, `defences`, `damage`, `fire`, `cold`, `lightning`, `physical`, `caster`, `attack`, `critical`, `speed`. The `group` field is PoB's mod-conflict key — two mods with the same group can't roll together (e.g. all `IncreasedLife*` share group `IncreasedLife`).",
      inputSchema: {
        type: "object",
        properties: {
          stat_contains: { type: "string", description: "Case-insensitive substring match against any stat line text (e.g. 'Life', 'Fire Resistance', 'increased Spell Damage')." },
          item_tags: { type: "array", items: { type: "string" }, description: "Item-tag chain (priority order) — restricts to mods rollable on an item carrying any of these tags. Pass the FULL hierarchy: e.g. ['body_armour','armour','str_armour'] for an Astral Plate. See description for examples." },
          type: { type: "string", description: "'Prefix' or 'Suffix' (case-insensitive)." },
          min_level: { type: "number", description: "Minimum item-level for the mod to roll (PoE's mod tier gating)." },
          max_level: { type: "number", description: "Maximum mod level — useful for finding low-tier rolls available at any ilvl." },
          group: { type: "string", description: "Exact PoB mod-group key (e.g. 'IncreasedLife', 'Strength', 'FireResistance'). All mods in a group conflict — only one rolls per item." },
          has_tags: { type: "array", items: { type: "string" }, description: "Mod must include ALL listed PoE mod tags (e.g. ['fire','damage'] for fire damage mods)." },
          affix_contains: { type: "string", description: "Case-insensitive substring match against the affix display name (e.g. 'Tyrannical', 'of the Brute')." },
          limit: { type: "number", description: "Cap on returned results. Default 50, pass 0 for no cap (use with caution)." },
          raw_json: { type: "boolean", description: "Return the raw JSON list of mod entries instead of formatted text. Default false." },
        },
      },
    },
    {
      name: "calculate_mod_odds",
      description: "Compute the probability of hitting target modifiers when rolling a base item, using the game's real spawn weights (from ModItem.lua). Answers 'what are my odds of T1 Life + T1 Fire Resistance on this base at ilvl 86?'. EXACT for the modeled cases: mods drawn weighted from the prefix/suffix pool, one mod per mod-group (sampling without replacement at group level), prefixes/suffixes independent given the slot counts.\n\nEach target is `{stat}` (keyword, e.g. 'maximum Life' — must resolve to a single mod group or you'll get a disambiguation list) OR `{group}` (exact PoB group key, e.g. 'IncreasedLife'), plus optional `min_tier` (worst acceptable tier rank; e.g. 2 = T1 or T2). `method`: 'chaos' (full rare reroll, default, 3/3 slots), 'alt' (magic item, 1 prefix + 1 suffix), or 'essence' (pass `essence_name` — the forced mod is guaranteed and pre-placed). Override slot assumptions with `prefix_count`/`suffix_count` (0–3).\n\nOutput: per-target weight share, P(prefix targets), P(suffix targets), tier-filter factor, combined probability, and estimated full rerolls (1/P). LIMITATIONS (deliberately not modeled — use Craft of Exile for these): fossil/harvest weight changes, meta-craft sequences, exact per-orb affix-count variance, and currency cost.",
      inputSchema: {
        type: "object",
        properties: {
          base_name: { type: "string", description: "PoE base name (e.g. 'Astral Plate', 'Sapphire Ring'). Case-insensitive." },
          ilvl: { type: "number", description: "Item level — gates which tiers are in the pool." },
          targets: {
            type: "array",
            items: {
              type: "object",
              properties: {
                stat: { type: "string", description: "Stat-text keyword (must resolve to one mod group; ambiguous keywords return a disambiguation list)." },
                group: { type: "string", description: "Exact PoB mod-group key (e.g. 'IncreasedLife', 'FireResistance'). Use this to disambiguate." },
                min_tier: { type: "number", description: "Worst acceptable tier rank (1=best). e.g. 2 means T1 or T2 acceptable. Omit = any tier." },
              },
            },
            description: "Target mods you want to hit (1 or more).",
          },
          method: { type: "string", enum: ["chaos", "alt", "essence"], description: "Rolling method. 'chaos' = full rare reroll (default). 'alt' = magic 1p/1s. 'essence' = forced mod (needs essence_name)." },
          essence_name: { type: "string", description: "Required for method 'essence' (e.g. 'Deafening Essence of Greed'). The forced mod is guaranteed." },
          prefix_count: { type: "number", description: "Assumed prefix slots filled (0–3, default 3 for chaos / 1 for alt)." },
          suffix_count: { type: "number", description: "Assumed suffix slots filled (0–3, default 3 for chaos / 1 for alt)." },
          raw_json: { type: "boolean", description: "Return structured JSON. Default false." },
        },
        required: ["base_name", "ilvl", "targets"],
      },
    },
    {
      name: "search_master_crafts",
      description: "Search PoB's bench (master) craft table (`Data/ModMaster.lua`) — the deterministic mods you can add at the crafting bench. Answers 'what can I bench-craft on a ring?', 'what bench crafts give cold resistance?', 'is there a bench craft for movement speed?'. Filters: `stat_contains` (substring on stat text), `item_type` (PoE TYPE name: 'Body Armour', 'Ring', 'Amulet', 'Belt', 'Gloves', 'Boots', 'Helmet', 'Shield', 'Quiver', 'One Handed Sword', 'Two Handed Axe', 'Wand', 'Staff', etc.), `type` (Prefix/Suffix), `has_tags`. Bench crafts are deterministic (no spawn weight / random tier) and occupy a prefix or suffix slot. Multiple level-tiers exist per group; higher level = stronger.",
      inputSchema: {
        type: "object",
        properties: {
          stat_contains: { type: "string", description: "Case-insensitive substring match against the craft's stat text (e.g. 'Cold Resistance', 'Movement Speed', 'maximum Life')." },
          item_type: { type: "string", description: "PoE item TYPE name (NOT a tag) the craft must apply to. Examples: 'Body Armour', 'Ring', 'One Handed Sword'." },
          type: { type: "string", description: "'Prefix' or 'Suffix'." },
          has_tags: { type: "array", items: { type: "string" }, description: "Craft must include all listed mod tags (e.g. ['resistance'])." },
          limit: { type: "number", description: "Max results. Default 50, 0 = no cap." },
          raw_json: { type: "boolean", description: "Return raw JSON. Default false." },
        },
      },
    },
    {
      name: "get_essence_detail",
      description: "Inspect essences (`Data/Essence.lua`). Two modes:\n1. Pass `essence_name` (e.g. 'Deafening Essence of Greed') to see exactly what mod that essence guarantees on each item type — resolved to real stat text from ModItem.lua. Optional `item_type` narrows to one type.\n2. Pass `stat_contains` (e.g. 'maximum Life') to list which essences provide that stat and on which item types.\nEssences reroll a rare and guarantee one specific mod for the item's type. Tier order (strongest first): Deafening > Shrieking > Screaming > Wailing > Weeping > Muttering > Whispering. Essence name lookup is case-insensitive with fuzzy suggestions on miss.",
      inputSchema: {
        type: "object",
        properties: {
          essence_name: { type: "string", description: "Full or partial essence name (e.g. 'Deafening Essence of Greed'). Mode 1." },
          stat_contains: { type: "string", description: "Stat-text substring to find essences that provide it (e.g. 'Fire Resistance'). Mode 2." },
          item_type: { type: "string", description: "Optional PoE item TYPE name to narrow mode-1 results to a single type." },
          raw_json: { type: "boolean", description: "Return raw JSON. Default false." },
        },
      },
    },
    {
      name: "search_eldritch_implicits",
      description: "Look up the Searing Exarch / Eater of Worlds implicit pool for a slot, from PoB's own `Data/ModEldritch.lua` — the table behind the Items tab's 'Add implicit' picker. Answers 'what eldritch implicit can I put on my helmet?', 'which slot gives chaos resistance as an eldritch implicit?', 'what are the tier rolls of % increased Action Speed on boots?'. Returns, per family: the influence that grants it, the slots it can land on, and every tier with its roll range and spawn weight. Weight-0 tiers are hidden — the data carries six tiers per family, but the game cannot roll the impossible ones (e.g. Pinnacle-presence variants start at tier 3). The 'in your Presence' variants (Unique / Pinnacle Atlas Boss) are separate mods, hidden by default. SLOT RULE (enforced): eldritch implicits apply only to body armour, boots, gloves, helmets, and the unique amulet The Eternal Struggle — a plain amulet base is rejected even though the pool carries amulet weights. Static data, no Lua bridge or trade API needed.",
      inputSchema: {
        type: "object",
        properties: {
          base_name: { type: "string", description: "Base item name to resolve the slot from, e.g. 'Hubris Circlet', 'Gale Pace'. Also accepts the eldritch-capable unique's own name ('The Eternal Struggle'). Fuzzy suggestions on a miss." },
          item_type: { type: "string", description: "Slot name instead of a base: 'Helmet', 'Body Armour', 'Gloves', 'Boots' (or 'Amulet', which only applies to The Eternal Struggle)." },
          source: { type: "string", enum: ["both", "exarch", "eater"], description: "Which influence. Default 'both'." },
          stat_contains: { type: "string", description: "Case-insensitive substring over the stat text, e.g. 'resistance', 'attack speed', 'chaos'." },
          include_conditional: { type: "boolean", description: "Include the 'While a Unique Enemy / Pinnacle Atlas Boss is in your Presence' variants. Default false." },
          max_results: { type: "number", description: "Max families returned. Default 20, 0 = no cap." },
          raw_json: { type: "boolean", description: "Return structured JSON. Default false." },
        },
      },
    },
    {
      name: "get_stat_breakdown",
      description: "Explain WHY a stat has its value: tabulates every modifier contributing to it from the live PoB build, with source attribution (which passive, item, or config). Answers 'where does my Life / resistance / armour come from?'. Groups contributions by type — BASE (flat), INC (increased/reduced %), MORE (multiplicative %), OVERRIDE, FLAG — and resolves passive-tree sources to node names. This is SOURCE attribution; for the actual applied multiplier chain (the inc-vs-more diagnosis) use `get_calc_breakdown`.\n\n`stat` is PoB's internal MODIFIER name (CamelCase, no spaces), which often differs from the displayed label. VERIFIED-WORKING names (live-tested): 'Life', 'Mana', 'EnergyShield', 'Armour', 'Evasion', 'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist', 'Str', 'Dex', 'Int', 'LifeRegen', 'ManaRegen', 'MovementSpeed', 'CritChance', 'CritMultiplier'. COMMON TRAPS: resistances are the short '...Resist' form (NOT '...Resistance'); attributes are 'Str'/'Dex'/'Int' (NOT 'Strength'/'Dexterity'/'Intelligence').\n\nGLOBAL vs SKILL config: by default it tabulates the player modDB with NO skill config — complete for unconditional stats (life, resists, attributes, armour/ES, regen, movement speed) but it OMITS skill-conditional mods. Set `use_skill_config: true` to tabulate the MAIN skill's modList with its config instead — this captures skill-conditional modifiers (e.g. 'Damage', 'FireDamage', 'AttackSpeed', 'CritChance' as they apply to the main skill) with full source attribution. For the *whole* damage multiplier chain (base→added→conversion→inc→more→crit→ailment) use `get_calc_breakdown` instead; this tool is per-modifier-name source attribution. Requires a live PoB build (LaunchPoBWithAPI.bat).",
      inputSchema: {
        type: "object",
        properties: {
          stat: { type: "string", description: "PoB internal modifier name (CamelCase, no spaces). Resistances use the SHORT form ('FireResist', 'ColdResist', 'LightningResist', 'ChaosResist'); attributes are 'Str'/'Dex'/'Int'. Also 'Life', 'Mana', 'EnergyShield', 'Armour', 'Evasion', 'LifeRegen', 'ManaRegen', 'MovementSpeed', 'CritChance', 'CritMultiplier'. With use_skill_config: damage names like 'Damage', 'FireDamage', 'AttackSpeed'." },
          actor: { type: "string", enum: ["player", "minion"], description: "Whose modifiers to tabulate. Default 'player'." },
          use_skill_config: { type: "boolean", description: "Tabulate against the MAIN skill's modList + config instead of the global player modDB. Required to capture skill-conditional mods (damage, attack/cast speed, crit for the skill). Default false." },
          raw_json: { type: "boolean", description: "Return structured JSON (with both raw and humanized sources) instead of formatted text. Default false." },
        },
        required: ["stat"],
      },
    },
    {
      name: "get_calc_breakdown",
      description: "Show PoB's OWN computed breakdown for an output stat — the multiplier chain exactly as the Calcs tab displays it: base → added → conversion → increased → more → crit → ailment → total. This is the 'why is my damage / stat this number, and which bucket is weak' view, relayed verbatim from PoB's calc engine (no math re-derived on our side). The complement to `get_stat_breakdown`: this gives the PIPELINE; that gives per-modifier SOURCE attribution (where a bucket's value comes from).\n\n`stat` is a PoB output-stat key (e.g. 'AverageDamage', 'TotalDPS', 'Speed', 'CritChance', 'AverageHit', 'ManaCost', and many more). Call with NO stat (or an unknown one) to get the list of stats that currently have a breakdown for the open build — the available set depends on the build (damage breakdowns require a valid main skill + configured enemy). Requires a live PoB build (LaunchPoBWithAPI.bat).",
      inputSchema: {
        type: "object",
        properties: {
          stat: { type: "string", description: "PoB output-stat key (e.g. 'AverageDamage', 'TotalDPS', 'Speed', 'CritChance'). Omit to list the stats that currently have a breakdown." },
          actor: { type: "string", enum: ["player", "minion"], description: "Whose breakdown. Default 'player'." },
          raw_json: { type: "boolean", description: "Return structured JSON instead of formatted text. Default false." },
        },
      },
    },
    {
      name: "classify_item_affixes",
      description: "Resolve an item's explicit mod lines back to the affixes that produced them, using Path of Building's ModExplicit (legacy ModItem) and ModMaster tables. Reports matched prefix and suffix counts, remaining slots when the classification is complete and unambiguous, affix ranges and minimum item levels, and which lines belong to one hybrid affix. USE THIS BEFORE recommending any craft or reroll: one affix can print several lines, and counting those lines separately inverts the answer (a hybrid energy shield prefix also prints stun recovery, which reads like a suffix). LIMITS: explicit mods only. Unmatched lines may be unrecognized explicit affixes that still occupy slots. Remaining slots are reported as unknown when any lines are unmatched or ambiguous. An item whose lines admit more than one reading is flagged as ambiguous rather than guessed. Slot counts assume a rare, which holds three prefixes and three suffixes; a magic item holds one of each.",
      inputSchema: {
        type: "object",
        properties: {
          mod_lines: {
            type: "array",
            items: { type: "string" },
            description: "The item's mod lines, one per entry, exactly as printed (e.g. '+42 to maximum Life'). PoB tags such as {crafted} are stripped automatically.",
          },
        },
        required: ["mod_lines"],
      },
    },
    {
      name: "find_affix_tiers",
      description: "Look up every tier of a rollable affix in Path of Building's ModExplicit table (ModItem on older installs): prefix or suffix, minimum item level, the value range per entry, and the base tags it can roll on. Displays affix names and item levels without inventing T1/T2 labels from filtered result order. Use it to price an affix before pricing an item, since a top-tier rare suffix often replaces a costly unique built around the same stat. LIMITS: slot filtering uses PoB's base tags, not slot names. Body armour bases carry str_armour / dex_armour / int_armour and their hybrids; influenced variants add a suffix like _elder or _shaper; a plain 'armour' tag exists too and does not cover the attribute-specific ones. Pass several tags when unsure. Mods whose spawn weights are all zero are excluded unless include_unobtainable is set.",
      inputSchema: {
        type: "object",
        properties: {
          search: {
            type: "string",
            description: "Stat wording, affix name, group or mod tag (e.g. 'Chaos Resistance', 'of Bameth', 'ChaosResistance').",
          },
          affix_type: {
            type: "string",
            enum: ["Prefix", "Suffix"],
            description: "Restrict to prefixes or suffixes.",
          },
          slot_tags: {
            type: "array",
            items: { type: "string" },
            description: "PoB base tags the mod must be able to roll on, matched exactly, any one of them. Examples: 'ring', 'amulet', 'belt', 'int_armour', 'body_armour', 'bow'.",
          },
          max_item_level: {
            type: "number",
            description: "Drop tiers the item level cannot reach.",
          },
          include_unobtainable: {
            type: "boolean",
            description: "Include mods with no non-zero spawn weight. They exist in the data but nothing can roll them. Default false.",
            default: false,
          },
          max_results: {
            type: "number",
            description: "Maximum affix groups to return (default 10).",
            default: 10,
          },
        },
        required: ["search"],
      },
    },
    {
      name: "analyze_item_mods",
      description: "Identify each mod line on an item against PoB's data and report tier info + next-tier upgrade target. Two input modes:\n1. `mod_lines` — array of explicit prefix/suffix lines, exactly as PoE shows them (e.g. '+150 to maximum Life'). Append ` {crafted}` / ` {fractured}` to tag those.\n2. `item_slot` — read a live equipped item straight from the open PoB build over TCP (e.g. 'Body Armour', 'Helmet', 'Ring 1', 'Weapon 1'). The tool fetches the item, extracts its explicit/crafted/fractured mods, and auto-derives base_name + ilvl from the item. Requires PoB launched via LaunchPoBWithAPI.bat. (item_slot takes precedence over mod_lines.)\n\nOptional `base_name` (e.g. 'Astral Plate') gates matching by tag chain — sharpens disambiguation and makes tier ladders reflect only mods rollable on the base. Optional `ilvl` filters the tier ladder. Both are auto-filled when item_slot is used.\n\nFor each line: matched mod ID, affix name, mod group, tier rank (e.g. T3 of 13), and the next-tier mod with required ilvl + new value range. `{crafted}` lines match the bench-craft pool (ModMaster.lua). Hybrid-mod continuation lines are collapsed. Provide one of mod_lines or item_slot.",
      inputSchema: {
        type: "object",
        properties: {
          mod_lines: { type: "array", items: { type: "string" }, description: "Array of explicit-mod text lines from the item (one per entry). Omit implicit/unique-specific mods. Append ' {crafted}' or ' {fractured}' to tag those sources." },
          item_slot: { type: "string", description: "Read the item from the live PoB build instead of mod_lines. PoB slot label: 'Body Armour', 'Helmet', 'Gloves', 'Boots', 'Belt', 'Amulet', 'Ring 1', 'Ring 2', 'Weapon 1', 'Weapon 2'. Requires a connected PoB TCP bridge." },
          base_name: { type: "string", description: "PoE base name (e.g. 'Astral Plate'). Auto-derived when item_slot is used. Case-insensitive; fuzzy suggestions on miss." },
          ilvl: { type: "number", description: "Item level — filters tier ladder. Auto-derived when item_slot is used." },
          raw_json: { type: "boolean", description: "Return structured JSON instead of formatted text. Default false." },
        },
      },
    },
    {
      name: "list_craftable_mods_for_base",
      description: "Dump the entire craftable mod space for a specific base item — every prefix and suffix that can roll on it, grouped by mod-group (conflict key) with the highest tier first. Builds on `search_crafting_mods` but resolves the base's tag chain automatically: pass 'Astral Plate' and the tool reads PoB's `Data/Bases/body.lua` to learn the base is `['armour','body_armour','default','str_armour','top_tier_base_item_type']`, then walks ModItem.lua applying PoE's first-match-wins weight resolution per group. Use this for 'what's the entire craftable space on a Hubris Circlet at ilvl 86?', 'what suffixes can I roll on a Steel Ring?', 'show me every life-related mod available on this base'. Output is split PREFIXES / SUFFIXES, with mods within each group sorted by descending level so the highest available tier is on top. Base name lookup is case-insensitive; if the name doesn't resolve, the tool surfaces fuzzy suggestions.",
      inputSchema: {
        type: "object",
        properties: {
          base_name: { type: "string", description: "Exact (case-insensitive) PoE base name, e.g. 'Astral Plate', 'Hubris Circlet', 'Sapphire Ring', 'Vaal Axe'. If not found, the tool returns 5 fuzzy-match suggestions." },
          ilvl: { type: "number", description: "Item level — gates mods whose `level` exceeds this. Omit to list every tier regardless of ilvl." },
          type: { type: "string", description: "Filter to 'Prefix' or 'Suffix' only. Omit for both." },
          tiers_per_group: { type: "number", description: "How many top tiers per mod group to display. Default 1 (top tier only — useful for 'what's the ceiling on this base'). Pass a higher number (e.g. 3) for tier ladders, or 0 for all tiers." },
          hide_unrollable: { type: "boolean", description: "Hide mods whose resolved weight is 0 on this base (essence-only / fossil-only / influenced-only entries that aren't naturally rollable). Default true." },
          stat_contains: { type: "string", description: "Optional substring filter on stat text (e.g. 'Life' to narrow the dump to life-related mods)." },
          raw_json: { type: "boolean", description: "Return structured JSON instead of formatted text. Default false." },
        },
        required: ["base_name"],
      },
    },
    {
      name: "get_atlas_node",
      description: "Look up a single Atlas of Worlds tree node by ID. Returns name, stats, type (Notable/Keystone/Jewel Socket/Mastery/Travel/Wormhole/Ascendancy), positional fields, and in/out connections. Data sourced from `reference_data/atlastree/data.json` (GGG's official atlas-export, mirrored in our community fork submodule). The data_patches.json overlay is applied if present. Unlike `get_tree_node` for the passive tree, there's no jewel-transformation layer — atlas doesn't have Timeless-Jewel-equivalent mechanics. Variants supported: `default`, `league` (current league), `ruthless`, `ruthless-league`.",
      inputSchema: {
        type: "object",
        properties: {
          node_id: { type: "string", description: "Atlas node ID (e.g., '1670' for Fortune's Favour)." },
          variant: { type: "string", description: "Atlas tree variant. Defaults to 'default' (standard atlas).", enum: ["default", "league", "ruthless", "ruthless-league"] },
          raw_json: { type: "boolean", description: "Return raw JSON node object instead of a human-readable summary. Default false." },
        },
        required: ["node_id"],
      },
    },
    {
      name: "search_atlas_nodes",
      description: "Search the atlas tree for nodes matching a keyword (name or stat text). Optional node-type filter (`keystone`, `notable`, `jewel`, `mastery`, `wormhole`, `ascendancy`, `normal`). Useful for finding all atlas notables related to a mechanic (e.g., 'breach', 'expedition', 'heist'). Variant-aware (default/league/ruthless/ruthless-league).",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Substring to match against node names or stat text (case-insensitive)." },
          node_type: { type: "string", description: "Filter to a node type. Omit or pass 'any' for no filter.", enum: ["keystone", "notable", "jewel", "mastery", "wormhole", "ascendancy", "normal", "any"] },
          limit: { type: "number", description: "Max results (default 30)." },
          variant: { type: "string", description: "Atlas tree variant. Defaults to 'default'.", enum: ["default", "league", "ruthless", "ruthless-league"] },
        },
        required: ["query"],
      },
    },
    {
      name: "find_atlas_path_to_node",
      description: "Find the shortest path of passive nodes between two atlas tree nodes (BFS over the undirected in/out graph). The atlas tree's allocation state isn't visible to our tools via the public PoE API, so this tool requires an explicit `from_node_id` — there's no 'from build frontier' mode like in the passive-tree equivalent. Use it to measure distance between two notables, or to plan a route from your current allocation frontier (which you'd tell the tool manually) to a target notable.",
      inputSchema: {
        type: "object",
        properties: {
          target_node_id: { type: "string", description: "Destination atlas node ID." },
          from_node_id: { type: "string", description: "Source atlas node ID (required — atlas allocation isn't API-visible)." },
          variant: { type: "string", description: "Atlas tree variant. Defaults to 'default'.", enum: ["default", "league", "ruthless", "ruthless-league"] },
        },
        required: ["target_node_id", "from_node_id"],
      },
    },
    {
      name: "list_radius_effect_jewels",
      description: "Scan equipped jewels for 'in Radius' mods that aren't Timeless-Jewel transformations and aren't attribute thresholds — i.e. the long tail: Energy From Within, Healthy Mind, Fertile Mind, Might of the Meek, Brute Force Solution, etc. For each match, reports the radius mod lines, a best-effort category (transform / grant / multiplier / other), and the allocated nodes in the jewel's radius. Useful for build-comparison and for noticing when a radius jewel is socketed but not actually affecting much of the tree. PoB already applies the numeric effect in lua_get_stats totals; this tool surfaces WHICH jewels and WHICH nodes so the caller can reason about scope.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "list_cluster_jewel_nodes",
      description: "Summarize what each socketed Cluster Jewel (Large/Medium/Small) contributes to the passive tree — total passives, jewel sockets, the small-passive enchant bonus, additional small-passive mods, and the specific notables added. Reads from the live build via PoB. Cluster jewels often drive the biggest build-shape differences (their notables are frequently the highest-value stats in a build), so this is useful for build comparisons, DPS analyses, and cluster shopping. PoB also stores the actual generated node entries — those still show up in lua_get_tree — but this tool provides the high-level cluster-by-cluster view that's hard to extract otherwise.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "get_tree_node_with_timeless_jewels",
      description: "Return a single passive node's CURRENT in-PoB stats, including any transformations applied by socketed Timeless Jewels (Lethal Pride, Glorious Vanity, etc.). Where `get_tree_node` returns the base data from PoB's tree.lua and `find_jewel_affected_nodes` tells you WHICH nodes are being transformed, this tool tells you WHAT they transform into — by reading PoB's already-computed post-transformation node state. No tooltip pastes, no game-data extraction, no template renderer needed; PoB has already done the work. Requires PoB Lua client (live TCP build or loaded XML). NOTE: requires the patched PathOfBuilding/src/API/BuildOps.lua + Handlers.lua with the `get_node_state` action — restart PoB via LaunchPoBWithAPI.bat after pulling the suite update for this tool to work.",
      inputSchema: {
        type: "object",
        properties: {
          node_id: {
            type: "string",
            description: "Passive node ID (e.g. '11730' for Endurance)",
          },
        },
        required: ["node_id"],
      },
    },
    {
      name: "get_node_power",
      description: "Return passive nodes ranked by PoB's built-in node power score (the same heat-map data shown by 'Show Node Power' on the tree). Each node gets an offence score (DPS contribution) and a defence score (life/armour/ES/evasion contribution). Requires the power to have been calculated — either enable 'Show Node Power' in PoB first, or pass recalculate=true (starts PoB's PowerBuilder; the API drives it in the background and partial data is available immediately). ⚠ Cost scales with the build's calc weight: on a build using the spectre MODELING GROUP (multiple Raise Spectre instances), a full recalculation is ~1300 nodes × several minion environments and can take MINUTES, degrading PoB's responsiveness meanwhile — consider temporarily disabling the modeling group (toggle_socket_group enabled=false) before tree-power work, then re-enabling. The API no longer pre-warms this on connect and never auto-restarts it on build changes (that starved the TCP bridge).",
      inputSchema: {
        type: "object",
        properties: {
          mode: {
            type: "string",
            enum: ["combined", "offence", "defence"],
            description: "Sort order: combined (offence+defence), offence only, or defence only. Default: combined.",
          },
          filter: {
            type: "string",
            enum: ["unallocated", "allocated", "all"],
            description: "Which nodes to include. Default: unallocated (most useful for 'what to take next').",
          },
          max_depth: {
            type: "number",
            description: "Only return nodes within this many hops from the current allocated tree. Omit for no limit.",
          },
          limit: {
            type: "number",
            description: "Maximum number of results to return. Default: 20.",
          },
          recalculate: {
            type: "boolean",
            description: "Force PoB to recompute node power before reading. Use if has_data=false or after changing the build. Default: false.",
          },
        },
      },
    },
    {
      name: "find_jewel_affected_nodes",
      description: "Identify which allocated passive nodes are being TRANSFORMED in-game by socketed Timeless Jewels (Lethal Pride, Glorious Vanity, Militant Faith, Brutal Restraint, Elegant Hubris). Phase-1 scope: identifies AFFECTED nodes by computing each Timeless Jewel's radius and listing the allocated nodes inside it — does NOT yet render the transformed stats. Primary use case: when an in-game tooltip doesn't match `get_tree_node` output, this tool answers \"is the discrepancy attributable to a jewel?\" and prevents false patches (the Endurance/Lethal-Pride case from 2026-05-25). Requires PoB Lua client (live TCP build or loaded XML).",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "get_tree_node_patch",
      description: "Read the current patch entry (if any) for a single node from `data_patches.json`. Returns null/empty if no patch exists. Read-only; use `report_tree_node_discrepancy` to add or update.",
      inputSchema: {
        type: "object",
        properties: {
          node_id: {
            type: "string",
            description: "Passive node ID (e.g., '11730').",
          },
        },
        required: ["node_id"],
      },
    },
    {
      name: "get_build_notes",
      description: "Read the notes/documentation from a PoB build file",
      inputSchema: {
        type: "object",
        properties: {
          build_name: { type: "string", description: "Name of the build file (e.g., 'MyBuild.xml')" },
        },
        required: ["build_name"],
      },
    },
    {
      name: "set_build_notes",
      description: "Write notes/documentation into a PoB build file (overwrites existing notes)",
      inputSchema: {
        type: "object",
        properties: {
          build_name: { type: "string", description: "Name of the build file" },
          notes: { type: "string", description: "Notes content to write (plain text or markdown)" },
        },
        required: ["build_name", "notes"],
      },
    },
  ];
}

/**
 * Get Lua-specific tool schemas (only included if Lua is enabled)
 */
export function getLuaToolSchemas(): any[] {
  return [
    {
      name: "lua_simulate",
      description: "Answer a 'what if' about the build open in PoB without changing it: swap an item into a slot, toggle a flask, allocate or unallocate passives, or pick mastery effects, and get the resulting stats with the change against the current build (DPS, EHP, life/ES, resistances, max hit per damage type, attributes). Reach for this before recommending any gear or tree change: nothing is equipped, allocated or saved. It also reports an attribute requirement the change would leave unmet (PoB quotes full DPS for gear the game would disable) and item lines PoB did not recognise. It does NOT check socket colours, links, item level or affix legality, and it simulates one change set against the current build, not a sequence.",
      inputSchema: {
        type: "object",
        properties: {
          itemText: { type: "string", description: "Full PoB item text to try in slotName (requires slotName). Parsed and calculated, never equipped." },
          slotName: { type: "string", description: "Slot the item replaces, exactly as PoB names it: 'Body Armour', 'Weapon 1', 'Ring 1', 'Amulet', 'Flask 1'. Base types like 'Chest' are rejected; get_equipped_items lists this build's slots." },
          toggleFlask: { type: "number", description: "Flask slot 1-5 to FLIP: an active flask is simulated off, an inactive one on." },
          addNodes: { type: "array", items: { type: "number" }, description: "Passive node IDs to allocate for this calculation." },
          removeNodes: { type: "array", items: { type: "number" }, description: "Passive node IDs to unallocate for this calculation." },
          masteryEffects: { type: "object", description: "Mastery effect choices as { nodeId: effectId } (see suggest_masteries)." },
          useFullDPS: { type: "boolean", description: "Total the DPS of every skill in Full DPS instead of the main skill (slower)." },
        },
      },
    },
    {
      name: "batch_modify",
      description: "Apply up to 25 changes to the build open in PoB as ONE unit: all of them or none. Every change is validated before anything is touched, the build is snapshotted, and the first failure restores the snapshot and checks the restored stats match the pre-batch numbers. Change types: equip_item {item_text, slot}, set_config {config: {...}}, set_tree {nodes, masteryEffects?}, update_tree_delta {addNodes?, removeNodes?}, set_flask_active {index 1-5, active}, set_level {level}. Returns the stat changes. Use lua_simulate first for a what-if; this one really changes the build (unsaved until you save). To try a change set and undo it, take snapshot_build first.",
      inputSchema: {
        type: "object",
        properties: {
          changes: {
            type: "array",
            description: "Changes in order, each an object with a `type` and that type's fields (see the description).",
            items: { type: "object" },
          },
        },
        required: ["changes"],
      },
    },
    {
      name: "generate_weighted_trade_query",
      description: "Build PoB's stat-weighted best-in-slot trade search for a slot of the open build as a trade-site link, OFFLINE: no trade API call, no POE_SESSION_ID, no ToS confirmation needed. The weights are PoB's own (the value each mod adds to the build). Prefer this over find_weighted_trade_items, which makes an API search only to report a match count.",
      inputSchema: {
        type: "object",
        properties: {
          slot: { type: "string", description: "Slot, as PoB names it: 'Belt', 'Helmet', 'Body Armour', 'Ring 1', 'Weapon 1', 'Helmet Abyssal Socket #1'." },
          league: { type: "string", description: "League for the link (default: POE_LEAGUE)." },
          options: { type: "object", description: "Passed to PoB's TradeQueryGenerator (same as find_weighted_trade_items): statWeights, influence1/2, includeCorrupted, maxPrice, sockets, links, special{itemName}." },
          weight_scale: { type: "number", description: "Multiply PoB's weight floor (half the equipped item's score) by this, e.g. 0.5, when a strong item leaves nothing to find." },
        },
        required: ["slot"],
      },
    },
    {
      name: "lua_start",
      description: "Start or connect to the PoB calculation engine. In TCP mode (POB_API_TCP=true) this connects to a running PoB GUI rather than spawning a headless process. PoB must be running via LaunchPoBWithAPI.bat and have a build open. A background keepalive subscript keeps PoB's frame loop ticking at ~60 fps even when PoB is minimised or in the background, so no foreground interaction is needed.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "lua_stop",
      description: "Stop the PoB headless API process and clean up resources.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "lua_new_build",
      description: "Create a new blank build with specified class and ascendancy. In TCP mode this opens the new build in the running PoB GUI. Auto-starts the Lua bridge if needed. Classes and ascendancies (PoE1): Scion: Ascendant | Marauder: Juggernaut, Berserker, Chieftain | Ranger: Raider, Deadeye, Pathfinder | Witch: Occultist, Elementalist, Necromancer | Duelist: Slayer, Gladiator, Champion | Templar: Inquisitor, Hierophant, Guardian | Shadow: Assassin, Trickster, Saboteur",
      inputSchema: {
        type: "object",
        properties: {
          class_name: { type: "string", description: "Class name (e.g., 'Witch', 'Marauder')" },
          ascendancy: { type: "string", description: "Ascendancy class name (optional)" },
        },
        required: ["class_name"],
      },
    },
    {
      name: "lua_close_build",
      description: "Close the currently open build and return to the PoB build list screen. TCP mode only. Use this between batch operations (e.g. import all characters) to keep the GUI clean between builds. After closing, use lua_new_build or lua_load_build to open the next one.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "lua_save_build",
      description: "Save the currently loaded in-memory Lua bridge build to a file. Required before using file-based tools (validate_build, analyze_build, etc.) on an in-memory build. Also works as SAVE-AS: pass a new build_name to write a named version/checkpoint that appears in PoB's own build-load screen (the active build is NOT retargeted, so later saves still go to the original). Saving over a build OTHER than the one currently open is refused unless overwrite: true — it is a silent, permanent replacement and PoB keeps no backup. Call list_builds first when inventing a name.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Output filename (e.g., 'MyBuild.xml'). .xml extension added automatically if missing.",
          },
          overwrite: {
            type: "boolean",
            description: "Allow replacing an EXISTING build file other than the one currently open. Default false. Only set this when the user has asked for that specific file to be replaced — it destroys the previous contents.",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "lua_load_build",
      description: "Load a build file into the PoB calculation engine. In TCP mode this opens the build in the running PoB GUI. AUTO-RETURNS a brief summary (life, DPS, EHP, resistances, top issues) — do NOT immediately follow with lua_get_stats or get_build_issues just to get basic numbers. Call additional tools only when you need details beyond the summary.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Name of the build file to load",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "lua_import_character",
      description: "Import a character from the official PoE API into the currently loaded build (replaces tree, items, and gems). The API sends no Wickerman (Viscera) items, so any already equipped in PoB are kept and listed in the report; a group whose gems changed in game can lose its 'include in Full DPS' flag, which the report warns about. Requires a build loaded via lua_load_build or lua_new_build. If account_name is omitted, falls back to POE_ACCOUNT_NAME. Set POE_SESSION_ID env var for private profiles.",
      inputSchema: {
        type: "object",
        properties: {
          account_name: {
            type: "string",
            description: "PoE account name including discriminator (e.g., 'account#1234'). Optional when POE_ACCOUNT_NAME is set.",
          },
          character_name: {
            type: "string",
            description: "Exact character name to import (case-sensitive).",
          },
          realm: {
            type: "string",
            description: "Realm: 'pc', 'xbox', or 'sony' (default: 'pc').",
            enum: ["pc", "xbox", "sony"],
            default: "pc",
          },
          clear_jewels: {
            type: "boolean",
            description: "Clear existing jewels before importing the new tree (default: true).",
            default: true,
          },
          clear_items: {
            type: "boolean",
            description: "Clear existing equipped items before importing (default: true).",
            default: true,
          },
          clear_skills: {
            type: "boolean",
            description: "Clear existing skill gems before importing (default: true).",
            default: true,
          },
          ignore_weapon_swap: {
            type: "boolean",
            description: "Skip importing the weapon swap slots AND keep the build's existing 'use second weapon set' flag untouched. Use this when you have a custom swap configuration (e.g. leveling weapons in the swap) you want preserved. Default false: import the swap items and force the calc engine to use the primary slots so stats match the character's in-game active set.",
            default: false,
          },
          bandit: {
            type: "string",
            description: "Bandit choice to set after import. The PoE API does not expose this — ask the user which bandit they chose. Values: 'None' (Kill All, +1 passive point in current PoE1 — note the second point that was historically from Kill All is now from the 'Through Sacred Ground' quest), 'Alira' (+5 mana regen, +15% all res, +20% crit multi), 'Kraityn' (+6% atk/cast speed, +6% ailment avoidance, +6% move speed), 'Oak' (+2% life regen, +20 max life, +6% phys reduction).",
            enum: ["None", "Alira", "Kraityn", "Oak"],
          },
        },
        required: ["character_name"],
      },
    },
    {
      name: "lua_import_pobb",
      description: "Load a Path of Building build from a pobb.in or poedb.tw URL (or bare pobb.in ID) into PoB. Accepts: pobb.in URLs (https://pobb.in/abc123), user-namespaced pobb.in URLs (https://pobb.in/u/user/abc123), bare pobb.in IDs (abc123), poedb.tw URLs (https://poedb.tw/us/PathOfBuilding?id=abc123), or poe.ninja PoB links (https://poe.ninja/poe1/pob/abc12). Fetches the build XML, opens it in PoB, and returns a stat summary. In TCP mode this opens the build in the running PoB GUI. Also accepts a raw PoB export code (the string from PoB's Import/Export tab 'Generate' button, URL-safe base64 + zlib), decoded locally with no fetch.",
      inputSchema: {
        type: "object",
        properties: {
          url_or_id: {
            type: "string",
            description: "pobb.in URL (https://pobb.in/abc123), user-namespaced URL (https://pobb.in/u/username/abc123), or raw build ID (abc123). — or a raw PoB export code",
          },
        },
        required: ["url_or_id"],
      },
    },
    {
      name: "lua_share_pobb",
      description: "Export the currently loaded PoB build and upload it to pobb.in (default) or poedb.tw. Returns a shareable URL. No account needed — creates an anonymous paste.",
      inputSchema: {
        type: "object",
        properties: {
          platform: {
            type: "string",
            description: "Paste platform: pobb.in (default) or poedb.tw.",
            enum: ["pobb.in", "poedb.tw"],
            default: "pobb.in",
          },
        },
      },
    },
    {
      name: "get_context_usage",
      description: "Returns real-time token usage for the current Claude Code session: how many tokens are in context, how close to the window limit, and a breakdown of cached vs new tokens. Reads from the Claude Code session JSONL log (~/.claude/projects/). Use this before loading heavy data to gauge available headroom.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "list_specs",
      description: "List all passive tree specs in the currently loaded build. Each spec can have a different tree allocation, class, and ascendancy.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "select_spec",
      description: "Switch the active passive tree spec in the currently loaded build. Recalculates all stats with the selected spec.",
      inputSchema: {
        type: "object",
        properties: {
          index: { type: "number", description: "Spec index (1-based, use list_specs to see available specs)" },
        },
        required: ["index"],
      },
    },
    {
      name: "create_spec",
      description: "Create a new passive tree spec in the current build. Use for leveling guides: create specs titled 'Level 10', 'Level 20', etc. with different tree allocations. Use copyFrom to start from an existing spec and modify.",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string", description: "Title for the new spec (e.g. 'Level 40 Tree')" },
          copyFrom: { type: "number", description: "Spec index (1-based) to copy class/ascendancy/nodes from" },
          activate: { type: "boolean", description: "Whether to switch to the new spec (default: true)" },
        },
      },
    },
    {
      name: "delete_spec",
      description: "Delete a passive tree spec from the current build. Cannot delete the last remaining spec or the currently active spec (switch first with select_spec).",
      inputSchema: {
        type: "object",
        properties: {
          index: { type: "number", description: "Spec index to delete (1-based, use list_specs to see available specs)" },
        },
        required: ["index"],
      },
    },
    {
      name: "rename_spec",
      description: "Rename a passive tree spec in the current build.",
      inputSchema: {
        type: "object",
        properties: {
          index: { type: "number", description: "Spec index to rename (1-based)" },
          title: { type: "string", description: "New title for the spec" },
        },
        required: ["index", "title"],
      },
    },
    {
      name: "list_item_sets",
      description: "List all item sets in the currently loaded build. Each item set can have different gear equipped.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "select_item_set",
      description: "Switch the active item set in the currently loaded build. Recalculates all stats with the selected item set.",
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "number", description: "Item set ID (use list_item_sets to see available item sets)" },
        },
        required: ["id"],
      },
    },
    {
      name: "create_item_set",
      description: "Create a new item set in the current build. Use copyFrom to duplicate an existing item set (all equipped items are copied). Use for testing gear changes without affecting the active set.",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string", description: "Name for the new item set (default: source title with ' (copy)' suffix, or 'Item Set N' for blank)" },
          copyFrom: { type: "number", description: "Item set ID to copy all equipped gear from (use list_item_sets to find IDs). Omit to create a blank set." },
          activate: { type: "boolean", description: "Switch to the new item set immediately after creation (default: false)" },
        },
      },
    },
    {
      name: "list_skill_sets",
      description: "List all skill sets in the currently loaded build. A skill set is a separate set of socket groups/gems (PoB's skill set dropdown).",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "select_skill_set",
      description: "Switch the active skill set in the currently loaded build. Recalculates stats with the selected set's gems.",
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "number", description: "Skill set ID (use list_skill_sets to see available skill sets)" },
        },
        required: ["id"],
      },
    },
    {
      name: "list_config_sets",
      description: "List all config sets in the currently loaded build. A config set is a separate set of configuration assumptions (enemy level, buffs, custom mods).",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "select_config_set",
      description: "Switch the active config set in the currently loaded build. Recalculates stats using that set's configuration.",
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "number", description: "Config set ID (use list_config_sets to see available config sets)" },
        },
        required: ["id"],
      },
    },
    {
      name: "list_loadouts",
      description: "List PoB loadouts. A loadout is not stored data: it is a set of passive tree spec + item set + skill set + config set that share the same title, as shown in PoB's loadout dropdown. Reports each family's match and whether the loadout is complete.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "select_loadout",
      description: "Switch to a loadout, switching passive tree spec, item set, skill set and config set together, as PoB's loadout dropdown does. Matches a loadout title from list_loadouts (case-insensitive), or its plain name when unambiguous. Refuses an incomplete loadout (some family has no matching set) unless allowPartial is true. Use this instead of combining select_spec + select_item_set manually; mixing families silently produces wrong stats.",
      inputSchema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Loadout title or name from list_loadouts, e.g. \"Mapping {1}\" or \"Mapping\"" },
          index: { type: "number", description: "Alternative to name: 1-based index from list_loadouts" },
          allowPartial: { type: "boolean", description: "Switch the families that match even if the loadout is incomplete (default false)" },
        },
      },
    },
    {
      name: "create_loadout",
      description: "Create a complete PoB loadout and switch to it. A loadout is not stored data — PoB derives it from one passive tree spec + item set + skill set + config set that share a title, so this creates (or reuses) all four families under one name. Use it whenever you need a new gear setup that must NOT leak into the existing loadouts: creating only an item set leaves the tree/gems/config from whichever loadout happened to be active, which silently produces wrong stats. Families that already contain a set with this title are reused, so calling it twice with the same title is safe. Copied sets are deep copies (gems are not shared between skill sets). A gear/skill/config family with only ONE set is PoB's wildcard (that set belongs to every loadout), so it is shared rather than given a second set — adding one would leave every other loadout without a set in that family; the result lists such families as shared. Requires a loaded build.",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string", description: "Loadout name, applied to all four set families, e.g. \"REAL\"" },
          copyFrom: {
            type: "object",
            description: "Per-family source to copy from (all optional; ids from list_specs / list_item_sets / list_skill_sets / list_config_sets)",
            properties: {
              spec: { type: "number", description: "Tree spec index (1-based) to copy" },
              items: { type: "number", description: "Item set id to copy" },
              skills: { type: "number", description: "Skill set id to copy" },
              config: { type: "number", description: "Config set id to copy" },
            },
          },
          activate: { type: "boolean", description: "Switch to the new loadout after creating it (default true)" },
        },
        required: ["title"],
      },
    },
    {
      name: "copy_loadout",
      description: "Duplicate an existing loadout under a new name and switch to it. Copies the source loadout's four sets (tree spec, item set, skill set, config set) as deep copies, so editing the copy cannot leak into the source — the usual way to A/B test a gear variant. Unlike create_loadout, the source is the named loadout rather than whatever is currently active, so the active loadout does not affect what gets copied. Omit `from` to copy the active loadout; omit `to` to auto-name the copy \"<name> (copy)\" (then \"(copy) 2\", \"(copy) 3\" …). Refuses to run if the destination title already exists (create_loadout would reuse that set instead of copying) or if the source loadout is incomplete (missing families would be created empty, not copied). A family with a single set is shared with the copy, not duplicated (PoB's wildcard; see create_loadout). Requires a loaded build.",
      inputSchema: {
        type: "object",
        properties: {
          from: {
            description: "Source loadout: name (use list_loadouts) or 1-based index. Defaults to the active loadout.",
            oneOf: [
              { type: "string", description: "Loadout name, e.g. \"ME\"" },
              { type: "number", description: "1-based index from list_loadouts" },
            ],
          },
          to: { type: "string", description: "Name for the copy. Must not collide with any existing loadout/set title. Defaults to \"<source> (copy)\"." },
          activate: { type: "boolean", description: "Switch to the copy after creating it (default true)" },
          allowIncomplete: { type: "boolean", description: "Copy a loadout that is missing families anyway, creating those families empty (default false: refuses)" },
        },
      },
    },
    {
      name: "set_character_level",
      description: "Set the character level for the currently loaded build. Recalculates all stats.",
      inputSchema: {
        type: "object",
        properties: {
          level: {
            type: "number",
            description: "Character level (1-100)",
          },
        },
        required: ["level"],
      },
    },
    {
      name: "export_full_stats",
      truncatable: true,
      description: "Dump every numeric stat PoB calculated for the loaded build's main skill (several hundred keys), plus per-skill DPS and minion stats. Use it when lua_get_stats does not carry the stat you need (for example a specific damage-type conversion, a hit-pool or cost figure, or a *MaximumHitTaken key), or to check the exact key name before passing it to another tool. Pass `filter` to keep only keys containing a substring; an unfiltered call is large. Limits: raw engine keys with no labels or units, values for the main skill only (full-DPS rows are listed under _skillDPS), and non-numeric stats are omitted. Read-only.",
      inputSchema: {
        type: "object",
        properties: {
          filter: { type: "string", description: "Case-insensitive substring; only stat keys containing it are returned (e.g. 'Resist', 'Leech', 'Minion')." },
        },
      },
    },
    {
      name: "lua_get_timeless_jewels",
      description: "List timeless jewels (Glorious Vanity, Lethal Pride, Brutal Restraint, Militant Faith, Elegant Hubris, Heroic Tragedy, and the Abyss eye jewels) as the engine actually applied them: seed, conqueror, whether the lookup table loaded, and every conquered passive with its post-conquest stats. Call this for any build with a timeless jewel before trusting its numbers, and after swapping seeds or sockets.",
      inputSchema: {
        type: "object",
        properties: {
          include_unallocated: {
            type: "boolean",
            description: "Also list conquered passives in range that are not allocated (useful when deciding where to path). Default false.",
          },
        },
      },
    },
    {
      name: "parse_item",
      description: "Check an item text with Path of Building's own parser WITHOUT adding or equipping it: returns the recognised base, rarity, item level, quality, requirements and the implicit / explicit / crafted / fractured / enchant mod lines, and lists any mod line PoB could not turn into a modifier (those calculate as nothing). Use it to validate pasted or hand-written item text before add_item or calc_with-based tools, since a mistyped affix or base otherwise fails silently or is priced as having no effect. Limits: it checks that PoB understands the text, not that the item can exist in game (affix legality, tiers, item level and influence are not validated). Read-only; needs the Lua bridge but no loaded build.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "Full item text in PoB / in-game copy format (max 10240 bytes)." },
        },
        required: ["text"],
      },
    },
    {
      name: "lua_stat_weights",
      description: "Measure what a typical high-tier roll of each common affix is worth to THIS build (minion builds are measured on minion DPS and include minion affixes): percentage change in DPS and in EHP for about sixty affixes (life, resistances, armour, evasion, damage types, speed, crit, flat added damage, penetration), ranked. Use it to decide what to craft or buy for, or to explain why one affix matters more than another on this build. Each probe is a real PoB calculation (a copy of an equipped ring, amulet or armour piece with one extra line, nothing equipped or saved), so the numbers reflect the build's actual scaling, caps and breakpoints rather than a generic weighting. Resistances are limited to the room below their cap; an affix whose effect changes with size is flagged nonlinear; a line PoB cannot parse is reported rather than shown as zero. What it does NOT do: the figures are single-roll effects at the current build, not per-point exchange rates, and they shift as the build changes; it measures DPS and EHP only, so movement speed, recovery, charges and ailment effects are not scored; weapon-local mods (physical damage on a weapon, local attack speed) are not covered; it ranks affixes, not trade listings, and does not price anything.",
      inputSchema: {
        type: "object",
        properties: {
          focus: { type: "string", enum: ["dps", "defence", "both"], description: "What the ranking scores: 'dps', 'defence' (EHP), or 'both' (default, equal weight)." },
          slot: { type: "string", description: "Equipped slot to carry the probe lines, exactly as PoB names it (e.g. 'Ring 2'). Default: the first filled ring, amulet, belt or armour slot, which disturbs the build least." },
        },
      },
    },
    {
      name: "lua_get_ailments",
      description: "Show non-damaging ailments (Shock, Chill, Scorch, Brittle, Sap) with what the DPS calculation is actually crediting next to what the main skill would inflict on the configured enemy. Call this for any build that shocks or chills: PoB applies a chance-based ailment only when its magnitude is entered by hand, so an uncounted shock silently understates every DPS figure. Magnitude is measured for the MAIN skill against the CURRENT enemy config, and it falls off steeply with enemy life, so re-read it per enemy rather than quoting one number for all content.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "lua_get_stats",
      description: "Get comprehensive calculated stats from the currently loaded build (requires lua_load_build first). Use category='offense' for DPS details, category='defense' for survivability, category='all' only when you need everything at once. Avoid calling multiple times with different categories — pick the right one.",
      inputSchema: {
        type: "object",
        properties: {
          category: {
            type: "string",
            description: "Stat category: 'offense', 'defense', 'all' (default: all)",
          },
        },
      },
    },
    {
      name: "minion_dps_breakdown",
      description:
        "Per-skill Full DPS table for minion and multi-skill builds — each flagged socket group's DPS per instance × count, share of total, from PoB's cached calc (free, no recompute, build untouched). Requires socket groups to have 'Include in Full DPS' checked and their Count field set to the real minion quantity (PoB does NOT auto-multiply by minion limit); the tool explains how when nothing is flagged. Also prints a rule-of-thumb realistic estimate from minion uptime ranges. Use whenever a build's damage lives in minions or multiple skills — the main-skill DPS alone under-reports those builds.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "compute_stat_weights",
      description:
        "Measure the loaded build's empirical DPS/EHP sensitivity to individual stat mods (life, attributes, attack/cast speed, crit, flat damage, resists) via non-mutating PoB sims — the user's build is never modified. Returns per-unit weights that replace hand-curated intuition: feed them to find_weighted_trade_items and record them in build-profile.md Sections 3-4. Run at gear/crafting pre-flight and after respecs. Requires the probe_stat_weights PoB API action (reinstall TCP API if missing).",
      inputSchema: {
        type: "object",
        properties: {
          slot: {
            type: "string",
            description: "Carrier slot whose equipped item hosts the probe mods (default: first equipped of Ring 1/Ring 2/Amulet/Belt/Helmet/Boots/Gloves). Results are slot-independent for global mods.",
          },
          mods: {
            type: "array",
            items: { type: "string" },
            description: "Custom probe mod lines (exact PoB item mod text) to test instead of the standard 15-probe battery",
          },
        },
      },
    },
    {
      name: "compute_constraint_margins",
      description:
        "Fill the Current and Margin columns of a build-profile.md Constraint Status table (Section 6) from live PoB stats. Parses the markdown table, maps each Stat row to a PoB output field, computes margin vs the Threshold, and flags violated (🔴) or near-floor (⚠️) constraints. Rows with non-numeric thresholds ('present', 'build-specific') are marked for manual evaluation. Use at analysis pre-flight (playbooks/README.md §2d) instead of computing margins by hand.",
      inputSchema: {
        type: "object",
        properties: {
          profile_path: {
            type: "string",
            description: "Path to the build-profile.md file containing the '| Stat | Tier | Threshold | Current | Margin | Notes |' table",
          },
          write_back: {
            type: "boolean",
            description: "Write the recomputed Current/Margin columns back into the file (default: false = report only)",
          },
        },
        required: ["profile_path"],
      },
    },
    {
      name: "sync_character_cache",
      description:
        "Refresh a character_data/{Account}/{League}/{Character}/ cache from the loaded PoB build: updates meta.json current_stats (life, resists, DPS, EHP, etc.) and level, and refreshes inventory.json equipped/flask entries for slots whose item changed (curated fields on unchanged slots are preserved; jewels/eldritch implicits are never touched). Narrative files (build.md, journal.md) are never modified. Use dry_run=true to preview.",
      inputSchema: {
        type: "object",
        properties: {
          character_dir: {
            type: "string",
            description: "Path to the character directory containing meta.json / inventory.json",
          },
          targets: {
            type: "array",
            items: { type: "string", enum: ["meta", "inventory"] },
            description: "Which files to sync (default: both)",
          },
          dry_run: {
            type: "boolean",
            description: "Report what would change without writing files (default: false)",
          },
        },
        required: ["character_dir"],
      },
    },
    {
      name: "lua_get_tree",
      description: "Get passive tree allocation from currently loaded build",
      inputSchema: {
        type: "object",
        properties: {
          include_node_ids: {
            type: "boolean",
            description: "Include the full list of allocated node IDs in the response (default: false). Omit unless you need to pass node IDs to another tool.",
          },
        },
      },
    },
    {
      name: "lua_set_tree",
      description: "Set passive tree allocation (modifies currently loaded build). IMPORTANT: (1) All nodes must form a connected path from the class start node — any node not reachable through other allocated nodes back to the start will be silently dropped. Use find_path_to_node first to discover the intermediate travel nodes needed to reach your target. (2) Maximum 8 ascendancy points — do not allocate more than 8 ascendancy nodes (excluding the ascendancy start node).",
      inputSchema: {
        type: "object",
        properties: {
          nodes: {
            type: "array",
            items: { type: "string" },
            description: "Array of node IDs to allocate",
          },
          classId: {
            type: "number",
            description: "Class ID (0=Scion, 1=Marauder, 2=Ranger, 3=Witch, 4=Duelist, 5=Templar, 6=Shadow). If omitted, preserves current class.",
          },
          ascendClassId: {
            type: "number",
            description: "Ascendancy class ID (0=None, 1-3 class-specific). Scion: 1=Ascendant | Marauder: 1=Juggernaut, 2=Berserker, 3=Chieftain | Ranger: 1=Raider, 2=Deadeye, 3=Pathfinder | Witch: 1=Occultist, 2=Elementalist, 3=Necromancer | Duelist: 1=Slayer, 2=Gladiator, 3=Champion | Templar: 1=Inquisitor, 2=Hierophant, 3=Guardian | Shadow: 1=Assassin, 2=Trickster, 3=Saboteur",
          },
          masteryEffects: {
            type: "object",
            additionalProperties: { type: "number" },
            description: "Map of mastery node ID -> effect ID. Merged OVER the build's existing selections (unlisted masteries keep their effects). A Mastery node in `nodes` with no effect, here or already on the build, is dropped by PoB.",
          },
        },
        required: ["nodes"],
      },
    },
    {
      name: "update_tree_delta",
      description: "Incrementally add or remove specific passive nodes from the current tree allocation. Automatically finds and includes intermediate path nodes when adding nodes that aren't directly adjacent to the current tree. Safer than lua_set_tree because you only specify the nodes to change, not the entire tree. Note: max 8 ascendancy points allowed.",
      inputSchema: {
        type: "object",
        properties: {
          add_nodes: {
            type: "array",
            items: { type: "string" },
            description: "Node IDs to add to the current allocation",
          },
          remove_nodes: {
            type: "array",
            items: { type: "string" },
            description: "Node IDs to remove from the current allocation",
          },
          mastery_effects: {
            type: "object",
            additionalProperties: { type: "number" },
            description: "Effect to select per Mastery node, as {\"<nodeId>\": <effectId>}. Required to allocate a Mastery (one with no effect is refused, not allocated). Also changes the effect of an already-allocated Mastery. Existing selections are preserved. Get effect IDs from suggest_masteries or search_tree_nodes.",
          },
        },
      },
    },
    {
      name: "lua_get_build_info",
      description: "Get metadata about the currently loaded build: name, character level, class, ascendancy, and tree version. Useful to confirm which build is active after lua_load_build or lua_new_build. Classes and ascendancies (PoE1): Scion: Ascendant | Marauder: Juggernaut, Berserker, Chieftain | Ranger: Raider, Deadeye, Pathfinder | Witch: Occultist, Elementalist, Necromancer | Duelist: Slayer, Gladiator, Champion | Templar: Inquisitor, Hierophant, Guardian | Shadow: Assassin, Trickster, Saboteur",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "get_gem_detail",
      description: "Get authoritative data for any skill or support gem straight from Path of Building's own game data — tags, active-skill type, requirements, cast time, per-level stat scaling, and quality bonus. Sourced from PoB's data (patch-current, matches the in-game gem tooltip), NOT web scraping. Works with no build loaded (reads static game data). Handles base gems (\"Fireball\"), Vaal variants (\"Vaal Summon Skeletons\"), transfigured gems (\"Absolution of Inspiring\"), supports, and minion gems. The result lists the sibling variants that share the base — use an exact variant name from that list to fetch a specific transfigured/Vaal gem. Prefer this over poemcp's get_gem_detail.",
      inputSchema: {
        type: "object",
        properties: {
          gem_name: {
            type: "string",
            description: "Gem name. Exact base name (\"Raise Zombie\"), Vaal variant (\"Vaal Summon Skeletons\"), or transfigured full name (\"Absolution of Inspiring\"). Case-insensitive; must be an exact gem name (not a partial/fuzzy match).",
          },
          levels: {
            type: "array",
            items: { type: "number" },
            description: "Optional gem levels to report (1–max). Omit for the default selection of level 1, a mid level, and max.",
          },
        },
        required: ["gem_name"],
      },
    },
    {
      name: "lua_reload_build",
      description: "Reload the current build from disk, picking up any changes made in PoB GUI or via direct XML editing. If build_name is omitted, reloads the build that is currently loaded (determined via lua_get_build_info).",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Name of the build file to reload (e.g., 'MyBuild.xml'). If omitted, reloads the currently loaded build.",
          },
        },
      },
    },
    {
      name: "search_tree_nodes",
      description: "Search the passive tree by node name or stat text, optionally filtered by node type. Reads PoB's current tree data and marks nodes the loaded build has allocated ([ALLOCATED]), including mastery selections. Preferred over poe-data-mcp's search_passive / get_passive_detail for what a node grants; use get_tree_node for one node by ID.",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Search query for node names or stats",
          },
          node_type: {
            type: "string",
            description: "Filter by node type: 'keystone', 'notable', 'jewel', 'mastery', 'ascendancy', or 'normal' (small travel nodes). Omit to search all types.",
          },
          limit: {
            type: "number",
            description: "Maximum results to return (default: 20)",
          },
        },
        required: ["query"],
      },
    },
    {
      name: "add_item",
      description: "Add an item to the build from item text (paste from game)",
      inputSchema: {
        type: "object",
        properties: {
          no_auto_equip: {
            type: "boolean",
            description: "Add the item without equipping it (default: equip into slot_name, or the item's own slot).",
          },
          item_text: {
            type: "string",
            description: "Full item text from clipboard",
          },
          slot_name: {
            type: "string",
            description: "Slot to equip in: Weapon 1, Weapon 2, Helmet, Body Armour, Gloves, Boots, Amulet, Ring 1, Ring 2, Belt, Flask 1-5",
            enum: ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt", "Flask 1", "Flask 2", "Flask 3", "Flask 4", "Flask 5"],
          },
        },
        required: ["item_text", "slot_name"],
      },
    },
    {
      name: 'clear_item_slot',
      description: 'Remove (unequip) the item from a specific gear slot. Use this to clear a slot before equipping a replacement item, or to test the build without a specific item.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          slot_name: {
            type: 'string',
            description: 'Slot to clear: Weapon 1, Weapon 2, Helmet, Body Armour, Gloves, Boots, Amulet, Ring 1, Ring 2, Belt, Flask 1-5',
            enum: ['Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Belt', 'Flask 1', 'Flask 2', 'Flask 3', 'Flask 4', 'Flask 5'],
          },
        },
        required: ['slot_name'],
      },
    },
    {
      name: "compare_items",
      description:
        "Compare trade copy-pastes against the item currently equipped in a slot, by measuring: each candidate is equipped in turn, PoB recalculates, and FullDPS/TotalDPS/EHP/life/ES plus PoB's own warning count are read off, then the original item is restored. This is the answer to 'is this listing an upgrade and by how much' — no hand maths and no guessing which mods matter for this build. Paste the trade text verbatim (the `Item Class:` / `Note: ~b/o …` lines are fine; the price is parsed out). Requires the loaded build (Lua bridge). Each tested item stays in the build's item list, unequipped — do not save afterwards unless that is intended.",
      inputSchema: {
        type: "object",
        properties: {
          slot: {
            type: "string",
            description: "Slot to test against: 'Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Belt'",
          },
          items: {
            type: "array",
            description: "Trade copy-pastes, in order. Plain strings, or { label, text } when the label should be readable.",
            items: {
              anyOf: [
                { type: "string" },
                {
                  type: "object",
                  properties: { label: { type: "string" }, text: { type: "string" } },
                  required: ["text"],
                },
              ],
            },
          },
          assume_quality: {
            type: "number",
            description: "Quality to assume when a paste does not state one (trade listings omit it). Set 20 to compare 'as it would be after qualitying'.",
          },
          chaos_per_div: {
            type: "number",
            description: "Divine rate in chaos, used to convert parsed prices for the value line (e.g. 225).",
          },
          restore: {
            type: "boolean",
            description: "Put the original item back when done (default true). Set false to leave the last candidate equipped for inspection.",
          },
        },
        required: ["slot", "items"],
      },
    },
    {
      name: "compare_gem_quality",
      description:
        "Measure what a gem's quality is worth: sets the gem to each quality in turn, reads the build's DPS from PoB (minion DPS on minion builds, Full DPS when that is the larger measure), restores the original quality, and prints a table with deltas. Answers 'buy 20/0 or 20/20' with a measurement — quality on some supports is worth exactly 0.0% (utility/defensive quality lines), and that is invisible from the mod text. Quality granted by items (an amulet giving quality to all gems) stays in place, so the numbers are the marginal value of this gem's own quality. Disambiguate with group_index or slot when the same support sits in several links.",
      inputSchema: {
        type: "object",
        properties: {
          gem: { type: "string", description: "Gem name or a distinctive part of it, e.g. 'More Duration', 'Storm Burst of Repulsion'" },
          group_index: { type: "number", description: "1-based socket group index, when the gem name is ambiguous" },
          slot: { type: "string", description: "Slot filter, e.g. 'Body Armour' — alternative to group_index" },
          qualities: {
            type: "array",
            items: { type: "number" },
            description: "Quality values to measure (default [0, 20])",
          },
        },
        required: ["gem"],
      },
    },
    {
      name: "get_equipped_items",
      description: "Get all currently equipped items (empty slots are omitted). Returns name, base, rarity, and all mod lines (implicit, explicit, crafted, enchant) for each equipped item. Use when you need to evaluate gear choices or read specific affixes.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "get_socket_colors",
      description: "Report the actual socket colours and link groups of each equipped item on the loaded build, read from PoB's item data. Per slot: the R/G/B/W/A layout (dash = linked), total sockets, the largest link, and colour counts. Use for colour-dependent items (Triad Grip, Tinkerskin, Prismatic gems) or to check off-colours — data that get_equipped_items and the PoE API character summary do NOT expose.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "toggle_flask",
      description: "Toggle a flask on/off",
      inputSchema: {
        type: "object",
        properties: {
          flask_number: {
            type: "number",
            description: "Flask slot number (1-5)",
          },
          active: {
            type: "boolean",
            description: "true to activate, false to deactivate",
          },
        },
        required: ["flask_number", "active"],
      },
    },
    {
      name: "get_skill_setup",
      description: "Get current skill gem setup. Default main_only=true shows only the main DPS socket group — use this first. Set main_only=false only if you need to see all utility/aura/movement groups too.",
      inputSchema: {
        type: "object",
        properties: {
          main_only: {
            type: "boolean",
            description: "Only show the main socket group (default: true). Set to false to see all socket groups.",
          },
        },
      },
    },
    {
      name: "set_main_skill",
      description: "Set which skill group is the main skill for DPS calculations",
      inputSchema: {
        type: "object",
        properties: {
          skill_part: {
            type: "number",
            description: "Skill part index for skills with several parts (e.g. a channel vs release stage), as numbered in PoB's skill part dropdown.",
          },
          group_index: {
            type: "number",
            description: "Socket group index (1-based)",
          },
          active_skill_index: {
            type: "number",
            description: "Active skill index within group (1-based, optional). Selects which active skill in the group to use for DPS calculation — relevant when a group has multiple active skills.",
          },
        },
        required: ["group_index"],
      },
    },
    {
      name: "create_socket_group",
      description: "Create a new socket group for skill gems",
      inputSchema: {
        type: "object",
        properties: {
          include_in_full_dps: {
            type: "boolean",
            description: "Count this group in PoB's Full DPS.",
          },
          label: {
            type: "string",
            description: "Label for the socket group (e.g., 'Main Skill', 'Auras')",
          },
          slot: {
            type: "string",
            description: "Item slot for sockets (e.g., 'Weapon 1', 'Body Armour')",
            enum: ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt", "Flask 1", "Flask 2", "Flask 3", "Flask 4", "Flask 5"],
          },
          enabled: {
            type: "boolean",
            description: "Whether group is enabled (default: true)",
          },
        },
        required: ["label"],
      },
    },
    {
      name: "add_gem",
      description: "Add a gem to a socket group. IMPORTANT: Use the gem's base name WITHOUT 'Support' suffix — e.g. 'Brutality' not 'Brutality Support', 'Concentrated Effect' not 'Concentrated Effect Support', 'Melee Physical Damage' not 'Melee Physical Damage Support'. The server will auto-resolve names but correct names ensure proper matching.",
      inputSchema: {
        type: "object",
        properties: {
          group_index: {
            type: "number",
            description: "Socket group index (1-based)",
          },
          gem_name: {
            type: "string",
            description: "Gem name WITHOUT 'Support' suffix (e.g. 'Brutality', 'Concentrated Effect', 'Multistrike')",
          },
          level: {
            type: "number",
            description: "Gem level (default: 20)",
          },
          quality: {
            type: "number",
            description: "Gem quality % (default: 0)",
          },
          enabled: {
            type: "boolean",
            description: "Whether gem is enabled (default: true)",
          },
        },
        required: ["group_index", "gem_name"],
      },
    },
    {
      name: "set_gem_level",
      description: "Set the level of a gem",
      inputSchema: {
        type: "object",
        properties: {
          group_index: {
            type: "number",
            description: "Socket group index (1-based)",
          },
          gem_index: {
            type: "number",
            description: "Gem index within group (1-based)",
          },
          level: {
            type: "number",
            description: "New gem level",
          },
        },
        required: ["group_index", "gem_index", "level"],
      },
    },
    {
      name: "set_gem_quality",
      description: "Set the quality of a gem",
      inputSchema: {
        type: "object",
        properties: {
          group_index: {
            type: "number",
            description: "Socket group index (1-based)",
          },
          gem_index: {
            type: "number",
            description: "Gem index within group (1-based)",
          },
          quality: {
            type: "number",
            description: "Quality percentage (0-23 for normal, up to 30+ for corrupted)",
          },
          quality_type: {
            type: "string",
            description: "Type: 'Default', 'Anomalous', 'Divergent', 'Phantasmal' (optional)",
          },
        },
        required: ["group_index", "gem_index", "quality"],
      },
    },
    {
      name: "remove_skill",
      description: "Remove an entire socket group",
      inputSchema: {
        type: "object",
        properties: {
          group_index: {
            type: "number",
            description: "Socket group index to remove (1-based)",
          },
        },
        required: ["group_index"],
      },
    },
    {
      name: "remove_gem",
      description: "Remove a specific gem from a socket group",
      inputSchema: {
        type: "object",
        properties: {
          group_index: {
            type: "number",
            description: "Socket group index (1-based)",
          },
          gem_index: {
            type: "number",
            description: "Gem index to remove (1-based)",
          },
        },
        required: ["group_index", "gem_index"],
      },
    },
    {
      name: "toggle_socket_group",
      description: "Enable or disable an entire socket group (e.g. turn off a mana reservation aura to test its effect on stats), and set its Full-DPS flags. For MINION or multi-skill builds, pass `include_in_full_dps: true` plus `count` (the real minion quantity, e.g. 20 raging spirits) so `minion_dps_breakdown` can report swarm DPS — PoB does NOT auto-multiply by the minion limit, and a group without the flag is absent from Full DPS entirely. The response reports what PoB actually stored.",
      inputSchema: {
        type: "object",
        properties: {
          group_index: {
            type: "number",
            description: "Socket group index (1-based)",
          },
          enabled: {
            type: "boolean",
            description: "true to enable the group, false to disable it",
          },
          include_in_full_dps: {
            type: "boolean",
            description: "Set the group's 'Include in Full DPS' flag. Required for a group to appear in minion_dps_breakdown. Omit to leave unchanged.",
          },
          count: {
            type: "number",
            description: "Number of active instances of this skill (e.g. 20 raging spirits, 10 zombies). PoB multiplies the group's DPS by this. Omit to leave unchanged.",
          },
        },
        required: ["group_index", "enabled"],
      },
    },
    {
      name: "list_spectres",
      description: "List the spectres set on the build (the 'raised' set PoB simulates for Raise Spectre), and optionally search PoB's full spectre library by name. IMPORTANT: character imports NEVER set spectres — the PoE API doesn't report them — so a build with none set simulates generic spectres and misses any player/ally buffs (e.g. Perfect Guardian Turtle's Determination aura). Spectre benefits are also greppable in reference_data/text_lake/spectres.txt (grants: column).",
      inputSchema: {
        type: "object",
        properties: {
          search: {
            type: "string",
            description: "Optional case-insensitive substring to search the spectre library (e.g. 'turtle', 'perfect')",
          },
        },
      },
    },
    {
      name: "set_spectres",
      description: "Set which spectres are 'raised' on the build — the GUI-only spectre picker, now scriptable. Accepts display names (fuzzy: exact id → exact name → unique substring, e.g. 'perfect guardian turtle') or monster metadata ids. Replaces the whole list by default; mode 'add' appends. Triggers a recalc, so player-affecting spectre auras (Determination, Onslaught, etc.) show up in stats immediately. Spectres persist across imports — set once, re-set only when the in-game zoo changes.",
      inputSchema: {
        type: "object",
        properties: {
          spectres: {
            type: "array",
            items: { type: "string" },
            description: "Spectre names or metadata ids, e.g. ['Perfect Guardian Turtle', 'Perfect Forest Warrior']",
          },
          mode: {
            type: "string",
            enum: ["replace", "add"],
            description: "'replace' (default) sets exactly this list; 'add' appends to the existing list",
          },
        },
        required: ["spectres"],
      },
    },
    {
      name: "toggle_gem",
      description: "Enable or disable a specific gem within a socket group",
      inputSchema: {
        type: "object",
        properties: {
          group_index: {
            type: "number",
            description: "Socket group index (1-based)",
          },
          gem_index: {
            type: "number",
            description: "Gem index within group (1-based)",
          },
          enabled: {
            type: "boolean",
            description: "true to enable the gem, false to disable it",
          },
        },
        required: ["group_index", "gem_index", "enabled"],
      },
    },
    {
      name: "setup_skill_with_gems",
      description: "Setup a complete skill with multiple support gems in one operation. Does NOT auto-set as main skill for DPS. Call set_main_skill with the returned group_index afterward if this should be the primary DPS skill.",
      inputSchema: {
        type: "object",
        properties: {
          enabled: {
            type: "boolean",
            description: "Whether the new group is enabled (default true).",
          },
          include_in_full_dps: {
            type: "boolean",
            description: "Count this group in PoB's Full DPS.",
          },
          label: {
            type: "string",
            description: "Label for skill group",
          },
          active_gem: {
            type: "string",
            description: "Active skill gem name",
          },
          support_gems: {
            type: "array",
            items: { type: "string" },
            description: "Array of support gem names",
          },
          slot: {
            type: "string",
            description: "Item slot (optional)",
            enum: ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt", "Flask 1", "Flask 2", "Flask 3", "Flask 4", "Flask 5"],
          },
        },
        required: ["label", "active_gem", "support_gems"],
      },
    },
    {
      name: "add_multiple_items",
      description: "Add multiple items at once (efficient bulk operation)",
      inputSchema: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                item_text: { type: "string" },
                slot_name: { type: "string" },
              },
              required: ["item_text", "slot_name"],
            },
            description: "Array of items to add",
          },
        },
        required: ["items"],
      },
    },
    {
      name: "suggest_masteries",
      description: "Analyze all allocated mastery nodes and suggest the best effect choices by simulating each option's DPS/EHP impact. Requires a build to be loaded via lua_load_build.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "plan_leveling",
      description: "Generate an act-by-act leveling progression guide for a build, including skill gem progression, lab timing, and passive tree priority order",
      inputSchema: {
        type: "object",
        properties: {
          build_name: { type: "string", description: "Build file to read class/skill from (optional if build loaded in Lua bridge)" },
          class_name: { type: "string", description: "Override class name (e.g. 'Witch', 'Ranger')" },
          main_skill: { type: "string", description: "Override main skill name" },
          ascendancy: { type: "string", description: "Override ascendancy name" },
        },
      },
    },
    {
      name: "find_item_upgrades",
      description: "Generate a shopping spec for a gear slot — describes what item type, base, and mods to look for based on the build's current gaps (resistances, life, ES, DPS). Works with a loaded build in the Lua bridge. No trade API required.",
      inputSchema: {
        type: "object",
        properties: {
          slot: {
            type: "string",
            description: "Gear slot to get a shopping spec for (e.g., 'Helmet', 'Body Armour', 'Boots', 'Gloves', 'Belt', 'Amulet', 'Ring 1', 'Ring 2', 'Weapon 1', 'Weapon 2')",
          },
          build_name: {
            type: "string",
            description: "Build file to analyze (optional if a build is loaded via lua_load_build)",
          },
          priority: {
            type: "string",
            description: "What to optimize for: 'dps', 'defense', 'resistance', or 'balanced' (default: 'balanced')",
            enum: ["dps", "defense", "resistance", "balanced"],
          },
        },
        required: ["slot"],
      },
    },
  ];
}

/**
 * Get optimization tool schemas
 */
export function getOptimizationToolSchemas(): any[] {
  return [
    {
      name: "analyze_defenses",
      description: "Ranks a build's defences by the BINDING CONSTRAINT: the max hit PoB computes per damage type (physical/fire/cold/lightning/chaos), lowest first, so you can see which hit kills the character and how much headroom the rest have. Use this before recommending any defensive purchase: TotalEHP averages across damage types and ranks a patch to the strongest type about level with one to the weakest. Also reports the layers (avoidance/mitigation/recovery, suppression, block, armour/PDR, regen). Limits: max hits use CAPPED resistance, so capped types tie and overcap counts for nothing; figures are for the current config and enemy settings. validate_build does NOT report max hits.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to analyze (default: the build open in PoB)",
          },
          sweep_resistances: {
            type: "boolean",
            description: "Also measure how far the weakest resistance is worth buying: steps it up 5% at a time on the real engine (a few seconds) and reports where the floor changes hands. Each step is a hypothetical calculation through a copy of an equipped item; the build is never changed.",
          },
        },
        required: [],
      },
    },
    {
      name: "suggest_optimal_nodes",
      description: "AI-powered suggestion of optimal passive nodes based on build goals",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to optimize",
          },
          goal: {
            type: "string",
            description: "Optimization goal: 'damage', 'defense', 'life', 'es', or stat name",
          },
          points_available: {
            type: "number",
            description: "Number of passive points to spend (default: 10)",
          },
        },
        required: ["build_name", "goal"],
      },
    },
    {
      name: "optimize_tree",
      description: "Lists passive nodes within 3 steps of the current tree that match a goal (damage / defense / life / es). Suggestions only: nothing is removed or simulated. For measured gains per node use get_passive_upgrades or get_node_power, and verify travel cost with find_path_to_node.",
      inputSchema: {
        type: "object",
        properties: {
          max_points: {
            type: "number",
            description: "How many node suggestions to return (default 10).",
          },
          build_name: {
            type: "string",
            description: "Build to optimize",
          },
          goal: {
            type: "string",
            description: "Primary optimization goal: 'damage', 'defense', 'balanced'",
          },
          constraints: {
            type: "object",
            description: "Optional {minLife, minES, protectedNodes}. Reported back only: suggestions are additions, so nothing is removed, and Life/ES minimums are not checked.",
          },
        },
        required: ["build_name", "goal"],
      },
    },
    {
      name: "analyze_items",
      description: "Analyze equipped items and suggest upgrades or improvements",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to analyze",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "optimize_skill_links",
      description: "Analyze skill gem setups for 'more' multipliers, penetration, and support gem synergies. Flags missing multiplicative damage supports and suggests clear-speed vs bossing balance.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to analyze",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "create_budget_build",
      description: "Create a league-start/budget-friendly version of a build",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to create budget version of",
          },
          budget_tier: {
            type: "string",
            description: "Budget tier: 'league-start', 'low', 'medium' (default: league-start)",
          },
        },
        required: ["build_name"],
      },
    },
  ];
}

/**
 * Get configuration tool schemas (Phase 9)
 */
export function getConfigToolSchemas(): any[] {
  return [
    {
      name: "get_config",
      description: "View current configuration state including charge usage, enemy settings, and active conditions. Requires Lua bridge with a loaded build.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "set_config",
      description: "Modify any Path of Building Config-tab option. `config_name` must be PoB's internal var name; an unrecognised name is rejected with an error (never silently ignored), and the response reports the value PoB actually STORED — if it says NOT applied, do not trust a sim that assumes it. Common keys — Charges: usePowerCharges, useFrenzyCharges, useEnduranceCharges | Conditions: conditionFortify, conditionLeeching, conditionOnFullLife | Buffs: buffOnslaught, minionbuffUnholyMight | Ailments/debuffs: multiplierWitheredStackCount | Enemy: enemyIsBoss ('Shaper'/'Pinnacle'/false), enemyLevel | Build: bandit ('None'/'Oak'/'Alira'/'Kraityn'), pantheonMajorGod, pantheonMinorGod | Custom modifiers: config_name 'customMods' with newline-separated modifier lines (e.g. 'Minions deal 20% increased Damage') writes a dedicated 'pob-mcp' Custom Modifiers group — the user's own groups are untouched, '' removes ours, and any line PoB cannot parse is reported as having no effect. Pass value '__unset__' to clear any option back to PoB's default. Call get_config to see all currently-set values.",
      inputSchema: {
        type: "object",
        properties: {
          config_name: {
            type: "string",
            description: "Name of configuration input to change (e.g., 'usePowerCharges', 'enemyIsBoss', 'conditionFortify')",
          },
          value: {
            description: "New value (boolean for most flags, number for counts)",
          },
        },
        required: ["config_name", "value"],
      },
    },
    {
      name: "set_pob_view",
      description: "Switch the visible tab in the live Path of Building GUI (TCP mode) so a human can watch what you're changing in real time. Modes: TREE, SKILLS, ITEMS, CALCS, CONFIG, NOTES, IMPORT, PARTY, COMPARE. Mutating tools already auto-switch to the relevant tab before they run (import→TREE, gem edits→SKILLS, item edits→ITEMS); use this for explicit control. No visible effect in headless mode.",
      inputSchema: {
        type: "object",
        properties: {
          mode: {
            type: "string",
            enum: ["TREE", "SKILLS", "ITEMS", "CALCS", "CONFIG", "NOTES", "IMPORT", "PARTY", "COMPARE"],
            description: "The PoB tab to display.",
          },
        },
        required: ["mode"],
      },
    },
    {
      name: "set_enemy_stats",
      description: "Configure enemy parameters for DPS calculations. Test against different enemy types (map boss, Shaper, Maven). Requires Lua bridge.",
      inputSchema: {
        type: "object",
        properties: {
          level: {
            type: "number",
            description: "Enemy level (default: 84)",
          },
          fire_resist: {
            type: "number",
            description: "Fire resistance % (default: 40)",
          },
          cold_resist: {
            type: "number",
            description: "Cold resistance % (default: 40)",
          },
          lightning_resist: {
            type: "number",
            description: "Lightning resistance % (default: 40)",
          },
          chaos_resist: {
            type: "number",
            description: "Chaos resistance % (default: 20)",
          },
          armor: {
            type: "number",
            description: "Enemy armor value",
          },
          evasion: {
            type: "number",
            description: "Enemy evasion value",
          },
        },
      },
    },
    {
      name: "save_config_preset",
      description: "Save the current configuration (charges, conditions, enemy settings) as a named preset for quick reuse",
      inputSchema: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Preset name (e.g. 'bossing', 'mapping', 'full-charges')",
          },
        },
        required: ["name"],
      },
    },
    {
      name: "load_config_preset",
      description: "Load a previously saved configuration preset, restoring all charge, condition, and enemy settings at once",
      inputSchema: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Preset name to load",
          },
        },
        required: ["name"],
      },
    },
    {
      name: "list_config_presets",
      description: "List all saved configuration presets",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
  ];
}

/**
 * Get build validation tool schemas (Phase 7)
 */
export function getValidationToolSchemas(): any[] {
  return [
    {
      name: "validate_build",
      description: "Comprehensive build validation: resistances, life pool, defensive layers (avoidance/mitigation/recovery), mana sustain, accuracy, flask immunities, damage scaling. Provides prioritized critical/warning/info recommendations. PREFER this over get_build_issues + analyze_defenses — it covers both in one call. Do not call all three.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to validate. If omitted and Lua bridge is active, validates currently loaded build.",
          },
        },
      },
    },
  ];
}

/**
 * Get skill gem analysis tool schemas (Phase 11)
 */
export function getSkillGemToolSchemas(): any[] {
  return [
    {
      name: "analyze_skill_links",
      description: "DEPRECATED, will be removed: heuristic, not calculated by PoB. Rates gems from a small hand-written table, so most skills fall back to a 'Generic' archetype and the advice is unreliable. To compare supports, swap them with add_gem / remove_gem / toggle_gem and read lua_get_stats (build-optimization-sim playbook); for quality, use compare_gem_quality. Analyze skill gem setup and evaluate support gem choices. Detects build archetype, rates each support gem, and identifies issues with current setup.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Saved build to analyze. Omit it to read the build open in PoB (live, unsaved changes included); give a saved build's name (with or without .xml) to read that file instead.",
          },
          skill_index: {
            type: "number",
            description: "Which socket group to analyze, counting enabled groups that have gems from 0. Default: the main skill for the live build, the first group for a saved file.",
          },
        },
        required: [],
      },
    },
    {
      name: "suggest_support_gems",
      description: "DEPRECATED, will be removed: heuristic, not calculated by PoB. Rates gems from a small hand-written table, so most skills fall back to a 'Generic' archetype and the advice is unreliable. To compare supports, swap them with add_gem / remove_gem / toggle_gem and read lua_get_stats (build-optimization-sim playbook); for quality, use compare_gem_quality. Get support gem recommendations based on build archetype. Provides ranked suggestions with DPS estimates, cost, and reasoning.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Saved build to analyze. Omit it to read the build open in PoB (live, unsaved changes included); give a saved build's name (with or without .xml) to read that file instead.",
          },
          skill_index: {
            type: "number",
            description: "Which socket group to optimize, counting enabled groups that have gems from 0. Default: the main skill for the live build, the first group for a saved file.",
          },
          count: {
            type: "number",
            description: "Number of suggestions to return (default: 5)",
          },
          include_exceptional: {
            type: "boolean",
            description: "Include Exceptional gem recommendations (default: true)",
          },
          budget: {
            type: "string",
            description: "Budget tier: 'league_start', 'mid_league', or 'endgame' (default: 'endgame')",
          },
        },
        required: [],
      },
    },
    {
      name: "compare_gem_setups",
      description: "DEPRECATED, will be removed: heuristic, not calculated by PoB. Rates gems from a small hand-written table, so most skills fall back to a 'Generic' archetype and the advice is unreliable. To compare supports, swap them with add_gem / remove_gem / toggle_gem and read lua_get_stats (build-optimization-sim playbook); for quality, use compare_gem_quality. Compare multiple gem configurations side-by-side (structure only, no DPS).",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to test",
          },
          skill_index: {
            type: "number",
            description: "Which skill to test (default: 0)",
          },
          setups: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                gems: {
                  type: "array",
                  items: { type: "string" },
                },
              },
              required: ["name", "gems"],
            },
            description: "Array of gem setups to compare (minimum 2)",
          },
        },
        required: ["build_name", "setups"],
      },
    },
    {
      name: "validate_gem_quality",
      description: "Check all gems for quality and level improvements. Identifies missing quality, Exceptional upgrade opportunities, and corruption targets. The quality and level checks cover every gem; Exceptional suggestions only cover the few supports in a hand-written table.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to validate",
          },
          include_corrupted: {
            type: "boolean",
            description: "Include corruption recommendations for 21/23 gems (default: true)",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "find_optimal_links",
      description: "DEPRECATED, will be removed: heuristic, not calculated by PoB. Rates gems from a small hand-written table, so most skills fall back to a 'Generic' archetype and the advice is unreliable. To compare supports, swap them with add_gem / remove_gem / toggle_gem and read lua_get_stats (build-optimization-sim playbook); for quality, use compare_gem_quality. Auto-generate a support gem combination for a skill based on budget and optimization goal. Provides step-by-step upgrade path.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to optimize",
          },
          skill_index: {
            type: "number",
            description: "Which skill to optimize (default: 0)",
          },
          link_count: {
            type: "number",
            description: "Number of links (4, 5, or 6)",
          },
          budget: {
            type: "string",
            description: "Budget tier: 'league_start', 'mid_league', or 'endgame' (default: 'endgame')",
          },
          optimize_for: {
            type: "string",
            description: "Optimization target: 'dps', 'clear_speed', 'bossing', or 'defense' (default: 'dps')",
          },
        },
        required: ["build_name", "link_count"],
      },
    },
    {
      name: "gem_upgrade_path",
      description: "Generate a prioritized gem upgrade shopping list showing which gems to level, quality, and upgrade to Exceptional versions, ordered by impact and budget",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build file (optional if loaded in Lua bridge)",
          },
          budget: {
            type: "string",
            description: "Budget tier: 'league_start', 'mid_league', 'endgame' (default: endgame)",
          },
        },
      },
    },
  ];
}

/**
 * Get export and persistence tool schemas (Phase 8)
 */
export function getExportToolSchemas(): any[] {
  return [
    {
      name: "export_build",
      description: "Export a copy of a build to an XML file. Creates a variant/copy from an existing build file. NOTE: This does NOT export from Lua bridge - use save_tree to apply Lua bridge modifications back to files.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Source build filename (e.g., 'MyBuild.xml')",
          },
          output_name: {
            type: "string",
            description: "Output filename (without .xml extension)",
          },
          output_directory: {
            type: "string",
            description: "Target directory (optional, defaults to POB_DIRECTORY/.pob-mcp/exports)",
          },
          overwrite: {
            type: "boolean",
            description: "Allow overwriting existing file (default: false)",
          },
          notes: {
            type: "string",
            description: "Additional notes to append to build notes",
          },
        },
        required: ["build_name", "output_name"],
      },
    },
    {
      name: "save_tree",
      description: "Update only the passive tree in an existing build file. Use this to apply tree optimizations or Lua bridge modifications back to the original build.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Target build filename to update",
          },
          nodes: {
            type: "array",
            items: { type: "string" },
            description: "Array of node IDs to allocate",
          },
          mastery_effects: {
            type: "object",
            description: "Mastery selections as object mapping node ID to effect ID (optional)",
          },
          backup: {
            type: "boolean",
            description: "Create backup before modifying (default: true)",
          },
        },
        required: ["build_name", "nodes"],
      },
    },
    {
      name: "snapshot_build",
      description: "Create a versioned snapshot of a build for easy rollback. Snapshots are stored separately with metadata tracking stats and changes.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to snapshot",
          },
          description: {
            type: "string",
            description: "Description of this snapshot (optional)",
          },
          tag: {
            type: "string",
            description: "User-friendly tag (e.g., 'before-respec', 'league-start') (optional)",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "list_snapshots",
      description: "List all snapshots for a build with metadata and stats",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to list snapshots for",
          },
          limit: {
            type: "number",
            description: "Maximum number of snapshots to return (optional)",
          },
          tag_filter: {
            type: "string",
            description: "Filter by tag (optional)",
          },
        },
        required: ["build_name"],
      },
    },
    {
      name: "restore_snapshot",
      description: "Restore a build from a snapshot. Optionally creates a backup of current state before restoring.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to restore",
          },
          snapshot_id: {
            type: "string",
            description: "Snapshot ID (timestamp) or tag to restore from",
          },
          backup_current: {
            type: "boolean",
            description: "Create snapshot of current state before restore (default: true)",
          },
        },
        required: ["build_name", "snapshot_id"],
      },
    },
    {
      name: "export_build_summary",
      description: "Generate a clean markdown summary of the loaded build suitable for sharing on Reddit, Discord, or as build documentation",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
  ];
}

/**
 * Offline trade-URL tool schemas (NO Trade API dependency).
 *
 * These are always registered, including when POE_TRADE_ENABLED is false,
 * because building a trade-site URL costs zero API requests.
 */
export function getTradeUrlToolSchemas(): any[] {
  return [
    {
      name: "generate_trade_url",
      description:
        "Build a pathofexile.com trade search URL locally (gzip+base64url of the query object) — the exact format Path Building's 'Buy similar' button uses. NO API CALL: safe to call for every gear slot, and prefer it over search_trade_items whenever the caller only needs a link. BEST MODE: pass `item_slot` (an equipped slot) or `item_text` (clipboard text) and the tool reads the item, maps every mod to a trade stat id and builds the filters for you — this is the only reliable way to search a unique with several variants (The Light of Meaning, Ashes of the Stars, The Gull vs Foulborn The Gull, Kikazaru vs Foulborn Kikazaru). Alternatively pass `stats` explicitly. Trade stat ids can also be supplied directly (e.g. 'pseudo.pseudo_total_life', 'explicit.stat_2974417149', 'fractured.stat_3240769289').",
      inputSchema: {
        type: "object",
        properties: {
          use_api: {
            type: "boolean",
            description: "Also run the search on the trade API to get a listing count. Default false: the link is built offline with no API call. ⚠️ GGG ToS: with true, confirm with the user once per session.",
          },
          or_mode: {
            type: "boolean",
            description: "With item_text/item_slot: search one elemental resistance line as 'any of fire / cold / lightning' (an OR group) instead of a pseudo total.",
          },
          league: {
            type: "string",
            description: "EXACT league name, e.g. 'Covens', 'Standard'",
          },
          item_slot: {
            type: "string",
            description:
              "Equipped slot to derive filters from, e.g. 'Ring 1', 'Body Armour', 'Gloves', 'Jewel 31683'. Reads the live build via the Lua bridge.",
          },
          item_text: {
            type: "string",
            description: "Raw in-game clipboard text of an item — same derivation, without needing it equipped.",
          },
          min_roll_pct: {
            type: "number",
            description:
              "Optional floor for res/attribute/life filters, as a fraction of the item's own roll (e.g. 0.9). Leave it out for presence-only filters, or pass 1.0 to demand exactly the roll written in the item text. Use `needs` instead when the floor must come from the build (cap minus the rest of the gear).",
          },
          needs: {
            type: "object",
            description:
              "Exact floors this slot must supply, e.g. { chaos_res: 33 } when the build is 33 short. Overrides min_roll_pct for the stat it names and is the only way to search 'the roll without which I stay under cap'.",
            properties: {
              ele_res: { type: "number", description: "Total elemental resistance this slot must add" },
              chaos_res: { type: "number", description: "Chaos resistance this slot must add" },
              life: { type: "number", description: "Flat life floor for the slot" },
              dex: { type: "number" },
              str: { type: "number" },
              int: { type: "number" },
            },
          },
          same_base: {
            type: "boolean",
            description: "Also constrain the base type when deriving from a rare item (default false).",
          },
          corrupted: {
            type: "boolean",
            description:
              "Corruption filter (misc_filters.corrupted). Leave it OUT by default — with no filter the search shows clean and corrupted listings alike, which is what you want unless the user explicitly asks to restrict. Pass true for corrupted-only, false for clean-only. Never derive it from the item text.",
          },
          query: {
            type: "object",
            description:
              "Full query object, used verbatim (query only — NOT wrapped as {query, sort}: that form is rejected by the trade site).",
          },
          item_name: { type: "string", description: "Unique item name, e.g. 'Mageblood'" },
          item_type: { type: "string", description: "Base type, e.g. 'Titanium Spirit Shield'" },
          category: {
            type: "string",
            description:
              "Trade category, e.g. 'armour.shield', 'armour.gloves', 'armour.boots', 'accessory.ring', 'accessory.amulet', 'jewel'",
          },
          rarity: {
            type: "string",
            enum: ["normal", "magic", "rare", "unique", "nonunique", "any"],
          },
          min_links: { type: "number", description: "Minimum linked sockets (6 = six-link)" },
          stats: {
            type: "array",
            description: "Stat filters: [{ id, min?, max? }] using trade stat ids",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                min: { type: "number" },
                max: { type: "number" },
              },
              required: ["id"],
            },
          },
          online_only: {
            type: "boolean",
            description: "Only online sellers (default true)",
          },
        },
        required: [],
      },
    },
    {
      name: "generate_trade_urls",
      description:
        "Batch version of generate_trade_url: builds a link per slot, VERIFIES every link by decoding it back (gzip CRC + JSON), and writes them to a markdown file. Returns the file path and a verified/failed count instead of a wall of 400-character strings — hand-copying a payload is the only way these links actually break. Use this whenever more than one link is needed.",
      inputSchema: {
        type: "object",
        properties: {
          league: { type: "string", description: "EXACT league name" },
          slots: {
            type: "array",
            items: { type: "string" },
            description: "Equipped slot names, e.g. ['Body Armour','Gloves','Jewel 6230']",
          },
          items: {
            type: "array",
            description: "Explicit list: [{ label, item_slot?, item_text?, needs? }] — alternative to `slots`",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                item_slot: { type: "string" },
                item_text: { type: "string" },
                needs: {
                  type: "object",
                  description: "Per-item floors, e.g. { chaos_res: 33 } — the roll without which the build stays under cap",
                  properties: {
                    ele_res: { type: "number" },
                    chaos_res: { type: "number" },
                    life: { type: "number" },
                    dex: { type: "number" },
                    str: { type: "number" },
                    int: { type: "number" },
                  },
                },
                or_mode: { type: "boolean", description: "Emit an OR group (fire/cold/lightning) instead of a pseudo total" },
                corrupted: { type: "boolean", description: "Corruption filter for this slot. Omit it (default) to search clean + corrupted alike; true = corrupted only, false = clean only." },
              },
              required: ["label"],
            },
          },
          out_file: { type: "string", description: "Where to write the markdown file (default: ./trade_links.md)" },
          use_api: { type: "boolean", description: "Use server-issued ids (1 request per link). Default false = local payloads, no requests." },
          include_mods: { type: "boolean", description: "Include the item's own mods as stat filters (default true)" },
          min_roll_pct: { type: "number", description: "Optional min as a fraction of the item's own roll; omitted = presence-only filters" },
        },
        required: [],
      },
    },
    {
      name: "decode_trade_url",
      description:
        "Decode and validate a trade link (or bare payload) offline: reports gzip/JSON validity, status option (securable = Instant Buyout), name/type, category, rarity and every stat filter. Use it on any link handed to you by a human before trusting it — a single changed base64url character breaks the gzip CRC and the site answers 'the search is no longer valid', which is invisible by eye.",
      inputSchema: {
        type: "object",
        properties: {
          url: { type: "string", description: "Full https://www.pathofexile.com/trade/search/... URL" },
          payload: { type: "string", description: "Bare base64url payload (the part after the league)" },
        },
      },
    },
  ];
}

/**
 * Get Trade API tool schemas (require POE_TRADE_ENABLED=true)
 */
export function getTradeToolSchemas(): any[] {
  return [
    {
      name: "search_trade_listings",
      description:
        "⚠️ GGG TOS: costs TWO API requests (search + fetch). Search the trade site AND return the cheapest listings with their actual prices. Use only when prices are genuinely needed — if a link is enough use generate_trade_url (zero requests). Rate limits are per IP: call trade_rate_limit first on a batch, and never loop this over many mod variations.",
      inputSchema: {
        type: "object",
        properties: {
          league: { type: "string", description: "EXACT league name" },
          item_name: { type: "string", description: "Unique item name" },
          item_type: { type: "string", description: "Base type" },
          category: {
            type: "string",
            description: "Trade category, e.g. 'armour.shield', 'jewel', 'accessory.ring'",
          },
          rarity: {
            type: "string",
            enum: ["normal", "magic", "rare", "unique", "nonunique", "any"],
          },
          min_links: { type: "number", description: "Minimum linked sockets" },
          stats: {
            type: "array",
            description: "Stat filters: [{ id, min?, max? }]",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                min: { type: "number" },
                max: { type: "number" },
              },
              required: ["id"],
            },
          },
          max_price: { type: "number", description: "Maximum price in chaos" },
          limit: { type: "number", description: "Listings to fetch (default 5, max 10)" },
        },
        required: [],
      },
    },
    {
      name: "trade_rate_limit",
      description:
        "Report the trade API rate-limit state for this server process (limit, remaining, retry-after). Call before a batch of searches — a tripped limit blocks every request for a minute or more, and the counters are shared across all tools.",
      inputSchema: { type: "object", properties: {} },
    },

    {
      name: "search_trade_items",
      description: "⚠️ GGG TOS (confirm once per session): hits pathofexile.com/api/trade — GGG's ToS section 7c restricts automated API access; account bans are possible. Warn user and get explicit confirmation the first time this is called in a session. Prefer generate_trade_url (same link, built offline, no API call) when a link is enough; use this only when the listing count matters. Search the Path of Exile trade site for items with filters. Returns a clickable trade URL and total listing count — does NOT fetch listing details (ExileExchange pattern, per legal_considerations.md TOS section). Rate limits are per IP and a tripped limit blocks every request for a minute or more, so prefer generate_trade_url (zero API requests, identical link format) whenever a link is all that is needed; use search_trade_listings only when actual prices are required. REQUIRES: POE_TRADE_ENABLED environment variable set to true.",
      inputSchema: {
        type: "object",
        properties: {
          league: {
            type: "string",
            description: "EXACT league name as specified by user (e.g., 'Standard', 'Settlers', 'Keepers', 'Hardcore'). Use get_leagues to see available leagues. Do not substitute or change the league name.",
          },
          item_name: {
            type: "string",
            description: "Specific item name to search for (e.g., 'Headhunter', 'Taste of Hate')",
          },
          item_type: {
            type: "string",
            description: "Base item type (e.g., 'Corsair Sword', 'Astral Plate')",
          },
          min_price: {
            type: "number",
            description: "Minimum price in the specified currency",
          },
          max_price: {
            type: "number",
            description: "Maximum price in the specified currency",
          },
          price_currency: {
            type: "string",
            description: "Currency for price filter (default: 'chaos'). Options: 'chaos', 'divine', 'exalted'",
          },
          item_rarity: {
            type: "string",
            description: "Item rarity filter: 'unique', 'rare', 'magic', 'normal'",
          },
          min_links: {
            type: "number",
            description: "Minimum number of links (for weapons/armor)",
          },
          corrupted: {
            type: "boolean",
            description: "Filter by corruption status (true/false/undefined for any)",
          },
          identified: {
            type: "boolean",
            description: "Filter by identification status",
          },
          online_status: {
            type: "string",
            enum: ["available", "online", "onlineleague", "securable", "any"],
            description: "Online-status filter (default: 'available'). Use 'securable' to restrict to instant-buyout listings from currently-online sellers (i.e. a click-and-buy result).",
          },
          mods: {
            type: "array",
            items: {
              type: "object",
              properties: {
                stat_id: { type: "string" },
                min: { type: "number" },
                max: { type: "number" },
              },
              required: ["stat_id"],
            },
            description: "List of stat filters with min/max values",
          },
          limit: {
            type: "number",
            description: "Maximum results (default: 5, max: 10)",
          },
        },
        required: [],
      },
    },
    {
      name: "find_weighted_trade_items",
      description: "Prefer generate_weighted_trade_query (same link, built offline, no API call); use this only when the match count matters. ⚠️ GGG TOS (confirm once per session): hits pathofexile.com/api/trade. Warn user and get explicit confirmation the first time this is called in a session. Find best-in-slot trade items for the LOADED PoB build using PoB's TradeQueryGenerator weighted-search engine. Returns a clickable trade URL and total count — does NOT fetch listing details (ExileExchange pattern, per legal_considerations.md TOS section). User opens URL to browse results. Requires a build to be loaded first. REQUIRES: POE_TRADE_ENABLED=true and POB_LUA_ENABLED=true.",
      inputSchema: {
        type: "object",
        properties: {
          league: {
            type: "string",
            description: "EXACT league name as specified by user (e.g., 'Standard', 'Settlers'). Use get_leagues to see available leagues.",
          },
          slot: {
            type: "string",
            description: "Equipment slot to search BIS for. Examples: 'Belt', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Weapon 1', 'Weapon 2', 'Helmet Abyssal Socket #1'. Must match PoB's slot naming.",
          },
          options: {
            type: "object",
            description: "Pass-through options forwarded to PoB's TradeQueryGenerator:StartQuery. Optional fields: statWeights (overrides build's default sort list), influence1/influence2 (1=None), jewelType ('Any'|'Base'|'Abyss'), includeMirrored, includeCorrupted, includeScourge, includeEldritch, includeSynthesis, maxPrice, maxPriceType, maxLevel, sockets, links, special{itemName} (e.g. 'Megalomaniac'). When omitted, uses the loaded build's defaults.",
          },
          limit: {
            type: "number",
            description: "Maximum results to fetch full details for (default: 5, max: 10). Total search match count is always returned.",
          },
          weight_scale: {
            type: "number",
            description: "Multiply PoB's weight floor (half the equipped item's score) by this, e.g. 0.5 or 0.25, when the default finds nothing. One search per call; PoB's own UI halves the floor and retries up to 5 times.",
          },
        },
        required: ["slot"],
      },
    },
    {
      name: "get_item_price",
      description: "Prefer poe-trade-mcp's ninja_lookup for a price by name, or its price_item for a specific item (matches gem level/quality and links). Quick price check for a specific item by name. Returns current market price and recent sales. REQUIRES: POE_TRADE_ENABLED environment variable set to true. IMPORTANT: Use the EXACT league name the user specifies.",
      inputSchema: {
        type: "object",
        properties: {
          item_name: {
            type: "string",
            description: "Name of the item to price check",
          },
          league: {
            type: "string",
            description: "EXACT league name as specified by user",
          },
          item_type: {
            type: "string",
            description: "Item base type for more accurate results (optional)",
          },
          rarity: {
            type: "string",
            description: "Item rarity: 'unique', 'rare', 'magic', 'normal' (optional)",
            enum: ["unique", "rare", "magic", "normal"],
          },
        },
        required: ["item_name"],
      },
    },
    {
      name: "get_leagues",
      description: "Prefer get_active_leagues, which also checks the POE_LEAGUE setting and needs no trade API. Get list of currently active Path of Exile leagues. Use this to find the correct league name before searching trade or prices. REQUIRES: POE_TRADE_ENABLED environment variable set to true.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "get_active_leagues",
      description: "Status snapshot of PoE leagues from the suite's perspective. Calls the trade-leagues API, then cross-references against the POE_LEAGUE env var (the suite's default league for trade/ninja queries when no explicit league is given). Reports: current temp/challenge leagues with their parent-league mapping (where characters move when the league ends), the current set of permanent leagues, and a warning if POE_LEAGUE points to a league that's no longer active (signal that a league ended and the env var is stale). Pairs with `playbooks/league-transition.md` for the migration checklist. REQUIRES: POE_TRADE_ENABLED=true.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "search_stats",
      description: "Search for item stat/mod IDs to use in trade searches. Use this to find the correct stat_id values for mods you want to filter by. REQUIRES: POE_TRADE_ENABLED environment variable set to true.",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Search query for stat names (e.g., 'life', 'fire resistance')",
          },
          limit: {
            type: "number",
            description: "Maximum results to return (default: 10)",
          },
        },
        required: ["query"],
      },
    },
    {
      name: "compare_trade_items",
      description: "Compare up to 5 trade listings side by side with DPS/defense calculations. Takes the listing ids and search id printed by a prior search_trade_items result. REQUIRES: POE_TRADE_ENABLED environment variable set to true.",
      inputSchema: {
        type: "object",
        properties: {
          item_ids: {
            type: "array",
            items: { type: "string" },
            description: "Listing ids to compare (up to 5), from a prior search_trade_items result",
          },
          search_id: {
            type: "string",
            description: "The search id from the same search_trade_items result (the trade fetch endpoint expects it)",
          },
          build_context: {
            type: "object",
            description: "Optional build needs for context-aware scoring",
            properties: {
              life_needed: { type: "number" },
              es_needed: { type: "number" },
              dps_target: { type: "number" },
              fire_resist_needed: { type: "number" },
              cold_resist_needed: { type: "number" },
              lightning_resist_needed: { type: "number" },
            },
          },
        },
        required: ["item_ids"],
      },
    },
    {
      name: "search_cluster_jewels",
      description: "Search for cluster jewels with specific enchants and notables. REQUIRES: POE_TRADE_ENABLED environment variable set to true.",
      inputSchema: {
        type: "object",
        properties: {
          league: {
            type: "string",
            description: "EXACT league name as specified by user",
          },
          jewel_size: {
            type: "string",
            description: "Cluster jewel size: 'large', 'medium', or 'small'",
            enum: ["large", "medium", "small"],
          },
          enchant: {
            type: "string",
            description: "Enchant modifier name (e.g., 'Added Small Passive Skills grant: 10% increased Fire Damage')",
          },
          notables: {
            type: "array",
            items: { type: "string" },
            description: "Notable passives to search for (e.g., ['Doryani\\'s Lesson', 'Prismatic Heart'])",
          },
          max_price: {
            type: "number",
            description: "Maximum price in Chaos Orbs",
          },
          limit: {
            type: "number",
            description: "Maximum results to return (default: 5)",
          },
        },
        required: ["league", "jewel_size"],
      },
    },
    {
      name: "generate_shopping_list",
      description: "Generate a prioritized shopping list of items to upgrade for a build within a budget. REQUIRES: POE_TRADE_ENABLED environment variable set to true.",
      inputSchema: {
        type: "object",
        properties: {
          build_name: {
            type: "string",
            description: "Build to generate shopping list for",
          },
          league: {
            type: "string",
            description: "EXACT league name as specified by user",
          },
          budget: {
            type: "number",
            description: "Total budget in Chaos Orbs",
          },
          budget_tier: {
            type: "string",
            description: "Budget tier for recommendations (default: 'medium')",
            enum: ["budget", "medium", "endgame"],
          },
        },
        required: ["build_name"],
      },
    },
  ];
}

/**
 * Get build goals/diagnostics tool schemas (require Lua bridge, no Trade API dependency)
 */
export function getBuildGoalsToolSchemas(): any[] {
  return [
    {
      name: "get_pob_warnings",
      description: "Read PoB's OWN warning list — the lines behind the 'N Warnings' bar in the GUI. This is the only place PoB's internal checks appear: unmet attribute requirements ('You do not meet the Dexterity requirement of Faster Attacks'), unreserved-mana problems, passive point overruns, and similar. get_build_issues is a curated checks layer (resists/life/suppression) and does NOT cover these, so run this before declaring a build ready. Requires the Lua bridge.",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "get_build_issues",
      description: "Quick issue scan: uncapped resistances, low life, over-reserved mana, incomplete spell suppression. Lighter than validate_build. Use this for a fast check; use validate_build when you want full analysis including flask immunities and damage scaling. Do NOT call both.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "get_passive_upgrades",
      description: "Find the best unallocated notable passives to pick up next, ranked by their actual stat impact. Uses calcWith to simulate each candidate and scores by relative DPS/EHP gain.",
      inputSchema: {
        type: "object",
        properties: {
          focus: {
            type: "string",
            description: "What to optimize for (default: 'both')",
            enum: ["dps", "defence", "both"],
          },
          max_results: {
            type: "number",
            description: "Maximum number of upgrade suggestions to return (default: 10)",
          },
        },
      },
    },
    {
      name: "find_best_anointment",
      description: "Rank the best anointable notables for the loaded build by simulating the impact of each anoint via PoB's MiscCalculator (non-destructive, same engine the GUI uses to sort anoints in the item picker). Iterates ALL anointable notables across the tree (~400) — not a keyword-filtered subset. Requires an anointable item equipped in the target slot: any Amulet, or a Cord Belt for the Belt slot.",
      inputSchema: {
        type: "object",
        properties: {
          slot: {
            type: "string",
            description: "Slot of the anointable item: 'Amulet' or 'Belt' (Belt only works if a Cord Belt is equipped).",
          },
          focus: {
            type: "string",
            description: "What to optimize for (default: 'both'). 'dps' = pure DPS impact, 'defence' = pure EHP impact, 'both' = combined (DPS weight 1.0, EHP weight 0.5 — matches PoB's TradeQueryGenerator defaults).",
            enum: ["dps", "defence", "both"],
          },
          max_results: {
            type: "number",
            description: "Maximum number of anoint candidates to return (default: 10).",
          },
        },
        required: ["slot"],
      },
    },
    {
      name: "analyze_build_cluster_jewels",
      description: "Analyze the cluster jewels currently equipped in the build, evaluate which notables synergize with the build archetype, and flag wasted notables",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "suggest_watchers_eye",
      description: "Recommend valuable Watcher's Eye jewel mods based on the build's active auras, ranked by tier (S/A/B) with best combo suggestions",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "check_boss_readiness",
      description: "Check if the loaded build meets the recommended thresholds for a specific endgame boss (Shaper, Elder, Sirus, Maven, Uber Elder, Eater of Worlds, Searing Exarch)",
      inputSchema: {
        type: "object",
        properties: {
          boss: {
            type: "string",
            description: "Boss name: 'shaper', 'elder', 'sirus', 'maven', 'uber_elder', 'eater', 'exarch', or 'pinnacle' for generic endgame",
          },
        },
        required: ["boss"],
      },
    },
    {
      name: "suggest_crafting",
      description: "Recommend the best crafting method for an item. Provide a gear slot and optionally a base type and desired mods. If a build is loaded, auto-detects the equipped base and build gaps.",
      inputSchema: {
        type: "object",
        properties: {
          slot: {
            type: "string",
            description: "Gear slot: helmet, chest, gloves, boots, weapon, offhand, ring, amulet, belt",
            enum: ["helmet", "chest", "gloves", "boots", "weapon", "offhand", "ring", "amulet", "belt"],
          },
          base: {
            type: "string",
            description: "Base item type (e.g. 'Hubris Circlet'). Auto-detected from equipped item if a build is loaded.",
          },
          desired_mods: {
            type: "array",
            items: { type: "string" },
            description: "List of desired mod descriptions (e.g. ['maximum life', 'cold resistance', 'spell damage'])",
          },
          budget: {
            type: "string",
            enum: ["low", "medium", "high"],
            description: "Crafting budget: low (<50c), medium (50-500c), high (500c+)",
          },
          ilvl: {
            type: "number",
            description: "Item level — determines which mod tiers are reachable. 84+ for top tiers on most bases.",
          },
          league: {
            type: "string",
            description: "League name for currency prices (default: Standard)",
          },
        },
        required: ["slot"],
      },
    },
  ];
}

/**
 * Get poe.ninja API tool schemas
 */
export function getPoeNinjaToolSchemas(): any[] {
  return [
    {
      name: "get_currency_rates",
      description: "Get current currency exchange rates from poe.ninja. Returns real-time market prices for all currencies in Chaos Orb equivalent. Updated every 5 minutes from live trading data. IMPORTANT: Use the EXACT league name the user specifies - do not substitute or guess.",
      inputSchema: {
        type: "object",
        properties: {
          league: {
            type: "string",
            description: "EXACT league name as specified by user (e.g., 'Standard', 'Settlers', 'Keepers', 'Hardcore'). Do not substitute or change this value.",
          },
        },
        required: [],
      },
    },
    {
      name: "find_arbitrage",
      description: "LIMITED (2026-12-05): poe.ninja no longer publishes separate buy/sell prices, so this cannot currently find arbitrage and says so. Find currency arbitrage opportunities - profitable trading loops where you can trade currencies in a circle and end up with more than you started. Uses real-time poe.ninja rates to identify market inefficiencies. Perfect for making passive income through currency trading. IMPORTANT: Use the EXACT league name the user specifies - do not substitute or guess.",
      inputSchema: {
        type: "object",
        properties: {
          league: {
            type: "string",
            description: "EXACT league name as specified by user (e.g., 'Standard', 'Settlers', 'Keepers', 'Hardcore'). Do not substitute or change this value.",
          },
          min_profit_percent: {
            type: "number",
            description: "Minimum profit percentage to show (default: 1.0). Lower values find more opportunities but with smaller profits.",
          },
        },
        required: [],
      },
    },
    {
      name: "calculate_trading_profit",
      description: "Calculate the profit/loss from a specific trading chain. Useful for testing your own trading strategies or validating arbitrage opportunities before executing them. Shows step-by-step conversion rates. IMPORTANT: Use the EXACT league name the user specifies - do not substitute or guess.",
      inputSchema: {
        type: "object",
        properties: {
          league: {
            type: "string",
            description: "EXACT league name as specified by user (e.g., 'Standard', 'Settlers', 'Keepers', 'Hardcore'). Do not substitute or change this value.",
          },
          currency_chain: {
            type: "array",
            description: "Array of currency names in trading order (e.g., ['Divine Orb', 'Chaos Orb', 'Exalted Orb', 'Divine Orb'])",
            items: {
              type: "string",
            },
          },
          start_amount: {
            type: "number",
            description: "Amount of first currency to start with (default: 1)",
          },
        },
        required: ["currency_chain"],
      },
    },
  ];
}

/**
 * Every tool the server can list, in listing order. `luaEnabled` and
 * `tradeEnabled` mirror the server's runtime switches (both default to true,
 * i.e. the full set). The tool listing, the router's argument check and the
 * registry test all read from here, so a new schema group is added once.
 */
export function getAllToolSchemas(opts: { luaEnabled?: boolean; tradeEnabled?: boolean } = {}): ToolSchema[] {
  const lua = opts.luaEnabled ?? true;
  const trade = opts.tradeEnabled ?? true;
  return [
    ...getToolSchemas(),
    ...(lua ? [...getLuaToolSchemas(), ...getConfigToolSchemas(), ...getBuildGoalsToolSchemas()] : []),
    ...getOptimizationToolSchemas(),
    ...getValidationToolSchemas(),
    ...getExportToolSchemas(),
    ...getSkillGemToolSchemas(),
    ...(trade ? getTradeToolSchemas() : []),
    ...getTradeUrlToolSchemas(),
    ...getPoeNinjaToolSchemas(),
  ];
}
