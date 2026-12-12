import { expect, test } from '@playwright/test';

/**
 * The public pages a client can open without an account.
 * No studio data is changed by these tests.
 */
test.describe('public website', () => {
  test('the home page loads with the studio header', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.status(), 'the home page must answer 200').toBe(200);

    // Every page carries the public header with the booking link.
    await expect(page.getByRole('link', { name: 'Book Now' }).first()).toBeVisible();
    await expect(page).toHaveTitle(/\S/);
  });

  test('the booking page shows the first step of the wizard', async ({ page }) => {
    const response = await page.goto('/booking');
    expect(response?.status(), 'the booking page must answer 200').toBe(200);

    await expect(page.getByRole('heading', { name: /Dogs & Grooming Packages/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  });

  test('the pricing page lists the grooming packages', async ({ page }) => {
    const response = await page.goto('/pricing');
    expect(response?.status(), 'the pricing page must answer 200').toBe(200);

    await expect(
      page.getByRole('heading', { name: /Transparent Grooming Packages/i }).first(),
    ).toBeVisible();
  });

  test('an unknown page answers with a not found page', async ({ page }) => {
    const response = await page.goto('/this-page-does-not-exist');
    expect(response?.status(), 'an unknown path must answer 404').toBe(404);
    await expect(page.getByText(/could not be found/i).first()).toBeVisible();
  });
});
