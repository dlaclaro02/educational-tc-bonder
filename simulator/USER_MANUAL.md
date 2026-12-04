# TC Bonder Simulator v5.0 사용 설명서

배포 ZIP을 풀고 **TC_Bonder_Simulator_v5_0.html**을 Chromium 계열의 WebGL 지원 브라우저에서 엽니다. Node 설치와 인터넷 연결 없이 실행됩니다. 권장 화면은 1280×800 이상입니다. 프로젝트 루트에서 배포 파일을 다시 만들 때는 Node 24와 다음 명령을 사용합니다.

~~~sh
npm run build:v5
npm test
node --test hardware/wp02/rom.test.mjs
~~~

## Learn Mode

1. OPEN HMI → VACUUM ON을 눌러 Die를 들어 올립니다.
2. VISION ON 후 X/Y/θ를 각각 0으로 맞춥니다. 첫 화면의 미세 오프셋은 실습 설정입니다.
3. Z DOWN으로 최종 접근 위치까지 이동합니다. 속도를 설정한 뒤 Z DOWN을 한 번 더 눌러 지연 로드셀과 접촉응답을 봅니다.
4. BOND 탭에서 Head/Stage/Force/Time을 입력하고 APPLY → START HOLD를 누릅니다. Reference Recipe 버튼 또는 Reference 실습을 사용하면 320/100°C 지정 시편 경계와 10 N, 20 s를 재현합니다.
5. Micro View에서 Joint 온도·액상분율·솔더 압착을 관찰합니다. X/Y/θ·축 위치·진공·접촉력은 같은 Run의 Macro에 표시됩니다. Micro의 ⤢는 독립 확대입니다.
6. HOLD 결과 팝업을 닫고 START COOL → VACUUM OFF → Z UP을 실행합니다.
7. Export에서 Run JSON, 시계열 CSV 또는 이벤트 CSV를 저장합니다. Timeline / Alarms에서 전이와 인터록을 확인합니다.

3D 배속은 화면 재생 주기를 변화시킵니다. 내부 모델은 항상 고정 10 ms입니다. 기존 단계 속도 조작과 우측 3D 배속을 사용할 수 있습니다. 하부 Reference 재생은 작업 절차를 자동 시연합니다. 수동 Learn의 대기시간·정렬·접근 순서를 바꾸면 자동 재생과 입력 이력도 달라집니다.

### 프로필

| 프로필 | 온도·하중 경로 | 해석 |
|---|---|---|
| WP02 제어 plant | WP02 Tool/Chuck 온도와 WP04 접촉력 → WP03 | 가상 장비의 온도 추종과 실제 모의 하중의 효과를 보며, 기본 조건에서 솔더 미용융 |
| 지정 시편 온도 경계 | 사용자가 지정한 온도 램프와 WP04 접촉력 → WP03 | Legacy 범위 250–350°C Head, 50–150°C Stage, 6–14 N, 10–30 s를 학습. 장비 Heater가 이 온도를 만들었다는 의미는 없음 |
| Reference | 320/100°C 지정 경계, 10 N·20 s의 하중 이력, 기존 2,000 범프·0.05 가정 → 동일 WP03 | 원본 회귀 전용 경계. 장비 하중·센서 출력도 별도 표시. 258.03°C 최고 Joint, 21.60 µm 최종 높이 재현 |

지정 경계와 Reference의 Heater·Chuck 측정 그래프 및 적산 에너지는 병행 실행한 WP02 장비 모델에 해당합니다. 지정 시편 경계의 외부 열원 에너지는 미식별입니다. Joint 온도는 어느 프로필에서도 시편 해석값입니다.

### 안전 조작

E-STOP을 누르면 히터 출력과 축 명령이 같은 tick에서 차단됩니다. ACK는 알람 확인과 버튼 인터록 해제이며, 복구 단계가 끝날 때까지 새 시작을 막습니다. Recover가 수락되면 축이 안전한 원점 쪽으로 후퇴하고, Reset은 냉각·원점·저하중 조건에 도달했을 때 초기 상태로 복귀시킵니다. 온도 조건 미충족 중에는 냉각이 진행됩니다. 실행 중 모드 변경 대신 사이클을 마치거나 이 절차로 종료합니다.
