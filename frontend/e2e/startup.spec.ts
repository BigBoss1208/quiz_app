import { test, expect } from '@playwright/test';

test('failed topics leaves Home usable and retry recovers', async ({ page }) => {
  let recover = false;
  await page.route('**/api/chude/thongke', async route => {
    if (recover) await route.fulfill({ json: [] });
    else await route.fulfill({ status: 400, json: {message:'Controlled QA error'} });
  });
  await page.route('**/api/nhom-mon', route => route.fulfill({ json: [] }));
  await page.goto('/');
  await expect(page.locator('#home-heading')).toContainText('Hãy nói cho tôi nghe');
  await expect(page.getByRole('button',{name:'Đăng nhập',exact:true})).toBeVisible();
  const retry = page.getByRole('button', { name: 'Thử lại', exact: true });
  await expect(retry).toBeVisible();
  recover = true;
  await retry.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hãy nói cho tôi nghe');
  await expect(page.getByRole('button',{name:'Thử lại',exact:true})).toHaveCount(0);
});

test('expired stored Admin session is not treated as logged in', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('quiz_auth', JSON.stringify({
    id: 1, username: 'expired_admin', hoTen: 'Admin', vaiTro: 'ADMIN',
    token: `header.${btoa(JSON.stringify({ exp: 1 }))}.signature`,
  })));
  await page.route('**/api/chude/thongke', route => route.fulfill({ json: [] }));
  await page.route('**/api/nhom-mon', route => route.fulfill({ json: [] }));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('quiz_auth'))).toBeNull();
});

test('server rejection of an Admin token opens login, including import API sessions', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('quiz_auth', JSON.stringify({
    id: 1, username: 'revoked_admin', hoTen: 'Admin', vaiTro: 'ADMIN',
    token: `header.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`,
  })));
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await page.route('**/api/admin/**', route => route.fulfill({ status: 403, json: { error: 'Forbidden' } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Quản trị', exact: true }).click();
  await expect(page.getByPlaceholder('ten_dang_nhap')).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('quiz_auth'))).toBeNull();
});
