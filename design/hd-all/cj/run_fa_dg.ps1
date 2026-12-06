$d = 'C:\Users\jake1\Desktop\abraxas\design\hd-all'
$s = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$s\_gen\gen3.py" "$d\cj\jobs_fa_dg.json" "$d\cj\out" > "$d\fa_dg.log" 2> "$d\fa_dg.err"
'DONE' | Out-File -Append -Encoding ascii "$d\fa_dg.log"
