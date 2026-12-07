import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { BuildService, parsePobItemText } from '../../src/services/buildService';

let dir: string;
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'batch3-'));
  await fs.writeFile(path.join(dir, 'Alpha.xml'), '<PathOfBuilding><Build level="10" className="Witch"/></PathOfBuilding>');
});
afterAll(async () => { await fs.rm(dir, { recursive: true, force: true }); });

describe('build names (B7)', () => {
  it('reads the same file for Alpha, Alpha.xml and alpha.XML, sharing one cache entry', async () => {
    const svc = new BuildService(dir);
    const a = await svc.readBuild('Alpha');
    const b = await svc.readBuild('Alpha.xml');
    expect(b).toBe(a); // same cached object
    svc.invalidateBuild('ALPHA.XML');
    const c = await svc.readBuild('Alpha');
    expect(c).not.toBe(a); // invalidation under any spelling reached the entry
  });
});

describe('getActiveSkills (B9)', () => {
  const svc = new BuildService(os.tmpdir());
  it('picks the active set when there are several', () => {
    const build: any = {
      Skills: {
        activeSkillSet: '2',
        SkillSet: [
          { id: '1', Skill: { label: 'one' } },
          { id: '2', Skill: [{ label: 'two-a' }, { label: 'two-b' }] },
        ],
      },
    };
    expect(svc.getActiveSkills(build).map((s: any) => s.label)).toEqual(['two-a', 'two-b']);
  });
  it('handles one set and the old format without SkillSet', () => {
    expect(svc.getActiveSkills({ Skills: { SkillSet: { id: '1', Skill: { label: 'x' } } } } as any)).toHaveLength(1);
    expect(svc.getActiveSkills({ Skills: { Skill: [{ label: 'y' }, { label: 'z' }] } } as any)).toHaveLength(2);
    expect(svc.getActiveSkills({} as any)).toEqual([]);
  });
});

describe('parsePobItemText (B13)', () => {
  it('magic items: base is in the name, metadata is not a mod', () => {
    const r = parsePobItemText('Rarity: MAGIC\nCondensed Divine Life Flask of Allaying\nUnique ID: abc\nItem Level: 85\nQuality: 20\nLevelReq: 60\nImplicits: 0\nRemoves Bleeding when used');
    expect(r.name).toBe('Condensed Divine Life Flask of Allaying');
    expect(r.baseType).toBe(r.name);
    expect(r.mods).toEqual(['Removes Bleeding when used']);
  });
  it('rare items: base line, tags stripped, unselected variants dropped', () => {
    const r = parsePobItemText('Rarity: RARE\nDoom Coil\nAmethyst Ring\nVariant: Old\nVariant: New\nSelected Variant: 2\nImplicits: 0\n{crafted}+20 to maximum Life\n{variant:1}Old line\n{variant:2}{range:0.5}New line\nCorrupted');
    expect(r.baseType).toBe('Amethyst Ring');
    expect(r.mods).toEqual(['+20 to maximum Life', 'New line']);
  });
  it('finds the name after the Rarity line even with a leading line', () => {
    const r = parsePobItemText('Item Class: Rings\nRarity: RARE\nDoom Coil\nAmethyst Ring');
    expect(r.name).toBe('Doom Coil');
  });
});
