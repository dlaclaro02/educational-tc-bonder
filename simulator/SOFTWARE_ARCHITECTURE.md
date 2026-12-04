# WP05 소프트웨어 아키텍처

~~~mermaid
flowchart TD
  UI["Learn · Control · Window · Troubleshooting"] --> R["공용 실행·로깅 API"]
  R --> M["WP04 상태·PID·인터록"]
  M --> P["WP02 열·기구 plant"]
  P --> S["WP03 접합 물리"]
  S --> M
  R --> V["3D · 그래프 · CSV/JSON"]
~~~

| 구성 | 소스와 책임 |
|---|---|
| 배포 | scripts/build-v5.mjs가 SHA-256으로 원본과 Three.js를 확인한다. 원본 장비·실습 마크업 위에 UI 및 ES 모듈 래퍼를 삽입하고 r155를 포함한 단일 HTML을 생성한다 |
| 장비 표현 | baseline/TC_Bonder_3D_Learn_v0_4_7.html의 WebGL room, machine, camera, HMI·Micro 기하와 MORI를 재사용한다 |
| 조작 어댑터 | simulator/src/v5/learn-bridge.js가 기존 버튼과 3D picking을 실행 API에 연결한다. Macro와 Micro를 같은 모델 스냅숏으로 갱신한다. X/Y/θ 시각적 모션, coarse jog 및 초기 제로 정렬 교육 흐름은 기존 표시 단계다 |
| 공유 실행 | run.mjs에서 범위·프로필·가정·seed를 확인하고 WP04 machine을 호출한다. 접촉 후에는 WP03을 통해 용융·압착·분류를 계산한다 |
| Control / Troubleshooting | dashboard.mjs가 2,000 tick 청크 사이 UI에 제어를 돌려준다. 제어 체크는 WP04의 10 ms tick에서 실행한다 |
| Process Window | dashboard.mjs가 오프라인 Blob Worker에 labs.mjs의 실행 규칙을 보낸다. 한 셀 완료 때마다 갱신하고 취소하면 Worker를 종료한다 |
| 기록 | Run JSON에 코드·입력 해시, seed, 설정, 사용자 동작, 0.1 s 및 상태 전이 스냅숏, fault 결과를 저장한다. 주기 사이 원본 피크도 매 tick 계산해 결과에 남긴다 |
| 단위 | 내부 K/N/m/s/W. UI °C/µm/° 변환. WP03 용융 시간은 HOLD 경과값이다 |

모의 보호 채널과 브레이크는 WP04의 검증 범위다. 3D 애니메이션이 힘 PID를 호출하지 않으며, 장비 응답과 시편이 보는 경계를 각각 명시한다. Reference 입력의 10 N 고정 이력은 WP03 회귀 모드에서만 주어진다. 동일 자동 설정의 3D 및 Worker는 동일 createRun.auto() 순서와 seed를 사용한다.
