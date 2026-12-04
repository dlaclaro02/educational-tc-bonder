# WP02 인수인계

## 완료

- 기존 SLDASM, D2/D3, PPT #10–16 및 열팽창 CWR/BDF/LOG 계보를 확인했다. 네이티브 결과의 재계산은 SolidWorks/COMSOL 및 참조 부품 확보 후 진행한다.
- WP01 저장소의 feature/cad-fea에 D2 기반 3D 유한체적 열해석과 국부 Hex8 탄성 모델, 10/15 mm STEP 대체 형상 및 생성 코드를 배치했다. 분기 기준은 WP01 develop이다.
- CSV의 세 모델 출력, 동일 입력 before/after 그래프, 강성·열 갭·열 네트워크를 담은 JSON 및 JS 어댑터를 제공한다. 개선 후보는 원본 조립을 대체하기 전에 판정한다.

## WP03 · WP04 사용법

| 대상 | 입력 방법 | 현재 범위 |
|---|---|---|
| WP03 시편 물리 | `THERMAL_TRANSIENT_RESULTS.csv`의 `tool_face_mean_k`를 모의 Head 경계에 주입. Chuck 온도는 개별 입력. 초기에는 일방향 전달로 계산 | Tool 표면과 solder Joint 채널은 별도로 기록. 모델의 tool–die 열접촉을 별도로 식별. −gap drift는 냉각 중에도 남음 |
| WP04 온도 제어 | `hardware_parameters.json`의 `plant.thermal`와 `rom.mjs thermalDerivativeKPerS`를 사용. node 온도는 K, P 명령은 W, 적분 주기는 MODEL_INTERFACE로 관리 | C 및 G는 대체 형상에서 산정, 120 W는 시나리오 상한. 센서와 stage plant 계수는 null/미확정 |
| WP04 하중·열 보정 | `plant.z.k_eff_n_m`를 모의 시스템 값으로 사용하고 `k_local_bonded_n_m`를 국부 검증에 따로 기록. `thermalGapM`는 5노드 온도와 명시적 척 온도를 받음 | +Z/Δgap 부호는 WORK 00 계약 준수. +Δgap에는 +z_down 피드포워드가 필요. 음수는 요구 하강량 감소. 단일 헤드 센서 계수 미식별. 실장비에는 적용하지 않음 |

기본 프로필은 10 mm다. 동일 파일의 `comparison_profile`이 15 mm 후보이며, 공정 및 제어 비교는 기본 프로필 ID와 구분한다. `head_r_k_w`는 400°C 정상 작동점에서의 유효값이다. 5노드 식에 함께 더해 열손실을 중복 적용하지 않는다. `k_contact_n_m`는 확인되지 않았으므로 벽/구동 및 시편 전체 강성의 실측과 함께 식별한다. P=0–120 W 적용 시 400°C 설정값에 도달하지 못하면 수치적 정상 종료와 레시피 도달 실패를 별도로 기록한다.

## 재현과 후속 입력

1. Python 3.12와 `requirements-wp02.txt`의 버전을 사용한다. `python solve_wp02.py` → `python validate_wp02.py` → `python make_artifacts.py` → `node --test rom.test.mjs` 순이다. SciPy 3단계 3D 격자 계산에는 수 분이 걸릴 수 있다.
2. [FEA_SETUP_GUIDE.md](FEA_SETUP_GUIDE.md)에 따라 Pack and Go, 일치 Study와 CWR, STEP, 온도/힘 이력, 동일 XY의 툴–기판 프로브를 확보한다.
3. 동일 지그의 heat-up/cooldown 실측, 로드셀 온도 보상·영점 이력, 하중–상대변위 및 stage 경계 실측 자료가 확보되면 JSON의 `verified_hardware_values`를 채운다. 이후 ROM을 독립 로그로 검증하고 15 mm 후보의 간섭·유효 Z stroke 및 설치 공차를 확인한다.
