import {expect, test} from '@playwright/test';

test('English dashboard shell renders the six-tab app and safety banner', async ({
  page
}) => {
  await page.goto('/en');

  await expect(page.getByRole('navigation', {name: /main/i})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Rig & Well Set Up'})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Tallies'})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Mud System'})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Engineering & Hydraulics'})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Well Control'})).toBeVisible();
  await expect(
    page.getByRole('link', {name: 'Task Manager / Admin / Inventory'})
  ).toBeVisible();
  await expect(page.getByText('Engineering review required')).toBeVisible();
});

test('Arabic route renders RTL shell', async ({page}) => {
  await page.goto('/ar');

  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('navigation', {name: /main/i})).toBeVisible();
});
