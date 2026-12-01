import { describe, expect, it } from 'vitest';
import { buildSessionDefaults } from './defaults';

describe('buildSessionDefaults (BR-SES-19)', () => {
  const largeTasks = [
    {
      id: 'lt1',
      title: 'Thesis',
      sessionCategory: 'STUDY' as const,
      topics: ['Intro', 'Method', 'Results', 'Discussion', 'Appendix', 'Extra'],
    },
  ];

  it('uses the current task title, the first five topics and the large task category', () => {
    const defaults = buildSessionDefaults(
      [
        { id: 't1', title: 'Write introduction' },
        { id: 't2', title: 'Review method', largeTaskId: 'lt1' },
      ],
      largeTasks,
    );
    expect(defaults.name).toBe('Write introduction');
    expect(defaults.intendedActivity).toContain('Write introduction');
    expect(defaults.intendedActivity).toContain('Thesis');
    expect(defaults.intendedActivity).toContain('Intro, Method, Results, Discussion, Appendix');
    expect(defaults.intendedActivity).not.toContain('Extra');
    // The current task has no large parent → the default category applies.
    expect(defaults.category).toBe('WORK');
  });

  it("takes the category from the current task's large task", () => {
    const defaults = buildSessionDefaults(
      [{ id: 't2', title: 'Review method', largeTaskId: 'lt1' }],
      largeTasks,
    );
    expect(defaults.category).toBe('STUDY');
  });

  it('falls back to the default category without tasks', () => {
    expect(buildSessionDefaults([], largeTasks, 'PERSONAL_PROJECT')).toMatchObject({
      category: 'PERSONAL_PROJECT',
    });
  });
});
