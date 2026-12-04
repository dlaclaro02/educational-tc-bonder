# Integrate the GUI and preserve the Learn flow

Draft ID WP01-10

## 문제 정의

v5.0에 신규 상태와 계측을 연결하면서 기존 학습 흐름을 검증한다.

## 기존 상태

기존 8단계, Macro–Micro, 팝업과 냉각 형상 확인.

## 해결 방법

동일 snapshot에 UI와 두 뷰 연결, export와 회귀 케이스 추가.

## 완료 조건

- [ ] v4.7의 학습 동작과 v5 데이터 표시가 각각 검증되며 배속에 물리 결과가 불변이다.

## 관련 파일

simulator/src/, validation/tests/, simulator/dist/

## 검증 방법

정상·미용융·과잉압출과 리셋을 브라우저에서 실행한다.
