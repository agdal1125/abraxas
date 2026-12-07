$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\fix2\jobs_fix2.json" "$d\hd\fix2" > "$d\fix2.log" 2> "$d\fix2.err"
'DONE' | Out-File -Append -Encoding ascii "$d\fix2.log"
