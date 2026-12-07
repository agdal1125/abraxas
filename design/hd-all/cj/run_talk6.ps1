$d = 'C:\Users\jake1\Desktop\abraxas\design\hd-all'
$s = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$s\_gen\gen3.py" "$d\cj\jobs_talk6.json" "$d\cj\out" > "$d\talk6.log" 2> "$d\talk6.err"
'DONE' | Out-File -Append -Encoding ascii "$d\talk6.log"
