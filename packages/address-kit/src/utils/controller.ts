import {
  address,
  byPostalCode,
  district,
  districts,
  province,
  provinces,
  subdistrict,
  subdistricts,
} from '@geothai/core';

import type {
  AddressController,
  AddressControllerOptions,
  AddressLocale,
  AddressResolution,
  AddressState,
  AddressValue,
  ResolveAddressOptions,
} from '../types';
import { getAddressLabels } from './labels';

function normalize(value: Partial<AddressValue>): AddressValue {
  const subdistrictCode = value.subdistrictCode?.trim() ?? '';
  const nested = /^\d{6}$/.test(subdistrictCode);
  const parentDistrict = nested ? district(subdistrictCode.slice(0, 4)) : undefined;
  const parentProvince = nested ? province(subdistrictCode.slice(0, 2)) : undefined;
  const provinceCode = value.provinceCode?.trim() || parentProvince?.code || '';
  const inferredDistrict =
    parentDistrict?.province_code === provinceCode ? parentDistrict.code : '';

  return {
    provinceCode,
    districtCode: value.districtCode?.trim() || inferredDistrict,
    subdistrictCode,
    postalCode: value.postalCode?.trim() ?? '',
  };
}

/**
 * Resolves stored form codes and retains the active parents of a retired area.
 *
 * @param value - Address fields to resolve.
 * @param options - Optional lookup for abolished DOPA codes.
 * @returns The resolution of the most specific consistent area.
 * @example
 * resolveAddressValue({ subdistrictCode: '840503' }).status; // 'active'
 */
export function resolveAddressValue(
  value: Partial<AddressValue>,
  options?: ResolveAddressOptions,
): AddressResolution {
  const { provinceCode, districtCode, subdistrictCode, postalCode } = normalize(value);
  if (!provinceCode && !districtCode && !subdistrictCode && !postalCode) return { status: 'empty' };

  const activeProvince = province(provinceCode);
  if (provinceCode && !activeProvince) {
    const retired = options?.abolished?.(provinceCode);
    if (retired) return { status: 'abolished', ...retired };

    return { status: 'unmatched', field: 'provinceCode', code: provinceCode };
  }

  const activeDistrict = district(districtCode);
  const parents = { province: activeProvince, district: activeDistrict };
  if (
    districtCode &&
    (!activeDistrict || (provinceCode && activeDistrict.province_code !== provinceCode))
  ) {
    const retired = activeDistrict ? undefined : options?.abolished?.(districtCode);
    if (retired) return { status: 'abolished', ...retired, province: activeProvince };

    return {
      status: 'unmatched',
      field: 'districtCode',
      code: districtCode,
      province: activeProvince,
    };
  }

  if (!subdistrictCode) return { status: 'partial', ...parents };

  const found = address(subdistrictCode);
  if (
    found &&
    (!provinceCode || provinceCode === found.province.code) &&
    (!districtCode || districtCode === found.district.code)
  ) {
    return { status: 'active', address: found };
  }

  const retired = found ? undefined : options?.abolished?.(subdistrictCode);
  if (retired) return { status: 'abolished', ...retired, ...parents };

  return { status: 'unmatched', field: 'subdistrictCode', code: subdistrictCode, ...parents };
}

function snapshot(
  value: AddressValue,
  locale: AddressLocale,
  postalFilter: string | null,
  options: AddressControllerOptions,
): AddressState {
  const matches = /^\d{5}$/.test(value.postalCode) ? byPostalCode(value.postalCode) : [];
  const postalCodes = [...(subdistrict(value.subdistrictCode)?.postal_codes ?? [])];
  let availableProvinces = provinces();
  let availableDistricts = districts(value.provinceCode);
  let availableSubdistricts = subdistricts(value.districtCode);

  if (postalFilter) {
    const provinceCodes = new Set(matches.map((s) => s.province_code));
    const districtCodes = new Set(matches.map((s) => s.district_code));
    availableProvinces = availableProvinces.filter((p) => provinceCodes.has(p.code));
    availableDistricts = availableProvinces
      .filter((p) => !value.provinceCode || p.code === value.provinceCode)
      .flatMap((p) => districts(p.code).filter((d) => districtCodes.has(d.code)));
    availableSubdistricts = matches.filter(
      (s) =>
        (!value.provinceCode || s.province_code === value.provinceCode) &&
        (!value.districtCode || s.district_code === value.districtCode),
    );
  }

  return {
    value,
    locale,
    postalFilter,
    labels: getAddressLabels(value.provinceCode, locale),
    options: {
      provinces: availableProvinces,
      districts: availableDistricts,
      subdistricts: availableSubdistricts,
      postalCodes,
    },
    invalidPostalCode: /^\d{5}$/.test(value.postalCode) && matches.length === 0,
    hasMultiplePostalCodes: postalCodes.length > 1,
    resolution: resolveAddressValue(value, options),
  };
}

function selectLevel(codes: Set<string>, current: string): string {
  if (codes.size === 1) return codes.values().next().value ?? '';

  return codes.has(current) ? current : '';
}

/**
 * Creates a standalone store for cascading and postal-first address fields.
 *
 * @param options - Initial field values, language and selection preferences.
 * @returns A controller with stable snapshots and change subscriptions.
 * @example
 * const store = createAddressController();
 * store.setPostalCode('84360');
 * store.getState().value.subdistrictCode; // '840503'
 */
export function createAddressController(options: AddressControllerOptions = {}): AddressController {
  const listeners = new Set<() => void>();
  const autoSelect = options.autoSelectMultiPostal ?? true;

  function preferredPostal(codes: string[], current: string): string {
    if (codes.includes(current)) return current;

    return codes.length === 1 || autoSelect ? (codes[0] ?? '') : '';
  }

  function load(input: Partial<AddressValue>): AddressValue {
    const value = normalize(input);
    if (input.postalCode !== undefined) return value;

    const codes = subdistrict(value.subdistrictCode)?.postal_codes ?? [];

    return { ...value, postalCode: preferredPostal(codes, '') };
  }

  const initial = load(options.defaultValue ?? {});
  let state = snapshot(initial, options.locale ?? 'th', null, options);

  function update(value: AddressValue, filter: string | null, locale = state.locale): void {
    const prev = state.value;
    if (
      state.postalFilter === filter &&
      state.locale === locale &&
      prev.provinceCode === value.provinceCode &&
      prev.districtCode === value.districtCode &&
      prev.subdistrictCode === value.subdistrictCode &&
      prev.postalCode === value.postalCode
    )
      return;

    state = snapshot(value, locale, filter, options);
    for (const listener of listeners) listener();
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    setValue: (input) => update(load(input), null),
    reset: () => update(initial, null),
    setLocale: (locale) => update(state.value, state.postalFilter, locale),
    setProvince(raw) {
      const provinceCode = raw.trim();
      if (provinceCode === state.value.provinceCode) return;

      const matches =
        state.postalFilter && provinceCode
          ? byPostalCode(state.postalFilter).filter((s) => s.province_code === provinceCode)
          : [];
      const filter = matches.length ? state.postalFilter : null;
      const districtCode = filter
        ? selectLevel(new Set(matches.map((s) => s.district_code)), '')
        : '';
      const subdistrictCode = matches.length === 1 ? (matches[0]?.code ?? '') : '';

      update({ provinceCode, districtCode, subdistrictCode, postalCode: filter ?? '' }, filter);
    },
    setDistrict(raw) {
      const districtCode = raw.trim();
      if (!districtCode && state.postalFilter) {
        update({ ...state.value, districtCode, subdistrictCode: '' }, state.postalFilter);
        return;
      }

      const provinceCode = district(districtCode)?.province_code ?? state.value.provinceCode;
      const matches = state.postalFilter
        ? byPostalCode(state.postalFilter).filter((s) => s.district_code === districtCode)
        : [];
      const filter = matches.length ? state.postalFilter : null;
      const subdistrictCode = matches.length === 1 ? (matches[0]?.code ?? '') : '';

      update({ provinceCode, districtCode, subdistrictCode, postalCode: filter ?? '' }, filter);
    },
    setSubdistrict(raw) {
      const subdistrictCode = raw.trim();
      if (!subdistrictCode && state.postalFilter) {
        update({ ...state.value, subdistrictCode }, state.postalFilter);
        return;
      }

      const found = subdistrict(subdistrictCode);
      if (!found) {
        update({ ...state.value, subdistrictCode, postalCode: '' }, null);
        return;
      }

      const filter =
        state.postalFilter && found.postal_codes.includes(state.postalFilter)
          ? state.postalFilter
          : null;
      const postalCode = preferredPostal(found.postal_codes, state.value.postalCode);

      update(
        {
          provinceCode: found.province_code,
          districtCode: found.district_code,
          subdistrictCode,
          postalCode,
        },
        filter,
      );
    },
    setPostalCode(raw) {
      const postalCode = raw.trim();
      const current = state.value;
      const selected = subdistrict(current.subdistrictCode);
      if (
        !/^\d{5}$/.test(postalCode) ||
        (!state.postalFilter && selected?.postal_codes.includes(postalCode))
      ) {
        update({ ...current, postalCode }, null);
        return;
      }

      const matches = byPostalCode(postalCode);
      if (matches.length === 0) {
        update({ ...current, postalCode }, null);
        return;
      }

      const provinceCode = selectLevel(
        new Set(matches.map((s) => s.province_code)),
        current.provinceCode,
      );
      const districtCode = selectLevel(
        new Set(matches.map((s) => s.district_code)),
        current.districtCode,
      );
      const subdistrictCode = selectLevel(
        new Set(matches.map((s) => s.code)),
        current.subdistrictCode,
      );

      update({ provinceCode, districtCode, subdistrictCode, postalCode }, postalCode);
    },
    selectOption(choice) {
      const code =
        'subdistrictCode' in choice ? choice.subdistrictCode.trim() : choice.subdistrict.code;
      const found = subdistrict(code);
      if (!found) return;

      const selected = choice.postalCode?.trim() ?? '';
      const postalCode = found.postal_codes.includes(selected)
        ? selected
        : (found.postal_codes[0] ?? '');

      update(
        {
          provinceCode: found.province_code,
          districtCode: found.district_code,
          subdistrictCode: code,
          postalCode,
        },
        null,
      );
    },
  };
}
