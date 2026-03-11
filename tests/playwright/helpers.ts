import { expect, Page } from '@playwright/test';

export type AppSurface = 'workspace' | 'auth' | 'pat';

const TEST_MODE = (process.env.HIVECAD_TEST_MODE || 'auto').toLowerCase();

export function hasAuthCredentials(): boolean {
  return Boolean(process.env.TEST_USER_EMAIL && process.env.TEST_USER_PASSWORD);
}

export function hasGitHubPat(): boolean {
  return Boolean(process.env.TEST_GITHUB_PAT);
}

export function isOnlineMode(): boolean {
  return TEST_MODE === 'online';
}

export function isOfflineMode(): boolean {
  return TEST_MODE === 'offline';
}

async function isVisible(locator: ReturnType<Page['locator']>, timeout = 2_000): Promise<boolean> {
  try {
    await locator.first().waitFor({ state: 'visible', timeout });
    return true;
  } catch {
    return false;
  }
}

export async function openApp(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
}

export async function detectAppSurface(page: Page, timeout = 10_000): Promise<AppSurface> {
  const deadline = Date.now() + timeout;

  while (Date.now() < deadline) {
    if (
      await isVisible(page.getByRole('button', { name: /MY WORKSPACE/i }), 500) ||
      await isVisible(page.getByTitle('File Management'), 500) ||
      await isVisible(page.getByRole('button', { name: /^Browser$/i }), 500)
    ) {
      return 'workspace';
    }

    if (await isVisible(page.getByRole('heading', { name: /Link your GitHub/i }), 500)) {
      return 'pat';
    }

    if (
      await isVisible(page.getByRole('button', { name: /^Create Account$/i }), 500) ||
      await isVisible(page.getByRole('button', { name: /^Sign In$/i }), 500) ||
      await isVisible(page.getByPlaceholder(/^Email$/i), 500)
    ) {
      return 'auth';
    }

    await page.waitForTimeout(250);
  }

  throw new Error('HiveCAD did not settle into a known auth or workspace surface.');
}

export async function enterEmailAuthForm(page: Page, mode: 'login' | 'signup' = 'login'): Promise<void> {
  await openApp(page);

  const surface = await detectAppSurface(page);
  if (surface === 'workspace' || surface === 'pat') {
    return;
  }

  if (!(await isVisible(page.getByPlaceholder(/^Email$/i), 1_000))) {
    const buttonName = mode === 'login' ? /^Sign In$/i : /^Create Account$/i;
    await page.getByRole('button', { name: buttonName }).click();
  }

  await expect(page.getByPlaceholder(/^Email$/i)).toBeVisible();
  await expect(page.getByPlaceholder(/^Password$/i)).toBeVisible();
}

async function completePatStep(page: Page): Promise<void> {
  const token = process.env.TEST_GITHUB_PAT;
  if (!token) {
    return;
  }

  if (!(await isVisible(page.getByPlaceholder(/ghp_/i), 1_000))) {
    await page.evaluate(() => {
      window.open = () => null;
    });
    await page.getByRole('button', { name: /Get GitHub Token/i }).click();
  }

  await page.getByPlaceholder(/ghp_/i).fill(token);
  await page.getByRole('button', { name: /Verify & Continue/i }).click();
}

export async function loginWithConfiguredCredentials(page: Page): Promise<AppSurface> {
  await openApp(page);
  let surface = await detectAppSurface(page);

  if (surface === 'workspace') {
    return surface;
  }

  if (surface === 'pat') {
    if (hasGitHubPat()) {
      await completePatStep(page);
      return detectAppSurface(page, 15_000);
    }
    return 'pat';
  }

  if (!hasAuthCredentials()) {
    return 'auth';
  }

  await enterEmailAuthForm(page, 'login');
  await page.getByPlaceholder(/^Email$/i).fill(process.env.TEST_USER_EMAIL!);
  await page.getByPlaceholder(/^Password$/i).fill(process.env.TEST_USER_PASSWORD!);
  await page.getByRole('button', { name: /^Sign In$/i }).last().click();

  surface = await detectAppSurface(page, 15_000);
  if (surface === 'pat' && hasGitHubPat()) {
    await completePatStep(page);
    surface = await detectAppSurface(page, 15_000);
  }

  return surface;
}

export async function ensureWorkspace(page: Page): Promise<AppSurface> {
  const surface = await loginWithConfiguredCredentials(page);
  return surface;
}

export async function ensureDashboard(page: Page): Promise<void> {
  const backToDashboard = page.getByTitle('Back to Dashboard');
  if (await isVisible(backToDashboard, 1_000)) {
    await backToDashboard.click();
  }

  await expect(page.getByRole('button', { name: /MY WORKSPACE/i })).toBeVisible();
}

export async function openNewModel(page: Page): Promise<void> {
  await ensureDashboard(page);
  await page.getByRole('button', { name: /New 3D Model/i }).first().click();
  await expect(page.getByTitle('File Management')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Browser$/i })).toBeVisible();
}

export async function expectWorkspaceShell(page: Page): Promise<void> {
  await expect(
    page.getByRole('button', { name: /MY WORKSPACE/i })
      .or(page.getByTitle('File Management'))
  ).toBeVisible();
}