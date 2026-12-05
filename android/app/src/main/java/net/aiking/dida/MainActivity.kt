package net.aiking.dida

import android.app.Activity
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowInsets
import android.webkit.WebMessage
import android.webkit.WebMessagePort
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.FileNotFoundException
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var bridge: SyncBridge
    private val disk = Executors.newSingleThreadExecutor()
    private val network = Executors.newSingleThreadExecutor()
    private var channel: WebMessagePort? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        bridge = SyncBridge(applicationContext)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(244, 246, 250))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                    val uri = request.url
                    val path = uri.path.orEmpty().removePrefix("/").ifEmpty { "index.html" }
                    if (request.method != "GET" || uri.scheme != "https" || uri.authority != ORIGIN.authority ||
                        path.split('/').any { it == "." || it == ".." || it.isEmpty() }) return missing()
                    val type = when (path.substringAfterLast('.')) {
                        "html" -> "text/html"
                        "js" -> "text/javascript"
                        "css" -> "text/css"
                        "svg" -> "image/svg+xml"
                        "png" -> "image/png"
                        "jpg", "jpeg" -> "image/jpeg"
                        "ico" -> "image/x-icon"
                        else -> return missing()
                    }
                    return try {
                        WebResourceResponse(type, "UTF-8", 200, "OK", mapOf(
                            "Content-Security-Policy" to CSP,
                            "X-Content-Type-Options" to "nosniff",
                            "Cache-Control" to "no-store"
                        ), assets.open(path))
                    } catch (_: FileNotFoundException) {
                        missing()
                    }
                }

                override fun onPageFinished(view: WebView, url: String) {
                    if (url == ENTRY) openChannel()
                }
            }
        }
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.rgb(244, 246, 250))
            addView(webView)
        }
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            root.setOnApplyWindowInsetsListener { view, insets ->
                val safe = insets.getInsets(
                    WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime()
                )
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
                insets
            }
        }
        setContentView(root)
        webView.loadUrl(ENTRY)
    }

    private fun openChannel() {
        channel?.close()
        val ports = webView.createWebMessageChannel()
        channel = ports[0]
        ports[0].setWebMessageCallback(object : WebMessagePort.WebMessageCallback() {
            override fun onMessage(port: WebMessagePort, message: WebMessage) {
                val request = runCatching { JSONObject(message.data.orEmpty()) }.getOrNull() ?: return
                val id = request.optInt("id", -1)
                if (id < 0) return
                val operation = request.optString("operation")
                val params = request.optJSONObject("params") ?: JSONObject()
                val isLocal = operation in LOCAL_OPERATIONS
                val executor = if (isLocal) disk else network
                executor.execute {
                    val response = JSONObject().put("id", id)
                    try {
                        response.put("result", if (isLocal) bridge.local(operation, params) else bridge.network(operation, params))
                    } catch (_: Exception) {
                        response.put("error", when (operation) {
                            "load", "save" -> "无法读取或保存本机任务"
                            "loadListSelection", "saveListSelection" -> "无法读取或保存清单选择"
                            "hasSession", "forgetSession" -> "无法访问本机会话"
                            else -> "无法完成同步请求，本机修改仍保留"
                        })
                    }
                    runOnUiThread {
                        if (channel === port) port.postMessage(WebMessage(response.toString()))
                    }
                }
            }
        })
        webView.postWebMessage(WebMessage("dida-android", arrayOf(ports[1])), ORIGIN)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.evaluateJavascript("window.dispatchEvent(new Event('dida-android-resume'))", null)
    }

    override fun onPause() {
        webView.evaluateJavascript("window.dispatchEvent(new Event('dida-android-pause'))", null)
        webView.onPause()
        super.onPause()
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        webView.evaluateJavascript(
            "!window.dispatchEvent(new Event('dida-android-back', {cancelable: true}))"
        ) { handled -> if (handled != "true") moveTaskToBack(true) }
    }

    override fun onDestroy() {
        channel?.close()
        channel = null
        disk.execute { bridge.close() }
        disk.shutdown()
        network.shutdown()
        webView.destroy()
        super.onDestroy()
    }

    private fun missing() = WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(),
        ByteArrayInputStream(ByteArray(0)))

    private companion object {
        val LOCAL_OPERATIONS = setOf("load", "save", "loadListSelection", "saveListSelection")
        val ORIGIN: Uri = Uri.parse("https://dida.local")
        const val ENTRY = "https://dida.local/"
        const val CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    }
}
