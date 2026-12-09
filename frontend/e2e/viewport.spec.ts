import { test, expect } from '@playwright/test';
import { installQuizFixture, listToggle, QUESTIONS, startFixture, submitButton } from './lms-fixture';

test('LMS responsive matrix: desktop, short displays, mobile, 200 questions and long answers', async ({ browser }, info) => {
  // One project owns this explicit viewport matrix; do not repeat it in all four projects.
  test.skip(info.project.name !== 'desktop-1366', 'Explicit matrix runs once with its own viewport sizes.');
  test.setTimeout(100000);
  const viewports = [
    { width: 1920, height: 1080 }, { width: 1366, height: 768 }, { width: 1366, height: 600 }, { width: 1366, height: 450 },
    { width: 360, height: 800 }, { width: 390, height: 844 }, { width: 430, height: 932 },
  ];
  for (const viewport of viewports) for (const long of [false, true]) {
    const count = long ? 200 : 20;
    const questions = Array.from({ length: count }, (_, index) => ({
      ...QUESTIONS[0], id: 1000 + index,
      noiDungCauHoi: long ? 'Nội dung dài tiếng Việt và 中文 không được cắt mất. '.repeat(35) : 'LMS: 7 × 8 bằng bao nhiêu?',
      danhSachDapAn: QUESTIONS[0].danhSachDapAn.map((answer, i) => ({ id: 10000 + index * 4 + i, noiDung: long ? `${answer.noiDung} — đáp án dài cần đọc đầy đủ. `.repeat(25) : answer.noiDung })),
    }));
    const page = await browser.newPage({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 768 });
    const { apiErrors } = await installQuizFixture(page, { questions });
    await startFixture(page);
    const dimensions = await page.evaluate(() => {
      const nav = document.querySelector('.quiz-navigation')!.getBoundingClientRect();
      const main = document.querySelector('.quiz-main')!.getBoundingClientRect();
      const answers = [...document.querySelectorAll('.quiz-answer')].map(element => {
        const r = element.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      });
      return { overflow: document.documentElement.scrollWidth > innerWidth + 1, nav: { top: nav.top, bottom: nav.bottom, height: nav.height }, mainWidth: main.width, answers };
    });
    expect(dimensions.overflow, `${viewport.width}×${viewport.height}, long=${long}: horizontal overflow`).toBe(false);
    if (viewport.width >= 1024) {
      expect(dimensions.mainWidth).toBeGreaterThan(viewport.width * .8);
      expect(dimensions.nav.bottom).toBeLessThanOrEqual(viewport.height + 1);
      expect(dimensions.nav.height).toBeLessThanOrEqual(110);
      await expect(submitButton(page)).toBeInViewport();
      const stepSize = await page.locator('.quiz-step-number').first().evaluate(element => element.getBoundingClientRect().width);
      expect(stepSize).toBeGreaterThanOrEqual(32);
      expect(stepSize).toBeLessThanOrEqual(40);
      if (!long) expect(Math.abs(dimensions.answers[0].top - dimensions.answers[1].top)).toBeLessThan(2);
    }
    if (viewport.width < 768 || long) {
      expect(dimensions.answers[1].top).toBeGreaterThanOrEqual(dimensions.answers[0].bottom);
    }
    await expect(page.locator('.quiz-clock')).toHaveCount(0);
    await expect(page.locator('.quiz-palette-panel')).toHaveCount(0);
    await listToggle(page).click();
    await expect(page.locator('.quiz-question-list .quiz-question-number')).toHaveCount(count);
    const listSize = await page.locator('.quiz-question-list').evaluate(element => ({ scroll: element.scrollHeight, client: element.clientHeight }));
    if (long) expect(listSize.scroll).toBeGreaterThan(listSize.client);
    await page.locator('.quiz-question-list .quiz-question-number').last().scrollIntoViewIfNeeded();
    await expect(page.locator('.quiz-question-list .quiz-question-number').last()).toBeInViewport();
    await page.locator('.quiz-question-list .quiz-question-number').last().click();
    await expect(page.locator('.quiz-palette-panel')).toHaveCount(0);
    await expect(page.locator('.quiz-step-number[aria-current="step"]')).toHaveText(String(count));
    await expect(page.locator('#quiz-question-title')).toBeInViewport();
    await page.locator('.quiz-answer').last().scrollIntoViewIfNeeded();
    await expect(page.locator('.quiz-answer').last()).toBeInViewport();
    if (viewport.width >= 1024) await expect(submitButton(page)).toBeInViewport();
    await expect.poll(() => page.locator('.quiz-page img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    expect(apiErrors).toEqual([]);
    if (!long) await page.screenshot({ path: `test-results/lms-${viewport.width}-${viewport.height}.png`, fullPage: true });
    if (long && viewport.width === 1366 && viewport.height === 600) await page.screenshot({ path: 'test-results/lms-1366-600-long.png' });
    await page.close();
  }
});
