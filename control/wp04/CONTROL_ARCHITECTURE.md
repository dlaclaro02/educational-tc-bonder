# WP04 TC Bonder 제어 아키텍처

교육용 가상 장비의 10 ms 이산시간 제어다. WORK 02의 5노드 열 모델·열갭 계수와 WORK 03의 솔더 열·형상 모델을 연결한다. 제어기와 상태 로직은 렌더러 없이 실행하는 ES 모듈이다.

| v4.7 원본 코드 | 확인한 동작 | WP04 |
|---|---|---|
| TCBMaterialThermal.simulate, HTML 385–417 및 512–565 | Head는 Stage 초기값에서 목표온도까지 시정수 3 s의 지수 경계를 따른다. Stage 일정. 전력·센서가 없는 열경계 입력으로 Joint를 계산 | 온도 경계 및 Joint를 레거시 재실행 CSV에 기록. 기존 전력과 제어 KPI는 빈칸 |
| tickLogic, 1788–1815 | 표시 하중은 접촉 후 2.1 s⁻¹로 목표에 지수 수렴. COOL에는 목표 0 N. 코드 수학식상의 10–90% 상승시간은 약 1.05 s | 모의 접촉력·지연 로드셀·실제 루프 명령을 각각 저장 |
| 진입·가상접촉, 836–854 및 1800–1803, predictedExtraForceN 642 | 예제 접근 구간 0.2 mm에서 속도×시간만큼 gap을 줄이고 0에서 접촉 이벤트. 단순 추정 ΔF=k·v·τ는 1 N/µm, 50 µm/s, 10 ms에서 0.50 N | 접촉 후 스프링 반력, 위치·센서 차이 및 실제 모델 피크를 계산 |
| HOLD·COOL, 887–897 및 1788–1815 | 일부 전환은 UI wall clock, HOLD에는 4배속 옵션. COOL은 5 s 타이머와 표시용 지수 냉각 | 시뮬레이션 tick에서 HOLD 시간과 자연냉각을 계산. Release 조건 검사 |
| routeAction, 817–820 | E-stop은 일시정지 토글 | 래치, 출력 차단, 감독 후퇴, 별도 Reset과 Start |

[레거시 재실행 CSV](LEGACY_V47_REPLAY.csv) · [원본 HTML](../../baseline/TC_Bonder_3D_Learn_v0_4_7.html)

## 데이터 흐름

~~~mermaid
flowchart TD
    HMI["레시피 · 학생 설정"] --> FSM["상태 · 인터록"]
    FSM --> PID["온도 PID · Z축 제어"]
    PID --> PLANT["히터 · 척 · Z축"]
    PLANT --> SNS["모의 센서"]
    SNS --> FSM
    SNS --> PID
    PLANT --> WP03["솔더 모델"]
    WP03 -->|압착량| PLANT
    WP03 --> LOG["스냅숏 · 결과"]
    PLANT --> LOG
~~~

| 파일 | 기능 |
|---|---|
| [controllers.mjs](controllers.mjs) | Heater/Stage PID, 목표 램프, HOLD 힘 PID 및 속도 포화 |
| [plant.mjs](plant.mjs) | WP02 ROM, 독립 척 모델, Z축, 접촉 및 지연·필터·노이즈 센서 |
| [machine.mjs](machine.mjs) | 고정 tick 실행기, 안전 우선 전환, WP03 연동 |
| [safety.mjs](safety.mjs) | 센서, 과열, 과하중, 진공, 정렬, 예상 밖 접촉 감시 |
| [controller_parameters.json](controller_parameters.json) | 제어·센서·장비 가정의 SI 값 및 출처 |
| [lab.html](lab.html) | PID 이득 변경과 현재·직전 응답 비교 |

한 tick의 시작에서 plant를 지연 센서로 샘플링하고 인터록 및 상태 가드를 실행한다. 제어기가 해당 센서를 읽고 구간 명령을 계산한다. 이후 열·위치를 적분하고 WP03 시편을 갱신한다. 스냅숏의 센서와 명령은 구간 시작 및 적용 값이며 plant와 Joint는 구간 말 값이다. 이벤트는 명령을 결정한 tick에 기록한다. 렌더러는 계산과 분리한다.

검증과 Lab은 가상 6×6 배열에 하중 분담률 1을 적용했다. 실제 범프 개수와 분담률은 미식별이다. HOLD의 시간의존 압착에 따른 접촉점 변화는 스프링의 순간 탄성 변형과 독립 채널이다.
