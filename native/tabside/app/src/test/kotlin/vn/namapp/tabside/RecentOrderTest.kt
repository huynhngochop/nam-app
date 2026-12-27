package vn.namapp.tabside

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RecentOrderTest {
    private val uses = listOf(Use("a", 1), Use("b", 2), Use("home", 3), Use("a", 4), Use("c", 5), Use("me", 6))
    private val apps = setOf("a", "b", "c")

    @Test
    fun `moi app mot dong, moi nhat len dau`() {
        assertEquals(listOf("c", "a", "b"), RecentOrder.order(uses, apps, emptyMap(), 10).map { it.pkg })
    }

    @Test
    fun `app da dong chi hien lai khi mo sau do`() {
        assertEquals(listOf("a", "b"), RecentOrder.order(uses, apps, mapOf("c" to 5L, "a" to 3L), 10).map { it.pkg })
    }

    @Test
    fun `gioi han so dong`() {
        assertEquals(1, RecentOrder.order(uses, apps, emptyMap(), 1).size)
    }

    @Test
    fun `app nam duoi sidebar`() {
        assertEquals("c", RecentOrder.behind(uses, "me"))
        assertNull(RecentOrder.behind(emptyList(), "me"))
    }

    @Test
    fun `keo du xa moi dong`() {
        assertFalse(SwipeRule.closesOnRelease(40f))
        assertTrue(SwipeRule.closesOnRelease(80f))
    }
}
