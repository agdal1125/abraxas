$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
New-Item -ItemType Directory -Force "$d\rig3\f0b" | Out-Null
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\rig3\f0b\jobs_f0b.json" "$d\rig3\f0b" > "$d\f0b.log" 2> "$d\f0b.err"
'DONE' | Out-File -Append -Encoding ascii "$d\f0b.log"
