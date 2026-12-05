import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { OnboardingWizard } from './onboarding-wizard';

const fixture = vi.hoisted(() => ({
  // Represents the latest server response after loading or restoring a session.
  nameRequired: true,
  save: vi.fn(),
  advance: vi.fn(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/design', () => ({
  Badge: 'div',
  PillButton: 'button',
  Surface: 'section',
  PageSkeleton: 'div',
}));
vi.mock('./hooks', () => ({
  useMeQuery: () => ({
    data: {
      displayName: 'Fokuslah member',
      onboarding: {
        completed: false,
        nextStep: 'CATEGORY',
        ...(fixture.nameRequired ? { displayNameRequired: true } : {}),
      },
    },
  }),
  useUpdateMeMutation: () => ({ mutate: fixture.save }),
  useOnboardingStepMutation: () => ({ mutate: fixture.advance }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fixture.nameRequired = true;
  fixture.save.mockReset();
  fixture.advance.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it('CR-0030: resumes a required blank name step until the server confirms the save', async () => {
  await act(async () => root.render(<OnboardingWizard />));
  expect(container.querySelector('h1')?.textContent).toBe('name.title');
  expect(container.textContent).not.toContain('category.STUDENT');
  const input = container.querySelector('input');
  expect(input?.value).toBe('');
  expect(input?.required).toBe(true);

  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (!input || !set) throw new Error('Missing name input');
  const submit = async (name: string) =>
    act(async () => {
      set.call(input, name);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const submitForm = async () =>
    act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

  await submit('  ');
  await submitForm();
  expect(container.querySelector('[role=alert]')?.textContent).toBe('name.invalid');
  expect(fixture.save).not.toHaveBeenCalled();
  expect(fixture.advance).not.toHaveBeenCalled();

  await submit('  Local Student  ');
  await submitForm();
  expect(fixture.save).toHaveBeenCalledExactlyOnceWith({ displayName: 'Local Student' });
  expect(container.querySelector('h1')?.textContent).toBe('name.title');

  fixture.nameRequired = false;
  await act(async () => root.render(<OnboardingWizard />));
  expect(container.textContent).toContain('category.STUDENT');
  expect(container.querySelector('input[autocomplete=nickname]')).toBeNull();
});

it('keeps the existing Category step when an account does not require a name', async () => {
  fixture.nameRequired = false;
  await act(async () => root.render(<OnboardingWizard />));
  expect(container.textContent).toContain('category.STUDENT');
  expect(fixture.save).not.toHaveBeenCalled();
});
