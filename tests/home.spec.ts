import { expect, test } from '@playwright/test';

test('session screen loads without requiring a physical camera', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Studio' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Default Event')).toBeVisible();
  await expect(page.getByLabel('COUNTDOWN')).toHaveValue('10');
  await expect(page.getByLabel('RETAKES PER SESSION')).toHaveValue('3');
  await expect(page.getByRole('button', { name: /start session/i })).toBeDisabled();
});
