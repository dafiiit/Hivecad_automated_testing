import { expect, test } from '@playwright/test';
import {
  detectAppSurface,
  enterEmailAuthForm,
  hasAuthCredentials,
  loginWithConfiguredCredentials,
  openApp,
} from './helpers';

test.describe('HiveCAD authentication', () => {
  test('welcome screen can open the email sign-in form', async ({ page }) => {
    await openApp(page);
    const surface = await detectAppSurface(page);
    test.skip(surface !== 'auth', 'Auth UI is not shown when the app starts in workspace or PAT mode.');

    await page.getByRole('button', { name: /^Sign In$/i }).click();
    await expect(page.getByRole('heading', { name: /Welcome Back/i })).toBeVisible();
    await expect(page.getByPlaceholder(/^Email$/i)).toBeVisible();
    await expect(page.getByPlaceholder(/^Password$/i)).toBeVisible();
  });

  test('email auth form can toggle between sign in and sign up modes', async ({ page }) => {
    await enterEmailAuthForm(page, 'login');
    const surface = await detectAppSurface(page);
    test.skip(surface !== 'auth', 'Auth UI is not shown when the app starts in workspace or PAT mode.');

    await expect(page.getByRole('heading', { name: /Welcome Back/i })).toBeVisible();
    await page.getByRole('button', { name: /Don't have an account\? Sign up/i }).click();
    await expect(page.getByRole('heading', { name: /Create Account/i })).toBeVisible();
    await page.getByRole('button', { name: /Already have an account\? Sign in/i }).click();
    await expect(page.getByRole('heading', { name: /Welcome Back/i })).toBeVisible();
  });

  test('configured credentials can progress beyond the email auth gate', async ({ page }) => {
    test.skip(!hasAuthCredentials(), 'Set TEST_USER_EMAIL and TEST_USER_PASSWORD to run authenticated web coverage.');

    const surface = await loginWithConfiguredCredentials(page);
    expect(['workspace', 'pat']).toContain(surface);
  });
});