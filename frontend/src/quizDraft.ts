import type { QuestionWithIds } from './adapters';
import type { QuizSubmissionPayload } from './services/api';
export interface QuestionAnswerState { dapAnId?: number | null; dapAnIds?: number[]; textAnswer?: string; tokenIds?: number[] }
export function restoreDraft(raw: string | null, loaded: QuestionWithIds[], now: number) {
  const state = { questions: loaded, answers: {} as Record<number, QuestionAnswerState>, flagged: {} as Record<number, boolean>, current: 0, startedAt: now, attemptId: undefined as string | undefined, pendingSubmission: undefined as QuizSubmissionPayload | undefined };
  if (!raw) return state;
  try {
    const saved = JSON.parse(raw);
    if (!saved || !Number.isFinite(saved.savedAt) || saved.savedAt < 0 || now < saved.savedAt) return state;
    if (typeof saved.attemptId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved.attemptId)) state.attemptId = saved.attemptId;
    const pending = saved.pendingSubmission;
    if (state.attemptId && pending?.attemptId === state.attemptId && Number.isSafeInteger(pending.chuDeId)
        && pending.chuDeId > 0 && typeof pending.tenNguoiChoi === 'string' && pending.tenNguoiChoi.length <= 255
        && Number.isSafeInteger(pending.thoiGianLam) && pending.thoiGianLam >= 0
        && Array.isArray(pending.danhSachTraLoi) && pending.danhSachTraLoi.length <= 1000
        && pending.danhSachTraLoi.every((answer: { cauHoiId?: unknown } | null) => answer && Number.isSafeInteger(answer.cauHoiId))) {
      // Preserve the exact request after an uncertain response, even if the question bank changed.
      state.pendingSubmission = pending;
    }
    const questionById = new Map(loaded.map(q => [q.backendId,q]));
    const order: QuestionWithIds[] = [];
    if (Array.isArray(saved.questionIds)) for (const id of saved.questionIds) { const q = questionById.get(id); if (q) { order.push(q); questionById.delete(id); } }
    state.questions = [...order,...questionById.values()].map((q,index) => ({...q,id:index}));
    for (const q of loaded) {
      const source = saved.answers?.[q.backendId];
      const answer = typeof source === 'number' ? {dapAnId:source} : source;
      if (answer && typeof answer === 'object') {
        if (q.loaiCauHoi === 'DIEN_TU' && typeof answer.textAnswer === 'string') state.answers[q.backendId] = {textAnswer:answer.textAnswer};
        else if (q.loaiCauHoi === 'SAP_XEP' && Array.isArray(answer.tokenIds)) state.answers[q.backendId] = {tokenIds:[...new Set<number>(answer.tokenIds.filter((id: unknown) => typeof id === 'number' && q.answerIds.includes(id)))]};
        else if (q.nhieuDapAn && Array.isArray(answer.dapAnIds)) state.answers[q.backendId] = {dapAnIds:[...new Set<number>(answer.dapAnIds.filter((id: unknown) => typeof id === 'number' && q.answerIds.includes(id)))]};
        else if ((!q.loaiCauHoi || q.loaiCauHoi === 'TRAC_NGHIEM') && q.answerIds.includes(answer.dapAnId)) state.answers[q.backendId] = {dapAnId:answer.dapAnId};
      }
      if (saved.flagged?.[q.backendId] === true) state.flagged[q.backendId] = true;
    }
    const index = state.questions.findIndex(q => q.backendId === saved.currentId);
    state.current = index < 0 ? 0 : index;
    if (Number.isFinite(saved.startedAt) && saved.startedAt >= 0 && saved.startedAt <= saved.savedAt) state.startedAt = saved.startedAt;
    return state;
  } catch { return state; }
}
