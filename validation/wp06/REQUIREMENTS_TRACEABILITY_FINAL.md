# 최종 요구사항 추적표

**2026-12-04 · 검증 대상 v5.0 e62c884 · 원본 v4.7 dc4a3f7**

Pass는 해당 행에 명시한 범위의 충족, Fail은 목표 미달, Partial은 일부 검증, Not Tested는 근거 미확보 또는 실검증 미실행을 뜻한다. 교수님 기말 요구와 기존 PBL KPI는 별도 근거다. 원본 안내 p.9를 렌더링해 확인했다. [기말 안내](https://chatgpt.com/library?file_id=libfile_028cfd3068e481918915ef0967fe0336&account_id=personal) · [PBL 자료](https://chatgpt.com/library?file_id=libfile_3932da090bbc8191baaf025f13e48239&account_id=personal)

## 교수님 기말 안내와 개발 이력

| ID | 요구사항 | 구현 파일 | 검증 방법 | 목표와 출처 | 관측 결과 | 상태 | 증거 | 한계 |
|---|---|---|---|---|---|---|---|---|
| F-01 | 중간 프로토타입 고도화 | simulator/src/v5, control/wp04, hardware/wp02 | 원본/배포 브라우저, 비교 런 | 기말 p.9 제어·GUI·오류 개선 | 4개 모드와 소프트웨어 개선 확인, 명목 Head 오차·plant 공정창 미달 | Partial | V-01, C-01–13, O-02, 브라우저 로그 | 가상 범위, 미해결 KPI |
| F-02 | 설계·아키텍처·트러블슈팅 기술 보고서 | simulator/SOFTWARE_ARCHITECTURE.md, validation/wp06 | 결과·구조·근거 점검 | 기말 p.9 완성 기술 문서 | 아키텍처와 검증 원자료 제공 | Partial | HANDOFF_WP06.md, 그림 | 최종 제출 PDF는 WP07 |
| F-03 | 작동 장비 라이브 시연 | TC_Bonder_Simulator_v5_0.html | 실행 가능한 가상 데모 확인 | 기말 p.9 실제 장비 및 핵심 성과 | 로컬 오프라인 데모는 실행됨 | Partial | browser-v5.log | 실제 시연·교수 승인 대체 범위 미확인 |
| F-04 | 음성 해설 동영상 | WP08 예정 | MP4·음성 채널·영상 확인 | 기말 p.9 음성 영상 | 제출용 v5.0 파일 미제공 | Not Tested | HANDOFF_WP06.md | 중간고사 영상과 별개 |
| G-01 | Commit/Revert 이력 | .git, v4.7-midterm, v5.0 | 태그 복원·해시 검증 | 기말 p.12,14,17 | 원본 태그와 배포 태그 확인 | Pass | evidence/environment.txt, node-regression.log | 원격 이력은 G-02 |
| G-02 | Branch와 PR·리뷰 | 로컬 feature 브랜치 | 브랜치, 원격 상태 확인 | 기말 p.12–14,17 | 작업 브랜치 있음, 원격 PR·리뷰 근거 미확보 | Partial | git-status.log | 인증 및 원격 주소 없음 |
| G-03 | Issue와 재검증 기록 | docs/issues, KNOWN_LIMITATIONS.md | 로컬 이슈·재시험 링크 | 기말 p.12–15,17 | 교육 사례와 개발 이슈 추적 가능 | Partial | docs/issues/13-wp05-algorithm-integration.md, FAULT_RECOVERY_RESULTS.csv | GitHub 게시·PR 연결 미확정 |
| G-04 | CAD·대용량 파일 관리 | baseline/manifest.json | 입력 계보 및 버전 점검 | 기말 p.13 | 해시·보관 정책 기록 | Partial | baseline/manifest.json, WP02 CAD 리뷰 | 원본 파트·STEP 누락 |
| G-05 | 기술 README | README.md, README.ko.md, GIT_WORKFLOW.md | 연결 문서 및 실행법 점검 | 기말 p.13 | 목적, 실행법, 모델과 협업 문서 확인 | Pass | 해당 파일 | 최종 보고서·영상은 후속 |

## 기존 PBL KPI

| ID | 요구사항 | 구현 파일 | 검증 방법 | 목표와 출처 | 관측 결과 | 상태 | 증거 | 한계 |
|---|---|---|---|---|---|---|---|---|
| P-01 | 광학 정렬 반복성 | baseline, WP02 CAD | 예산·실측 여부 대조 | ±1 µm, PBL p.7,9 | 0.748 µm RSS 예산 | Not Tested | HARDWARE_VERIFICATION.md | n회 측정 및 불확도 없음 |
| P-02 | 히터 온도·냉각 | WP02 solve_wp02, WP04 plant | 지정/전력 조건별 열 비교 | 400°C, PBL p.4,7 | 120 W 연속 약 295.76°C, 240 s 140.69°C | Fail | data/HARDWARE_AUDIT.csv | 모델 현재 설정 시험, 실물 미측정 |
| P-03 | 1–50 N 제어 | WP02 Hex8, WP04 machine | 구조·실제 추종 분리 | 1–50 N, PBL p.4,7,9 | 국부 50 N 해 있음, 가상 운전 목표 최대 18 N·트립 20 N | Partial | HARDWARE_VERIFICATION.md, C-02, C-11 | 계측 정밀도·전 구간 미검증 |
| P-04 | 풋프린트 | D2·D3, WP02 CAD 검토 | 도면과 PPT 수치 대조 | ≤600×600 mm, PBL p.4,7 | 500×450와 외함 511×480, 두 보고치 모두 기준 이내 | Partial | HARDWARE_VERIFICATION.md | 완성 조립 및 STEP 외접 실측 미확정 |
| P-05 | 열팽창 및 제작 해석 | WP02 자료 | 열·구조·갭 및 개선 검증 | PBL p.7–8 | 10/15 mm FVM/Hex8와 열갭 검토 | Partial | data/HARDWARE_AUDIT.csv, evidence/hardware-*.log | 전 조립체, 모터·가이드 공차와 실제 체결 미검증 |
| P-06 | 좌표 보정 및 10 ms PID | WP04 machine, WP05 HMI | 고정 tick·센서 분리 확인 | 10 ms, PBL p.9 | 10 ms 수치 모델·정렬/센서 UI | Partial | 제어/정지 로그, browser-v5.log | 물리 계측/카메라 캘리브레이션 없음 |

## 프로젝트 자체 목표

| ID | 요구사항 | 구현 파일 | 검증 방법 | 목표와 출처 | 관측 결과 | 상태 | 증거 | 한계 |
|---|---|---|---|---|---|---|---|---|
| T-01 | SI 파이프라인 | hardware/wp02, models/wp03, simulator/src/v5/run.mjs | 단위·잔차·같은 seed 비교 | WORK 00 MODEL_INTERFACE | 수치 재현·형상 제한·폐합 통과 | Pass | M-01/02/03, V-01 | 물성·공간 분포 미검증 |
| T-02a | 명목 Head 추종 | control/wp04 | HOLD 마지막 25% | 팀 기준 ±2 K | −5.546 K 평균 부호 오차 | Fail | C-01 | 레시피 140°C Head, 80°C Stage |
| T-02b | 힘 추종 | control/wp04 | HOLD 마지막 25%, 개루프 대조 | 팀 기준 ±0.5 N, 개선 | +0.000353 N, sampled RMSE 5.289→0.0895 N | Pass | C-02 | 가상 10 N |
| T-02c | 열손실·열팽창 | control/wp04, hardware/wp02 | 18 W 열유출 및 보상 비교 | 팀 목표 RMSE 감소 | 61.21→2.29 K; HOLD 8 s 이후 2.084→1.885 mN | Pass | C-03/09 | 모델·예열·센서 조건 고정 |
| T-03a | 지정 경계 공정창·선정 | simulator/src/v5/labs.mjs, WP03 | 9×9 + 확장 스윕 | WP03 위험 규칙과 정상 종료 | 9×9 후보 45/81. 300/100°C·6 N·15 s 선정 | Pass | O-01, RECIPE_COMPARISON.csv | 지정 시편 경계 |
| T-03b | plant 적용 가능성 | hardware/wp02, control/wp04 | WP02 5×5 스윕 | WP06에서 적용 후보 ≥1 | 후보 0/25, 최고 Joint 105.28°C | Fail | O-02 | Stage 95°C 및 440 s 사전가열의 조사 범위 |
| T-04 | 오류·출력 차단·복구 | control/wp04, simulator/src/v5 | 과온/과하중/비상정지·3개 진단 | 팀 목표 1 tick 이내 모의 명령 차단 | 출력 안전 전환, 양쪽 래치 진단 복구 및 재시험 | Pass | C-10–13, D-01/03/04 | 독립 실제 보호 검증 없음 |
| T-05 | Learn·Macro–Micro 회귀 | simulator/src/v5/learn-bridge.js, browser-wp05.py | 네 모드 오프라인 실행 | WP05 운영 기준 | Reference 재현, 수동 8 단계, CSV/JSON, Reset, Worker 취소 | Pass | REGRESSION_TEST_REPORT.md, browser-v5.log | Chromium 및 지정 해상도 범위 |
| T-06 | 정량 비교와 범위 전달 | validation/wp06 | 동일 입력·자료 인덱스 점검 | 프로젝트 계획·WP06 | 원자료·판정·수정 요청·그림 모두 연결 | Pass | HANDOFF_WP06.md | 최종 보고·시연 버전 일치는 WP07/08 |

표의 수치 시험 ID는 [VALIDATION_RESULTS.csv](VALIDATION_RESULTS.csv), [원본과 신규 KPI](KPI_COMPARISON.csv), [증거 폴더](evidence/)를 기준으로 확인한다.
