# GeoThai npm-packages

Official packages for Thailand geography, administrative boundaries, DOPA codes, postal codes, address forms, and maps.

ชุดเครื่องมือและไลบรารีภูมิศาสตร์ประเทศไทย จัดการข้อมูลจังหวัด อำเภอ ตำบล รหัสไปรษณีย์ และรหัสกรมการปกครอง DOPA พร้อมฟังก์ชันค้นหา ระบบช่วยกรอกที่อยู่ (dropdown จังหวัด อำเภอ ตำบล รหัสไปรษณีย์, cascading selects, postal-first autofill, thai address autocomplete react) และแผนที่ SVG

[👉 Website](https://geothai.fasu.dev) · [👉 Data and changelog](https://github.com/GeoThai/data)

## Packages

| Package                                                                      | Description                                                                                                           |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [`@geothai/core`](https://www.npmjs.com/package/@geothai/core)               | Pure data and lookup functions, replacing legacy `geothai`. Tree-shakeable, zero dependencies.                        |
| [`@geothai/address-kit`](https://www.npmjs.com/package/@geothai/address-kit) | Headless address controller, cascading selects, postal-first autofill, light-DOM custom elements, and React 19 hooks. |
| [`@geothai/maps`](https://github.com/GeoThai/maps)                           | SVG maps of every province, district, and subdistrict with React, Vue, and Svelte components.                         |

## @geothai/core

77 provinces, 928 districts, and 7,436 subdistricts with Thai and English names, DOPA codes, and Thailand Post postal codes.

```sh
npm install @geothai/core
```

```ts
import { address, byPostalCode, districts, province, search, subdistricts } from '@geothai/core';

province('84');
// { code: '84', name_th: 'สุราษฎร์ธานี', name_en: 'Surat Thani' }

districts('84').length; // 19
subdistricts('8405').map((s) => s.name_en); // ['Ko Pha-ngan', 'Ban Tai', 'Ko Tao']

byPostalCode('84280').map((s) => s.name_th); // ['เกาะพะงัน', 'บ้านใต้']

const a = address('840503');
// { province: { … 'สุราษฎร์ธานี' }, district: { … 'เกาะพะงัน' }, subdistrict: { … 'เกาะเต่า' } }

search('phangan').map((r) => `${r.level} ${r.area.name_th}`);
// ['district เกาะพะงัน', 'subdistrict เกาะพะงัน']
```

## @geothai/address-kit

Headless controller, HTML custom elements, and React 19 hooks for Thai address forms, with cascading selects, postal-first autofill, and autocomplete.

```sh
npm install @geothai/address-kit @geothai/core
```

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

// Search across all administrative levels
const options = searchAddresses('เกาะเต่า');

// Headless controller
const ctrl = createAddressController({ locale: 'th' });
ctrl.setPostalCode('84280'); // Auto-fills or filters matching levels
```

Custom elements:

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
```

React 19 hooks and combobox:

```tsx
import { AddressAutocomplete, useAddressForm } from '@geothai/address-kit/react';

function Form() {
  const { state, setProvince, setPostalCode } = useAddressForm({ locale: 'th' });
  return (
    <div>
      <input value={state.value.postalCode} onChange={(e) => setPostalCode(e.target.value)} />
      <AddressAutocomplete onSelect={(item) => console.log(item)} />
    </div>
  );
}
```

## Abolished Areas

The areas that DOPA abolished have their own subpaths so they stay out of your bundle:

```ts
import { withAbolished } from '@geothai/address-kit/abolished';
import { abolishedAreas } from '@geothai/core/abolished';
```

## Upgrading from geothai 1.x to 3.x

The old package `geothai` is now `@geothai/core`. The API is new, and the data is new too. Install the new package and remove the old one:

```sh
npm uninstall geothai
npm install @geothai/core
```

```diff
- import { getAllProvinces } from 'geothai';
+ import { provinces } from '@geothai/core';
```

### Codes

Every code is now a string. The digits did not change: they are the DOPA codes, so `10` becomes `'10'` and `100101` becomes `'100101'`. If you stored old codes as numbers, convert them with `String(code)`.

### Functions

| v1                                                  | v2 and v3                                             | `@geothai/core`                                        |
| --------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------ |
| `getAllProvinces()`                                 | `getAllProvinces()`                                   | `provinces()`                                          |
| `getProvinceById(10)`                               | `getProvinceByCode(10)`                               | `province('10')`                                       |
| `getAllDistricts()`                                 | `getAllDistricts()`                                   | `provinces().flatMap((p) => districts(p.code))`        |
| `getDistrictById(1001)`                             | `getDistrictByCode(1001)`                             | `district('1001')`                                     |
| `getDistrictsByCriterion({ province_id: 10 })`      | `getDistrictsByCriterion({ province_code: 10 })`      | `districts('10')`                                      |
| `getAllSubdistricts()`                              | `getAllSubdistricts()`                                | `subdistricts()` for each district, as above           |
| `getSubdistrictById(100101)`                        | `getSubdistrictByCode(100101)`                        | `subdistrict('100101')`                                |
| `getSubdistrictsByCriterion({ district_id: 1001 })` | `getSubdistrictsByCriterion({ district_code: 1001 })` | `subdistricts('1001')`                                 |
| `getPostalCode(10200)`                              | `getPostalCode(10200)`                                | `byPostalCode('10200')`                                |
| `getAllPostalCodes()`                               | `getAllPostalCodes()`                                 | No direct match. See [Postal codes](#postal-codes)     |
| `get*ByCriterion({ en: 'Bangkok' })`                | `get*ByCriterion({ name_en: 'Bangkok' })`             | `search('Bangkok')` or `match({ … })`                  |
| `matchCriteria()`                                   | `matchCriteria()`                                     | Removed. Use `.filter()` on a list                     |
| —                                                   | `createProvinceService()` and the others              | Removed. Call the functions directly                   |
| `metadata`                                          | `metadata`                                            | `dataVersion`                                          |
| —                                                   | `rawProvinces` (v3)                                   | `provinces()`, then `districts()` and `subdistricts()` |

`search()` ignores case and spaces. It also finds part of a name. Use it for a search box. `match()` takes a full address that a person typed, and returns the subdistricts that fit it. Use it to clean old records.

### Fields

| v1                     | v2                     | v3                               | `@geothai/core`                    |
| ---------------------- | ---------------------- | -------------------------------- | ---------------------------------- |
| `id` (number)          | `code` (number)        | `code` (number)                  | `code` (string)                    |
| `th`, `en`             | `name_th`, `name_en`   | `name_th`, `name_en`             | `name_th`, `name_en`               |
| —                      | —                      | `name_th_lower`, `name_en_lower` | Removed. `search()` ignores case   |
| `province_id`          | `province_code`        | `province_code`                  | `province_code` (string)           |
| `district_id`          | `district_code`        | `district_code`                  | `district_code` (string)           |
| `districts` (codes)    | `districts` (codes)    | `districts` (objects)            | Removed. Call `districts(code)`    |
| `subdistricts` (codes) | `subdistricts` (codes) | `subdistricts` (objects)         | Removed. Call `subdistricts(code)` |
| `postal_code` (number) | `postal_code` (number) | `postal_code` (number)           | `postal_codes` (array of strings)  |

A subdistrict can have more than one postal code. Old code that read `postal_code` must read `postal_codes[0]`, or show every code in the array.

### Postal codes

The old `PostalCode` object is gone. `byPostalCode()` returns the subdistricts that use a postal code. To get the district and province names too, as the v3 `addresses` gave you, pass each code to `address()`:

```ts
import { address, byPostalCode } from '@geothai/core';

const rows = byPostalCode('84280').map((s) => address(s.code));
rows[0]?.province.name_en; // 'Surat Thani'
```

### Data

The data is newer than in 1.x to 3.x. DOPA abolished some areas and made new ones since then. If you stored codes from the old package, some of them may be gone. `subdistrict(code)` returns `undefined` for such a code. To find the codes that replaced it, use `@geothai/core/abolished`:

```ts
import { subdistrict } from '@geothai/core';
import { abolishedAreas } from '@geothai/core/abolished';

const old = '100205'; // แขวงบางซื่อ of เขตดุสิต, abolished in 2006
if (!subdistrict(old)) {
  const gone = abolishedAreas().find((a) => a.code === old);
  gone?.successors; // ['102901']
}
```

The v3 code is on the [`archive`](https://github.com/GeoThai/npm-packages/tree/archive) branch.

## License

The code is [MIT](./LICENSE). The data is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk).

If you show the data, credit "GeoThai". Source credits and the license of thailand-geography-json are in [NOTICE](./NOTICE).
