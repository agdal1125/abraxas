# MOSS-Image jobs on the local ComfyUI: text-to-image, or inpaint when a job has "image" and "mask".
# usage: python gen2.py jobs.json out_dir [id,id]
import json, sys, time, urllib.request, urllib.parse, os, shutil
API = "http://127.0.0.1:8188"
INPUT = r"D:\ComfyUI\input"
jobs = json.load(open(sys.argv[1], encoding="utf-8"))
out = sys.argv[2]; os.makedirs(out, exist_ok=True)
only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
NEG = "worst quality, blurry, bad anatomy, extra limbs, deformed, human, person, human face, human skin, hair, bangs, eyelashes, text, letters, words, watermark, signature, logo, frame border, photo"
def base(p, neg):
    return {
      "3": {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": "MOSS-Image-SFT-UD-Q4_K_XL.gguf"}},
      "4": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen3.5_9b_w4a8_gptq.safetensors", "type": "moss_image", "device": "default"}},
      "5": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae_small.safetensors"}},
      "10": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["4", 0], "text": p}},
      "11": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["4", 0], "text": neg}},
    }
def graph(j, seed, prefix):
    g = base(j["prompt"], j.get("neg", NEG))
    ks = {"model": ["3", 0], "positive": ["10", 0], "negative": ["11", 0], "seed": seed, "steps": j.get("steps", 28), "cfg": j.get("cfg", 2.8),
          "sampler_name": "er_sde", "scheduler": "simple", "denoise": j.get("denoise", 1.0)}
    if "image" in j:
        for key in ("image", "mask"):
            shutil.copy(j[key], os.path.join(INPUT, os.path.basename(j[key])))
        g["20"] = {"class_type": "LoadImage", "inputs": {"image": os.path.basename(j["image"])}}
        g["21"] = {"class_type": "LoadImageMask", "inputs": {"image": os.path.basename(j["mask"]), "channel": "red"}}
        g["22"] = {"class_type": "VAEEncode", "inputs": {"pixels": ["20", 0], "vae": ["5", 0]}}
        g["23"] = {"class_type": "SetLatentNoiseMask", "inputs": {"samples": ["22", 0], "mask": ["21", 0]}}
        ks["latent_image"] = ["23", 0]
        g["16"] = {"class_type": "KSampler", "inputs": ks}
        g["17"] = {"class_type": "VAEDecode", "inputs": {"samples": ["16", 0], "vae": ["5", 0]}}
        g["24"] = {"class_type": "ImageCompositeMasked", "inputs": {"destination": ["20", 0], "source": ["17", 0], "x": 0, "y": 0, "resize_source": False, "mask": ["21", 0]}}
        g["18"] = {"class_type": "SaveImage", "inputs": {"images": ["24", 0], "filename_prefix": prefix}}
    else:
        g["15"] = {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": j.get("w", 1024), "height": j.get("h", 1024), "batch_size": 1}}
        ks["latent_image"] = ["15", 0]
        g["16"] = {"class_type": "KSampler", "inputs": ks}
        g["17"] = {"class_type": "VAEDecode", "inputs": {"samples": ["16", 0], "vae": ["5", 0]}}
        g["18"] = {"class_type": "SaveImage", "inputs": {"images": ["17", 0], "filename_prefix": prefix}}
    return g
def post(path, data):
    req = urllib.request.Request(API + path, data=json.dumps(data).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req))
for j in jobs:
    if only and j["id"] not in only: continue
    for k, seed in enumerate(j.get("seeds", [1])):
        name = f'{j["id"]}_{k+1}'; t0 = time.time()
        try:
            pid = post("/prompt", {"prompt": graph(j, seed, "pilot_" + name), "front": os.environ.get("GEN_FRONT") == "1"})["prompt_id"]
        except urllib.error.HTTPError as e:
            print("ERROR", name, e.read().decode()[:800], flush=True); continue
        while True:
            time.sleep(3)
            h = json.load(urllib.request.urlopen(f"{API}/history/{pid}"))
            if pid in h:
                st = h[pid].get("status", {})
                if st.get("status_str") == "error":
                    print("ERROR", name, json.dumps(st)[:800], flush=True); break
                imgs = h[pid]["outputs"]["18"]["images"]
                q = urllib.parse.urlencode({"filename": imgs[0]["filename"], "subfolder": imgs[0]["subfolder"], "type": "output"})
                open(os.path.join(out, name + ".png"), "wb").write(urllib.request.urlopen(f"{API}/view?{q}").read())
                print("OK", name, seed, f"{time.time()-t0:.0f}s", flush=True); break
