# Compute the Process Window

Draft ID WP01-08

## 문제 정의

레시피 후보와 민감도를 같은 형식으로 비교해야 한다.

## 기존 상태

v4.7은 단일 레시피 판정 및 개별 감도 표시.

## 해결 방법

온도·힘·시간 스윕, 제약 및 제외 조건, 순위와 경계 케이스 저장.

## 완료 조건

- [ ] 재현 가능한 고정 grid와 조건부 후보, 누락·중단 이유가 출력된다.

## 관련 파일

models/solder/, validation/cases/, validation/results/, simulator/src/

## 검증 방법

같은 프로필과 seed로 재실행하고 경계 셀 및 null 표시를 검사한다.
