import { test, expect } from "@playwright/test";

test("homepage uses real topics, search and groups; honest statistics and contact footer", async ({
  page,
  request,
}) => {
  const topics = await (
    await request.get(`${process.env.QA_BACKEND_URL}/chude/thongke`)
  ).json();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Hãy nói cho tôi nghe",
  );
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText(
    "Ngô Quang Mạnh",
  );
  await expect(page.locator(".home-topic-card")).toHaveCount(topics.length);
  await expect(page.locator(".home-hero-cats img")).toHaveCount(2);
  await expect
    .poll(() =>
      page
        .locator(".home-hero-cats img").first()
        .evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
    )
    .toBe(true);
  await expect(
    page.getByRole("navigation", { name: "Menu chính" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Đề thi của tôi", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Tìm kiếm đề thi", { exact: true }).fill("QA Demo");
  await expect(page.locator(".home-topic-card")).toHaveCount(1);
  await expect(page.locator(".home-topic-card")).toContainText(
    `${topics.find((t: any) => t.tenChuDe === "QA Demo").soCauHoi} câu hỏi`,
  );
  await page
    .getByLabel("Tìm kiếm đề thi", { exact: true })
    .fill("does not exist abc");
  await expect(
    page.getByText("Không có chủ đề phù hợp.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Xem tất cả →", exact: true }).click();
  await expect(page.locator(".home-topic-card")).toHaveCount(topics.length);
  await expect(
    page.locator(".home-closing-footer").getByText("Ngô Quang Mạnh", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.locator('.home-closing-footer a[href="tel:0962022716"]'),
  ).toHaveCount(0);
  await expect(
    page
      .locator('.home-closing-footer a[href="mailto:quangmanh12082005@gmail.com"]')
      .first(),
  ).toBeVisible();
  await expect(page.locator('.home-closing-footer a[href*="facebook"]')).toHaveCount(0);
  await expect(page.locator('.home-closing-stat').nth(0).locator('strong')).toHaveText('—');
  await expect(page.locator('.home-closing-stat').nth(3).locator('strong')).toHaveText('—');
  await expect(page.locator('.home-closing-stat').nth(1).locator('strong')).toHaveText(topics.reduce((sum:number,t:any)=>sum+t.soCauHoi,0).toLocaleString('vi-VN'));
  await page.getByRole('link',{name:'Bắt đầu ngay',exact:false}).click();
  await expect(page.locator('#home-discover')).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/home-${test.info().project.name}.png`,
    fullPage: true,
  });
});
