package app.tramo

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

/**
 * Los sitios argentinos que necesitan un navegador de verdad (Despegar, Turismo City, Aerolineas):
 * un WebView por sitio, detras de la app, que carga sus paginas como cualquier usuario (pasa los
 * anti-bots y saca los tokens solo). El HOOK de src/lib/sites/hook.ts se inyecta antes que el
 * codigo del sitio y le pasa a TramoSink las respuestas JSON que coinciden con el patron pedido.
 *
 * Si un sitio pide verificar que sos humano o iniciar sesion, show() lo pone delante de la app con
 * una barra y "Done": se resuelve una vez y las cookies quedan guardadas (CookieManager).
 *
 * El WebView de la app lo ve como window.TramoScraper (src/lib/sites/scraper.ts); las respuestas
 * vuelven por window.__trScraper(evento, datos): loaded, capture, result, closed.
 *
 * A TramoSink lo puede llamar cualquier pagina cargada aca: solo recibe datos (patron y capturas),
 * nunca da acceso a nada de la app.
 */
internal class Scraper(private val activity: Activity, private val main: WebView) {
  private val views = HashMap<String, WebView>()
  private val patterns = ConcurrentHashMap<String, String>()
  private val hooked = HashSet<String>()
  private var layer: LinearLayout? = null
  private var holder: FrameLayout? = null
  private var bar: LinearLayout? = null
  private var title: TextView? = null

  private fun emit(event: String, data: JSONObject) {
    activity.runOnUiThread {
      main.evaluateJavascript("window.__trScraper && window.__trScraper(${JSONObject.quote(event)}, $data)", null)
    }
  }

  private fun content(): ViewGroup = activity.findViewById(android.R.id.content)

  /** La capa con los WebViews de los sitios: detras de la app mientras trabajan ocultos. */
  private fun layer(): LinearLayout {
    layer?.let { return it }
    val l = LinearLayout(activity).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(Color.parseColor("#0C0C0C"))
    }
    val t = TextView(activity).apply {
      setTextColor(Color.parseColor("#D4D4D4"))
      textSize = 14f
      setPadding(32, 0, 16, 0)
    }
    val done = Button(activity).apply {
      text = "Done"
      setOnClickListener { hide() }
    }
    val b = LinearLayout(activity).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setBackgroundColor(Color.parseColor("#131313"))
      visibility = View.GONE
      addView(t, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
      addView(done)
    }
    val h = FrameLayout(activity)
    l.addView(b, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    l.addView(h, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    content().addView(l, 0, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    layer = l
    holder = h
    bar = b
    title = t
    return l
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun view(site: String): WebView = views.getOrPut(site) {
    layer()
    WebView(activity).also { v ->
      v.settings.javaScriptEnabled = true
      v.settings.domStorageEnabled = true
      // Sin la marca "wv": algunos sitios no atienden WebViews.
      v.settings.userAgentString = v.settings.userAgentString.replace("; wv", "")
      CookieManager.getInstance().setAcceptCookie(true)
      CookieManager.getInstance().setAcceptThirdPartyCookies(v, true)
      v.addJavascriptInterface(Sink(site), "TramoSink")
      v.webViewClient = object : WebViewClient() {
        override fun onPageFinished(view: WebView, url: String) {
          CookieManager.getInstance().flush()
          emit("loaded", JSONObject().put("site", site).put("url", url).put("title", view.title ?: ""))
        }
      }
      holder!!.addView(v, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }
  }

  inner class Sink(private val site: String) {
    @JavascriptInterface
    fun pattern(): String = patterns[site] ?: "(?!)"

    @JavascriptInterface
    fun capture(url: String, body: String) = emit("capture", JSONObject().put("site", site).put("url", url).put("body", body))

    @JavascriptInterface
    fun result(id: String, ok: Boolean, body: String) = emit("result", JSONObject().put("id", id).put("ok", ok).put("body", body))
  }

  /** Carga una pagina del sitio con el hook; captura las respuestas que coinciden con `pattern`. */
  @JavascriptInterface
  fun open(site: String, url: String, pattern: String, hook: String) {
    patterns[site] = pattern
    activity.runOnUiThread {
      val v = view(site)
      if (!hooked.contains(site) && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
        WebViewCompat.addDocumentStartJavaScript(v, hook, setOf("*"))
        hooked.add(site)
      }
      v.loadUrl(url)
    }
  }

  /** Corre `js` (una expresion, puede ser una promesa) en la pagina abierta del sitio. */
  @JavascriptInterface
  fun run(site: String, id: String, js: String) {
    activity.runOnUiThread {
      val v = views[site]
      if (v == null) {
        emit("result", JSONObject().put("id", id).put("ok", false).put("body", "$site isn't open"))
        return@runOnUiThread
      }
      val q = JSONObject.quote(id)
      v.evaluateJavascript(
        "(async () => { try { const r = await ($js); TramoSink.result($q, true, typeof r === 'string' ? r : JSON.stringify(r)); } catch (e) { TramoSink.result($q, false, String(e && e.message || e)); } })()",
        null,
      )
    }
  }

  /** Pone el sitio delante de la app (para iniciar sesion o resolver un captcha). */
  @JavascriptInterface
  fun show(site: String, label: String) {
    activity.runOnUiThread {
      val l = layer()
      views[site]?.bringToFront()
      title?.text = label
      bar?.visibility = View.VISIBLE
      l.bringToFront()
      l.requestLayout()
    }
  }

  /** Vuelve a esconder los sitios detras de la app. */
  @JavascriptInterface
  fun hide() {
    activity.runOnUiThread {
      val l = layer ?: return@runOnUiThread
      bar?.visibility = View.GONE
      content().removeView(l)
      content().addView(l, 0, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      emit("closed", JSONObject())
    }
  }
}
