# WP06 소프트웨어 회귀 시험

**실행일 2026-12-04 · Node 24.22.3 · Python 3.12.16 · Chromium 131.0.6778.0 + SwiftShader**

원본 v4.7은 Three.js 로컬 로더만 선택한 WP01 오프라인 사본으로 WebGL을 열었다. 신규 배포본 SHA-256은 d2b436cbb3da5006fbcd555f0e225f0c5aa31fdd078ac315f69fe9af2ffe5283이며 v5.0 태그에서 재빌드한 파일과 일치했다. HTTP/HTTPS 요청을 차단한 file URL에서 실행했다.

| 시험 | v4.7 | v5.0 | 판정 |
|---|---|---|---|
| Vacuum Pick-up 및 Vision X/Y/θ | 단계 0, 1과 원점 정렬 | 버튼으로 픽업 완료, X/Y/θ 원점 조작 | Pass |
| Z-axis Approach | 미세 접근과 CONTACT 전이 | Z Jog 뒤 모의 지연 센서로 접촉 감지, PREPARE 진입 | Pass |
| Heating/HOLD 및 Micro | 피크 258.03°C, 21.60 µm, 두 WebGL canvas | 두 WebGL canvas와 동일 레시피에서 솔더 최고온도·형상 회귀 | Pass |
| COOL / Release / Completion | 형상 보존, 7단계 및 최종 팝업 | 릴리스 기준을 거쳐 원점과 COMPLETE, 재시작 버튼 | Pass |
| Emergency Stop / ACK / Reset | 일시정지 토글. 래치 복구는 N/A | 차단, 모드 전환 가드, ACK/Recover/Reset | Pass, 각 버전 설계 기준 |
| Control Lab | N/A | 여섯 응답 패널, 범위 초과 입력 차단, 설정 저장, Run JSON | Pass |
| Process Window | N/A | 81점 요청 중 취소, 이어 9점 계산 완료, 수치 지도, CSV와 3D 재실행 값 대조 | Pass |
| Troubleshooting | N/A | Challenge 모드의 로드셀 영점 오류, 알람, 복구, 재시험 | Pass |
| 해상도 | 1280×800 회귀 | 1440×900 조작 및 900×760 바·Lab 가로 오버플로 확인 | Pass |
| 자동 수치·단위·계약 | 원본 SHA 및 회귀 | npm test 30개 + WP02 ROM 2개 | Pass |

v4.7의 브라우저 회귀는 원래 워크스페이스 테스트를 다시 실행했다. v5.0 브라우저는 배포본 오프라인 회귀를 재실행했다. Node의 8개 Troubleshooting 주입 및 재시도 검증과 별개로 WP06에서는 핵심 3개를 독립 실행했다. Edge·Safari·Firefox 및 실물 입출력은 Not Tested다. v5.0의 모의 명령 차단이 물리 안전회로의 성능을 나타내지 않는다.

[원본 로그](evidence/browser-v47.log) · [v5.0 브라우저 로그](evidence/browser-v5.log) · [Node 로그](evidence/node-regression.log) · [자동화](../../validation/browser-wp05.py)
