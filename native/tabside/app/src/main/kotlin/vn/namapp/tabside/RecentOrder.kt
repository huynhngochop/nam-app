package vn.namapp.tabside

/** Một lần app được đưa lên trước màn hình. */
data class Use(val pkg: String, val time: Long)

/** Sắp danh sách "mở gần đây". Thuần Kotlin để kiểm bằng test thường. */
object RecentOrder {
    /**
     * [uses] theo thứ tự thời gian tăng dần. App đã đóng ([closedAt]) chỉ hiện lại khi được mở sau lúc đóng.
     */
    fun order(uses: List<Use>, launchable: Set<String>, closedAt: Map<String, Long>, limit: Int): List<Use> {
        val last = HashMap<String, Long>()
        for (u in uses) if (u.pkg in launchable) last[u.pkg] = maxOf(u.time, last[u.pkg] ?: 0L)
        return last.entries
            .filter { (pkg, time) -> time > (closedAt[pkg] ?: 0L) }
            .map { Use(it.key, it.value) }
            .sortedByDescending { it.time }
            .take(limit)
    }

    /** App đang nằm ngay dưới sidebar, để quay về sau khi đóng app xong. */
    fun behind(uses: List<Use>, self: String): String? = uses.lastOrNull { it.pkg != self }?.pkg
}
