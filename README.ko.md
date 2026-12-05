# 교육용 TC Bonder

[English README](README.md) · [Git 작업 절차](GIT_WORKFLOW.md)

TC 본딩의 진공 픽업, X/Y/θ 정렬, Z축 접근과 접촉, 온도·하중 입력, HOLD, 냉각, 릴리스를 실습하는 프로젝트다. v4.7은 **보기 → 조작하기 → 이해하기**를 지원한다. v5.0 목표는 **진단하기 → 최적화하기 → 검증하기**를 추가하는 것이다.

| 버전 | 범위 |
|---|---|
| v4.7 | Learn Mode, HMI, Macro–Micro 연동, 솔더 변형과 위험 표시 |
| v5.0 계획 | CAD/FEA 기반 모의 장비, 온도와 힘의 폐루프, 인터록·복구, 공정창·성능 비교 |

장비 설계는 프레임, X/Y/θ 스테이지와 비전, Z축, 로드셀 배치, 히터·툴·스테이지로 구성된다. v4.7은 6노드 열전달·엔탈피 모델과 범프당 하중 및 부피보존 압축 모델을 적용한다. v5.0은 모의 센서를 폐루프에 연결하고 HMI와 두 뷰를 하나의 상태 기록으로 동기화하는 구조다. [공통 인터페이스](docs/MODEL_INTERFACE.md)

Node.js 24와 WebGL 브라우저가 필요하다. 저장소에서 npm start 후 http://127.0.0.1:8000을 열거나, npm run build 후 simulator/dist/index.html을 연다. Three.js 0.155.0이 포함되어 있다. npm test로 원본 체크섬·레시피 4종·오프라인 빌드를 검사한다. 현재 자동 테스트 6개 통과와 오프라인 Chromium에서의 Learn 8단계 구동을 확인했다.

CAD/FEA 보고와 결과는 중간고사 근거로 추적한다. 실물 제작 여부, 실물과 제어기의 연동 및 실제 접합 품질 검증은 확인이 필요하다. 위험 팝업의 임계값·2,000개 접촉·5% 하중 분담은 기존 가정이다. [가정 등록부](docs/ASSUMPTIONS_REGISTER.csv) · [트러블슈팅 기록](docs/TROUBLESHOOTING.md) · [Issue 초안](docs/issues/README.md)

### WP03 시편 물리 모델

시편의 6개 열노드, 상변화, 압착 및 위험 분류는 [WP03 인수인계](models/wp03/HANDOFF_WP03.md)의 독립 ES 모듈을 사용한다. `npm test`로 원본 회귀 및 수치 시험, `node models/wp03/experiments.mjs`로 비교 CSV를 재현한다.

### WP05 Educational TC Bonder Simulator v5.0

`npm run build:v5` 후 `simulator/dist/v5/TC_Bonder_Simulator_v5_0.html`을 여세요. [사용 설명서](simulator/USER_MANUAL.md) 및 [WORK 06 인수인계](simulator/HANDOFF_WP05.md).

### WP04 정밀 제어

`npm run lab`을 실행해 로컬 주소에서 온도·하중 피드백을 비교한다. WORK 05 연동 API, 수치 시험과 재현 명령은 [WP04 인수인계](control/wp04/HANDOFF_WP04.md)에 있다.

## 제출 전 개정판

`node scripts/build-v5.mjs --revised`로 생성한 `simulator/dist/v5/TC_Bonder_Simulator_v5_0_Revised.html`을 WebGL 지원 Chromium에서 직접 연다. 기존 v5.0 OFFLINE 파일과 태그를 보존한다. Control Lab에서 검증 PID를 선택할 수 있고, Control과 Process Window에 CuCrZr 툴·15 mm 알루미나·150 W 상한의 개선 장비 프로필이 추가됐다. 재현 명령과 결과는 `validation/wp075`의 검토서, CSV와 실습 인수인계에 있다. 선정 레시피와 가동범위는 가상 시험이며 하드웨어 출시는 보류다. 원격 설정은 [GitHub 연결 절차](docs/GITHUB_FINAL_HANDOFF.md)를 따른다.
