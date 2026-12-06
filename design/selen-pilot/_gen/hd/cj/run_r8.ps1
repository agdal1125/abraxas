$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen3.py" "$d\_gen\hd\cj\jobs_r8.json" "$d\hd\cj" > "$d\r8.log" 2> "$d\r8.err"
'DONE' | Out-File -Append -Encoding ascii "$d\r8.log"
