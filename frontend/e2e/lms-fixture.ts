import { expect, type Page } from '@playwright/test';

// Deterministic UI fixtures only. The separate quiz/multi-answer suites exercise Spring/PostgreSQL.
export const TOPIC = { id: 71, tenChuDe: 'LMS regression fixture', soCauHoi: 4, luotChoi: 0, topDiemCao: [], danhMuc: 'Khoa học', choPhepXemDapAn: false };
export const QUESTIONS = [
  { id: 701, noiDungCauHoi: 'LMS: 7 × 8 bằng bao nhiêu?', hinhAnh: null, loaiCauHoi: 'TRAC_NGHIEM', nhieuDapAn: false, danhSachDapAn: [54, 56, 58, 64].map((v, i) => ({ id: 7010 + i, noiDung: String(v) })) },
  { id: 702, noiDungCauHoi: 'LMS: Chọn tất cả số chẵn', hinhAnh: null, loaiCauHoi: 'TRAC_NGHIEM', nhieuDapAn: true, danhSachDapAn: [2, 3, 4, 5].map((v, i) => ({ id: 7020 + i, noiDung: String(v) })) },
  { id: 703, noiDungCauHoi: 'LMS: Điền chữ Unicode', hinhAnh: null, loaiCauHoi: 'DIEN_TU', danhSachDapAn: [] },
  { id: 704, noiDungCauHoi: 'LMS: Sắp xếp câu', hinhAnh: null, loaiCauHoi: 'SAP_XEP', danhSachDapAn: ['我', '学习', '中文'].map((v, i) => ({ id: 7040 + i, noiDung: v })) },
];
export interface Submission { attemptId?: string; chuDeId: number; thoiGianLam: number; danhSachTraLoi: Array<{ cauHoiId: number; dapAnId?: number | null; dapAnIds?: number[]; cauTraLoiText?: string; thuTuTokenIds?: number[] }> }
export async function installQuizFixture(page: Page, options: { questions?: any[]; failFirstSubmission?: boolean } = {}) {
  const questions = options.questions ?? QUESTIONS;
  const submissions: Submission[] = [];
  const apiErrors: string[] = [];
  page.on('pageerror', error => apiErrors.push(error.message));
  page.on('requestfailed', request => { if (request.resourceType() === 'image') apiErrors.push(`Asset failed: ${new URL(request.url()).pathname}`); });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/chude/thongke')) return route.fulfill({ json: [{ ...TOPIC, soCauHoi: questions.length }] });
    if (path.endsWith('/nhom-mon')) return route.fulfill({ json: [{ id: 1, ten: 'Khoa học', hienThi: true, thuTu: 0 }] });
    if (path.endsWith('/chat/status')) return route.fulfill({ json: { seekAiConfigured: false } });
    if (path.endsWith(`/choi/chude/${TOPIC.id}/cauhoi`)) return route.fulfill({ json: questions });
    if (path.endsWith('/choi/nopbai')) {
      const data = route.request().postDataJSON() as Submission;
      submissions.push(data);
      if (options.failFirstSubmission && submissions.length === 1) return route.fulfill({ status: 503, json: { message: 'QA simulated offline response' } });
      const review = questions.map(q => {
        const answer = data.danhSachTraLoi.find(a => a.cauHoiId === q.id);
        const selected = answer?.dapAnIds ?? (answer?.dapAnId != null ? [answer.dapAnId] : []);
        const correct = q.id === 701 ? [7011] : q.id === 702 ? [7020, 7022] : [];
        const answered = selected.length > 0 || Boolean(answer?.cauTraLoiText?.trim()) || (answer?.thuTuTokenIds?.length ?? 0) > 0;
        const right = q.id === 701 || q.id === 702 ? correct.length === selected.length && correct.every(id => selected.includes(id)) : q.id === 703 ? answer?.cauTraLoiText === '中国' : answer?.thuTuTokenIds?.join(',') === '7040,7041,7042';
        return { cauHoiId: q.id, noiDungCauHoi: q.noiDungCauHoi, hinhAnh: null, loaiCauHoi: q.loaiCauHoi, nhieuDapAn: q.nhieuDapAn ?? false, danhSachDapAn: q.danhSachDapAn, dapAnDaChonId: selected[0] ?? null, dapAnDaChonIds: selected, dapAnDungId: correct[0] ?? null, dapAnDungIds: correct, cauTraLoiText: answer?.cauTraLoiText ?? null, dapAnDungText: q.id === 703 ? '中国' : null, thuTuTokenIdsDaChon: answer?.thuTuTokenIds ?? [], thuTuTokenIdsDung: q.id === 704 ? [7040, 7041, 7042] : [], ketQua: !answered ? 'CHUA_TRA_LOI' : right ? 'DUNG' : 'SAI', giaiThich: 'QA fixture explanation' };
      });
      const right = review.filter(q => q.ketQua === 'DUNG').length;
      return route.fulfill({ json: { ketQuaId: 9100 + submissions.length, diemSo: right * 100, tongSoCauHoi: questions.length, soCauDung: right, soCauSai: review.filter(q => q.ketQua === 'SAI').length, soCauChuaTraLoi: review.filter(q => q.ketQua === 'CHUA_TRA_LOI').length, thoiGianLam: data.thoiGianLam, danhSachCauHoi: review } });
    }
    apiErrors.push(`Unexpected fixture API: ${route.request().method()} ${path}`);
    return route.fulfill({ status: 404, json: { message: 'Unexpected fixture request' } });
  });
  return { submissions, apiErrors };
}
export async function startFixture(page: Page) {
  await page.goto('/');
  await page.getByRole('heading', { name: TOPIC.tenChuDe, exact: true }).click();
  await expect(page.locator('#quiz-question-title')).toBeVisible();
}
export const nextButton = (page: Page) => page.getByRole('button', { name: /Câu tiếp theo|Câu hỏi tiếp theo/, exact: false }).first();
export const previousButton = (page: Page) => page.getByRole('button', { name: 'Câu trước', exact: false }).first();
export const listToggle = (page: Page) => page.getByRole('button', { name: 'Mở danh sách câu hỏi', exact: true });
export const submitButton = (page: Page) => page.locator('.quiz-navigation').getByRole('button', { name: /Nộp bài/, exact: false }).first();
