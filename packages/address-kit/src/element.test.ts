import { afterEach, describe, expect, test } from 'bun:test';

import { registerTestDom } from '../test/dom';
import type { AddressOption, AddressState } from './types';

registerTestDom();

const { defineAddressElements, GeoThaiAddressElement, GeoThaiAutocompleteElement } =
  await import('./element');

afterEach(() => {
  document.body.innerHTML = '';
});

describe('GeoThaiAddressElement', () => {
  test('registers custom elements on import and via defineAddressElements', () => {
    defineAddressElements();

    expect(customElements.get('geothai-address')).toBe(GeoThaiAddressElement);
    expect(customElements.get('geothai-autocomplete')).toBe(GeoThaiAutocompleteElement);
  });

  test('renders default controls, populates 77 provinces, cascades Bangkok with เขต/แขวง labels, and submits FormData', () => {
    const form = document.createElement('form');
    const element = document.createElement('geothai-address');

    element.setAttribute('locale', 'th');
    form.append(element);
    document.body.append(form);

    const provinceSelect = element.querySelector<HTMLSelectElement>('select[name="province_code"]');
    const districtSelect = element.querySelector<HTMLSelectElement>('select[name="district_code"]');
    const subdistrictSelect = element.querySelector<HTMLSelectElement>(
      'select[name="subdistrict_code"]',
    );
    const postalInput = element.querySelector<HTMLInputElement>('input[name="postal_code"]');
    const districtLabel = element.querySelector<HTMLElement>('[data-label="district"]');
    const subdistrictLabel = element.querySelector<HTMLElement>('[data-label="subdistrict"]');

    expect(provinceSelect).not.toBeNull();
    expect(districtSelect).not.toBeNull();
    expect(subdistrictSelect).not.toBeNull();
    expect(postalInput).not.toBeNull();
    expect(provinceSelect?.options.length).toBe(78);
    expect(districtSelect?.disabled).toBe(true);
    expect(subdistrictSelect?.disabled).toBe(true);

    const changes: AddressState[] = [];

    element.addEventListener('addresschange', (event: Event) => {
      changes.push((event as CustomEvent<AddressState>).detail);
    });

    if (provinceSelect) {
      provinceSelect.value = '10';
      provinceSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }

    expect(districtLabel?.textContent).toBe('เขต');
    expect(subdistrictLabel?.textContent).toBe('แขวง');
    expect(districtSelect?.disabled).toBe(false);

    if (districtSelect) {
      districtSelect.value = '1002';
      districtSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }

    expect(subdistrictSelect?.disabled).toBe(false);

    if (subdistrictSelect) {
      subdistrictSelect.value = '100203';
      subdistrictSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }

    expect(element.value).toEqual({
      provinceCode: '10',
      districtCode: '1002',
      subdistrictCode: '100203',
      postalCode: '10300',
    });
    expect(postalInput?.value).toBe('10300');
    expect(changes.length).toBe(3);

    const data = new FormData(form);

    expect(data.get('province_code')).toBe('10');
    expect(data.get('district_code')).toBe('1002');
    expect(data.get('subdistrict_code')).toBe('100203');
    expect(data.get('postal_code')).toBe('10300');
  });

  test('progressively enhances existing controls without wiping classes and supports postal-first autofill', () => {
    document.body.innerHTML = `
      <geothai-address locale="th">
        <select name="province" class="custom-province"></select>
        <select name="district" class="custom-district"></select>
        <select name="subdistrict" class="custom-subdistrict"></select>
        <input name="postalCode" class="custom-postal" type="text" />
      </geothai-address>
    `;

    const element = document.querySelector('geothai-address');
    const provinceSelect = element?.querySelector<HTMLSelectElement>('select[name="province"]');
    const districtSelect = element?.querySelector<HTMLSelectElement>('select[name="district"]');
    const postalInput = element?.querySelector<HTMLInputElement>('input[name="postalCode"]');

    expect(provinceSelect?.className).toBe('custom-province');
    expect(districtSelect?.className).toBe('custom-district');
    expect(postalInput?.className).toBe('custom-postal');

    if (postalInput) {
      postalInput.value = '84280';
      postalInput.dispatchEvent(new Event('input', { bubbles: true }));
    }

    expect(element?.value.provinceCode).toBe('84');
    expect(element?.value.districtCode).toBe('8405');
    expect(provinceSelect?.value).toBe('84');
    expect(districtSelect?.value).toBe('8405');
    expect(postalInput?.getAttribute('aria-invalid')).toBeNull();

    if (postalInput) {
      postalInput.value = '99999';
      postalInput.dispatchEvent(new Event('input', { bubbles: true }));
    }

    expect(postalInput?.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('GeoThaiAutocompleteElement', () => {
  test('searches, navigates with ArrowDown, selects with Enter, and fills enclosing geothai-address', () => {
    document.body.innerHTML = `
      <geothai-address locale="th">
        <geothai-autocomplete locale="th" placeholder="ค้นหาที่อยู่"></geothai-autocomplete>
      </geothai-address>
    `;

    const addressEl = document.querySelector('geothai-address');
    const autocompleteEl = document.querySelector('geothai-autocomplete');
    const input = autocompleteEl?.querySelector<HTMLInputElement>('input');
    const listbox = autocompleteEl?.querySelector<HTMLUListElement>('[role="listbox"]');

    expect(input?.getAttribute('role')).toBe('combobox');
    expect(input?.getAttribute('aria-autocomplete')).toBe('list');
    expect(input?.getAttribute('aria-expanded')).toBe('false');
    expect(input?.getAttribute('aria-controls')).toBe(listbox?.id ?? null);

    const selected: AddressOption[] = [];

    autocompleteEl?.addEventListener('addressselect', (event: Event) => {
      selected.push((event as CustomEvent<AddressOption>).detail);
    });

    if (input) {
      input.value = 'สวนจิตรลดา';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    expect(input?.getAttribute('aria-expanded')).toBe('true');
    expect(listbox?.hidden).toBe(false);
    expect(listbox?.querySelectorAll('[role="option"]').length).toBeGreaterThan(0);

    const downEvent = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });

    input?.dispatchEvent(downEvent);
    expect(downEvent.defaultPrevented).toBe(true);

    const options = listbox?.querySelectorAll<HTMLElement>('[role="option"]');
    const firstOption = options?.[0];
    const secondOption = options?.[1];

    expect(input?.getAttribute('aria-activedescendant')).toBe(firstOption?.id ?? null);
    expect(firstOption?.getAttribute('aria-selected')).toBe('true');

    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    expect(input?.getAttribute('aria-activedescendant')).toBe(secondOption?.id ?? null);
    expect(secondOption?.getAttribute('aria-selected')).toBe('true');

    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });

    input?.dispatchEvent(enterEvent);
    expect(enterEvent.defaultPrevented).toBe(true);
    expect(input?.getAttribute('aria-expanded')).toBe('false');
    expect(selected.length).toBe(1);
    expect(selected[0]?.subdistrict.code).toBe('100203');
    expect(selected[0]?.postalCode).toBe('10303');

    expect(addressEl?.value).toEqual({
      provinceCode: '10',
      districtCode: '1002',
      subdistrictCode: '100203',
      postalCode: '10303',
    });
  });

  test('closes listbox on Escape', () => {
    const autocompleteEl = document.createElement('geothai-autocomplete');

    document.body.append(autocompleteEl);

    const input = autocompleteEl.querySelector<HTMLInputElement>('input');
    const listbox = autocompleteEl.querySelector<HTMLUListElement>('[role="listbox"]');

    if (input) {
      input.value = 'สวนจิตรลดา';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    expect(input?.getAttribute('aria-expanded')).toBe('true');
    expect(listbox?.hidden).toBe(false);

    const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });

    input?.dispatchEvent(escapeEvent);

    expect(escapeEvent.defaultPrevented).toBe(true);
    expect(input?.getAttribute('aria-expanded')).toBe('false');
    expect(input?.getAttribute('aria-activedescendant')).toBeNull();
    expect(listbox?.hidden).toBe(true);
  });
});

test.each(['104701', '999999'])('submits the saved subdistrict %s until it changes', (code) => {
  const form = document.createElement('form');
  const element = document.createElement('geothai-address');
  element.setAttribute('subdistrict', code);
  form.append(element);
  document.body.append(form);
  const select = form.querySelector<HTMLSelectElement>('[name="subdistrict_code"]');

  expect(select?.value).toBe(code);
  expect(new FormData(form).get('subdistrict_code')).toBe(code);

  if (select) {
    select.value = '';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  expect(new FormData(form).get('subdistrict_code') ?? '').toBe('');
  expect(Array.from(select?.options ?? [], (option) => option.value)).not.toContain(code);
});

test.each([{ isComposing: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }])(
  'leaves composing or modified keys to the input (%j)',
  (modifier) => {
    const element = document.createElement('geothai-autocomplete');
    document.body.append(element);
    const input = element.querySelector('input');

    if (input) {
      input.value = 'สวนจิตรลดา';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    }

    const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...modifier });
    input?.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(input?.getAttribute('aria-expanded')).toBe('true');
  },
);
