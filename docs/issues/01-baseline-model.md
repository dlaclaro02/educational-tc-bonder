# Audit the v4.7 code and physical models

Draft ID WP01-01

## 문제 정의

고정 기준선에서 열·압축·판정 경로와 기존 UI를 재현한다.

## 기존 상태

원본 audit 및 Node 4개 레시피 재현은 완료. UI 수동 범위 및 일반화는 후속.

## 해결 방법

모듈 입출력, 단위, 상수·범위와 v4.7 오차 허용치를 문서화한다.

## 완료 조건

- [ ] 원본 해시와 네 fixture 통과, 모델 구성·한계가 보고서 근거에 연결된다.

## 관련 파일

baseline/, validation/tests/, models/

## 검증 방법

npm test와 기준선 시연 화면을 기록한다.
