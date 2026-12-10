package expo.modules.tortoreminders

import android.content.Context
import android.graphics.Color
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
      setBackgroundColor(if (overlay) Color.TRANSPARENT else Color.rgb(26, 33, 28))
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
      addJavascriptInterface(ReminderWebActions(action), "TortoReminder")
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
          if (file == "puppet.js" || file == "speech-motion.js" || file.startsWith("art/")) {
            return bundledCoachAsset(context, file) ?: blocked()
          }
          val mime = when {
            file.matches(Regex("(moss|jett)-[0-3]\\.mp3")) -> "audio/mpeg"
            file == "lines.json" -> "application/json"
            file == "index.html" -> "text/html"
            file == "app.js" -> "application/javascript"
            file == "style.css" -> "text/css"
            file == "inter.ttf" -> "font/ttf"
            else -> return blocked()
          }
          return runCatching { WebResourceResponse(mime, if(mime.startsWith("text") || mime == "application/javascript") "UTF-8" else null, context.assets.open("torto-reminders/$file")) }.getOrElse { blocked() }
        }
      }
    }
  }
  private fun blocked() = WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(), ByteArrayInputStream(ByteArray(0)))
}

internal class ReminderWebActions(private val perform: (String) -> Unit) {
  @JavascriptInterface fun action(action: String) {
    if (action in setOf("open", "snooze", "dismiss")) perform(action)
  }
}
