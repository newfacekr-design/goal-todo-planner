# 목표 · 할 일 플래너 — 구현 구조 (현재 코드 기준)

요구사항: `docs/PRD.md`. 이 문서는 실제 코드의 구조를 적는다. 2026-12-21 첫 구현 때의 사본은 `docs/CLAUDE-261221.md`, 계획 사본은 `docs/PLAN-261221.md`.

## 스택
- Next.js 16 (App Router) + TypeScript, React 19
- MongoDB (공식 `mongodb` 드라이버), 요청 검증은 zod
- 클라이언트 상태 Zustand, 드래그앤드랍 dnd-kit
- 테스트: Vitest(도메인 + API, mongodb-memory-server), Playwright(e2e)

## 실행
- `npm run dev:local` — MongoDB 설치 없이 실행. mongodb-memory-server 가 mongod 를 띄우고 데이터는 `.data/db` 에 남는다
- `npm run dev` — `.env.local` 의 `MONGODB_URI`(필수), `MONGODB_DB`(기본 `planner`) 사용. GitHub 로그인에 `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` 도 필요하다. 예시는 `.env.example`, 만드는 방법은 `docs/GITHUB_OAUTH.md`
- `npm test` — 단위·API 테스트 (첫 실행 때 mongod 바이너리를 내려받음)
- `npm run e2e` — Playwright. 임시 DB + 개발 서버(포트 3199) + 가짜 GitHub(포트 3198, `e2e/fake-github.ts`)을 스스로 띄운다
- `npm run migrate:user-id` — 로그인 이전 데이터를 한 사용자에게 넘긴다 (기본은 미리보기)
- `npm run typecheck`, `npm run lint`, `npm run build`

## 구조
- `src/domain/` — 순수 업무 규칙. 주간 목표 최대 5개, 1년 목표 연결 필수, 삭제 시 연결 해제, 진행률, 주(월요일 시작, 로컬 시간) 계산. 클라이언트와 서버가 같이 쓴다
- `src/domain/recurrence.ts` — 반복 할 일(주마다 한 번 펼침, 펼친 주는 materializedWeeks 에 기록해 지운 할 일을 되살리지 않음)과 미완료 이월(미완료·비반복만, 요일·주간 목표 연결 해제). `filter.ts` — 전체 할 일 검색·필터
- `src/lib/` — 서버 전용. `mongo.ts`(연결 캐시·인덱스), `repo.ts`(컬렉션 읽기/쓰기, domain 으로 검증), `schemas.ts`(요청 형식), `http.ts`(오류 → 상태 코드)
- 로그인: `github.ts`(OAuth state + PKCE), `auth.ts`(세션, `requireUser`, `getUserDb`), `userDb.ts`(한 사용자의 문서만 보이는 Db). `src/app/auth/` — `GET /auth/github`, `GET /auth/github/callback`, `POST /auth/logout`
- `src/app/(app)/` — 로그인해야 보이는 화면. 로그인 화면은 `src/app/login/`
- `src/app/api/` — REST(로그인하지 않으면 401): `GET /api/planner`, `POST /api/{three-year-goals,year-goals,week-goals,tasks,recurrences}`, `PATCH|DELETE /api/{...}/[id]`(반복은 DELETE 만), `PATCH /api/week-notes/[weekStart]`, `POST /api/recurrences/[id]/materialize` {weekStart} → {recurrence, created}, `POST /api/tasks/carry-over` {from, to} → {movedIds}
- `src/app/globals.css` — 화면 스타일 전부. 색·간격·그림자는 맨 위 변수로만 쓴다. 색은 `light-dark(라이트, 다크)`
- 화면 모드: 기기 설정을 따르고, `ThemeToggle` 로 고르면 `theme` 쿠키에 남아 `src/app/layout.tsx` 가 `<html data-theme>` 로 넣는다
- `src/store/usePlanner.ts` — 낙관적 갱신: domain 으로 먼저 화면에 반영하고, 저장은 대기열로 순서대로 보낸다. 저장이 실패하면 배너를 띄우고, 대기 중인 저장이 없을 때 서버 상태를 다시 불러온다. id 는 클라이언트가 `crypto.randomUUID()` 로 만들어 `_id` 로 저장
- `src/components/` — 화면. `views/` 는 페이지 단위(`/`, `/goals`(3년·1년 목표), `/week?w=YYYY-MM-DD`(반복·이월 포함), `/tasks?q=&status=&priority=&due=`(검색·필터))

## 규칙
- 업무 규칙은 `src/domain/` 에만 둔다. API 는 형식(zod)만 따로 검사하고 규칙은 domain 함수를 다시 부른다
- 컬렉션: `threeYearGoals`, `yearGoals`(threeYearGoalId), `recurrences`, `weekGoals`, `tasks`(recurrenceId), `weekNotes`(`_id` = 주 시작일). 새 필드가 없는 예전 문서는 읽을 때 null 로 채운다
- PATCH 스키마에 zod `.default()` 를 쓰지 않는다: Zod 4 는 partial 안의 기본값도 채워 보내지 않은 필드를 덮어쓴다
- 사용자 격리: 위 컬렉션의 모든 문서에 `user_id`(GitHub 숫자 id, 문자열)가 있다. API 는 `getDb()` 가 아니라 `getUserDb()` 를 쓴다. `repo.ts` 는 사용자를 모르고, `userDb` 가 조건과 저장 문서에 user_id 를 넣는다. repo 에서 새 컬렉션 메서드를 쓰려면 `userDb.ts` 에도 추가해야 한다(없으면 오류)
- `weekNotes` 의 실제 `_id` 는 `user_id:주 시작일` (userDb 가 변환)
- `users`(`_id` = GitHub id, username, avatar_url), `sessions`(`_id` = 토큰의 SHA-256, 30일 뒤 만료). GitHub 토큰은 저장하지 않는다
- 새 페이지는 `(app)` 안에 두고 `await requireUser()` 를 부른다 (레이아웃은 화면 이동 때 다시 실행되지 않는다)

## 변경 기록
- 2026-12-21: 첫 구현 (Next.js 16 + MongoDB, PRD P0·P1)
- 2026-12-21: 기능 4개 추가 — 3년 목표(1년 목표에 선택 연결, 할 일 경로 주간›1년›3년), 반복 할 일(매주 고른 요일, 이번 주 이후에만 자동 생성), 전체 할 일 검색·필터(/tasks, 조건은 URL 유지), 지난 주 미완료 이월. 같은 작업 중 Zod 4 PATCH 기본값 버그(제목만 수정해도 설명이 지워짐)를 고침
- 2026-12-22: GitHub OAuth 로그인과 사용자별 데이터 격리 추가 (`docs/LOGIN.md`). CRUD 로직(`repo.ts`, `domain/`)은 바꾸지 않음
