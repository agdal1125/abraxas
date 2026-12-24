# Abraxas (가제)

기억을 잃은 별아이가 흰 강아지 데미와 함께 경계의 성소를 걷는 모바일 웹 연애 어드벤처. 네 신수와 보낸 약 30분의 기억을 세 거울에 비추어 나의 성격과 나와 어울리는 상대, 마음이 향하는 상대를 돌아본다.

- [여기서 이어서 시작하기](docs/handoff/2026-12-24.md) · [현재 상태](docs/memory/status.md) · [개발 일지](docs/devlog/2026-12-24.md)
- [기획](docs/gdd/README.md) · [게임 설계 정책](.agents/rules/game-design-policy.md) · [디자인 정책](.agents/rules/design-policy.md) · [아트 바이블](docs/art/art-bible.md)
- 기술 스택: [ADR-0001](docs/adr/0001-tech-stack.md) · 에이전트 도구: [ADR-0002](docs/adr/0002-agent-tooling.md) · 멀티 플랫폼: [ADR-0003](docs/adr/0003-cross-platform.md)
- 에이전트 지침: [AGENTS.md](AGENTS.md)

## 구조

```
client/    Three.js + TypeScript + Vite
server/    Go API (Cloud Run)
content/   ink 대사, 성향 가중치 데이터
docs/      기획, ADR, 공유 메모리, 개발 일지, 아트 가이드
scripts/   저장소 작업 스크립트 (Node, macOS·Windows 공용)
.agents/   에이전트 규칙(rules)과 스킬(skills)
```

## 처음 세팅

macOS와 Windows 모두 지원한다. 1단계 도구 설치만 OS별로 다르고, 2단계부터는 같은 명령이다.

### 1. 도구 설치

**macOS** (터미널, [Homebrew](https://brew.sh) 필요)

```bash
brew install git node@22 go
curl -fsSL https://antigravity.google/cli/install.sh | bash   # Antigravity CLI (agy)
```

**Windows** (PowerShell)

```powershell
winget install Git.Git OpenJS.NodeJS.LTS GoLang.Go
irm https://antigravity.google/cli/install.ps1 | iex           # Antigravity CLI (agy)
```

설치 후 터미널(또는 PowerShell)을 새로 연다. 배포 단계에서 필요해지면 그때 Firebase CLI(`npm install -g firebase-tools`)와 [gcloud](https://cloud.google.com/sdk/docs/install)를 설치한다.

### 2. 저장소 받기 · 세팅 (두 OS 공통)

```bash
git clone https://github.com/agdal1125/abraxas
cd abraxas
npm run setup                    # Claude Code용 스킬 링크 + 도구 버전 점검
agy                              # Antigravity 실행 (처음엔 작업 폴더 신뢰 승인)
```

`npm run doctor`로 언제든 도구 상태를 다시 확인할 수 있다. 다른 컴퓨터로 옮길 때도 같은 순서다.

Antigravity 권장 플러그인은 앱의 Customizations › Plugins 또는 `agy plugin install <이름>`으로 설치한다. 플러그인은 컴퓨터마다 따로 설치해야 한다. 목록은 ADR-0002.

### 로컬 게임 실행

저장소 루트에서 클라이언트 의존성을 설치하고 개발용 API와 화면을 함께 띄운다.

```sh
npm --prefix client ci
node scripts/dev-play.mjs
```

[로컬 게임](http://127.0.0.1:5173/)은 개발용 인증과 메모리 저장을 사용한다. 휴대폰에서의 실행 조건과 기록 순서는 [인수인계](docs/handoff/2026-12-24.md)를 따른다.

## 작업 흐름

1. 작업 전: `git pull`, `docs/memory/status.md` 확인
2. 구현 → 테스트 → PR (목적 하나당 PR 하나)
3. 작업 후: `/devlog` 스킬로 개발 일지, `docs/memory/` 갱신, `git push`

컴퓨터를 바꿔 작업할 때는 끝낸 쪽에서 반드시 push하고, 시작하는 쪽에서 pull한다. 공유 메모리(`docs/memory/`)도 git으로 같이 옮겨진다.
