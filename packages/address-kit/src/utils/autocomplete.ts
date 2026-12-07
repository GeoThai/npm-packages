import { districts, provinces, subdistricts } from '@geothai/core';
import type { District, Province, Subdistrict } from '@geothai/core/types';

import type { AddressField, AddressLocale, AddressOption, SearchAddressesOptions } from '../types';

const PREFIX = /^(?:จังหวัด|อำเภอ|เขต|ตำบล|แขวง|กิ่งอำเภอ)/;
const SHORT = /^\s*(?:จ|อ|ต)\.\s*/;
const SEPARATOR = /[\s,·»/]+/;

function normalize(text: string): string {
  return text
    .replace(SHORT, '')
    .toLowerCase()
    .replaceAll(/[\s.'-]/g, '')
    .replace(PREFIX, '');
}

interface IndexedEntry {
  key: string;
  province: Province;
  district: District;
  subdistrict: Subdistrict;
  postalCode: string;
  subdistrictTh: string;
  subdistrictEn: string;
  districtTh: string;
  districtEn: string;
  provinceTh: string;
  provinceEn: string;
  provinceAliases: string[];
  districtAliases: string[];
}

let cachedIndex: IndexedEntry[] | undefined;

function getIndex(): IndexedEntry[] {
  if (cachedIndex) {
    return cachedIndex;
  }

  const entries: IndexedEntry[] = [];
  const allProvinces = provinces();

  for (const p of allProvinces) {
    const provinceTh = normalize(p.name_th);
    const provinceEn = normalize(p.name_en);
    const provinceAliases: string[] = [];

    if (p.code === '10') {
      provinceAliases.push('กทม', 'กรุงเทพ');
    } else if (p.code === '14') {
      provinceAliases.push('อยุธยา', 'ayutthaya');
    }

    const provinceDistricts = districts(p.code);

    for (const d of provinceDistricts) {
      const districtTh = normalize(d.name_th);
      const districtEn = normalize(d.name_en);
      const districtAliases: string[] = [];

      if (d.code.endsWith('01') && p.code !== '10') {
        districtAliases.push('เมือง', 'mueang');
      }

      const districtSubdistricts = subdistricts(d.code);

      for (const s of districtSubdistricts) {
        const subdistrictTh = normalize(s.name_th);
        const subdistrictEn = normalize(s.name_en);

        for (const postalCode of s.postal_codes) {
          entries.push({
            key: `${s.code}:${postalCode}`,
            province: p,
            district: d,
            subdistrict: s,
            postalCode,
            subdistrictTh,
            subdistrictEn,
            districtTh,
            districtEn,
            provinceTh,
            provinceEn,
            provinceAliases,
            districtAliases,
          });
        }
      }
    }
  }

  cachedIndex = entries;
  return entries;
}

function matchesToken(entry: IndexedEntry, token: string): boolean {
  if (entry.postalCode.startsWith(token)) {
    return true;
  }

  if (entry.subdistrictTh.includes(token) || entry.subdistrictEn.includes(token)) {
    return true;
  }

  if (entry.districtTh.includes(token) || entry.districtEn.includes(token)) {
    return true;
  }

  if (entry.districtAliases.some((alias) => alias.includes(token))) {
    return true;
  }

  if (entry.provinceTh.includes(token) || entry.provinceEn.includes(token)) {
    return true;
  }

  return entry.provinceAliases.some((alias) => alias.includes(token));
}

function matchesScope(entry: IndexedEntry, token: string, scope: AddressField): boolean {
  if (scope === 'postalCode') {
    return entry.postalCode.startsWith(token);
  }

  if (scope === 'subdistrict') {
    return entry.subdistrictTh.includes(token) || entry.subdistrictEn.includes(token);
  }

  if (scope === 'district') {
    return (
      entry.districtTh.includes(token) ||
      entry.districtEn.includes(token) ||
      entry.districtAliases.some((alias) => alias.includes(token))
    );
  }

  return (
    entry.provinceTh.includes(token) ||
    entry.provinceEn.includes(token) ||
    entry.provinceAliases.some((alias) => alias.includes(token))
  );
}

function calculateScore(entry: IndexedEntry, firstToken: string, scope?: AddressField): number {
  let score = 50;

  if (
    entry.postalCode === firstToken ||
    entry.subdistrictTh === firstToken ||
    entry.subdistrictEn === firstToken
  ) {
    score = 10;
  } else if (
    entry.postalCode.startsWith(firstToken) ||
    entry.subdistrictTh.startsWith(firstToken) ||
    entry.subdistrictEn.startsWith(firstToken)
  ) {
    score = 20;
  } else if (
    entry.districtTh.startsWith(firstToken) ||
    entry.districtEn.startsWith(firstToken) ||
    entry.districtAliases.some((alias) => alias.startsWith(firstToken))
  ) {
    score = 30;
  } else if (
    entry.provinceTh.startsWith(firstToken) ||
    entry.provinceEn.startsWith(firstToken) ||
    entry.provinceAliases.some((alias) => alias.startsWith(firstToken))
  ) {
    score = 40;
  }

  if (scope && matchesScope(entry, firstToken, scope)) {
    return score - 35;
  }

  return score;
}

function formatLabel(entry: IndexedEntry, locale: AddressLocale, delimiter: string): string {
  if (locale === 'en') {
    return [
      entry.subdistrict.name_en,
      entry.district.name_en,
      entry.province.name_en,
      entry.postalCode,
    ].join(delimiter);
  }

  return [
    entry.subdistrict.name_th,
    entry.district.name_th,
    entry.province.name_th,
    entry.postalCode,
  ].join(delimiter);
}

/**
 * Searches Thai addresses by query with multi-token matching, fuzzy prefixes, and deterministic ranking.
 *
 * @param query - Free text Thai, English, or postal code query string.
 * @param options - Configuration options for search limit, language locale, field scope, and delimiter.
 * @returns Ranked list of matching address options sliced to limit.
 * @example
 * searchAddresses('สวนจิตรลดา 10303');
 */
export function searchAddresses(query: string, options?: SearchAddressesOptions): AddressOption[] {
  const limit = options?.limit ?? 10;
  if (limit <= 0) {
    return [];
  }

  const rawTokens = query.split(SEPARATOR);
  const tokens: string[] = [];
  for (const raw of rawTokens) {
    const normalized = normalize(raw);
    if (normalized.length > 0) {
      tokens.push(normalized);
    }
  }

  if (tokens.length === 0) {
    return [];
  }

  const firstToken = tokens[0] ?? '';
  const index = getIndex();
  const matchedEntries: IndexedEntry[] = [];

  for (const entry of index) {
    let allTokensMatch = true;
    for (const token of tokens) {
      if (!matchesToken(entry, token)) {
        allTokensMatch = false;
        break;
      }
    }

    if (allTokensMatch) {
      matchedEntries.push(entry);
    }
  }

  const scope = options?.scope;
  matchedEntries.sort((a, b) => {
    const scoreA = calculateScore(a, firstToken, scope);
    const scoreB = calculateScore(b, firstToken, scope);
    if (scoreA !== scoreB) {
      return scoreA - scoreB;
    }

    const codeCompare = a.subdistrict.code.localeCompare(b.subdistrict.code);
    if (codeCompare !== 0) {
      return codeCompare;
    }

    return a.postalCode.localeCompare(b.postalCode);
  });

  const locale = options?.locale ?? 'th';
  const delimiter = options?.delimiter ?? ' · ';
  const results: AddressOption[] = [];
  const targetCount = Math.min(limit, matchedEntries.length);

  for (let i = 0; i < targetCount; i++) {
    const entry = matchedEntries[i];
    if (entry) {
      results.push({
        key: entry.key,
        province: entry.province,
        district: entry.district,
        subdistrict: entry.subdistrict,
        postalCode: entry.postalCode,
        label: formatLabel(entry, locale, delimiter),
      });
    }
  }

  return results;
}
