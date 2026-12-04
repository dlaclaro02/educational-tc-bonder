# WP03 물리 모델 검토

대상은 원본 HTML의 내부 버전 0.4.6, 배포명 v4.7이다. 원본 ZIP 안 Simulator ZIP의 HTML과 DOCX 본문·표, 중간 발표 슬라이드 24를 대조했다. 기준 HTML SHA-256은 `989ec18285ac45b35084840b3959cdabdeca7207f922d197e0346023c67d9fc2`이다. 비교 실행은 해당 HTML의 inline script를 로딩한다. 파일 경로와 DOCX 체크섬은 저장소의 [원본 목록](../../baseline/manifest.json)에 있다.

| 실제 실행 경로와 소스 줄 | v4.7 구현 | WP03 결정 |
|---|---|---|
| HTML 278–342, 385–425 · MATERIALS, layersFrom, simulate | 한 피치 셀에 Si, Cu pillar, solder, Cu pad, BT 상·하 6개 온도. Si/BT 면적은 피치², 나머지는 원형 범프 단면. ENEPIG는 무질량. 초기 모든 층은 Stage 온도. ambientC가 HOLD 열경계에 들어가지 않음 | 동일 회로·질량·잠열 유지. 외부에서 매 tick 툴과 척 표면 K 및 초기 K를 명시 |
| 343–384 · heatContent, dHdT, implicitStep | 고정 0.05 s 기준 backward Euler. 감쇠 Newton, 한 교정 최대 8 K, 36회 제한. Thomas 삼중대각 풀이. 0.001/0.999를 처음 초과한 출력 표본 시간 | 하나의 상변화 노드를 이용한 구간별 선형 직접 풀이. 각 경계 열량과 저장량을 별도 기록. 용융시각은 온도 교차 보간 |
| 512–565 · TCBThermal, refreshThermalCalculation, updateThermalState | UI에서 HOLD 전체를 선계산한 뒤 이진탐색·선형보간. Head는 Stage에서 설정값으로 시정수 3 s, Stage 일정. COOL은 1.4 s 시정수의 표시용 지수함수, 5 s 시연 | 동일 지수경계는 원본 비교 때만 재생. COOL도 HOLD 마지막의 6노드 엔탈피부터 적분 |
| 1281–1322 · profile, shapeAt, equilibriumHeight | 반경 37.5 µm·높이 30 µm로 부피 고정. 12–30 µm 구간 0.1 µm 간격의 측면적 표, Simpson 40분할. 핀 고정 곡면과 힘의 위치에너지 합의 최소점 | 입력 지름·초기 높이·하한마다 표를 생성. 모든 계산 SI. 렌더링과 위험 판정에 같은 벌지와 최대 직경 제공 |
| 1323–1380 · simulate, uncertainty | 고정 레시피 힘 × 0.05 / 2,000. 면적 기울기는 ±0.06 µm 유한차분. 전진 Euler로 액상분율² × min(점성속도, HOLD 속도). F=0에서도 표면에너지 항에 의한 압착 가능. 8개 대안 조합을 민감도 범위로 표시 | 입력값은 그 구간의 실제 모의 접촉력. 매 구간 접촉수와 힘을 갱신. 형상표 동일 구간의 기울기 사용. 외부 압착력 0에서는 높이 유지하는 위치구속 모드 |
| 636–641 · geometricOverlapPercent, rotationOffsetUm | 같은 원 두 개의 XY 교집합 비율, θ는 4 mm 가정 반경의 별도 현 길이. 실제 bump 하중·열회로는 겹침과 독립 | 패드별 중심좌표를 θ만큼 회전한 뒤 XY 이동. 겹친 대응쌍 수로 하중 분배. 평균 겹침이 joint 접촉저항에 반영됨 |
| 1392–1445 · evaluate | 종료시점−최초 완전용융을 dwell로 사용. 전 과정의 냉각·재용융을 구별하지 못함. 미용융/짧은 dwell, 10/15% 압축, 최대 직경 100/130 µm를 우선순위화. Kim 80°C 인근은 별도 validationWarning | HOLD 중 액상 체류 합과 연속 최장 시간, 모든 이유 코드 반환. 명목 피치에서 최대 직경을 빼서 위험 분류 |
| 887 이후, 1447 이후, 1539–1595 · HMI / microscope | 설정 → 열 및 형상 선계산 → holdElapsed로 표시 → HOLD 종료 팝업. 현미경이 LatheGeometry를 만들고 Cu와 Si가 함께 내려간다. COOL·release 형상 동결. HMI의 등가 원통 직경과 위험도의 최대 직경은 다름 | DOM·Three.js 없는 ES 모듈을 별도로 제공. HMI·Macro·Micro는 같은 tick의 출력값 사용. 기존 Learn Mode는 원본으로 계속 실행 가능 |

DOCX §3–6의 물리 흐름은 코드와 일치한다. 다만 원본 options의 initialHeightUm, initialDiameterUm, minHeightUm를 변경해도 closure의 H/R/V 및 형상표는 고정된다. 위험 계산만 바뀐 지름을 읽을 수 있다. WP03은 형상 변경을 별도 테스트한다. 원본의 하중 표시 구간(8/12 N), 접근속도 구간과 단순 초과하중 힌트는 물리 입력 이력에 사용하지 않는다.

이 모듈이 예측하는 값은 한 대표 접합부의 평균 온도·이상화한 형상·규칙 기반 위험이다. 원본의 시각화용 3개 범프, 시편 전체 사이트 수, 실제 힘을 전달하는 사이트 수는 다른 항목이다. 확인된 소스와 모델식은 [문헌 검토](LITERATURE_REVIEW.md), [계산식](PHYSICAL_MODEL_EQUATIONS.md)에 정리했다.
