import { address } from '@geothai/core';
import { abolishedAreas } from '@geothai/core/abolished';
import type { Abolished, Address } from '@geothai/core/types';

import type { AbolishedMatch, AbolishedResolver } from './types';

let byCode: Map<string, Abolished> | undefined;

function getAbolishedMap(): Map<string, Abolished> {
  if (!byCode) {
    byCode = new Map();
    for (const area of abolishedAreas()) {
      byCode.set(area.code, area);
    }
  }

  return byCode;
}

/**
 * Looks up an abolished DOPA administrative area code and resolves active successor addresses.
 *
 * @param code DOPA area code to look up.
 * @returns Object containing the abolished area record and mapped successor addresses, or undefined if not found.
 * @example
 * lookupAbolished('100205');
 * // { area: { code: '100205', ... }, successors: [...] }
 */
export function lookupAbolished(code: string): AbolishedMatch | undefined {
  const trimmedCode = code.trim();

  if (trimmedCode.length === 0) {
    return undefined;
  }

  const area = getAbolishedMap().get(trimmedCode);

  if (!area) {
    return undefined;
  }

  const successors: Address[] = [];

  for (const successorCode of area.successors) {
    const resolvedAddress = address(successorCode);

    if (resolvedAddress !== undefined) {
      successors.push(resolvedAddress);
    }
  }

  return { area, successors };
}

export const withAbolished: AbolishedResolver = lookupAbolished;
