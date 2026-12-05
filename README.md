# Educational TC Bonder

Explore thermo-compression bonding for advanced semiconductor packaging through a virtual 3D workstation. The midterm simulator introduced **SEE · CONTROL · UNDERSTAND**. The final project adds **DIAGNOSE · OPTIMIZE · VALIDATE** through closed-loop control, recipe sweeps, and repeatable fault-recovery exercises. [한국어 안내](README.ko.md)

![Learn mode with the 3D workstation and live micro view](validation/wp075/screenshots/01_LEARN.png)

## Quick start

Download [TC_Bonder_Simulator_v5_0_Revised.html](https://github.com/dlaclaro02/educational-tc-bonder/releases/download/v5.0-education-final/TC_Bonder_Simulator_v5_0_Revised.html) from the [Final Educational Release](https://github.com/dlaclaro02/educational-tc-bonder/releases/tag/v5.0-education-final). Sign in with a GitHub account that has been granted access to this private repository. The same file is in `05_Simulator_Final/` of the course submission. Open it locally in Chrome or Edge with WebGL enabled. Three.js r155 is embedded, so the file runs offline. The original Korean 2:40 demonstration is in `08_Demo_Video/` of the submission.

| Lab | First exercise |
|---|---|
| Learn | Use the HMI to pick up the die, align it with the vision camera, approach, and run the Reference recipe. Follow solder deformation in Micro View. |
| Control Lab | Run the baseline controller, store its results, apply the verified heater PID and compare the time traces. |
| Process Window | Select the improved virtual equipment profile. Sweep temperature and force, select 295°C / 6 N, then replay that recipe in 3D. |
| Troubleshooting | Inject Case 04, inspect the load-cell offset, acknowledge the alarm, tare the sensor, reset and rerun. |

[Control Lab screenshot](validation/wp075/screenshots/02_CONTROL.png) · [Process Window screenshot](validation/wp075/screenshots/03_PROCESS_WINDOW.png) · [Troubleshooting screenshot](validation/wp075/screenshots/04_TROUBLESHOOTING.png) · [User manual](simulator/USER_MANUAL.md) · [Lab guide](simulator/LAB_GUIDE.md)

## Project evolution

| Stage | Change | Git evidence |
|---|---|---|
| Midterm v4.7 | Original 3D Learn flow, Macro–Micro views and prescribed specimen boundaries | [v4.7-midterm](https://github.com/dlaclaro02/educational-tc-bonder/tree/v4.7-midterm) |
| Initial v5.0 | Equipment and specimen models, 10 ms feedback, shared browser and batch engine, fault recovery | [v5.0](https://github.com/dlaclaro02/educational-tc-bonder/tree/v5.0) |
| Engineering revision | Higher-conductivity tool, thicker insulator, heater PID and corrected high-temperature approach | [dbb3d1e](https://github.com/dlaclaro02/educational-tc-bonder/commit/dbb3d1e93c6c4e9a9a431e8432311b787bb1b3ba) |
| Final educational release | Offline recheck, robust-recipe probes and batch-to-3D cross-check | [v5.0-education-final](https://github.com/dlaclaro02/educational-tc-bonder/tree/v5.0-education-final) |

## System architecture

```mermaid
flowchart TD
    CAD[CAD geometry] --> FEA[Local finite-volume thermal and Hex8 structural models]
    FEA --> ROM[Reduced-order virtual equipment]
    ROM <--> CTRL[Temperature and force feedback]
    ROM --> SPEC[Joint heat transfer and solder deformation]
    SPEC --> LAB[3D labs, recipe sweeps and fault diagnosis]
    CTRL --> LAB
```

The equipment model supplies tool and stage temperatures and contact force to the specimen model. Estimated joint temperature is shown separately from simulated sensor measurements. The prescribed-boundary Learn recipe remains available for repeatable instruction. [Model interface](docs/MODEL_INTERFACE.md) · [Specimen equations](models/wp03/PHYSICAL_MODEL_EQUATIONS.md) · [Literature](models/wp03/LITERATURE_REVIEW.md)

## Key engineering results

| Virtual test and comparison conditions | Before | After |
|---|---:|---:|
| Tool bulk thermal resistance at the same tool geometry, SS304 to CuCrZr | 7.50 K/W | 0.348 K/W |
| Tool-face steady temperature, 120 W and 2.5 mm FVM cells | 229.39°C | 271.50°C |
| Initial open-loop vs closed-loop heater RMSE, same plant with an 18 W disturbance | 61.21 K | 2.29 K |
| Initial open-loop vs closed-loop force RMSE, 10 N virtual test | 5.289 N | 0.0895 N |
| Original PI vs revised PID, same plant and final quarter of nominal HOLD | −5.546 K | −0.234 K |
| PI vs revised PID, same plant during 18 W disturbance | 2.289 K | 0.955 K |
| Extended common recipe grid, virtual candidates and peak joint temperature | 0/25 · 169.63°C | 5/25 · 226.15°C |

The historical grid returned 0/25 candidates for both equipment versions. The extended-grid selection used a 295°C head, 98°C stage, 6 N, 15 s HOLD and 1,100 s preheat. The simulated joint remained fully molten for 13.74 s and ended at 21.41 µm solder height. Cooling and preheat bring the modeled cycle to 2,356.30 s. [Hardware and control evidence](validation/wp075/FINAL_CRITICAL_ISSUE_REVIEW.md) · [Recipe data](validation/wp075/PROCESS_WINDOW_IMPROVEMENT.csv) · [Replay evidence](validation/wp08/optimize_test.json) · [Fault recovery](validation/wp08/fault_test.json)

## Reproduce

Run from a Git clone, a restored bundle, or an extracted source snapshot with the full tree. The snapshot supports builds and simulation tests. Use the clone or bundle for commit and tag inspection.

```sh
node scripts/build-v5.mjs --revised
npm test
node --test hardware/wp02/rom.test.mjs
node validation/wp075/verify-candidate.mjs
sha256sum simulator/dist/v5/TC_Bonder_Simulator_v5_0_Revised.html
```

Expected revised HTML SHA-256 is `f92a5553ab8c725bf81db00dbb55d5901d0971a72352e15cfb864178fb3dde96`. Node.js 24.22.3 passed 30 application tests and two reduced-model checks. Offline Chromium 131 exercised all four labs. The candidate cell and 3D replay agreed on peak joint temperature, final solder height, cycle time and heater energy. [Test logs](validation/wp08) · [Engineering issue history](docs/ENGINEERING_CASES.md) · [Changelog](CHANGELOG.md)

## Known limitations

The 150 W unregulated model settles at 341.97°C, below the 400°C heater objective. The simulator retains a 300°C protection limit. The selected recipe clears the 226°C liquidus by 0.15 K. Lowering the head setting by 0.5 K or the assumed contact coefficient by 10% prevents full melting in separate model tests. Local FVM and Hex8 studies provide thermal and structural estimates. Full CAD assembly travel and interference, actual ±1 µm repeatability, physical-machine safety, joint quality and production yield remain unverified. [Operating-margin data](validation/wp08/ROBUSTNESS.csv) · [CAD baseline scope](hardware/wp02/CAD_BASELINE_REVIEW.md)
