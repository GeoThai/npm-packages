import { describe, expect, it } from 'bun:test';

import { lookupAbolished, withAbolished } from './abolished';

describe('lookupAbolished / withAbolished', () => {
  it('returns undefined for empty or whitespace-only code', () => {
    const emptyResult = lookupAbolished('');
    const whitespaceResult = lookupAbolished('   ');

    expect(emptyResult).toBeUndefined();
    expect(whitespaceResult).toBeUndefined();
  });

  it('returns undefined for unknown code', () => {
    const result = lookupAbolished('999999');

    expect(result).toBeUndefined();
  });

  it('resolves abolished subdistrict and maps active successor addresses', () => {
    const result = lookupAbolished('100205');

    expect(result).toBeDefined();
    expect(result?.area.code).toBe('100205');
    expect(result?.area.name_th).toBe('บางซื่อ');
    expect(result?.successors.length).toBeGreaterThan(0);
    expect(result?.successors[0]?.subdistrict.code).toBe('102901');
    expect(result?.successors[0]?.province.code).toBe('10');
  });

  it('withAbolished alias behaves identically to lookupAbolished', () => {
    const direct = lookupAbolished('100205');
    const viaAlias = withAbolished('100205');

    expect(viaAlias).toEqual(direct);
  });

  it('handles trimmed code correctly', () => {
    const result = lookupAbolished(' 100205 ');

    expect(result).toBeDefined();
    expect(result?.area.code).toBe('100205');
  });
});
