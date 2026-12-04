# CAD 및 기존 해석 검토

Educational TC Bonder v5.0 · WP02 · 2026-12-04

입력은 WORK 00의 PROJECT_BRIEF, MODEL_INTERFACE, BASELINE_ANALYSIS와 중간고사 D2 조립도, D3 CAD 캡처, PPT #10–16, CAD Material ZIP이다. 원본 아카이브의 전체 체크섬은 WP01 `baseline/manifest.json`에 있다.

## 하중 경로와 기존 도면

D2의 외접치수는 mm다. 조립 관계는 D2/D3 및 PPT #10–11의 설계 의도다. 실제 반력 경로·체결 치수는 원본 조립품이 복구되면 확인한다.

| 부품 | 기존 도면·보고 | WP02에서 사용한 범위 |
|---|---|---|
| Base·Frame | Base 500×450×15, 컬럼 L/R 40×40×500, 상부 빔 400×40×80. Frame 6061-T6 | 기존 장비 기준. 전 프레임 탄성은 별도 가정 민감도 |
| Z Head | Backplate 150×16×280, carriage 105×24×78, connector 62×34×18. Z rail 12×8×220 두 개 | 커넥터 일부를 30×30×10의 Al 등가 장착부로 표현. 나사 체결부·가이드 프리로드는 미확인 |
| Ball screw / linear guide | 백플레이트와 캐리지로 헤드 Z구동. 볼스크류 외접 12×12×240. 모델·리드·예압·지지 베어링 미확보 | 전체 서보·기구 강성으로 별도 식별 |
| Load cell | AISI 304 외접체 30×30×20, connector 아래·단열재 위 | 304 연속체. 내부 변형빔·정격·온도·계측 바이어스 미확보 |
| Thermal insulator | Al₂O₃ 40×40×10 | A-479 대용, 등가 접촉열전달 적용 |
| Heater / Tool | Cu 40×40×20 / 툴 20×20×45 (PPT 304) | 툴 아래 접합면, Cu 히터 체적 발열. 카트리지 형상 미확보 |
| XYθ / Chuck | X 150×150×15, Y 130×130×12, θ 110×110×12, chuck 50×50×10. 예시 Si 10×10×0.5, BT 15×15×0.3 | Chuck만 Al 대용 블록. 10×10 중앙 비교 패치와 실제 접합면의 물성·패드 배열은 별도 |
| Vision | Rail 180×20×20, camera 45×40×35, lens 45×24×24 | 기준 위치/정렬 계측에 사용. 열 편심이나 실제 광학 drift는 미확인 |

## 원본 복구 가능성과 해석 근거

- 세 SLDASM 중 루트와 `열해석 new/2차`의 동명 파일은 각각 182,414 B(SHA 시작 c9374e3b40d5), 347,623 B(2d1113f67cfc)다. 별도의 MULTIBODY1은 152,426 B(9a6a25e8e989)다. 제출 ZIP에 SLDPRT·STEP이 없으며 이 환경에는 SOLIDWORKS 및 COMSOL이 없다. FreeCAD는 선행 감사에서 SLDASM에 Invalid project file을 반환했다. 어느 파트가 가상 또는 외부 참조인지와 네이티브 조립품 편집 가능 여부는 원 PC에서 확인해야 한다.
- 2차 열팽창 결과 CWR은 3,567,616 B(0751c1d67aad…)인 OLE 복합 바이너리다. BDF 46,800 B(288aa153b88f…)와 BD2 64,800 B(ebd7cb6646e2…)는 바이너리 보조 파일이다. ASCII와 UTF-16LE에서 Nastran GRID·MAT1·CTETRA·CHEXA·BEGIN BULK 레코드를 찾지 못했다. 이 BDF는 현재 근거로는 Nastran 입력으로 사용할 수 없다.
- 기존 `열팽창-BenchMark-Solver.txt`/LOG에는 Intel Direct Sparse, 5,059 nodes, 2,220 elements, 14,352 equations 및 끝난 Solver 단계가 있다. CWR에서 XYZ 변위·응력·기준온도는 추출하지 못했다. 별도 `열 1` (671,744 B), `열 2 - [열 1]` (2,535,424 B), MULTIBODY 열 1 (2,424,832 B) CWR가 있다. 경계조건과 온도 케이스 연결은 원본 트리에서 확인해야 한다.

## PPT 보고값

| KPI | 기존 근거 | 검증 공백 |
|---|---|---|
| 정상상태 설정 400°C / 범례 약 673.2 K | PPT #13, 지정온도, 주변 25°C, 대류 10 W/(m²·K), Bonded, 온도장 전역 범례 | 원본 mesh, 히터 선택면, 접촉 면 목록, 열유속·소비전력, 시간응답 미확인. 400.1°C(보고)가 독립 열원 성능을 의미하는지 판단할 입력이 없음 |
| 50 N σmax 0.090 MPa, URES 6.96 µm | PPT #14. Base 고정, 본딩 방향 힘. 최대 von Mises 0.09047 MPa 및 전체 변위 크기 6.956×10⁻³ mm | 지정 힘 면, 반력, mesh, 실제 영역·위치 불명. 들어 있는 열팽창 BDF/CWR을 이 50 N case와 동일시할 근거가 없음. 50/6.96으로 제어 강성 산정 불가 |
| RSS+margin 0.748 µm | PPT #12의 사양 가정·RSS·50% margin. WORK 00에서 0.74844 µm 재계산 | 반복정렬·열 drift와 통계 독립성 및 실측 미확인 |
| Footprint 511×480 mm | PPT #15 STEP 전체 기록. D2/D3 내부 500×450×645 mm, 외함 참조 511×480×약 645 mm | 원 STEP 없음. 외장 포함 동일 구성에서 Bounding Box 재계측 |

기존 데이터는 `prior_FEA/prior_report`로 유지한다. 이 패키지의 신규 CSV는 D2 외형 기반 3D block proxy 계산이다. 신규 STEP은 해당 대체 모델의 형상이다.

### 히터 정격의 근거 범위

40×40×20 mm Cu 블록 도면에서 보어, 카트리지 PN, 배선 또는 가열 유효 길이는 확인되지 않는다. 상용 크기·출력 참고로 RS PRO 860-7163이 외경 10 mm, 길이 40 mm, 100 W 정격을 제시한다. 블록 너비와 전체 길이가 같아 실제 삽입부·체결·온도 측정 구조는 원본 치수 확인이 필요하다. 이 부품은 실제 설치 또는 선정품으로 기록하지 않는다. 120 W와 90–150 W는 각각 교육용 열원 가정 및 민감도다. [RS PRO 860-7163](https://kr.rs-online.com/web/p/heating-elements/8607163)
