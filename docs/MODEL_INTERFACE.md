# v5.0 공통 모델 인터페이스

**Schema 1.0 초안 · 2026-12-04.** CAD/FEA, 장비 모델, 시편 모델, 제어기, GUI와 검증 작업이 공유할 계약이다. JSON Schema와 어댑터 구현은 후속 WP에서 이 문서를 기준으로 작성한다.

## 데이터 흐름

~~~mermaid
flowchart TD
 CAD["CAD / FEA"] --> P["공통 파라미터"]
 P --> Plant["장비·센서 모델"]
 P --> Sample["시편 모델"]
 Recipe["레시피 · 학습 조작"] --> Ctrl["상태·제어·인터록"]
 Ctrl --> Plant
 Plant -->|모의 센서| Ctrl
 Plant -->|접촉 경계·실제 모델 힘| Sample
 Ctrl --> Run["불변 Run Snapshot"]
 Plant --> Run
 Sample --> Run
 Run --> GUI["HMI · Macro–Micro · 공정창"]
 Run --> Log["시계열 · 이벤트 · 검증"]
~~~

제어기는 모의 센서를 읽는다. 시편은 모델의 실제 접촉력과 표면 온도 이력을 받는다. GUI와 공정창은 같은 품질 및 오류 출력 형식을 소비한다. 열팽창·장비 하중은 접합부 위험에 일방향으로 영향을 줄 수 있다. 열접촉저항을 force-dependent로 바꾸거나, 시편 변형을 장비 예측에 되먹이는 것은 해당 모델 식별 후 별도 개정한다.

## 좌표, 단위 및 시간

- 장비 Datum A는 D2 베이스 상면 후보. +Z 위, +X/ +Y는 우수계를 이루도록 CAD 기준 축을 캡처해 변환한다. GUI +Y(up) 등 Three.js 축은 어댑터에서 매핑한다. +θ는 +Z의 우수법칙, XY 오차는 `die − substrate`다. 방향 매핑이 없으면 FEA 값을 보정에 적용하지 않는다.
- 힘은 압축 양(+N), `z_down_m`은 하향 작동 명령 양, `gap_m`은 두 접촉면 사이의 비접촉 여유이며 영에서 접촉한다. `gap_free_m`은 계산용 부호 있는 간격이다. 본딩 툴과 기판의 프로브는 같은 XY 위치와 같은 구성에서 비교한다.
- 내부 온도 K, 시간 s, 길이 m, 회전 rad, 전력 W, 힘 N, 응력 Pa. C→K +273.15, mm→m ×10⁻³, µm→m ×10⁻⁶, deg→rad ×π/180. 절대온도와 ΔT 구분. 비율 0–1, 퍼센트는 표시에서 ×100. CSV/JSON 숫자에 단위를 붙여 직렬화하지 않는다.
- 기준 tick 정수 `tick`에서 `t_s=tick·control_period_s`. 0은 해당 run 시작, `hold_elapsed_s`는 HOLD 진입 기준. 제어와 센서 기본 목표 0.01 s는 PBL p.9의 방향을 따른 초기 설계값. 내부 적분기는 필요 시 substep. legacy 열 0.05 s 출력 및 영상 가속은 별도다. 렌더 프레임, wall clock, 화면 확대·배속은 모델 tick과 독립이다.
- 동일 tick의 순서: 직전 구간의 모델 센서 샘플 또는 주입된 신호 읽기 → 가드·fault 판정 → 제어 및 인터록 override → 다음 구간 모델 advance → 결과/이벤트 기록. tick k의 set/sense는 k 시점, command는 [k,k+1)에 적용한다. 시스템 유효성 검사 실패 시 상태를 끝내고 원인과 마지막 유효 tick을 남긴다.

## 파라미터 계약

최상위 객체 키는 `schema_version`, `model_version`, `profile_id`, `specimen_id`, `geometry`, `materials`, `plant`, `control`, `safety`, `risk`, `provenance`. 각 leaf에 JSON Pointer를 키로 둔 provenance에 `source_type`, `source_ref`(페이지/도면/코드/파일 해시), `verification`, `assumption_id`(해당 시), 근거의 온도·하중·구성 범위를 저장한다. 상태 값은 `unverified / reported / inspected / reproduced / calibrated / validated` 중 하나다. `calibrated`는 피팅 자료에 적합, `validated`는 별도 검증 자료와 판정 기준을 통과한 경우다.

| 그룹 및 키 | SI 단위·자료형 | 초기 값·입력 원칙 |
|---|---|---|
| geometry.assembly_bounds_m, enclosure_bounds_m | m [X,Y,Z] | 도면 내부 0.500,0.450,0.645와 외함 참조 0.511,0.480,~0.645. configuration과 외함 포함 여부 기록. 최종 대조 전에는 기존 보고로 표시 |
| geometry.base_m, heater_block_m, insulator_m, tool_m, loadcell_body_m, chuck_m | m, 크기 3벡터 | D2 치수 각각 [0.5,0.45,0.015], [0.04,0.04,0.02], [0.04,0.04,0.01], [0.02,0.02,0.045], [0.03,0.03,0.02], [0.05,0.05,0.01] |
| geometry.cad_die_m / geometry.specimen.die_xy_m | m 벡터 | CAD [0.01,0.01,0.0005], Hyun 기준 [0.0008,0.0008] |
| geometry.specimen.{die_t_m,bt_m,cu_t_m,solder_t_m,bump_d_m,bump_pitch_m,pad_d_m,pad_t_m,enepig_t_m} | m, BT 3벡터, ENEPIG Ni/Pd/Au 3벡터 | v4.7 [200 µm 가정, BT 0.015×0.015×0.0003 m, 30/30/75/130/75/18 µm, Ni/Pd/Au 5/0.10/0.10 µm]. 실측 출처와 가정은 CSV 참조 |
| geometry.specimen.{bump_total,bump_contact,load_share,bump_xy_m} | 양의 정수, 비율, m 좌표 목록 | legacy 접촉 2,000와 0.05. v5는 기본 null, 배열 및 하중 경로 확인 또는 가상 시나리오 ID 명시. 식별 가능한 경우 contact ≤ total |
| materials.<id>.{rho_kg_m3,cp_j_kg_k,k_w_m_k,e_pa,poisson,cte_per_k} | SI / 무차원 | Al6061-T6, Cu, Al₂O₃, AISI304, Si, BT 등. 장비와 시편 재질 카드를 분리하고 온도 유효 범위, 근거, FEA 실제 선택값 확인 |
| materials.solder.{solidus_k,liquidus_k,latent_j_kg,eta_pa_s,gamma_n_m} | K, J/kg, Pa·s, N/m | legacy 494.15/499.15 K, 64,000 J/kg, 0.002 Pa·s, 0.431 N/m. Sn-Ag 상변화 근사 및 SAC305 대용 |
| plant.thermal.{head_r_k_w,head_c_j_k,stage_r_k_w,stage_c_j_k,head_power_max_w,stage_power_max_w} | K/W, J/K, W | 근거 전 null. Step 응답 ΔT/P, τ≈RC, 질량/비열 sanity check. 온도 BC FEA 피크로 R·C를 식별할 수 없음 |
| plant.thermal.{ambient_k,h_head_w_m2_k,h_stage_w_m2_k,h_joint_w_m2_k,contact_quality} | K, W/(m²·K), 비율/양수 배율 | legacy 298.15 K, 4500/7500/300000, 1. 표면–시편 열경계의 접촉 유효값 |
| plant.z.{k_eff_n_m,stroke_max_m,speed_max_m_s,hold_speed_max_m_s} | N/m, m, m/s | k_eff·정격 미확정. legacy 1e6 N/m는 시각용 과하중 예측 가정. 6e−7 m/s는 legacy 솔더 HOLD 압착 한계. 설비 모델의 구동속도와 소스 분리 |
| plant.drift.{ref_k,ref_gap_m,dgap_dhead_m_k,dgap_dstage_m_k,valid_k} | K, m, m/K, 온도 범위 | FEA/실측 전 null. 보정 비활성 및 상태 표시. head/stage 독립 케이스로 계수 및 적용 범위 식별 |
| plant.sensors.<head_tc,stage_tc,loadcell>.{delay_s,filter_tau_s,bias,sigma,lsb,valid_min,valid_max} | s, K 또는 N | 사양 또는 보정 전 null. 입출력 기록에는 `raw`/`filtered` 및 상태, 실제 모델 출력 별도. 난수는 seed 및 주입 시점 기록 |
| control.{period_s,thermal_pid,force_pid,mode} | s, gain 객체, enum | 0.01 s 초안. mode=open_loop / closed_loop / closed_loop_comp. 온도 PID 출력 W, 하중 PID 출력 Z 속도 m/s. 각 gain에 출력/오차(비례), 출력/(오차·s)(적분), 출력·s/오차(미분) 부여 |
| safety.{max_head_k,max_stage_k,max_force_n,min_gap_m,sensor_stale_s,release_max_k,reset_safe_k} | K, N, m, s | 검증 전 null. 모의 안전 데모는 시나리오에서 유한한 기준과 근거 제공. 확인되지 않은 설정으로 운전 모드는 시작하지 않음 |
| risk.{full_melt_fraction,min_dwell_s,min_compression,borderline_compression,clearance_m,solder_min_height_m} | 비율, s, m | legacy 0.999 초과, 2 s, 0.10/0.15, 30 µm, 12 µm. actual pitch 기반 최대직경 비교. 각 임계의 버전·적용 시편 명시 |

`source_type`은 `literature_measured / literature_proxy / prior_report / prior_FEA / prior_code / code_reproduction / new_FEA / hardware_measured / assumption / proposed_target`. CSV 가정 ID는 provenance.assumption_id로 연결한다. 파라미터가 null이면 해당 기능을 차단하거나 명시된 모의 프로필을 요구한다. 0과 null은 구분한다. 범위 밖 입력은 확인 가능한 오류를 반환한다. geometry·의존 저장물은 model+parameter SHA-256으로 고정하고 변경 시 run을 새로 만든다.

### 레시피와 모델 결합

~~~json
{
  "schema_version": "1.0",
  "recipe_id": "legacy-reference",
  "profile_id": "legacy_v47",
  "specimen_id": "hyun_style_legacy",
  "head_set_k": 593.15,
  "stage_set_k": 373.15,
  "force_set_n": 10.0,
  "hold_s": 20.0,
  "approach_speed_m_s": 0.00005,
  "align_x_m": 0.0,
  "align_y_m": 0.0,
  "align_theta_rad": 0.0,
  "source_ref": "baseline HTML CONFIG referenceRecipe"
}
~~~

장비 첫 모델은 `C·dT/dt=P−(T−Tamb)/R−Q_to_sample`의 각 노드를 고려한다. 인터페이스의 경계 면(툴/시편, chuck/BT)에 동일 열유속을 반대 부호로 넣을 수 있을 때만 Q를 양방향으로 결합하고, 일방향 모드라면 장비 모델에 이미 포함된 경로를 중복 적용하지 않는다. **FEA 지정온도, 장비 표면 온도, 모의 열전대 온도, Joint 온도**를 각기 다른 채널로 저장한다.

`delta_gap_m=(u_tool−u_sub)·e_z`. 순수 열 case의 `delta_gap_m`을 `a_h(T_h−T_ref)+a_s(T_s−T_ref)`에 피팅한다. 양의 열 갭은 더 벌어진 상태이므로 `z_down_ff_m=delta_gap_m`으로 상쇄한다. 양의 압축 변위와 힘 변화의 기울기 `k_eff=ΔF/Δx_comp`를 복수 하중 및 동일 접촉 구성에서 피팅한다. `gap_free_m=gap_initial_m + delta_gap_thermal_m − z_down_m`와 `F_contact_n=max(0,−k_eff·gap_free_m)`는 초기 선형 접촉 예시다. 하드 스톱, 지연·포화, 열팽창 피팅 적용 범위를 검증한다. Pitch와 N이 바뀌면 프로필·부피·곡면 에너지 표·직경 임계를 한 객체에서 함께 생성한다. force가 시간에 따라 변하면 `F_bump(t)=ηF_contact(t)/N_contact`를 넘겨 압축을 적분한다.

## 상태 전이와 오류 계약

| 단계 enum | 전진 조건 | 정상 출력 |
|---|---|---|
| IDLE → PICKUP | 유효 파라미터·레시피·준비 완료, 명시 Start | 안전 출력 및 초기 상태 |
| PICKUP → ALIGN | 진공 모의 확인 | pickup 유지 |
| ALIGN → APPROACH | 비전 상태 및 설정 정렬 허용 범위 충족 | X/Y/θ 고정 |
| APPROACH → CONTACT | 접근 구간 완료 후 가상 접촉 센서 검출 | 접촉 이전 하중 루프 제한 |
| CONTACT → PREPARE | 유효 접촉과 안정 조건 | 온도·하중 레시피 검증 및 적용 |
| PREPARE → HOLD | Apply 및 Start 명령, 제어 허용 | 기준 설정값 및 타이머 |
| HOLD → COOL | 예정 유지시간과 정상 상태 | HOLD 최종 솔더 형상 저장, 결과 확정, 제어된 냉각 시작 |
| COOL → RELEASE | 릴리스 온도·힘·센서 조건 충족 | 진공 해제와 후퇴를 승인 |
| RELEASE → COMPLETE | 후퇴 완료 및 출력 안전 상태 | 결과·이벤트 보존 |

각 활성 상태에서 fault가 가드를 선점하며 `FAULT_LATCHED`로 전이한다. `E_STOP`(사용자), `TEMP_SENSOR_INVALID`, `FORCE_SENSOR_INVALID`(유효범위/결측/지연), `OVERTEMP`, `OVERFORCE`, `TRAVEL_LIMIT`, `VACUUM_LOSS`, `MODEL_INVALID`를 기본 코드로 한다. 이벤트에는 `tick`, 최초/후속 코드, source, observed, limit, 이전/이후 상태를 남긴다. 장비 fault와 솔더 위험은 독립 배열이다. 각 tick의 트립 우선순위는 E_STOP → 센서/모델 무효 → 한계 초과/구동 오류다. 동시 오류는 모두 남긴다.

모의 Fault 출력은 히터 명령 0, 추가 하강 차단, 제어 적분 동결, 진공/후퇴는 상태별 안전 정책 적용이다. 자동 재구동은 차단한다. Reset은 원인 해소, 유효한 센서·안전 온도/위치, 사용자 확인 후 IDLE로만 복귀한다. 새 Start에 새 run ID를 발급한다. 시연용 모의 인터록은 해당 시뮬레이터의 출력 검사 범위에서 검증한다. 실제 장치에서는 독립적인 전력 차단, 안전회로, 부하·흡착 해제 정책의 장비 검증이 필요하다.

## 기록 형식

| 파일 | 스키마 |
|---|---|
| runs/<run_id>/manifest.json | schema_version, run_id, started_at(ISO 8601), code_commit, profile_id, parameter_sha256, recipe, control_mode, integrator, dt_plant_s, control_period_s, log_period_s, seed, scenario_id, calibration_ref, scope(simulated/hardware), completion(completed/faulted/invalid), source/evidence_refs |
| runs/<run_id>/timeseries.csv | run_id,tick,t_s,phase,hold_elapsed_s,head_set_k,head_surface_k,head_sensor_raw_k,head_meas_k,stage_set_k,stage_surface_k,stage_sensor_raw_k,stage_meas_k,joint_k,liquid_fraction,force_set_n,force_contact_n,force_sensor_raw_n,force_meas_n,z_down_m,gap_m,thermal_gap_m,p_head_w,p_stage_w,z_cmd_m_s,sensor_flags,saturated,solder_h_m,solder_dmax_m,active_fault_code |
| runs/<run_id>/events.csv | run_id,event_seq,tick,t_s,phase_from,phase_to,event_type,code,observed,limit,unit,detail. event_type는 transition, interlock, input, recovery, warning |
| runs/<run_id>/result.json | run_id, completion, risk_class, reasons[], peak_joint_k, melt_onset_s, first_full_melt_s, molten_time_s, max_continuous_molten_s, final_height_m, max_diameter_final_m, clearance_final_m, compression, fault_codes[], evidence_refs |
| sweep/cases.csv | sweep_id, case_id, run_id, head_set_k,stage_set_k,force_set_n,hold_s, profile_id, scenario_id, completion, risk_class, eligibility, rank, cycle_s, thermal_energy_j, reasons |
| fea/probes.csv | study_id, configuration, case_id, load_n, ref_k, head_k, stage_k, point_id, component_id, face_id, x_m,y_m,z_m,ux_m,uy_m,uz_m, mesh_id. tool_center/substrate_center 및 같은 XY 코너 쌍을 필수 수집 |

JSON에 없는 값은 null, CSV에서는 빈 칸. CSV는 UTF-8, 쉼표, 소수점 '.', 헤더 고정, Boolean true/false. 이벤트는 tick과 event_seq 오름차순. 로그는 제어주기별 또는 명시된 정수 배수다. 첫/마지막 tick과 상태 전이·트립·포화는 간격에 관계없이 보존한다. 센서 불가 시 원래 모의 참값과 유효성도 함께 기록하되, 제어기가 참값을 우회해서 읽지 않는다.

`risk_class` 값은 `not_evaluated / candidate / borderline / bonding_risk / squeeze_out / bridging`. 원본 우선순위는 회귀에 보존하고 v5 결과에 모든 원인 태그를 유지한다. 중간 abort·유효성 실패에서 최종 분류는 not_evaluated다. D=1−h_final/h_initial, clearance=pitch−d_max. 액상분율 임계 상향 교차에서 시작하고 임계를 넘는 구간의 합 및 연속 최대를 계산한다. `candidate`는 해당 모의 기준 내의 형상 후보를 의미한다. 결과 화면의 HMI와 Macro–Micro는 동일한 run_id와 tick을 표시한다.
