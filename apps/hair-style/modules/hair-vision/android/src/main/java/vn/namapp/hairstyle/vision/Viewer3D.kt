package vn.namapp.hairstyle.vision

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.GLUtils
import android.opengl.Matrix
import android.util.Log
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.io.InputStream
import java.util.concurrent.Executors
import javax.microedition.khronos.egl.EGL10
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.egl.EGLDisplay
import javax.microedition.khronos.opengles.GL10
import kotlin.math.max
import kotlin.math.min

/**
 * Xem tóc 3D trên đầu mẫu: kéo ngang để xoay 360°, kéo dọc để nghiêng, chụm hai ngón để phóng to. Tự xoay chậm cho tới
 * lần chạm đầu. Đầu mẫu nằm trong assets của module (head.h3d); tóc là hair.h3d + hair.webp app đã tải về máy.
 * Chỉ vẽ lại khi có thay đổi (RENDERMODE_WHEN_DIRTY), nên đứng yên thì không tốn pin.
 */
@SuppressLint("ViewConstructor", "ClickableViewAccessibility")
class Viewer3DView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onLoad by EventDispatcher()
  private val onLoadError by EventDispatcher()

  private val renderer = HairRenderer()
  private val gl = GLSurfaceView(context).apply {
    setEGLContextClientVersion(3)
    setEGLConfigChooser(MsaaChooser())
    preserveEGLContextOnPause = true
    setRenderer(renderer)
    renderMode = GLSurfaceView.RENDERMODE_WHEN_DIRTY
  }
  private val io = Executors.newSingleThreadExecutor()
  private var hairKey: String? = null
  private var lastX = 0f
  private var lastY = 0f
  private var dragging = false

  private val scale = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
    override fun onScale(d: ScaleGestureDetector): Boolean {
      renderer.zoom = (renderer.zoom * d.scaleFactor).coerceIn(0.7f, 2.6f)
      gl.requestRender()
      return true
    }
  })

  init {
    addView(gl, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    renderer.onFrame = { if (renderer.autoRotate) gl.requestRender() }
    gl.setOnTouchListener { _, e ->
      scale.onTouchEvent(e)
      when (e.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          renderer.autoRotate = false
          parent?.requestDisallowInterceptTouchEvent(true)
          lastX = e.x
          lastY = e.y
          dragging = true
        }
        MotionEvent.ACTION_POINTER_DOWN -> dragging = false
        MotionEvent.ACTION_MOVE -> if (dragging && e.pointerCount == 1 && !scale.isInProgress) {
          val k = 300f / max(1, width)
          renderer.yaw += (e.x - lastX) * k
          renderer.pitch = (renderer.pitch + (e.y - lastY) * k).coerceIn(-35f, 35f)
          lastX = e.x
          lastY = e.y
          gl.requestRender()
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
          dragging = false
          parent?.requestDisallowInterceptTouchEvent(false)
        }
      }
      true
    }
    io.execute {
      try {
        val head = context.assets.open("head.h3d").use { Mesh3D.read(it) }
        gl.queueEvent { renderer.setHead(head); gl.requestRender() }
      } catch (t: Throwable) {
        Log.w(TAG, "Không đọc được đầu mẫu", t)
        post { onLoadError(mapOf("message" to (t.message ?: "head"))) }
      }
    }
  }

  fun setBackground(hex: String?) {
    val c = Recolor.parseColor(hex) ?: 0xFFF2F0ED.toInt()
    gl.queueEvent { renderer.setClear(c); gl.requestRender() }
  }

  fun setColor(hex: String?) {
    val c = Recolor.parseColor(hex)
    gl.queueEvent { renderer.tint = c; gl.requestRender() }
  }

  fun setStrength(s: Float) {
    gl.queueEvent { renderer.strength = s; gl.requestRender() }
  }

  fun setAutoRotate(on: Boolean) {
    renderer.autoRotate = on
    gl.requestRender()
  }

  /** mesh, tex: đường dẫn file (file://...) của hair.h3d, hair.webp; null để bỏ tóc. */
  fun setHair(mesh: String?, tex: String?) {
    val key = if (mesh != null && tex != null) "$mesh|$tex" else null
    if (key == hairKey) return
    hairKey = key
    if (key == null) {
      gl.queueEvent { renderer.setHair(null, null); gl.requestRender() }
      return
    }
    io.execute {
      try {
        val m = open(mesh!!).use { Mesh3D.read(it) }
        val bmp = open(tex!!).use { BitmapFactory.decodeStream(it) } ?: error("Ảnh tóc hỏng")
        if (hairKey != key) return@execute
        gl.queueEvent {
          renderer.setHair(m, bmp)
          gl.requestRender()
          post { onLoad(mapOf("ok" to true)) }
        }
      } catch (t: Throwable) {
        Log.w(TAG, "Không đọc được tóc 3D", t)
        post { onLoadError(mapOf("message" to (t.message ?: "hair"))) }
      }
    }
  }

  private fun open(uri: String): InputStream {
    val u = Uri.parse(uri)
    return if (u.scheme == null || u.scheme == "file") File(u.path ?: uri).inputStream()
    else context.contentResolver.openInputStream(u) ?: error("Không mở được $uri")
  }

  fun onResume() = gl.onResume()

  // React Native không tự xếp chỗ cho view con của view native: tự đặt khung OpenGL phủ kín (như HairCameraView).
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    val w = r - l
    val h = b - t
    gl.measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
    gl.layout(0, 0, w, h)
  }

  fun release() {
    gl.queueEvent { renderer.release() }
    gl.onPause()
    io.shutdownNow()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    gl.onResume()
  }

  override fun onDetachedFromWindow() {
    gl.onPause()
    super.onDetachedFromWindow()
  }

  /** Xin khung có khử răng cưa 4×, không có thì lấy khung thường. */
  private class MsaaChooser : GLSurfaceView.EGLConfigChooser {
    override fun chooseConfig(egl: EGL10, display: EGLDisplay): EGLConfig {
      fun pick(samples: Int): EGLConfig? {
        val attrs = intArrayOf(
          EGL10.EGL_RED_SIZE, 8, EGL10.EGL_GREEN_SIZE, 8, EGL10.EGL_BLUE_SIZE, 8, EGL10.EGL_DEPTH_SIZE, 16,
          EGL10.EGL_RENDERABLE_TYPE, 0x40, // EGL_OPENGL_ES3_BIT_KHR
          EGL10.EGL_SAMPLE_BUFFERS, if (samples > 0) 1 else 0, EGL10.EGL_SAMPLES, samples, EGL10.EGL_NONE,
        )
        val n = IntArray(1)
        val out = arrayOfNulls<EGLConfig>(1)
        return if (egl.eglChooseConfig(display, attrs, out, 1, n) && n[0] > 0) out[0] else null
      }
      return pick(4) ?: pick(0) ?: error("Máy không hỗ trợ OpenGL ES 3")
    }
  }

  companion object {
    private const val TAG = "HairViewer3D"
  }
}

/** Vẽ đầu mẫu và tóc. Mọi hàm chạy trên luồng GL. */
private class HairRenderer : GLSurfaceView.Renderer {
  @Volatile var yaw = 0f
  @Volatile var pitch = -4f
  @Volatile var zoom = 1f
  @Volatile var autoRotate = true
  @Volatile var tint: Int? = null
  @Volatile var strength = 0.85f
  var onFrame: (() -> Unit)? = null

  private var head: Mesh3D? = null
  private var hair: Mesh3D? = null
  private var texBmp: android.graphics.Bitmap? = null
  private var texDirty = false
  private var tex = 0
  private var prog = 0
  private var clear = floatArrayOf(0.95f, 0.94f, 0.93f)
  private var aspect = 1f
  private var lastNs = 0L
  private val proj = FloatArray(16)
  private val view = FloatArray(16)
  private val model = FloatArray(16)
  private val mvp = FloatArray(16)
  private val tmp = FloatArray(16)
  private var uMvp = 0
  private var uModel = 0
  private var uLo = 0
  private var uExt = 0
  private var uKind = 0
  private var uTex = 0
  private var uTint = 0
  private var uStrength = 0
  private var uCutoff = 0

  fun setClear(argb: Int) {
    clear = floatArrayOf((argb shr 16 and 255) / 255f, (argb shr 8 and 255) / 255f, (argb and 255) / 255f)
  }

  fun setHead(m: Mesh3D) {
    head?.release()
    head = m
  }

  fun setHair(m: Mesh3D?, bmp: android.graphics.Bitmap?) {
    hair?.release()
    hair = m
    texBmp?.recycle()
    texBmp = bmp
    texDirty = bmp != null
  }

  fun release() {
    head?.release()
    hair?.release()
    head = null
    hair = null
    if (tex != 0) GLES30.glDeleteTextures(1, intArrayOf(tex), 0)
    tex = 0
    texBmp?.recycle()
    texBmp = null
  }

  override fun onSurfaceCreated(unused: GL10?, config: EGLConfig?) {
    prog = link(VS, FS)
    uMvp = GLES30.glGetUniformLocation(prog, "uMvp")
    uModel = GLES30.glGetUniformLocation(prog, "uModel")
    uLo = GLES30.glGetUniformLocation(prog, "uLo")
    uExt = GLES30.glGetUniformLocation(prog, "uExt")
    uKind = GLES30.glGetUniformLocation(prog, "uKind")
    uTex = GLES30.glGetUniformLocation(prog, "uTex")
    uTint = GLES30.glGetUniformLocation(prog, "uTint")
    uStrength = GLES30.glGetUniformLocation(prog, "uStrength")
    uCutoff = GLES30.glGetUniformLocation(prog, "uCutoff")
    // Ngữ cảnh GL mới (sau khi app quay lại): bộ đệm cũ đã mất, tải lại từ bản trong RAM.
    tex = 0
    head?.lost()
    hair?.lost()
    texDirty = texBmp != null
  }

  override fun onSurfaceChanged(unused: GL10?, w: Int, h: Int) {
    GLES30.glViewport(0, 0, w, h)
    aspect = w.toFloat() / max(1, h)
  }

  override fun onDrawFrame(unused: GL10?) {
    val now = System.nanoTime()
    if (autoRotate && lastNs != 0L) yaw += min(0.1f, (now - lastNs) / 1e9f) * 24f
    lastNs = now

    GLES30.glClearColor(clear[0], clear[1], clear[2], 1f)
    GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)
    val h = head
    if (h == null) {
      onFrame?.invoke()
      return
    }
    h.upload()
    hair?.upload()
    val bmp = texBmp
    if (texDirty && bmp != null) {
      if (tex == 0) tex = IntArray(1).also { GLES30.glGenTextures(1, it, 0) }[0]
      GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex)
      GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, bmp, 0)
      GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
      texDirty = false
    }

    // Đầu cao khoảng 2,5 đơn vị, tóc dài xuống vai: đặt máy ảnh để khung thấy từ đỉnh đầu tới vai.
    Matrix.perspectiveM(proj, 0, 30f, aspect, 0.5f, 60f)
    val dist = 9.5f / zoom / min(1f, aspect * 1.25f)
    Matrix.setLookAtM(view, 0, 0f, -0.35f, dist, 0f, -0.35f, 0f, 0f, 1f, 0f)
    Matrix.setIdentityM(model, 0)
    Matrix.rotateM(model, 0, pitch, 1f, 0f, 0f)
    Matrix.rotateM(model, 0, yaw, 0f, 1f, 0f)
    Matrix.multiplyMM(tmp, 0, view, 0, model, 0)
    Matrix.multiplyMM(mvp, 0, proj, 0, tmp, 0)

    GLES30.glUseProgram(prog)
    GLES30.glUniformMatrix4fv(uMvp, 1, false, mvp, 0)
    GLES30.glUniformMatrix4fv(uModel, 1, false, model, 0)
    val t = tint
    if (t != null) {
      GLES30.glUniform3f(uTint, (t shr 16 and 255) / 255f, (t shr 8 and 255) / 255f, (t and 255) / 255f)
      GLES30.glUniform1f(uStrength, strength)
    } else {
      GLES30.glUniform1f(uStrength, 0f)
    }
    GLES30.glEnable(GLES30.GL_DEPTH_TEST)
    GLES30.glDisable(GLES30.GL_BLEND)
    GLES30.glDisable(GLES30.GL_CULL_FACE)
    GLES30.glDepthMask(true)
    drawMesh(h, cutoff = 0f)

    val hm = hair
    if (hm != null && tex != 0) {
      GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
      GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex)
      GLES30.glUniform1i(uTex, 0)
      // Lượt 1: phần tóc đặc (alpha ≥ 0,5) ghi độ sâu. Lượt 2: mép tóc mờ hoà vào, không ghi độ sâu.
      drawMesh(hm, cutoff = 0.5f)
      GLES30.glEnable(GLES30.GL_BLEND)
      GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA)
      GLES30.glDepthMask(false)
      drawMesh(hm, cutoff = -0.5f)
      GLES30.glDepthMask(true)
      GLES30.glDisable(GLES30.GL_BLEND)
    }
    onFrame?.invoke()
  }

  private fun drawMesh(m: Mesh3D, cutoff: Float) {
    m.bind()
    GLES30.glUniform3f(uLo, m.lo[0], m.lo[1], m.lo[2])
    GLES30.glUniform3f(uExt, m.ext[0], m.ext[1], m.ext[2])
    GLES30.glUniform1f(uCutoff, cutoff)
    for (p in m.parts) {
      GLES30.glUniform1i(uKind, p.kind)
      m.draw(p)
    }
  }

  private fun link(vs: String, fs: String): Int {
    fun shader(type: Int, src: String): Int {
      val s = GLES30.glCreateShader(type)
      GLES30.glShaderSource(s, src)
      GLES30.glCompileShader(s)
      val ok = IntArray(1)
      GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, ok, 0)
      check(ok[0] != 0) { "Shader lỗi: " + GLES30.glGetShaderInfoLog(s) }
      return s
    }
    val p = GLES30.glCreateProgram()
    GLES30.glAttachShader(p, shader(GLES30.GL_VERTEX_SHADER, vs))
    GLES30.glAttachShader(p, shader(GLES30.GL_FRAGMENT_SHADER, fs))
    GLES30.glBindAttribLocation(p, 0, "aPos")
    GLES30.glBindAttribLocation(p, 1, "aNrm")
    GLES30.glBindAttribLocation(p, 2, "aUv")
    GLES30.glLinkProgram(p)
    return p
  }

  companion object {
    private const val VS = """#version 300 es
in vec3 aPos;
in vec3 aNrm;
in vec2 aUv;
uniform mat4 uMvp;
uniform mat4 uModel;
uniform vec3 uLo;
uniform vec3 uExt;
out vec3 vN;
out vec3 vObjN;
out vec2 vUv;
void main() {
  vec3 p = uLo + aPos * uExt;
  vN = mat3(uModel) * aNrm;
  vObjN = aNrm;
  vUv = aUv;
  gl_Position = uMvp * vec4(p, 1.0);
}
"""

    // uKind: 0 da, 1 mắt, 2 tóc. uCutoff > 0: chỉ vẽ điểm có alpha ≥ cutoff (đặc); < 0: chỉ vẽ điểm có alpha < |cutoff|.
    private const val FS = """#version 300 es
precision mediump float;
in vec3 vN;
in vec3 vObjN;
in vec2 vUv;
uniform int uKind;
uniform sampler2D uTex;
uniform vec3 uTint;
uniform float uStrength;
uniform float uCutoff;
out vec4 color;
const vec3 L = vec3(0.35, 0.55, 0.75);
const vec3 L2 = vec3(-0.6, 0.2, -0.4);
void main() {
  vec3 n = normalize(vN);
  if (uKind == 2) {
    vec4 t = texture(uTex, vUv);
    t.rgb /= max(t.a, 0.004); // texture tải lên ở dạng nhân sẵn alpha
    if (uCutoff > 0.0 && t.a < uCutoff) discard;
    if (uCutoff < 0.0 && (t.a >= -uCutoff || t.a < 0.04)) discard;
    if (!gl_FrontFacing) n = -n;
    vec3 base = t.rgb;
    float lum = dot(base, vec3(0.299, 0.587, 0.114));
    base = mix(base, uTint * (0.35 + 1.3 * lum), uStrength);
    float d = abs(dot(n, normalize(L)));
    float back = max(dot(n, normalize(L2)), 0.0) * 0.25;
    float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 24.0) * 0.18;
    color = vec4(base * (0.42 + 0.7 * d + back) + spec, t.a);
    return;
  }
  float d = max(dot(n, normalize(L)), 0.0);
  float rim = pow(1.0 - max(n.z, 0.0), 3.0);
  if (uKind == 1) {
    float f = vObjN.z;
    vec3 eye = f > 0.985 ? vec3(0.05) : (f > 0.93 ? vec3(0.22, 0.14, 0.09) : vec3(0.93, 0.92, 0.9));
    color = vec4(eye * (0.5 + 0.6 * d), 1.0);
    return;
  }
  vec3 skin = vec3(0.86, 0.68, 0.58);
  color = vec4(skin * (0.42 + 0.66 * d) + vec3(0.08) * rim, 1.0);
}
"""
  }
}
