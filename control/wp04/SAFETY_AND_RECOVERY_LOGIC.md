# WP04 상태 제어와 가상 안전 로직

아래 수치와 안전 출력은 가상 장비에서 시험했다. 독립 과열·과하중 감시는 plant 참값을 읽는 이상적 보호 채널이다. 물리 장비의 정지거리, 브레이크, 진공 보존 성능과 감시 회로는 별도 검증이 필요하다.

| 상태 | 허용 입력과 전이 | 시간 제한 및 출력 |
|---|---|---|
| IDLE | 새 식별자로 start | 열·축 출력 0, 무부하 오프셋 검사 |
| PICKUP | 정상 진공 입력 및 pick → ALIGN | 900 s, 온도 램프 시작 |
| ALIGN | align으로 XY·θ 입력. approach 요청에서 반경 ≤5 µm, 회전 ≤0.00035 rad → APPROACH | 900 s |
| APPROACH | 양의 축 속도, 지연 로드셀 ≥0.4 N → CONTACT | 35 s |
| CONTACT | 최소 0.25 s 경과 후 접촉과 0.6±0.3 N → PREPARE | 20 s |
| PREPARE | hold 및 접촉·정렬 확인 → HOLD | 900 s. 온도 미도달 레시피의 접합 결과도 학습용으로 계산 |
| HOLD | 램프 힘과 설정 HOLD 시간 → COOL | 레시피 1–180 s |
| COOL | 두 히터 0 W, 접촉력 완화. Head ≤60°C, 척 ≤55°C 및 실제·센서 힘 ≤0.3 N → RELEASE | 2,200 s. WP03 높이는 고정하고 잔열 추적 |
| RELEASE | release에서 진공 해제, 원점 후퇴 → COMPLETE | 15 s |
| FAULT_LATCHED / EMERGENCY_STOP | 이상 해소 확인 후 recover | 히터·축 명령 0, 제어 적분 동결, 이상 브레이크 및 기존 흡착 명령 유지 |
| RECOVERY | 안전 온도에서 감독 후퇴. 원점·저하중·유효 센서에서 reset → IDLE | 후퇴 15 s. 잔류 과하중 시에도 필요한 후퇴 허용 |
| COMPLETE | 완료 이력 보존 | 새 사이클은 새 장비 인스턴스 |

E-stop 해제 이후 recover, 후퇴 후 reset, 새 run_id로 start가 모두 필요하다. 기존 HOLD는 재개되지 않는다. 복구 뒤에도 이전 오류 결과를 다음 Start 전까지 조회할 수 있다. 고장 run은 not_evaluated와 fault_codes를 반환한다.

| 오류 | 검출 조건 |
|---|---|
| E_STOP | 사용자 입력 최우선. 같은 tick의 동시 오류도 기록 |
| OVERTEMP_HEAD / STAGE | Heater·Tool·모의 Head 센서 중 최대 ≥300°C, 또는 척 모델/센서 ≥100°C |
| OVERFORCE | 실제 모의 힘 또는 로드셀 ≥20 N. 정상 힘 루프에서 표시값 >18 N이면 추가 하강 차단 |
| HEATER_NO_RISE | Head 96 W 이상 명령 및 8 K 이상 추종 오차가 이어질 때 25 s 상승량 <0.6 K. 불승온의 원인은 진단 자료로 판단 |
| FORCE_SENSOR_INVALID / TEMP_SENSOR_INVALID | 유효 범위 이탈 또는 주입 결측 |
| LOAD_CELL_OFFSET | IDLE·PICKUP·ALIGN 원점 무하중에서 표시 절댓값 >0.35 N |
| VACUUM_LOSS | 흡착 명령 활성 중 상실 검출 |
| ALIGNMENT_FAILURE | 정렬 기준 밖 접근 시도 또는 활성 공정에서 기준 위반 |
| MOTION_TIMEOUT / TRAVEL_LIMIT | 이동 시한 초과 또는 하향 최대 위치 |
| UNEXPECTED_CONTACT | IDLE·PICKUP·ALIGN에서 접촉력 ≥0.4 N |

과하중 시험은 20.049 N의 최초 초과 샘플과 같은 tick에 안전 명령으로 전환했다. 감지부터 안전 명령까지 0 ms이며 샘플링 분해능은 10 ms다. 히터 불승온 시험은 1.00 s에서 출력 상실, 73.20 s에서 검출됐다. 높은 명령에 도달하는 시간과 감시창을 포함한 결과다. 정지 명령 이후에도 thermal plant의 잔열과 기존 압축력은 남는다.
