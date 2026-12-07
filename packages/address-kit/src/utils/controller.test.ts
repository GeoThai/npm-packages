import { expect, mock, test } from 'bun:test';

import { byPostalCode } from '@geothai/core';
import { abolishedAreas } from '@geothai/core/abolished';

import { createAddressController, resolveAddressValue } from './controller';

const koTao = {
  provinceCode: '84',
  districtCode: '8405',
  subdistrictCode: '840503',
  postalCode: '84360',
};

test('cascades through Surat Thani and clears children when parents change', () => {
  const store = createAddressController();
  store.setProvince('84');
  expect(store.getState().options.districts.map((d) => d.code)).toContain('8405');
  store.setDistrict('8405');
  expect(store.getState().options.subdistricts.map((s) => s.code)).toContain('840503');
  store.setSubdistrict('840503');
  expect(store.getState().value).toEqual(koTao);

  store.setDistrict('8401');
  expect(store.getState().value).toMatchObject({ subdistrictCode: '', postalCode: '' });
  store.setProvince('10');
  expect(store.getState().value).toEqual({
    provinceCode: '10',
    districtCode: '',
    subdistrictCode: '',
    postalCode: '',
  });
  expect(store.getState().labels).toMatchObject({ district: 'เขต', subdistrict: 'แขวง' });
});

test('keeps a selected postal code for a multi-postal subdistrict', () => {
  const store = createAddressController();
  store.setSubdistrict('100203');
  expect(store.getState()).toMatchObject({
    hasMultiplePostalCodes: true,
    options: { postalCodes: ['10300', '10303'] },
    value: { postalCode: '10300' },
  });
  store.setPostalCode('10303');
  expect(store.getState()).toMatchObject({
    postalFilter: null,
    value: { postalCode: '10303', subdistrictCode: '100203' },
  });

  const manual = createAddressController({ autoSelectMultiPostal: false });
  manual.setSubdistrict('100203');
  expect(manual.getState().value.postalCode).toBe('');
  manual.setPostalCode('10303');
  manual.setSubdistrict('100203');
  expect(manual.getState().value.postalCode).toBe('10303');
});

test('postal-first selection fills unique levels and restores unfiltered options', () => {
  const store = createAddressController();
  store.setPostalCode(' 84360 ');
  expect(store.getState().value).toEqual(koTao);
  store.setPostalCode('84280');
  expect(store.getState().value).toEqual({ ...koTao, subdistrictCode: '', postalCode: '84280' });
  expect(store.getState().options.subdistricts.map((s) => s.code)).toEqual(['840501', '840502']);

  store.setPostalCode('');
  expect(store.getState().postalFilter).toBeNull();
  expect(store.getState().options.provinces).toHaveLength(77);
  expect(store.getState().options.subdistricts).toHaveLength(3);
  store.setPostalCode('99999');
  expect(store.getState().invalidPostalCode).toBe(true);
  store.setPostalCode('842');
  expect(store.getState()).toMatchObject({
    invalidPostalCode: false,
    value: { provinceCode: '84', districtCode: '8405', postalCode: '842' },
  });
});

test('narrows a cross-province postal filter by province and district', () => {
  const store = createAddressController();
  const matches = byPostalCode('13180');
  const codes = [...new Set(matches.map((s) => s.province_code))];
  store.setPostalCode('13180');
  expect(codes).toHaveLength(2);
  expect(store.getState().options.provinces.map((p) => p.code)).toEqual(codes);

  const provinceCode = codes[0] ?? '';
  store.setProvince(provinceCode);
  const narrowed = matches.filter((s) => s.province_code === provinceCode);
  expect(store.getState().options.districts.map((d) => d.code)).toEqual([
    ...new Set(narrowed.map((s) => s.district_code)),
  ]);
  expect(store.getState().options.subdistricts).toEqual(narrowed);

  const singleton = matches.find(
    (s) => matches.filter((item) => item.district_code === s.district_code).length === 1,
  );
  expect(singleton).toBeDefined();
  store.setDistrict(singleton?.district_code ?? '');
  expect(store.getState()).toMatchObject({
    postalFilter: '13180',
    value: { subdistrictCode: singleton?.code, postalCode: '13180' },
  });
});

test('preserves retired codes, infers live parents and accepts a successor', () => {
  const defaultValue = { subdistrictCode: ' 104701 ' };
  const unmatched = createAddressController({ defaultValue });
  expect(unmatched.getState().value).toMatchObject({
    provinceCode: '10',
    districtCode: '1047',
    subdistrictCode: '104701',
  });
  expect(resolveAddressValue(defaultValue)).toMatchObject({
    status: 'unmatched',
    province: { code: '10' },
    district: { code: '1047' },
  });

  const area = abolishedAreas().find((a) => a.code === '104701');
  const store = createAddressController({
    abolished: (code) => (area?.code === code ? { area, successors: [] } : undefined),
  });
  store.setValue(defaultValue);
  expect(store.getState().resolution).toMatchObject({
    status: 'abolished',
    area,
    district: { code: '1047' },
  });
  store.selectOption({ subdistrictCode: '104702' });
  expect(store.getState().resolution.status).toBe('active');

  store.setValue({ subdistrictCode: '840503' });
  expect(store.getState().value).toEqual(koTao);
  store.setValue({ ...koTao, provinceCode: 'xx' });
  expect(store.getState().resolution).toMatchObject({
    status: 'unmatched',
    field: 'provinceCode',
    code: 'xx',
  });
});

test('checks supplied parents before resolving a subdistrict', () => {
  expect(resolveAddressValue({ postalCode: '  ' })).toEqual({ status: 'empty' });
  expect(resolveAddressValue({ postalCode: '842' }).status).toBe('partial');
  expect(resolveAddressValue({ ...koTao, provinceCode: '10' })).toMatchObject({
    status: 'unmatched',
    field: 'districtCode',
  });
  expect(resolveAddressValue({ ...koTao, districtCode: '8401' })).toMatchObject({
    status: 'unmatched',
    field: 'subdistrictCode',
  });
});

test('only publishes changed snapshots and supports unsubscribe', () => {
  const store = createAddressController();
  const initial = store.getState();
  const listener = mock(() => {});
  const unsubscribe = store.subscribe(listener);
  store.setLocale('th');
  store.reset();
  expect(store.getState()).toBe(initial);
  expect(listener).toHaveBeenCalledTimes(0);

  store.setLocale('en');
  expect(initial.locale).toBe('th');
  expect(store.getState().labels.postalCode).toBe('Postal code');
  expect(listener).toHaveBeenCalledTimes(1);
  unsubscribe();
  store.setSubdistrict('840503');
  expect(listener).toHaveBeenCalledTimes(1);
});

test('clearing a district keeps the postal-first filter', () => {
  const store = createAddressController();
  store.setPostalCode('10110');
  store.setDistrict('1033');

  store.setDistrict('');

  expect(store.getState()).toMatchObject({
    postalFilter: '10110',
    value: { districtCode: '', subdistrictCode: '', postalCode: '10110' },
  });
  expect(store.getState().options.subdistricts.map((area) => area.code)).toEqual(
    byPostalCode('10110').map((area) => area.code),
  );
});

test('clearing a subdistrict keeps the postal-first filter', () => {
  const store = createAddressController();
  store.setPostalCode('10200');
  store.setSubdistrict('100101');

  store.setSubdistrict('');

  expect(store.getState()).toMatchObject({
    postalFilter: '10200',
    value: { districtCode: '1001', subdistrictCode: '', postalCode: '10200' },
  });
  expect(store.getState().options.subdistricts.map((area) => area.code)).toEqual(
    byPostalCode('10200')
      .filter((area) => area.district_code === '1001')
      .map((area) => area.code),
  );
});
