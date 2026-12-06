import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { OnboardingWizard } from './onboarding-wizard';

const fixture = vi.hoisted(() => ({
  // Represents the latest server response after loading or restoring a session.
  nameRequired: true,
  nextStep: 'CATEGORY',
  goals: vi.fn(),
  availability: vi.fn(),
  replaceSchedule: vi.fn(),
  save: vi.fn(),
  advance: vi.fn(),
  consent: vi.fn(),
}));

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string, values?: { start?: string; end?: string }) =>
    key === 'customWindow' ? [values?.start, values?.end].join('–') : key,
}));
vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: { div: ({ children }: { children: ReactNode }) => <div>{children}</div> },
  useReducedMotion: () => true,
}));
vi.mock('@/components/layout/brand-logo', () => ({ BrandLogo: () => null }));
vi.mock('@/features/devices', () => ({ useDevicesQuery: () => ({ data: [] }) }));
vi.mock('@/features/calendar/hooks', () => ({
  useAvailabilityQuery: fixture.availability,
  useReplaceAvailabilityMutation: () => ({ mutate: fixture.replaceSchedule }),
}));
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
      userCategory: null,
      focusAims: [],
      onboarding: {
        completed: false,
        nextStep: fixture.nextStep,
        ...(fixture.nameRequired ? { displayNameRequired: true } : {}),
      },
    },
  }),
  useGoalsQuery: fixture.goals,
  useUpdateMeMutation: () => ({ mutate: fixture.save }),
  useOnboardingStepMutation: () => ({ mutate: fixture.advance }),
  useSetConsentMutation: () => ({ mutate: fixture.consent }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fixture.nameRequired = true;
  fixture.nextStep = 'CATEGORY';
  fixture.goals.mockReset().mockReturnValue({ data: { daily: 90, weekly: 630, monthly: 2700 } });
  fixture.availability.mockReset().mockReturnValue({ data: [] });
  fixture.replaceSchedule.mockReset();
  fixture.save.mockReset();
  fixture.advance.mockReset();
  fixture.consent.mockReset();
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
  expect(container.textContent).not.toContain('categories.STUDENT');
  expect(fixture.goals).not.toHaveBeenCalled();
  expect(fixture.availability).not.toHaveBeenCalled();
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
  expect(container.textContent).toContain('categories.STUDENT');
  expect(container.querySelector('input[autocomplete=nickname]')).toBeNull();
});

it('keeps the existing Category step when an account does not require a name', async () => {
  fixture.nameRequired = false;
  await act(async () => root.render(<OnboardingWizard />));
  expect(container.textContent).toContain('categories.STUDENT');
  expect(fixture.save).not.toHaveBeenCalled();
});

const asymmetricSchedule = [
  { weekday: 'MONDAY', startTime: '09:00', endTime: '12:00', isPreferred: true },
  { weekday: 'TUESDAY', startTime: '17:00', endTime: '21:00', isPreferred: true },
];

async function startAt(step: 'WEEK' | 'PAIRING') {
  fixture.nameRequired = false;
  fixture.nextStep = step;
  fixture.availability.mockReturnValue({ data: asymmetricSchedule });
  await act(async () => root.render(<OnboardingWizard />));
}

async function clickButton(label: string) {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  if (!button || button.disabled) throw new Error('Missing enabled button: ' + label);
  await act(async () => button.click());
}

it.each([false, true])(
  'keeps exact saved windows without PUT when the editor is opened: %s',
  async (openEditor) => {
    await startAt('WEEK');
    const saved = container.querySelector('[aria-label="savedLabel"]');
    expect(Array.from(saved?.querySelectorAll('li') ?? [], (li) => li.textContent)).toEqual([
      'daysLong.MONDAY09:00–12:00',
      'daysLong.TUESDAY17:00–21:00',
    ]);
    if (openEditor) await clickButton('schedule.editSaved');
    await clickButton('continue');
    expect(fixture.replaceSchedule).not.toHaveBeenCalled();
    expect(fixture.advance).toHaveBeenCalledExactlyOnceWith(
      { step: 'WEEK', data: {} },
      { onSuccess: expect.any(Function) },
    );
  },
);

it('replaces saved windows only after an explicit change and Continue', async () => {
  await startAt('WEEK');
  await clickButton('schedule.editSaved');
  const evening = Array.from(container.querySelectorAll('button[aria-pressed=true]')).find(
    (button) => button.textContent?.includes('windows.EVENING'),
  );
  if (!(evening instanceof HTMLButtonElement)) throw new Error('Missing selected evening');
  await act(async () => evening.click());
  expect(fixture.replaceSchedule).not.toHaveBeenCalled();
  await clickButton('continue');
  expect(fixture.replaceSchedule).toHaveBeenCalledExactlyOnceWith(
    {
      windows: [
        { weekday: 'MONDAY', startTime: '09:00', endTime: '12:00', isPreferred: true },
        { weekday: 'TUESDAY', startTime: '09:00', endTime: '12:00', isPreferred: true },
      ],
    },
    { onSuccess: expect.any(Function) },
  );
  expect(fixture.advance).not.toHaveBeenCalled();
});

it('requires the privacy agreement and grants monitoring consent before advancing', async () => {
  await startAt('PAIRING');
  expect(container.querySelector('h1')?.textContent).toBe('title');
  expect(container.textContent).toContain('checkboxNote');
  expect(container.textContent).toContain('consentNote');

  const checkbox = container.querySelector<HTMLInputElement>('input[type=checkbox]');
  expect(checkbox).not.toBeNull();
  const complete = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === 'completeSetup',
  );
  expect(complete?.disabled).toBe(true);

  await act(async () => checkbox?.click());
  expect(complete?.disabled).toBe(false);
  await clickButton('completeSetup');
  expect(fixture.consent).toHaveBeenCalledExactlyOnceWith(
    ['CAMERA_MONITORING', 'SCREEN_MONITORING'],
    { onSuccess: expect.any(Function) },
  );
  expect(fixture.advance).not.toHaveBeenCalled();

  const options = fixture.consent.mock.calls[0]?.[1] as { onSuccess: () => void };
  await act(async () => options.onSuccess());
  expect(fixture.advance).toHaveBeenCalledExactlyOnceWith(
    { step: 'PAIRING', data: {} },
    { onSuccess: expect.any(Function) },
  );
});
