# Build equipment fault diagnosis mode

Draft ID WP01-09

## 문제 정의

장비 오류 원인과 공정 위험의 근거를 가르쳐야 한다.

## 기존 상태

기존 GUI에는 솔더 위험 팝업. 장비 fault 원인 흐름 미구현.

## 해결 방법

주입 UI, 사건 타임라인, 센서 값/한계 및 복구 안내.

## 완료 조건

- [ ] 오류 코드와 위험을 독립 표시하며 fault 복구와 데이터 추적이 가능하다.

## 관련 파일

simulator/src/, control/, docs/TROUBLESHOOTING.md

## 검증 방법

정상/센서 이상/과하중에서 표시와 run log를 대조한다.
