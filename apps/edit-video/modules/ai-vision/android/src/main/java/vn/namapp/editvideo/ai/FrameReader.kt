package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLSurface
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Đọc khung hình của video theo thời gian NGUỒN, khoảng [startUs, endUs), mỗi [stepUs] một khung, ra Bitmap đã xoay
 * theo metadata, cạnh dài [maxSide] px.
 *
 * Cách chính: MediaCodec giải mã tuần tự vào SurfaceTexture, vẽ thu nhỏ bằng OpenGL ES 2 lên pbuffer rồi đọc điểm ảnh
 * (nhanh, một lần giải mã). Máy nào giải mã lỗi thì lùi về MediaMetadataRetriever từng khung (chậm hơn nhiều).
 * Mọi thứ chạy trên đúng một luồng (luồng gọi [read]).
 */
class FrameReader(
  private val context: Context,
  uri: String,
  private val maxSide: Int,
) {
  private val uri: Uri = if (uri.startsWith("/")) Uri.fromFile(File(uri)) else Uri.parse(uri)

  /** Cỡ đã xoay (như người xem thấy), điểm ảnh gốc. */
  var displayWidth = 0
    private set
  var displayHeight = 0
    private set
  var durationUs = 0L
    private set
  private var rotation = 0

  /** Cỡ khung ra (cạnh dài ≤ maxSide, số chẵn). */
  val outWidth: Int
    get() = scaled().first
  val outHeight: Int
    get() = scaled().second

  init {
    val r = MediaMetadataRetriever()
    try {
      r.setDataSource(context, this.uri)
      val w = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
      val h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
      rotation = ((r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0) % 360 + 360) % 360
      durationUs = (r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L) * 1000L
      if (w <= 0 || h <= 0) throw AiFailure("BAD_VIDEO", "Tệp không có hình")
      if (rotation == 90 || rotation == 270) {
        displayWidth = h
        displayHeight = w
      } else {
        displayWidth = w
        displayHeight = h
      }
    } catch (t: AiFailure) {
      throw t
    } catch (t: Throwable) {
      throw AiFailure("BAD_VIDEO", "Không mở được video", t)
    } finally {
      try {
        r.release()
      } catch (_: Throwable) {
        // không sao
      }
    }
  }

  private fun scaled(): Pair<Int, Int> {
    val long = max(displayWidth, displayHeight)
    val s = if (long > maxSide) maxSide.toFloat() / long else 1f
    val w = max(2, ((displayWidth * s).roundToInt() / 2) * 2)
    val h = max(2, ((displayHeight * s).roundToInt() / 2) * 2)
    return w to h
  }

  /**
   * Gọi [onFrame] cho từng khung (thời điểm nguồn µs, ảnh). Bitmap dùng lại giữa các lần gọi: chép ra nếu cần giữ.
   * [onFrame] trả false để dừng sớm (huỷ).
   */
  fun read(startUs: Long, endUs: Long, stepUs: Long, onFrame: (Long, Bitmap) -> Boolean) {
    resumeUs = startUs
    val ok = try {
      readCodec(startUs, endUs, stepUs, onFrame)
    } catch (t: Passthrough) {
      // Lỗi từ chính onFrame (huỷ, lỗi nhận diện): không đọc lại bằng cách chậm.
      throw t.cause ?: t
    } catch (t: AiFailure) {
      throw t
    } catch (t: OutOfMemoryError) {
      throw t
    } catch (_: Throwable) {
      false
    }
    // Giải mã hỏng giữa chừng: đọc tiếp bằng cách chậm từ mốc chưa có, không lặp lại khung đã đưa.
    if (!ok && resumeUs < endUs) readRetriever(resumeUs, endUs, stepUs, onFrame)
  }

  /** Mốc kế tiếp chưa đưa cho onFrame (để cách chậm đọc tiếp khi bộ giải mã hỏng giữa chừng). */
  private var resumeUs = 0L

  // -------------------------------------------------------------------------------------------
  // Cách chính: MediaCodec + OpenGL

  /** Bọc lỗi ném ra từ onFrame để phân biệt với lỗi giải mã. */
  private class Passthrough(cause: Throwable) : RuntimeException(cause)

  /**
   * true nếu đã chạy xong (kể cả bị dừng giữa chừng); false nếu không giải mã được (hoặc hỏng giữa chừng) để lùi về
   * cách chậm, đọc tiếp từ [resumeUs].
   */
  private fun readCodec(startUs: Long, endUs: Long, stepUs: Long, onFrame: (Long, Bitmap) -> Boolean): Boolean {
    val extractor = MediaExtractor()
    var decoder: MediaCodec? = null
    var gl: Gl? = null
    var delivered = 0
    try {
      extractor.setDataSource(context, uri, null)
      var track = -1
      var format: MediaFormat? = null
      for (i in 0 until extractor.trackCount) {
        val f = extractor.getTrackFormat(i)
        if (f.getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true) {
          track = i
          format = f
          break
        }
      }
      if (track < 0 || format == null) return false
      extractor.selectTrack(track)
      val mime = format.getString(MediaFormat.KEY_MIME) ?: return false
      // Không để bộ giải mã tự xoay ra Surface: tự xoay khi vẽ (buildQuad), tránh xoay hai lần.
      if (Build.VERSION.SDK_INT >= 23 && format.containsKey(MediaFormat.KEY_ROTATION)) {
        format.setInteger(MediaFormat.KEY_ROTATION, 0)
      }
      val (w, h) = scaled()
      gl = Gl(w, h, rotation)
      val dec = MediaCodec.createDecoderByType(mime)
      decoder = dec
      dec.configure(format, gl.surface, null, 0)
      dec.start()
      extractor.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)

      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var outputDone = false
      var nextUs = startUs
      // Nhận khung sớm hơn mốc một chút (nửa khung 60 fps) để không trượt mốc vì làm tròn thời gian.
      val slack = 8_000L
      var idle = 0
      while (!outputDone) {
        if (!inputDone) {
          val inIdx = dec.dequeueInputBuffer(10_000)
          if (inIdx >= 0) {
            val buf = dec.getInputBuffer(inIdx)
            val size = if (buf != null) extractor.readSampleData(buf, 0) else -1
            val t = extractor.sampleTime
            // Đọc quá điểm cuối 1 giây là đủ (khung B có thể ra muộn).
            if (size < 0 || t < 0 || t > endUs + 1_000_000L) {
              dec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              dec.queueInputBuffer(inIdx, 0, size, t, 0)
              extractor.advance()
            }
          }
        }
        val outIdx = dec.dequeueOutputBuffer(info, 10_000)
        if (outIdx >= 0) {
          idle = 0
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
          val t = info.presentationTimeUs
          val want = info.size > 0 && t + slack >= nextUs && t < endUs
          dec.releaseOutputBuffer(outIdx, want)
          if (want) {
            val bmp = gl.capture() ?: return false
            delivered++
            val go = try {
              onFrame(t, bmp)
            } catch (e: Throwable) {
              throw Passthrough(e)
            }
            if (!go) return true
            while (nextUs <= t + slack) nextUs += stepUs
            resumeUs = nextUs
            if (nextUs >= endUs) return true
          } else if (t >= endUs) {
            return true
          }
        } else if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER) {
          // Bộ giải mã treo quá lâu (khoảng 10 giây không ra khung) thì bỏ, lùi về cách chậm.
          if (++idle > 1000) return false
        }
      }
      // Hết luồng mà chưa ra khung nào (video hỏng hay mốc nằm sau khung cuối): thử cách chậm.
      return delivered > 0 || endUs <= startUs
    } finally {
      try {
        decoder?.stop()
      } catch (_: Throwable) {
        // không sao
      }
      try {
        decoder?.release()
      } catch (_: Throwable) {
        // không sao
      }
      gl?.release()
      extractor.release()
    }
  }

  /** EGL pbuffer + SurfaceTexture: nhận khung giải mã, vẽ thu nhỏ và xoay, đọc ra Bitmap. */
  private class Gl(val w: Int, val h: Int, rotation: Int) {
    private val display: EGLDisplay
    private val eglContext: EGLContext
    private val eglSurface: EGLSurface
    private val texId: Int
    private val program: Int
    private val thread = HandlerThread("ai-frames").apply { start() }
    private val texture: SurfaceTexture
    val surface: Surface
    private val frameLock = Object()
    private var frameReady = false
    private val st = FloatArray(16)
    private val pixels: ByteBuffer = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder())
    private val bitmap: Bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    private val quad: FloatBuffer

    init {
      display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
      val ver = IntArray(2)
      if (!EGL14.eglInitialize(display, ver, 0, ver, 1)) throw IllegalStateException("eglInitialize")
      val attribs = intArrayOf(
        EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
        EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
        EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT,
        EGL14.EGL_NONE,
      )
      val configs = arrayOfNulls<EGLConfig>(1)
      val num = IntArray(1)
      if (!EGL14.eglChooseConfig(display, attribs, 0, configs, 0, 1, num, 0) || num[0] < 1) {
        throw IllegalStateException("eglChooseConfig")
      }
      val config = configs[0]
      eglContext = EGL14.eglCreateContext(
        display, config, EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0,
      )
      if (eglContext == EGL14.EGL_NO_CONTEXT) throw IllegalStateException("eglCreateContext")
      eglSurface = EGL14.eglCreatePbufferSurface(
        display, config, intArrayOf(EGL14.EGL_WIDTH, w, EGL14.EGL_HEIGHT, h, EGL14.EGL_NONE), 0,
      )
      if (!EGL14.eglMakeCurrent(display, eglSurface, eglSurface, eglContext)) throw IllegalStateException("eglMakeCurrent")

      val tex = IntArray(1)
      GLES20.glGenTextures(1, tex, 0)
      texId = tex[0]
      GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texId)
      GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
      GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
      GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
      GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)

      texture = SurfaceTexture(texId)
      texture.setOnFrameAvailableListener({
        synchronized(frameLock) {
          frameReady = true
          frameLock.notifyAll()
        }
      }, Handler(thread.looper))
      surface = Surface(texture)
      program = buildProgram()
      quad = buildQuad(rotation)
    }

    /**
     * Bốn đỉnh (x, y, s, t). Hàng 0 của glReadPixels là đáy khung đệm, nên đáy khung đệm (y = -1) vẽ ĐỈNH ảnh để
     * Bitmap đọc ra đúng chiều. (dx, dy) là toạ độ ảnh hiển thị (dy = 0 ở trên), (fx, fy) là toạ độ khung giải mã.
     */
    private fun buildQuad(rotation: Int): FloatBuffer {
      val out = FloatArray(16)
      val corners = arrayOf(floatArrayOf(-1f, -1f), floatArrayOf(1f, -1f), floatArrayOf(-1f, 1f), floatArrayOf(1f, 1f))
      for ((i, c) in corners.withIndex()) {
        val dx = (c[0] + 1f) / 2f
        val dy = (c[1] + 1f) / 2f
        val fx: Float
        val fy: Float
        when (rotation) {
          90 -> {
            fx = dy
            fy = 1f - dx
          }
          180 -> {
            fx = 1f - dx
            fy = 1f - dy
          }
          270 -> {
            fx = 1f - dy
            fy = dx
          }
          else -> {
            fx = dx
            fy = dy
          }
        }
        out[i * 4] = c[0]
        out[i * 4 + 1] = c[1]
        out[i * 4 + 2] = fx
        out[i * 4 + 3] = 1f - fy
      }
      return ByteBuffer.allocateDirect(out.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply {
        put(out)
        position(0)
      }
    }

    private fun buildProgram(): Int {
      val vs = """
        attribute vec4 aPos;
        attribute vec4 aTex;
        uniform mat4 uST;
        varying vec2 vTex;
        void main() {
          gl_Position = vec4(aPos.xy, 0.0, 1.0);
          vTex = (uST * vec4(aTex.xy, 0.0, 1.0)).xy;
        }
      """.trimIndent()
      val fs = """
        #extension GL_OES_EGL_image_external : require
        precision mediump float;
        varying vec2 vTex;
        uniform samplerExternalOES sTex;
        void main() {
          gl_FragColor = vec4(texture2D(sTex, vTex).rgb, 1.0);
        }
      """.trimIndent()
      val p = GLES20.glCreateProgram()
      GLES20.glAttachShader(p, shader(GLES20.GL_VERTEX_SHADER, vs))
      GLES20.glAttachShader(p, shader(GLES20.GL_FRAGMENT_SHADER, fs))
      GLES20.glLinkProgram(p)
      val ok = IntArray(1)
      GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0)
      if (ok[0] == 0) throw IllegalStateException("link: " + GLES20.glGetProgramInfoLog(p))
      return p
    }

    private fun shader(type: Int, src: String): Int {
      val s = GLES20.glCreateShader(type)
      GLES20.glShaderSource(s, src)
      GLES20.glCompileShader(s)
      val ok = IntArray(1)
      GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0)
      if (ok[0] == 0) throw IllegalStateException("shader: " + GLES20.glGetShaderInfoLog(s))
      return s
    }

    /** Chờ khung mới (tối đa 2,5 giây), vẽ và đọc ra Bitmap dùng chung. null khi không có khung. */
    fun capture(): Bitmap? {
      synchronized(frameLock) {
        val until = System.currentTimeMillis() + 2500
        while (!frameReady) {
          val left = until - System.currentTimeMillis()
          if (left <= 0) return null
          frameLock.wait(left)
        }
        frameReady = false
      }
      texture.updateTexImage()
      texture.getTransformMatrix(st)
      GLES20.glViewport(0, 0, w, h)
      GLES20.glUseProgram(program)
      val aPos = GLES20.glGetAttribLocation(program, "aPos")
      val aTex = GLES20.glGetAttribLocation(program, "aTex")
      quad.position(0)
      GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 16, quad)
      GLES20.glEnableVertexAttribArray(aPos)
      quad.position(2)
      GLES20.glVertexAttribPointer(aTex, 2, GLES20.GL_FLOAT, false, 16, quad)
      GLES20.glEnableVertexAttribArray(aTex)
      GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(program, "uST"), 1, false, st, 0)
      GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
      GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texId)
      GLES20.glUniform1i(GLES20.glGetUniformLocation(program, "sTex"), 0)
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
      pixels.rewind()
      GLES20.glReadPixels(0, 0, w, h, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, pixels)
      pixels.rewind()
      bitmap.copyPixelsFromBuffer(pixels)
      return bitmap
    }

    fun release() {
      try {
        surface.release()
        texture.release()
        GLES20.glDeleteProgram(program)
        GLES20.glDeleteTextures(1, intArrayOf(texId), 0)
        EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
        EGL14.eglDestroySurface(display, eglSurface)
        EGL14.eglDestroyContext(display, eglContext)
        EGL14.eglReleaseThread()
        // Không gọi eglTerminate: màn hình EGL mặc định dùng chung cả app (bộ máy xem trước cũng dùng).
      } catch (_: Throwable) {
        // dọn dẹp là việc phụ
      }
      thread.quitSafely()
      bitmap.recycle()
    }
  }

  // -------------------------------------------------------------------------------------------
  // Cách dự phòng: MediaMetadataRetriever từng khung

  private fun readRetriever(startUs: Long, endUs: Long, stepUs: Long, onFrame: (Long, Bitmap) -> Boolean) {
    val r = MediaMetadataRetriever()
    try {
      r.setDataSource(context, uri)
      val (w, h) = scaled()
      var t = startUs
      while (t < endUs) {
        val frame: Bitmap? = if (Build.VERSION.SDK_INT >= 27) {
          // Khung đã xoay theo metadata, cỡ gần với cỡ cần.
          r.getScaledFrameAtTime(t, MediaMetadataRetriever.OPTION_CLOSEST, w, h)
        } else {
          r.getFrameAtTime(t, MediaMetadataRetriever.OPTION_CLOSEST)?.let { raw -> rotateScale(raw, w, h) }
        }
        if (frame != null) {
          val fit = if (frame.width == w && frame.height == h) frame else Bitmap.createScaledBitmap(frame, w, h, true)
          if (fit !== frame) frame.recycle()
          val argb = if (fit.config == Bitmap.Config.ARGB_8888) fit else fit.copy(Bitmap.Config.ARGB_8888, false).also { fit.recycle() }
          val go = onFrame(t, argb)
          argb.recycle()
          if (!go) return
        }
        t += stepUs
      }
    } catch (t: AiFailure) {
      throw t
    } catch (t: OutOfMemoryError) {
      throw t
    } catch (t: Throwable) {
      throw AiFailure("BAD_VIDEO", "Không đọc được khung hình của video", t)
    } finally {
      try {
        r.release()
      } catch (_: Throwable) {
        // không sao
      }
    }
  }

  /** Android 8.0 trở xuống: getFrameAtTime trả khung chưa xoay theo metadata trên một số máy; xoay rồi thu nhỏ. */
  private fun rotateScale(raw: Bitmap, w: Int, h: Int): Bitmap {
    val m = Matrix()
    val rotated = raw.width > raw.height != displayWidth > displayHeight
    if (rotated && rotation != 0) m.postRotate(rotation.toFloat())
    val out = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true)
    if (out !== raw) raw.recycle()
    val fit = Bitmap.createScaledBitmap(out, w, h, true)
    if (fit !== out) out.recycle()
    return fit
  }
}
