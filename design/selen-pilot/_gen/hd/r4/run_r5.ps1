$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\r4\jobs_r5.json" "$d\hd\r4" > "$d\r5.log" 2> "$d\r5.err"
'DONE' | Out-File -Append -Encoding ascii "$d\r5.log"
