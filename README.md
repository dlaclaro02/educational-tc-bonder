# Educational TC Bonder
An offline thermocompression bonding simulator for teaching pickup, alignment, heating, solder deformation and fault recovery. The v4.7 Learn simulator is the byte-preserved baseline. The revised v5.0 application includes Control Lab, Process Window and Troubleshooting alongside Learn. See [한국어 안내](README.ko.md).

## Run the educational release
Use Node.js 24 at the repository root.
```sh
node scripts/build-v5.mjs --revised
npm test
node --test hardware/wp02/rom.test.mjs
node validation/wp075/verify-candidate.mjs
```
Open `simulator/dist/v5/TC_Bonder_Simulator_v5_0_Revised.html` in a desktop Chromium browser with WebGL enabled. The submission includes this self-contained HTML in 05_Simulator_Final, the narrated demonstration in 08_Demo_Video, and classroom instructions in 10_User_Manual. Three.js r155 is bundled with its license. No server or account is needed to run the packaged file.

## From equipment to the joint
The head, load cell, thermal insulator, heater, tool and stage form the modeled heat and load paths. The local FVM and Hex8 models inform reduced parameters. Fixed-step feedback produces tool and stage temperatures and contact force. The specimen solver then computes joint temperature, liquid fraction and solder shape. Learn also retains a prescribed-boundary reference recipe. Simulated sensors and internal temperature estimates are distinct. Main entry points are [control](control/wp04), [specimen](models/wp03), [equipment](hardware/wp02) and [web UI](simulator/src/v5).

## Evidence and scope
The revised extended sweep found five educational candidates in 25 combinations. The selected 295/98 °C, 6 N, 15 s case reached 226.15 °C. Reducing the head setpoint by 0.5 K gave 225.84 °C and lost full melting. The 400 °C power-driven objective remains open. Learn, control comparison, candidate replay and Case 04 recovery were exercised offline. No physical machine, electrical joint or classroom effect has been qualified. See [improvement record](validation/wp075/FINAL_CRITICAL_ISSUE_REVIEW.md), [sensitivity data](validation/wp08/ROBUSTNESS.csv) and [local engineering issues](docs/issues). Historical branches and baseline tags are preserved. GitHub publication and peer review require an authorized account.

![Offline Learn mode with macro and micro views](validation/wp075/screenshots/01_LEARN.png)

Use the [process-window capture](validation/wp075/screenshots/03_PROCESS_WINDOW.png) and [case diagnostics](validation/wp075/screenshots/04_TROUBLESHOOTING.png) for classroom preparation. The [literature review](models/wp03/LITERATURE_REVIEW.md), [equations](models/wp03/PHYSICAL_MODEL_EQUATIONS.md), [local hardware study](hardware/wp02/FEA_VALIDATION_REPORT.md) and [issue history](docs/TROUBLESHOOTING.md) give the assumptions and data provenance.
