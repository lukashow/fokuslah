export const habitKeys = {
  all: ['habits'] as const,
  list: (includeArchived: boolean) => ['habits', 'list', includeArchived] as const,
  checkIns: (id: string, from: string, to: string) =>
    ['habits', id, 'check-ins', from, to] as const,
};
