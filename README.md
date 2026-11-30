# VocaWorld 공식 홈페이지

기존 게임 소개와 이미지를 유지하는 정적 사이트입니다. 개인정보처리방침과 이용약관은 로그인·결제·광고 없는 테스트 버전을 기준으로 작성한 **출시 전 초안**입니다. 서버 랭킹·게스트 인증은 도입 예정으로 구분했으며, 문서를 수정하는 것만으로 앱에 인증·서버 저장·삭제 기능이 구현되지는 않습니다.

웹 체험판은 Firebase 익명 인증과 공통 스카이로드 랭킹을 사용합니다. 아래의 기존 앱 정책 검토 메모와 웹 체험판의 구현 상태를 구분하고, 공개 정책의 내용·시행일은 실제 배포 범위에 맞춰 별도로 확인합니다.

## 로컬 빌드와 확인

Node.js 22 이상이 필요합니다. 외부 npm 의존성이나 설치 과정은 없습니다.

```powershell
# .env가 없는 새 환경에서만 복사
Copy-Item .env.example .env
npm.cmd run build
npm.cmd run preview
```

브라우저에서 `http://127.0.0.1:4173`을 엽니다. `/privacy.html`, `/terms.html`에서도 확인할 수 있습니다. Windows PowerShell에서는 실행 정책 변경 없이 `npm.cmd`를 사용합니다. 다른 환경에서는 `npm run build`, `npm run preview`를 사용하세요. 미리보기는 `dist`만 제공하며 `.env`를 공개하지 않습니다. HTML 원본을 직접 열면 빌드용 이메일 안내가 보이므로 빌드 결과로 확인하세요.

## 공개 연락처 설정

[.env.example](./.env.example)을 참고해 프로젝트 루트의 `.env`를 설정합니다.

| 환경변수 | 용도 |
| --- | --- |
| `PUBLIC_SUPPORT_EMAIL` | `vocaworld@pistrislabs.com` — 필수 지원 이메일 |
| `PUBLIC_COMPANY_NAME` | 실제 운영자 또는 사업자명 — 미확정 |
| `PUBLIC_REPRESENTATIVE` | 해당되는 경우 대표자명 — 미확정 |
| `PUBLIC_BUSINESS_REGISTRATION` | 해당되는 경우 사업자등록번호 — 미확정 |

빌드는 허용된 위 공개 필드만 HTML에 넣습니다. 이메일은 `mailto:` 링크로 출력되어 자바스크립트를 끈 브라우저에서도 사용할 수 있습니다. 공개 연락처는 비밀정보가 아닙니다. `.env` 자체는 Git과 배포 산출물에 포함하지 않습니다. 환경변수 변경 후에는 다시 빌드하세요. 같은 이름의 빌드 환경변수가 `.env`보다 우선합니다.

지원 주소 표시는 메일함을 생성하거나 DNS/MX, 메일 수신 서비스를 설정하지 않습니다. 실제 수신 여부는 사용하는 메일 서비스에서 확인해야 합니다.

## 배포

[vercel.json](./vercel.json)에 빌드 명령 `npm run build`와 출력 폴더 `dist`가 설정되어 있습니다. Vercel 프로젝트 환경변수에 `PUBLIC_SUPPORT_EMAIL=vocaworld@pistrislabs.com`을 등록하세요. 로컬 `.env`는 Git에 올라가지 않으므로 원격 빌드에는 별도 등록이 필요합니다. 다른 정적 호스팅도 **`dist` 내용만** 배포합니다. 소스 폴더 전체를 공개하지 마세요.

이 작업에서는 외부 배포를 수행하지 않았습니다. 스토어 등록 후 [script.js](./script.js)의 `storeUrl`에 실제 Play Store 링크를 넣습니다.

## 웹 체험판 게임: `/play`

홈페이지와 Unity 프로젝트는 별도 폴더여도 됩니다. Unity가 만든 **Web 릴리스 빌드**를 이 저장소로 가져오면 기존 Vercel 프로젝트의 `https://vocaworld.vercel.app/play`에서 실행됩니다. Node 미리보기 서버는 로컬 테스트에만 사용하며 배포 후에는 켜 둘 필요가 없습니다.

1. Unity에서 `WebRelease - Vercel` Build Profile을 선택합니다. 프로젝트의 `Tools > Web Trial > Build Vercel Release` 메뉴로 빌드하면 `Build/WebTrialRelease`에 결과가 생성됩니다. 프로필은 **Development Build 끔 / Compression Format Gzip / Decompression Fallback 끔 / Name Files As Hashes 켬**으로 설정합니다.
2. 이 웹 프로젝트 폴더에서 Unity 출력 경로를 지정해 가져옵니다. `index.html`이 들어 있는 폴더를 전달합니다.

   ```powershell
   npm.cmd run import:game -- "C:/Users/presi/Desktop/project/unity/wordworld/Build/WebTrialRelease"
   npm.cmd run test:game
   npm.cmd run build
   npm.cmd run preview
   ```

3. `http://127.0.0.1:4173/play`에서 플레이·사운드·닉네임·점수 저장·랭킹·다시하기를 확인합니다. 로컬 주소와 배포 도메인은 서로 다른 브라우저 저장소를 사용하므로 로컬 테스트 UID와 공개 사이트 UID가 달라도 정상입니다.
4. 변경한 스크립트·설정과 **`game/` 폴더 전체**를 이 웹 저장소에 커밋하고 기존 Vercel 프로젝트가 연결된 브랜치로 푸시합니다. 기존 Git 연동이 설정되어 있으면 Vercel이 `npm run build`를 실행해 배포합니다. `dist/`는 커밋하지 않습니다. Vercel 연결이 없는 환경에서는 기존 `vocaworld` 프로젝트로 연결한 뒤 CLI `vercel`로 Preview 배포를 먼저 확인하고, `vercel --prod`로 공개합니다. 새 프로젝트를 만들면 기존 도메인에 반영되지 않습니다.
5. 공개 `https://vocaworld.vercel.app/play`에서 다시 확인합니다. Firebase는 기존 프로젝트의 웹 인증·함수를 사용합니다. 인증 도메인이나 API 키의 HTTP referrer 제한을 사용 중이면 이 공개 도메인이 허용되어 있어야 합니다. 기능 변경 없이 게임 파일만 교체할 때는 Firebase Functions를 다시 배포하지 않아도 됩니다.

`import:game`은 배포 가능한 파일을 검증한 뒤 이전 `game/` 내용을 교체합니다. 개발 빌드, 누락된 자산, 잘못된 gzip/wasm 파일, 해시 없는 핵심 파일은 거절합니다. 루트 파일은 `index.html`만 가져오며 `Build`, `TemplateData`, 선택적 `StreamingAssets`의 런타임 자산만 복사합니다. 디버그 심볼·프로파일러·Unity 메타 파일과 `.env`는 포함하지 않습니다. Firebase 웹 공개 설정은 게임에 포함될 수 있지만 서비스 계정 키나 서버 비밀 값은 넣으면 안 됩니다.

[build.mjs](./scripts/build.mjs)는 게임 시작 페이지를 `dist/play.html`로 만들고 `<base href="/game/">`를 추가합니다. Unity loader가 문서 URL을 직접 기준으로 삼는 경우에도 대응하도록 `buildUrl`과 `streamingAssetsUrl`을 `/game/Build`, `/game/StreamingAssets`로 지정합니다. 따라서 `/play`에서 직접 접속하거나 새로고침해도 Unity의 `Build`·`TemplateData`·`StreamingAssets` 경로가 올바르게 해석됩니다. 게임 자산은 `dist/game/`으로 복사하며 홈페이지의 기존 경로는 유지합니다. 가져온 게임이 없으면 홈페이지만 빌드합니다.

[vercel.json](./vercel.json)과 [preview.mjs](./scripts/preview.mjs)는 `.js.gz`, `.wasm.gz`, `.data.gz`의 `Content-Encoding: gzip`과 원래 파일 형식의 `Content-Type`을 설정합니다. 해시 이름의 핵심 게임 파일은 장기 캐시하고 시작 HTML·loader·템플릿 파일은 다시 검증하도록 설정합니다. 갱신할 때는 항상 Unity에서 다시 빌드한 폴더 전체를 가져오세요. 서로 다른 빌드의 파일을 섞거나 `dist`만 수동으로 수정하지 않습니다.

개발 기능 추가 전이나 내보내기 흐름 수정 후에는 `npm.cmd run test:game`을 실행합니다. 작은 임시 빌드로 가져오기·잘못된 빌드 거절·기존 릴리스 보존·`/play` 응답·gzip/wasm 헤더·파일 노출 방지를 검사합니다.

2026-11-30 배포 준비: 실제 Unity 릴리스 런타임 파일 18개(56,705,153바이트)를 `game/`에 가져왔습니다. 가져오기·경로 테스트 4개와 사이트 빌드가 통과했고, 로컬 `/play`의 게임 화면, gzip/wasm 응답 헤더와 `ensureWebGuestProfile` HTTP 200을 확인했습니다. 이 준비 작업에서는 커밋·푸시하지 않았습니다. 공개 도메인 검증은 기존 연결 브랜치에 푸시한 뒤 수행합니다.

## 최종 약관·처리방침 확정에 필요한 정보

- 실제 운영자명과 개인정보 보호 담당자/부서, 시행일, 테스트 대상 연령. 이메일 도메인만으로 운영자명을 추정하지 않습니다.
- 이번 배포에서 서버 랭킹·게스트 인증을 실제로 제공하는지. 현재 확인한 Unity 코드는 로컬 랭킹 표시와 Firebase 초기화까지이며 서버 인증·저장 구현은 별도입니다.
- 게스트 ID와 인증 방식, 공개 별명, 랭킹 항목, 하트 서버 관리 여부. 오답 기록은 우선 기기 내 보관, 크리스탈 서버 저장은 기능 도입 후 검토하는 초안입니다.
- 항목별 처리 목적·법적 근거·보유 기간, 테스트 종료 후 삭제 시점, 백업 삭제 주기, 게스트 소유 확인과 삭제 요청 절차.
- 인증·DB·호스팅·메일·분석·오류 수집 업체의 실제 계약 주체, 처리 국가, 위탁 업무 및 국외 이전 세부사항. DB 리전만으로 전체 서비스의 처리 국가를 확정하지 않습니다.
- Firebase Analytics·Crashlytics SDK가 포함되어 있으므로 배포 빌드의 자동 수집, 광고 ID 관련 설정과 콘솔 보관 기간을 확인합니다. 사용하지 않을 SDK는 앱에서 실제로 제거/비활성화해야 하며, 문서에서 “미사용”이라고 쓰는 것만으로 비활성화되지 않습니다.
- 대상 연령에 따른 법정대리인 동의 및 앱 마켓 아동 정책 적용 여부, 랭킹 공개 안내, 실제 권리 행사 경로.

위 정보와 배포 앱의 동작을 일치시킨 뒤 초안 표시를 제거하고 시행일을 입력합니다. 앱 마켓의 데이터 안전/앱 개인정보 공개 항목도 동일하게 작성합니다. 향후 로그인·결제·광고·클라우드 오답 동기화 도입 전에 해당 처리 내용을 개정합니다.

## 확인한 공식 자료

- [Firebase Unity 게스트 인증과 기존 계정 연결](https://firebase.google.com/docs/auth/unity/anonymous-auth)
- [Android 식별자 사용 가이드](https://developer.android.com/identity/user-data-ids)
- [Firebase Analytics 수집 제어](https://firebase.google.com/docs/analytics/android/configure-data-collection)
- [Firebase 개인정보 처리 안내](https://firebase.google.com/support/privacy)
- [개인정보 보호법 제30조](https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1006185717)
