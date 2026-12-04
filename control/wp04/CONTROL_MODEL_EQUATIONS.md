# WP04 제어 모델과 수치 구현

## 열 경로와 센서

Heater, Tool, Insulator, Loadcell body, Mount는 WP02 baseline_10mm의 열용량·전도·대류·복사 계수를 재사용한다.

~~~text
C_i dT_i/dt = δ_i,heater (P_head,actual − Q_draw)
              − G_i,amb (T_i − T_amb) − B_i (T_i⁴ − T_amb⁴)
              − Σ G_ij (T_i − T_j)
C_stage dT_stage/dt = P_stage,actual − (T_stage − T_amb)/R_stage
~~~

Heater C=109.7712 J/K, 전력 범위 0–120 W. WP02의 2.1124 K/W는 400°C 평균 정상점의 등가 저항이다. 5노드에 이미 열손실을 넣었으므로 등가 저항을 다시 합산하지 않는다. Head 개루프 전력은 학습용 공칭 계수 0.385 W/K에 램프 온도차를 곱한다. 척은 WP02에서 열경계만 지정했으므로 가상 C=60 J/K, R=2 K/W, 0–60 W를 채택했다. 각 폐루프는 공칭 개루프 전향항과 PID 보정을 합한다. 효율 배율은 실제 모의 입력 전력을 낮춘다. 외란은 가상 히터 노드의 열유출 W이고 주변온도 이하 강제 냉각은 계산 범위 밖이다.

Head 모의 센서는 Heater 평균, 척 센서는 척 lump를 읽는다. WP03 경계는 얼굴면 평균을 근사한 ROM의 Tool 온도와 척 온도다. Joint는 시편 내부 계산값이다. 시편 열량을 장비에 되돌려 넣는 양방향 결합은 생략했다. 열 적분은 10 ms 전진 Euler, 초기 25°C, 냉각 명령 0 W다.

## PID와 관측

기준 r은 지정 상승률만큼 목표로 이동한다. 센서는 순수 지연의 ring buffer 후 1차 필터를 적용하고 같은 seed의 균등 잡음과 바이어스를 더한다. 기본 지연은 Head 0.20 s, Stage 0.10 s, Load Cell 0.04 s다.

~~~text
e = r − y_meas
d_k = d_(k−1) + dt/(τ_d + dt) [(y_k − y_(k−1))/dt − d_(k−1)]
u* = u_ff + Kp e + I − Kd d_k
u = clip(u*, u_min, u_max)
I_candidate = I + Ki e dt
~~~

예상 포화를 오차가 심화하는 방향이면 적분 갱신을 생략한다. 기본 Kd=0이고 Lab에서 Kd와 필터링된 측정 미분의 영향을 실험한다. Kp/Ki/Kd 단위는 온도에서 W/K, W/(K·s), W·s/K, 하중에서는 (m/s)/N, (m/s)/(N·s), m/N이다. 기본 이득은 Head 4/0.025/0, 척 5/0.065/0, 하중 1.5×10⁻⁶/3×10⁻⁶/0이다. [조건부 적분 참고](https://www.mathworks.com/help/simulink/slref/anti-windup-control-using-a-pid-controller.html)

## Z축, 접촉 및 보상

볼스크루 속도는 τ=25 ms의 1차 응답으로 근사한다. 하향 양수, 0–400 µm 스트로크, 10–100 µm/s 접근, 힘 제어 ±25 µm/s, 최대 후퇴 100 µm/s이다. 초기 간격 200 µm에서 지연 센서가 0.4 N 이상이면 공통 P 캡처로 0.6 N을 유지한다. HOLD에서 5 N/s 램프를 적용한다. 모의 독립 힘 한계 20 N과 로드셀 18 N 추가 하강 차단은 별개다.

~~~text
k_total = (1/k_structure + 1/k_contact)⁻¹ ≈ 1.661 MN/m
g_free = g_initial + Δgap_thermal + (h_initial − h_solder) − z_down
gap = max(0, g_free)
δ_contact = max(0, −g_free)
F_actual = k_total δ_contact
v_ff,force = (F_set[k] − F_set[k−1])/(k_total dt)
~~~

WP02의 k_structure=9.814 MN/m에는 기계 지지 추정이 포함되어 있다. 접촉 2 MN/m는 시편의 가상 탄성 계수다. 진공으로 시편이 장착되고 간극이 닫혔을 때 반력이 생긴다. WP03에서 얻는 솔더 높이 감소는 다음 간극 계산에 한 번 반영한다.

WP02의 Δgap>0은 간극이 벌어지는 방향이다. 하향을 양수로 하므로 z_down,ff=+Δgap_est가 간극 변화를 상쇄한다. 열변위를 하향 폐쇄 방향으로 정의하면 z_comp=−Δz_thermal과 같다. 전향항은 공칭 명령으로 적분한 WP02 추정 열갭의 변화율을 축 속도에 더한다. 실제 모델의 열팽창 자체는 그대로 발생한다. 척 범위는 WP02 298.15–373.15 K다. 외란 시 열갭 추정 오차를 센서로 보정하는 관측기는 미식별이다.
