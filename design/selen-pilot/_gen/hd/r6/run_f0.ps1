$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\r6\jobs_f0.json" "$d\hd\r6" > "$d\r6_f0.log" 2> "$d\r6_f0.err"
'DONE' | Out-File -Append -Encoding ascii "$d\r6_f0.log"
