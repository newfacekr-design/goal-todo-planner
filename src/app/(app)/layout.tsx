import type { ReactNode } from 'react';
import { Shell } from '../../components/Shell';
import { requireUser } from '../../lib/auth';

/** 로그인해야 보이는 화면들의 공통 틀 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { username, avatarUrl } = await requireUser();
  return <Shell user={{ username, avatarUrl }}>{children}</Shell>;
}
