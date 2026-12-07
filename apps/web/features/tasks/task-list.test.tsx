import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskList } from './task-list';

const useTasksQueryMock = vi.hoisted(() => vi.fn());

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/i18n/navigation', () => ({ Link: 'a' }));
vi.mock('./task-add-form', () => ({ TaskAddForm: () => null }));
vi.mock('./hooks', () => ({
  useTasksQuery: useTasksQueryMock,
  useTaskDetailQuery: () => ({ data: undefined, isLoading: false, isError: false }),
  useUpdateTaskMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useReorderTasksMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));

describe('TaskList search stability', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('keeps the search input mounted and focused while a debounced search query loads', () => {
    useTasksQueryMock.mockImplementation(({ search }: { search?: string }) => {
      if (search) {
        return {
          data: undefined,
          isLoading: true,
          isSuccess: false,
          isError: false,
          isPlaceholderData: false,
        };
      }
      return {
        data: {
          items: [
            {
              id: 'task-1',
              title: 'Write demo script',
              status: 'TODO',
              priority: 'MEDIUM',
              dueDate: null,
              estimatedMinutes: 25,
            },
          ],
          page: { page: 1, limit: 20, total: 1, hasMore: false },
        },
        isLoading: false,
        isSuccess: true,
        isError: false,
        isPlaceholderData: false,
      };
    });

    render(<TaskList />);

    const input = screen.getByRole('searchbox');
    input.focus();
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: 'demo' } });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    const inputAfterDebounce = screen.getByRole('searchbox');
    expect(inputAfterDebounce).toBe(input);
    expect(document.activeElement).toBe(input);
    expect((inputAfterDebounce as HTMLInputElement).value).toBe('demo');
  });
});
