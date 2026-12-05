# WP07.5 → WP08

- Chromium에서 TC_Bonder_Simulator_v5_0_Revised.html을 연다. 원본 v5.0 파일과 별도 이름을 유지한다.
- Learn에서는 320/100°C 지정 경계의 Reference 21.60 µm를 보여 준다. 가상 장비 모델의 레시피와 구분한다.
- Control Lab의 기존 장비에서 검증된 히터 PID를 적용할 수 있다. −5.546→−0.234 K는 CONTROL_IMPROVEMENT_RESULTS의 동일 공식 명목 케이스다. UI의 기본 예열과 검증 케이스에서 정의한 접근 시각을 혼용하지 않는다.
- Process Window에서 개선 장비 모델, Head 255–295°C 및 하중 6–14 N을 축당 5점, Stage 98°C, HOLD 15 s, 예열 1,100 s로 계산한다. 295°C/6 N 셀을 선택한다. 5/25는 이 시험, 105.28°C/0개는 초기 범위다.
- 2,356.30초는 예열과 냉각을 포함한다. 3D 자동 실행은 40배속을 활용한다. 발표에는 액상선 여유 0.15 K, 400°C 미달 및 실물 릴리스 보류를 포함한다.
- Troubleshooting의 Case 04는 기존 영점 및 ACK→Recover→Reset을 사용한다. 고온 스윕의 초기 과온과 조기 접촉 기록도 남아 있다.
- figures/의 계산 그림과 원본 CSV를 사용한다. 현장 시연과 음성 MP4 제작은 후속이다.

## 재현

저장소 루트에서 아래를 실행한다.

    OPENBLAS_NUM_THREADS=1 python validation/wp075/thermal.py
    OPENBLAS_NUM_THREADS=1 python validation/wp075/sensitivity.py
    node validation/wp075/control-study.mjs
    node validation/wp075/process-study.mjs
    node scripts/build-v5.mjs --revised
    npm test
    node --test hardware/wp02/rom.test.mjs
    node validation/wp075/verify-candidate.mjs
    python validation/wp075/figures.py
    python validation/wp075/browser-candidate.py --chromium /path/to/chromium

원격은 docs/GITHUB_FINAL_HANDOFF.md를 따른다. 개정 보고서의 복원용 Markdown과 Python 조판 코드는 산출물 묶음에 있다.
