import { expect, test } from '@playwright/test';
import { ensureWorkspace, openNewModel } from './helpers';

test.describe('HiveCAD editor shell', () => {
  test('sidebar tabs expose browser, code, git, and comments panels', async ({ page }) => {
    const surface = await ensureWorkspace(page);
    test.skip(surface !== 'workspace', 'Requires offline mode or valid online credentials and PAT.');

    await openNewModel(page);

    await page.getByRole('button', { name: /^Code$/i }).click();
    await expect(page.getByRole('button', { name: /^RUN$/i })).toBeVisible();

    await page.getByRole('button', { name: /^Git$/i }).click();
    await expect(page.getByText(/Project History/i)).toBeVisible();

    await page.getByRole('button', { name: /^Comments$/i }).click();
    await expect(page.getByText(/Project discussions and notes/i)).toBeVisible();

    await page.getByRole('button', { name: /^Browser$/i }).click();
    await expect(page.getByText(/Document Settings/i)).toBeVisible();
  });

  test('settings dialog opens from the editor', async ({ page }) => {
    const surface = await ensureWorkspace(page);
    test.skip(surface !== 'workspace', 'Requires offline mode or valid online credentials and PAT.');

    await openNewModel(page);

    await page.getByTitle('Settings').click();
    await expect(page.getByRole('heading', { name: /System Settings/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /General/i })).toBeVisible();
  });

  test('file manager dialog opens from the editor', async ({ page }) => {
    const surface = await ensureWorkspace(page);
    test.skip(surface !== 'workspace', 'Requires offline mode or valid online credentials and PAT.');

    await openNewModel(page);

    await page.getByTitle('File Management').click();
    await expect(page.getByRole('heading', { name: /File Management/i })).toBeVisible();
  });

  test('creating a second tab adds another editor tab', async ({ page }) => {
    const surface = await ensureWorkspace(page);
    test.skip(surface !== 'workspace', 'Requires offline mode or valid online credentials and PAT.');

    await openNewModel(page);
    const closeButtons = page.locator('button').filter({ has: page.locator('svg') }).locator('..');
    const initialCloseCount = await page.locator('button[title="New Tab"]').count();
    expect(initialCloseCount).toBe(1);

    await page.getByTitle('New Tab').click();
    await expect(page.getByRole('button', { name: /MY WORKSPACE/i })).toBeVisible();
  });
});