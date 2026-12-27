package vn.namapp.tabside

import android.app.LocaleManager
import android.content.Context
import android.content.res.Configuration
import android.content.res.Resources
import android.icu.text.RelativeDateTimeFormatter
import android.os.Build
import android.os.LocaleList
import java.util.Locale

/** Ngôn ngữ riêng của app. Từ Android 13 dùng cài đặt của hệ thống, máy cũ hơn thì tự áp vào từng màn. */
object Lang {
    /** Tên mỗi ngôn ngữ viết bằng chính ngôn ngữ đó. */
    val all = listOf(
        "en" to "English",
        "vi" to "Tiếng Việt",
        "es" to "Español",
        "pt-BR" to "Português (Brasil)",
        "id" to "Bahasa Indonesia",
        "hi" to "हिन्दी",
        "ar" to "العربية",
        "fr" to "Français",
        "de" to "Deutsch",
        "ja" to "日本語",
    )

    fun current(context: Context): String {
        if (Build.VERSION.SDK_INT < 33) return Prefs(context).lang
        val tags = context.getSystemService(LocaleManager::class.java).applicationLocales
        if (tags.isEmpty) return ""
        return all.firstOrNull { Locale.forLanguageTag(it.first).language == tags[0].language }?.first.orEmpty()
    }

    fun choose(context: Context, tag: String) {
        Prefs(context).lang = tag
        if (Build.VERSION.SDK_INT >= 33) {
            context.getSystemService(LocaleManager::class.java).applicationLocales =
                if (tag.isEmpty()) LocaleList.getEmptyLocaleList() else LocaleList.forLanguageTags(tag)
        }
    }

    fun wrap(base: Context): Context {
        if (Build.VERSION.SDK_INT >= 33) return base
        val tag = Prefs(base).lang
        if (tag.isEmpty()) return base
        val config = Configuration(base.resources.configuration)
        config.setLocale(Locale.forLanguageTag(tag))
        return base.createConfigurationContext(config)
    }

    /** Ngôn ngữ của máy: màn hình Gần đây ghi tên app theo ngôn ngữ này, không theo ngôn ngữ của Tabside. */
    fun system(context: Context): LocaleList = if (Build.VERSION.SDK_INT >= 33) {
        context.getSystemService(LocaleManager::class.java).systemLocales
    } else {
        Resources.getSystem().configuration.locales
    }

    fun locale(context: Context): Locale = context.resources.configuration.locales[0]

    /** "5 phút trước" theo ngôn ngữ của app. */
    fun ago(context: Context, time: Long, now: Long): CharSequence {
        val minutes = (now - time) / 60_000
        if (minutes < 1) return context.getText(R.string.just_now)
        val f = RelativeDateTimeFormatter.getInstance(locale(context))
        val last = RelativeDateTimeFormatter.Direction.LAST
        return if (minutes < 60) {
            f.format(minutes.toDouble(), last, RelativeDateTimeFormatter.RelativeUnit.MINUTES)
        } else {
            f.format((minutes / 60).toDouble(), last, RelativeDateTimeFormatter.RelativeUnit.HOURS)
        }
    }
}
