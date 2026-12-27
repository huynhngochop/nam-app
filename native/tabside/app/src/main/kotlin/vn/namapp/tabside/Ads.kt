package vn.namapp.tabside

import android.app.Activity
import android.content.Context
import android.content.MutableContextWrapper
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import java.util.concurrent.Executors

/**
 * Quảng cáo Google. Chỉ khởi động sau khi màn hình đã hiện và sau khi có đồng ý ở nơi luật yêu cầu.
 * Mỗi chỗ giữ một banner và dùng lại giữa các lần mở sidebar, để mở nhanh và không gọi quảng cáo mới liên tục.
 */
object Ads {
    enum class Place { SIDEBAR, SCREEN }

    private class Slot(val view: AdView, val wrapper: MutableContextWrapper, val size: AdSize) {
        var loaded = false
        var asked = 0L
        var box: FrameLayout? = null
    }

    private const val KEEP_MS = 60_000L

    private val main = Handler(Looper.getMainLooper())
    private val slots = HashMap<Place, Slot>()
    private val waiting = ArrayList<() -> Unit>()
    // Banner giữ khoảng 100 MB bộ nhớ, mà mũi tên thì chạy cả ngày: hết hạn dùng lại là bỏ.
    private val expire = Runnable { trim() }
    private var started = false
    private var ready = false

    /** Bản không có mã quảng cáo thì không hiện gì cả. */
    val on get() = BuildConfig.AD_SIDEBAR.isNotEmpty() && BuildConfig.AD_SCREEN.isNotEmpty()

    /** Hỏi đồng ý nếu cần. Chỉ gọi từ màn chính của Tabside, không bao giờ từ sidebar. */
    fun askConsent(activity: Activity, done: () -> Unit) {
        if (!on) return
        val info = UserMessagingPlatform.getConsentInformation(activity)
        info.requestConsentInfoUpdate(
            activity,
            ConsentRequestParameters.Builder().build(),
            {
                if (!activity.isFinishing && !activity.isDestroyed) {
                    UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { done() }
                }
            },
            { done() },
        )
    }

    /** Luật nơi người dùng ở có bắt buộc cho đổi lựa chọn quảng cáo hay không. */
    fun hasChoices(context: Context): Boolean = on &&
        UserMessagingPlatform.getConsentInformation(context).privacyOptionsRequirementStatus ==
        ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED

    fun showChoices(activity: Activity) = UserMessagingPlatform.showPrivacyOptionsForm(activity) { }

    private fun start(context: Context, then: () -> Unit) {
        if (ready) {
            then()
            return
        }
        waiting += then
        if (started) return
        started = true
        val app = context.applicationContext
        val worker = Executors.newSingleThreadExecutor()
        worker.execute {
            MobileAds.setRequestConfiguration(
                RequestConfiguration.Builder().setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G).build(),
            )
            MobileAds.initialize(app) {
                main.post {
                    ready = true
                    waiting.forEach { it() }
                    waiting.clear()
                }
            }
            worker.shutdown()
        }
    }

    /**
     * Gắn banner vào [box]. Khung giữ sẵn chiều cao nên nội dung không nhảy khi quảng cáo tới;
     * không có quảng cáo thì khung biến mất.
     */
    fun attach(activity: Activity, box: FrameLayout, place: Place, ui: Ui, width: Int) {
        if (!on || !UserMessagingPlatform.getConsentInformation(activity).canRequestAds()) return
        val size = when (place) {
            Place.SIDEBAR -> if (activity.resources.configuration.screenHeightDp >= 700) AdSize.LARGE_BANNER else AdSize.BANNER
            Place.SCREEN -> AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity, width)
        }
        val holder = FrameLayout(activity)
        box.removeAllViews()
        with(ui) {
            box.addView(
                column {
                    divider()
                    put(text(R.string.ad_label, 11, look.muted, bold = true), start = 16, top = 8, bottom = 4)
                    put(holder, h = size.height, bottom = 8)
                },
            )
        }
        box.visibility = View.VISIBLE
        start(activity) {
            if (!activity.isDestroyed && box.isAttachedToWindow) bind(activity, box, holder, place, size)
        }
    }

    private fun bind(activity: Activity, box: FrameLayout, holder: FrameLayout, place: Place, size: AdSize) {
        slots[place]?.takeIf { it.size != size }?.let { drop(place) }
        val slot = slots.getOrPut(place) {
            val wrapper = MutableContextWrapper(activity)
            val view = AdView(wrapper)
            view.adUnitId = if (place == Place.SIDEBAR) BuildConfig.AD_SIDEBAR else BuildConfig.AD_SCREEN
            view.setAdSize(size)
            Slot(view, wrapper, size).also { listen(it) }
        }
        slot.wrapper.baseContext = activity
        (slot.view.parent as? ViewGroup)?.removeView(slot.view)
        holder.addView(slot.view, FrameLayout.LayoutParams(WRAP, WRAP, Gravity.CENTER))
        slot.box = box
        slot.view.resume()
        val now = SystemClock.elapsedRealtime()
        if (!slot.loaded || now - slot.asked > KEEP_MS) {
            slot.asked = now
            slot.view.loadAd(AdRequest.Builder().build())
        }
    }

    private fun listen(slot: Slot) {
        slot.view.adListener = object : AdListener() {
            override fun onAdLoaded() {
                slot.loaded = true
            }

            override fun onAdFailedToLoad(error: LoadAdError) {
                Report.note("Quảng cáo: ${error.code} ${error.message}")
                if (slot.loaded) return
                slot.box?.apply {
                    removeAllViews()
                    visibility = View.GONE
                }
            }
        }
    }

    /** Gỡ banner khỏi màn hình sắp đóng nhưng giữ lại để dùng lần sau. */
    fun detach(activity: Activity, place: Place) {
        val slot = slots[place] ?: return
        if (slot.wrapper.baseContext !== activity) return
        slot.view.pause()
        (slot.view.parent as? ViewGroup)?.removeView(slot.view)
        slot.box = null
        slot.wrapper.baseContext = activity.applicationContext
        main.removeCallbacks(expire)
        main.postDelayed(expire, KEEP_MS + 15_000)
    }

    /** Máy thiếu bộ nhớ: bỏ các banner không hiện. */
    fun trim() {
        for (place in slots.filterValues { it.box == null }.keys.toList()) drop(place)
    }

    private fun drop(place: Place) {
        val slot = slots.remove(place) ?: return
        (slot.view.parent as? ViewGroup)?.removeView(slot.view)
        slot.view.destroy()
    }
}
