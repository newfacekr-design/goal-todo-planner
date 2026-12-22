import { redirect } from 'next/navigation';
import { getCurrentUser } from '../../lib/auth';

const ERRORS: Record<string, string> = {
  config: 'GitHub 로그인이 설정되지 않았습니다. docs/GITHUB_OAUTH.md 를 보고 환경변수를 넣어 주세요.',
  denied: 'GitHub 로그인을 취소했습니다.',
  state: '로그인 요청이 만료되었거나 올바르지 않습니다. 다시 시도해 주세요.',
  github: 'GitHub 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  if (await getCurrentUser()) redirect('/');
  const { error } = await searchParams;
  return (
    <main className="login card">
      <h1>목표 · 할 일 플래너</h1>
      <p className="hint">내 목표와 할 일을 보려면 로그인하세요.</p>
      {error !== undefined && (
        <p className="error" role="alert">
          {ERRORS[String(error)] ?? ERRORS.github}
        </p>
      )}
      {/* Link 를 쓰면 미리 가져오기로 로그인 요청이 시작될 수 있어 일반 링크를 쓴다 */}
      <a className="button" href="/auth/github">
        GitHub 으로 로그인
      </a>
    </main>
  );
}
