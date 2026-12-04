# Troubleshooting index

| Finding | Current evidence | Tracking |
|---|---|---|
| Baseline HTML carries v0_4_7 in the filename and 0.4.6 in CONFIG | Tagged bytes and source scan | [WP01-01](issues/01-baseline-model.md) |
| SolidWorks reference parts and neutral geometry are absent | Nested ZIP manifest and prior CAD audit | [WP01-02](issues/02-cad-thermal-expansion.md) |
| Legacy contact count conflicts with the reference die geometry | 0.8 mm die, 130 µm pitch and legacy 2,000 contact bumps | [WP01-04](issues/04-bump-load-sharing.md) |
| Legacy pause function resumes on a second click | v4.7 Learn flow and source | [WP01-07](issues/07-interlocks.md) |

After a live GitHub Issue exists, add its URL, the resolving PR and the validation result here. For fault injection, identify the injected scenario and mark its log as simulated. The table records observed baseline conditions.
