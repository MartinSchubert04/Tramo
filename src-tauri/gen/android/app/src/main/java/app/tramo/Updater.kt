package app.tramo

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

/**
 * Actualizaciones desde GitHub Releases, como en Haze y GymTrack: cada tag vX.Y.Z publica el APK firmado
 * y latest-android.json (version, url, sha256). Se baja el APK, se verifica el sha256 y se
 * instala con PackageInstaller. La firma la controla Android: uno firmado con otra clave no
 * se instala encima.
 *
 * El WebView lo ve como window.TramoUpdater (src/lib/updater.svelte.ts). Lo lento corre en
 * otro hilo y las respuestas vuelven por window.__trUpdater(evento, datos).
 */
internal class Updater(private val activity: Activity, private val webView: WebView) {
  private val pool = Executors.newSingleThreadExecutor()

  @Volatile
  private var ready: File? = null

  private fun emit(event: String, data: String) {
    activity.runOnUiThread {
      webView.evaluateJavascript("window.__trUpdater && window.__trUpdater(${JSONObject.quote(event)}, $data)", null)
    }
  }

  private fun fail(e: Throwable, fallback: String) = emit("error", JSONObject.quote(e.message ?: fallback))

  private fun open(url: String): HttpURLConnection {
    val c = URL(url).openConnection() as HttpURLConnection
    c.connectTimeout = 15_000
    c.readTimeout = 60_000
    c.setRequestProperty("User-Agent", "Tramo-Android")
    return c
  }

  /** Busca el ultimo Release. Responde "latest" con {version, url, sha256} o null. */
  @JavascriptInterface
  fun check() {
    pool.execute {
      try {
        val c = open(LATEST)
        try {
          when (c.responseCode) {
            200 -> emit("latest", JSONObject(c.inputStream.bufferedReader().use { it.readText() }).toString())
            // Sin Releases todavia, o el ultimo salio sin APK firmado.
            404 -> emit("latest", "null")
            else -> throw IllegalStateException("GitHub returned ${c.responseCode}")
          }
        } finally {
          c.disconnect()
        }
      } catch (e: Throwable) {
        fail(e, "Couldn't reach GitHub")
      }
    }
  }

  /** Baja el APK. Responde "progress" (0..1) mientras baja y "ready" si el sha256 coincide. */
  @JavascriptInterface
  fun download(url: String, sha256: String) {
    pool.execute {
      val dest = File(activity.cacheDir, "update.apk")
      val part = File(activity.cacheDir, "update.apk.part")
      ready = null
      try {
        val c = open(url)
        try {
          if (c.responseCode != 200) throw IllegalStateException("GitHub returned ${c.responseCode}")
          val total = c.contentLengthLong
          val digest = MessageDigest.getInstance("SHA-256")
          var done = 0L
          var last = 0f
          c.inputStream.use { input ->
            part.outputStream().use { out ->
              val buf = ByteArray(64 * 1024)
              while (true) {
                val n = input.read(buf)
                if (n < 0) break
                out.write(buf, 0, n)
                digest.update(buf, 0, n)
                done += n
                if (total > 0) {
                  val p = done.toFloat() / total
                  if (p - last >= 0.02f) {
                    last = p
                    emit("progress", p.toString())
                  }
                }
              }
            }
          }
          val hex = digest.digest().joinToString("") { "%02x".format(it) }
          if (!hex.equals(sha256.trim(), ignoreCase = true)) {
            part.delete()
            throw IllegalStateException("The downloaded APK doesn't match the published one")
          }
          part.renameTo(dest)
          ready = dest
          emit("ready", "true")
        } finally {
          c.disconnect()
        }
      } catch (e: Throwable) {
        fail(e, "Couldn't download the update")
      }
    }
  }

  /**
   * Instala lo bajado. Sin el permiso "Instalar apps desconocidas" abre ese ajuste y devuelve
   * false: al volver se toca Install de nuevo. Android cierra la app para reemplazarla (los
   * datos quedan: estan en el localStorage de la app).
   */
  @JavascriptInterface
  fun install(): Boolean {
    if (Build.VERSION.SDK_INT >= 26 && !activity.packageManager.canRequestPackageInstalls()) {
      activity.runOnUiThread {
        activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}")))
      }
      return false
    }
    val apk = ready ?: return false
    pool.execute {
      try {
        val installer = activity.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(activity.packageName)
        if (Build.VERSION.SDK_INT >= 31) {
          params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
          session.openWrite("tramo.apk", 0, apk.length()).use { out ->
            apk.inputStream().use { it.copyTo(out) }
            session.fsync(out)
          }
          val intent = Intent(activity, InstallResult::class.java)
          val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
          session.commit(PendingIntent.getBroadcast(activity, id, intent, flags).intentSender)
        }
      } catch (e: Throwable) {
        fail(e, "Couldn't install the update")
      }
    }
    return true
  }

  companion object {
    const val LATEST = "https://github.com/MartinSchubert04/Tramo/releases/latest/download/latest-android.json"
  }
}

/** Lo que responde el instalador. Si pide confirmacion, muestra el dialogo del sistema. */
class InstallResult : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
      PackageInstaller.STATUS_PENDING_USER_ACTION -> {
        @Suppress("DEPRECATION")
        val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
        confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
          context.startActivity(confirm)
        } catch (e: Exception) {
          Log.e("tramo", "no se pudo pedir confirmacion para actualizar: ${e.message}")
        }
      }
      PackageInstaller.STATUS_SUCCESS -> {}
      else -> Log.e("tramo", "la actualizacion fallo ($status): ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}")
    }
  }
}
