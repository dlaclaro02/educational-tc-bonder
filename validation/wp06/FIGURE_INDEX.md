# 보고서용 Figure 인덱스

PNG 300 dpi, SVG 및 PDF를 같은 이름으로 제공한다. 그림 생성기는 figures.py이며 아래 CSV만 읽는다. 축의 단위와 조건은 각 그림에 포함했다.

| Figure | 근거 CSV | 용도 |
|---|---|---|
| 01 Transient Thermal Response | data/THERMAL_TRANSIENT_RESULTS.csv | 10/15 mm에서 히터·툴·로드셀 응답 |
| 02 Thermal Structural Comparison | 같은 thermal CSV 및 STRUCTURAL_STIFFNESS_RESULTS.csv | 240 s 평균과 1–50 N 국부 갭 |
| 03 Relative Thermal Displacement | data/THERMAL_DISPLACEMENT_RESULTS.csv | 열갭 부호와 ROM 비교 |
| 04 Temperature Control | data/CONTROL_TRACES.csv | 개·폐루프 및 대체 이득의 18 W 외란 |
| 05 Force Control | data/CONTROL_TRACES.csv | 10 N 힘·로드셀 및 오프셋 비교 |
| 06 Approach Peak | data/CONTROL_RECALCULATED.csv | 접근속도와 센서 지연별 피크 |
| 07 Process Window | PROCESS_WINDOW_RESULTS.csv | 지정 경계와 실제 장비 모델 비교 |
| 08 Reference Optimized | data/RECIPE_TRACES.csv, RECIPE_COMPARISON.csv | 동일 36개/1 가정의 접합·높이 비교 |
| 09 Physical Sensitivity | data/SENSITIVITY_ANALYSIS.csv | 범프수/분담률·열전달 계수 |
| 10 Fault Recovery | data/FAULT_TRACES.csv | 세 주입과 조치 뒤 응답 |

[그림 폴더](figures/)
