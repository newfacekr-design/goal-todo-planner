import type { Metadata } from 'next';
import { Noto_Sans_KR } from 'next/font/google';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { THEME_COOKIE } from '../components/themeCookie';
import './globals.css';

// 빌드할 때 내려받아 직접 제공한다. 한글은 화면에 필요한 조각만 브라우저가 가져간다.
const sans = Noto_Sans_KR({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: '목표 · 할 일 플래너',
  description: '1년 목표, 주간 계획, 할 일을 하나로 연결해 관리합니다.',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // 고른 화면 모드를 서버에서 넣어야 새로고침 때 깜빡이지 않는다. 고른 적이 없으면 기기 설정을 따른다.
  const saved = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = saved === 'light' || saved === 'dark' ? saved : undefined;
  return (
    <html lang="ko" className={sans.variable} data-theme={theme}>
      <body>{children}</body>
    </html>
  );
}
