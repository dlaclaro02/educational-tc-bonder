# WP01 handoff

## Delivered

- Local educational-tc-bonder Git repository with main, develop and annotated v4.7-midterm.
- The tag contains exact midterm HTML, its SHA-256 and the original ZIP/member inventory. The original ZIP remains the restricted source for DOCX, drawings, CAD/FEA, deck and video.
- Bilingual READMEs, changelog, contribution and Git workflow, two Issue templates, one PR template, twelve Issue drafts, and troubleshooting index.
- Node execution/build/test scripts, offline Three.js r155 assets and a GitHub Actions workflow.
- Portable ZIP delivery contains the repository's .git history and generated offline simulator. The simulator can be opened from simulator/dist/index.html.

## Validation completed

Archive verification checked the original outer ZIP and all 37 file entries. Automated tests verified the tag and baseline, the reference, borderline, cold and squeeze recipes, and the offline distribution. Chromium/SwiftShader, with HTTP(S) requests blocked, loaded both WebGL views, executed HMI events and controlled ticks through Learn steps 0–7, showed the candidate modal, preserved 21.6 µm through cooldown and reset to step 0. Frame timing on a physical machine and manual camera raycasting were outside this smoke test. GitHub Actions is configured and awaits a run against the authorized remote.

## Continuation

1. Follow [Git workflow](GIT_WORKFLOW.md) to connect an authorized private repository. This environment had no GitHub authentication and no team remote. Issue/PR registration, remote rules and server-side CI remain pending.
2. Register the [12 Issue drafts](docs/issues/README.md) as actual tasks. Keep the local draft IDs as cross-references. Start a feature branch only for work actually under way and record peer review.
3. Continue CAD reference recovery and model verification in parallel. The handoff from WORK 00 is represented by [MODEL_INTERFACE.md](docs/MODEL_INTERFACE.md) and [ASSUMPTIONS_REGISTER.csv](docs/ASSUMPTIONS_REGISTER.csv). Treat the final tag as pending until the simulator and evaluation meet the project acceptance criteria.

Local commits use the repository-scoped project workspace identity. Configure your own identity for subsequent commits. The development environment uses Node 24 and a vendored MIT runtime. No package registry or external CAD attachments are required for baseline smoke checks.
