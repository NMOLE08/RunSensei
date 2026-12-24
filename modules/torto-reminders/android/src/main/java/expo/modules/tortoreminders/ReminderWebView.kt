package expo.modules.tortoreminders

import android.content.Context
import android.graphics.Color
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.io.ByteArrayInputStream

/** One local-only renderer shared by the lock-screen Activity and real overlay. */
internal object ReminderWebView {
  fun create(context: Context, overlay: Boolean, payload: () -> ReminderPayload?, action: (String) -> Unit): WebView {
    return WebView(context).apply {
      setBackgroundColor(if (overlay) Color.TRANSPARENT else Color.rgb(252, 250, 246))
      settings.javaScriptEnabled = true
      settings.domStorageEnabled = false
      settings.allowFileAccess = false
      settings.allowContentAccess = false
      settings.blockNetworkLoads = true
      settings.setSupportMultipleWindows(false)
      settings.javaScriptCanOpenWindowsAutomatically = false
      settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
      settings.mediaPlaybackRequiresUserGesture = false
      isLongClickable = false
      setOnLongClickListener { true }
      var presentationRequested = false
      addJavascriptInterface(ReminderWebActions(action) {
        post {
          if (!presentationRequested && isAttachedToWindow && payload() != null) {
            presentationRequested = true
            postVisualStateCallback(0L, object : WebView.VisualStateCallback() {
              override fun onComplete(requestId: Long) {
                if (isAttachedToWindow && isShown && windowVisibility == View.VISIBLE && payload() != null) {
                  evaluateJavascript("window.tortoReminderPresented?.()", null)
                }
              }
            })
          }
        }
      }, "TortoReminder")
      webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
          val uri = request.url
          if (uri.scheme != "https" || uri.host != "torto-reminders.invalid") return blocked()
          val file = uri.path?.removePrefix("/") ?: return blocked()
          if (file == "payload.json") {
            val payload = payload()?.let {
              JSONObject(it.json.toString()).put("displayMode", if (overlay) "overlay" else "locked").toString()
            } ?: "{}"
            return WebResourceResponse("application/json", "UTF-8", ByteArrayInputStream(payload.toByteArray(Charsets.UTF_8)))
          }
          val mime = when (file) {
            "index.html" -> "text/html"
            "app.js" -> "application/javascript"
            "style.css" -> "text/css"
            in coachFontFiles -> "font/ttf"
            "lines.json" -> "application/json"
            "moss-0.mp3", "moss-1.mp3", "moss-2.mp3", "moss-3.mp3", "jett-0.mp3", "jett-1.mp3", "jett-2.mp3", "jett-3.mp3" -> "audio/mpeg"
            "moss-animation.webp", "moss-first.webp", "moss-last.webp", "moss_wrist-animation.webp", "moss_wrist-first.webp", "moss_wrist-last.webp", "jett-animation.webp", "jett-first.webp", "jett-last.webp" -> "image/webp"
            else -> return blocked()
          }
          return runCatching { WebResourceResponse(mime, if(mime.startsWith("text") || mime == "application/javascript") "UTF-8" else null, context.assets.open(if (file in coachFontFiles) file else "torto-reminders/$file")) }.getOrElse { blocked() }
        }
      }
    }
  }
  private fun blocked() = WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(), ByteArrayInputStream(ByteArray(0)))
}

internal class ReminderWebActions(private val perform: (String) -> Unit, private val presented: () -> Unit) {
  @JavascriptInterface fun ready() = presented()
  @JavascriptInterface fun action(action: String) {
    if (action in setOf("open", "snooze", "dismiss")) perform(action)
  }
}
