# WP03 인수인계 · 물리 모델

**개발 분기** `feature/physical-model`, 시작점은 WP02 `d7ffd1c`이다. 이 묶음에는 WP01 원본 회귀 및 오프라인 Learn Mode, WP02 경계 파일과 WP03 모듈이 함께 있다. 원본 v4.7 태그, develop 및 main의 원래 상태를 보존했다. 하드웨어 제어를 연결하지 않은 교육용 개발 버전이다.

## 실행

압축을 풀고 `educational-tc-bonder`에서 다음을 실행한다. Node 24는 기본 실험과 테스트에 별도 패키지 설치가 필요 없다. Python은 그래프 재생성에만 쓴다.

~~~sh
npm test
node --test hardware/wp02/rom.test.mjs
node models/wp03/experiments.mjs
python -m pip install matplotlib==3.10.8 numpy==2.3.5
python models/wp03/plot_results.py
~~~

기존 시뮬레이터는 `npm start` 후 `http://127.0.0.1:8000`에서 열린다. 이 명령의 화면은 v4.7 오프라인 Learn Mode다. 새 계산 모듈의 WP05 진입점은 [integration-example.mjs](integration-example.mjs)다. 브라우저에서는 로컬 HTTP로 module과 JSON을 제공한다.

## WP04 · WP05 연결

~~~js
import {createTeachingRun} from './integration-example.mjs';
const parameters = await (await fetch('./MATERIAL_AND_MODEL_PARAMETERS.json')).json();
const run = createTeachingRun(parameters, 'lesson-001', 373.15);
const plant = {
  phase: 'HOLD', head_surface_k: 373.15, stage_surface_k: 373.15,
  force_contact_n: 0, gap_m: 0,
  align_x_m: 0, align_y_m: 0, align_theta_rad: 0
};
const initial = run.initial(plant);
// For each 10 ms interval refresh the surface temperatures, contact force and gap.
const {sample, micro, macro} = run.tick(plant, 0.01);
// At HOLD end record the result. Feed phase='COOL' to continue thermal integration.
const holdResult = run.finish('completed');
~~~

- 예제의 6×6, η=1은 범프가 전 하중을 받는 가상 상한이다. 다른 조건은 `createSpecimen(parameters, scenario, {run_id,initial_k})`. `scenario`에 고유 ID, 명시적 대응 패드 좌표 `bump_xy_m`, `load_share`를 제공한다. 허용 배열은 대표 단위 셀의 같은 지름과 최소 피치를 만족해야 한다. 출처 미확정 실물 값은 JSON의 null로 둔다. 2,000개 회귀 시나리오는 중앙 정렬 전용이다.
- WP04에서 `head_surface_k`에는 WP02 baseline_10mm의 `tool_face_mean_k` 또는 식별된 툴 표면 추정치를 연결한다. 히터 블록 온도와 분리한다. `stage_surface_k`는 별도 척 경계, `force_contact_n`은 모델 실제 압축력이다. 센서 측정과 레시피 설정값은 바깥 run 계층에 기록한다. `contactGapM(initial,thermal,zDown)` 또는 자체 접촉 모델의 `gap_m` 하나를 사용한다. 양의 열갭은 벌어지는 방향이다.
- WP05에서 손상 없이 형상을 갱신하려면 r(z)=edge+bulge·sin(πz/h), z∈[0,h]를 사용한다. μm 및 °C 변환은 화면 경계에서만 수행한다. `sample.tick`은 시편 적분 횟수이고 1:1 제어 tick에서 공통 tick과 같다. 제어 전 단계가 있거나 내부 substep이 있으면 외부 run의 tick·t_s를 결합하고 HOLD 시작 오프셋을 저장한다. 렌더 프레임이 적분을 구동하지 않는다.
- `initialSample/initial`은 tick 0, `advance/tick`은 구간 말의 snapshot을 반환한다. HOLD→COOL만 진행하며 COOL은 형상 고정·열량 갱신이다. `result/finish`는 읽기 전용 조회다. HOLD 종료 또는 run 종료에서만 최종 분류를 게시한다. fault 시 `finish('faulted')`의 not_evaluated와 바깥 제어기의 실제 fault_codes를 결합한다. 새 run은 새 인스턴스로 시작한다. 시편 모델은 축 명령이나 안전 인터록을 발생시키지 않는다.
- run manifest에는 parameter SHA-256과 코드 commit, **scenario ID와 실제 좌표·η, 변경한 물성**, dt, 경계 이력 출처를 함께 저장한다. `result.peak_joint_k`와 체류시간은 HOLD 통계다. 냉각 포함 최고값은 별도 cycle_peak_joint_k이다. `heat_head_j/heat_stage_j/stored_j`는 전체 추적 시간의 대표 셀 값이다. 이를 장비 모델에서 소비한 총 에너지로 합산하지 않는다.

## 결과와 후속 입력

| 파일 | 다음 작업에서의 용도 |
|---|---|
| [원본 분석](PHYSICAL_MODEL_REVIEW.md), [문헌 검토](LITERATURE_REVIEW.md), [방정식](PHYSICAL_MODEL_EQUATIONS.md) | 기존 UI 결합과 모델의 측정량·가정 확인 |
| [파라미터](MATERIAL_AND_MODEL_PARAMETERS.json), [등록부](ASSUMPTIONS_REGISTER.csv) | 공통 SI 스키마, 물성·임계값의 출처, 미식별 하중 경로 |
| [열](thermal.mjs), [솔더](solder.mjs), [위험](risk.mjs), [통합 API](specimen.mjs) | 시뮬레이터 및 제어기의 공통 계산 |
| [원본 비교](BASELINE_COMPARISON.csv), [민감도](SENSITIVITY_ANALYSIS.csv), [수치 검증 보고서](PHYSICAL_MODEL_VALIDATION.md) | 기준 재현, 불량 판정 변경 영역 및 수치 오차 |
| [가열·냉각 시계열](HOLD_COOL_TRACE.csv), [WP02 시계열](WP02_TRACE.csv), [결과](HISTORY_RESULTS.json) | 실제 하중 입력 형식 및 하드웨어 모의경계의 미용융 사례 |
| [그림](figures/), [시험](../../validation/tests/physical-model.test.mjs) | 수업·보고서 그래프, 회귀 테스트 |

실측 시편에 적용하기 전 확보할 자료는 패드맵·수지 유무·지지 하중, Sn–2.5Ag DSC, 툴/척/시편 동기 온도, 하중–변위 및 단면 높이다. 특히 Kim P1 중앙 미용융을 검증하려면 위치별 측정과 다이 면내 열전달이 필요하다. 현재 1D 대표 셀, 일정 물성, 고정 접촉선은 이 현상을 설명하지 못한다.
