'use client';

import { THEME_COOKIE } from './themeCookie';

/** 지금 보이는 모드의 반대로 바꾸고 1년 동안 기억한다 */
function toggleTheme() {
  const root = document.documentElement;
  const current = root.dataset.theme ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = current === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
}

export function ThemeToggle() {
  return (
    <button type="button" className="quiet theme-toggle" aria-label="라이트·다크 모드 바꾸기" title="라이트·다크 모드 바꾸기" onClick={toggleTheme}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor" />
      </svg>
    </button>
  );
}
