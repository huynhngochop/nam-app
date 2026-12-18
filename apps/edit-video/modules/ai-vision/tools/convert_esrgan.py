"""
Chuyển Real-ESRGAN general x4v3 (SRVGGNetCompact, BSD-3) từ .pth sang TFLite float16, đầu vào cố định ô 192×192.
Đọc .pth không cần PyTorch (bộ đọc pickle chỉ cho phép vài lớp đã biết), dựng lại mạng bằng TensorFlow, so với bản
tính tay bằng numpy theo đúng quy ước PyTorch (NCHW, PixelShuffle).

Dùng: python -I convert_esrgan.py <realesr-general-x4v3.pth> <out.tflite>
"""
import collections
import io
import pickle
import sys
import zipfile
import numpy as np
import tensorflow as tf

src, dst = sys.argv[1], sys.argv[2]
wdn = sys.argv[3] if len(sys.argv) > 3 else None
TILE = 192


class Storage:
    def __init__(self, dtype):
        self.dtype = dtype


DTYPES = {"FloatStorage": np.float32, "HalfStorage": np.float16}


def rebuild_tensor(storage, offset, size, stride, *rest):
    arr = storage
    n = int(np.prod(size)) if size else 1
    flat = arr[offset:offset + max(n, 1) * 1]
    # Tensor liền mạch (stride chuẩn) là trường hợp duy nhất trong file này.
    exp = []
    acc = 1
    for s in reversed(size):
        exp.insert(0, acc)
        acc *= s
    assert tuple(stride) == tuple(exp), (size, stride)
    return arr[offset:offset + n].reshape(size)


class U(pickle.Unpickler):
    zf = None
    prefix = ""

    def find_class(self, module, name):
        if module == "collections" and name == "OrderedDict":
            return collections.OrderedDict
        if module == "torch._utils" and name == "_rebuild_tensor_v2":
            return rebuild_tensor
        if module == "torch" and name in DTYPES:
            return Storage(DTYPES[name])
        raise pickle.UnpicklingError("không cho phép " + module + "." + name)

    def persistent_load(self, pid):
        typ, storage, key, loc, numel = pid
        data = self.zf.read(self.prefix + "/data/" + key)
        return np.frombuffer(data, dtype=storage.dtype).copy()


def load(path):
    zf = zipfile.ZipFile(path)
    prefix = zf.namelist()[0].split("/")[0]
    u = U(io.BytesIO(zf.read(prefix + "/data.pkl")))
    u.zf = zf
    u.prefix = prefix
    d = u.load()
    return d["params"] if "params" in d else d


sd = load(src)
if wdn:
    # Giống Real-ESRGAN mặc định (denoise_strength 0,5): trộn đều trọng số bản thường và bản khử nhiễu.
    sd2 = load(wdn)
    sd = collections.OrderedDict((k, 0.5 * sd[k].astype(np.float32) + 0.5 * sd2[k].astype(np.float32)) for k in sd)
keys = list(sd.keys())
print(len(keys), keys[:4], keys[-3:])

# body.0 conv, body.1 prelu, ..., body.66 conv cuối (64 -> 48).
convs = []
prelus = []
i = 0
while f"body.{i}.weight" in sd:
    w = sd[f"body.{i}.weight"]
    if w.ndim == 4:
        convs.append((w.astype(np.float32), sd[f"body.{i}.bias"].astype(np.float32)))
    else:
        prelus.append(w.astype(np.float32))
    i += 1
print("conv", len(convs), "prelu", len(prelus))
R = 4

# ---------------------------------------------------------------------------------- bản numpy theo quy ước PyTorch


def np_conv(x, w, b):  # x: C,H,W ; w: O,I,3,3
    C, H, W = x.shape
    p = np.pad(x, ((0, 0), (1, 1), (1, 1)))
    out = np.zeros((w.shape[0], H, W), np.float32)
    for dy in range(3):
        for dx in range(3):
            patch = p[:, dy:dy + H, dx:dx + W].reshape(C, -1)
            out += (w[:, :, dy, dx] @ patch).reshape(-1, H, W)
    return out + b[:, None, None]


def np_forward(x):  # x: 3,H,W
    h = x
    for k in range(len(convs) - 1):
        h = np_conv(h, *convs[k])
        a = prelus[k][:, None, None]
        h = np.where(h >= 0, h, h * a)
    h = np_conv(h, *convs[-1])
    C, H, W = h.shape
    oc = C // (R * R)
    h = h.reshape(oc, R, R, H, W).transpose(0, 3, 1, 4, 2).reshape(oc, H * R, W * R)
    base = np.repeat(np.repeat(x, R, axis=1), R, axis=2)
    return h + base


# ---------------------------------------------------------------------------------- bản TensorFlow (NHWC)

tf_convs = []
for k, (w, b) in enumerate(convs):
    wt = np.transpose(w, (2, 3, 1, 0))  # O,I,H,W -> H,W,I,O
    if k == len(convs) - 1:
        # Đổi thứ tự kênh cho depth_to_space: kênh TF (i*R + j)*oc + c  <-  kênh torch c*R*R + i*R + j.
        oc = w.shape[0] // (R * R)
        perm = [c * R * R + i * R + j for i in range(R) for j in range(R) for c in range(oc)]
        wt = wt[..., perm]
        b = b[perm]
    tf_convs.append((tf.constant(wt), tf.constant(b)))
tf_alphas = [tf.constant(a.reshape(1, 1, 1, -1)) for a in prelus]


class M(tf.Module):
    @tf.function(input_signature=[tf.TensorSpec([1, TILE, TILE, 3], tf.float32, name="input")])
    def __call__(self, x):
        h = x
        for k in range(len(tf_convs) - 1):
            w, b = tf_convs[k]
            h = tf.nn.conv2d(h, w, 1, "SAME") + b
            h = tf.maximum(h, 0.0) + tf_alphas[k] * tf.minimum(h, 0.0)
        w, b = tf_convs[-1]
        h = tf.nn.conv2d(h, w, 1, "SAME") + b
        h = tf.nn.depth_to_space(h, R)
        base = tf.image.resize(x, [TILE * R, TILE * R], method="nearest")
        return {"output": tf.clip_by_value(h + base, 0.0, 1.0)}


m = M()
rng = np.random.default_rng(3)
small = rng.random((3, 12, 12)).astype(np.float32)
ref = np_forward(small)
xin = np.zeros((1, TILE, TILE, 3), np.float32)
xin[0, :12, :12, :] = small.transpose(1, 2, 0)
# So phần giữa (xa mép ô để không bị ảnh hưởng bởi đệm khác nhau): dùng ảnh cùng cỡ thì so cả ô.
full = rng.random((3, TILE, TILE)).astype(np.float32) * 0.8 + 0.1
ref = np_forward(full)
got = m(tf.constant(full.transpose(1, 2, 0)[None]))["output"].numpy()[0].transpose(2, 0, 1)
print("max diff numpy vs tf", float(np.abs(np.clip(ref, 0, 1) - got).max()))

conv = tf.lite.TFLiteConverter.from_concrete_functions([m.__call__.get_concrete_function()], m)
conv.optimizations = [tf.lite.Optimize.DEFAULT]
conv.target_spec.supported_types = [tf.float16]
data = conv.convert()
open(dst, "wb").write(data)
print("đã ghi", dst, len(data))

it = tf.lite.Interpreter(model_path=dst)
it.allocate_tensors()
it.set_tensor(it.get_input_details()[0]["index"], full.transpose(1, 2, 0)[None])
it.invoke()
o = it.get_tensor(it.get_output_details()[0]["index"])[0].transpose(2, 0, 1)
print("max diff tflite fp16 vs numpy", float(np.abs(np.clip(ref, 0, 1) - o).max()))
print("ops", sorted(set(op["op_name"] for op in it._get_ops_details())))
