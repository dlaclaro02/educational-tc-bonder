# WP04 인수인계 · Precision Control

브랜치 feature/precision-control에서 WP03 저장소를 이어 개발했다. [Lab](lab.html), [아키텍처](CONTROL_ARCHITECTURE.md), [방정식](CONTROL_MODEL_EQUATIONS.md), [상태·안전표](SAFETY_AND_RECOVERY_LOGIC.md)를 함께 제공한다.

## 재실행

저장소 루트, Node 24 환경에서 실행한다. JS는 외부 패키지가 필요 없다. Python 3.12와 Matplotlib 3.10.8은 그래프를 다시 생성할 때 사용한다.

~~~sh
npm test
node --test hardware/wp02/rom.test.mjs
node control/wp04/validate.mjs
python control/wp04/plot_results.py
npm run lab
~~~

브라우저에서 http://127.0.0.1:8004/를 열면 Lab이 실행된다. npm start는 기존 v4.7 Learn Mode를 제공한다. Lab은 별도 화면이며 로컬에서 동작한다. Head·척·하중 게인과 접근 속도, 온도 램프, 추가 지연, 히터 열유출, 열팽창 보상 값을 변경한다. 계산할 때마다 이전 실험을 같은 축에 남긴다. Lab의 기본 설정에서 Chromium 131로 실행했고, 게인·외란·보상을 바꿔 HOLD 최고 Joint가 96.3→96.0°C로 바뀌었다. 두 조건 모두 미용융이었다.

## 시험 결과

| 비교 | 가상 장비 결과 |
|---|---|
| 무외란, 140°C 히터·80°C 척 | 폐루프 히터 10–90% 상승 227 s, ±2 K 정착 734 s, 전체 최대 오버슈트 5.88 K. 척 ±1 K 정착 258 s |
| 500–620 s, 18 W 히터 열유출 | 개루프/폐루프 히터 추종 RMSE 61.21/2.29 K, 같은 plant와 램프 사용. 변경 PID Kp/Ki/Kd=2.4/0.04/12는 상승 215 s, 외란 RMSE 2.23 K, 최대 오버슈트 11.04 K |
| 64% 가열 효율 및 설정 미도달 | 64%에서 상승 393 s, 정착 564 s. 299°C 레시피는 850 s까지 도달하지 못했고 말단 평균 오차 58.03 K |
| 10 N 힘, 공통 접촉 캡처 적용 | 개루프/폐루프 HOLD 피크 18.96/10.39 N, ±0.3 N 폐루프 정착 2.04 s. 개루프는 HOLD 동안 정착하지 않음 |
| 접근 속도 20 / 50 / 100 µm/s | 캡처 구간 최대 2.76 / 6.44 / 11.88 N |
| Load Cell 40→120 ms 지연 | 접근 피크 6.44→12.33 N, HOLD 피크 10.39→10.71 N |
| Load Cell +0.25 N 오프셋 | HOLD 말단 실제 하중 평균 오차 0.250 N. +0.6 N 무부하 주입 시험은 LOAD_CELL_OFFSET |
| 열팽창 보상 | HOLD 중 물리 모델 열갭 변화 −23.70 µm 동일. 8 s 이후 힘 RMSE 2.10→1.90 mN. 램프를 포함한 RMSE는 0.174→0.180 N로 소폭 증가 |
| E-stop 및 물리적 모의 힘 한계 | E-stop 8.00 s 감지 후 동일 tick 명령 차단. 조기 Reset 거부. 9.10 s 복구, 13.00 s Reset, 14.00 s 새 Start. 20 N 초과 시험에서도 동일 감지 tick 차단 |
| 솔더 | 정상 10 N cycle은 COMPLETE. WP03 HOLD 최고 Joint 97.19°C, 높이 30 µm, 미용융·압축 부족. 장비 제어 사이클의 정상 완료와 접합 위험 판정은 함께 표시할 수 있다 |

정착시간은 마지막 허용 오차 이탈 이후 해당 band를 유지한 처음 시점으로, 최소 1 s의 관측을 요구한다. 히터 외란 시험은 620 s 이후 열 회복을 대상으로 정착을 판정한다. 힘 정착은 HOLD 시작 기준이다. 목표 tail 오차는 원본 목표에서 실제 참값 tail 평균을 뺀 값이다. RMSE 가운데 head_disturbance_tracking은 램프 대비 500–620 s, hold_ramp_tracking은 전체 HOLD의 실시간 기준 대비, plateau_tracking은 8 s 이후의 실시간 기준 대비다. 데이터의 빈칸은 정의할 수 없거나 관측 구간 내 발생하지 않은 지표다.

[검증 CSV](CONTROL_VALIDATION_RESULTS.csv) · [시계열](CONTROL_TRACES.csv) · [이벤트](CONTROL_EVENTS.csv) · [솔더 결과](CONTROL_PROCESS_RESULTS.json) · [실행 및 입력 해시](CONTROL_RUN_MANIFEST.json)

[개루프↔폐루프](figures/OPEN_CLOSED_LOOP.png) · [접근 과하중](figures/FORCE_OVERSHOOT.png) · [열팽창 보상](figures/THERMAL_COMPENSATION.png)

## WORK 05 API

machine.mjs의 createMachine에 WP02 hardware_parameters.json, WP03 MATERIAL_AND_MODEL_PARAMETERS.json, WP04 controller_parameters.json, 명시적 scenario를 전달한다. 6×6 시나리오 예제는 WP03 solder.mjs의 squareScenario(6,1,130e-6)다. 검증 기본 레시피는 413.15 K / 353.15 K / 10 N / 35 s다.

~~~js
const machine = createMachine({
  hardware, specimenParameters, scenario, parameters,
  recipe: {head_set_k:413.15, stage_set_k:353.15, force_set_n:10, hold_s:35},
  mode:'closed_loop_comp', seed:42
});
const initial = machine.snapshot();
const first = machine.step({action:'start', run_id:'lesson-001'});
// Call step() at 10 ms simulation intervals; pass phase commands on the intended tick.
~~~

- HMI action은 start → pick → align/approach → hold → release다. APPROACH, CONTACT, HOLD 종료, COOL 및 원점 전이는 내부 처리한다. ALIGN에서 align_x_m, align_y_m, align_theta_rad를 보낼 수 있다.
- 비상정지는 step({estop:true}), 이후 입력 해제 뒤 recover와 reset이다. 뷰에는 phase와 events()를 연결한다. 모의 고장 입력은 head_efficiency, stage_efficiency, head_heat_draw_w, force_offset_n, head_bias_k, stage_bias_k, temp_sensor_failure, stage_sensor_failure, force_sensor_failure, vacuum_loss, motion_stall이다. 지속 외란은 매 tick 전달한다.
- 같은 tick에서 Macro는 z_down_m·gap_m·head_surface_k를, Micro는 갱신된 solder_h_m·bulge_m·solder_dmax_m과 joint_k를 사용한다. Head 온도 센서 위치는 heater이며 head_meas_k, Tool 표면은 head_surface_k다. 냉각에서 WP03 접합 경로를 유지해 응고를 계산하며, 접촉력은 plant가 산출한다.
- WP03 result()의 용융 시각은 HOLD 기준이다. 전체 사이클 축에서는 HOLD_STARTED 이벤트 시간을 더한다. 시작·정지·고장 이벤트는 tick 시작, 반환 스냅숏은 해당 구간 끝이다. 출력 지연을 계산할 때 두 시점을 혼동하지 않는다.
- 결과와 이력은 10 ms 호출에서 실제 계산한다. 시험 CSV는 가독성을 위해 주기 다운샘플과 상태 전이·최종 행을 보존한다. 시험 KPI의 힘 피크는 다운샘플링 전 계산한다.
- WP02의 최대 히터 전력과 Tool 응답에 의해 접합부 온도가 제한된다. 실장비 제어 성능 검증은 센서 위치·지연, 척과 접촉 강성, 출력 효율, 힘 기준값 및 안전회로 확인이 필요하다.
