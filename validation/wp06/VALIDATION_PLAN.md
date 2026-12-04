# WP06 통합 검증 계획

## 기준과 버전

검증 대상은 원본 v4.7 태그와 WP05 배포 태그 v5.0이다. 원본 구현과 시험 기준을 보존하고 별도 브랜치에서 검증했다. 배포본과 동일 소스로 재구축한 HTML의 SHA-256을 대조했다. 수치 판정식·입력·seed 42는 [validation_protocol.json](validation_protocol.json)에 기록했다. 교수님 안내 p.9와 p.12–17, PBL p.4·7–9의 기준을 분리하며 팀 자체 성능 기준은 [최종 추적표](REQUIREMENTS_TRACEABILITY_FINAL.md)에 연결했다.

| 검증 단위 | 실행과 기대 결과 |
|---|---|
| 레거시 회귀 | v4.7 HTML의 inline 계산과 8개 단계 UI를 각각 실행한다. 같은 320/100°C 시편 경계, 10 N, 20 s, 50 ms와 2,000개/0.05 가정의 WP03 계산은 피크 차이 <10⁻⁴ K, 높이 차이 <0.001 µm 기준을 적용한다. 10 ms 배포 Reference 및 36개/1 대안은 별도 열로 비교한다 |
| CAD·해석 | 도면·PPT에서 설계 수치의 출처와 경계를 대조한다. 120 W × 240 s 및 25°C 척 조건으로 두 WP02 대체 블록의 열 이력과 50 N 국부 탄성 해를 검토한다. 하중 반력 오차 <10⁻⁶ N, 상대변위 산술 오차 <10⁻¹² m, 열량 잔차가 입력 28.8 kJ의 10⁻⁵ 이하를 확인한다. 중간 격자 재계산 허용 상대오차 10⁻⁷ |
| 제어 | 같은 plant에 개루프/폐루프를 적용한다. 명목 HOLD 마지막 25%에서 Head 평균 부호오차 절댓값 ≤2 K, 힘 ≤0.5 N. 같은 18 W 열유출에서 추종 RMSE 감소. 접근·힘 응답·센서 편차·전력 저하·보상 및 정지 이벤트를 직접 재계산한다 |
| PID 후속검증 | 0.2 s 표본의 판정은 그대로 보관한다. 정착시각 동률이 로그로 분해되지 않을 때 동일 case의 10 ms 로그로 동일 기준을 다시 적용한다 |
| 시편 물리 | 역학과 열량은 SI로 검사한다. 6개 dt, 마지막 두 간격에서 Δh ≤0.01 µm 및 Δt_melt ≤0.005 s. 누적 에너지는 절댓값 경계 열량 합으로 정규화하고 단면 수치구적으로 부피 폐합을 재산정한다. β와 형상 제한 시험, 대용물성과 문헌조건을 확인한다 |
| 공정창 | 고정 Stage 100°C·HOLD 20 s의 Head×하중 9×9를 실행한다. 지정 경계에서 5×3×3를 추가 탐색한다. 고정 Stage 95°C, 사전가열 440 s, HOLD 20 s인 WP02 plant 5×5는 적용 가능성 시험이다. 후보는 정상 종료와 기존 WP03 기준을 모두 충족한 조건이다. 최단 사이클, 큰 간격, 낮은 모델 적산 에너지 순으로 선택한다 |
| 진단 | Heater 효율 55%, 100 µm/s 접근과 추가 센서 지연 0.30 s, 무부하 오프셋 +0.65 N의 세 조건. 모델 신호와 이벤트로 증상을 확인하고 정상화 조치 후 새 Run의 같은 물리량을 비교한다 |
| 브라우저 | Chromium + SwiftShader, HTTP 차단, file URL. v4.7 조작 회귀와 v5.0 4개 모드, 안전 복구, 내보내기, 스윕 취소, 제한 입력, 1440×900 및 900×760을 확인한다 |

### 재현

저장소 루트에서 Node 24와 Python 3.12를 사용한다. Python SciPy 1.17 및 NumPy 2.3.5는 해석 점검용, Matplotlib 3.10.8은 그림용이다. 브라우저 시험에는 Python Playwright와 Chromium을 사용한다.

~~~sh
npm run build
npm run build:v5
npm test
node --test hardware/wp02/rom.test.mjs
python validation/wp06/browser-v47.py --chromium /path/to/chromium
python validation/browser-wp05.py --chromium /path/to/chromium
node validation/wp06/run-validation.mjs
node validation/wp06/gain-check.mjs
python validation/wp06/hardware-audit.py
python validation/wp06/assemble-results.py
python validation/wp06/figures.py
~~~

원본 CSV 보존을 위해 전체 격자 재해석은 임시 폴더에 solve_wp02.py, validate_wp02.py, inputs.json, MATERIAL_PROPERTIES.csv를 복사해 시작했다. WP06에서 계산 완료를 확인한 범위는 두 형상의 3단계 120 W 과도 프로브 및 중간 격자 탄성·열갭 감사다. 추가 전체 모델 재생성은 합격 판정의 근거에 포함하지 않았다. hardware-audit.py는 핵심 구간 재실행과 배포 CSV 보존식 점검을 수행한다. 핵심 자료는 HW와 SW의 물리 검증 여부를 각각 평가할 수 있게 기록한다.
