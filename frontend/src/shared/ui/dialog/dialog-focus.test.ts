import { expect, test } from '@playwright/test';
import { filterTabbableCandidates, type FocusableCandidate } from './dialog-focus';

function candidate(
  element: string,
  extra: Partial<Omit<FocusableCandidate<string>, 'element'>> = {},
): FocusableCandidate<string> {
  return { element, ...extra };
}

test('should keep only the checked radio within a named radio group', () => {
  const courier = candidate('courier', {
    inputType: 'radio',
    radioName: 'role',
    checked: true,
  });
  const manager = candidate('manager', {
    inputType: 'radio',
    radioName: 'role',
    checked: false,
  });
  const close = candidate('close');
  const cancel = candidate('cancel');

  const result = filterTabbableCandidates([close, courier, manager, cancel]);

  expect(result).toEqual([close, courier, cancel]);
});

test('should keep all radios in an unchecked radio group and non-radio controls', () => {
  const first = candidate('a', { inputType: 'radio', radioName: 'choice', checked: false });
  const second = candidate('b', { inputType: 'radio', radioName: 'choice', checked: false });
  const submit = candidate('submit');

  expect(filterTabbableCandidates([first, second, submit])).toEqual([first, second, submit]);
});
