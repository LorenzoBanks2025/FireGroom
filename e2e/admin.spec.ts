import { expect, test } from '@playwright/test';

/**
 * Signs in to the admin panel and opens the new money and policy tabs.
 *
 * Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD. Without them the whole file is
 * skipped, so the suite still runs on a fresh install.
 */
const adminEmail = process.env.E2E_ADMIN_EMAIL ?? '';
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? '';

test.describe('admin panel', () => {
  test.skip(
    !adminEmail || !adminPassword,
    'Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to run the admin tests.',
  );

  test.beforeEach(async ({ page }) => {
    await page.goto('/admin');

    // The email field hides when a shared passcode is configured in the env.
    const emailField = page.locator('#admin-email');
    if (await emailField.isVisible().catch(() => false)) {
      await emailField.fill(adminEmail);
    }
    await page.locator('#admin-password').fill(adminPassword);
    await page
      .getByRole('button', { name: /Sign In|Create|Claim/i })
      .first()
      .click();

    const twoFactor = page.locator('#admin-totp');
    if (await twoFactor.isVisible().catch(() => false)) {
      test.skip(true, 'Two-factor sign-in is on. Turn it off, or add a code step, to run these tests.');
    }

    await expect(
      page.getByRole('navigation', { name: 'Admin Navigation' }),
      'the sign-in must open the studio workspace',
    ).toBeVisible({ timeout: 30_000 });
  });

  test('the sidebar and the payment gateways tab open', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'Admin Navigation' });
    await expect(nav.getByRole('button', { name: 'Payment Gateways' })).toBeVisible();
    await expect(nav.getByRole('button', { name: /Gift Cards & Credit/ })).toBeVisible();
    await expect(nav.getByRole('button', { name: /Reviews & Waitlist/ })).toBeVisible();
    await expect(nav.getByRole('button', { name: /Alerts & Client Data/ })).toBeVisible();

    await nav.getByRole('button', { name: 'Payment Gateways' }).click();
    await expect(
      page.getByRole('heading', { name: /Payment Gateways \(Cards, Wallets & ACH\)/ }),
    ).toBeVisible();
  });

  test('the no-show policy tab opens', async ({ page }) => {
    await page
      .getByRole('navigation', { name: 'Admin Navigation' })
      .getByRole('button', { name: /No-Show & Client Page/ })
      .click();
    await expect(
      page.getByRole('heading', { name: /No-Show & Late Cancellation Policy/ }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /Save/i }).first()).toBeVisible();
  });

  test('the gift cards and credit tab opens', async ({ page }) => {
    await page
      .getByRole('navigation', { name: 'Admin Navigation' })
      .getByRole('button', { name: /Gift Cards & Credit/ })
      .click();
    await expect(
      page.getByRole('heading', { name: /Prepaid packs, gift cards and credit/ }),
    ).toBeVisible();
  });

  test('the reviews and waitlist tab opens', async ({ page }) => {
    await page
      .getByRole('navigation', { name: 'Admin Navigation' })
      .getByRole('button', { name: /Reviews & Waitlist/ })
      .click();
    await expect(page.getByRole('heading', { name: 'Reviews' }).first()).toBeVisible();
  });

  test('the calendar, promo and photo tabs open', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'Admin Navigation' });

    await nav.getByRole('button', { name: /My Calendar/ }).click();
    await expect(page.getByRole('heading', { name: /Your own calendar/ })).toBeVisible();

    await nav.getByRole('button', { name: /Promo Codes/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Promo Codes' })).toBeVisible();

    await nav.getByRole('button', { name: /Before & After Photos/ }).click();
    await expect(page.getByRole('heading', { name: /Dog photos/ })).toBeVisible();
  });

  test('the groomers and licence tabs open', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'Admin Navigation' });

    await nav.getByRole('button', { name: /Groomers & Time Off/ }).click();
    await expect(page.getByRole('heading', { name: /Groomers & time off/ })).toBeVisible();

    await nav.getByRole('button', { name: /^Licence$/ }).click();
    await expect(page.getByRole('heading', { name: 'Licence' })).toBeVisible();
  });

  test('the alerts and client data tab opens', async ({ page }) => {
    await page
      .getByRole('navigation', { name: 'Admin Navigation' })
      .getByRole('button', { name: /Alerts & Client Data/ })
      .click();
    await expect(page.getByRole('button', { name: /Send test alert/i })).toBeVisible();
  });
});
