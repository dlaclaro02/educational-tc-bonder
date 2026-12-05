# 교육용 TC Bonder
헤드·하중 센서·단열재·히터·툴·스테이지를 갖는 가상 장비에서 학생이 픽업, 비전 정렬, 가압, 용융, 냉각과 복구를 수행한다. v4.7 Learn과 Macro–Micro 연동을 유지하고 v5.0 개정판에서 제어 실습, 공정창 탐색과 오류 진단을 제공한다.

제출 ZIP을 풀어 05_Simulator_Final의 HTML을 데스크톱 Chromium에서 연다. 소스에서는 Node.js 24로 저장소 루트에서 `node scripts/build-v5.mjs --revised`를 실행한 후 simulator/dist/v5의 Revised HTML을 연다. Three.js r155는 포함되어 있다. 검증 명령은 [영문 안내](README.md)에 있다.

Learn의 지정 경계 Reference는 최종 솔더 높이 21.60 µm를 재현한다. 가상 장비에서는 국부 열·구조 계산에서 얻은 축소 모델과 온도·하중 피드백으로 시편의 경계 이력을 계산한다. 접합 온도는 추정값이다. 개선 장비 조건 295/98°C, 6 N, 15 s에서 21.41 µm, 액상선 여유 0.15 K를 얻었다. 실제 접합 건전성과 광학 반복성은 미측정이다. [시험 기록](validation/wp08), [문제 해결 내역](docs/issues), [버전 이력](CHANGELOG.md)을 제공한다. 발표용 한국어 음성 시연은 제출 패키지의 08_Demo_Video에 있다.
