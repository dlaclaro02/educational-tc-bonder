# Educational TC Bonder

[한국어 안내](README.ko.md) · [Development workflow](GIT_WORKFLOW.md) · [Handoff](HANDOFF_WP01.md)

This project teaches thermo-compression bonding by connecting equipment operations to a simulated solder joint. The v4.7 midterm baseline supports SEE → CONTROL → UNDERSTAND. The v5.0 final project adds DIAGNOSE → OPTIMIZE → VALIDATE through simulated precision control, troubleshooting, process-window exploration, and comparative tests.

| Version | Scope |
|---|---|
| v4.7 midterm, available | Three.js Learn Mode, machine and microscope views, recipe controls, thermal and solder models, model-based risk feedback |
| v5.0, planned | CAD/FEA-informed plant, temperature and force feedback, latched interlocks, process windows and validation logs |

## Equipment and models

The design comprises a frame, vision alignment and X/Y/θ stage, Z actuator, load-cell location, heater, bonding tool, and heated stage. Learn Mode follows pickup, alignment, approach, contact, recipe application, hold, cooling and release. The application connects HMI state to a 3D macro view and a simulated joint cross-section. V4.7 uses a six-node 1D thermal/enthalpy model and load sharing with volume-preserving solder compression. Its displayed force follows an animation law. The proposed v5.0 architecture feeds simulated thermocouple and load-cell readings to independent feedback loops, logs faults and outputs the same run snapshot to both views. [Model contract](docs/MODEL_INTERFACE.md)

## Run and test

Use Git, Node.js 24 LTS with npm, and a WebGL-capable browser. The vendored Three.js 0.155.0 MIT build is the only browser runtime dependency. No package installation is required.

~~~bash
npm run build
npm start
npm test
~~~

Open http://127.0.0.1:8000 or open simulator/dist/index.html directly, keeping it beside the bundled scripts. The original HTML in baseline/ uses CDN fallback. The offline build changes the loader choice in a generated copy, and the complete offline UI can boot without network access. To check the restricted source archive, use Python 3 and run python3 scripts/verify-archive.py "/path/to/midterm.zip".

Local validation passed six automated checks covering the tag, four reference recipes, and offline output. A Chromium WebGL smoke test with network requests blocked exercised all eight Learn phases, risk modal, pause/resume, stable cooldown geometry and reset through HMI events and controlled ticks. The GitHub Actions workflow is included and awaits a remote run.

## Evidence and limitations

The midterm package contains CAD and reported or archived FEA evidence. Hardware fabrication, live hardware control and independent physical validation are unconfirmed. The present software is an educational simulation. Its risk labels describe assumed geometry and thermal thresholds. The original 2,000-contact-bump and 5% load-share assumptions remain as legacy parameters. The draft v5.0 control and risk models will require identified or explicitly provisional parameters.

Use [engineering issue drafts](docs/issues/README.md), [troubleshooting records](docs/TROUBLESHOOTING.md), the [archive manifest](baseline/manifest.json), and [contribution guidance](CONTRIBUTING.md). Actual GitHub issue and PR links can be added after the remote is configured.

### WP03 specimen physics

The [WP03 integration guide](models/wp03/HANDOFF_WP03.md) describes the SI-unit specimen API for time-varying tool and chuck temperatures, contact force, alignment and cooling. Run `npm test` for regression and numerical checks. Run `node models/wp03/experiments.mjs` to regenerate the comparisons and sensitivity data. Experimental calibration is pending.

## Final engineering revision

Run `node scripts/build-v5.mjs --revised` and open `simulator/dist/v5/TC_Bonder_Simulator_v5_0_Revised.html` in a WebGL-enabled Chromium browser. The original release and tag remain intact. The revised Control Lab includes the verified nominal heater PID preset. Control and Process Window expose a separate simulated candidate with a CuCrZr tool, 15 mm insulator and a catalog-based 150 W limit. See `validation/wp075` for evidence and [remote setup](docs/GITHUB_FINAL_HANDOFF.md) for the unpublished Git branch. Hardware release remains pending.
