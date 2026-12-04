# WP05 인수인계 · Simulator v5.0

단일 파일 TC_Bonder_Simulator_v5_0.html과 소스 저장소를 제공한다. 배포 파일은 Node나 인터넷 없이 WebGL 지원 Chromium에서 열 수 있다. 저장소에는 v4.7 baseline과 WP01–WP05 이력이 있다.

| 대상 | 파일 |
|---|---|
| 실행 방법 | [USER_MANUAL.md](USER_MANUAL.md), [LAB_GUIDE.md](LAB_GUIDE.md) |
| 연결 구조 | [SOFTWARE_ARCHITECTURE.md](SOFTWARE_ARCHITECTURE.md), [run.mjs](src/v5/run.mjs) |
| 검증 | [SIMULATOR_TEST_REPORT.md](SIMULATOR_TEST_REPORT.md), [브라우저 회귀](../validation/browser-wp05.py), [수치 회귀](../validation/tests/simulator-v5.test.mjs) |
| 시연 화면 | [Learn](screenshots/01_LEARN.png), [Control](screenshots/02_CONTROL.png), [Window](screenshots/03_PROCESS_WINDOW.png), [Troubleshooting](screenshots/04_TROUBLESHOOTING.png) |
| 코드 및 이슈 | [CHANGELOG.md](../CHANGELOG.md), [GitHub 이슈 초안](../docs/issues/13-wp05-algorithm-integration.md) |

### WORK 06 통합 시 확인

- auto()를 사용하면 UI 재생 속도의 변경 여부에 관계없이 seed와 동일 설정에서 같은 Run이 생성된다. 수동 Learn은 지정한 사용자 이벤트 이력이 데이터에 포함된다.
- export JSON의 manifest에서 plant, boundary, reference를 확인한다. 동일 절대온도를 비교하려면 Head Heater·Tool 표면·Joint와 Stage 센서·시편 경계를 혼동하지 않는다.
- WP02 plant를 사용한 기본 Control Lab의 HOLD는 미용융을 예측한다. Reference는 WP03 회귀를 위한 지정 경계와 가상 범프 가정이며 기본 장비의 달성 조건으로 쓰지 않는다.
- optimizer의 후보는 WP03 교육용 분류와 정상 사이클을 통과한 조건이다. WP06에서 모드별 점검을 재실행할 때 seed·범프 배열·분담률·속도 상한을 고정한 비교와 각 가정의 민감도 비교를 함께 기록한다.
- 가상 안전시험은 소프트웨어 출력 전환을 검증했다. 실장비의 실제 히터 및 로드셀, 액추에이터, 센서와 독립 보호 장치의 성능은 후속 식별이 필요하다.
