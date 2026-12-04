# Implement latched safety interlocks

Draft ID WP01-07

## 문제 정의

일시정지 방식으로 센서 오류, 과온과 과하중을 처리하기 어렵다.

## 기존 상태

원본 E-stop 재클릭은 튜토리얼 재개.

## 해결 방법

래치, 차단, 원인 해소 확인, 수동 reset 및 새 run 발급.

## 완료 조건

- [ ] fault 당 히터 0과 추가 하강 차단, 자동재시작 차단이 증명된다.

## 관련 파일

control/, validation/cases/, docs/MODEL_INTERFACE.md

## 검증 방법

E-stop·센서 결측·과온·과하중과 동시 발생을 주입한다.
