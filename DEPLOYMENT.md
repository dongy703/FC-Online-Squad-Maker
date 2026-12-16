# 공개 데모 배포 검토

**2026년 12월 16일 현재 실제 배포는 보류 중입니다.** 이 문서의 비교와 빌드 절차는 가상 데모에 적용합니다. 개인용 설치와 데이터는 분리합니다.

2026년 12월 13일 기준. 정적 HTML, CSS, JavaScript만 제공하는 이 프로젝트에는 **Cloudflare Workers Static Assets**를 추천합니다. [Cloudflare의 정적 HTML 안내](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/)도 신규 사이트에는 이 경로를 권장합니다. 이 문서는 배포 방법을 비교하며 배포를 실행하지 않습니다.

| 후보 | 적합한 경우 | 무료 범위와 확인할 점 |
| --- | --- | --- |
| Cloudflare Workers Static Assets | 방문자가 늘어도 정적 파일 요청 비용을 단순하게 유지하고 싶을 때 | [정적 파일 요청은 무료·무제한](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)입니다. Free 기준 [파일 2만 개, 파일당 25 MiB](https://developers.cloudflare.com/workers/platform/limits/)이고 [빌드 시간은 월 3,000분](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)입니다. 서버 코드를 추가하면 별도 과금 기준이 적용됩니다. |
| Vercel Hobby | GitHub 브랜치별 화면을 빠르게 검토할 때 | [Git 연동 미리보기](https://vercel.com/docs/git)를 지원합니다. [Hobby](https://vercel.com/docs/plans/hobby)는 개인 비상업 프로젝트용입니다. 수익화나 팀 운영 전 플랜 조건을 재검토하세요. |
| GitHub Pages | GitHub 계정 하나로 공개 포트폴리오를 관리할 때 | [게시 사이트 1 GB, 월 대역폭 100 GB 소프트 제한](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)이 있습니다. 프로젝트 하위 경로에서도 상대경로가 작동해야 합니다. |
| Cloudflare Pages | 기존 Pages 프로젝트의 배포 방식을 유지할 때 | [Free 기준 월 500빌드, 파일당 25 MiB](https://developers.cloudflare.com/pages/platform/limits/)입니다. |

## 공통 빌드

1. 공개 저장소를 깨끗하게 복제합니다. Node.js 22 이상에서 `node --test demo/*.test.js`를 실행합니다.
2. `node scripts/build.mjs`를 실행하고 `node scripts/check-public.mjs`로 파일 참조·외부 요청 코드·예제 데이터를 검사합니다. 출력 디렉터리는 `dist/`입니다.
3. `dist/index.html`에서 가상 선수 표시, 검색, 배치, 예산, 비교, PNG 저장, 공유 코드와 새로고침 후 복원을 확인합니다. 브라우저의 외부 요청이 없는지도 점검합니다.
4. 게시 전 출력 파일 목록을 확인합니다. **공개 대상은 `dist/`만**입니다. 개인용 파일, DB, 외부 이미지와 글꼴은 포함하지 않습니다.

## 호스트별 설정

- **Workers**에서 [정적 에셋 디렉터리](https://developers.cloudflare.com/workers/static-assets/)를 `./dist`로 지정합니다. [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)를 연결하면 비프로덕션 브랜치에서 미리보기를 확인할 수 있습니다.
- **Vercel**에서는 [빌드 설정](https://vercel.com/docs/deployments/configure-a-build)의 Build Command를 `node scripts/build.mjs`, Output Directory를 `dist`로 지정합니다. Pages에서도 같은 출력 디렉터리를 사용합니다.
- **GitHub Pages**에서는 [GitHub Actions 방식](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)을 선택하고 `dist/`만 아티팩트로 업로드합니다.

저장한 스쿼드는 브라우저의 출처별 저장소에 남습니다. 미리보기 URL, 정식 도메인, 로컬 파일 사이에서 자동으로 이전되지 않습니다.
