$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\face3\jobs_face3.json" "$d\face3" > "$d\face3.log" 2> "$d\face3.err"
'DONE' | Out-File -Append -Encoding ascii "$d\face3.log"
