# Squad Lab 개발 인계

2026년 12월 16일 기준. [작업 지침](AGENTS.md)을 먼저 읽는다. **개인용 설치에 `HANDOFF.local.md`가 있으면 다음으로 그 파일을 읽는다.** 로컬 수집 현황, 실행 중인 작업과 종료 후 검증 절차는 거기에 있다. 공개 저장소만 복제한 환경에서는 아래 가상 데모로 시작한다.

## 현재 범위

공식 스쿼드 메이커의 편집 흐름에 역할별 조건 검색과 빈자리 자동완성을 더한 비공식 도구다. 공개 대상은 MIT 코드와 직접 만든 가상 예제다. [README.md](README.md)에 사용 예시와 동작 기준이 있다. [배포 검토](DEPLOYMENT.md)는 참고 자료이며 호스팅은 보류 중이다.

| 변경할 영역 | 먼저 볼 파일 | 확인할 동작 |
|---|---|---|
| 화면과 저장 | [index.html](demo/index.html), [app.js](demo/app.js), [style.css](demo/style.css) | 13개 포메이션, 선발·후보, 강화·시즌, 드래그, 저장·복원, 실행 취소 |
| 검색 | [search.js](demo/search.js), [search-filter.js](demo/search-filter.js), [search.css](demo/search.css) | 역할 조건, 일반 필터, 정렬과 더 보기, 동일 선수 접기 |
| 포메이션 및 자동완성 | [rules.js](demo/rules.js) | 선발 급여, 후보 포함 BP, 양발·금특·팀컬러, 동일 인물 중복 방지 및 수동 배치 보존 |
| 능력치 | [team-colors.js](demo/team-colors.js) | 소속·강화·특성 보너스, 배치 위치별 OVR, 필드 평균과 미리보기 |
| 가격 | [market.js](demo/market.js), [market.css](demo/market.css) | BP 단위 입력, 미등록 시세, 스쿼드와 선수별 7일 그래프 및 날짜별 누락 처리 |
| 비교·공유 | [compare.js](demo/compare.js), [share.js](demo/share.js), [squad-image.js](demo/squad-image.js), [tools.css](demo/tools.css) | 비교창 강화 독립, 공유 코드 검증과 적용 전 미리보기, 후보 포함 PNG |
| 로딩과 배포 파일 | [boot.js](demo/boot.js), [sample.js](demo/sample.js), [build.mjs](scripts/build.mjs) | 개인 모드와 공개 예제 분리, 정적 파일 허용 목록 |

## 검증 순서

저장소 루트에서 Node.js 22 이상을 사용한다. npm 설치는 필요 없다.

```sh
git status -sb
git log -5 --oneline
node --test demo/*.test.js
node scripts/build.mjs
node scripts/check-public.mjs
node scripts/benchmark.mjs
```

1. 공개 환경은 `dist/index.html`로 확인한다. 소스 폴더에서는 `demo/index.html?sample`로 가상 모드를 지정할 수 있다. 가상 구단 3개, 선수 48명, 카드 96장이 기준이다. 현재 빌드는 정적 파일 15개이며 로컬 로더·실데이터·시세 서비스 연결 정보가 없어야 한다.
2. [윙 검색 예시](README.md#윙-두-명-중-한-명은-양발이어야-한다면)로 특성 OR, 두 번째 윙의 양발 제한, 중복 방지를 확인한다. 자동완성 후 수동 배치와 급여를 확인하고 실행 취소한다.
3. 강화를 변경한 뒤 검색 순서, 미리보기, 배치 후 스탯과 시세가 같은 등급을 쓰는지 본다. 특성 팀컬러를 바꿔도 같은 선발의 실제 보너스가 강제로 바뀌면 안 된다.
4. 좁은 화면에서는 상세창의 스크롤, 시세 그래프의 날짜 선택, 삭제·실행 취소를 확인한다. 테스트용 스쿼드를 저장하고 새로고침해 복원한다.
5. 한강 시티 예시에서 예산 1,490만 BP로 자동완성이 실패해도 선발 9명이 유지돼야 한다. 1,720만 BP로는 11명, 총 1,715만 BP가 된다. 후보를 추가하면 예산 잔액도 줄어야 한다.
6. 같은 선수의 시즌과 강화를 비교하되 편집 중인 선수는 바뀌지 않아야 한다. 다른 명단의 공유 코드와 잘못된 입력은 거부하고 정상 코드는 적용 후 취소한다. PNG의 선발·후보와 OVR을 대조한다.

## 한계와 후속 작업

- 자동완성은 작은 조합을 전부 검사한다. 큰 조합에서는 후보를 줄이고 두 자리씩 급여를 다시 배분하므로 전역 최적값은 보장하지 않는다.
- OVR과 팀컬러 동점 처리 규칙은 공식 웹의 관측값을 바탕으로 추정했다. 실제 게임 클라이언트 전체에 대한 일치 보장은 없다.
- [검사 워크플로](.github/workflows/check.yml)는 테스트와 공개 빌드를 검사하며 배포 작업이 없다. 실제 서비스 데이터로 수행한 검증과 배포 진행 상황은 개인용 문서에만 기록한다.
- 링크에는 명단, 전술과 역할 조건이 포함된다. 예산, 제목, 보관함, 구독 정보는 제외한다. 로컬 주소는 공유 코드만 제공한다. 훈련 코치와 획득 특성 적용은 범위에서 제외했다.
