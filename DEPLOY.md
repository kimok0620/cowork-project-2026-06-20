# 테스트 배포 가이드 (Cloudflare Workers)

지금까지 만든 것: **공개 사이트 + 관리자 로그인**. 이걸 Cloudflare에 올려 운영 URL로 확인합니다.
(관리자 상세 기능은 다음 단계에서 추가)

폴더: `cowork-project-2026-06-20/cloudflare`

---

## 준비물 1 — Supabase DB 접속 문자열

1. Supabase 대시보드 → 프로젝트 **cowork-project-2026-06-20** 접속
2. 상단의 **Connect** 버튼 클릭
3. **Connection string → "Transaction pooler"** (포트 6543) 선택
4. 표시된 문자열을 복사. 형태:
   ```
   postgresql://postgres.hnwykzbebkxlaetgmsyr:[YOUR-PASSWORD]@aws-0-ap-northeast-2.pooler.supabase.com:6543/postgres
   ```
5. `[YOUR-PASSWORD]` 부분에 DB 비밀번호를 넣습니다.
   - 비밀번호를 모르면: Settings → Database → **Reset database password** 로 새로 발급

> ⚠️ 이 문자열은 비밀값입니다. 코드나 깃허브에 올리지 말고, 아래 `wrangler secret` 로만 등록하세요.

---

## 배포 단계 (본인 컴퓨터에서)

`cloudflare` 폴더에서 터미널을 열고 순서대로 입력:

```bash
npm install
npx wrangler login          # 브라우저가 열리면 Cloudflare 로그인·허용
npx wrangler secret put DATABASE_URL   # 위에서 만든 접속 문자열 붙여넣기 + Enter
npx wrangler deploy
```

배포가 끝나면 `https://cowork-project-2026-06-20.<계정>.workers.dev` 형태의 **운영 URL**이 출력됩니다.

---

## 확인

- 공개 사이트: `https://...workers.dev/`
- 관리자 로그인: `https://...workers.dev/admin.html`
  - 계정 `super@yeojeong.test` / 비밀번호 `admin123`
  - (로그인까지 동작. 관리자 메뉴 일부는 "이전 작업 중" 표시 — 정상)

---

## 자동 배포(다음 단계)

테스트가 잘 되면, GitHub 저장소를 Cloudflare에 연결해 `git push` → 자동 배포로 전환합니다.
