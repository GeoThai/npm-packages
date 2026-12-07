import { describe, expect, test } from 'bun:test';

import { searchAddresses } from './autocomplete';

describe('searchAddresses', () => {
  test('returns empty array on empty or whitespace queries and respects limit <= 0', () => {
    expect(searchAddresses('')).toEqual([]);
    expect(searchAddresses('   ')).toEqual([]);
    expect(searchAddresses(' , · / ')).toEqual([]);
    expect(searchAddresses('กทม', { limit: 0 })).toEqual([]);
    expect(searchAddresses('กทม', { limit: -1 })).toEqual([]);
  });

  test('respects limit option', () => {
    const defaultResults = searchAddresses('กทม');
    expect(defaultResults.length).toBe(10);

    const limitedResults = searchAddresses('กทม', { limit: 3 });
    expect(limitedResults.length).toBe(3);
  });

  test('handles multi-postal subdistrict 100203 (สวนจิตรลดา)', () => {
    const suanChitladaResults = searchAddresses('สวนจิตรลดา');
    const keys = suanChitladaResults.map((r) => r.key);
    expect(keys).toContain('100203:10300');
    expect(keys).toContain('100203:10303');

    const specificQueryResults = searchAddresses('สวนจิตรลดา 10303');
    expect(specificQueryResults.map((r) => r.key)).toEqual(['100203:10303']);

    const postalOnlyResults = searchAddresses('10303');
    expect(postalOnlyResults.map((r) => r.key)).toContain('100203:10303');
  });

  test('handles multi-token Thai, English, and mixed queries', () => {
    const koTaoResults = searchAddresses('เกาะเต่า สุราษฎร์');
    expect(koTaoResults.length).toBeGreaterThan(0);
    expect(koTaoResults[0]?.key).toBe('840503:84360');

    const koTaoEnResults = searchAddresses('ko tao 84360');
    expect(koTaoEnResults.length).toBeGreaterThan(0);
    expect(koTaoEnResults[0]?.key).toBe('840503:84360');

    const prefixedResults = searchAddresses('ต.ตลาด อ.เมือง สุราษฎร์ธานี');
    expect(prefixedResults.length).toBeGreaterThan(0);
    expect(prefixedResults[0]?.key).toBe('840101:84000');

    const bkkAliasResults = searchAddresses('พระบรมมหาราชวัง กทม');
    expect(bkkAliasResults.length).toBeGreaterThan(0);
    expect(bkkAliasResults[0]?.key).toBe('100101:10200');

    const ayutthayaAliasResults = searchAddresses('อยุธยา');
    expect(ayutthayaAliasResults.length).toBeGreaterThan(0);
    expect(ayutthayaAliasResults.every((r) => r.province.code === '14')).toBe(true);
  });

  test('formats labels according to locale and delimiter options', () => {
    const enResults = searchAddresses('ko tao 84360', { locale: 'en' });
    expect(enResults[0]?.label).toBe('Ko Tao · Ko Pha-ngan · Surat Thani · 84360');

    const thResults = searchAddresses('84360', { locale: 'th' });
    expect(thResults[0]?.label).toBe('เกาะเต่า · เกาะพะงัน · สุราษฎร์ธานี · 84360');

    const customDelimiterResults = searchAddresses('ko tao 84360', {
      locale: 'en',
      delimiter: ' / ',
    });
    expect(customDelimiterResults[0]?.label).toBe('Ko Tao / Ko Pha-ngan / Surat Thani / 84360');
  });

  test('prioritizes matches with scope option', () => {
    const defaultSearch = searchAddresses('เมือง');
    expect(defaultSearch.length).toBeGreaterThan(0);

    const districtScoped = searchAddresses('เมือง', { scope: 'district' });
    expect(districtScoped.length).toBeGreaterThan(0);
    expect(districtScoped[0]?.district.code.endsWith('01')).toBe(true);

    const provinceScoped = searchAddresses('10', { scope: 'province' });
    expect(provinceScoped.length).toBeGreaterThan(0);
    expect(provinceScoped[0]?.province.code).toBe('10');

    const postalScoped = searchAddresses('10303', { scope: 'postalCode' });
    expect(postalScoped.length).toBeGreaterThan(0);
    expect(postalScoped[0]?.postalCode).toBe('10303');
  });

  test('tie-breaks deterministically by subdistrict.code and postalCode', () => {
    const results = searchAddresses('10300');
    expect(results.length).toBeGreaterThan(1);
    for (let i = 0; i < results.length - 1; i++) {
      const curr = results[i];
      const next = results[i + 1];
      if (curr && next && curr.subdistrict.code === next.subdistrict.code) {
        expect(curr.postalCode.localeCompare(next.postalCode)).toBeLessThanOrEqual(0);
      }
    }
  });
});
