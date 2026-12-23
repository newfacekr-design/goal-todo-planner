'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { usePlanner } from '../store/usePlanner';
import { ThemeToggle } from './ThemeToggle';

const NAV = [
  { href: '/', label: '대시보드' },
  { href: '/goals', label: '1년 목표' },
  { href: '/week', label: '주간 계획' },
  { href: '/tasks', label: '전체 할 일' },
];

interface Props {
  user: { username: string; avatarUrl: string };
  children: ReactNode;
}

export function Shell({ user, children }: Props) {
  const pathname = usePathname();
  const { loadState, loadError, syncError, load, dismissSyncError } = usePlanner();

  useEffect(() => {
    if (usePlanner.getState().loadState === 'idle') void load();
  }, [load]);

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <h1>목표 · 할 일 플래너</h1>
          <nav>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={pathname === n.href ? 'page' : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          {/* 일반 폼 전송: 페이지를 새로 열어 메모리에 남은 이 사용자의 데이터도 지운다 */}
          <form className="account" action="/auth/logout" method="post">
            {/* eslint-disable-next-line @next/next/no-img-element -- GitHub 이 이미 작은 크기로 준다 */}
            <img src={user.avatarUrl} alt="" width={28} height={28} />
            <span>{user.username}</span>
            <ThemeToggle />
            <button className="quiet">로그아웃</button>
          </form>
        </div>
      </header>
      {syncError && (
        <div className="banner" role="alert">
          {syncError}
          <button className="ghost" onClick={dismissSyncError}>
            닫기
          </button>
        </div>
      )}
      <main>
        {loadState === 'ready' ? (
          children
        ) : loadState === 'error' ? (
          <div className="card section error-card" role="alert">
            <p className="error">데이터를 불러오지 못했습니다: {loadError}</p>
            <button onClick={() => void load()}>다시 시도</button>
          </div>
        ) : (
          <p className="hint">불러오는 중…</p>
        )}
      </main>
    </>
  );
}
