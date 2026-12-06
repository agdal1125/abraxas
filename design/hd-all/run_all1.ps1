$d = 'C:\Users\jake1\Desktop\abraxas\design\hd-all'
$s = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$s\_gen\gen2.py" "$d\jobs_all1.json" "$d\out" > "$d\all1.log" 2> "$d\all1.err"
'DONE' | Out-File -Append -Encoding ascii "$d\all1.log"
