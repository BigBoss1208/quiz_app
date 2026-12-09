import type { ReactNode } from 'react';
import './StudyBackground.css';

interface Props {
  children: ReactNode;
  className?: string;
}

/** Shared login palette, with decoration kept behind the page's interactive content. */
export default function StudyBackground({ children, className = '' }: Props) {
  return (
    <div className={`study-page ${className}`}>
      <div className="study-background" aria-hidden="true">
        <span className="study-glow study-glow-purple" />
        <span className="study-glow study-glow-coral" />
        <span className="study-glow study-glow-teal" />
        <span className="study-decoration study-star">⭐</span>
        <span className="study-decoration study-gamepad">🎮</span>
        <span className="study-decoration study-fire">🔥</span>
        <span className="study-decoration study-lightning">⚡</span>
        <svg className="study-decoration study-paw" viewBox="0 0 48 48" fill="currentColor">
          <ellipse cx="10" cy="18" rx="5" ry="7" transform="rotate(-24 10 18)" />
          <ellipse cx="20" cy="10" rx="5" ry="7" transform="rotate(-8 20 10)" />
          <ellipse cx="31" cy="11" rx="5" ry="7" transform="rotate(15 31 11)" />
          <ellipse cx="40" cy="21" rx="5" ry="7" transform="rotate(27 40 21)" />
          <path d="M12 35c0-5 4-7 7-12 3-5 8-5 11 0 3 5 7 7 7 12 0 7-7 8-12 5-6 3-13 2-13-5Z" />
        </svg>
      </div>
      {children}
    </div>
  );
}
