package expo.modules.tortoreminders

import android.app.Activity
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.Toast
import org.json.JSONObject

class ReminderActivity : Activity() {
  private lateinit var web: WebView
  private lateinit var engine: ReminderEngine
  private var immediatePreview: ReminderPayload? = null
  private var id = ""
  private var token = ""
  private var acted = false
  private var overlayMode = false
  private val handler = Handler(Looper.getMainLooper())
  private val expire = Runnable { finish() }
  private val changed = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (!acted && current() == null) finish()
    }
  }
  private fun current(): ReminderPayload? {
    val preview = immediatePreview
    return if (preview != null) preview.takeIf { engine.owner() == it.owner } else engine.ringing(id, token)
  }
  override fun onCreate(savedInstanceState: Bundle?) {
    overlayMode = !getSystemService(KeyguardManager::class.java).isKeyguardLocked
    setTheme(if (overlayMode) R.style.TortoReminderOverlayTheme else R.style.TortoReminderTheme)
    super.onCreate(savedInstanceState)
    if (overlayMode) {
      window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
      window.setDimAmount(0.65f)
    }
    engine = ReminderEngine(this)
    id = intent.getStringExtra("id") ?: ""
    token = intent.getStringExtra("token") ?: ""
    immediatePreview = intent.getStringExtra("preview")?.let { runCatching { ReminderPayload.parse(JSONObject(it)) }.getOrNull() }
    if (current() == null) { finish(); return }
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
    else window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(changed, IntentFilter(ReminderEngine.CHANGED), RECEIVER_NOT_EXPORTED)
    else registerReceiver(changed, IntentFilter(ReminderEngine.CHANGED))
    web = ReminderWebView.create(this, overlayMode, ::current) { action -> runOnUiThread { perform(action) } }
    // Target SDK edge-to-edge also applies to this standalone Activity.
    if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
    else window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    val root = FrameLayout(this).apply {
      setBackgroundColor(if (overlayMode) Color.TRANSPARENT else Color.rgb(252, 250, 246))
      addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
      setOnApplyWindowInsetsListener { view, insets ->
        if (Build.VERSION.SDK_INT >= 30) {
          val safe = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
          view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
          WindowInsets.CONSUMED
        } else {
          val cutout = if (Build.VERSION.SDK_INT >= 28) insets.displayCutout else null
          view.setPadding(
            maxOf(insets.systemWindowInsetLeft, cutout?.safeInsetLeft ?: 0),
            maxOf(insets.systemWindowInsetTop, cutout?.safeInsetTop ?: 0),
            maxOf(insets.systemWindowInsetRight, cutout?.safeInsetRight ?: 0),
            maxOf(insets.systemWindowInsetBottom, cutout?.safeInsetBottom ?: 0))
          if (Build.VERSION.SDK_INT >= 28) insets.consumeSystemWindowInsets().consumeDisplayCutout()
          else insets.consumeSystemWindowInsets()
        }
      }
    }
    setContentView(root)
    root.requestApplyInsets()
    web.loadUrl("https://torto-reminders.invalid/index.html")
    handler.postDelayed(expire, if(immediatePreview != null) ReminderPolicy.RINGING_LIFETIME_MS else engine.remainingLifetime(id).coerceAtLeast(0))
  }
  override fun onResume() {
    super.onResume()
    if (overlayMode && getSystemService(KeyguardManager::class.java).isKeyguardLocked) { recreate(); return }
    if (::engine.isInitialized && current() == null) finish()
    if (::web.isInitialized) web.onResume()
  }
  override fun onPause() { if (::web.isInitialized) web.onPause(); super.onPause() }
  override fun onDestroy() {
    handler.removeCallbacks(expire)
    runCatching { unregisterReceiver(changed) }
    if (::web.isInitialized) { web.removeJavascriptInterface("TortoReminder"); web.stopLoading(); web.destroy() }
    super.onDestroy()
  }
  @Deprecated("Deprecated in Java")
  override fun onBackPressed() { perform("dismiss") }
  private fun perform(action: String) {
    if (acted) return
    if (current() == null) { finish(); return }
    if (action == "open") {
      val keyguard = getSystemService(KeyguardManager::class.java)
      if (keyguard.isKeyguardLocked) {
        if (Build.VERSION.SDK_INT < 26) {
          val confirm = keyguard.createConfirmDeviceCredentialIntent("Open workout", "Unlock to open Torto")
          if (confirm != null) startActivityForResult(confirm, 42)
          return
        }
        keyguard.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
          override fun onDismissSucceeded() { openWorkout() }
        })
      } else openWorkout()
      return
    }
    acted = true
    if (immediatePreview == null) engine.act(id, token, action)
    Toast.makeText(this, if(action == "snooze") {
      if(immediatePreview != null) "Preview snoozed · no reminder scheduled" else "Reminder snoozed for 10 minutes"
    } else "Reminder dismissed", Toast.LENGTH_SHORT).show()
    finish()
  }
  @Deprecated("Deprecated in Java")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode == 42 && resultCode == RESULT_OK) openWorkout()
  }
  private fun openWorkout() {
    if (acted || getSystemService(KeyguardManager::class.java).isKeyguardLocked) return
    val payload = current() ?: return
    // Recheck after unlock; signing out or changing the plan invalidates this action.
    val accepted = if(immediatePreview != null) payload else engine.act(id, token, "open") ?: return
    if (engine.owner() != accepted.owner) { finish(); return }
    acted = true
    val uri = Uri.Builder().scheme("aisensei").authority(if(accepted.preview) "tracker" else "workout").apply {
      if (!accepted.preview) appendPath(accepted.session)
    }.build()
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return
    launch.action = Intent.ACTION_VIEW
    launch.data = uri
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    startActivity(launch)
    finish()
  }
}
