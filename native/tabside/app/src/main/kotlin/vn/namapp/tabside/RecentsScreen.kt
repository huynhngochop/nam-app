package vn.namapp.tabside

import java.util.Locale

/**
 * Dò các phần tử trên màn hình Gần đây. Mỗi hãng vẽ màn này một kiểu, nên dựa vào dấu hiệu chung
 * (tên app, mã phần tử, thao tác "đóng") thay vì viết riêng cho từng hãng.
 */
object RecentsScreen {
    const val ACTION_DISMISS = 0x100000
    const val ACTION_SCROLL_FORWARD = 0x1000
    const val ACTION_SCROLL_BACKWARD = 0x2000

    // Không dùng "recent_": trùng với nút recent_apps trên thanh điều hướng.
    private val markers = listOf("overview_panel", "recents", "task_view", "snapshot", "clear_all", "clearall")
    private val clearIds = listOf("clear_all", "clearall", "clear_button", "clearbutton", "close_all", "btn_clear", "clearanimview", "dismiss_all")
    private val clearWords = listOf(
        "close all", "clear all", "đóng tất cả", "xóa tất cả", "xoá tất cả", "cerrar todo", "borrar todo", "fechar tudo",
        "limpar tudo", "tutup semua", "hapus semua", "सभी बंद करें", "सभी हटाएं", "إغلاق الكل", "محو الكل", "tout fermer",
        "tout effacer", "alle schließen", "alle löschen", "すべて閉じる", "すべてクリア", "모두 닫기", "全部关闭", "全部清除",
    )
    private val closeWords = listOf(
        "close", "dismiss", "đóng", "loại bỏ", "cerrar", "descartar", "fechar", "dispensar", "tutup", "बंद", "खारिज",
        "إغلاق", "رفض", "fermer", "ignorer", "schließen", "閉じる", "닫기", "关闭", "關閉",
    )

    private fun norm(s: String) = s.trim().lowercase(Locale.ROOT)

    /** "Bản đồ" khớp "Bản đồ" và "Bản đồ, đã khoá", nhưng không khớp "Bản đồ sao". */
    fun matches(value: String, label: String): Boolean {
        val v = norm(value)
        val l = norm(label)
        if (l.isEmpty() || !v.startsWith(l)) return false
        if (v.length == l.length) return true
        val next = v[l.length]
        return !next.isLetterOrDigit() && !next.isWhitespace() && v.length <= l.length + 60
    }

    /**
     * Khung chứa danh sách Gần đây, null nếu màn này không hiện. Trên nhiều máy, Gần đây nằm chung cửa sổ với màn hình chính,
     * nên phải giới hạn trong khung để không đụng vào biểu tượng app ở ngoài.
     */
    fun scope(root: UiNode): UiNode? {
        val marked = root.all().filter { n -> n.visible && n.id.isNotEmpty() && norm(n.id).let { id -> markers.any(id::contains) } }.toList()
        if (marked.isEmpty()) return null
        return marked.filter { it.area >= root.area / 2 }.maxByOrNull { it.area } ?: root
    }

    enum class Cards { NONE, READABLE, UNREADABLE }

    /** Có thẻ app nào không, và có đọc được tên trên thẻ không. Không đọc được thì không được phép kết luận app đã đóng. */
    fun cards(root: UiNode): Cards {
        val min = root.area * 6 / 100
        val cards = root.all().filter { it !== root && it.visible && it.area >= min && (closeAction(it) != null || it.clickable) }.toList()
        return when {
            cards.isEmpty() -> Cards.NONE
            cards.any { c -> c.all().any { it.text.isNotBlank() || it.desc.isNotBlank() } } -> Cards.READABLE
            else -> Cards.UNREADABLE
        }
    }

    /** Thẻ của app: phần tử nhỏ nhất vừa chứa tên app vừa đóng được; không có thì khối lớn gần nhất. */
    fun card(root: UiNode, labels: List<String>): UiNode? {
        fun up(n: UiNode) = n.upward().takeWhile { it !== root }
        val named = root.all().filter { n -> labels.any { matches(n.desc, it) || matches(n.text, it) } }.toList()
        named.firstNotNullOfOrNull { n -> up(n).take(6).firstOrNull { closeAction(it) != null } }?.let { return it }
        val minHeight = root.height * 3 / 10
        return named
            .mapNotNull { n -> up(n).firstOrNull { it.height >= minHeight && it.width >= root.width / 4 } }
            .filter { it.area < root.area * 85 / 100 }
            .maxByOrNull { it.area }
            ?: named.firstOrNull { it.area > 0 }
    }

    /** Thao tác đóng có sẵn trên phần tử, null nếu chỉ vuốt được. */
    fun closeAction(n: UiNode): Int? {
        if (ACTION_DISMISS in n.actions) return ACTION_DISMISS
        return n.actions.entries.firstOrNull { (_, label) ->
            val l = norm(label)
            l.isNotEmpty() && closeWords.any { l == it || l.startsWith("$it ") } && clearWords.none(l::startsWith)
        }?.key
    }

    fun clearAll(root: UiNode): UiNode? {
        val hits = root.all().filter { n ->
            val id = norm(n.id).substringAfter("id/")
            clearIds.any(id::contains) || clearWords.any { it == norm(n.text) || it == norm(n.desc) }
        }
        return hits.firstNotNullOfOrNull { n -> n.upward().take(3).firstOrNull { it.clickable } }
    }

    fun scroller(root: UiNode, action: Int): UiNode? = root.all().filter { action in it.actions }.maxByOrNull { it.area }

    /** Mô tả gọn cây phần tử, đưa vào báo cáo khi không đóng được để chỉnh cho đúng máy đó. */
    fun describe(root: UiNode, maxLines: Int = 90): String {
        val out = ArrayList<String>()
        fun walk(n: UiNode, depth: Int) {
            if (out.size >= maxLines) return
            val worth = n.id.isNotEmpty() || n.text.isNotEmpty() || n.desc.isNotEmpty() || n.clickable || closeAction(n) != null
            if (worth) {
                val names = n.actions.values.filter { it.isNotEmpty() }
                out += "  ".repeat(minOf(depth, 8)) + listOfNotNull(
                    n.id.substringAfter("id/").ifEmpty { "-" },
                    n.text.take(24).ifEmpty { null }?.let { "\"$it\"" },
                    n.desc.take(24).ifEmpty { null }?.let { "[$it]" },
                    "${n.left},${n.top},${n.right},${n.bottom}",
                    if (n.visible) null else "ẩn",
                    if (ACTION_DISMISS in n.actions) "dismiss" else null,
                    names.ifEmpty { null }?.joinToString("/", "{", "}"),
                ).joinToString(" ")
            }
            for (c in n.children) walk(c, depth + 1)
        }
        walk(root, 0)
        return out.joinToString("\n")
    }
}
