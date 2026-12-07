$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
New-Item -ItemType Directory -Force "$d\hd\sym" | Out-Null
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\sym\jobs_sym.json" "$d\hd\sym" > "$d\sym.log" 2> "$d\sym.err"
'DONE' | Out-File -Append -Encoding ascii "$d\sym.log"
