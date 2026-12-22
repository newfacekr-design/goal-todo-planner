# GitHub 로그인 설정

## 1. GitHub OAuth App 만들기
1. <https://github.com/settings/developers> → **OAuth Apps** → **New OAuth App**
2. 입력
   - Application name: 원하는 이름
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/auth/github/callback`
3. **Register application** → **Client ID** 를 복사하고 **Generate a new client secret** 으로 Client Secret 을 만든다

OAuth App 하나에는 콜백 주소를 하나만 넣을 수 있으므로, 배포용은 따로 만든다.

## 2. 환경변수
`.env.example` 을 참고해 `.env.local`(또는 `.env`)에 넣고 서버를 다시 시작한다. 두 파일 모두 git 에 올라가지 않는다.

```
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
```

배포할 때는 `APP_URL=https://내-도메인` 도 꼭 넣는다. 콜백 주소를 만들고 쿠키에 `Secure` 를 붙일지 정하는 데 쓴다.

브라우저에서는 콜백 주소와 같은 `http://localhost:3000` 으로 연다. `127.0.0.1` 이나 네트워크 IP 로 열면 쿠키와 콜백 주소가 맞지 않아 로그인되지 않는다.

## 3. 로그인 기능 이전 데이터 옮기기
로그인을 넣기 전에 만든 데이터에는 주인(`user_id`)이 없어 **아무에게도 보이지 않는다**(지워진 것은 아니다). 내 계정으로 옮기려면:

1. 앱에 GitHub 으로 한 번 로그인한다
2. 미리보기 — 아무것도 쓰지 않고 옮길 개수만 보여준다
   ```
   npm run migrate:user-id -- --user <GitHub username>
   ```
3. 데이터베이스를 백업한 뒤 적용한다
   ```
   npm run migrate:user-id -- --user <GitHub username> --apply
   ```

여러 번 실행해도 결과가 같다. 이미 다른 주인이 있는 데이터와, 로그인한 뒤 새로 쓴 주간 메모는 덮어쓰지 않는다.

같은 주에 새 메모가 이미 있으면 옛 메모는 옮기지 않고 그 주를 알려 준다. 옛 메모는 `weekNotes` 컬렉션에 `_id` 가 주 시작일(예: `2026-12-14`)인 문서로 남아 있으니, MongoDB Compass 나 Atlas 에서 열어 필요한 내용을 앱에 옮겨 적는다.

## 문제 해결
- **redirect_uri 오류**: OAuth App 의 콜백 주소와 접속한 주소(또는 `APP_URL`)가 다르다
- **"GitHub 로그인이 설정되지 않았습니다"**: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` 중 빠진 것이 있다 (서버 로그에 이름이 나온다)
- **"GitHub 로그인에 실패했습니다"**: 서버 로그를 본다. Client Secret 이 틀렸거나 DB 에 연결하지 못한 경우다
