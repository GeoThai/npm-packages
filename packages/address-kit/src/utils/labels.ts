import type { Address, AddressLabels, AddressLocale, FormatAddressOptions } from '../types';

/**
 * Returns localized administrative field labels for Thai address forms based on province code and locale.
 *
 * @param provinceCode Two-digit DOPA province code or empty string if unselected.
 * @param locale Display language code.
 * @returns Object containing localized labels for province, district, subdistrict, and postal code fields.
 * @example
 * getAddressLabels('10', 'th');
 * // { province: 'จังหวัด', district: 'เขต', subdistrict: 'แขวง', postalCode: 'รหัสไปรษณีย์' }
 *
 * getAddressLabels('', 'th');
 * // { province: 'จังหวัด', district: 'อำเภอ/เขต', subdistrict: 'ตำบล/แขวง', postalCode: 'รหัสไปรษณีย์' }
 *
 * getAddressLabels('84', 'en');
 * // { province: 'Province', district: 'District', subdistrict: 'Subdistrict', postalCode: 'Postal code' }
 */
export function getAddressLabels(provinceCode?: string, locale?: AddressLocale): AddressLabels {
  const resolvedLocale: AddressLocale = locale ?? 'th';
  const code = provinceCode?.trim() ?? '';

  if (resolvedLocale === 'en') {
    return {
      province: 'Province',
      district: 'District',
      subdistrict: 'Subdistrict',
      postalCode: 'Postal code',
    };
  }

  if (code === '10') {
    return {
      province: 'จังหวัด',
      district: 'เขต',
      subdistrict: 'แขวง',
      postalCode: 'รหัสไปรษณีย์',
    };
  }

  if (code === '') {
    return {
      province: 'จังหวัด',
      district: 'อำเภอ/เขต',
      subdistrict: 'ตำบล/แขวง',
      postalCode: 'รหัสไปรษณีย์',
    };
  }

  return {
    province: 'จังหวัด',
    district: 'อำเภอ',
    subdistrict: 'ตำบล',
    postalCode: 'รหัสไปรษณีย์',
  };
}

/**
 * Formats a resolved Thai address into a single display string.
 *
 * @param address Resolved address record containing province, district, and subdistrict.
 * @param options Formatting options including language, prefixes, delimiter, and custom postal code.
 * @returns Formatted address string.
 * @example
 * formatAddress(sampleAddress, { prefixes: true });
 * // 'แขวงพระบรมมหาราชวัง เขตพระนคร กรุงเทพมหานคร 10200'
 */
export function formatAddress(address: Address, options?: FormatAddressOptions): string {
  const resolvedLocale: AddressLocale = options?.locale ?? 'th';
  const prefixes = options?.prefixes ?? false;
  const delimiter = options?.delimiter ?? (prefixes ? ' ' : ' · ');
  const postalCode = options?.postalCode ?? address.subdistrict.postal_codes[0] ?? '';

  if (resolvedLocale === 'en') {
    const parts = [address.subdistrict.name_en, address.district.name_en, address.province.name_en];

    if (postalCode.length > 0) {
      parts.push(postalCode);
    }

    return parts.join(delimiter);
  }

  if (prefixes) {
    const isBangkok = address.province.code === '10';

    let subdistrictPart = `ตำบล${address.subdistrict.name_th}`;
    let districtPart = `อำเภอ${address.district.name_th}`;

    if (isBangkok) {
      subdistrictPart = address.subdistrict.name_th.startsWith('แขวง')
        ? address.subdistrict.name_th
        : `แขวง${address.subdistrict.name_th}`;

      districtPart = address.district.name_th.startsWith('เขต')
        ? address.district.name_th
        : `เขต${address.district.name_th}`;
    }

    const provincePart = isBangkok ? address.province.name_th : `จังหวัด${address.province.name_th}`;

    const parts = [subdistrictPart, districtPart, provincePart];

    if (postalCode.length > 0) {
      parts.push(postalCode);
    }

    return parts.join(delimiter);
  }

  const parts = [address.subdistrict.name_th, address.district.name_th, address.province.name_th];

  if (postalCode.length > 0) {
    parts.push(postalCode);
  }

  return parts.join(delimiter);
}
