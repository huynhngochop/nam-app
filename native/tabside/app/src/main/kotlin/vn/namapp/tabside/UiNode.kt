package vn.namapp.tabside

/** Bản chụp một phần tử trên màn hình Gần đây. Tách khỏi Android để phần dò tìm kiểm được bằng test thường. */
class UiNode(
    val id: String = "",
    val text: String = "",
    val desc: String = "",
    val left: Int = 0,
    val top: Int = 0,
    val right: Int = 0,
    val bottom: Int = 0,
    val visible: Boolean = true,
    val clickable: Boolean = false,
    /** Mã thao tác và tên hiển thị của thao tác (nếu có). */
    val actions: Map<Int, String> = emptyMap(),
    val children: List<UiNode> = emptyList(),
    val source: Any? = null,
) {
    var parent: UiNode? = null
        private set

    init {
        for (c in children) c.parent = this
    }

    val width get() = right - left
    val height get() = bottom - top
    val area get() = maxOf(0, width).toLong() * maxOf(0, height)

    fun all(): Sequence<UiNode> = sequence {
        yield(this@UiNode)
        for (c in children) yieldAll(c.all())
    }

    fun upward(): Sequence<UiNode> = generateSequence(this) { it.parent }
}
