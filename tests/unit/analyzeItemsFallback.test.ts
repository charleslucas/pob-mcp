import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { BuildService } from '../../src/services/buildService';
import { handleAnalyzeItems } from '../../src/handlers/advancedOptimizationHandlers';

// analyze_items without PoB reads the saved file: the active item set's slots
// point at <Item id> elements, and saved stats use PoB's names (FireResist).
const XML = `<PathOfBuilding>
<Build level="90" className="Witch" ascendClassName="Necromancer">
<PlayerStat stat="Life" value="5000"/>
<PlayerStat stat="FireResist" value="75"/>
<PlayerStat stat="ColdResist" value="75"/>
<PlayerStat stat="LightningResist" value="40"/>
</Build>
<Items activeItemSet="2">
<Item id="1">
Rarity: RARE
Doom Coil
Amethyst Ring
Implicits: 0
+20 to maximum Life
</Item>
<Item id="2">
Rarity: UNIQUE
Corpse Loop
Iron Ring
Implicits: 0
+20 to maximum Life
</Item>
<ItemSet id="1"><Slot name="Ring 1" itemId="1"/></ItemSet>
<ItemSet id="2"><Slot name="Ring 1" itemId="2"/><Slot name="Ring 2" itemId="0"/></ItemSet>
</Items>
</PathOfBuilding>`;

let dir: string;
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'analyze-items-'));
  await fs.writeFile(path.join(dir, 'Fallback.xml'), XML);
});
afterAll(async () => { await fs.rm(dir, { recursive: true, force: true }); });

describe('analyze_items saved-file fallback', () => {
  it('reads the active item set by itemId and maps saved resistances', async () => {
    const result: any = await handleAnalyzeItems(
      { buildService: new BuildService(dir), pobDirectory: dir, getLuaClient: () => null, ensureLuaClient: async () => {} },
      'Fallback'
    );
    const text: string = result.content[0].text;
    expect(text).toContain('Corpse Loop'); // set 2, not set 1's Doom Coil
    expect(text).not.toContain('Doom Coil');
    expect(text).toMatch(/\*\*Ring 2\*\*\s+Current: \(empty\)/);
    expect(text).toContain('Lightning Resistance: 40%');
    expect(text).not.toContain('Fire Resistance: 0%');
  });

  it('leaves a different open build alone and reads the saved file', async () => {
    const loads: string[] = [];
    const lua: any = {
      getBuildInfo: async () => ({ name: 'Other', path: path.join(dir, 'Other.xml') }),
      loadBuildXml: async (_xml: string, name: string) => { loads.push(name); },
    };
    const result: any = await handleAnalyzeItems(
      { buildService: new BuildService(dir), pobDirectory: dir, getLuaClient: () => lua, ensureLuaClient: async () => {} },
      'Fallback'
    );
    expect(loads).toEqual([]);
    expect(result.content[0].text).toContain('PoB has a different build open ("Other")');
    expect(result.content[0].text).toContain('Corpse Loop');
  });
});
