package app.tramo

import android.graphics.Color
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // La app dibuja debajo de las barras del sistema (los margenes los pone el CSS con
    // env(safe-area-inset-*)). Iconos claros: el tema por defecto es oscuro.
    val bars = SystemBarStyle.dark(Color.TRANSPARENT)
    enableEdgeToEdge(bars, bars)
    super.onCreate(savedInstanceState)
  }

  // Actualizaciones desde GitHub (Updater.kt): el WebView lo ve como window.TramoUpdater.
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(Updater(this, webView), "TramoUpdater")
  }
}
