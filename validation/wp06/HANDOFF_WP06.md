# WP06 인수인계 · WP07/08

**결론** WP05의 오프라인 실습 앱 기능 회귀를 통과했다. 장비 기준 최종 릴리스는 명목 온도와 WP02 장비 공정창의 실패 및 물리 검증 미확보 때문에 보류했다. 기준 버전은 v5.0 e62c884이며 원본은 v4.7 dc4a3f7이다.

## 보고서·시연에 인용할 결과

| 결과 | 수치 | 근거 |
|---|---|---|
| 원본 Reference 회귀 | 258.03°C, 높이 21.60 µm. 10 ms의 용융 시작/완료 4.441/4.983 s, 원본 4.45/5.00 s | KPI_COMPARISON.csv |
| 폐루프 온도·힘 효과 | 18 W 외란 온도 RMSE 61.21→2.29 K. 명목 힘 램프 RMSE 5.289→0.0895 N (보고 간격 기준) | CONTROL_RECALCULATED.csv, 그림 04/05 |
| 명목 히터 제한 | HOLD 마지막 25% 평균 목표−실제 −5.55 K, 절대기준 2 K 미달 | C-01 |
| 단열재 변경 | 10→15 mm, 240 s 로드셀 몸체 평균 75.97→69.30°C 및 툴면 52.14→50.93°C | HARDWARE_AUDIT.csv, 그림 01–03 |
| 지정 시편 경계 공정 최적화 | 기준 320/100°C·10 N·20 s → 후보 300/100°C·6 N·15 s. 같은 모델 후보간 공정시간 28.26→23.03 s, 피크 10.40→6.47 N, 높이 20.89→24.72 µm, 여유 32.06→43.16 µm, 완전 용융 유지 15.02→8.52 s | RECIPE_COMPARISON.csv, 그림 07/08 |
| WP02 장비로 같은 주제 탐색 | 25조건 모두 후보 없음, 최고 접합부 105.28°C | PROCESS_WINDOW_RESULTS.csv |
| 대표 트러블슈팅 | 열저하 22.99→5.62 K, 접근 과하중 20.05→10.39 N, 오프셋 0.640→0.0056 N | FAULT_RECOVERY_RESULTS.csv, 그림 10 |

표의 열·힘·시간은 모두 가상 계산 또는 WP02 대체 해석이다. 선정 레시피는 같은 36개/1 배열을 기준으로 비교했다. Reference 재현의 2,000개/0.05는 원본과 직접 비교하는 별도 가정이다. 지정 경계의 장비 에너지 909.19→624.23 J는 같이 실행한 제어 모델 적산이다. 가상 경계 온도를 생성하는 데 필요한 실제 에너지는 이 비교에서 식별하지 않았다.

## WP07 및 WP08 사용 목록

- WP07은 [추적표](REQUIREMENTS_TRACEABILITY_FINAL.md), [하드웨어 검증](HARDWARE_VERIFICATION.md), [검증 결과표](VALIDATION_RESULTS.csv)로 요구사항과 관측 결과를 대응한다. [Figure 인덱스](FIGURE_INDEX.md)의 PDF/SVG를 보고서·발표에 사용한다.
- WP08은 v5.0 오프라인 HTML에서 Learn Reference와 WP02 Control Lab, Process Window의 지정 경계 및 plant 대비, Troubleshooting Case 04를 시연할 수 있다. 교수님 실제 장비/대체 시연 요구, 라이브 배치·녹화 음성은 별도 확인이 필요하다.
- [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)에 WP02–05 수정 조치와 다시 합격 판정하는 방법을 기록했다. [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md)를 WP07/08에 그대로 공유한다.
