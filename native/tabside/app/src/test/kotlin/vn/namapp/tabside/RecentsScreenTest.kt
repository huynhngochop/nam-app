package vn.namapp.tabside

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class RecentsScreenTest {
    private fun root(vararg c: UiNode) = UiNode(id = "x:id/overview_panel", right = 1000, bottom = 2000, children = c.toList())

    @Test
    fun `khop ten app dung ranh gioi`() {
        assertTrue(RecentsScreen.matches("Bản đồ", "bản đồ"))
        assertTrue(RecentsScreen.matches("Maps, Unlocked", "Maps"))
        assertFalse(RecentsScreen.matches("Maps Go", "Maps"))
        assertFalse(RecentsScreen.matches("Mapsy", "Maps"))
        assertFalse(RecentsScreen.matches("", "Maps"))
    }

    @Test
    fun `uu tien the co thao tac dong`() {
        val icon = UiNode(desc = "Maps", right = 80, bottom = 80)
        val task = UiNode(id = "x:id/task", right = 700, bottom = 1500, actions = mapOf(9 to "Close"), children = listOf(icon))
        val r = root(task)
        assertSame(task, RecentsScreen.card(r, listOf("Maps")))
        assertEquals(9, RecentsScreen.closeAction(task))
        assertNull(RecentsScreen.card(r, listOf("Clock")))
    }

    @Test
    fun `khong co thao tac thi lay khoi the de vuot`() {
        val title = UiNode(text = "Maps", left = 100, top = 200, right = 300, bottom = 260)
        val task = UiNode(left = 100, top = 200, right = 800, bottom = 1500, children = listOf(title))
        assertSame(task, RecentsScreen.card(root(task), listOf("Maps")))
        assertNull(RecentsScreen.closeAction(task))
    }

    @Test
    fun `khong nham dong tat ca voi dong mot app`() {
        assertNull(RecentsScreen.closeAction(UiNode(actions = mapOf(9 to "Close all"))))
        assertNull(RecentsScreen.closeAction(UiNode(actions = mapOf(9 to "Đóng tất cả"))))
        assertEquals(9, RecentsScreen.closeAction(UiNode(actions = mapOf(9 to "Đóng"))))
        assertEquals(RecentsScreen.ACTION_DISMISS, RecentsScreen.closeAction(UiNode(actions = mapOf(RecentsScreen.ACTION_DISMISS to ""))))
    }

    @Test
    fun `tim nut dong tat ca theo ma hoac theo chu`() {
        val byId = UiNode(id = "x:id/clear_all", clickable = true)
        assertSame(byId, RecentsScreen.clearAll(root(byId)))
        val label = UiNode(text = "Đóng tất cả")
        val button = UiNode(clickable = true, children = listOf(label))
        assertSame(button, RecentsScreen.clearAll(root(button)))
        assertNull(RecentsScreen.clearAll(root(UiNode(text = "Maps", clickable = true))))
    }

    @Test
    fun `nhan ra man hinh gan day`() {
        assertNotNull(RecentsScreen.scope(root()))
        assertNull(RecentsScreen.scope(UiNode(id = "x:id/workspace")))
        assertNull(RecentsScreen.scope(UiNode(id = "x:id/overview_panel", visible = false)))
    }

    @Test
    fun `nut recent_apps tren thanh dieu huong khong phai man hinh gan day`() {
        val bar = UiNode(id = "x:id/navigation_bar_frame", right = 1000, bottom = 120, children = listOf(UiNode(id = "x:id/recent_apps", desc = "Overview")))
        assertNull(RecentsScreen.scope(bar))
    }

    @Test
    fun `phan biet khong co the voi khong doc duoc the`() {
        fun card(desc: String) = UiNode(desc = desc, right = 700, bottom = 1500, clickable = true)
        assertEquals(RecentsScreen.Cards.NONE, RecentsScreen.cards(root(UiNode(text = "No recent items", right = 400, bottom = 60))))
        assertEquals(RecentsScreen.Cards.READABLE, RecentsScreen.cards(root(card("Maps"))))
        assertEquals(RecentsScreen.Cards.UNREADABLE, RecentsScreen.cards(root(card(""))))
    }

    @Test
    fun `khong nham bieu tuong o man hinh chinh voi the app`() {
        val panel = root(UiNode(desc = "Clock", right = 700, bottom = 1500, actions = mapOf(9 to "Close")))
        val icon = UiNode(text = "Chrome", desc = "Chrome", top = 1800, right = 200, bottom = 2000, clickable = true)
        val launcher = UiNode(right = 1000, bottom = 2000, children = listOf(panel, icon))
        assertSame(panel, RecentsScreen.scope(launcher))
        assertNull(RecentsScreen.card(RecentsScreen.scope(launcher)!!, listOf("Chrome")))
    }
}
