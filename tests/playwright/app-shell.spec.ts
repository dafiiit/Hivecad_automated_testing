import { expect, test } from '@playwright/test';
import { detectAppSurface, expectWorkspaceShell, openApp } from './helpers';

test.describe('HiveCAD app shell', () => {
  test('root resolves to either the auth flow or the workspace shell', async ({ page }) => {
    await openApp(page);
    const surface = await detectAppSurface(page);

    if (surface === 'workspace') {
      await expectWorkspaceShell(page);
      return;
    }

    if (surface === 'pat') {
      await expect(page.getByRole('heading', { name: /Link your GitHub/i })).toBeVisible();
      return;
    }

    await expect(page.getByText(/The federated architecture for engineers/i)).toBeVisible();
  });

  test('unknown routes render the not found screen', async ({ page }) => {
    await page.goto('/definitely-not-a-real-route');
    await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
    await expect(page.getByText(/Page not found/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /Return to Home/i })).toBeVisible();
  });
});