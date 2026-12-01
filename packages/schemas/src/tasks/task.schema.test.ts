import { describe, expect, it } from 'vitest';
import { CreateTaskSchema, TaskListQuerySchema, UpdateTaskSchema } from './task.schema';

describe('task schemas', () => {
  it('keeps estimatedMinutes inside the database bounds (5–600)', () => {
    expect(CreateTaskSchema.safeParse({ title: 'Read', estimatedMinutes: 5 }).success).toBe(true);
    expect(CreateTaskSchema.safeParse({ title: 'Read', estimatedMinutes: 600 }).success).toBe(true);
    expect(CreateTaskSchema.safeParse({ title: 'Read', estimatedMinutes: 4 }).success).toBe(false);
    expect(CreateTaskSchema.safeParse({ title: 'Read', estimatedMinutes: 601 }).success).toBe(
      false,
    );
    expect(UpdateTaskSchema.safeParse({ estimatedMinutes: 3 }).success).toBe(false);
  });

  it('does not let clients create or filter DRAFT tasks (BR-TLS-03)', () => {
    expect(UpdateTaskSchema.safeParse({ status: 'DRAFT' }).success).toBe(false);
    expect(TaskListQuerySchema.safeParse({ status: 'DRAFT' }).success).toBe(false);
    expect(TaskListQuerySchema.safeParse({ status: 'TODO' }).success).toBe(true);
  });
});
