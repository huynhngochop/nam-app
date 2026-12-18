package vn.namapp.hairstyle.vision

import android.opengl.GLES30
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.GZIPInputStream

/**
 * Mesh nén dạng H3D (do tools/hair-assets/mesh3d.py ghi): vị trí u16 lượng tử trong hộp bao, pháp tuyến i8, UV u16,
 * chỉ số u16/u32, chia phần theo loại (da, mắt, tóc). Khi đọc, xếp lại thành một đỉnh 16 byte căn hàng
 * (vị trí 8, pháp tuyến 4, UV 4) để GPU nào cũng đọc nhanh; không giải nén ra float.
 */
class Mesh3D private constructor(
  val indexCount: Int,
  private val idx32: Boolean,
  val hasUv: Boolean,
  /** Giải lượng tử vị trí: p = lo + ext × q. */
  val lo: FloatArray,
  val ext: FloatArray,
  val parts: List<Part>,
  private var verts: ByteBuffer?,
  private var indices: ByteBuffer?,
) {
  data class Part(val kind: Int, val start: Int, val count: Int)

  private var vbo = 0
  private var ibo = 0

  /** Ngữ cảnh GL bị tạo lại (app quay về từ nền): bộ đệm cũ đã mất, lần vẽ sau tải lại từ bản trong RAM. */
  fun lost() {
    vbo = 0
    ibo = 0
  }

  /** Tải lên GPU. Giữ bản trong RAM (vài trăm KB) để tải lại khi ngữ cảnh GL mất. Gọi trên luồng GL. */
  fun upload() {
    if (vbo != 0) return
    val v = verts ?: return
    val i = indices ?: return
    val ids = IntArray(2)
    GLES30.glGenBuffers(2, ids, 0)
    vbo = ids[0]
    ibo = ids[1]
    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo)
    GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, v.capacity(), v, GLES30.GL_STATIC_DRAW)
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, ibo)
    GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, i.capacity(), i, GLES30.GL_STATIC_DRAW)
  }

  /** Gắn thuộc tính đỉnh: 0 vị trí, 1 pháp tuyến, 2 UV. */
  fun bind() {
    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo)
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, ibo)
    GLES30.glEnableVertexAttribArray(0)
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_UNSIGNED_SHORT, true, STRIDE, 0)
    GLES30.glEnableVertexAttribArray(1)
    GLES30.glVertexAttribPointer(1, 3, GLES30.GL_BYTE, true, STRIDE, 8)
    GLES30.glEnableVertexAttribArray(2)
    GLES30.glVertexAttribPointer(2, 2, GLES30.GL_UNSIGNED_SHORT, true, STRIDE, 12)
  }

  fun draw(part: Part) {
    val type = if (idx32) GLES30.GL_UNSIGNED_INT else GLES30.GL_UNSIGNED_SHORT
    GLES30.glDrawElements(GLES30.GL_TRIANGLES, part.count, type, part.start * (if (idx32) 4 else 2))
  }

  fun release() {
    if (vbo != 0) GLES30.glDeleteBuffers(2, intArrayOf(vbo, ibo), 0)
    vbo = 0
    ibo = 0
  }

  companion object {
    const val KIND_SKIN = 0
    const val KIND_EYE = 1
    const val KIND_HAIR = 2
    private const val STRIDE = 16

    fun read(input: InputStream): Mesh3D {
      val raw = GZIPInputStream(input).use { it.readBytes() }
      require(raw.size > 37 && String(raw, 0, 4, Charsets.US_ASCII) == "H3D1") { "Không phải file H3D" }
      val b = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN)
      b.position(4)
      val nv = b.int
      val ni = b.int
      val flags = b.get().toInt()
      val lo = FloatArray(3) { b.float }
      val ext = FloatArray(3) { b.float }
      val hasUv = flags and 1 != 0
      val idx32 = flags and 2 != 0
      val offPos = b.position()
      val offNrm = offPos + nv * 6
      val offUv = offNrm + nv * 3
      b.position(offUv + if (hasUv) nv * 4 else 0)
      val parts = List(b.get().toInt() and 0xff) { Part(b.get().toInt() and 0xff, b.int, b.int) }
      val offIdx = b.position()
      val idxBytes = ni * (if (idx32) 4 else 2)
      require(offIdx + idxBytes <= raw.size) { "File H3D bị cụt" }

      val v = ByteBuffer.allocateDirect(nv * STRIDE).order(ByteOrder.nativeOrder())
      for (k in 0 until nv) {
        val p = offPos + k * 6
        v.putShort(b.getShort(p)).putShort(b.getShort(p + 2)).putShort(b.getShort(p + 4)).putShort(0)
        val n = offNrm + k * 3
        v.put(raw[n]).put(raw[n + 1]).put(raw[n + 2]).put(0)
        if (hasUv) {
          val u = offUv + k * 4
          v.putShort(b.getShort(u)).putShort(b.getShort(u + 2))
        } else {
          v.putInt(0)
        }
      }
      v.position(0)
      val i = ByteBuffer.allocateDirect(idxBytes).order(ByteOrder.nativeOrder())
      if (idx32) {
        for (k in 0 until ni) i.putInt(b.getInt(offIdx + k * 4))
      } else {
        for (k in 0 until ni) i.putShort(b.getShort(offIdx + k * 2))
      }
      i.position(0)
      return Mesh3D(ni, idx32, hasUv, lo, ext, parts, v, i)
    }
  }
}
