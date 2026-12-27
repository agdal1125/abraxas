# 별의 아이의 첫걸음

[12월 23일 영상과 대본](../../../../docs/reviews/2026-12-22-assets/index.html#film) · [공유용 MP4](../../../../docs/reviews/2026-12-22-assets/abraxas-30s.mp4) · [21일판](../../../../docs/reviews/2026-12-20-silhouette/teaser.html)

별의 아이의 시선으로 알이 갈라지는 순간부터 경계의 성소에 이르는 30초를 그린다. 첫 촬영은 12월 20일 밤 11시 작업본(`e44d190`)으로 마쳤다. 21일에는 `281a35a`의 최신 조형과 식생으로 다시 촬영하고 강아지 발밑에 자막 자리를 남겼다. 첫 영상은 `7b0a9ea`에 보존했다. 23일에는 마을에서 쓰는 새 인물과 소품으로 다시 찍었다. 알의 앞껍질이 열릴 때까지 귀와 발을 가리고, 데미가 앉을 때 엉덩이에서 꼬리가 이어지도록 고쳤다. 포무가 꿈씨앗을 내려다보며 눈을 감았다 뜨는 순간도 담았다. [같은 시각의 11장](../../../../docs/reviews/2026-12-22-assets/film/index.html)을 21일판과 나란히 볼 수 있다. 소개 영상은 게임 패키지 밖에 둔다.

| 초 | 장면 | 소리 |
|---|---|---|
| 0–6 | 거울 바다 위에서 알이 갈라지고 별의 아이가 눈을 뜬다 | 건반으로 미·시·솔을 길게 잇는다. 낮은 맥박과 마른 균열음이 스친다 |
| 6–12 | 데미가 다가와 앉고 둘이 마을로 걸어간다 | 발아래 물이 번진다. 인사할 때만 높은 미가 한 번 울린다 |
| 12–21 | 솔라, 포무, 셀렌, 토르스가 화면을 바라본다 | 솔에서 라까지 천천히 내려가는 네 음이 인물들을 잇는다 |
| 21–26.6 | 문지기령의 말을 듣고 축제에 모인 친구들을 본다 | 낮은 솔과 긴 화음 위로 처음의 미가 돌아온다 |
| 26.6–30 | 별의 아이와 데미가 거울 바다에 나란히 선다 | 마지막 도를 남기고 울림이 잦아든다 |

게임의 실제 인물, 마을, 글꼴, 워드마크를 읽어 촬영했다. 물결과 반사, 알, 카메라, 고개를 기울이는 동작, 초점 전환과 문구는 영상 연출이다. 〈고요한 물결〉은 4분음표 기준 분당 약 40박, 한 마디에 6초다. [악보와 합성기](score.mjs)에서 건반의 부분음과 맥놀이, 천천히 부푸는 화음, 양쪽의 길이가 다른 잔향, 물결과 균열음을 직접 만든다. 외부 샘플을 섞지 않았다. 소개 영상에는 다섯 마디, [게임 오프닝](../../cinematics/provenance.md)에는 네 마디를 따로 썼다. 두 영상은 48kHz 스테레오다.

## 성소에서 듣는 두 악기

마을은 같은 건반과 긴 화음의 기준음 두 개를 한 파일에 담아 쓴다. [성소의 악보](../../../../client/src/ui/village-score.ts)에서 두 소리를 나눠 읽어 연주한다. [처음과 달라진 소리](../../../../docs/reviews/2026-12-22-assets/sound/index.html)도 따로 들어 볼 수 있다. 저장소 루트에서 `.staging/`을 준비하고 다음 순서로 만든다.

```sh
node assets/source/marketing/first-light/score.mjs .staging/village.wav village
ffmpeg -hide_banner -loglevel error -y -i .staging/village.wav -c:a libmp3lame -b:a 160k -ar 32000 -map_metadata -1 client/src/ui/still-water.mp3
```

## 다시 촬영하기

저장소 루트에서 로컬 개발 서버를 `node scripts/dev-play.mjs 5292 8292`로 띄운다. Chrome 또는 Edge, FFmpeg의 libx264와 AAC 인코더를 사용한다. 브라우저를 찾지 못하면 `ABRAXAS_BROWSER`에 경로를 지정한다. 중간 프레임에 약 600 MB가 필요하다. 별도 터미널에서 아래 명령을 순서대로 실행한다. 첫 화면에서 마을과 글꼴이 준비되면 촬영을 시작한다. 새 회차를 만들지 않는다. 비어 있거나 기록이 끊긴 JPEG가 나오면 같은 프레임을 최대 세 번까지 시도한다. 프레임을 찍는 동안 클라이언트를 수정하면 개발 서버가 화면을 다시 불러온다.

```sh
node assets/source/marketing/first-light/render.mjs http://127.0.0.1:5292 .staging/master2
node assets/source/marketing/first-light/score.mjs .staging/first-light.wav
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i .staging/master2/%04d.jpg -vf "scale=1920:1080:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -threads 4 -g 90 -crf 16 -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -t 30 .staging/picture.mp4
ffmpeg -hide_banner -loglevel error -y -i .staging/picture.mp4 -i .staging/first-light.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 256k -ar 48000 -af volume=1.5dB -t 30 -movflags +faststart -metadata title="Abraxas · 별의 아이의 첫걸음 · 고요한 물결" .staging/cut2.mp4
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i .staging/master2/%04d.jpg -vf "scale=1920:1080:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -threads 4 -g 90 -b:v 3120k -profile:v high -level:v 4.1 -refs 4 -maxrate 8M -bufsize 16M -pass 1 -passlogfile .staging/sharestats -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -t 30 -an -f null -
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i .staging/master2/%04d.jpg -i .staging/first-light.wav -vf "scale=1920:1080:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -threads 4 -g 90 -b:v 3120k -profile:v high -level:v 4.1 -refs 4 -maxrate 8M -bufsize 16M -pass 2 -passlogfile .staging/sharestats -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -c:a aac -b:a 192k -ar 48000 -af volume=1.5dB -t 30 -movflags +faststart -metadata title="Abraxas · 별의 아이의 첫걸음 · 고요한 물결" .staging/share.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,channels,nb_frames,duration:format=size .staging/share.mp4
ffmpeg -v error -xerror -i .staging/share.mp4 -f null -
```

고화질본은 `.staging/cut2.mp4`, 공유본은 `.staging/share.mp4`에 생긴다. 두 파일 모두 1920×1080, 초당 30장, 영상 900장, 영상과 소리 각 30.000초다. 23일 고화질본은 50,848,179바이트다. 공유본은 H.264 High 4.1, 12,429,311바이트, 통합 음량 −20.7 LUFS, 최대 피크 −7.5 dBTP를 기록했다. 9초 무렵 데미의 발과 14.25초부터 포무의 발을 전경이 가리지 않는지 확인한다. 브라우저, 그래픽 드라이버와 게임 버전에 따라 빛과 입자 위치, 용량은 달라질 수 있다.

## 링크 미리보기

[게임 링크의 그림](../../../../client/public/og.jpg)은 거울의 바다에 나란히 선 별의 아이와 데미, 게임의 워드마크를 담는다. 위 명령으로 만든 고화질 영상에서 두 인물이 모두 눈을 뜨고 있는 마지막 장면을 사용한다. 위아래에서 36px씩 덜어내고 1200×630으로 저장한다. 공유되는 결과 카드와 게임 오프닝은 이 작업의 영향을 받지 않는다.

```sh
ffmpeg -hide_banner -loglevel error -y -ss 29.235 -i ".staging/cut2.mp4" -frames:v 1 -vf "crop=1920:1008,scale=1200:630:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt601:out_range=full,setsar=1" -q:v 2 -pix_fmt yuvj420p "client/public/og.jpg"
```
