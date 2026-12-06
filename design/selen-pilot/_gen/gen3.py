# Like gen2.py, but submits every job of the file at once (front of the queue when GEN_FRONT=1), so jobs that share a prompt run
# back to back and reuse the encoded text instead of interleaving with other queued work. Inputs are copied under unique names.
# usage: python gen3.py jobs.json out_dir
import json, sys, time, urllib.request, urllib.parse, os, shutil
API = "http://127.0.0.1:8188"; INPUT = r"D:\ComfyUI\input"
NEG = "worst quality, blurry, bad anatomy, extra limbs, deformed, human, person, human face, human skin, hair, bangs, eyelashes, text, letters, words, watermark, signature, logo, frame border, photo"
def graph(j, seed, prefix):
    g = {
      "3": {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": "MOSS-Image-SFT-UD-Q4_K_XL.gguf"}},
      "4": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen3.5_9b_w4a8_gptq.safetensors", "type": "moss_image", "device": "default"}},
      "5": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae_small.safetensors"}},
      "10": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["4", 0], "text": j["prompt"]}},
      "11": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["4", 0], "text": j.get("neg") or NEG}},
    }
    ks = {"model": ["3", 0], "positive": ["10", 0], "negative": ["11", 0], "seed": seed, "steps": j.get("steps", 28), "cfg": j.get("cfg", 2.8),
          "sampler_name": "er_sde", "scheduler": "simple", "denoise": j.get("denoise", 1.0)}
    names = {}
    for key in ("image", "mask"):
        n = "cj3_" + os.path.basename(j[key]); shutil.copy(j[key], os.path.join(INPUT, n)); names[key] = n
    g["20"] = {"class_type": "LoadImage", "inputs": {"image": names["image"]}}
    g["21"] = {"class_type": "LoadImageMask", "inputs": {"image": names["mask"], "channel": "red"}}
    g["22"] = {"class_type": "VAEEncode", "inputs": {"pixels": ["20", 0], "vae": ["5", 0]}}
    g["23"] = {"class_type": "SetLatentNoiseMask", "inputs": {"samples": ["22", 0], "mask": ["21", 0]}}
    ks["latent_image"] = ["23", 0]
    g["16"] = {"class_type": "KSampler", "inputs": ks}
    g["17"] = {"class_type": "VAEDecode", "inputs": {"samples": ["16", 0], "vae": ["5", 0]}}
    g["24"] = {"class_type": "ImageCompositeMasked", "inputs": {"destination": ["20", 0], "source": ["17", 0], "x": 0, "y": 0, "resize_source": False, "mask": ["21", 0]}}
    g["18"] = {"class_type": "SaveImage", "inputs": {"images": ["24", 0], "filename_prefix": prefix}}
    return g
def post(path, data):
    req = urllib.request.Request(API + path, data=json.dumps(data).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req))
jobs = json.load(open(sys.argv[1], encoding="utf-8")); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
front = os.environ.get("GEN_FRONT") == "1"
todo = [(f'{j["id"]}_{k+1}', j, seed) for j in jobs for k, seed in enumerate(j.get("seeds", [1]))]
pending = {}
for name, j, seed in (reversed(todo) if front else todo):  # front submissions run last-in first, so submit in reverse
    try:
        pending[post("/prompt", {"prompt": graph(j, seed, "pilot_" + name), "front": front})["prompt_id"]] = (name, seed, time.time())
    except urllib.error.HTTPError as e:
        print("ERROR", name, e.read().decode()[:800], flush=True)
print("submitted", len(pending), flush=True)
while pending:
    time.sleep(4)
    for pid in list(pending):
        h = json.load(urllib.request.urlopen(f"{API}/history/{pid}"))
        if pid not in h: continue
        name, seed, t0 = pending.pop(pid); st = h[pid].get("status", {})
        if st.get("status_str") == "error":
            print("ERROR", name, json.dumps(st)[:800], flush=True); continue
        imgs = h[pid]["outputs"]["18"]["images"]
        q = urllib.parse.urlencode({"filename": imgs[0]["filename"], "subfolder": imgs[0]["subfolder"], "type": "output"})
        open(os.path.join(out, name + ".png"), "wb").write(urllib.request.urlopen(f"{API}/view?{q}").read())
        print("OK", name, seed, f"{time.time()-t0:.0f}s", flush=True)
