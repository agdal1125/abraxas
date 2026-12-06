$d = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
Start-Process -FilePath D:\ComfyUI\.venv\Scripts\python.exe -ArgumentList 'main.py','--listen','127.0.0.1','--port','8188','--disable-auto-launch' -WorkingDirectory D:\ComfyUI -WindowStyle Hidden -RedirectStandardOutput D:\ComfyUI\temp\srv.log -RedirectStandardError D:\ComfyUI\temp\srv.err
for ($i = 0; $i -lt 60; $i++) { Start-Sleep 5; try { if ((Invoke-WebRequest http://127.0.0.1:8188/system_stats -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { break } } catch {} }
& D:\ComfyUI\.venv\Scripts\python.exe "$d\_gen\gen2.py" "$d\_gen\hd\jobs_hd.json" "$d\hd" > "$d\hd.log" 2> "$d\hd.err"
'DONE' | Out-File -Append -Encoding ascii "$d\hd.log"
