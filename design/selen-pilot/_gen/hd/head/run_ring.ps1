$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\head\jobs_ring.json" "$d\hd\head" > "$d\ring.log" 2> "$d\ring.err"
'DONE' | Out-File -Append -Encoding ascii "$d\ring.log"
