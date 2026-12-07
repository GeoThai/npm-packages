import { describe, expect, it } from 'bun:test';

import type { Address } from '../types';
import { formatAddress, getAddressLabels } from './labels';

const bangkokAddress: Address = {
  province: {
    code: '10',
    name_th: 'กรุงเทพมหานคร',
    name_en: 'Bangkok',
  },
  district: {
    code: '1001',
    name_th: 'เขตพระนคร',
    name_en: 'Phra Nakhon',
    province_code: '10',
  },
  subdistrict: {
    code: '100101',
    name_th: 'พระบรมมหาราชวัง',
    name_en: 'Phra Borom Maha Ratchawang',
    district_code: '1001',
    province_code: '10',
    postal_codes: ['10200'],
  },
};

const upcountryAddress: Address = {
  province: {
    code: '84',
    name_th: 'สุราษฎร์ธานี',
    name_en: 'Surat Thani',
  },
  district: {
    code: '8404',
    name_th: 'เกาะสมุย',
    name_en: 'Ko Samui',
    province_code: '84',
  },
  subdistrict: {
    code: '840401',
    name_th: 'อ่างทอง',
    name_en: 'Ang Thong',
    district_code: '8404',
    province_code: '84',
    postal_codes: ['84140', '84220'],
  },
};

describe('getAddressLabels', () => {
  it('returns english labels when locale is en', () => {
    const labels = getAddressLabels('10', 'en');

    expect(labels).toEqual({
      province: 'Province',
      district: 'District',
      subdistrict: 'Subdistrict',
      postalCode: 'Postal code',
    });
  });

  it('returns bangkok thai labels when provinceCode is 10', () => {
    const labels = getAddressLabels('10');

    expect(labels).toEqual({
      province: 'จังหวัด',
      district: 'เขต',
      subdistrict: 'แขวง',
      postalCode: 'รหัสไปรษณีย์',
    });
  });

  it('handles whitespace around provinceCode 10', () => {
    const labels = getAddressLabels(' 10 ');

    expect(labels).toEqual({
      province: 'จังหวัด',
      district: 'เขต',
      subdistrict: 'แขวง',
      postalCode: 'รหัสไปรษณีย์',
    });
  });

  it('returns combined labels when provinceCode is empty or undefined', () => {
    const emptyLabels = getAddressLabels('');
    const undefinedLabels = getAddressLabels();

    expect(emptyLabels).toEqual({
      province: 'จังหวัด',
      district: 'อำเภอ/เขต',
      subdistrict: 'ตำบล/แขวง',
      postalCode: 'รหัสไปรษณีย์',
    });
    expect(undefinedLabels).toEqual({
      province: 'จังหวัด',
      district: 'อำเภอ/เขต',
      subdistrict: 'ตำบล/แขวง',
      postalCode: 'รหัสไปรษณีย์',
    });
  });

  it('returns upcountry thai labels when provinceCode is not 10', () => {
    const labels = getAddressLabels('84');

    expect(labels).toEqual({
      province: 'จังหวัด',
      district: 'อำเภอ',
      subdistrict: 'ตำบล',
      postalCode: 'รหัสไปรษณีย์',
    });
  });
});

describe('formatAddress', () => {
  it('formats address in thai without prefixes by default', () => {
    const formatted = formatAddress(bangkokAddress);

    expect(formatted).toBe('พระบรมมหาราชวัง · เขตพระนคร · กรุงเทพมหานคร · 10200');
  });

  it('formats bangkok address in thai with prefixes avoiding duplicates', () => {
    const formatted = formatAddress(bangkokAddress, { prefixes: true });

    expect(formatted).toBe('แขวงพระบรมมหาราชวัง เขตพระนคร กรุงเทพมหานคร 10200');
  });

  it('adds เขต and แขวง if names do not start with them in Bangkok', () => {
    const customBkk: Address = {
      province: { code: '10', name_th: 'กรุงเทพมหานคร', name_en: 'Bangkok' },
      district: { code: '1099', name_th: 'บางรัก', name_en: 'Bang Rak', province_code: '10' },
      subdistrict: {
        code: '109901',
        name_th: 'แขวงสีลม',
        name_en: 'Silom',
        district_code: '1099',
        province_code: '10',
        postal_codes: ['10500'],
      },
    };

    const formatted = formatAddress(customBkk, { prefixes: true });

    expect(formatted).toBe('แขวงสีลม เขตบางรัก กรุงเทพมหานคร 10500');
  });

  it('formats upcountry address in thai with prefixes', () => {
    const formatted = formatAddress(upcountryAddress, { prefixes: true });

    expect(formatted).toBe('ตำบลอ่างทอง อำเภอเกาะสมุย จังหวัดสุราษฎร์ธานี 84140');
  });

  it('formats address in english without prefixes', () => {
    const formatted = formatAddress(bangkokAddress, { locale: 'en' });

    expect(formatted).toBe('Phra Borom Maha Ratchawang · Phra Nakhon · Bangkok · 10200');
  });

  it('uses custom postalCode and delimiter when provided', () => {
    const formatted = formatAddress(upcountryAddress, {
      locale: 'th',
      prefixes: true,
      postalCode: '84220',
      delimiter: ', ',
    });

    expect(formatted).toBe('ตำบลอ่างทอง, อำเภอเกาะสมุย, จังหวัดสุราษฎร์ธานี, 84220');
  });

  it('handles address without postal codes', () => {
    const noPostal: Address = {
      ...bangkokAddress,
      subdistrict: {
        ...bangkokAddress.subdistrict,
        postal_codes: [],
      },
    };

    const formatted = formatAddress(noPostal, { prefixes: false });

    expect(formatted).toBe('พระบรมมหาราชวัง · เขตพระนคร · กรุงเทพมหานคร');
  });
});
