# Domain Vocabulary Ledger

> Managed on-demand by **Unblur** (`/glossary`).
> Terms recorded below are treated as unlocked—future sessions will skip re-explaining them and focus Radar alerts on deeper bottlenecks.

- **Detected Domains:** Git Workflow, Web Video, Game Input, Web Performance
- **Last Updated:** 2026-12-13

## Unlocked Domain Terms

| Domain | Official Domain Term | Symptom / What You Asked | What We Actually Built | Next-Time Prompt Keyword | Code Anchor |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Git Workflow | **Squash Merge** | "codex 변경을 main에 push해줘" | 브랜치 커밋 → PR #195 → CI 통과 후 커밋 하나로 main에 병합 | "PR 열고 CI 통과하면 squash merge 해줘" |  |
| Git Workflow | **Stacked PRs** | "열린 PR이 갑자기 충돌 난다" | #193·#194가 #192 위에 쌓여 있어 main 변경 뒤 충돌, `git merge-tree`로 미리 확인 | "stacked PR을 main에 rebase하고 충돌 해소해줘" |  |
| Web Video | **Poster Frame** | "영상 뜨기 전 화면이 비어 보인다" | 재생 전까지 `video.poster`로 정지 이미지 `prelude-v5.png`를 보여줌 | "오프닝 영상에 poster frame 넣고 preload 해줘" | `client/src/ui/cinematic.ts` |
| Game Input | **Tap-to-Move** | "빈 땅을 누르면 걸어가게" | 터치한 바닥 지점을 목표로 삼아 주인공이 그곳까지 이동 | "tap-to-move에 도착 판정 반경과 경로 취소 추가해줘" | `client/src/input/controls.ts` |
| Web Performance | **Performance Budget** | "배포 용량이 너무 커지면 안 된다" | CI가 dist 10MB·영상 13MB 한도를 넘으면 실패 (`check:size`) | "performance budget을 CI에서 강제해줘" | `client/scripts/check-size.mjs` |
