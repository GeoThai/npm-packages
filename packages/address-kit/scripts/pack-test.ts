// Installs the packed tarballs of @geothai/core and @geothai/address-kit in a temp app
// and tests each address-kit entry with Node, by import and by require.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { $ } from 'bun';

import { devDependencies } from '../package.json';

const dir = await mkdtemp(join(tmpdir(), 'address-kit-pack-'));
try {
  const coreDir = resolve(import.meta.dirname, '../../core');
  const kitDir = resolve(import.meta.dirname, '..');

  const coreTarball = (
    await $`npm pack --silent --pack-destination ${dir}`.cwd(coreDir).text()
  ).trim();
  const kitTarball = (
    await $`npm pack --silent --pack-destination ${dir}`.cwd(kitDir).text()
  ).trim();

  await Bun.write(join(dir, 'package.json'), '{ "private": true }\n');
  await $`npm install --silent --no-audit --no-fund ${join(dir, coreTarball)} ${join(dir, kitTarball)} ${`react@${devDependencies.react}`} ${`react-dom@${devDependencies['react-dom']}`}`.cwd(
    dir,
  );

  const check = [
    `const html = renderToString(createElement(AddressAutocomplete, { onSelect() {} }));`,
    `if (!html.includes('role="combobox"')) throw new Error('React autocomplete failed to render');`,
    `const ctrl = createAddressController();`,
    `ctrl.setProvince('84');`,
    `if (ctrl.getState().value.provinceCode !== '84') throw new Error('controller province failed');`,
    `const labels = getAddressLabels('10', 'th');`,
    `if (labels.district !== 'เขต') throw new Error('address labels failed');`,
    `ctrl.setSubdistrict('100101');`,
    `const res = ctrl.getState().resolution;`,
    `if (res.status !== 'active') throw new Error('resolution failed');`,
    `const formatted = formatAddress(res.address, { prefixes: true });`,
    `if (formatted !== 'แขวงพระบรมมหาราชวัง เขตพระนคร กรุงเทพมหานคร 10200') throw new Error('format address failed: ' + formatted);`,
    `const results = searchAddresses('84280');`,
    `if (results.length === 0) throw new Error('search addresses failed');`,
    `if (withAbolished('104701')?.successors.length !== 2) throw new Error('withAbolished failed');`,
  ].join('\n');

  await Bun.write(
    join(dir, 'esm.mjs'),
    [
      `import { createAddressController, formatAddress, getAddressLabels, searchAddresses } from '@geothai/address-kit';`,
      `import { withAbolished } from '@geothai/address-kit/abolished';`,
      `import '@geothai/address-kit/element';`,
      `import { AddressAutocomplete } from '@geothai/address-kit/react';`,
      `import { createElement } from 'react';`,
      `import { renderToString } from 'react-dom/server';`,
      check,
      ``,
    ].join('\n'),
  );

  await Bun.write(
    join(dir, 'cjs.cjs'),
    [
      `const { createAddressController, formatAddress, getAddressLabels, searchAddresses } = require('@geothai/address-kit');`,
      `const { withAbolished } = require('@geothai/address-kit/abolished');`,
      `require('@geothai/address-kit/element');`,
      `const { AddressAutocomplete } = require('@geothai/address-kit/react');`,
      `const { createElement } = require('react');`,
      `const { renderToString } = require('react-dom/server');`,
      check,
      ``,
    ].join('\n'),
  );

  await $`node esm.mjs`.cwd(dir);
  await $`node cjs.cjs`.cwd(dir);
  const node = (await $`node --version`.text()).trim();
  console.log(`${kitTarball}: import and require work on Node ${node}`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
