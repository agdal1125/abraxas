$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\fix\jobs_fix.json" "$d\hd\fix" > "$d\hdfix.log" 2> "$d\hdfix.err"
'DONE' | Out-File -Append -Encoding ascii "$d\hdfix.log"
