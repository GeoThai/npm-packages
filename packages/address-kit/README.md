# @geothai/address-kit

Headless controller, HTML custom elements and React 19 hooks for Thai address forms, on official DOPA codes and postal codes.

ชุดเครื่องมือจัดการฟอร์มที่อยู่ไทย รองรับ dropdown จังหวัด อำเภอ ตำบล รหัสไปรษณีย์ แบบ cascading สลับเลือกจากรหัสไปรษณีย์ก่อนได้ (postal-first autofill) ค้นหาแบบ autocomplete แยกแขวง/เขตสำหรับกรุงเทพฯ อัตโนมัติ พร้อม custom elements และ React 19 hooks ทำงานบนรหัสกรมการปกครอง DOPA

[👉 Website](https://geothai.fasu.dev/address-kit/) · [👉 GitHub](https://github.com/GeoThai/npm-packages)

## Features

- Cascading selects with automatic parent-child resets and options filtering
- Postal-first autofill: typing a 5-digit postal code instantly filters or fills province, district, and subdistrict
- Context-aware administrative labels (`เขต`/`แขวง` for Bangkok `'10'`, `อำเภอ`/`ตำบล` elsewhere)
- Unified search and autocomplete across all levels with DOPA codes
- Light-DOM custom elements (`<geothai-address>`, `<geothai-autocomplete>`) with form association and SSR safety
- React 19 hooks (`useAddressForm`, `useAddressAutocomplete`) and accessible combobox (`<AddressAutocomplete>`)
- Optional abolished areas resolver (`@geothai/address-kit/abolished`) keeps retired DOPA codes out of default bundles
- Headless core runs in Node, browsers, Bun, Deno, and edge runtimes

## Install

```sh
npm install @geothai/address-kit @geothai/core
```

## Subpaths

| Subpath                          | Description                                                               |
| -------------------------------- | ------------------------------------------------------------------------- |
| `@geothai/address-kit`           | Headless controller, search, labels, and address formatting               |
| `@geothai/address-kit/abolished` | Abolished area resolver for historical and retired DOPA codes             |
| `@geothai/address-kit/element`   | Light-DOM custom elements (`<geothai-address>`, `<geothai-autocomplete>`) |
| `@geothai/address-kit/react`     | React 19 hooks and accessible combobox components                         |
| `@geothai/address-kit/types`     | TypeScript interfaces and type definitions                                |

## Usage

### Headless controller and helpers (`@geothai/address-kit`)

```ts
import {
  createAddressController,
  formatAddress,
  getAddressLabels,
  searchAddresses,
} from '@geothai/address-kit';

// Context-aware labels
getAddressLabels('10', 'th');
// { province: 'จังหวัด', district: 'เขต', subdistrict: 'แขวง', postalCode: 'รหัสไปรษณีย์' }

getAddressLabels('84', 'th');
// { province: 'จังหวัด', district: 'อำเภอ', subdistrict: 'ตำบล', postalCode: 'รหัสไปรษณีย์' }

// Search across all levels
const suggestions = searchAddresses('เกาะเต่า', { limit: 5 });

// Headless controller for vanilla forms or custom state managers
const ctrl = createAddressController({ locale: 'th' });

const unsubscribe = ctrl.subscribe(() => {
  const state = ctrl.getState();
  console.log(state.value, state.labels, state.options);
});

// Top-down selection
ctrl.setProvince('84');
ctrl.setDistrict('8405');
ctrl.setSubdistrict('840503');

// Bottom-up postal-first autofill
ctrl.setPostalCode('84280');

// Address string formatting
const res = ctrl.getState().resolution;
if (res.status === 'active') {
  formatAddress(res.address, { prefixes: true });
  // 'ตำบลเกาะเต่า อำเภอเกาะพะงัน จังหวัดสุราษฎร์ธานี 84360'
}
```

### Abolished area resolution (`@geothai/address-kit/abolished`)

Inject `withAbolished` to validate or map retired DOPA codes to active successor addresses:

```ts
import { createAddressController } from '@geothai/address-kit';
import { withAbolished } from '@geothai/address-kit/abolished';

const ctrl = createAddressController({
  defaultValue: { subdistrictCode: '104701' }, // Abolished Khwaeng Bang Na
  abolished: withAbolished,
});

const state = ctrl.getState();
if (state.resolution.status === 'abolished') {
  console.log(state.resolution.area.name_th); // 'บางนา'
  console.log(state.resolution.successors); // Active successors: Bang Na Nuea, Bang Na Tai
}
```

### Custom elements (`@geothai/address-kit/element`)

Importing the element module registers custom elements in the browser without breaking SSR environments:

```html
<script type="module">
  import '@geothai/address-kit/element';
</script>

<geothai-address locale="th">
  <select name="province"></select>
  <select name="district"></select>
  <select name="subdistrict"></select>
  <input name="postalCode" type="text" />
</geothai-address>

<geothai-autocomplete placeholder="ค้นหาที่อยู่ (ตำบล, อำเภอ, จังหวัด, รหัสไปรษณีย์)"> </geothai-autocomplete>
```

### React 19 (`@geothai/address-kit/react`)

```tsx
import {
  AddressAutocomplete,
  useAddressAutocomplete,
  useAddressForm,
} from '@geothai/address-kit/react';

function ThaiAddressForm() {
  const { state, setProvince, setDistrict, setSubdistrict, setPostalCode } = useAddressForm({
    locale: 'th',
  });

  return (
    <div className="space-y-4">
      <div>
        <label>{state.labels.province}</label>
        <select value={state.value.provinceCode} onChange={(e) => setProvince(e.target.value)}>
          <option value="">-- เลือก{state.labels.province} --</option>
          {state.options.provinces.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name_th}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label>{state.labels.district}</label>
        <select value={state.value.districtCode} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">-- เลือก{state.labels.district} --</option>
          {state.options.districts.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name_th}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label>{state.labels.subdistrict}</label>
        <select
          value={state.value.subdistrictCode}
          onChange={(e) => setSubdistrict(e.target.value)}
        >
          <option value="">-- เลือก{state.labels.subdistrict} --</option>
          {state.options.subdistricts.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name_th}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label>{state.labels.postalCode}</label>
        <input value={state.value.postalCode} onChange={(e) => setPostalCode(e.target.value)} />
      </div>

      <AddressAutocomplete onSelect={(choice) => console.log('Selected:', choice)} />
    </div>
  );
}
```

## Types (`@geothai/address-kit/types`)

```ts
import type {
  AddressController,
  AddressControllerOptions,
  AddressField,
  AddressLabels,
  AddressLocale,
  AddressOption,
  AddressResolution,
  AddressState,
  AddressValue,
  FormatAddressOptions,
  SearchAddressesOptions,
} from '@geothai/address-kit/types';
```

## Canonical Packages

- [`@geothai/core`](https://www.npmjs.com/package/@geothai/core): Data and lookup functions for Thailand geography, replacing legacy `geothai`.
- [`@geothai/address-kit`](https://www.npmjs.com/package/@geothai/address-kit): Headless controller, cascading selects, postal-first autofill, unified autocomplete, light-DOM custom elements, and React 19 hooks.
- [`@geothai/maps`](https://github.com/GeoThai/maps): SVG maps of every province, district, and subdistrict with React, Vue, and Svelte components.

## License

The code is [MIT](./LICENSE). The data is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk).
