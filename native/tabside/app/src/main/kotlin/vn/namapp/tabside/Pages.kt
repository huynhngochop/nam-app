package vn.namapp.tabside

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.text.format.DateUtils
import android.view.Gravity
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import vn.namapp.tabside.MainActivity.Page

/** Nội dung của từng trang trong cửa sổ chính. Mỗi lần gọi dựng một trang mới từ cài đặt hiện tại. */
class Pages(private val host: MainActivity) {
    private val ui = host.ui
    private val look = ui.look
    private val prefs = host.prefs

    fun build(page: Page): View = when (page) {
        Page.TRY -> tryIt()
        Page.PERMISSIONS -> permissions()
        Page.CLOSER -> closer()
        Page.HOME -> home()
        Page.ALIVE -> alive()
        Page.PINS -> AppPicker(host, page).view
        Page.KEPT -> AppPicker(host, page).view
        Page.MUTED -> AppPicker(host, page).view
        Page.HIDDEN -> AppPicker(host, page).view
        Page.LOOK -> style()
        Page.LANGUAGE -> language()
        Page.ABOUT -> about()
        Page.REPORT -> report()
        Page.STORE -> if (Report.on) store(host.intent.getIntExtra("shot", 1)) else home()
    }

    /** Chỉ có trong bản cài thử: ba cảnh để chụp ảnh cho Google Play, dùng app mẫu và không có quảng cáo. */
    private fun store(shot: Int): View {
        val look = when (shot) {
            2 -> Look(false, Tone.CORAL)
            3 -> Look(true, Tone.FOREST)
            else -> Look(false, Tone.COBALT)
        }
        return Demo(Ui(host, look), left = shot == 3, open = true, live = false, pins = shot != 2, dragging = shot == 2).view.apply {
            setBackgroundColor(look.bg)
        }
    }

    private fun str(res: Int) = host.getText(res)

    private fun scroll(build: LinearLayout.() -> Unit) = ScrollView(host).apply {
        isVerticalScrollBarEnabled = false
        isFillViewport = true
        addView(
            ui.column {
                ui.pad(this, 16, 8, 16, 24)
                build()
            },
        )
    }

    private fun LinearLayout.bar(title: Int) = with(ui) { put(topBar(host, title), start = -12) }

    // --- Lần đầu mở ----------------------------------------------------------------------------------------------

    /** Dùng thử với app mẫu trước khi xin bất kỳ quyền nào. */
    private fun tryIt() = ui.run {
        column {
            pad(this, 16, 12, 16, 16)
            put(heading(text(R.string.try_title, 28, bold = true)))
            put(text(R.string.try_text, 15, look.muted), top = 8)
            put(
                FrameLayout(host).apply {
                    background = fill(if (look.isDark) look.surface2 else look.ink, 34)
                    pad(this, 8, 8)
                    addView(
                        ScaledBox(host, 390).apply {
                            background = fill(look.bg, 26)
                            clipToOutline = true
                            addView(Demo(ui, prefs.left).view)
                        },
                    )
                },
                w = 268, h = 0, weight = 1f, top = 16, bottom = 16, gravity = Gravity.CENTER_HORIZONTAL,
            )
            put(button(R.string.try_button) { host.go(Page.PERMISSIONS) }.apply { id = R.id.next }, h = 52)
        }
    }

    private fun permissions() = scroll {
        with(ui) {
            val overlay = host.canOverlay
            val usage = host.canList
            val closer = host.canClose
            if (prefs.onboarded) bar(R.string.permissions) else put(heading(text(R.string.perm_title, 28, bold = true)), top = 8)
            put(text(R.string.perm_text, 15, look.muted), top = 8, bottom = 16)
            put(
                card {
                    step(R.drawable.ic_side, R.string.perm_overlay, R.string.perm_overlay_text, overlay, !overlay) { host.askOverlay() }
                    divider()
                    step(R.drawable.ic_clock, R.string.perm_usage, R.string.perm_usage_text, usage, overlay && !usage) { host.askUsage() }
                    divider()
                    step(R.drawable.ic_close, R.string.perm_closer, R.string.perm_closer_text, closer, overlay && usage && !closer, true) { host.go(Page.CLOSER) }
                },
            )
            if (host.needsUnlock) {
                put(
                    column {
                        background = fill(look.warnTint, 14)
                        pad(this, 16, 12)
                        put(text(R.string.restricted_hint, 13))
                        put(button(R.string.app_info, false, 14) { host.appInfo() }, WRAP, 44, top = 8)
                    },
                    top = 12,
                )
            }
            put(View(host), h = 0, weight = 1f)
            put(
                row {
                    put(icon(R.drawable.ic_lock, look.muted, 18), 18, 18)
                    put(text(R.string.perm_private, 13, look.muted), w = 0, weight = 1f, start = 8)
                },
                top = 16, bottom = 12,
            )
            if (!prefs.onboarded) {
                val done = overlay && usage
                val label = if (!overlay) R.string.allow_overlay else if (!usage) R.string.allow_usage else R.string.start
                put(
                    button(label) {
                        if (!overlay) {
                            host.askOverlay()
                        } else if (!usage) {
                            host.askUsage()
                        } else {
                            prefs.onboarded = true
                            host.reset(Page.HOME)
                            host.setArrow(true)
                            host.render()
                        }
                    }.apply { id = R.id.next },
                    h = 52,
                )
                if (done && !closer) put(button(R.string.perm_closer_do, false) { host.go(Page.CLOSER) }, h = 52, top = 8)
            }
        }
    }

    private fun LinearLayout.step(icon: Int, name: Int, info: Int, on: Boolean, next: Boolean, optional: Boolean = false, action: () -> Unit) = with(ui) {
        put(
            row {
                gravity = Gravity.TOP
                pad(this, 16, 14)
                background = touch(null)
                put(
                    FrameLayout(host).apply {
                        background = fill(if (on) look.okTint else look.tint, 12)
                        put(icon(icon, if (on) look.ok else look.accent), 22, 22, Gravity.CENTER)
                    },
                    40, 40,
                )
                put(
                    column {
                        put(text(name, 16, bold = true))
                        put(text(info, 13, look.muted))
                        val state = if (on) R.string.on_done else if (next) R.string.perm_next else if (optional) R.string.perm_optional else 0
                        if (state != 0) put(text(state, 13, if (on) look.ok else look.accent, bold = true), top = 4)
                    },
                    w = 0, weight = 1f, start = 12,
                )
                if (!on) {
                    isClickable = true
                    isFocusable = true
                    setOnClickListener { action() }
                }
            },
        )
    }

    /** Google Play yêu cầu giải thích riêng về Trợ năng và được đồng ý trước khi mở cài đặt. */
    private fun closer() = scroll {
        with(ui) {
            bar(R.string.perm_closer)
            put(heading(text(R.string.disclosure_title, 24, bold = true)), top = 8, bottom = 12)
            put(
                card {
                    block(R.string.d_does_t, R.string.d_does)
                    divider()
                    block(R.string.d_reads_t, R.string.d_reads)
                    divider()
                    block(R.string.d_without_t, R.string.d_without)
                    divider()
                    block(R.string.d_bank_t, R.string.d_bank)
                },
            )
            put(View(host), h = 16, weight = 1f)
            put(button(R.string.agree) { host.back(); host.askCloser() }.apply { id = R.id.next }, h = 52, top = 16)
            put(button(R.string.not_now, false) { host.back() }, h = 52, top = 8)
        }
    }

    private fun LinearLayout.block(title: Int, info: Int) = with(ui) {
        put(
            column {
                pad(this, 16, 12)
                put(text(title, 15, bold = true))
                put(text(info, 15, look.muted), top = 2)
            },
        )
    }

    // --- Trang chính ---------------------------------------------------------------------------------------------

    private fun home() = scroll {
        with(ui) {
            val on = prefs.enabled && host.canOverlay
            put(
                row {
                    put(heading(text("Tabside", 28, bold = true)), w = 0, weight = 1f)
                    val state = text(if (on) R.string.on else R.string.off, 15, look.muted, bold = true)
                    put(state, WRAP, end = 8)
                    put(
                        switch(on, str(R.string.show_arrow)) {
                            host.setArrow(it)
                            state.setText(if (it) R.string.on else R.string.off)
                        }.apply { id = R.id.enabled },
                        WRAP, 48,
                    )
                },
                h = 56,
            )
            if (!host.canOverlay || !host.canList || !host.canClose) {
                put(
                    card { put(link(R.drawable.ic_shield, str(R.string.permissions), str(missing()), warn = true) { host.go(Page.PERMISSIONS) }) },
                    top = 8,
                )
            }
            put(place(), top = 12)
            put(
                card {
                    val fine = KeepAlive.unrestricted(host)
                    put(link(R.drawable.ic_shield, str(R.string.alive_title), str(if (fine) R.string.alive_ok else R.string.alive_todo), !fine) { host.go(Page.ALIVE) }.apply { id = R.id.alive })
                    divider(52)
                    put(link(R.drawable.ic_pin, str(R.string.pins_title), names(prefs.pins)) { host.go(Page.PINS) }.apply { id = R.id.pins })
                    divider(52)
                    put(link(R.drawable.ic_lock, str(R.string.kept_title), names(prefs.kept)) { host.go(Page.KEPT) }.apply { id = R.id.kept })
                    divider(52)
                    put(link(R.drawable.ic_mute, str(R.string.mute_title), names(prefs.muted)) { host.go(Page.MUTED) }.apply { id = R.id.muted })
                    if (prefs.hidden.isNotEmpty()) {
                        divider(52)
                        put(link(R.drawable.ic_mute, str(R.string.hidden_title), names(prefs.hidden)) { host.go(Page.HIDDEN) })
                    }
                    divider(52)
                    val style = listOf(prefs.tone.label, prefs.shape.label, prefs.night.label).joinToString(host.getString(R.string.list_comma)) { host.getString(it) }
                    put(link(R.drawable.ic_look, str(R.string.look_title), style) { host.go(Page.LOOK) }.apply { id = R.id.look })
                    divider(52)
                    val lang = Lang.current(host)
                    put(link(R.drawable.ic_globe, str(R.string.lang_title), Lang.all.firstOrNull { it.first == lang }?.second ?: str(R.string.lang_auto)) { host.go(Page.LANGUAGE) }.apply { id = R.id.language })
                    divider(52)
                    put(link(R.drawable.ic_info, str(R.string.about_title), BuildConfig.VERSION_NAME) { host.go(Page.ABOUT) }.apply { id = R.id.about })
                    if (Report.on) {
                        divider(52)
                        put(link(R.drawable.ic_info, str(R.string.report), null) { host.go(Page.REPORT) }.apply { id = R.id.report })
                    }
                },
                top = 12,
            )
        }
    }

    private fun missing() = if (!host.canOverlay) R.string.allow_overlay else if (!host.canList) R.string.allow_usage else R.string.perm_closer_text

    /** Tên các app đã chọn; app đã gỡ thì bỏ qua. */
    private fun names(ids: Collection<String>): CharSequence {
        val pm = host.packageManager
        val found = ids.take(4).mapNotNull { id ->
            try {
                pm.getApplicationInfo(id, 0).loadLabel(pm).toString()
            } catch (_: android.content.pm.PackageManager.NameNotFoundException) {
                null
            }
        }
        return if (found.isEmpty()) str(R.string.none) else found.joinToString(host.getString(R.string.list_comma))
    }

    /** Bên trái hoặc phải, độ cao và cỡ của mũi tên, kèm hình mẫu đổi theo ngay. */
    private fun place() = ui.run {
        card {
            orientation = LinearLayout.HORIZONTAL
            pad(this, 16, 16)
            val phone = FrameLayout(host).apply {
                background = fill(look.bg, 14, look.line)
                clipToOutline = true
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
            }
            fun draw() {
                phone.removeAllViews()
                val handle = HandleView(host, look, prefs.left, prefs.shape, prefs.scale * 0.5f)
                val p = FrameLayout.LayoutParams(WRAP, WRAP, Gravity.TOP or if (prefs.left) Gravity.LEFT else Gravity.RIGHT)
                p.topMargin = (prefs.y * (dp(PHONE_H) - handle.touchH)).toInt()
                handle.isClickable = false
                phone.addView(handle, p)
            }
            draw()
            put(phone, 88, PHONE_H, gravity = Gravity.CENTER_VERTICAL)
            put(
                column {
                    put(text(R.string.place, 15, bold = true))
                    put(
                        segments(listOf(true, false), prefs.left, { if (it) R.string.side_left else R.string.side_right }) {
                            prefs.left = it
                            HandleService.sync(host)
                            host.render()
                        },
                        top = 6,
                    )
                    put(text(R.string.height, 13, look.muted), top = 10)
                    put(slider(R.string.height, prefs.y) { prefs.y = it; draw() })
                    put(text(R.string.size, 13, look.muted), top = 6)
                    val span = Prefs.MAX_SCALE - Prefs.MIN_SCALE
                    put(slider(R.string.size, (prefs.scale - Prefs.MIN_SCALE) / span) { prefs.scale = Prefs.MIN_SCALE + it * span; draw() })
                },
                w = 0, weight = 1f, start = 16,
            )
        }
    }

    private fun slider(name: Int, value: Float, change: (Float) -> Unit) = SeekBar(host).apply {
        max = 100
        progress = (value * 100).toInt()
        contentDescription = str(name)
        progressTintList = android.content.res.ColorStateList.valueOf(look.accent)
        thumbTintList = android.content.res.ColorStateList.valueOf(look.accent)
        minimumHeight = ui.dp(32)
        setOnSeekBarChangeListener(
            object : SeekBar.OnSeekBarChangeListener {
                override fun onProgressChanged(s: SeekBar, p: Int, user: Boolean) {
                    if (user) change(p / 100f)
                }

                override fun onStartTrackingTouch(s: SeekBar) = Unit

                /** Mũi tên thật chỉ dời khi thả tay, để kéo thanh trượt không bị giật. */
                override fun onStopTrackingTouch(s: SeekBar) {
                    HandleService.sync(host)
                    host.render()
                }
            },
        )
    }

    // --- Giữ mũi tên luôn có mặt ---------------------------------------------------------------------------------

    private fun alive() = scroll {
        with(ui) {
            val free = KeepAlive.unrestricted(host)
            val running = HandleService.running
            val fine = free && running
            bar(R.string.alive_title)
            put(
                column {
                    background = fill(if (fine) look.okTint else look.warnTint, 14)
                    pad(this, 16, 14)
                    put(heading(text(if (fine) R.string.alive_ok else R.string.alive_todo, 20, bold = true)))
                    if (!fine) put(text(R.string.alive_todo_text, 15), top = 4)
                },
                top = 8,
            )
            put(
                card {
                    check(running, R.string.alive_running, if (running) host.getString(R.string.alive_since, clock(prefs.runSince)) else str(R.string.alive_off))
                    divider()
                    check(true, R.string.alive_boot, str(R.string.alive_boot_text))
                    divider()
                    check(free, R.string.alive_battery, str(if (free) R.string.on_done else R.string.alive_battery_text), R.string.open_battery) { host.batterySettings() }
                    if (KeepAlive.hasAutostart) {
                        divider()
                        check(null, R.string.alive_autostart, str(R.string.alive_autostart_text), R.string.app_info) { host.appInfo() }
                    }
                },
                top = 12,
            )
            if (prefs.killedAt > 0) put(text(host.getString(R.string.alive_killed, clock(prefs.killedAt)), 13, look.warn), top = 12)
            put(text(R.string.alive_note, 13, look.muted), top = 12)
        }
    }

    private fun clock(time: Long) = DateUtils.formatDateTime(host, time, DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_ABBREV_ALL)

    /** [ok] null là việc app không tự kiểm được. */
    private fun LinearLayout.check(ok: Boolean?, title: Int, info: CharSequence, action: Int = 0, run: () -> Unit = {}) = with(ui) {
        put(
            row {
                gravity = Gravity.TOP
                pad(this, 16, 14)
                put(
                    FrameLayout(host).apply {
                        background = fill(if (ok == true) look.okTint else look.warnTint, 16)
                        put(icon(if (ok == true) R.drawable.ic_check else R.drawable.ic_alert, if (ok == true) look.ok else look.warn, 18), 18, 18, Gravity.CENTER)
                    },
                    32, 32,
                )
                put(
                    column {
                        put(text(title, 16, bold = true))
                        put(text(info, 13, look.muted))
                        if (action != 0 && ok != true) put(button(action) { run() }, WRAP, 44, top = 8)
                    },
                    w = 0, weight = 1f, start = 12,
                )
            },
        )
    }

    // --- Giao diện -----------------------------------------------------------------------------------------------

    private fun style() = scroll {
        with(ui) {
            bar(R.string.look_title)
            put(
                row {
                    gravity = Gravity.CENTER_HORIZONTAL
                    background = fill(if (look.isDark) look.surface2 else 0xFFD6CFC3.toInt(), 22)
                    clipToOutline = true
                    pad(this, 0, 20, 0, 0)
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
                    for (open in listOf(false, true)) {
                        put(
                            ScaledBox(host, 390, frozen = true).apply {
                                background = fill(look.bg, 18)
                                clipToOutline = true
                                addView(Demo(ui, prefs.left, open, live = false).view)
                            },
                            148, 220, start = if (open) 16 else 0,
                        )
                    }
                },
                top = 8,
            )
            put(heading(text(R.string.color, 16, bold = true)), top = 16)
            put(
                row {
                    for (tone in Tone.entries) {
                        val on = tone == prefs.tone
                        put(
                            column {
                                gravity = Gravity.CENTER_HORIZONTAL
                                background = touch(null, 14)
                                pad(this, 0, 8)
                                put(
                                    FrameLayout(host).apply {
                                        val c = if (look.isDark) tone.dark else tone.light
                                        if (on) background = android.graphics.drawable.GradientDrawable().apply { cornerRadius = dp(22).toFloat(); setStroke(dp(3), c) }
                                        put(View(host).apply { background = fill(c, 17) }, 34, 34, Gravity.CENTER)
                                    },
                                    44, 44, gravity = Gravity.CENTER_HORIZONTAL,
                                )
                                put(text(tone.label, 12, if (on) look.accent else look.ink, bold = on, lines = 1).apply { textAlignment = View.TEXT_ALIGNMENT_CENTER }, top = 4)
                                radio(this, on) { prefs.tone = tone; host.restyle() }
                            },
                            w = 0, weight = 1f,
                        )
                    }
                },
                top = 4,
            )
            put(heading(text(R.string.handle_style, 16, bold = true)), top = 12)
            put(segments(Shape.entries, prefs.shape, { it.label }) { prefs.shape = it; host.restyle() }, top = 8)
            put(heading(text(R.string.night, 16, bold = true)), top = 16)
            put(segments(Night.entries, prefs.night, { it.label }) { prefs.night = it; host.restyle() }, top = 8)
        }
    }

    private fun radio(v: View, on: Boolean, pick: () -> Unit) {
        v.isClickable = true
        v.isFocusable = true
        v.isSelected = on
        v.accessibilityDelegate = object : View.AccessibilityDelegate() {
            override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
                super.onInitializeAccessibilityNodeInfo(host, info)
                info.className = "android.widget.RadioButton"
                info.isCheckable = true
                info.isChecked = on
            }
        }
        v.setOnClickListener { if (!on) pick() }
    }

    // --- Ngôn ngữ ------------------------------------------------------------------------------------------------

    private fun language() = scroll {
        with(ui) {
            val now = Lang.current(host)
            bar(R.string.lang_title)
            put(
                card {
                    val items = listOf("" to host.getString(R.string.lang_auto)) + Lang.all
                    items.forEachIndexed { i, (tag, name) ->
                        if (i > 0) divider(16)
                        put(
                            row {
                                background = touch(null)
                                minimumHeight = dp(52)
                                pad(this, 16, 6)
                                val on = tag == now
                                put(text(name, 16, if (on) look.accent else look.ink, bold = on), w = 0, weight = 1f)
                                if (on) put(icon(R.drawable.ic_check, look.accent), 22, 22)
                                radio(this, on) {
                                    Lang.choose(host, tag)
                                    HandleService.sync(host)
                                    // Từ Android 13 hệ thống tự dựng lại cửa sổ khi đổi ngôn ngữ.
                                    if (Build.VERSION.SDK_INT < 33) host.recreate()
                                }
                            },
                        )
                    }
                },
                top = 8,
            )
        }
    }

    // --- Giới thiệu và báo cáo -----------------------------------------------------------------------------------

    private fun about() = scroll {
        with(ui) {
            bar(R.string.about_title)
            put(text(R.string.about_text, 15), top = 8)
            put(
                card {
                    put(link(R.drawable.ic_lock, str(R.string.privacy_policy), null) { host.open(Intent(Intent.ACTION_VIEW, Uri.parse(PRIVACY))) })
                    if (Ads.hasChoices(host)) {
                        divider(52)
                        put(link(R.drawable.ic_look, str(R.string.ad_choices), null) { Ads.showChoices(host) })
                    }
                    divider(52)
                    put(link(R.drawable.ic_shield, str(R.string.permissions), str(R.string.perm_private)) { host.go(Page.PERMISSIONS) })
                },
                top = 16,
            )
            put(text("Tabside ${BuildConfig.VERSION_NAME}", 13, look.muted), top = 16)
        }
    }

    private fun report() = scroll {
        with(ui) {
            bar(R.string.report)
            put(text(R.string.report_text, 13, look.muted), top = 8)
            put(
                row {
                    put(button(R.string.share) { host.shareReport() }, w = 0, h = 48, weight = 1f, end = 8)
                    put(button(R.string.clear, false) { Report.clear(host); host.render() }, w = 0, h = 48, weight = 1f)
                },
                top = 12,
            )
            put(
                text(Report.read(host).ifEmpty { host.getString(R.string.report_empty) }, 12).apply {
                    typeface = android.graphics.Typeface.MONOSPACE
                    background = fill(look.surface, 14, look.line)
                    pad(this, 12, 12)
                    setTextIsSelectable(true)
                },
                top = 12,
            )
        }
    }

    companion object {
        private const val PHONE_H = 176
        const val PRIVACY = "https://huynhngochop.github.io/nam-app/tabside/"

        fun Ui.topBar(host: MainActivity, title: Int) = row {
            minimumHeight = dp(52)
            put(
                iconButton(R.drawable.ic_back, context.getText(R.string.back), look.ink) { host.back() }.apply {
                    scaleType = ImageView.ScaleType.CENTER
                },
                48, 48,
            )
            put(heading(text(title, 20, bold = true, lines = 1)), w = 0, weight = 1f)
        }
    }
}
