$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\face\jobs_world2.json" "$d\world2" > "$d\world2.log" 2> "$d\world2.err"
'DONE' | Out-File -Append "$d\world2.log"
