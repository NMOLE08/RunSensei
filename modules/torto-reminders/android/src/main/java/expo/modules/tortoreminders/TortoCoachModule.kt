package expo.modules.tortoreminders

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TortoCoachModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TortoCoach")

    View(CoachWebView::class) {
      Events("onCoachMessage")
      Prop("coach") { view: CoachWebView, coach: String -> view.setCoach(coach) }
      AsyncFunction("deliver") { view: CoachWebView, message: String -> view.deliver(message) }
      AsyncFunction("microphoneResult") { view: CoachWebView, approved: Boolean -> view.microphoneResult(approved) }
      OnViewDestroys { view: CoachWebView -> view.dispose() }
    }
  }
}
