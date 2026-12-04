# Resolve CAD and recover thermal expansion results

Draft ID WP01-02

## 문제 정의

조립품 참조 및 heat-to-static 결과의 식별이 필요하다.

## 기존 상태

SLDASM·CWR·로그는 동봉, SLDPRT·STEP 미확인.

## 해결 방법

Pack and Go 입력 확보, 구성별 references와 기존 CWR/조건 검증, 툴–기판 UZ 차 추출.

## 완료 조건

- [ ] 누락 목록, study 구성·단위·프로브 및 재사용 판정이 남는다.

## 관련 파일

baseline/manifest.json, hardware/cad/, hardware/fea/

## 검증 방법

호환 SolidWorks에서 resolve 및 원 study plot/export를 대조한다.
