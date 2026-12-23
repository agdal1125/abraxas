# 별아이의 첫걸음

[12월 23일 영상과 대본](../../../../docs/reviews/2026-12-22-assets/index.html#film) · [공유용 MP4](../../../../docs/reviews/2026-12-22-assets/abraxas-30s.mp4) · [21일판](../../../../docs/reviews/2026-12-20-silhouette/teaser.html)

별아이의 시선으로 알이 갈라지는 순간부터 경계의 성소에 이르는 30초를 그린다. 첫 촬영은 12월 20일 밤 11시 작업본(`e44d190`)으로 마쳤다. 21일에는 `281a35a`의 최신 조형과 식생으로 다시 촬영하고 강아지 발밑에 자막 자리를 남겼다. 첫 영상은 `7b0a9ea`에 보존했다. 23일에는 마을에서 쓰는 새 인물과 소품으로 다시 찍었다. 알의 앞껍질이 열릴 때까지 귀와 발을 가리고, 데미가 앉을 때 엉덩이에서 꼬리가 이어지도록 고쳤다. 포무가 꿈씨앗을 내려다보며 눈을 감았다 뜨는 순간도 담았다. 소개 영상은 게임 패키지 밖에 두고, 게임 안의 오프닝과 선택지는 그대로 둔다.

| 초 | 장면 | 소리 |
|---|---|---|
| 0–6 | 거울의 바다 위에서 껍질이 아홉 갈래로 갈라지고 별아이가 눈을 뜬다 | 작게 두 번 울리는 저음과 갈라지는 소리 뒤로 세 음의 선율이 흐른다 |
| 6–12 | 데미가 다가와 앉고 둘이 마을로 걸어간다 | 발에 맺히는 물소리와 나무 건반 |
| 12–21 | 솔라, 포무, 셀렌, 토르스가 각각 세 박자 동안 화면을 바라본다 | [게임의 만남 선율](../../../../client/src/ui/motifs.ts) 네 개를 80 BPM에 맞췄다 |
| 21–26.6 | 문지기령의 말을 듣고 축제에 모인 친구들을 본다 | 잔향 사이로 별이 이어질 때마다 높은 음이 하나씩 울린다 |
| 26.6–30 | 별아이와 데미가 거울의 바다에 나란히 선다 | 처음의 선율이 으뜸음에 닿으며 잦아든다 |

게임의 실제 인물, 마을, 글꼴, 워드마크를 읽어 촬영했다. 물결과 반사, 알, 카메라, 고개를 기울이는 동작, 초점 전환과 문구는 영상 연출이다. 음악과 효과음은 `score.mjs`가 48 kHz 스테레오로 직접 합성한다. 외부 음원과 기존 오프닝의 오디오는 사용하지 않는다.

## 다시 촬영하기

저장소 루트에서 로컬 개발 서버를 `node scripts/dev-play.mjs 5292 8292`로 띄운다. Chrome 또는 Edge, FFmpeg의 libx264와 AAC 인코더를 사용한다. 브라우저를 찾지 못하면 `ABRAXAS_BROWSER`에 경로를 지정한다. 중간 프레임에 약 600 MB가 필요하다. 별도 터미널에서 아래 명령을 순서대로 실행한다. 첫 화면에서 마을과 글꼴이 준비되면 촬영을 시작한다. 새 회차를 만들지 않는다. 비어 있거나 기록이 끊긴 JPEG가 나오면 같은 프레임을 최대 세 번까지 시도한다. 프레임을 찍는 동안 클라이언트를 수정하면 개발 서버가 화면을 다시 불러온다.

```sh
node assets/source/marketing/first-light/render.mjs http://127.0.0.1:5292 .staging/master2
node assets/source/marketing/first-light/score.mjs .staging/first-light.wav
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i .staging/master2/%04d.jpg -vf "scale=1920:1080:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -threads 4 -g 90 -crf 16 -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -t 30 .staging/picture.mp4
ffmpeg -hide_banner -loglevel error -y -i .staging/picture.mp4 -i .staging/first-light.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 256k -ar 48000 -af volume=1.75dB -t 30 -movflags +faststart -metadata title="Abraxas · 선택으로 그려 가는 나의 우주" .staging/cut2.mp4
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i .staging/master2/%04d.jpg -vf "scale=1920:1080:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -threads 4 -g 90 -b:v 3120k -profile:v high -level:v 4.1 -refs 4 -maxrate 8M -bufsize 16M -pass 1 -passlogfile .staging/sharestats -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -t 30 -an -f null -
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i .staging/master2/%04d.jpg -i .staging/first-light.wav -vf "scale=1920:1080:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -threads 4 -g 90 -b:v 3120k -profile:v high -level:v 4.1 -refs 4 -maxrate 8M -bufsize 16M -pass 2 -passlogfile .staging/sharestats -pix_fmt yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -c:a aac -b:a 192k -ar 48000 -af volume=1.75dB -t 30 -movflags +faststart -metadata title="Abraxas · 선택으로 그려 가는 나의 우주" .staging/share.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,channels,nb_frames,duration:format=size .staging/share.mp4
ffmpeg -v error -xerror -i .staging/share.mp4 -f null -
```

고화질본은 `.staging/cut2.mp4`, 공유본은 `.staging/share.mp4`에 생긴다. 두 파일 모두 1920×1080, 초당 30장, 영상 900장, 영상과 소리 각 30.000초다. 23일 고화질본은 50,846,793바이트다. 공유본은 H.264 High 4.1, 12,431,606바이트, 통합 음량 −14.9 LUFS, 최대 피크 −2.1 dBTP를 기록했다. 9초 무렵 데미의 발과 14.25초부터 포무의 발을 전경이 가리지 않는지 확인한다. 브라우저, 그래픽 드라이버와 게임 버전에 따라 빛과 입자 위치, 용량은 달라질 수 있다.

## 링크 미리보기

[게임 링크의 그림](../../../../client/public/og.jpg)은 거울의 바다에 나란히 선 별아이와 데미, 게임의 워드마크를 담는다. 위 명령으로 만든 고화질 영상에서 두 인물이 모두 눈을 뜨고 있는 마지막 장면을 사용한다. 위아래에서 36px씩 덜어내고 1200×630으로 저장한다. 공유되는 결과 카드와 게임 오프닝은 이 작업의 영향을 받지 않는다.

```sh
ffmpeg -hide_banner -loglevel error -y -ss 29.235 -i ".staging/cut2.mp4" -frames:v 1 -vf "crop=1920:1008,scale=1200:630:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt601:out_range=full,setsar=1" -q:v 2 -pix_fmt yuvj420p "client/public/og.jpg"
```
