$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\front\jobs_front.json" "$d\hd\front" > "$d\front.log" 2> "$d\front.err"
'DONE' | Out-File -Append -Encoding ascii "$d\front.log"
