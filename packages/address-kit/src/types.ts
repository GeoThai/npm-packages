import type { Abolished, Address, District, Province, Subdistrict } from '@geothai/core/types';

export type { Abolished, Address, District, Province, Subdistrict } from '@geothai/core/types';

/** Supported display and search language codes. */
export type AddressLocale = 'th' | 'en';

/** Identifiers of the four linked Thai address form fields. */
export type AddressField = 'province' | 'district' | 'subdistrict' | 'postalCode';

/** Raw DOPA and postal codes held in form state or stored in a database. */
export type AddressValue = {
  /** Two-digit DOPA province code, or empty string when unselected. */
  provinceCode: string;
  /** Four-digit DOPA district code, or empty string when unselected. */
  districtCode: string;
  /** Six-digit DOPA subdistrict code, or empty string when unselected. */
  subdistrictCode: string;
  /** Five-digit Thailand Post postal code, or partial/empty string while editing. */
  postalCode: string;
};

/** Context-aware field labels (`เขต`/`แขวง` for Bangkok `'10'`, `อำเภอ`/`ตำบล` elsewhere). */
export type AddressLabels = {
  /** Label for the province field (`จังหวัด` or `Province`). */
  province: string;
  /** Label for the district field (`เขต`, `อำเภอ`, `อำเภอ/เขต`, or `District`). */
  district: string;
  /** Label for the subdistrict field (`แขวง`, `ตำบล`, `ตำบล/แขวง`, or `Subdistrict`). */
  subdistrict: string;
  /** Label for the postal code field (`รหัสไปรษณีย์` or `Postal code`). */
  postalCode: string;
};

/** Options for `formatAddress()`. */
export type FormatAddressOptions = {
  /** Output language. Default `'th'`. */
  locale?: AddressLocale;
  /** Prepend administrative prefixes (`แขวง`/`เขต` for Bangkok, `ตำบล`/`อำเภอ`/`จังหวัด` elsewhere) in Thai. Default `false`. */
  prefixes?: boolean;
  /** Separator between parts. Default `' '` when `prefixes` is `true`, otherwise `' · '`. */
  delimiter?: string;
  /** Specific 5-digit postal code to display instead of `subdistrict.postal_codes[0]`. */
  postalCode?: string;
};

/** One selectable full-address suggestion (one entry per postal code for multi-postal subdistricts). */
export type AddressOption = {
  /** Unique identifier `${subdistrict.code}:${postalCode}` for list keys and DOM option IDs. */
  key: string;
  /** Parent province record. */
  province: Province;
  /** Parent district record. */
  district: District;
  /** Subdistrict record. */
  subdistrict: Subdistrict;
  /** Five-digit postal code for this specific option. */
  postalCode: string;
  /** Formatted full context string ready to render in a suggestion list. */
  label: string;
};

/** Options for `searchAddresses()`. */
export type SearchAddressesOptions = {
  /** Display language for `AddressOption.label`. Default `'th'`. */
  locale?: AddressLocale;
  /** Maximum suggestions to return. Default `10`. */
  limit?: number;
  /** Optional field priority when filtering from a specific input box. */
  scope?: AddressField;
  /** Separator between parts in `AddressOption.label`. Default `' · '`. */
  delimiter?: string;
};

/** Abolished area record paired with its active replacement addresses. */
export type AbolishedMatch = {
  /** The retired DOPA area record from `@geothai/core/abolished`. */
  area: Abolished;
  /** Active full addresses that replaced the abolished area. */
  successors: Address[];
};

/** Lookup function injected from `@geothai/address-kit/abolished` to keep main bundle free of retired data. */
export type AbolishedResolver = (code: string) => AbolishedMatch | undefined;

/** Options for `resolveAddressValue()`. */
export type ResolveAddressOptions = {
  /** Optional abolished code resolver (`withAbolished` from `@geothai/address-kit/abolished`). */
  abolished?: AbolishedResolver;
};

/** Validation and lookup result of an `AddressValue` against active and abolished DOPA codes. */
export type AddressResolution =
  | { status: 'empty' }
  | { status: 'partial'; province?: Province; district?: District }
  | { status: 'active'; address: Address }
  | {
      status: 'unmatched';
      field: 'provinceCode' | 'districtCode' | 'subdistrictCode';
      code: string;
      province?: Province;
      district?: District;
    }
  | {
      status: 'abolished';
      area: Abolished;
      successors: Address[];
      province?: Province;
      district?: District;
    };

/** Immutable snapshot of cascading and postal-first address form state. */
export type AddressState = {
  /** Current UI language. */
  locale: AddressLocale;
  /** Selected or typed codes (unmatched/abolished codes are preserved without silent loss). */
  value: AddressValue;
  /** Context-aware field labels for the current `value.provinceCode` and `locale`. */
  labels: AddressLabels;
  /** Filtered option lists for the four form controls. */
  options: {
    provinces: Province[];
    districts: District[];
    subdistricts: Subdistrict[];
    postalCodes: string[];
  };
  /** Active 5-digit postal filter when entered bottom-up (`null` in normal top-down selection). */
  postalFilter: string | null;
  /** `true` when `value.postalCode` has 5 digits matching zero active subdistricts. */
  invalidPostalCode: boolean;
  /** `true` when the active subdistrict has more than one valid postal code. */
  hasMultiplePostalCodes: boolean;
  /** Resolution status of `value` against active DOPA records (and `abolished` if configured). */
  resolution: AddressResolution;
};

/** Configuration for `createAddressController()`. */
export type AddressControllerOptions = {
  /** Initial language. Default `'th'`. */
  locale?: AddressLocale;
  /** Initial form codes (for example from a saved database record). */
  defaultValue?: Partial<AddressValue>;
  /** Auto-fill `postal_codes[0]` when a selected subdistrict has multiple postal codes. Default `true`. */
  autoSelectMultiPostal?: boolean;
  /** Optional abolished resolver (`withAbolished` from `@geothai/address-kit/abolished`). */
  abolished?: AbolishedResolver;
};

/** Headless reactive store for Thai address forms (SSR-safe, zero DOM dependencies). */
export type AddressController = {
  /** Reads the current immutable state snapshot. */
  getState: () => AddressState;
  /** Subscribes to state changes (compatible with React `useSyncExternalStore`). Returns unsubscribe function. */
  subscribe: (listener: () => void) => () => void;
  /** Selects a 2-digit province code (or `''` to clear) and resets child selections. */
  setProvince: (provinceCode: string) => void;
  /** Selects a 4-digit district code (or `''` to clear) and resets subdistrict selection. */
  setDistrict: (districtCode: string) => void;
  /** Selects a 6-digit subdistrict code (or `''` to clear) and syncs valid postal codes. */
  setSubdistrict: (subdistrictCode: string) => void;
  /** Sets or types a postal code, filtering and auto-filling unique parent levels when 5 digits match. */
  setPostalCode: (postalCode: string) => void;
  /** Fills all four fields at once from an autocomplete option or a subdistrict successor code. */
  selectOption: (choice: AddressOption | { subdistrictCode: string; postalCode?: string }) => void;
  /** Replaces the entire form value (for controlled forms or loading database records). */
  setValue: (value: Partial<AddressValue>) => void;
  /** Switches `'th'` / `'en'` labels without losing current selections. */
  setLocale: (locale: AddressLocale) => void;
  /** Resets back to `defaultValue` (or empty codes). */
  reset: () => void;
};
