import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Topic } from "../data";
import {
  layNhomMon,
  type NhomMon,
  type AuthUser,
  type ChuDeThongKeDTO,
} from "../services/api";
import StudyChatWidget from "../components/StudyChatWidget";
import AnalyticsPrivacy from "../components/AnalyticsPrivacy";
import StudyBackground from "../components/StudyBackground";
import "./HomeScreen.css";
import "./HomeClosing.css";

interface Props {
  topics: Topic[];
  statistics: ChuDeThongKeDTO[] | null;
  currentUser: AuthUser | null;
  onStart: (topic: Topic) => void;
  onLeaderboard: () => void;
  onAdmin: () => void;
  onLogin: () => void;
  onLogout: () => void;
  xp: number;
  streak: number;
  onResults?: () => void;
  loadingTopics: boolean;
  topicsError: string | null;
  onRetryTopics: () => void;
}
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();
const scrollTo = (id: string) =>
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });

// Distribute each responsive row evenly instead of leaving one topic on its own.
function topicRowSize(total: number, index: number, maximum: number) {
  const rows = Math.ceil(total / maximum);
  const perRow = Math.floor(total / rows);
  return index < (total % rows) * (perRow + 1) ? perRow + 1 : perRow;
}

export default function HomeScreen({
  topics,
  statistics: raw,
  currentUser,
  onStart,
  onLeaderboard,
  onAdmin,
  onLogin,
  onLogout,
  xp,
  streak,
  onResults,
  loadingTopics,
  topicsError,
  onRetryTopics,
}: Props) {
  const [category, setCategory] = useState("Tất cả");
  const [search, setSearch] = useState("");
  const [groups, setGroups] = useState<NhomMon[]>([]);
  const [error, setError] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const searchForm = useRef<HTMLFormElement>(null);
  const chatContainer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const positionChat = () => {
      const chat = chatContainer.current;
      if (!chat) return;
      const launcherHeight = chat.querySelector('button')?.offsetHeight ?? 52;
      const bottom = window.innerHeight - 16;
      const targets = [searchForm.current, chat.parentElement?.querySelector('.home-closing-email')];
      const lift = targets.reduce((distance, target) => {
        const rect = target?.getBoundingClientRect();
        const overlaps = rect && rect.top < bottom && rect.bottom > bottom - launcherHeight;
        return Math.max(distance, overlaps ? bottom - rect.top + 12 : 0);
      }, 0);
      chat.style.setProperty('--home-chat-lift', `${lift}px`);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(positionChat);
    };
    const observer = new ResizeObserver(schedule);
    if (searchForm.current) observer.observe(searchForm.current);
    const hero = searchForm.current?.closest('main')?.querySelector('.home-hero');
    if (hero) observer.observe(hero);
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);
  useEffect(() => {
    if (loadingTopics) return;
    let alive = true;
    layNhomMon().then(
      (data) => {
        if (!alive) return;
        setGroups(data);
        setError("");
      },
      () => {
        if (alive) setError("Chưa tải được nhóm môn. Bạn vẫn có thể tìm theo tên chủ đề.");
      },
    );
    return () => {
      alive = false;
    };
  }, [loadingTopics]);
  const filtered = topics.filter(
    (t) =>
      (category === "Tất cả" || t.category === category) &&
      normalize(`${t.name} ${t.category}`).includes(normalize(search)),
  );
  const featureAction = currentUser?.vaiTro === "ADMIN" ? onAdmin : undefined;
  return (
    <StudyBackground className="home-page">
      <header className="home-header">
        <div className="home-header-inner">
          <a
            className="home-brand"
            href="#home-top"
            aria-label="Quiz ManhNhom – Trang chủ"
          >
            <img className="home-brand-cat" src="/images/cat-logo.png" alt="" width="48" height="48" />
            Quiz <b>ManhNhom</b>
          </a>
          <nav className="home-nav" aria-label="Menu chính">
            <a className="active" href="#home-top">
              Trang chủ
            </a>
            <a href="#home-discover">Khám phá đề thi</a>
            <button
              onClick={featureAction}
              disabled={!featureAction}
              title={
                featureAction
                  ? "Mở quản trị câu hỏi"
                  : "Tính năng USER tạo câu hỏi đang được chuẩn bị"
              }
            >
              Tạo câu hỏi
            </button>
            <button
              disabled
              title="Tính năng đề thi của USER đang được chuẩn bị"
            >
              Đề thi của tôi
            </button>
            <button
              onClick={onResults}
              disabled={!onResults}
              title="Kết quả lượt làm bài vừa hoàn thành"
            >
              Kết quả
            </button>
          </nav>
          <div className="home-account-actions">
            <button
              className="home-rank-button"
              onClick={onLeaderboard}
              aria-label="Bảng xếp hạng"
            >
              🏆 <span>Bảng xếp hạng</span>
            </button>
            {currentUser?.vaiTro === "ADMIN" && (
              <button onClick={onAdmin} aria-label="Quản trị" title="Quản trị">
                ⚙
              </button>
            )}
            <span className="home-xp" title="XP nhận được trong phiên này">
              ⚡ {xp.toLocaleString("vi-VN")} XP
            </span>
            <span
              className="home-streak"
              title="Số lượt hoàn thành trong phiên này"
            >
              🔥 {streak}
            </span>
            {currentUser ? (
              <div className="home-account">
                <button
                  aria-label="Tài khoản"
                  aria-expanded={accountOpen}
                  onClick={() => setAccountOpen(!accountOpen)}
                  className="home-avatar"
                >
                  {currentUser.hoTen?.trim().charAt(0) || "U"}
                </button>
                {accountOpen && (
                  <div className="home-account-menu">
                    <strong>{currentUser.hoTen}</strong>
                    <small>@{currentUser.username}</small>
                    <button onClick={onLogout}>Đăng xuất</button>
                  </div>
                )}
              </div>
            ) : (
              <button className="home-login" onClick={onLogin}>
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>
      <main id="home-top">
        <section className="home-hero" aria-labelledby="home-heading">
          <div className="home-hero-cats" aria-hidden="true">
            <img className="home-cat home-cat-blue" src="/images/cat-blue-eyes.jpg" alt="" fetchPriority="high" />
            <img className="home-cat home-cat-duo" src="/images/cat-duo.jpg" alt="" fetchPriority="high" />
          </div>
          <div className="home-container home-hero-inner">
          <div className="home-hero-copy">
            <span className="home-eyebrow">HỌC MÀ CHƠI · CHƠI MÀ HỌC</span>
            <h1 id="home-heading">
              <span className="home-heading-line">Hãy nói cho tôi nghe, tôi sẽ quên.</span>
              <span className="home-heading-line">Hãy dạy cho tôi, tôi có thể nhớ.</span>
              <span className="home-heading-line home-heading-accent">Hãy cho tôi tham gia, tôi sẽ học được.</span>
            </h1>
            <blockquote className="home-hero-quote">
              <p>Thiên tài chỉ có <strong>1%</strong> là cảm hứng<br />và <strong>99%</strong> là mồ hôi công sức.</p>
            </blockquote>
            <div className="home-hero-actions">
              <a className="home-primary" href="#home-discover">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-2.2 5.7a.7.7 0 0 0-1.1.6v7.4a.7.7 0 0 0 1.1.6l6-3.7a.7.7 0 0 0 0-1.2l-6-3.7Z" clipRule="evenodd" /></svg>
                Khám phá đề thi
              </a>
              {featureAction ? (
                <button className="home-outline" onClick={onAdmin}>
                  Quản lý câu hỏi
                </button>
              ) : (
                <a className="home-outline" href="#home-features">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20V8" /></svg>
                  Tìm hiểu tính năng
                </a>
              )}
            </div>
            <div className="home-benefits">
              <div>
                <i>▤</i>
                <span>
                  Nhiều
                  <br />
                  chủ đề
                </span>
              </div>
              <div>
                <i>✧</i>
                <span>
                  Đa dạng
                  <br />
                  câu hỏi
                </span>
              </div>
              <div>
                <i>♧</i>
                <span>
                  Học mọi lúc
                  <br />
                  mọi nơi
                </span>
              </div>
            </div>
          </div>
          </div>
        </section>
        <div className="home-container">
        <section className="home-search-section" aria-label="Công cụ tìm kiếm">
          <form
            ref={searchForm}
            className="home-search"
            onSubmit={(e) => {
              e.preventDefault();
              scrollTo("home-discover");
            }}
          >
            <span aria-hidden="true">⌕</span>
            <input
              aria-label="Tìm kiếm đề thi"
              placeholder="Tìm kiếm theo tên, môn học, chủ đề..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit">Tìm kiếm</button>
          </form>
          <div className="home-quick">
            <b>Gợi ý nhanh:</b>
            {topics.slice(0, 8).map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setSearch(t.name);
                  setCategory("Tất cả");
                  scrollTo("home-discover");
                }}
              >
                {t.name}
              </button>
            ))}
          </div>
        </section>
        <section id="home-discover" className="home-section">
          <div className="home-section-heading">
            <h2>🎓 Chủ đề nổi bật</h2>
            <button
              onClick={() => {
                setCategory("Tất cả");
                setSearch("");
              }}
            >
              Xem tất cả →
            </button>
          </div>
          {(loadingTopics || topicsError) && (
            <div className="home-data-status" role={topicsError ? "alert" : "status"}>
              <p>{loadingTopics ? "Đang tải chủ đề. Máy chủ có thể cần thêm thời gian để khởi động trong lần truy cập đầu." : topicsError}</p>
              {!loadingTopics && <button type="button" onClick={onRetryTopics}>Thử lại</button>}
            </div>
          )}
          {error && (
            <p role="alert" className="home-notice">
              {error}
            </p>
          )}
          <div className="home-categories" aria-label="Lọc nhóm môn">
            {["Tất cả", ...groups.map((g) => g.ten)].map((g) => (
              <button
                key={g}
                aria-pressed={category === g}
                onClick={() => setCategory(g)}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="home-topic-grid">
            {filtered.map((t, i) => (
              <div
                className={`home-topic-card home-tone-${i % 6}`}
                style={{
                  '--topic-desktop-columns': topicRowSize(filtered.length, i, 5),
                  '--topic-tablet-columns': topicRowSize(filtered.length, i, 3),
                  '--topic-mobile-columns': topicRowSize(filtered.length, i, 2),
                } as CSSProperties}
                key={t.id}
                tabIndex={0}
                onClick={() => onStart(t)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onStart(t);
                  }
                }}
                aria-label={`Làm bài ${t.name}`}
              >
                <span className="home-topic-icon" aria-hidden="true">
                  {t.emoji}
                </span>
                <h3>{t.name}</h3>
                <p>{t.questions} câu hỏi</p>
                <small>{t.category}</small>
                <span className="home-topic-arrow" aria-hidden="true">
                  ↗
                </span>
              </div>
            ))}
          </div>
          {!filtered.length && !loadingTopics && !topicsError && (
            <p className="home-empty" role="status">
              Không có chủ đề phù hợp. Hãy thử từ khóa hoặc nhóm môn khác.
            </p>
          )}
        </section>
        <section className="home-section">
          <div className="home-section-heading">
            <h2>🔥 Khám phá đề thi</h2>
            <a href="#home-discover">Xem tất cả →</a>
          </div>
          <div className="home-exam-grid">
            {topics.slice(0, 3).map((t, i) => (
              <article className="home-exam-card" key={t.id}>
                <div className="home-exam-heading">
                  <span className={`home-exam-icon home-tone-${i}`}>
                    {t.emoji}
                  </span>
                  <div>
                    <p className="home-exam-title">{t.name}</p>
                    <small>{t.category}</small>
                  </div>
                </div>
                <p>
                  ▤ {t.questions} câu hỏi ·{" "}
                  {t.choPhepXemDapAn
                    ? "Có chế độ luyện tập"
                    : "Ôn tập và kiểm tra kiến thức"}
                </p>
                <button className="home-primary" onClick={() => onStart(t)}>
                  Làm ngay →
                </button>
              </article>
            ))}
          </div>
        </section>
        <section id="home-features" className="home-section">
          <div className="home-section-heading">
            <h2>✦ Tính năng nổi bật</h2>
          </div>
          <div className="home-feature-grid">
            {[
              {
                icon: "▤",
                name: "Làm bài trắc nghiệm",
                description:
                  "Thử sức với các câu hỏi được chấm điểm trên hệ thống.",
                action: () => scrollTo("home-discover"),
                color: 0,
              },
              {
                icon: "✎",
                name: "Tạo câu hỏi",
                description: featureAction
                  ? "Tạo và quản lý câu hỏi trong trang Admin."
                  : "Không gian tạo câu hỏi cho USER đang được chuẩn bị.",
                action: featureAction,
                color: 1,
              },
              {
                icon: "▱",
                name: "Tạo đề thi",
                description: featureAction
                  ? "Cấu hình chủ đề và đề thi tại trang quản trị."
                  : "Tính năng tạo đề thi riêng cho USER đang được chuẩn bị.",
                action: featureAction,
                color: 3,
              },
              {
                icon: "↗",
                name: "Chia sẻ kiến thức",
                description: "Cùng khám phá, luyện tập và học hỏi mỗi ngày.",
                action: () => scrollTo("home-discover"),
                color: 4,
              },
            ].map((f) => (
              <button
                className={`home-feature-card home-tone-${f.color}`}
                key={f.name}
                disabled={!f.action}
                onClick={f.action}
              >
                <i>{f.icon}</i>
                <h3>{f.name}</h3>
                <p>{f.description}</p>
                <span>{f.action ? "Khám phá →" : "Đang chuẩn bị"}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="home-closing-banner" aria-labelledby="home-sharing-title">
          <div className="home-closing-banner-copy">
            <h2 id="home-sharing-title">Chia sẻ kiến thức – Lan tỏa giá trị</h2>
            <p>Khám phá các chủ đề, luyện tập để tiến bộ mỗi ngày!</p>
            <a className="home-primary" href="#home-discover">Bắt đầu ngay <span aria-hidden="true">→</span></a>
          </div>
          <div className="home-closing-banner-art" aria-hidden="true">
            <span className="home-closing-heart">♡</span>
            <span className="home-closing-spark">✦</span>
            <img src="/images/cat-sleep-books.webp" alt="" loading="lazy" width="520" height="290" />
          </div>
        </section>
        <section className="home-section home-closing-stats" aria-labelledby="home-stats-title">
          <div className="home-section-heading">
            <h2 id="home-stats-title"><svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="2" y="13" width="5" height="9" rx="2" /><rect x="9" y="8" width="5" height="14" rx="2" /><rect x="16" y="2" width="5" height="20" rx="2" /></svg>Thống kê nhanh</h2>
          </div>
          <div className="home-closing-stat-grid">
            {[
              { label: "Đề thi đã tạo", value: null, notice: "Chưa có dữ liệu thống kê đề thi đã tạo." },
              {
                label: "Câu hỏi",
                value: loadingTopics || topicsError ? null : topics.reduce((n, t) => n + t.questions, 0),
                notice: loadingTopics || topicsError ? "Chưa tải được dữ liệu câu hỏi." : undefined,
              },
              {
                label: "Lượt làm bài",
                value: raw && !topicsError ? raw.reduce((n, t) => n + t.luotChoi, 0) : null,
                notice: raw && !topicsError ? undefined : "Chưa tải được dữ liệu lượt làm bài.",
              },
              { label: "Nhiệm vụ hoàn thành", value: null, notice: "Hệ thống chưa có dữ liệu nhiệm vụ hoàn thành." },
            ].map((s, i) => (
              <div className={`home-closing-stat home-closing-stat-${i}`} key={s.label} title={s.notice}>
                <i aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                  {i === 0 ? <><rect x="7" y="3" width="18" height="26" rx="3" fill="currentColor" opacity=".18" /><path d="M12 10h8M12 16h8M12 22h6" /></> : i === 1 ? <><circle cx="16" cy="10" r="4" fill="currentColor" stroke="none" /><circle cx="6" cy="12" r="3" fill="currentColor" stroke="none" /><circle cx="26" cy="12" r="3" fill="currentColor" stroke="none" /><path d="M8 27v-3a8 8 0 0 1 16 0v3M2 26v-3a5 5 0 0 1 3-4M30 26v-3a5 5 0 0 0-3-4" /></> : i === 2 ? <path d="m6 16 7 7L27 8" /> : <path d="m16 3 4.1 8.2 9.1 1.3-6.6 6.4 1.6 9.1-8.2-4.3-8.2 4.3 1.6-9.1-6.6-6.4 9.1-1.3L16 3Z" fill="currentColor" stroke="none" />}
                </svg></i>
                <div>
                  <span>{s.label}</span>
                  <strong aria-label={s.value == null ? `${s.label}: chưa có dữ liệu` : undefined}>
                    {s.value == null ? "—" : s.value.toLocaleString("vi-VN")}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        </section>
        </div>
      </main>
      <footer className="home-closing-footer">
        <div className="home-container home-closing-footer-inner">
          <div className="home-closing-footer-cat" aria-hidden="true">
            <img src="/images/cat-graduate.webp" alt="" loading="lazy" width="280" height="210" />
          </div>
          <svg className="home-closing-paw home-closing-paw-left" viewBox="0 0 40 40" fill="currentColor" aria-hidden="true"><ellipse cx="20" cy="27" rx="10" ry="8" /><ellipse cx="7" cy="17" rx="4" ry="6" transform="rotate(-25 7 17)" /><ellipse cx="15" cy="9" rx="4" ry="6" /><ellipse cx="26" cy="9" rx="4" ry="6" /><ellipse cx="34" cy="18" rx="4" ry="6" transform="rotate(25 34 18)" /></svg>
          <a className="home-closing-email" href="mailto:quangmanh12082005@gmail.com">
            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="26" height="20" rx="3" /><path d="m4 8 12 10L28 8" /></svg>
            <span>quangmanh12082005@gmail.com</span>
          </a>
          <svg className="home-closing-paw home-closing-paw-right" viewBox="0 0 40 40" fill="currentColor" aria-hidden="true"><ellipse cx="20" cy="27" rx="10" ry="8" /><ellipse cx="7" cy="17" rx="4" ry="6" transform="rotate(-25 7 17)" /><ellipse cx="15" cy="9" rx="4" ry="6" /><ellipse cx="26" cy="9" rx="4" ry="6" /><ellipse cx="34" cy="18" rx="4" ry="6" transform="rotate(25 34 18)" /></svg>
          <svg className="home-closing-footer-wave" viewBox="0 0 1400 120" preserveAspectRatio="none" fill="none" aria-hidden="true"><path d="M0 100C180 55 230 45 380 62M1120 60c130-80 170 90 280 4" stroke="currentColor" strokeWidth="2.5" /></svg>
        </div>
        <div className="home-container home-closing-privacy">
          <details><summary>Tùy chọn thống kê truy cập</summary><AnalyticsPrivacy /></details>
        </div>
      </footer>
      <div className="home-chat" ref={chatContainer}><StudyChatWidget /></div>
    </StudyBackground>
  );
}
