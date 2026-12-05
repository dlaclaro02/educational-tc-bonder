# GitHub 원격 연결 절차

작업 환경에서 `git remote -v`는 비어 있었고 `gh auth status`는 인증 계정이 없음을 반환했다. 원격에 푸시하거나 저장소를 생성하지 않았다. 원본 태그와 영어·한국어 README, 이슈 초안은 로컬 기록이다.

아래에서는 대상 GitHub 계정에 빈 비공개 저장소를 먼저 만든 상태를 가정한다. 원본 수업 자료, CAD, 팀 이름 및 권한이 있는 코드의 공개 범위를 검토한 뒤 진행한다. 검토된 경로만 커밋하고 기존 소유의 이력과 태그를 유지한다.

```bash
cd educational-tc-bonder
gh auth login
gh auth status
git remote -v
git branch --show-current
git tag --list
git status --short
git remote add origin https://github.com/OWNER/educational-tc-bonder.git
git ls-remote --heads --tags origin
git push -u origin feature/final-thermal-improvement
git push origin refs/tags/v4.7-midterm refs/tags/v5.0-rc refs/tags/v5.0
```

이미 원격 이름이 지정되어 있다면 `git remote add origin` 전에 주소를 확인한다. 기존 원격 브랜치 또는 태그의 해시가 다르면 강제 푸시 전에 차이를 대조한다. 검증된 개정 브랜치에서 실제 GitHub Issue와 PR을 생성하고 담당자가 리뷰를 남긴다. 로컬 초안을 GitHub 발행 이력으로 인용하지 않는다.
