$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\fix2\jobs_fix2b.json" "$d\hd\fix2" > "$d\fix2b.log" 2> "$d\fix2b.err"
'DONE' | Out-File -Append -Encoding ascii "$d\fix2b.log"
