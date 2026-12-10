package expo.modules.tortoreminders

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.WindowInsets
import android.view.WindowManager
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.Toast

/** Explicit draw-over-apps access, never a background Activity launch workaround. */
class ReminderOverlayService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var engine: ReminderEngine
  private lateinit var windows: WindowManager
  private var root: FrameLayout? = null
  private var web: WebView? = null
  private var id = ""
  private var token = ""
  private var acted = false
  private val timeout = Runnable { dismissAndClose() }
  private val check = object : Runnable {
    override fun run() {
      if (current() == null) close(fallback = needsNotificationFallback()) else handler.postDelayed(this, 500)
    }
  }
  private val changed = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (intent.action == Intent.ACTION_SCREEN_OFF) close(fallback = true)
      else if (current() == null) close(fallback = needsNotificationFallback())
    }
  }
  private fun needsNotificationFallback() = !Settings.canDrawOverlays(this) || getSystemService(KeyguardManager::class.java).isKeyguardLocked
  private fun current(): ReminderPayload? {
    if (acted || !engine.alarmStyle() || getSystemService(KeyguardManager::class.java).isKeyguardLocked || !Settings.canDrawOverlays(this)) return null
    return engine.ringing(id, token)
  }
  override fun onCreate() {
    super.onCreate()
    engine = ReminderEngine(this)
    windows = getSystemService(WindowManager::class.java)
    val filter = IntentFilter(ReminderEngine.CHANGED).apply { addAction(Intent.ACTION_SCREEN_OFF) }
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(changed, filter, RECEIVER_NOT_EXPORTED)
    else registerReceiver(changed, filter)
  }
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Foreground status is bounded to two minutes, below Android's shortService limit.
    removeWindow()
    acted = false
    id = intent?.getStringExtra("id") ?: ""
    token = intent?.getStringExtra("token") ?: ""
    try {
      val manager = getSystemService(NotificationManager::class.java)
      val channel = "torto-reminder-display-v2"
      if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(channel, "Coach reminder display", NotificationManager.IMPORTANCE_MIN).apply {
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
      })
      val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)
      val notification = builder.setSmallIcon(R.drawable.torto_reminder_icon).setContentTitle("Torto coach reminder")
        .setContentText("A reminder is displayed over your app.").setOngoing(true).setOnlyAlertOnce(true)
        .setVisibility(Notification.VISIBILITY_PRIVATE).build()
      if (Build.VERSION.SDK_INT >= 34) startForeground(FOREGROUND_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE)
      else startForeground(FOREGROUND_ID, notification)
      if (Build.VERSION.SDK_INT < 26 || current() == null) { close(fallback = true); return START_NOT_STICKY }
      val themed = ContextThemeWrapper(this, R.style.TortoReminderOverlayTheme)
      val displayedId = id
      val displayedToken = token
      val clip = ReminderWebView.create(themed, true, ::current) { action -> handler.post {
        if (id == displayedId && token == displayedToken) perform(action)
      } }
      web = clip
      val frame = FrameLayout(themed).apply {
        setBackgroundColor(Color.TRANSPARENT)
        addView(clip, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setOnApplyWindowInsetsListener { view, insets ->
          if (Build.VERSION.SDK_INT >= 30) {
            val safe = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
          } else {
            view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
          }
          insets
        }
      }
      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
          WindowManager.LayoutParams.FLAG_DIM_BEHIND or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
        PixelFormat.TRANSLUCENT
      ).apply { gravity = Gravity.CENTER; dimAmount = 0.65f; title = "Torto coach reminder" }
      root = frame
      windows.addView(frame, params)
      frame.requestApplyInsets()
      clip.loadUrl("https://torto-reminders.invalid/index.html")
      handler.removeCallbacks(timeout)
      handler.removeCallbacks(check)
      handler.postDelayed(timeout, minOf(120_000L, engine.remainingLifetime(id).coerceAtLeast(0)))
      handler.post(check)
    } catch (_: Exception) {
      // Posting is deferred until display actually fails, so successful overlays have no duplicate banner.
      close(fallback = true)
    }
    return START_NOT_STICKY
  }
  private fun perform(action: String) {
    if (root == null || current() == null) { close(fallback = needsNotificationFallback()); return }
    val payload = engine.act(id, token, action) ?: run { close(); return }
    acted = true
    if (action == "open" && engine.owner() == payload.owner && !getSystemService(KeyguardManager::class.java).isKeyguardLocked) {
      val uri = Uri.Builder().scheme("aisensei").authority(if (payload.preview) "tracker" else "workout").apply {
        if (!payload.preview) appendPath(payload.session)
      }.build()
      packageManager.getLaunchIntentForPackage(packageName)?.let { launch ->
        launch.action = Intent.ACTION_VIEW
        launch.data = uri
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        runCatching { startActivity(launch) }
      }
    } else if (action != "open") {
      Toast.makeText(this, if (action == "snooze") "Reminder snoozed for 10 minutes" else "Reminder dismissed", Toast.LENGTH_SHORT).show()
    }
    close()
  }
  private fun removeWindow() {
    root?.let { runCatching { windows.removeViewImmediate(it) } }
    root = null
    web?.let { clip ->
      clip.removeJavascriptInterface("TortoReminder")
      clip.stopLoading()
      clip.destroy()
    }
    web = null
  }
  private fun close(fallback: Boolean = false) {
    if (fallback) engine.showNotificationFallback(id, token)
    acted = true
    handler.removeCallbacks(timeout)
    handler.removeCallbacks(check)
    removeWindow()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }
  private fun dismissAndClose() {
    // An exhausted display lifetime is consumed silently, never left ringing without a UI.
    engine.act(id, token, "dismiss")
    close()
  }
  override fun onTimeout(startId: Int) { dismissAndClose() }
  override fun onTimeout(startId: Int, fgsType: Int) { dismissAndClose() }
  override fun onDestroy() {
    acted = true
    handler.removeCallbacksAndMessages(null)
    removeWindow()
    runCatching { unregisterReceiver(changed) }
    stopForeground(STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }
  override fun onBind(intent: Intent?): IBinder? = null
  companion object { private const val FOREGROUND_ID = 2387001 }
}
