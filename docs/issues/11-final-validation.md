# Run final quantitative validation

Draft ID WP01-11

## 문제 정의

개선량과 시험 조건을 추적할 수 있어야 한다.

## 기존 상태

v4.7 회귀만 확정. 신규 폐루프·실험 KPI는 미검증.

## 해결 방법

동일 plant 개루프/폐루프/보정 및 교란 표, 공정창과 오류 복구 근거를 수집한다.

## 완료 조건

- [ ] 원시 로그와 KPI, 실패 및 미정착 사유, 근거 등급이 연결된다.

## 관련 파일

validation/tests/, validation/cases/, validation/results/, docs/

## 검증 방법

고정 버전·seed로 재실행하고 독립 계산과 대조한다.
