import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ChangeEvent, KeyboardEvent, MouseEvent, ReactElement, ReactNode } from 'react';

import type {
  AddressController,
  AddressControllerOptions,
  AddressField,
  AddressOption,
  AddressState,
  AddressValue,
  SearchAddressesOptions,
} from './types';
import { searchAddresses } from './utils/autocomplete';
import { createAddressController } from './utils/controller';

/** Controller settings and controlled form bindings. */
export type UseAddressFormOptions = AddressControllerOptions & {
  value?: Partial<AddressValue>;
  onValueChange?: (value: AddressValue, state: AddressState) => void;
};

/** Native select bindings for a cascading address field. */
export type AddressSelectProps = {
  value: string;
  disabled: boolean;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  'aria-invalid'?: boolean;
};

/** Native text input bindings for postal-first entry. */
export type AddressPostalInputProps = {
  value: string;
  inputMode: 'numeric';
  maxLength: number;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  'aria-invalid'?: boolean;
};

/** Current form state, actions and native control bindings. */
export type UseAddressFormReturn = Pick<
  AddressController,
  'setProvince' | 'setDistrict' | 'setSubdistrict' | 'setPostalCode' | 'selectOption' | 'reset'
> & {
  state: AddressState;
  controller: AddressController;
  getSelectProps: (field: AddressField) => AddressSelectProps;
  getPostalInputProps: () => AddressPostalInputProps;
};

/** Search settings, initial input text and selection callback. */
export type UseAddressAutocompleteOptions = SearchAddressesOptions & {
  defaultQuery?: string;
  onSelect?: (option: AddressOption) => void;
};

/** Search results, popup state and ARIA bindings for a custom combobox. */
export type UseAddressAutocompleteReturn = {
  query: string;
  setQuery: (query: string) => void;
  options: AddressOption[];
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  selectIndex: (index: number) => void;
  inputId: string;
  listboxId: string;
  getOptionId: (index: number) => string;
  getInputProps: () => {
    id: string;
    role: 'combobox';
    type: 'text';
    autoComplete: 'off';
    value: string;
    'aria-autocomplete': 'list';
    'aria-expanded': boolean;
    'aria-controls': string;
    'aria-activedescendant': string | undefined;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onFocus: () => void;
    onBlur: () => void;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  };
  getListboxProps: () => { id: string; role: 'listbox'; hidden: boolean };
  getOptionProps: (index: number) => {
    id: string;
    role: 'option';
    'aria-selected': boolean;
    onMouseEnter: () => void;
    onMouseDown: (event: MouseEvent<HTMLElement>) => void;
    onClick: () => void;
  };
};

/** Input attributes, styling hooks and custom suggestion content. */
export type AddressAutocompleteProps = UseAddressAutocompleteOptions & {
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  listboxClassName?: string;
  optionClassName?: string;
  renderOption?: (option: AddressOption, active: boolean) => ReactNode;
};

const valueFields = {
  province: 'provinceCode',
  district: 'districtCode',
  subdistrict: 'subdistrictCode',
  postalCode: 'postalCode',
} as const;

function sameValue(current: AddressValue, other: Partial<AddressValue>): boolean {
  return (
    (other.provinceCode === undefined || current.provinceCode === other.provinceCode) &&
    (other.districtCode === undefined || current.districtCode === other.districtCode) &&
    (other.subdistrictCode === undefined || current.subdistrictCode === other.subdistrictCode) &&
    (other.postalCode === undefined || current.postalCode === other.postalCode)
  );
}

/**
 * Subscribes a React form to a cascading address controller.
 *
 * @param options - Initial controller settings and optional controlled value.
 * @returns The current snapshot, form actions and input bindings.
 * @example
 * const form = useAddressForm({ locale: 'th' });
 * return <input {...form.getPostalInputProps()} />;
 */
export function useAddressForm(options?: UseAddressFormOptions): UseAddressFormReturn {
  const ref = useRef<AddressController | null>(null);
  if (ref.current === null) {
    ref.current = createAddressController(options);
    if (options?.value) ref.current.setValue(options.value);
  }

  const controller = ref.current;
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const { value, locale = 'th', onValueChange } = options ?? {};

  useEffect(() => {
    controller.setLocale(locale);
  }, [controller, locale]);
  useEffect(() => {
    if (value && !sameValue(controller.getState().value, value)) controller.setValue(value);
  }, [controller, state.value, value]);

  function change(action: () => void) {
    const before = controller.getState().value;
    action();
    const next = controller.getState();

    if (!sameValue(next.value, before)) onValueChange?.(next.value, next);
  }

  const setters = {
    province: (code: string) => change(() => controller.setProvince(code)),
    district: (code: string) => change(() => controller.setDistrict(code)),
    subdistrict: (code: string) => change(() => controller.setSubdistrict(code)),
    postalCode: (code: string) => change(() => controller.setPostalCode(code)),
  };

  return {
    state,
    controller,
    setProvince: setters.province,
    setDistrict: setters.district,
    setSubdistrict: setters.subdistrict,
    setPostalCode: setters.postalCode,
    selectOption: (choice) => change(() => controller.selectOption(choice)),
    reset: () => change(controller.reset),
    getSelectProps(field) {
      const key = valueFields[field];
      const lists = state.options;
      const disabled = {
        province: false,
        district: !lists.districts.length,
        subdistrict: !lists.subdistricts.length,
        postalCode: !lists.postalCodes.length,
      };
      const invalid =
        field === 'postalCode'
          ? state.invalidPostalCode
          : state.resolution.status === 'unmatched' && state.resolution.field === key;

      return {
        value: state.value[key],
        disabled: disabled[field],
        'aria-invalid': invalid || undefined,
        onChange: (event) => setters[field](event.currentTarget.value),
      };
    },
    getPostalInputProps: () => ({
      value: state.value.postalCode,
      inputMode: 'numeric',
      maxLength: 5,
      'aria-invalid': state.invalidPostalCode || undefined,
      onChange: (event) => setters.postalCode(event.currentTarget.value),
    }),
  };
}

/**
 * Searches Thai addresses and manages focus within an editable combobox.
 *
 * @param options - Search settings, initial query and selection callback.
 * @returns The query, suggestions and accessible input, listbox and option bindings.
 * @example
 * const search = useAddressAutocomplete({ locale: 'en' });
 * return <input {...search.getInputProps()} />;
 */
export function useAddressAutocomplete(
  options?: UseAddressAutocompleteOptions,
): UseAddressAutocompleteReturn {
  const { defaultQuery = '', locale, limit, scope, delimiter, onSelect } = options ?? {};
  const [query, updateQuery] = useState(defaultQuery);
  const [open, updateOpen] = useState(false);
  const [index, setActiveIndex] = useState(-1);
  const id = useId();
  const inputId = `${id}-input`;
  const listboxId = `${id}-listbox`;
  const getOptionId = (position: number) => `${id}-option-${position}`;
  const results = useMemo(
    () => searchAddresses(query, { locale, limit, scope, delimiter }),
    [query, locale, limit, scope, delimiter],
  );
  const isOpen = open && results.length > 0;
  const activeIndex = isOpen && results[index] ? index : -1;

  function setIsOpen(next: boolean) {
    updateOpen(next);
    if (!next) setActiveIndex(-1);
  }

  function setQuery(next: string) {
    updateQuery(next);
    setActiveIndex(-1);
    setIsOpen(true);
  }

  function selectIndex(position: number) {
    const option = results[position];
    if (!option) return;

    updateQuery(option.label);
    setIsOpen(false);
    onSelect?.(option);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const last = results.length - 1;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (last < 0) return;

        const up = activeIndex <= 0 ? last : activeIndex - 1;
        setActiveIndex(event.key === 'ArrowDown' ? (activeIndex + 1) % results.length : up);
        setIsOpen(true);
        break;
      }
      case 'Home':
      case 'End':
        if (!isOpen) return;

        setActiveIndex(event.key === 'Home' ? 0 : last);
        break;
      case 'Enter':
        if (activeIndex < 0) return;

        selectIndex(activeIndex);
        break;
      case 'Escape':
        if (!isOpen) return;

        setIsOpen(false);
        break;
      case 'Tab':
        setIsOpen(false);
        return;
      default:
        return;
    }

    event.preventDefault();
  }

  return {
    query,
    setQuery,
    options: results,
    isOpen,
    setIsOpen,
    activeIndex,
    setActiveIndex,
    selectIndex,
    inputId,
    listboxId,
    getOptionId,
    getInputProps: () => ({
      id: inputId,
      role: 'combobox',
      type: 'text',
      autoComplete: 'off',
      value: query,
      'aria-autocomplete': 'list',
      'aria-expanded': isOpen,
      'aria-controls': listboxId,
      'aria-activedescendant': activeIndex >= 0 ? getOptionId(activeIndex) : undefined,
      onChange: (event) => setQuery(event.currentTarget.value),
      onFocus: () => setIsOpen(true),
      onBlur: () => setIsOpen(false),
      onKeyDown: handleKeyDown,
    }),
    getListboxProps: () => ({ id: listboxId, role: 'listbox', hidden: !isOpen }),
    getOptionProps: (position) => ({
      id: getOptionId(position),
      role: 'option',
      'aria-selected': position === activeIndex,
      onMouseEnter: () => setActiveIndex(position),
      onMouseDown: (event) => event.preventDefault(),
      onClick: () => selectIndex(position),
    }),
  };
}

/**
 * Renders an unstyled address input with keyboard and pointer selection.
 *
 * @param props - Input attributes, search settings and optional suggestion renderer.
 * @returns A combobox and its linked listbox.
 * @example
 * <AddressAutocomplete id="address" placeholder="ค้นหาที่อยู่" />
 */
export function AddressAutocomplete(props: Readonly<AddressAutocompleteProps>): ReactElement {
  const search = useAddressAutocomplete(props);
  const label = props.locale === 'en' ? 'Search addresses' : 'ค้นหาที่อยู่';

  return (
    <div className={props.className}>
      <input
        {...search.getInputProps()}
        id={props.id ?? search.inputId}
        name={props.name}
        aria-label={props.id ? undefined : label}
        placeholder={props.placeholder}
        disabled={props.disabled}
        className={props.inputClassName}
      />
      <ul {...search.getListboxProps()} aria-label={label} className={props.listboxClassName}>
        {search.options.map((option, index) => {
          const isActive = index === search.activeIndex;

          return (
            <li
              key={option.key}
              {...search.getOptionProps(index)}
              className={props.optionClassName}
              data-active={isActive || undefined}
            >
              {props.renderOption ? props.renderOption(option, isActive) : option.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
