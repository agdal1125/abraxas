$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\front\jobs_body.json" "$d\hd\front" > "$d\body.log" 2> "$d\body.err"
'DONE' | Out-File -Append -Encoding ascii "$d\body.log"
