"""
Dựng lại mô hình chuyển phong cách Magenta (style_transfer_f16_384.tflite) thành mô hình nhận ảnh cỡ bất kỳ.

Bản TFLite gốc chỉ cố định cỡ ở ba phép RESIZE_NEAREST_NEIGHBOR (kích thước hằng 2×). Ở đây đọc đồ thị và trọng số,
chạy lại từng phép bằng TensorFlow với RESIZE theo cỡ thật của đầu vào, rồi chuyển lại sang TFLite (trọng số float16).

Dùng: python -I rebuild_style.py <style_transfer_f16_384.tflite> <out.tflite>
"""
import sys
import numpy as np
import tensorflow as tf
from tensorflow.lite.tools import flatbuffer_utils
from tensorflow.lite.python import schema_py_generated as S

src, dst = sys.argv[1], sys.argv[2]
model = flatbuffer_utils.read_model(src)
sg = model.subgraphs[0]
opnames = {v: k for k, v in S.BuiltinOperator.__dict__.items() if not k.startswith("_")}
codes = [opnames[max(c.builtinCode, c.deprecatedBuiltinCode)] for c in model.operatorCodes]

TT = {S.TensorType.FLOAT32: np.float32, S.TensorType.FLOAT16: np.float16, S.TensorType.INT32: np.int32,
      S.TensorType.INT64: np.int64}


def const(i):
    t = sg.tensors[i]
    buf = model.buffers[t.buffer].data
    if buf is None or len(buf) == 0:
        return None
    arr = np.frombuffer(bytes(bytearray(buf)), dtype=TT[t.type])
    shape = list(t.shape) if t.shape is not None else []
    return arr.reshape(shape) if shape else arr.reshape(())


consts = {}
for i in range(len(sg.tensors)):
    c = const(i)
    if c is not None:
        consts[i] = c

ACT = {0: None, 1: tf.nn.relu, 3: tf.nn.relu6}


def run(content, bottleneck):
    env = {sg.inputs[0]: content, sg.inputs[1]: bottleneck}

    def get(i):
        if i in env:
            return env[i]
        return tf.constant(consts[i])

    for op in sg.operators:
        name = codes[op.opcodeIndex]
        ins = list(op.inputs)
        out = op.outputs[0]
        o = op.builtinOptions
        if name == "DEQUANTIZE":
            env[out] = tf.cast(get(ins[0]), tf.float32)
        elif name == "CONV_2D":
            x, w = get(ins[0]), get(ins[1])
            w = tf.transpose(w, [1, 2, 3, 0])  # OHWI -> HWIO
            pad = "SAME" if o.padding == S.Padding.SAME else "VALID"
            y = tf.nn.conv2d(x, w, strides=[1, o.strideH, o.strideW, 1], padding=pad,
                             dilations=[1, o.dilationHFactor, o.dilationWFactor, 1])
            if len(ins) > 2 and ins[2] >= 0:
                y = y + get(ins[2])
            act = ACT[o.fusedActivationFunction]
            env[out] = act(y) if act else y
        elif name == "MIRROR_PAD":
            mode = "REFLECT" if o.mode == S.MirrorPadMode.REFLECT else "SYMMETRIC"
            env[out] = tf.pad(get(ins[0]), consts[ins[1]], mode=mode)
        elif name == "MEAN":
            env[out] = tf.reduce_mean(get(ins[0]), axis=list(consts[ins[1]].reshape(-1)), keepdims=bool(o.keepDims))
        elif name == "SQUARED_DIFFERENCE":
            env[out] = tf.math.squared_difference(get(ins[0]), get(ins[1]))
        elif name == "RSQRT":
            env[out] = tf.math.rsqrt(get(ins[0]))
        elif name in ("ADD", "MUL", "SUB"):
            a, b = get(ins[0]), get(ins[1])
            y = {"ADD": tf.add, "MUL": tf.multiply, "SUB": tf.subtract}[name](a, b)
            act = ACT[o.fusedActivationFunction] if o is not None else None
            env[out] = act(y) if act else y
        elif name == "RESIZE_NEAREST_NEIGHBOR":
            x = get(ins[0])
            c = int(consts[ins[1]][0])
            hw = tf.shape(content)[1:3] * c // 384
            env[out] = tf.image.resize(x, hw, method="nearest")
        elif name == "LOGISTIC":
            env[out] = tf.sigmoid(get(ins[0]))
        else:
            raise SystemExit("phép chưa hỗ trợ: " + name)
    return env[sg.outputs[0]]


# Kiểm tra cỡ hằng của RESIZE là đúng 2× như giả định.
for op in sg.operators:
    if codes[op.opcodeIndex] == "RESIZE_NEAREST_NEIGHBOR":
        print("resize const", consts[op.inputs[1]], "half_pixel", op.builtinOptions.halfPixelCenters,
              "align", op.builtinOptions.alignCorners)


class M(tf.Module):
    @tf.function(input_signature=[tf.TensorSpec([1, None, None, 3], tf.float32, name="content_image"),
                                  tf.TensorSpec([1, 1, 1, 100], tf.float32, name="style_bottleneck")])
    def __call__(self, content, bottleneck):
        return {"stylized": run(content, bottleneck)}


m = M()
# So với bản gốc ở 384.
rng = np.random.default_rng(1)
x = rng.random((1, 384, 384, 3), dtype=np.float32)
b = rng.standard_normal((1, 1, 1, 100)).astype(np.float32) * 0.5
ref = tf.lite.Interpreter(model_path=src)
ref.allocate_tensors()
ref.set_tensor(ref.get_input_details()[0]["index"], x)
ref.set_tensor(ref.get_input_details()[1]["index"], b)
ref.invoke()
r = ref.get_tensor(ref.get_output_details()[0]["index"])
mine = m(tf.constant(x), tf.constant(b))["stylized"].numpy()
print("max diff vs gốc", float(np.abs(r - mine).max()))

conv = tf.lite.TFLiteConverter.from_concrete_functions([m.__call__.get_concrete_function()], m)
conv.optimizations = [tf.lite.Optimize.DEFAULT]
conv.target_spec.supported_types = [tf.float16]
data = conv.convert()
open(dst, "wb").write(data)
print("đã ghi", dst, len(data))

it = tf.lite.Interpreter(model_path=dst)
ins = it.get_input_details()
print([(t["name"], t["shape_signature"]) for t in ins])
ci = [t for t in ins if t["shape_signature"][3] == 3][0]["index"]
bi = [t for t in ins if t["shape_signature"][3] == 100][0]["index"]
it.resize_tensor_input(ci, [1, 384, 384, 3])
it.allocate_tensors()
it.set_tensor(ci, x)
it.set_tensor(bi, b)
it.invoke()
o2 = it.get_tensor(it.get_output_details()[0]["index"])
print("max diff tflite mới vs gốc", float(np.abs(r - o2).max()))
it.resize_tensor_input(ci, [1, 1024, 768, 3])
it.allocate_tensors()
it.set_tensor(ci, rng.random((1, 1024, 768, 3), dtype=np.float32))
it.set_tensor(bi, b)
it.invoke()
print("1024x768 ->", it.get_tensor(it.get_output_details()[0]["index"]).shape)
