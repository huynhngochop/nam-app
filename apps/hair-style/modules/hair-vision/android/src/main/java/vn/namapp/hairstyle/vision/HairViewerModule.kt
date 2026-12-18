package vn.namapp.hairstyle.vision

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Khung xem tóc 3D (Viewer3DView). Tách module riêng vì mỗi module Expo chỉ khai báo một loại view. */
class HairViewerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HairViewer")

    View(Viewer3DView::class) {
      Events("onLoad", "onLoadError")
      Prop("hair") { view: Viewer3DView, hair: Map<String, Any?>? ->
        view.setHair(hair?.get("mesh") as? String, hair?.get("texture") as? String)
      }
      Prop("color") { view: Viewer3DView, hex: String? -> view.setColor(hex) }
      Prop("strength") { view: Viewer3DView, s: Double -> view.setStrength(s.toFloat().coerceIn(0f, 1f)) }
      Prop("background") { view: Viewer3DView, hex: String? -> view.setBackground(hex) }
      Prop("autoRotate") { view: Viewer3DView, on: Boolean -> view.setAutoRotate(on) }
      OnViewDestroys { view: Viewer3DView -> view.release() }
    }
  }
}
