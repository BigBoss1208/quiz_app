import { useCallback, useEffect, useRef, useState } from 'react';
import type { Topic } from '../data';
import { layTenNguoiChoi } from '../data';
import { layCauHoiDeChoi, nopBai, xemDapAnLuyenTap, type AuthUser, type NopBaiResponseDTO, type QuizSubmissionPayload } from '../services/api';
import { mapCauHoiToQuestion, type QuestionWithIds } from '../adapters';
import { restoreDraft, type QuestionAnswerState } from '../quizDraft';
import StudyBackground from '../components/StudyBackground';
import './QuizCats.css';

interface Props {
  topic: Topic;
  currentUser: AuthUser | null;
  onFinish: (result: NopBaiResponseDTO) => void;
  onBack: () => void;
}


function PawPrint({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
    <ellipse cx="10" cy="18" rx="5" ry="7" transform="rotate(-24 10 18)" />
    <ellipse cx="20" cy="10" rx="5" ry="7" transform="rotate(-8 20 10)" />
    <ellipse cx="31" cy="11" rx="5" ry="7" transform="rotate(15 31 11)" />
    <ellipse cx="40" cy="21" rx="5" ry="7" transform="rotate(27 40 21)" />
    <path d="M12 35c0-5 4-7 7-12 3-5 8-5 11 0 3 5 7 7 7 12 0 7-7 8-12 5-6 3-13 2-13-5Z" />
  </svg>;
}

function answerLetter(index: number) {
  let value = index;
  let label = '';
  do {
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return label;
}

export default function QuizScreen({ topic, currentUser, onFinish, onBack }: Props) {
  const draftKey = `quiz_draft_${topic.id}_${currentUser?.id ?? 'guest'}`;

  const [questions, setQuestions] = useState<QuestionWithIds[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [current, setCurrent] = useState(0);
  const [transitionDirection, setTransitionDirection] = useState<'next' | 'previous'>('next');

  const [answers, setAnswers] = useState<Record<number, QuestionAnswerState>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});

  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [practice, setPractice] = useState<Record<number, Awaited<ReturnType<typeof xemDapAnLuyenTap>>>>({});
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const [startTime, setStartTime] = useState(() => Date.now());
  const [attemptId, setAttemptId] = useState<string>(() => crypto.randomUUID());
  const [pendingSubmission, setPendingSubmission] = useState<QuizSubmissionPayload | null>(null);
  const pendingRequest = useRef<QuizSubmissionPayload | null>(null);
  const review = topic.choPhepXemDapAn ? practice[questions[current]?.backendId] : undefined;
  const answersLocked = isSubmitting || pendingSubmission !== null || practiceBusy || Boolean(review);
  const submitting = useRef(false);
  const paletteToggle = useRef<HTMLButtonElement>(null);
  const palettePanel = useRef<HTMLDivElement>(null);
  const submitDialog = useRef<HTMLDivElement>(null);
  const exitDialog = useRef<HTMLDivElement>(null);
  const mainContent = useRef<HTMLElement>(null);
  const checkingPractice = useRef(false);
  const [advance, setAdvance] = useState<{ index: number; deadline: number } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(10);

  useEffect(() => {
    const main = mainContent.current;
    if (window.matchMedia('(max-width: 1023px)').matches) main?.scrollIntoView({ block: 'start', behavior: 'instant' });
    else main?.scrollTo({ top: 0 });
  }, [current]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    layCauHoiDeChoi(topic.id).then(data => {
      if (!alive) return;
      let raw: string | null = null;
      try { raw = localStorage.getItem(draftKey); } catch {}
      const restored = restoreDraft(raw, data.map(mapCauHoiToQuestion), Date.now());
      setQuestions(restored.questions); setAnswers(restored.answers); setFlagged(restored.flagged);
      setCurrent(restored.current); setStartTime(restored.startedAt);
      setAttemptId(restored.attemptId ?? crypto.randomUUID());
      const pending = restored.pendingSubmission?.chuDeId === Number(topic.id) ? restored.pendingSubmission : null;
      pendingRequest.current = pending;
      setPendingSubmission(pending);
      if (pending) setError('Bài đã gửi đang chờ xác nhận. Nhấn Nộp bài để nhận lại kết quả, không tạo bài nộp mới.');
    }).catch(() => { if (alive) setError('Không tải được câu hỏi cho chủ đề này. Kiểm tra kết nối backend.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [topic.id, draftKey]);

  // Tự động lưu tiến độ vào localStorage
  useEffect(() => {
    if (loading || questions.length === 0 || submitting.current) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          version: 4,
          attemptId,
          pendingSubmission,
          answers,
          flagged,
          currentId: questions[current]?.backendId,
          questionIds: questions.map(q => q.backendId),
          startedAt: startTime,
          savedAt: Date.now(),
        }),
      );
    } catch {
      // Bỏ qua nếu localStorage đầy
    }
  }, [answers, flagged, draftKey, questions, current, startTime, attemptId, loading, pendingSubmission]);

  const question = questions[current];

  const isQuestionAnswered = useCallback((item: QuestionWithIds): boolean => {
    const ans = answers[item.backendId];
    if (!ans) return false;
    if (item.loaiCauHoi === 'DIEN_TU') {
      return Boolean(ans.textAnswer && ans.textAnswer.trim().length > 0);
    }
    if (item.loaiCauHoi === 'SAP_XEP') {
      return Boolean(ans.tokenIds && ans.tokenIds.length > 0);
    }
    return (ans.dapAnIds?.length ?? 0) > 0 || (ans.dapAnId !== undefined && ans.dapAnId !== null);
  }, [answers]);

  const currentAnswer = question ? answers[question.backendId] : undefined;
  const isCurrentAnswered = question ? isQuestionAnswered(question) : false;
  const isCurrentFlagged = question ? Boolean(flagged[question.backendId]) : false;
  const answeredCount = questions.filter(isQuestionAnswered).length;
  const unansweredCount = questions.length - answeredCount;
  const flaggedCount = questions.filter(item => flagged[item.backendId]).length;

  // One dialog for both desktop popover and mobile bottom sheet, with keyboard focus containment.
  useEffect(() => {
    const panel = showConfirmSubmit ? submitDialog.current : showExitConfirm ? exitDialog.current : mobileNavigationOpen ? palettePanel.current : null;
    if (!panel) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), input, [tabindex="0"]'));
    (focusable()[0] ?? panel).focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowConfirmSubmit(false); setShowExitConfirm(false); setMobileNavigationOpen(false);
      }
      if (event.key === 'Tab') {
        const nodes = focusable(); const first = nodes[0]; const last = nodes[nodes.length - 1];
        if (!first) { event.preventDefault(); return; }
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); if (previous?.isConnected) previous.focus(); };
  }, [mobileNavigationOpen, showConfirmSubmit, showExitConfirm]);

  const goToQuestion = (nextIndex: number) => {
    if (checkingPractice.current || nextIndex < 0 || nextIndex >= questions.length || nextIndex === current) return;
    setAdvance(null);
    setTransitionDirection(nextIndex > current ? 'next' : 'previous');
    setCurrent(nextIndex);
    setMobileNavigationOpen(false);
  };

  useEffect(() => {
    if (!review || !advance || advance.index !== current || showConfirmSubmit || showExitConfirm) return;
    const tick = () => {
      const remaining = Math.max(0, advance.deadline - Date.now());
      setSecondsLeft(Math.ceil(remaining / 1000));
      if (remaining === 0) {
        setAdvance(null);
        setTransitionDirection('next');
        setCurrent(index => index === advance.index ? index + 1 : index);
      }
    };
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [review, advance, current, showConfirmSubmit, showExitConfirm]);

  const gradePractice = async (answer: QuestionAnswerState) => {
    if (!question || answersLocked || checkingPractice.current) return;
    checkingPractice.current = true;
    setPracticeBusy(true);
    setError(null);
    try {
      const id = question.backendId;
      const result = await xemDapAnLuyenTap(id, {
        cauHoiId: id, dapAnId: answer.dapAnId, dapAnIds: answer.dapAnIds,
        cauTraLoiText: answer.textAnswer, thuTuTokenIds: answer.tokenIds, thoiGianTraLoi: 0,
      });
      setPractice(previous => ({ ...previous, [id]: result }));
      if (current < questions.length - 1) {
        setSecondsLeft(10);
        setAdvance({ index: current, deadline: Date.now() + 10_000 });
      }
    } catch {
      setError('Chưa chấm được câu này. Hãy thử lại.');
    } finally {
      checkingPractice.current = false;
      setPracticeBusy(false);
    }
  };

  // Câu cũ chọn một đáp án; câu nhiều đáp án bật/tắt từng lựa chọn.
  const selectChoiceAnswer = (answerId: number) => {
    if (!question || answersLocked) return;
    setAnswers((prev) => ({
      ...prev,
      [question.backendId]: {
        ...prev[question.backendId],
        ...(question.nhieuDapAn ? {
          dapAnId: null,
          dapAnIds: (prev[question.backendId]?.dapAnIds ?? (prev[question.backendId]?.dapAnId != null ? [prev[question.backendId].dapAnId!] : [])).includes(answerId)
            ? (prev[question.backendId]?.dapAnIds ?? [prev[question.backendId].dapAnId!]).filter(id => id !== answerId)
            : [...(prev[question.backendId]?.dapAnIds ?? (prev[question.backendId]?.dapAnId != null ? [prev[question.backendId].dapAnId!] : [])), answerId],
        } : { dapAnId: answerId }),
      },
    }));
    if (topic.choPhepXemDapAn && !question.nhieuDapAn) void gradePractice({ dapAnId: answerId });
    else setError(null);
  };

  // Điền từ: nhập nội dung câu trả lời
  const handleTextAnswerChange = (val: string) => {
    if (!question || answersLocked) return;
    setAnswers((prev) => ({
      ...prev,
      [question.backendId]: {
        ...prev[question.backendId],
        textAnswer: val,
      },
    }));
    setError(null);
  };

  // Sắp xếp: thêm token vào chuỗi
  const handleAddToken = (tokenId: number) => {
    if (!question || answersLocked) return;
    const currentTokens = answers[question.backendId]?.tokenIds || [];
    if (currentTokens.includes(tokenId)) return;
    const updated = [...currentTokens, tokenId];
    setAnswers((prev) => ({
      ...prev,
      [question.backendId]: {
        ...prev[question.backendId],
        tokenIds: updated,
      },
    }));
    setError(null);
  };

  // Sắp xếp: gỡ token khỏi chuỗi
  const handleRemoveToken = (tokenId: number) => {
    if (!question || answersLocked) return;
    const currentTokens = answers[question.backendId]?.tokenIds || [];
    const updated = currentTokens.filter((id) => id !== tokenId);
    setAnswers((prev) => ({
      ...prev,
      [question.backendId]: {
        ...prev[question.backendId],
        tokenIds: updated,
      },
    }));
    setError(null);
  };

  // Sắp xếp: xóa làm lại
  const handleResetTokens = () => {
    if (!question || answersLocked) return;
    setAnswers((prev) => ({
      ...prev,
      [question.backendId]: {
        ...prev[question.backendId],
        tokenIds: [],
      },
    }));
  };

  // Sắp xếp: hoàn tác từ cuối
  const handleUndoLastToken = () => {
    if (!question || answersLocked) return;
    const currentTokens = answers[question.backendId]?.tokenIds || [];
    if (currentTokens.length === 0) return;
    const updated = currentTokens.slice(0, -1);
    setAnswers((prev) => ({
      ...prev,
      [question.backendId]: {
        ...prev[question.backendId],
        tokenIds: updated,
      },
    }));
  };

  const toggleFlag = () => {
    if (!question || isSubmitting) return;
    setFlagged((prev) => ({
      ...prev,
      [question.backendId]: !prev[question.backendId],
    }));
  };

  // Nộp bài thi
  const submitQuiz = useCallback(async () => {
    if (submitting.current || questions.length === 0) return;

    submitting.current = true;
    setIsSubmitting(true);
    setShowConfirmSubmit(false);
    setError(null);

    try {
      const payload: QuizSubmissionPayload = pendingRequest.current ?? {
        attemptId,
        chuDeId: Number(topic.id),
        tenNguoiChoi: currentUser?.hoTen || layTenNguoiChoi(),
        userId: currentUser?.id ?? null,
        thoiGianLam: Math.floor((Date.now() - startTime) / 1000),
        danhSachTraLoi: questions.map((item) => {
          const ans = answers[item.backendId];
          return {
            cauHoiId: item.backendId,
            dapAnIds: item.nhieuDapAn ? ans?.dapAnIds ?? (ans?.dapAnId != null ? [ans.dapAnId] : []) : undefined,
            dapAnId: !item.nhieuDapAn && (item.loaiCauHoi === 'TRAC_NGHIEM' || !item.loaiCauHoi) ? ans?.dapAnId ?? null : null,
            cauTraLoiText: item.loaiCauHoi === 'DIEN_TU' ? (ans?.textAnswer ?? '') : null,
            thuTuTokenIds: item.loaiCauHoi === 'SAP_XEP' ? (ans?.tokenIds ?? []) : null,
            thoiGianTraLoi: 0, // Legacy API field; scoring is independent of per-question speed.
          };
        }),
      };
      if (!pendingRequest.current) {
        pendingRequest.current = payload;
        setPendingSubmission(payload);
        try {
          localStorage.setItem(draftKey, JSON.stringify({ version: 4, attemptId, pendingSubmission: payload,
            answers, flagged, currentId: questions[current]?.backendId, questionIds: questions.map(q => q.backendId),
            startedAt: startTime, savedAt: Date.now() }));
        } catch { /* In-memory retries still reuse the same key if browser storage is unavailable. */ }
      }
      const result = await nopBai(payload);

      // Xóa bản nháp khi nộp bài thành công
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // Bỏ qua
      }

      onFinish(result);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? `Chưa nhận được xác nhận nộp bài: ${submitError.message}. Bài đã gửi được giữ nguyên để thử lại an toàn.`
          : 'Nộp bài thất bại. Vui lòng thử lại.',
      );
      submitting.current = false;
      setIsSubmitting(false);
    }
  }, [answers, currentUser, draftKey, onFinish, questions, startTime, topic.id, attemptId, flagged, current]);

  const handleExitClick = () => {
    if (answeredCount > 0) {
      setShowExitConfirm(true);
    } else {
      onBack();
    }
  };

  if (loading || isSubmitting) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: '#0f0c29' }}>
        <div className="w-12 h-12 rounded-full border-4 border-purple-500/20 border-t-purple-500 animate-spin" />
        <p className="text-white/80 font-bold text-base">
          {isSubmitting ? 'Đang chấm điểm và hoàn tất bài thi...' : 'Đang tải câu hỏi thi...'}
        </p>
      </div>
    );
  }

  if (error && questions.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6" style={{ background: '#0f0c29' }}>
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-center max-w-md">
          <p className="text-red-300 font-bold mb-3">{error}</p>
          <button onClick={onBack} className="btn-bounce px-5 py-2.5 rounded-xl font-bold text-white bg-purple-600">
            Quay lại trang chủ
          </button>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6" style={{ background: '#0f0c29' }}>
        <p className="text-white/70 font-bold text-center">Chủ đề này chưa có câu hỏi nào.</p>
        <button onClick={onBack} className="btn-bounce px-5 py-2.5 rounded-xl font-bold text-white bg-purple-600">
          Quay lại trang chủ
        </button>
      </div>
    );
  }

  if (!question) return null;

  const nearby = Array.from({ length: Math.min(3, questions.length) }, (_, offset) => Math.max(0, Math.min(current - 1, questions.length - 3)) + offset);
  const numberClass = (index: number) => `${index === current ? ' is-current' : ''}${isQuestionAnswered(questions[index]) ? ' is-answered' : ''}${flagged[questions[index].backendId] ? ' is-flagged' : ''}`;
  const numberLabel = (index: number) => `Câu ${index + 1}${isQuestionAnswered(questions[index]) ? ', đã làm' : ', chưa làm'}${flagged[questions[index].backendId] ? ', có cờ' : ''}`;

  return (
    <StudyBackground className="quiz-page quiz-lms">
      <header className="quiz-site-header">
        <button className="quiz-brand" onClick={handleExitClick} aria-label="Quiz ManhNhom — về trang chủ">
          <img src="/images/cat-question-sticker.webp" alt="" width="48" height="48" />
          <span><strong>Quiz <b>ManhNhom</b></strong><small>Học mà chơi, chơi mà học!</small></span>
        </button>
        <span className="quiz-site-mode">▤ Đang làm bài</span>
        <span className="quiz-user">{currentUser?.hoTen || 'Khách'}</span>
      </header>
      <div className="quiz-layout">
        <div className="quiz-stage">
          <header className="quiz-header">
            <div className="quiz-header-actions">
              <button type="button" onClick={handleExitClick} className="quiz-exit"><span aria-hidden="true">←</span> Thoát</button>
              <span className="quiz-completed" aria-label={`Đã trả lời ${answeredCount} trên ${questions.length} câu`}>▤ <strong>{answeredCount}/{questions.length}</strong></span>
            </div>
            <div className="quiz-encouragement">
              <div className="quiz-encouragement-cat" aria-hidden="true"><img src="/images/cat-question-sticker.webp" alt="" width="120" height="120" /><PawPrint /></div>
              <div><h2>Bình tĩnh, đọc kỹ câu hỏi nhé!</h2><p>Kiến thức vững vàng sẽ đưa bạn đến kết quả tuyệt vời! <span aria-hidden="true">💜</span></p></div>
            </div>
            <div className="quiz-progress">
              <div className="quiz-progress-copy"><span>Tiến độ bài thi</span><strong>Câu {current + 1} / {questions.length}</strong></div>
              <div className="quiz-progress-track" role="progressbar" aria-label="Tiến độ bài làm" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answeredCount} aria-valuetext={`${answeredCount}/${questions.length} câu đã trả lời`}>
                <div className="quiz-progress-fill" style={{width:`${answeredCount / questions.length * 100}%`}} />
              </div>
            </div>
          </header>
          <main ref={mainContent} className="quiz-main">
            {error && <p role="alert" className="quiz-error">{error}</p>}
            <div
              key={question.backendId}
              className={`quiz-question-transition ${transitionDirection === 'next' ? 'from-right' : 'from-left'}`}
            >
              <section className="quiz-question-card" aria-labelledby="quiz-question-title">
                <div className="quiz-question-card-top flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="quiz-question-chip">CÂU {current + 1}</span>
                    <span className="quiz-question-total">/{questions.length}</span>

                    {/* Huy hiệu loại câu hỏi */}
                    {question.loaiCauHoi === 'DIEN_TU' ? (
                      <span className="quiz-type-badge dien-tu">✏️ Điền từ</span>
                    ) : question.loaiCauHoi === 'SAP_XEP' ? (
                      <span className="quiz-type-badge sap-xep">🧩 Sắp xếp</span>
                    ) : (
                      <span className="quiz-type-badge trac-nghiem">🔘 Trắc nghiệm</span>
                    )}
                  </div>

              <button
                type="button"
                onClick={toggleFlag}
                aria-pressed={isCurrentFlagged}
                className={`quiz-nav-button quiz-nav-flag${isCurrentFlagged ? ' is-active' : ''}`}
                title="Đánh dấu câu này để xem lại sau"
              >
                <span aria-hidden="true">♧</span>
                <span>{isCurrentFlagged ? 'Đã đánh dấu' : 'Đánh dấu câu này'}</span>
              </button>

                </div>

                {question.image && <img src={question.image} alt="" className="quiz-question-image" />}
                <div className={`quiz-question-copy${question.text.length > 180 ? ' has-long-question' : ''}`}>
                  <div className="quiz-question-wording">
                    <h1 id="quiz-question-title">{question.text}</h1>
                    <p className="quiz-select-hint">
                  {question.loaiCauHoi === 'DIEN_TU'
                    ? 'Nhập câu trả lời của bạn vào ô bên dưới'
                    : question.loaiCauHoi === 'SAP_XEP'
                      ? 'Chạm vào các từ bên dưới để ghép thành câu hoàn chỉnh'
                      : question.nhieuDapAn ? 'Chọn tất cả đáp án đúng (không chọn thừa)' : 'Chọn một đáp án phù hợp nhất'}
                    </p>
                  </div>
                  <div className="quiz-cat-sticker" aria-hidden="true">
                    <img src="/images/cat-question-sticker.webp" alt="" width="120" height="120" />
                    <PawPrint />
                    <span>✧</span>
                  </div>
                </div>
              </section>

              {/* DẠNG 1: ĐIỀN TỪ (DIEN_TU) */}
              {question.loaiCauHoi === 'DIEN_TU' && (
                <section className="quiz-fill-wrapper" aria-label="Khu vực điền từ">
                  <div className="quiz-fill-input-box">
                    <input
                      type="text"
                      value={currentAnswer?.textAnswer ?? ''}
                      onChange={(e) => handleTextAnswerChange(e.target.value)}
                      placeholder="Nhập câu trả lời của bạn..."
                      className="quiz-fill-input"
                      autoComplete="off"
                      spellCheck="false"
                      disabled={answersLocked}
                    />
                    {(currentAnswer?.textAnswer ?? '').length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleTextAnswerChange('')}
                        disabled={answersLocked}
                        className="quiz-fill-clear"
                        title="Xóa nhanh nội dung"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div className="quiz-fill-hint">
                    <span>💡</span> Gõ trực tiếp bằng bàn phím. Hệ thống bảo toàn chữ và dấu tiếng Việt / Pinyin.
                  </div>
                </section>
              )}

              {/* DẠNG 2: SẮP XẾP CÂU (SAP_XEP) */}
              {question.loaiCauHoi === 'SAP_XEP' && (
                <section className="quiz-reorder-container" aria-label="Khu vực sắp xếp câu">
                  {/* Vùng câu đang ghép */}
                  <div className={`quiz-reorder-target${(currentAnswer?.tokenIds?.length ?? 0) > 0 ? ' has-tokens' : ''}`}>
                    {(currentAnswer?.tokenIds?.length ?? 0) === 0 ? (
                      <p className="quiz-reorder-placeholder">
                        Chạm vào các từ bên dưới để ghép thành câu theo thứ tự đúng
                      </p>
                    ) : (
                      (currentAnswer?.tokenIds ?? []).map((tokenId) => {
                        const token = (question.rawTokens || []).find((t) => t.id === tokenId);
                        if (!token) return null;
                        return (
                          <button
                            key={token.id}
                            type="button"
                            onClick={() => handleRemoveToken(token.id)}
                            disabled={answersLocked}
                            className="quiz-token-chip is-in-assembled"
                            title="Chạm để gỡ từ này"
                          >
                            <span>{token.noiDung}</span>
                            <span className="text-white/60 text-xs ml-0.5">✕</span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Thanh điều khiển phụ của câu sắp xếp */}
                  <div className="quiz-reorder-controls">
                    <span className="quiz-reorder-pool-label">Kho từ gợi ý:</span>
                    <div className="quiz-reorder-actions">
                      <button
                        type="button"
                        onClick={handleUndoLastToken}
                        disabled={(currentAnswer?.tokenIds?.length ?? 0) === 0 || answersLocked}
                        className="quiz-reorder-btn"
                        title="Gỡ từ vừa ghép gần nhất"
                      >
                        ⌫ Xóa từ cuối
                      </button>
                      <button
                        type="button"
                        onClick={handleResetTokens}
                        disabled={(currentAnswer?.tokenIds?.length ?? 0) === 0 || answersLocked}
                        className="quiz-reorder-btn"
                        title="Đặt lại tất cả các từ"
                      >
                        ↺ Làm lại
                      </button>
                    </div>
                  </div>

                  {/* Kho từ (Word bank) */}
                  <div className="quiz-reorder-pool">
                    {(question.rawTokens || []).map((token) => {
                      const isPlaced = (currentAnswer?.tokenIds ?? []).includes(token.id);
                      return (
                        <button
                          key={token.id}
                          type="button"
                          onClick={() => handleAddToken(token.id)}
                          disabled={isPlaced || answersLocked}
                          className={`quiz-token-chip${isPlaced ? ' is-placed' : ''}`}
                        >
                          {token.noiDung}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* DẠNG 3: TRẮC NGHIỆM A/B/C/D (TRAC_NGHIEM) */}
              {(question.loaiCauHoi === 'TRAC_NGHIEM' || !question.loaiCauHoi) && (
                <section className={`quiz-answers${question.answers.some(answer => answer.length > 90 || answer.includes("\n")) ? " has-long-answers" : ""}`} aria-label="Các phương án trả lời">
                  {question.answers.map((answer, index) => {
                    const answerId = question.answerIds[index];
                    const correct = review?.dapAnDungIds?.includes(answerId);
                    const isSelected = (currentAnswer?.dapAnIds ?? (currentAnswer?.dapAnId != null ? [currentAnswer.dapAnId] : [])).includes(answerId);
                    return (
                      <button
                        key={answerId}
                        type="button"
                        onClick={() => selectChoiceAnswer(answerId)}
                        disabled={answersLocked}
                        aria-pressed={isSelected}
                        className={`quiz-answer${isSelected ? ' is-selected' : ''}${correct ? ' practice-correct' : review && isSelected ? ' practice-wrong' : ''}`}
                      >
                        <span className="quiz-answer-letter">{answerLetter(index)}</span>
                        <span className="quiz-answer-text">{answer}</span>
                        <span className="quiz-answer-radio" style={question.nhieuDapAn ? { borderRadius: 6 } : undefined} aria-hidden="true">
                          {correct ? '✓' : review && isSelected ? '✕' : isSelected ? '✓' : ''}
                        </span>
                      </button>
                    );
                  })}
                </section>
              )}
            </div>

{topic.choPhepXemDapAn && (
            <div className="quiz-practice-slot">
              {review ? (
                <div role="status" className={`quiz-practice-feedback ${review.dung ? 'is-right' : 'is-wrong'}`}>
                  <img src={review.dung ? '/images/cat-result-cheer.webp' : '/images/cat-question-sticker.webp'} alt="" />
                  <div><strong>{review.dung ? '✦ Đỉnh nóc, kịch trần! 🔥 · +100 điểm' : 'Úi, sai mất tiu rồi! 🥺'}</strong>
                  {advance?.index === current && <small className="quiz-practice-countdown" aria-live="off">Tự chuyển câu sau {secondsLeft}s</small>}
                  {!review.dung && <p>Đáp án đúng: {review.dapAnDungText}</p>}</div>
                </div>
              ) : (question.nhieuDapAn || question.loaiCauHoi === 'DIEN_TU' || question.loaiCauHoi === 'SAP_XEP') && (
                <button className="quiz-nav-button quiz-nav-next" disabled={answersLocked || !isCurrentAnswered}
                  onClick={() => currentAnswer && void gradePractice(currentAnswer)}>Xác nhận đáp án</button>
              )}
            </div>
          )}
          </main>
        </div>
        <footer className="quiz-navigation" aria-label="Điều khiển bài thi">
          <div className="quiz-exam-info"><span aria-hidden="true">▣</span><div><small>Đề thi · {topic.category}</small><strong>Môn: {topic.name}</strong></div></div>
          <nav className="quiz-navigation-center" aria-label="Chuyển câu hỏi">
            <button ref={paletteToggle} className="quiz-palette-toggle" aria-label="Mở danh sách câu hỏi" aria-expanded={mobileNavigationOpen} aria-controls="quiz-question-navigation" onClick={() => setMobileNavigationOpen(true)}>☰</button>
            <div className="quiz-nearby">{nearby.map(index => <button key={index} className={`quiz-step-number${numberClass(index)}`} aria-label={numberLabel(index)} aria-current={index === current ? 'step' : undefined} onClick={() => goToQuestion(index)}>{index + 1}</button>)}</div>
            <button className="quiz-nav-button quiz-nav-secondary quiz-nav-previous" onClick={() => goToQuestion(current - 1)} disabled={current === 0}><span aria-hidden="true">←</span> Câu trước</button>
            <div className="quiz-navigation-paws" aria-hidden="true"><PawPrint /><PawPrint /><PawPrint /></div>
            <button className="quiz-nav-button quiz-nav-next" onClick={() => goToQuestion(current + 1)} disabled={current === questions.length - 1}>Câu tiếp theo <span aria-hidden="true">→</span></button>
          </nav>
          <button className="quiz-nav-button quiz-submit quiz-submit-inline" disabled={practiceBusy} onClick={() => setShowConfirmSubmit(true)}>Nộp bài <span aria-hidden="true">↗</span></button>
        </footer>
      </div>

      {mobileNavigationOpen && <div className="quiz-palette-overlay" onClick={() => setMobileNavigationOpen(false)}>
        <div ref={palettePanel} className="quiz-palette-panel" role="dialog" aria-modal="true" aria-labelledby="quiz-palette-title" id="quiz-question-navigation" tabIndex={-1} onClick={event => event.stopPropagation()}>
          <div className="quiz-palette-heading"><div><h2 id="quiz-palette-title">Danh sách câu hỏi</h2><p>{answeredCount}/{questions.length} câu đã trả lời · {flaggedCount} câu đánh dấu</p></div><button className="quiz-drawer-close" aria-label="Đóng bảng câu hỏi" onClick={() => setMobileNavigationOpen(false)}>×</button></div>
          <nav className="quiz-question-list" aria-label="Điều hướng câu hỏi">{questions.map((item, index) => <button key={item.backendId} className={`quiz-question-number${numberClass(index)}`} aria-label={numberLabel(index)} aria-current={index === current ? 'step' : undefined} onClick={() => {goToQuestion(index); setMobileNavigationOpen(false);}}>{index + 1}</button>)}</nav>
          <div className="quiz-sidebar-legend"><span><i className="is-current" /> Đang chọn</span><span><i className="is-answered" /> Đã làm</span><span><i className="is-unanswered" /> Chưa làm</span><span><i className="is-flagged" /> Đánh dấu</span></div>
        </div>
      </div>}

      {showConfirmSubmit && <div className="quiz-modal-backdrop" onClick={() => setShowConfirmSubmit(false)}>
        <div ref={submitDialog} className="quiz-modal-card" role="dialog" aria-modal="true" aria-labelledby="quiz-submit-title" tabIndex={-1} onClick={event => event.stopPropagation()}>
          <img className="quiz-modal-cat" src="/images/cat-question-sticker.webp" alt="" width="74" height="74" />
          <h2 id="quiz-submit-title">Xác nhận nộp bài thi</h2><p>Kiểm tra lại bài làm trước khi nộp nhé!</p>
          <div className="quiz-modal-stats">{[['Tổng số',questions.length],['Đã làm',answeredCount],['Chưa làm',unansweredCount],['Đánh dấu',flaggedCount]].map(([label,count]) => <div className="quiz-modal-stat-box" key={label}><small>{label}</small><strong>{count}</strong></div>)}</div>
          {unansweredCount > 0 && <p className="quiz-submit-warning">Bạn vẫn còn câu hỏi chưa trả lời. Hãy kiểm tra lại trước khi nộp bài nhé!</p>}
          <div className="quiz-modal-actions"><button className="quiz-nav-button quiz-nav-secondary" onClick={() => setShowConfirmSubmit(false)}>Tiếp tục làm bài</button><button className="quiz-nav-button quiz-nav-next" onClick={() => void submitQuiz()} disabled={isSubmitting}>Xác nhận nộp bài</button></div>
        </div>
      </div>}
      {showExitConfirm && <div className="quiz-modal-backdrop" onClick={() => setShowExitConfirm(false)}>
        <div ref={exitDialog} className="quiz-modal-card" role="dialog" aria-modal="true" aria-labelledby="quiz-exit-title" tabIndex={-1} onClick={event => event.stopPropagation()}>
          <h2 id="quiz-exit-title">Rời khỏi bài thi?</h2><p>Tiến độ đã được lưu tạm trên trình duyệt. Bạn có thể quay lại làm tiếp.</p>
          <div className="quiz-modal-actions"><button className="quiz-nav-button quiz-nav-secondary" onClick={() => setShowExitConfirm(false)}>Ở lại làm tiếp</button><button className="quiz-nav-button quiz-nav-next" onClick={onBack}>Rời bài thi</button></div>
        </div>
      </div>}
    </StudyBackground>
  );
}
