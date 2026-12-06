$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\head\jobs_head.json" "$d\hd\head" > "$d\head.log" 2> "$d\head.err"
'DONE' | Out-File -Append -Encoding ascii "$d\head.log"
