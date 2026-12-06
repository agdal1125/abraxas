$d = 'C:\Users\jake1\Desktop\abraxas\design\hd-all'
$s = 'C:\Users\jake1\Desktop\abraxas\design\selen-pilot'
$env:GEN_FRONT = '1'
& D:\ComfyUI\.venv\Scripts\python.exe "$s\_gen\gen3.py" "$d\cj\jobs_fa_anvil.json" "$d\cj\out" > "$d\fa_anvil.log" 2> "$d\fa_anvil.err"
'DONE' | Out-File -Append -Encoding ascii "$d\fa_anvil.log"
