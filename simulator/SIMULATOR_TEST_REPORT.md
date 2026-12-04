# WP05 테스트 보고서

환경은 Node 24.22.3과 Chromium 131.0.6778.0이다. 배포 HTML을 file URI로 열고 HTTP/HTTPS 요청을 차단했다. 버튼과 WebGL은 실제 Chromium에서 확인했고 알고리즘 회귀는 Node로 실행했다.

| 검증 대상 | 실제 시험 결과 |
|---|---|
| v4.7 보존 | baseline 파일의 기존 태그와 SHA-256 일치. 원본 회귀 6개 통과 |
| Learn/HMI/Macro–Micro | 두 WebGL View, 진공, Vision, X/Y/θ, Z, BOND, HOLD, 냉각, 릴리스 및 Reset 확인. Reference에서 최종 동결 높이 21.60 µm, Joint 최고 258.03°C |
| Control Lab | 여섯 패널 그래프, 설정 저장, 타임라인과 결과를 담은 JSON 다운로드. 프로필 입력 범위 확인 |
| Process Window | Blob Worker 실행. 81점 요청 중 취소, 이후 9점 재실행, 수치 여유 지도, 셀 상세, CSV. 선택 셀 3D 재실행과 CSV의 Peak Joint·높이·사이클시간·장비 에너지 수치 일치 |
| Troubleshooting | Case 04 Challenge에서 정답 표시 없이 ALARM 확인, ACK→영점 조정→복구·Reset→재실행 비교. 8개 Case 생성과 개선 지표는 Node로 전수 확인 |
| E-stop 및 반복 실행 | E-STOP에서 신규 동작 차단과 래치, ACK 후 감독 복구, Reset, IDLE 확인 |
| 자동 수치 시험 | npm test 30개, WP02 ROM 2개 통과. 모듈 범위·가드·seed 일치·공정창 및 8개 진단 변화 검증 |
| 화면 | 1440×900에서 4개 모드 촬영. 900×760에서 모드 바와 Lab의 가로 오버플로 검사. 브라우저 스모크에서 스크립트 오류 0건 |

Reference에서 용융 시각은 10 ms와 교차 보간을 사용해 4.441 s/4.983 s다. 원본 50 ms 표본의 4.45/5.00 s와 표시 정밀도가 다르다. 설계·센서·공정 실험 검증은 WP05의 검증 범위 밖이며, 다른 브라우저 엔진과 터치 장치의 전수 회귀는 미수행이다.

## 재현

~~~sh
npm run build:v5
npm test
node --test hardware/wp02/rom.test.mjs
python -m pip install playwright
python -m playwright install chromium
python validation/browser-wp05.py --screenshots simulator/screenshots
~~~

설치된 Chromium 실행 파일이 있으면 마지막 명령에 --chromium 경로를 지정할 수 있다.
