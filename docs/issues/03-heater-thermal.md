# Model heater rise and cooldown

Draft ID WP01-03

## 문제 정의

고정 400°C 열경계와 실제 전력 응답을 연결할 모델이 필요하다.

## 기존 상태

원본 head 지수 경계, 냉각 데모. 장비 R/C는 미식별.

## 해결 방법

Head/Stage 전력–열 RC 및 냉각 모델 구현, 실측 또는 가상 파라미터의 근거 기록.

## 완료 조건

- [ ] 전력과 온도·냉각 이력, 적용 범위와 식별 상태를 출력한다.

## 관련 파일

models/thermal/, models/parameters/, docs/MODEL_INTERFACE.md

## 검증 방법

동온 유지, power step, 에너지 잔차와 시간 간격 수렴을 검사한다.
