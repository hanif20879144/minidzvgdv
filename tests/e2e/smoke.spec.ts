import { expect, test } from '@playwright/test';

test('renders application shell without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto(process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000');
  await expect(page.getByText('Telegram Account Manager')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accounts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Channels' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Groups' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Contacts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  expect(errors).toEqual([]);
});
