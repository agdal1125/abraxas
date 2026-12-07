$d = 'C:\Users\jake1\Desktop\abraxas\design\hd-all'
$s = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
for ($i = 0; $i -lt 360; $i++) { if ((Test-Path "$s\face3.log") -and (Select-String -Path "$s\face3.log" -Pattern 'DONE' -Quiet)) { break }; Start-Sleep 5 }
New-Item -ItemType Directory -Force "$d\out" | Out-Null
& D:\ComfyUI\.venv\Scripts\python.exe "$d\mkmask.py"
& D:\ComfyUI\.venv\Scripts\python.exe "$s\_gen\gen2.py" "$d\jobs_all.json" "$d\out" > "$d\all.log" 2> "$d\all.err"
'DONE' | Out-File -Append -Encoding ascii "$d\all.log"
