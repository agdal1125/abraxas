$d = 'C:\Users\jake1\Desktop\abraxas\design\hd-all'
$s = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$s\_gen\gen3.py" "$d\cj\jobs_nfx2.json" "$d\cj\out" > "$d\nfx2.log" 2> "$d\nfx2.err"
'DONE' | Out-File -Append -Encoding ascii "$d\nfx2.log"
