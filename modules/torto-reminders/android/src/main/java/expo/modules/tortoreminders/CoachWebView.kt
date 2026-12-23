package expo.modules.tortoreminders

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import org.json.JSONObject
import java.io.ByteArrayInputStream

internal val coachFontFiles = setOf(
  "BeVietnamPro-Regular.ttf",
  "BeVietnamPro-Medium.ttf",
  "BeVietnamPro-SemiBold.ttf",
  "BeVietnamPro-Bold.ttf",
)

internal const val COACH_ORIGIN = "https://torto-coach.invalid"

internal fun bundledCoachAsset(context: Context, file: String): WebResourceResponse? {
  val mime = when (file) {
    "index.html" -> "text/html"
    "style.css" -> "text/css"
    "app.js", "transport.js", "run-intent.js", "mic.js", "puppet.js", "speech-motion.js" -> "application/javascript"
    in coachFontFiles -> "font/ttf"
    "art/moss.jpg", "art/track.jpg", "art/bridge.jpg" -> "image/jpeg"
    "art/jett-portrait.png", "art/moss-matte.png", "art/torto-logo.png" -> "image/png"
    else -> return null
  }
  return runCatching { WebResourceResponse(mime, null, context.assets.open(if (file in coachFontFiles) file else "torto-coach/$file")) }.getOrNull()
}

internal fun blockedWebResource() =
  WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(), ByteArrayInputStream(ByteArray(0)))

class CoachWebView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onCoachMessage by EventDispatcher()
  private val web = WebView(context)
  override val shouldUseAndroidLayout = true
  @Volatile private var configuration: String? = null
  private var microphone: PermissionRequest? = null
  private var closed = false

  init {
    addView(web, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    web.apply {
      setBackgroundColor(Color.rgb(0xFF, 0xE1, 0xC6))
      settings.javaScriptEnabled = true
      settings.setSupportZoom(false)
      settings.builtInZoomControls = false
      settings.loadWithOverviewMode = false
      settings.useWideViewPort = false
      isVerticalScrollBarEnabled = false
      isHorizontalScrollBarEnabled = false
      settings.domStorageEnabled = false
      settings.allowFileAccess = false
      settings.allowContentAccess = false
      settings.blockNetworkLoads = true
      settings.setSupportMultipleWindows(false)
      settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
      settings.mediaPlaybackRequiresUserGesture = false
      addJavascriptInterface(object {
        @JavascriptInterface fun send(message: String) {
          if (message.length <= 10000) post {
            if (!closed) onCoachMessage(mapOf("message" to message))
          }
        }
      }, "TortoCoach")
      webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
          val uri = request.url
          if (uri.scheme != "https" || uri.host != "torto-coach.invalid" || request.method != "GET") return blockedWebResource()
          val path = uri.path?.removePrefix("/") ?: return blockedWebResource()
          if (path == "coach.json") {
            val value = configuration ?: return blockedWebResource()
            return WebResourceResponse("application/json","UTF-8",ByteArrayInputStream(value.toByteArray(Charsets.UTF_8)))
          }
          return bundledCoachAsset(context, path) ?: blockedWebResource()
        }
      }
      webChromeClient = object : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
          if (configuration?.let { JSONObject(it).optBoolean("voiceEnabled") } != true ||
            request.origin.scheme != "https" || request.origin.host != "torto-coach.invalid" ||
            !request.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))) {
            request.deny()
          } else if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
          } else {
            microphone?.deny()
            microphone = request
            onCoachMessage(mapOf("message" to """{"type":"microphone"}"""))
          }
        }
        override fun onPermissionRequestCanceled(request: PermissionRequest) {
          if (microphone == request) microphone = null
        }
      }
    }
  }

  fun setConfiguration(value: String) {
    val parsed = runCatching { JSONObject(value) }.getOrNull() ?: return
    val coach = parsed.optString("coach")
    if (coach !in setOf("moss", "jett")) return
    val updated = JSONObject().put("coach", coach).put("voiceEnabled", parsed.optBoolean("voiceEnabled")).toString()
    if (updated == configuration) return
    configuration = updated
    web.loadUrl("$COACH_ORIGIN/index.html")
  }

  fun deliver(message: String) {
    if (closed || message.length > 300000) return
    web.evaluateJavascript("window.receiveTortoCoach?.(JSON.parse(${JSONObject.quote(message)}))", null)
  }

  fun microphoneResult(approved: Boolean) {
    val request = microphone ?: return
    microphone = null
    if (approved && context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
      request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
    } else request.deny()
  }

  fun dispose() {
    closed = true
    microphone?.deny()
    microphone = null
    web.removeJavascriptInterface("TortoCoach")
    web.stopLoading()
    removeView(web)
    web.destroy()
  }
}
