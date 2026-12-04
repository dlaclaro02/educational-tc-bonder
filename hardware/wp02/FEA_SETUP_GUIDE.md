# FEA 복구 및 실행 가이드

## 1. 원본 SolidWorks 복구

1. 원 작업 PC에서 호환 버전과 SOLIDWORKS Simulation 애드인을 확인한다. 세 조립 후보를 각 폴더에 복제하고 Resolve 후 **File → Find References**로 참조 경로, 가상부품 및 suppressed configuration을 기록한다. **File → Pack and Go**로 외부 부품, 관련 도면, Toolbox 및 Simulation 결과를 포함한다. STEP AP242를 외함 포함/제외로 각각 내보낸다. [Pack and Go](https://help.solidworks.com/2025/English/SolidWorks/Sldworks/c_pack_and_go.htm)
2. CAD-ZIP의 2차 조립품에서 기존 `열팽창`부터 연결한다. Simulation study의 Results 폴더에 대응 CWR을 복사한다. 먼저 기존 View/Probe를 내보내고 Temperature import study, time step, Reference temperature at zero strain, fixture, contact 및 force를 저장한다. 원 열 study의 시점·메쉬 매핑을 확인한 후 재실행한다. [SOLIDWORKS thermal effects](https://help.solidworks.com/2025/English/SolidWorks/CWorks/t_Include_Thermal_Effects.htm)
3. 시작면·기준점 XY를 표시한다. 같은 XY에서 tool과 substrate를 각각 Probe한다. URES는 참고로 남기고 UZ, UX, UY와 평균을 따로 내보낸다. 계산 전 모델/구성/그래프에 문서화되지 않은 입력을 미확정으로 표시한다.

## 2. COMSOL 6.3 모델 생성

| 순서 | UI 노드 | 설정 |
|---|---|---|
| 1 | Model Wizard → 3D → Heat Transfer in Solids / Solid Mechanics | 열 해석과 구조 해석을 별도 Study로 구성. 이후 Thermal Expansion coupling 추가. Geometry 단위 mm, 결과 SI |
| 2 | Geometry → Import | 복구한 STEP 또는 cad/HEAD_*_PROXY.step. 공유 연결은 Form Union에서 내부 경계 유지. 구조 접촉을 따로 판단할 때 Form Assembly + Identity/Contact Pair. Before/after 및 실제 CAD 모델을 별도 태그로 구분 |
| 3 | Definitions → Selections | heater/tool/insulator/loadcell/mount/chuck Domains, 노출면, mount sink, base fix, 중앙 10×10 mm tool/chuck 패치 및 센서 위치 이름 지정. 실제 die가 다르면 시편 너비 별도 고정 |
| 4 | Global Definitions → Parameters / Materials → Blank Material | 입력은 inputs.json과 MATERIAL_PROPERTIES.csv의 SI 수치 사용. 원본 부품 사양이 확보되면 T 의존 k, cp, E, α 및 검증 온도 범위 입력. 두께 변경만 진행할 때 다른 입력 복사 |
| 5 | Heat Transfer in Solids → Initial Values / Heat Source | `Tamb=298.15[K]`, 히터 volume `Vh`, `P0=120[W]` 교육 프로필. `Q=P0/Vh`를 Cu 영역에 주고 240 s 이후 0 W. Events 또는 정확한 단계 경계로 전원 차단을 강제. 실제 카트리지 형상이 있으면 위치·유효 가열 길이에 분포열원을 고정 |
| 6 | Heat Flux / Surface-to-Ambient Radiation | 노출면 `h=10[W/(m^2*K)]`, radiation ε 재료별. 상부 장착면의 등가 h=1100 W/(m²·K)를 독립 적용. 이 면의 일반 대류·복사는 중복 적용하지 않음. 내부 경계는 pair 기반 Thermal Contact, nominal 3000 W/(m²·K) 및 1000/10000 sweep. 예제 tool face는 공기 노출, 시편 접촉 시에는 stage 쪽 전도/복사·접촉을 별도로 구성 |
| 7 | Mesh → Free Tetrahedral 또는 Sweep | 축 정렬 block은 Swept+Mapped로 5 / 2.5 / 1.667 mm. 실제 형상은 접촉·경계층 로컬 refine. face 평균 relative Z와 열 균일도 및 응력을 비교, 저해상도 결과 단독 채택 금지 |
| 8 | Study 1 → Time Dependent | t=range(0,1,1000) s, 차단 240 s 시간점, 상대오차 1e−7 시작. 열 에너지 보존도 eval. 별도 Stationary에서 같은 P0 및 `mean heater=673.15 K` 목표를 달성하는 입력 P를 역산. 기존 Dirichlet case와 별도 ID |
| 9 | Study 2 → Stationary / Thermal Expansion | T=Study 1 heat solution의 해당 시점, Tref=298.15 K. 모델의 구조적 경계 조건을 유지하고 힘 0 N으로 열 drift. 순차 one-way coupling: 기존 온도장을 솔버의 dependent-variable 설정으로 받고 열해석은 다시 풀지 않도록 구성. 0, heat-up, cutoff, 냉각 시점을 동일 mesh에서 추출 |
| 10 | Study 3 → Stationary + Parametric Sweep | 실온에서 F=1/5/10/20/30/40/50 N. Block proxy는 상부 mount와 chuck 바닥을 각각 Fixed, tool과 chuck patch에 +F / −F의 Z반력. 전장 구성에서는 실물 베이스 장착·조인트 조건을 적용하고 동일 하중쌍의 접촉/스프링·접합 반력 확인. 과도 thermal+50 N 등 조합은 새 Run ID |
| 11 | Results → Derived Values / Export | Volume Average T(각 부품), Surface Average T와 u/v/w, Surface Minimum/Maximum tool T, Volume Maximum solid.mises 및 ceramic principal stress, Surface Integration으로 입력열/주변손실/반력. 좌표 export는 모든 패치 노드에서 x,y,z,u,v,w,T. Results → Export → Table/Data CSV 및 해당 시간·힘·mesh/config columns 포함 |
| 12 | 비교 및 계수 추출 | 같은 XY 영역 평균 Δgap=UZ_tool−UZ_substrate. 양의 하중 컴플라이언스는 tool 위변위와 chuck 아래변위의 차. 힘 sweep의 기울기 역수. 표면 best-fit plane 접힘과 기울기, XY drift/면 정렬 기준 기록. 열과 힘 데이터 분리. 열잠재 보정은 같은 시점의 시편면과 시간을 사용 |

공식 UI 자료는 [Thermal Stress interface](https://doc.comsol.com/6.3/doc/com.comsol.help.sme/sme_ug_multiphysics.18.02.html), [Thermal Contact](https://doc.comsol.com/6.1/doc/com.comsol.help.heat/HeatTransferModuleUsersGuide.pdf#page=683), [Derived Values](https://doc.comsol.com/6.3/doc/com.comsol.help.comsol/comsol_ref_results.37.084.html), [Parametric Sweep](https://doc.comsol.com/6.3/doc/com.comsol.help.comsol/comsol_ref_solver.36.048.html?type=ext) 참조.

## 3. 인계용 Export 규격과 복구 후 모델 식별

- 1차 CSV: `study_id,configuration,case_id,mesh_id,time_s,force_n,head_k,stage_k,point_id,component_id,face_id,x_m,y_m,z_m,ux_m,uy_m,uz_m`. stage는 가능하면 기판면 노드를 사용하고 chuck만 쓴 데이터는 명시한다. T 열은 K 및 실제 열전대 위치/노드 ID.
- 열 측정은 정격 W와 1회 이상의 P-step/냉각 실측을 함께 확보한다. 해석과 보정 데이터 뒤에 독립 온도 이력으로 R/C 및 도달 시간 재검증. 안전 설정은 실제 정격과 독립 안전 계통 검증 후 주입한다.
- 하중은 캘리브레이션된 로드셀로 동일 접촉 위치 다중 하중 상승/하강을 측정한다. 외부 스케일로 overtravel 또는 tool–substrate 상대변위를 기록하여 히스테리시스와 센서 지연을 식별한다. 시험에서 접촉/시편 강성이 포함됐는지 구분한다.
