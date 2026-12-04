# Git and GitHub workflow

## Actual local state and branch policy

The repository was created locally without a remote. The initial commit stores the exact v4.7 HTML and inventory. Its annotated tag is v4.7-midterm. The WP01 commit adds the development environment. main is the stable foundation and develop is the integration branch. The release tag v5.0-final is reserved for a validated v5.0 commit on main. The feature and report branches below are created when work starts.

| Branch | Scope |
|---|---|
| main | Validated milestones |
| develop | Integration and review destination |
| feature/cad-fea | CAD references, thermal expansion and solver exports |
| feature/physical-model | Thermal, mechanical and solder model verification |
| feature/precision-control | Temperature and force feedback |
| feature/process-optimization | Recipe sweeps and process-window calculation |
| feature/troubleshooting | Interlocks, diagnosis and recovery |
| feature/simulator-ui | Learn, HMI, Macro–Micro and new UI |
| feature/validation | Run evidence, comparisons and regression |
| docs/final-report | Technical report and demonstration evidence |

Create the first commit only when there is a real change. Example after Issue 2 is assigned to CAD/FEA. Replace 2 with the actual GitHub Issue number.

~~~bash
git switch develop
git pull --ff-only origin develop
git switch -c feature/cad-fea
# Make the change, run the applicable tests, and inspect the diff.
npm test
git add hardware/cad
git diff --cached
git commit -m "Document resolved CAD references" -m "Refs #2"
git push -u origin feature/cad-fea
gh pr create --base develop --head feature/cad-fea --title "Document resolved CAD references" --body "Refs #2. See the recorded CAD configuration and verification evidence."
~~~

Have a teammate review the PR and link the verification. Merge into develop after review and passing checks. Promote a validated state through a develop-to-main PR. Record Issue closure with the actual merge evidence. To undo a regular commit, create a new branch from the affected base, run git revert COMMIT_SHA and submit it for review. Reverting a merge requires selecting the correct parent, or using GitHub's Revert PR where available. Use git show v4.7-midterm:baseline/TC_Bonder_3D_Learn_v0_4_7.html to retrieve the reference. Do not rewrite shared history or retag a published version.

Set GitHub branch rules for main and develop to require PR review and validation checks where supported. Add a tag ruleset targeting v4.7-midterm to restrict updates and deletion. Preserve the original ZIP's SHA-256 and copy separately from branch references. [GitHub ruleset options](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

## Connect a private GitHub repository

From the unpacked educational-tc-bonder directory, set your real local commit identity for subsequent work. Use the authenticated account's namespace in place of OWNER. For an existing destination, confirm it is the team-authorized empty repository and private. Check an existing repository with gh repo view OWNER/educational-tc-bonder --json nameWithOwner,visibility and inspect its refs before the first push.

~~~bash
gh auth login --hostname github.com
gh auth status
git config user.name "YOUR NAME"
git config user.email "YOUR VERIFIED OR NOREPLY EMAIL"
# For a new destination:
gh repo create OWNER/educational-tc-bonder --private --source=. --remote=origin
# For an existing authorized empty destination, use this instead of creation:
# git remote add origin https://github.com/OWNER/educational-tc-bonder.git
git remote -v
git push -u origin main
git push -u origin develop
git push origin refs/tags/v4.7-midterm
gh repo view OWNER/educational-tc-bonder --json nameWithOwner,visibility
~~~

The remote accepts only files reachable from committed refs. Before the first push, inspect git log --all --name-only and confirm project sharing permissions. If the existing destination already has branches, fetch and inspect it before reconciling history. [GitHub CLI repository creation](https://cli.github.com/manual/gh_repo_create)

Issue drafts can be reviewed and registered one at a time. GitHub assigns the actual number. Repeat with the corresponding draft and title.

~~~bash
gh issue create --repo OWNER/educational-tc-bonder \
  --title "Resolve CAD and recover thermal expansion results" \
  --body-file docs/issues/02-cad-thermal-expansion.md
~~~

Use [the draft index](docs/issues/README.md) and record actual Issue/PR links and test results in [the troubleshooting index](docs/TROUBLESHOOTING.md). [GitHub CLI issue creation](https://cli.github.com/manual/gh_issue_create)

When final technical acceptance is met, update main, rerun validation, then run git tag -a v5.0-final -m "Validated v5.0 final release" on the verified main commit. Publish only that explicit tag after review.

## Asset storage decision

| Asset | Storage |
|---|---|
| Exact v4.7 HTML, checksums, source, configs and fixtures | Git with baseline SHA-256 and version tag |
| Approved vendor runtime | Git with its upstream license and immutable checksum |
| CAD, STEP, Solver results and full video | Restricted original archive or team-controlled storage. Record artifact ID, revision, SHA-256, size and access location in a shared manifest |
| Submission deck, source DOCX, source ZIPs, identifiable coursework PDFs, private files | Excluded from Git transport. Keep in the original archive with approved access |
| Offline output and generated validation outputs | Local build or explicitly reviewed release artifacts |

Git LFS was available and evaluated. Restricted storage preserves the access boundary and groups CAD with referenced parts and the solver database. Git LFS would help version approved, changed binaries after the team confirms quota, fetch permissions and migration needs. Add LFS by agreed extension and commit .gitattributes before introducing those binaries. Existing Git history would need separate consideration. The repo has no LFS tracking rules today.

The requested CAD/models/control/validation/data/docs/presentation/demo layout is present. scripts/ holds portable commands, and .github/ holds GitHub templates and CI. Generated simulator/dist/ is ignored and created by the offline build. The v5.0 simulator/src/ is left as a development location while baseline/ carries the v4.7 executable. The initial interface and assumptions come from WORK 00. Other reports and their source links stay with the original project records.
