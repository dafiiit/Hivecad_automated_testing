import { expect, test } from '@playwright/test';
import { ensureDashboard, ensureWorkspace, openNewModel } from './helpers';

test.describe('HiveCAD workspace dashboard', () => {
  test('dashboard exposes workspace controls and creation actions', async ({ page }) => {
    const surface = await ensureWorkspace(page);
    test.skip(surface !== 'workspace', 'Requires offline mode or valid online credentials and PAT.');

    await ensureDashboard(page);
    await expect(page.getByRole('button', { name: /MY WORKSPACE/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /DISCOVER/i })).toBeVisible();
    await expect(page.getByPlaceholder(/Search in my HiveCAD/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /New Project/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /New 3D Model/i }).first()).toBeVisible();
  });

  test('dashboard can switch into discover mode and back', async ({ page }) => {
    const surface = await ensureWorkspace(page);
    test.skip(surface !== 'workspace', 'Requires offline mode or valid online credentials and PAT.');

    await ensureDashboard(page);
    await page.getByRole('button', { name: /DISCOVER/i }).click();
    await expect(page.getByText(/Community Discover/i)).toBeVisible();
    await page.getByRole('button', { name: /MY WORKSPACE/i }).click();
    await expect(page.getByRole('button', { name: /New 3D Model/i }).first()).toBeVisible();
  });

  test('creating a new 3D model opens the editor shell', async ({ page }) => {
    const surface = await ensureWorkspace(page);
    test.skip(surface !== 'workspace', 'Requires offline mode or valid online credentials and PAT.');

    await openNewModel(page);
    await expect(page.getByTitle('File Management')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Browser$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Code$/i })).toBeVisible();
  });
});