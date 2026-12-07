import type {
  AddressController,
  AddressField,
  AddressLocale,
  AddressOption,
  AddressState,
  AddressValue,
} from './types';
import { searchAddresses } from './utils/autocomplete';
import { createAddressController } from './utils/controller';

const BaseElement: typeof HTMLElement =
  typeof HTMLElement === 'undefined'
    ? (function BaseElement() {} as unknown as typeof HTMLElement)
    : HTMLElement;

const PROVINCE_SELECTOR =
  '[data-field="province"], select[name="province"], select[name="province_code"], select[name="provinceCode"]';
const DISTRICT_SELECTOR =
  '[data-field="district"], select[name="district"], select[name="district_code"], select[name="districtCode"]';
const SUBDISTRICT_SELECTOR =
  '[data-field="subdistrict"], select[name="subdistrict"], select[name="subdistrict_code"], select[name="subdistrictCode"]';
const POSTAL_SELECTOR =
  '[data-field="postalCode"], [data-field="postal-code"], [name="postalCode"], [name="postal_code"]';

let nextElementId = 0;

function createUniqueId(prefix: string): string {
  nextElementId += 1;

  return `${prefix}-${nextElementId}`;
}

function parseLocale(raw: string | null): AddressLocale {
  return raw === 'en' ? 'en' : 'th';
}

function parseScope(raw: string | null): AddressField | undefined {
  if (raw === 'province' || raw === 'district' || raw === 'subdistrict' || raw === 'postalCode') {
    return raw;
  }

  return undefined;
}

function parseLimit(raw: string | null): number {
  if (!raw) {
    return 10;
  }

  const parsed = Number.parseInt(raw, 10);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
}

function parseBooleanAttribute(raw: string | null, fallback: boolean): boolean {
  if (raw === null) {
    return fallback;
  }

  return raw !== 'false' && raw !== '0';
}

function formatPlaceholder(label: string, locale: AddressLocale): string {
  return locale === 'en' ? `Select ${label}` : `เลือก${label}`;
}

function syncSelectOptions(
  select: HTMLSelectElement,
  items: ReadonlyArray<{ code: string; name_th: string; name_en: string }>,
  selectedValue: string,
  placeholder: string,
  locale: AddressLocale,
  disabled: boolean,
): void {
  const fragment = document.createDocumentFragment();
  const emptyOption = document.createElement('option');

  emptyOption.value = '';
  emptyOption.textContent = placeholder;
  fragment.append(emptyOption);

  if (selectedValue && !items.some((item) => item.code === selectedValue)) {
    const savedOption = document.createElement('option');

    savedOption.value = selectedValue;
    savedOption.textContent = selectedValue;
    fragment.append(savedOption);
  }

  for (const item of items) {
    const option = document.createElement('option');

    option.value = item.code;
    option.textContent = locale === 'en' ? item.name_en : item.name_th;
    fragment.append(option);
  }

  select.replaceChildren(fragment);
  select.value = selectedValue;
  select.disabled = disabled && !selectedValue;
}

function syncPostalSelectOptions(
  select: HTMLSelectElement,
  postalCodes: readonly string[],
  selectedValue: string,
  placeholder: string,
): void {
  const fragment = document.createDocumentFragment();
  const emptyOption = document.createElement('option');

  emptyOption.value = '';
  emptyOption.textContent = placeholder;
  fragment.append(emptyOption);

  for (const code of postalCodes) {
    const option = document.createElement('option');

    option.value = code;
    option.textContent = code;
    fragment.append(option);
  }

  select.replaceChildren(fragment);
  select.value = selectedValue;
}

function preventOptionBlur(event: Event): void {
  const target = event.target;

  if (target instanceof HTMLElement && target.closest('[role="option"]')) {
    event.preventDefault();
  }
}

/**
 * Light-DOM custom element (`<geothai-address>`) for cascading and postal-first Thai address forms.
 *
 * Enhances existing child form controls or renders accessible default controls without Shadow DOM,
 * so native `<form>` submission (`FormData`), external CSS, and SSR markup work directly.
 */
export class GeoThaiAddressElement extends BaseElement {
  static get observedAttributes(): string[] {
    return [
      'locale',
      'province',
      'district',
      'subdistrict',
      'postal-code',
      'auto-select-multi-postal',
    ];
  }

  #controller: AddressController;
  #unsubscribe: (() => void) | undefined;
  #provinceSelect: HTMLSelectElement | null = null;
  #districtSelect: HTMLSelectElement | null = null;
  #subdistrictSelect: HTMLSelectElement | null = null;
  #postalControl: HTMLInputElement | HTMLSelectElement | null = null;
  #labels: Partial<Record<AddressField, HTMLElement>> = {};
  #defaultNodes: HTMLElement[] = [];
  #observer: MutationObserver | undefined;
  #cleanups: Array<() => void> = [];
  #connected = false;
  #initialized = false;

  constructor() {
    super();
    this.#controller = createAddressController();
  }

  /**
   * Underlying headless address controller instance.
   *
   * @returns The active address controller.
   */
  get controller(): AddressController {
    return this.#controller;
  }

  /**
   * Current four-field address value.
   *
   * @returns The current province, district, subdistrict, and postal codes.
   */
  get value(): AddressValue {
    return this.#controller.getState().value;
  }

  set value(next: AddressValue) {
    this.#controller.setValue(next);
  }

  connectedCallback(): void {
    this.#connected = true;
    this.#syncInitialController();
    this.#bindControls();
    this.#attachListeners();
    this.#observeProgressiveChildren();
    this.#unsubscribe = this.#controller.subscribe(() => {
      this.#render();
    });
    this.#render();
  }

  disconnectedCallback(): void {
    this.#connected = false;
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.#observer?.disconnect();
    this.#observer = undefined;

    for (const cleanup of this.#cleanups) {
      cleanup();
    }

    this.#cleanups = [];
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue) {
      return;
    }

    switch (name) {
      case 'locale': {
        this.#controller.setLocale(parseLocale(newValue));
        break;
      }

      case 'province': {
        this.#controller.setProvince(newValue ?? '');
        break;
      }

      case 'district': {
        this.#controller.setDistrict(newValue ?? '');
        break;
      }

      case 'subdistrict': {
        this.#controller.setSubdistrict(newValue ?? '');
        break;
      }

      case 'postal-code': {
        this.#controller.setPostalCode(newValue ?? '');
        break;
      }

      case 'auto-select-multi-postal': {
        if (this.#connected) {
          this.#rebuildController();
        }
        break;
      }

      default: {
        break;
      }
    }
  }

  #syncInitialController(): void {
    if (this.#initialized) {
      return;
    }

    this.#initialized = true;

    const autoSelectMultiPostal = parseBooleanAttribute(
      this.getAttribute('auto-select-multi-postal'),
      true,
    );
    const locale = parseLocale(this.getAttribute('locale'));
    const current = this.#controller.getState().value;
    const provinceCode = this.getAttribute('province') ?? current.provinceCode;
    const districtCode = this.getAttribute('district') ?? current.districtCode;
    const subdistrictCode = this.getAttribute('subdistrict') ?? current.subdistrictCode;
    const postalAttr = this.getAttribute('postal-code');

    const defaultValue: Partial<AddressValue> = {
      provinceCode,
      districtCode,
      subdistrictCode,
    };

    if (postalAttr !== null) {
      defaultValue.postalCode = postalAttr;
    } else if (current.postalCode) {
      defaultValue.postalCode = current.postalCode;
    }

    if (!autoSelectMultiPostal) {
      this.#controller = createAddressController({
        locale,
        defaultValue,
        autoSelectMultiPostal,
      });

      return;
    }

    this.#controller.setLocale(locale);

    if (
      provinceCode !== current.provinceCode ||
      districtCode !== current.districtCode ||
      subdistrictCode !== current.subdistrictCode ||
      (postalAttr !== null && postalAttr !== current.postalCode)
    ) {
      this.#controller.setValue(defaultValue);
    }
  }

  #rebuildController(): void {
    const state = this.#controller.getState();
    const autoSelectMultiPostal = parseBooleanAttribute(
      this.getAttribute('auto-select-multi-postal'),
      true,
    );

    this.#unsubscribe?.();
    this.#controller = createAddressController({
      locale: state.locale,
      defaultValue: state.value,
      autoSelectMultiPostal,
    });
    this.#unsubscribe = this.#controller.subscribe(() => {
      this.#render();
    });
    this.#render();
  }

  #queryExternalControl(selector: string): HTMLElement | null {
    const matches = this.querySelectorAll<HTMLElement>(selector);

    for (const element of matches) {
      if (!this.#isDefaultNode(element)) {
        return element;
      }
    }

    return null;
  }

  #isDefaultNode(node: Node): boolean {
    for (const root of this.#defaultNodes) {
      if (root === node || root.contains(node)) {
        return true;
      }
    }

    return false;
  }

  #clearDefaultNodes(): void {
    for (const node of this.#defaultNodes) {
      node.remove();
    }

    this.#defaultNodes = [];
  }

  #observeProgressiveChildren(): void {
    if (this.#defaultNodes.length === 0 || typeof MutationObserver === 'undefined') {
      return;
    }

    this.#observer?.disconnect();
    this.#observer = new MutationObserver(() => {
      this.#rebindIfExternalControlsExist();
    });
    this.#observer.observe(this, { childList: true, subtree: true });
  }

  #rebindIfExternalControlsExist(render = true): boolean {
    if (this.#defaultNodes.length === 0) {
      return false;
    }

    const province = this.#queryExternalControl(PROVINCE_SELECTOR);
    const district = this.#queryExternalControl(DISTRICT_SELECTOR);
    const subdistrict = this.#queryExternalControl(SUBDISTRICT_SELECTOR);
    const postal = this.#queryExternalControl(POSTAL_SELECTOR);

    if (!province && !district && !subdistrict && !postal) {
      return false;
    }

    this.#clearDefaultNodes();
    this.#observer?.disconnect();
    this.#observer = undefined;
    this.#bindControls();

    if (render) {
      this.#render();
    }

    return true;
  }

  #bindControls(): void {
    this.#provinceSelect = this.#queryExternalControl(
      PROVINCE_SELECTOR,
    ) as HTMLSelectElement | null;
    this.#districtSelect = this.#queryExternalControl(
      DISTRICT_SELECTOR,
    ) as HTMLSelectElement | null;
    this.#subdistrictSelect = this.#queryExternalControl(
      SUBDISTRICT_SELECTOR,
    ) as HTMLSelectElement | null;
    this.#postalControl = this.#queryExternalControl(POSTAL_SELECTOR) as
      | HTMLInputElement
      | HTMLSelectElement
      | null;

    if (
      !this.#provinceSelect &&
      !this.#districtSelect &&
      !this.#subdistrictSelect &&
      !this.#postalControl
    ) {
      this.#renderDefaultControls();
    }

    this.#labels = {
      province: this.querySelector<HTMLElement>('[data-label="province"]') ?? undefined,
      district: this.querySelector<HTMLElement>('[data-label="district"]') ?? undefined,
      subdistrict: this.querySelector<HTMLElement>('[data-label="subdistrict"]') ?? undefined,
      postalCode:
        this.querySelector<HTMLElement>('[data-label="postalCode"], [data-label="postal-code"]') ??
        undefined,
    };
  }

  #renderDefaultControls(): void {
    const uid = createUniqueId('geothai-addr');
    const fragment = document.createDocumentFragment();
    const createdNodes: HTMLElement[] = [];
    const selectFields: Array<{
      field: 'province' | 'district' | 'subdistrict';
      name: string;
    }> = [
      { field: 'province', name: 'province_code' },
      { field: 'district', name: 'district_code' },
      { field: 'subdistrict', name: 'subdistrict_code' },
    ];

    for (const item of selectFields) {
      const wrapper = document.createElement('div');
      const label = document.createElement('label');
      const select = document.createElement('select');
      const controlId = `${uid}-${item.field}`;

      label.htmlFor = controlId;
      label.setAttribute('data-label', item.field);

      select.id = controlId;
      select.name = item.name;
      select.setAttribute('data-field', item.field);

      wrapper.append(label, select);
      fragment.append(wrapper);
      createdNodes.push(wrapper);

      if (item.field === 'province') {
        this.#provinceSelect = select;
      } else if (item.field === 'district') {
        this.#districtSelect = select;
      } else {
        this.#subdistrictSelect = select;
      }
    }

    const postalWrapper = document.createElement('div');
    const postalLabel = document.createElement('label');
    const postalInput = document.createElement('input');
    const postalId = `${uid}-postal-code`;

    postalLabel.htmlFor = postalId;
    postalLabel.setAttribute('data-label', 'postalCode');

    postalInput.id = postalId;
    postalInput.type = 'text';
    postalInput.name = 'postal_code';
    postalInput.inputMode = 'numeric';
    postalInput.maxLength = 5;
    postalInput.setAttribute('data-field', 'postalCode');

    postalWrapper.append(postalLabel, postalInput);
    fragment.append(postalWrapper);
    createdNodes.push(postalWrapper);
    this.#postalControl = postalInput;
    this.#defaultNodes = createdNodes;

    this.append(fragment);
  }

  #addListener(
    target: EventTarget,
    type: string,
    handler: EventListenerOrEventListenerObject,
  ): void {
    target.addEventListener(type, handler);
    this.#cleanups.push(() => {
      target.removeEventListener(type, handler);
    });
  }

  #applyUserAction(action: () => void): void {
    const before = this.#controller.getState();

    action();

    const after = this.#controller.getState();

    if (after !== before) {
      this.dispatchEvent(
        new CustomEvent<AddressState>('addresschange', {
          bubbles: true,
          detail: after,
        }),
      );
    }
  }

  #attachListeners(): void {
    this.#addListener(this, 'change', (event: Event) => {
      this.#rebindIfExternalControlsExist(false);

      const target = event.target;

      if (target === this.#provinceSelect && this.#provinceSelect) {
        const value = this.#provinceSelect.value;

        this.#applyUserAction(() => {
          this.#controller.setProvince(value);
        });
      } else if (target === this.#districtSelect && this.#districtSelect) {
        const value = this.#districtSelect.value;

        this.#applyUserAction(() => {
          this.#controller.setDistrict(value);
        });
      } else if (target === this.#subdistrictSelect && this.#subdistrictSelect) {
        const value = this.#subdistrictSelect.value;

        this.#applyUserAction(() => {
          this.#controller.setSubdistrict(value);
        });
      } else if (this.#postalControl?.tagName === 'SELECT' && target === this.#postalControl) {
        const value = this.#postalControl.value;

        this.#applyUserAction(() => {
          this.#controller.setPostalCode(value);
        });
      }
    });

    this.#addListener(this, 'input', (event: Event) => {
      this.#rebindIfExternalControlsExist(false);

      const target = event.target;

      if (
        this.#postalControl &&
        this.#postalControl.tagName !== 'SELECT' &&
        target === this.#postalControl
      ) {
        const value = this.#postalControl.value;

        this.#applyUserAction(() => {
          this.#controller.setPostalCode(value);
        });
      }
    });

    this.#addListener(this, 'addressselect', (event: Event) => {
      this.#rebindIfExternalControlsExist(false);

      const detail = (event as CustomEvent<AddressOption | undefined>).detail;

      if (!detail) {
        return;
      }

      this.#applyUserAction(() => {
        this.#controller.selectOption(detail);
      });
    });
  }

  #render(): void {
    const state = this.#controller.getState();

    if (this.#labels.province) {
      this.#labels.province.textContent = state.labels.province;
    }

    if (this.#labels.district) {
      this.#labels.district.textContent = state.labels.district;
    }

    if (this.#labels.subdistrict) {
      this.#labels.subdistrict.textContent = state.labels.subdistrict;
    }

    if (this.#labels.postalCode) {
      this.#labels.postalCode.textContent = state.labels.postalCode;
    }

    if (this.#provinceSelect) {
      syncSelectOptions(
        this.#provinceSelect,
        state.options.provinces,
        state.value.provinceCode,
        formatPlaceholder(state.labels.province, state.locale),
        state.locale,
        false,
      );
    }

    if (this.#districtSelect) {
      const districtDisabled =
        !state.value.provinceCode && !state.postalFilter && state.options.districts.length === 0;

      syncSelectOptions(
        this.#districtSelect,
        state.options.districts,
        state.value.districtCode,
        formatPlaceholder(state.labels.district, state.locale),
        state.locale,
        districtDisabled,
      );
    }

    if (this.#subdistrictSelect) {
      const subdistrictDisabled =
        !state.value.districtCode && !state.postalFilter && state.options.subdistricts.length === 0;

      syncSelectOptions(
        this.#subdistrictSelect,
        state.options.subdistricts,
        state.value.subdistrictCode,
        formatPlaceholder(state.labels.subdistrict, state.locale),
        state.locale,
        subdistrictDisabled,
      );
    }

    if (this.#postalControl) {
      if (this.#postalControl.tagName === 'SELECT') {
        syncPostalSelectOptions(
          this.#postalControl as HTMLSelectElement,
          state.options.postalCodes,
          state.value.postalCode,
          formatPlaceholder(state.labels.postalCode, state.locale),
        );
      } else if (this.#postalControl.value !== state.value.postalCode) {
        this.#postalControl.value = state.value.postalCode;
      }

      if (state.invalidPostalCode) {
        this.#postalControl.setAttribute('aria-invalid', 'true');
      } else {
        this.#postalControl.removeAttribute('aria-invalid');
      }
    }
  }
}

/**
 * Light-DOM WAI-ARIA 1.2 combobox custom element (`<geothai-autocomplete>`) for searching Thai addresses.
 *
 * Dispatches a bubbling `addressselect` `CustomEvent<AddressOption>` when the user picks an option,
 * allowing seamless nesting inside `<geothai-address>`.
 */
export class GeoThaiAutocompleteElement extends BaseElement {
  static get observedAttributes(): string[] {
    return ['locale', 'limit', 'placeholder', 'scope', 'name'];
  }

  #input: HTMLInputElement | null = null;
  #listbox: HTMLUListElement | null = null;
  #status: HTMLDivElement | null = null;
  #options: AddressOption[] = [];
  #activeIndex = -1;
  #open = false;
  #cleanups: Array<() => void> = [];
  #connected = false;
  #uid = createUniqueId('geothai-ac');

  connectedCallback(): void {
    this.#connected = true;
    this.#bindElements();
    this.#attachListeners();
    this.#renderListbox();
  }

  disconnectedCallback(): void {
    this.#connected = false;

    for (const cleanup of this.#cleanups) {
      cleanup();
    }

    this.#cleanups = [];
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue || !this.#connected) {
      return;
    }

    if (name === 'placeholder' && this.#input) {
      if (newValue === null) {
        this.#input.removeAttribute('placeholder');
      } else {
        this.#input.placeholder = newValue;
      }

      return;
    }

    if (name === 'name' && this.#input) {
      if (newValue === null) {
        this.#input.removeAttribute('name');
      } else {
        this.#input.name = newValue;
      }

      return;
    }

    if (
      (name === 'locale' || name === 'limit' || name === 'scope') &&
      this.#input &&
      this.#input.value.trim().length > 0
    ) {
      this.#search(this.#input.value);
    }
  }

  #bindElements(): void {
    let input = this.querySelector<HTMLInputElement>('input');

    if (!input) {
      input = document.createElement('input');
      input.type = 'text';
      input.autocomplete = 'off';
      this.append(input);
    }

    const placeholder = this.getAttribute('placeholder');

    if (placeholder !== null) {
      input.placeholder = placeholder;
    }

    const nameAttr = this.getAttribute('name');

    if (nameAttr !== null && !input.name) {
      input.name = nameAttr;
    }

    let listbox = this.querySelector<HTMLUListElement>('[role="listbox"]');

    if (!listbox) {
      listbox = document.createElement('ul');
      listbox.setAttribute('role', 'listbox');
      listbox.hidden = true;
      this.append(listbox);
    }

    if (!listbox.id) {
      listbox.id = `${this.#uid}-listbox`;
    }

    let status = this.querySelector<HTMLDivElement>('[role="status"]');

    if (!status) {
      status = document.createElement('div');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.hidden = true;
      this.append(status);
    }

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', listbox.id);

    this.#input = input;
    this.#listbox = listbox;
    this.#status = status;
  }

  #addListener(
    target: EventTarget,
    type: string,
    handler: EventListenerOrEventListenerObject,
  ): void {
    target.addEventListener(type, handler);
    this.#cleanups.push(() => {
      target.removeEventListener(type, handler);
    });
  }

  #attachListeners(): void {
    if (this.#input) {
      const input = this.#input;

      this.#addListener(input, 'input', () => {
        this.#search(input.value);
      });

      this.#addListener(input, 'keydown', (event: Event) => {
        this.#handleKeydown(event as KeyboardEvent);
      });

      this.#addListener(input, 'blur', () => {
        this.#close();
      });
    }

    if (this.#listbox) {
      const listbox = this.#listbox;

      this.#addListener(listbox, 'pointerdown', preventOptionBlur);
      this.#addListener(listbox, 'mousedown', preventOptionBlur);
      this.#addListener(listbox, 'click', (event: Event) => {
        const target = event.target;

        if (!(target instanceof HTMLElement)) {
          return;
        }

        const optionElement = target.closest<HTMLElement>('[role="option"]');

        if (!optionElement) {
          return;
        }

        const index = Number.parseInt(optionElement.dataset['index'] ?? '', 10);
        const option = this.#options[index];

        if (option) {
          this.#selectOption(option);
        }
      });
    }
  }

  #search(query: string): void {
    this.#options = searchAddresses(query, {
      locale: parseLocale(this.getAttribute('locale')),
      limit: parseLimit(this.getAttribute('limit')),
      scope: parseScope(this.getAttribute('scope')),
    });
    this.#activeIndex = -1;
    this.#open = this.#options.length > 0;
    this.#renderListbox();
  }

  #handleKeydown(event: KeyboardEvent): void {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const count = this.#options.length;

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();

        if (count === 0) {
          return;
        }

        const wasOpen = this.#open;

        this.#open = true;
        this.#activeIndex = (this.#activeIndex + 1) % count;

        if (wasOpen) {
          this.#syncActiveOption();
        } else {
          this.#renderListbox();
        }
        break;
      }

      case 'ArrowUp': {
        event.preventDefault();

        if (count === 0) {
          return;
        }

        const wasOpen = this.#open;

        if (!this.#open) {
          this.#open = true;
          this.#activeIndex = count - 1;
        } else {
          this.#activeIndex = this.#activeIndex <= 0 ? count - 1 : this.#activeIndex - 1;
        }

        if (wasOpen) {
          this.#syncActiveOption();
        } else {
          this.#renderListbox();
        }
        break;
      }

      case 'Home': {
        if (!this.#open || count === 0) {
          return;
        }

        event.preventDefault();
        this.#activeIndex = 0;
        this.#syncActiveOption();
        break;
      }

      case 'End': {
        if (!this.#open || count === 0) {
          return;
        }

        event.preventDefault();
        this.#activeIndex = count - 1;
        this.#syncActiveOption();
        break;
      }

      case 'Enter': {
        if (!this.#open) {
          return;
        }

        const option = this.#options[this.#activeIndex];

        if (!option) {
          return;
        }

        event.preventDefault();
        this.#selectOption(option);
        break;
      }

      case 'Escape': {
        if (!this.#open) {
          return;
        }

        event.preventDefault();
        this.#close();
        break;
      }

      case 'Tab': {
        if (this.#open) {
          this.#close();
        }
        break;
      }

      default: {
        break;
      }
    }
  }

  #selectOption(option: AddressOption): void {
    if (this.#input) {
      this.#input.value = option.label;
    }

    this.#close();
    this.dispatchEvent(
      new CustomEvent<AddressOption>('addressselect', {
        bubbles: true,
        detail: option,
      }),
    );
  }

  #close(): void {
    this.#open = false;
    this.#activeIndex = -1;
    this.#renderListbox();
  }

  #syncActiveOption(): void {
    if (!this.#input || !this.#listbox) {
      return;
    }

    const items = this.#listbox.querySelectorAll<HTMLElement>('[role="option"]');

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];

      if (item) {
        item.setAttribute('aria-selected', index === this.#activeIndex ? 'true' : 'false');
      }
    }

    if (this.#activeIndex >= 0 && this.#activeIndex < this.#options.length) {
      this.#input.setAttribute('aria-activedescendant', `${this.#uid}-option-${this.#activeIndex}`);
    } else {
      this.#input.removeAttribute('aria-activedescendant');
    }
  }

  #renderListbox(): void {
    if (!this.#input || !this.#listbox) {
      return;
    }

    this.#input.setAttribute('aria-expanded', this.#open ? 'true' : 'false');
    this.#listbox.hidden = !this.#open;

    if (!this.#open) {
      this.#input.removeAttribute('aria-activedescendant');
      this.#listbox.replaceChildren();

      if (this.#status) {
        this.#status.textContent = '';
      }

      return;
    }

    const fragment = document.createDocumentFragment();

    for (let index = 0; index < this.#options.length; index += 1) {
      const option = this.#options[index];

      if (!option) {
        continue;
      }

      const item = document.createElement('li');
      const optionId = `${this.#uid}-option-${index}`;
      const isActive = index === this.#activeIndex;

      item.id = optionId;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', isActive ? 'true' : 'false');
      item.dataset['index'] = String(index);
      item.dataset['key'] = option.key;
      item.textContent = option.label;
      fragment.append(item);
    }

    this.#listbox.replaceChildren(fragment);

    if (this.#activeIndex >= 0 && this.#activeIndex < this.#options.length) {
      this.#input.setAttribute('aria-activedescendant', `${this.#uid}-option-${this.#activeIndex}`);
    } else {
      this.#input.removeAttribute('aria-activedescendant');
    }

    if (this.#status) {
      const locale = parseLocale(this.getAttribute('locale'));

      this.#status.textContent =
        locale === 'en' ? `${this.#options.length} results` : `พบ ${this.#options.length} รายการ`;
    }
  }
}

/**
 * Registers `<geothai-address>` and `<geothai-autocomplete>` custom elements when running in a browser.
 *
 * @example
 * defineAddressElements();
 */
export function defineAddressElements(): void {
  if (typeof customElements === 'undefined') {
    return;
  }

  if (!customElements.get('geothai-address')) {
    customElements.define('geothai-address', GeoThaiAddressElement);
  }

  if (!customElements.get('geothai-autocomplete')) {
    customElements.define('geothai-autocomplete', GeoThaiAutocompleteElement);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'geothai-address': GeoThaiAddressElement;
    'geothai-autocomplete': GeoThaiAutocompleteElement;
  }
}

defineAddressElements();
