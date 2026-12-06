$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\tq3\jobs_tq3.json" "$d\hd\tq3" > "$d\tq3.log" 2> "$d\tq3.err"
'DONE' | Out-File -Append -Encoding ascii "$d\tq3.log"
