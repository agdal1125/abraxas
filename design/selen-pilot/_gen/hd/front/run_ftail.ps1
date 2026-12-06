$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\front\jobs_ftail.json" "$d\hd\front" > "$d\ftail.log" 2> "$d\ftail.err"
'DONE' | Out-File -Append -Encoding ascii "$d\ftail.log"
