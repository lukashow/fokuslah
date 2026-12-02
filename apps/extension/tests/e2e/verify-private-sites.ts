import { expect, type BrowserContext, type Page } from '@playwright/test';

export async function verifyPrivateSites(ctx: BrowserContext, options: Page) {
  const editor = options.getByRole('region', { name: 'Private sites' });
  const input = editor.getByRole('textbox', { name: 'Domain to exclude' });
  const add = editor.getByRole('button', { name: 'Add', exact: true });
  await expect(input).toBeEnabled();
  await input.fill('https://example.com/private');
  await input.press('Enter');
  await expect(editor.getByRole('alert')).toBeVisible();
  await expect(editor.getByRole('listitem')).toHaveCount(0);

  const other = await ctx.newPage();
  try {
    await other.goto(options.url());
    const stale = other.getByRole('textbox', { name: 'Domain to exclude' });
    await expect(stale).toBeEnabled();
    await input.fill('EXAMPLE.com');
    await input.press('Enter');
    const remove = editor.getByRole('button', { name: 'Remove example.com', exact: true });
    await expect(remove).toBeVisible();
    await expect(input).toBeFocused();
    await stale.fill('example.org');
    await stale.press('Enter');
    await expect(other.getByRole('alert')).toHaveText(
      'The list changed. Review the latest list and try again.',
    );
    await expect(other.getByRole('button', { name: 'Remove example.com' })).toBeVisible();
  } finally {
    await other.close();
  }
  await input.fill('example.com');
  await add.click();
  await expect(editor.getByRole('alert')).toHaveText('This domain is already in the list.');
  await input.fill('example.org');
  await add.click();
  await expect(editor.getByRole('listitem')).toHaveCount(2);
  await options.reload();
  await editor.getByRole('button', { name: 'Remove example.com', exact: true }).press('Enter');
  await expect(editor.getByRole('listitem')).toHaveCount(1);
  await options.reload();
  await expect(
    editor.getByRole('button', { name: 'Remove example.org', exact: true }),
  ).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Remove example.com', exact: true })).toHaveCount(
    0,
  );
}
