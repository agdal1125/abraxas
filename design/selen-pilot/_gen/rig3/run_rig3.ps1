$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
for ($i = 0; $i -lt 120; $i++) { if ((Test-Path "$d\hdfix.log") -and (Select-String -Path "$d\hdfix.log" -Pattern 'DONE' -Quiet)) { break }; Start-Sleep 5 }
New-Item -ItemType Directory -Force "$d\rig3" | Out-Null
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\rig3\jobs_rig3.json" "$d\rig3" > "$d\rig3.log" 2> "$d\rig3.err"
'DONE' | Out-File -Append -Encoding ascii "$d\rig3.log"
