"""Thử MỘT lần đổi kiểu tóc bằng Gemini (chế độ Ảnh AI của Tóc Hợp). Chỉ dùng để xem độ thật, không phải code app.

    GEMINI_KEY=... python try_once.py before.jpg out_dir

Khoá chỉ đọc từ biến môi trường, không bao giờ in ra. Ghi out_dir/after.png và out_dir/result.json (model, thời gian,
số token; không có khoá).
"""
import base64
import json
import os
import sys
import time
import urllib.request

API = "https://generativelanguage.googleapis.com/v1beta"
PREFER = [
    "gemini-3.1-flash-image",
    "gemini-nano-banana-2.1",
    "gemini-2.5-flash-image",
    "gemini-3.1-flash-lite-image",
]
PROMPT = (
    "Edit this photo. Keep the same person exactly: same face, eyes, nose, mouth, expression, skin, makeup, "
    "clothes, hands, glasses, background and lighting. Change ONLY the hairstyle: shoulder-length hair with the "
    "ends curled inward toward the chin, soft side part, a few face-framing strands, natural dark brown color. "
    "The new hair must fully replace the current hair with a natural hairline and realistic individual strands. "
    "Photorealistic photograph, not an illustration."
)


def call(url, key, body=None):
    req = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(),
                                 headers={"x-goog-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, {"error": e.read().decode(errors="replace")[:600]}


def main():
    key = os.environ.get("GEMINI_KEY", "").strip()
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    res = {"prompt": PROMPT}
    if not key:
        res["error"] = "no_key"
    else:
        st, d = call(f"{API}/models?pageSize=1000", key)
        names = [m["name"].split("/", 1)[1] for m in d.get("models", [])] if st == 200 else []
        res["image_models"] = [n for n in names if "image" in n]
        model = next((p for p in PREFER if p in names), None)
        model = model or next((n for n in res["image_models"] if "flash" in n and "image" in n), None)
        res["model"] = model
        if st != 200:
            res["error"] = f"list {st}: {d.get('error', '')[:300]}"
        elif not model:
            res["error"] = "no_image_model"
        else:
            img = base64.b64encode(open(src, "rb").read()).decode()
            body = {
                "contents": [{"role": "user", "parts": [
                    {"inlineData": {"mimeType": "image/jpeg", "data": img}}, {"text": PROMPT}]}],
                "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]},
            }
            t0 = time.time()
            st, d = call(f"{API}/models/{model}:generateContent", key, body)
            res["seconds"] = round(time.time() - t0, 1)
            res["status"] = st
            if st != 200:
                res["error"] = str(d.get("error", ""))[:500]
            else:
                c = (d.get("candidates") or [{}])[0]
                res["finish"] = c.get("finishReason")
                res["usage"] = d.get("usageMetadata")
                parts = (c.get("content") or {}).get("parts", [])
                res["text"] = " ".join(p.get("text", "") for p in parts)[:400]
                pic = next((p["inlineData"] for p in parts if "inlineData" in p), None)
                if pic:
                    ext = "png" if "png" in pic.get("mimeType", "") else "jpg"
                    open(os.path.join(out, f"after.{ext}"), "wb").write(base64.b64decode(pic["data"]))
                    res["output"] = f"after.{ext}"
                else:
                    res["error"] = "no_image_in_response"
    json.dump(res, open(os.path.join(out, "result.json"), "w"), ensure_ascii=False, indent=2)
    print(json.dumps({k: v for k, v in res.items() if k != "prompt"}, ensure_ascii=False))


if __name__ == "__main__":
    main()
