import { afterEach, beforeAll, expect, test } from 'bun:test';

import { act, useState } from 'react';
import type { ReactElement } from 'react';
import type { Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import { registerTestDom } from '../test/dom';
import { AddressAutocomplete, useAddressForm } from './react';
import type { AddressOption, AddressValue } from './types';

let root: Root | undefined;
let container: HTMLDivElement;

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container?.remove();
});

async function mount(element: ReactElement) {
  registerTestDom();

  const { createRoot } = await import('react-dom/client');
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(element));
}

function inputText(input: HTMLInputElement, text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function ServerForm() {
  const { state } = useAddressForm({ value: { provinceCode: '10' } });

  return (
    <div>
      {state.labels.district}/{state.labels.subdistrict}
      <AddressAutocomplete defaultQuery="เกาะเต่า" />
    </div>
  );
}

test('server renders deterministic form labels and linked combobox IDs', () => {
  const html = renderToString(<ServerForm />);
  expect(renderToString(<ServerForm />)).toBe(html);
  expect(html.replaceAll('<!-- -->', '')).toContain('เขต/แขวง');
  expect(html).toContain('role="combobox"');
  expect(html).toContain('aria-autocomplete="list"');
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('value="เกาะเต่า"');
  const id = /aria-controls="([^"]+)"/.exec(html)?.[1];
  expect(html).toContain(`<ul id="${id}" role="listbox" hidden=""`);
});

test('controlled cascading selects and postal-first input report user changes', async () => {
  const changes: AddressValue[] = [];

  function Form() {
    const [value, setValue] = useState<Partial<AddressValue>>({});
    const form = useAddressForm({
      value,
      onValueChange(next, state) {
        expect(next).toBe(state.value);
        changes.push(next);
        setValue(next);
      },
    });

    return (
      <>
        {(['province', 'district', 'subdistrict'] as const).map((field) => {
          const records = {
            province: form.state.options.provinces,
            district: form.state.options.districts,
            subdistrict: form.state.options.subdistricts,
          }[field];

          return (
            <select key={field} {...form.getSelectProps(field)}>
              <option value="" />
              {records.map((record) => (
                <option key={record.code} value={record.code}>
                  {record.name_th}
                </option>
              ))}
            </select>
          );
        })}
        <input {...form.getPostalInputProps()} />
        <output>{form.state.postalFilter}</output>
        <button onClick={() => setValue({ provinceCode: '10' })}>Load</button>
      </>
    );
  }

  await mount(<Form />);
  const selects = container.querySelectorAll('select');
  const input = container.querySelector('input') as HTMLInputElement;
  expect(selects[1]?.disabled).toBe(true);

  for (const [index, code] of ['84', '8405', '840503'].entries()) {
    const select = selects.item(index);
    expect(select.disabled).toBe(false);
    act(() => {
      select.value = code;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(select.value).toBe(code);
  }

  expect(input.value).toBe('84360');
  act(() => container.querySelector('button')?.click());
  expect(selects[0]?.value).toBe('10');
  expect(changes).toHaveLength(3);

  inputText(input, '84280');
  expect(selects[0]?.value).toBe('84');
  expect(selects[1]?.value).toBe('8405');
  expect(container.querySelector('output')?.textContent).toBe('84280');
  expect(changes).toHaveLength(4);
});

test('keyboard selection fills form with highlighted postal variant', async () => {
  const choices: AddressOption[] = [];

  function Form() {
    const form = useAddressForm();

    return (
      <>
        <AddressAutocomplete
          renderOption={(option) => option.key}
          onSelect={(option) => {
            choices.push(option);
            form.selectOption(option);
          }}
        />
        <output>{JSON.stringify(form.state.value)}</output>
      </>
    );
  }

  await mount(<Form />);
  const input = container.querySelector('input') as HTMLInputElement;
  inputText(input, 'สวนจิตรลดา');

  function press(key: string) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    act(() => {
      input.dispatchEvent(event);
    });

    return event.defaultPrevented;
  }

  press('ArrowDown');
  press('ArrowDown');
  const active = document.getElementById(input.getAttribute('aria-activedescendant') ?? '');
  expect(active?.textContent).toBe('100203:10303');
  expect(active?.getAttribute('aria-selected')).toBe('true');
  expect(active?.hasAttribute('data-active')).toBe(true);

  expect(press('Enter')).toBe(true);
  expect(choices.map((option) => option.postalCode)).toEqual(['10303']);
  expect(JSON.parse(container.querySelector('output')?.textContent ?? '{}')).toEqual({
    provinceCode: '10',
    districtCode: '1002',
    subdistrictCode: '100203',
    postalCode: '10303',
  });
  expect(input.getAttribute('aria-expanded')).toBe('false');
});

test('combobox supports boundary keys, dismissal and pointer selection', async () => {
  const choices: AddressOption[] = [];
  await mount(
    <AddressAutocomplete defaultQuery="สวนจิตรลดา" onSelect={(option) => choices.push(option)} />,
  );
  const input = container.querySelector('input') as HTMLInputElement;
  const options = container.querySelectorAll('li');

  function press(key: string) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    act(() => {
      input.dispatchEvent(event);
    });

    return event.defaultPrevented;
  }

  act(() => input.focus());
  expect(press('End')).toBe(true);
  expect(input.getAttribute('aria-activedescendant')).toBe(options.item(options.length - 1).id);
  expect(press('Home')).toBe(true);
  expect(input.getAttribute('aria-activedescendant')).toBe(options.item(0).id);
  expect(press('Escape')).toBe(true);
  expect(input.hasAttribute('aria-activedescendant')).toBe(false);
  expect(press('ArrowUp')).toBe(true);
  expect(press('Tab')).toBe(false);
  expect(input.getAttribute('aria-expanded')).toBe('false');

  press('ArrowDown');
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  act(() => {
    options.item(1).dispatchEvent(down);
  });
  expect(down.defaultPrevented).toBe(true);
  act(() => options.item(1).click());
  expect(choices.map((option) => option.key)).toEqual(['100203:10303']);
  expect(input.value).toBe(choices[0]?.label ?? '');
});
