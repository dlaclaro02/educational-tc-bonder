# Implement force feedback control

Draft ID WP01-06

## 문제 정의

접근과 접촉 이후에 압축 힘의 폐루프가 필요하다.

## 기존 상태

기존 힘은 HMI 표시 신호. 50 N 구조 결과는 제어와 별개.

## 해결 방법

가상 로드셀, Z 명령과 접촉 전이, 하중 포화·drift 대응 구현.

## 완료 조건

- [ ] 접촉 전 하강 가드, 접촉 이후 힘 추종 및 과하중 이력이 로그에 기록된다.

## 관련 파일

control/, models/mechanical/, hardware/fea/

## 검증 방법

접촉 강성·센서 지연 변화와 동일 plant A/B를 시험한다.
