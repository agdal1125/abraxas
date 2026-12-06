$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen3.py" "$d\_gen\hd\cj\jobs_r7b.json" "$d\hd\cj" > "$d\r7b.log" 2> "$d\r7b.err"
'DONE' | Out-File -Append -Encoding ascii "$d\r7b.log"
