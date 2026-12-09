import { test, expect } from '@playwright/test';
import { nextButton, submitButton } from './lms-fixture';
const base = process.env.QA_BACKEND_URL!;

test('committed submission with lost response replays after refresh without duplicate result or session XP', async ({page,request}) => {
  const login = await request.post(`${base}/auth/login`, {data:{username:'qa_user',matKhau:process.env.QA_PASSWORD}});
  expect(login.status()).toBe(200);
  const user=await login.json();
  await page.addInitScript(u=>localStorage.setItem('quiz_auth',JSON.stringify(u)),user);
  await page.goto('/');
  await page.getByRole('heading',{name:'QA Demo',exact:true}).click();
  await page.getByRole('button',{name:/Hà Nội/}).click();
  await nextButton(page).click();
  await page.getByPlaceholder('Nhập câu trả lời của bạn...').fill('中国');
  await nextButton(page).click();
  for (const word of ['我','学习','中文']) await page.getByRole('button',{name:word,exact:true}).click();
  const sent:any[]=[];let firstResult:any;
  await page.route('**/api/choi/nopbai',async route=>{
    sent.push(route.request().postDataJSON());
    const response=await route.fetch();
    expect(response.status()).toBe(200);
    if(sent.length===1){firstResult=await response.json(); await route.abort('failed');}
    else await route.fulfill({response});
  });
  await submitButton(page).click();
  await page.getByRole('button',{name:'Xác nhận nộp bài',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Chưa nhận được xác nhận');
  expect(firstResult.ketQuaId).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('chờ xác nhận');
  await expect(page.locator('.quiz-token-chip.is-in-assembled').first()).toBeDisabled();
  await submitButton(page).click();
  const replay=page.waitForResponse(r=>r.url().endsWith('/api/choi/nopbai')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Xác nhận nộp bài',exact:true}).click();
  const secondResult=await (await replay).json();
  expect(secondResult.ketQuaId).toBe(firstResult.ketQuaId);
  expect(secondResult).toEqual(firstResult);
  expect(sent).toHaveLength(2);expect(sent[1]).toEqual(sent[0]);
  expect(sent[0].attemptId).toMatch(/^[0-9a-f-]{36}$/);
  await expect(page.locator('.result-score-value')).toHaveText(String(firstResult.diemSo));
  await page.getByRole('button',{name:/Quay về trang chủ/}).click();
  await expect(page.locator('.home-xp')).toContainText(`${firstResult.diemSo.toLocaleString('vi-VN')} XP`);
  const admin=await (await request.post(`${base}/auth/login`,{data:{username:'qa_admin',matKhau:process.env.QA_PASSWORD}})).json();
  const history=await (await request.get(`${base}/admin/nguoidung/${user.id}/lichsu`,{headers:{Authorization:`Bearer ${admin.token}`}})).json();
  expect(history.filter((result:any)=>result.ketQuaId===firstResult.ketQuaId)).toHaveLength(1);
  const repeated=await request.post(`${base}/choi/nopbai`,{headers:{Authorization:`Bearer ${user.token}`},data:sent[0]});
  expect(repeated.status()).toBe(200);expect((await repeated.json()).ketQuaId).toBe(firstResult.ketQuaId);
  await expect(page.locator('.home-xp')).toContainText(`${firstResult.diemSo.toLocaleString('vi-VN')} XP`);
});
