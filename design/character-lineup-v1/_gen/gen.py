# Queue MOSS-Image text-to-image jobs on the local ComfyUI and save results.
# usage: python gen.py jobs.json out_dir
import json, sys, time, urllib.request, urllib.parse, os, random
API = "http://127.0.0.1:8188"
jobs = json.load(open(sys.argv[1], encoding="utf-8"))
out = sys.argv[2]; os.makedirs(out, exist_ok=True)
only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
NEG = "worst quality, blurry, bad anatomy, extra limbs, deformed, human, person, human face, human skin, hair, clothing on human, text, letters, words, watermark, signature, logo, frame border, photo"
def graph(p, seed, w, h, prefix):
    return {
      "3": {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": "MOSS-Image-SFT-UD-Q4_K_XL.gguf"}},
      "4": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen3.5_9b_w4a8_gptq.safetensors", "type": "moss_image", "device": "default"}},
      "5": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae_small.safetensors"}},
      "10": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["4", 0], "text": p}},
      "11": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["4", 0], "text": NEG}},
      "15": {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
      "16": {"class_type": "KSampler", "inputs": {"model": ["3", 0], "positive": ["10", 0], "negative": ["11", 0], "latent_image": ["15", 0],
             "seed": seed, "steps": 28, "cfg": 2.8, "sampler_name": "er_sde", "scheduler": "simple", "denoise": 1.0}},
      "17": {"class_type": "VAEDecode", "inputs": {"samples": ["16", 0], "vae": ["5", 0]}},
      "18": {"class_type": "SaveImage", "inputs": {"images": ["17", 0], "filename_prefix": prefix}},
    }
def post(path, data):
    req = urllib.request.Request(API + path, data=json.dumps(data).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req))
for j in jobs:
    if only and j["id"] not in only: continue
    for k, seed in enumerate(j.get("seeds", [random.randint(1, 2**40)])):
        name = f'{j["id"]}_{k+1}'
        t0 = time.time()
        pid = post("/prompt", {"prompt": graph(j["prompt"], seed, j.get("w", 1344), j.get("h", 768), "abraxas_" + name)})["prompt_id"]
        while True:
            time.sleep(3)
            h = json.load(urllib.request.urlopen(f"{API}/history/{pid}"))
            if pid in h:
                st = h[pid].get("status", {})
                if st.get("status_str") == "error":
                    print("ERROR", name, json.dumps(st)[:800], flush=True); break
                imgs = h[pid]["outputs"]["18"]["images"]
                q = urllib.parse.urlencode({"filename": imgs[0]["filename"], "subfolder": imgs[0]["subfolder"], "type": "output"})
                data = urllib.request.urlopen(f"{API}/view?{q}").read()
                open(os.path.join(out, name + ".png"), "wb").write(data)
                print("OK", name, seed, f"{time.time()-t0:.0f}s", flush=True); break
