# T031·T032 agy Neon + Blender 실행 절차

사람 지시(2026-12-07): "이미지 생성과 에셋 작업 관련해서는 agy의 Neon 을 사용하도록 해." 그래서 환경 GLB 조형(생성기 함수 작성·수정)은 agy CLI `gemini-4-neon-high`가 하고, Claude 하위 에이전트는 agy 지시문 작성, 실행, 검수, 런타임 코드(`client/src/`), 캡처, 커밋을 맡는다.

## 1. 부분 빌드 진입점

`build_environment.py`는 환경 변수 `ABRAXAS_ENV_TARGETS`(쉼표 목록)로 일부 키만 빌드하고, 그때는 `environment_kit.blend`를 덮어쓰지 않는다. agy는 환경 변수를 줄 수 없으므로 트랙마다 고정 진입 스크립트를 둔다.

```python
# assets/source/environment/run_t031.py (T032는 run_t032.py, 목록만 다름)
import os, runpy
os.environ["ABRAXAS_ENV_TARGETS"] = "tree-round,tree-layered"
runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_environment.py"), run_name="__main__")
```

목록은 파일럿 → 롤아웃 단계마다 Claude가 고친다(agy가 아니라).

## 2. agy 권한 설정 파일

agy 헤드리스는 허용 목록 밖의 셸·쓰기를 모두 거부한다. 명령 허용은 **문자열 정확 일치**이고 셸 연산자는 막힌다. 설정은 파일로 넘긴다(`--settings <path>`). 설정 파일은 커밋하지 않는다(worktree 루트의 `.agy-<track>.json`, 끝나면 지움).

```json
{"permissions":{"allow":[
  "write_file(C:/<worktree>/assets/source/environment)",
  "command(\"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe\" -b --python-exit-code 1 -P C:/<worktree>/assets/source/environment/run_t031.py)",
  "command(& \"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe\" -b --python-exit-code 1 -P C:/<worktree>/assets/source/environment/run_t031.py)"
]}}
```

`--dangerously-skip-permissions`는 쓰지 않는다.

## 3. agy 실행

- agy 지시문은 worktree 안 `docs/tasks/T03x-agy-brief.md`로 쓰고 커밋한다(사람 지시 원문, 대상 키, 형태 목표, 계약, 허용 명령 문자열, 자체 확인 방법, 끝낼 때 보고 형식).
- 실행(백그라운드, worktree 루트에서):
  `agy -p "Read docs/tasks/T031-agy-brief.md with your built-in file tool and do exactly what it says. Use only the allowed Blender command; do not run any other shell command." --model gemini-4-neon-high --settings .agy-t031.json --add-dir <worktree> --print-timeout 1800s`
- 다음 회차는 `--conversation <id>` 또는 `-c`로 이어서 검수 의견만 준다. 한 묶음당 agy 회차는 최대 4회.
- agy는 `assets/source/previews/environment/<key>.png`(4면 프리뷰)를 자기 파일 도구로 읽어 형태를 스스로 확인하게 한다.
- 한도·429·권한 거부로 멈추면 그대로 멈추고 보고한다. Claude가 대신 조형하지 않는다(메인 세션이 판단).

## 4. 계약 (agy 지시문에 그대로 넣는다)

- 에셋 키, 원점(밑면 중심, 지면 z=0), `ASSET_SPECS`의 `dims`·`collision`·`max_tri`·`max_kib`, 단일 재질 `AbraxasEnvMat`, 정점 색 `COLOR_0`(sRGB 팔레트 → 선형 1회 변환) + 선형 AO 1회, Draco 압축을 바꾸지 않는다. 기존 도우미(`box`, `cyl`, `orb`, `gem`, `shard`, `dome`, `arc_band`, `portal`, `vein`, `inlay`, `stud`, `stone_plinth`, `column`)를 먼저 쓴다.
- 고칠 수 있는 곳은 자기 트랙의 `build_<key>` 함수와, 그 바로 위에 새로 만드는 `# --- T031 ...`(또는 `T032`) 도우미 구역뿐이다. 공용 도우미·`ASSET_SPECS`·`main()`·다른 트랙 함수는 고치지 않는다(두 트랙이 같은 파일을 동시에 고친다).
- 플랫 셰이딩(`use_smooth=False`), 덩어리는 크게 겹치고 작은 공을 혹처럼 붙이지 않는다(`lessons.md` 아트 항목). 성소 팔레트는 `docs/art/art-bible.md` 5절과 `docs/design/cosmic-overhaul-canon.md` 4절.

## 5. Claude 검수

- 빌드 로그의 `[OK] key | tri=… | bytes=…`와 예산, `asset-metadata.json`의 해당 키, 프리뷰 PNG를 직접 본다.
- 게임 화면: `node scripts/dev-play.mjs <vite> <api>`를 백그라운드로 띄우고 `node scripts/capture-village.mjs --url http://127.0.0.1:<vite> --out <dir> --only <shot,...>`로 740×360·844×390을 찍는다. 끝나면 띄운 프로세스만 트리째 끈다(`taskkill /PID <pid> /T /F`). 전(before) 캡처는 `docs/reviews/2026-12-07-asset-pilot/before/`에 있다.
- `node client/scripts/check-abraxas-assets.mjs`, `npm --prefix client run typecheck`, `npm --prefix client test`.
- `e2e-play.mjs`는 돌리지 않는다(메인 세션이 통합 때 단독 실행).

## 포트

| 트랙 | vite | api |
| --- | --- | --- |
| T030 (메인) | 5174 | 8082 |
| T031 | 5175 | 8083 |
| T032 | 5176 | 8084 |
| T033-B | 5178 | 8086 |
