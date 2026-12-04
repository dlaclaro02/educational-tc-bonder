# Implement temperature PID

Draft ID WP01-05

## 문제 정의

Head/Stage 설정 추종과 외란 복원이 필요하다.

## 기존 상태

기존 온도는 경계 모델이며 피드백은 미구현.

## 해결 방법

포화·anti-windup, 열 센서 지연, 고정 tick에서 모의 PID 구현.

## 완료 조건

- [ ] 개루프와 같은 plant에서 RMSE, overshoot, 정착, 포화가 기록된다.

## 관련 파일

control/, models/thermal/, validation/cases/

## 검증 방법

냉간 기동과 열손실 교란 step을 동일 seed로 실행한다.
