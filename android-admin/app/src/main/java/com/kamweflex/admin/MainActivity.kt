package com.kamweflex.admin

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

object AdminUrlGuard {
    private val allowedHostSet = setOf(
        "kamweflex-bf4ae.web.app",
        "kamweflex-bf4ae.firebaseapp.com"
    )

    fun isAllowedAdminWebRequest(uri: Uri?): Boolean {
        if (uri == null) return false
        val host = uri.host?.lowercase().orEmpty()
        if (host !in allowedHostSet) return false
        val path = uri.path.orEmpty()
        return path == "/admin-panel.html" ||
            path.startsWith("/assets/") ||
            path.startsWith("/images/") ||
            path.startsWith("/covers/") ||
            path.startsWith("/artists/") ||
            path.startsWith("/videos/") ||
            path == "/favicon.png" ||
            path == "/favicon.ico" ||
            path == "/admin-panel-manifest.json"
    }

    fun isAllowedNavigationTarget(uri: Uri?): Boolean {
        if (uri == null) return false
        val host = uri.host?.lowercase().orEmpty()
        if (host !in allowedHostSet) return false
        return uri.path.orEmpty() == "/admin-panel.html"
    }
}

class MainActivity : ComponentActivity() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private lateinit var webView: WebView
    private lateinit var loadingOverlay: LinearLayout

    @Volatile
    private var useRemoteLiveBundle: Boolean = false

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(2500, TimeUnit.MILLISECONDS)
        .readTimeout(2500, TimeUnit.MILLISECONDS)
        .build()

    private val googleClient: GoogleSignInClient? by lazy {
        val webClientId = BuildConfig.FIREBASE_OAUTH_CLIENT_ID.trim()
        if (webClientId.isEmpty()) {
            null
        } else {
            val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(webClientId)
                .requestEmail()
                .build()
            GoogleSignIn.getClient(this, gso)
        }
    }

    private val googleSignInLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode == Activity.RESULT_OK) {
                val task = GoogleSignIn.getSignedInAccountFromIntent(result.data)
                try {
                    val account = task.getResult(ApiException::class.java)
                    val idToken = account.idToken.orEmpty()
                    deliverGoogleTokenToJs(idToken)
                    if (idToken.isBlank()) {
                        Toast.makeText(
                            this,
                            "Google token missing. Please sign in with Administrator Email & Password.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                } catch (_: Throwable) {
                    deliverGoogleTokenToJs("")
                    Toast.makeText(
                        this,
                        "Use Administrator Email & Password or add this app SHA-1 in Firebase Console.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            } else {
                deliverGoogleTokenToJs("")
            }
        }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val cb = fileUploadCallback
            fileUploadCallback = null
            if (cb == null) return@registerForActivityResult
            if (result.resultCode != Activity.RESULT_OK || result.data == null) {
                cb.onReceiveValue(null)
                return@registerForActivityResult
            }
            val data = result.data!!
            val uris = mutableListOf<Uri>()
            val clip = data.clipData
            if (clip != null && clip.itemCount > 0) {
                for (i in 0 until clip.itemCount) {
                    clip.getItemAt(i)?.uri?.let { uris.add(it) }
                }
            } else {
                data.data?.let { uris.add(it) }
            }
            cb.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.parseColor("#121212")),
            navigationBarStyle = SystemBarStyle.dark(Color.parseColor("#121212"))
        )

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#121212"))
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#121212"))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        loadingOverlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#121212"))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setPadding(48, 48, 48, 48)

            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.kamweflex_logo)
                layoutParams = LinearLayout.LayoutParams(168, 168).apply {
                    bottomMargin = 28
                }
            })
            addView(ProgressBar(this@MainActivity).apply {
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    bottomMargin = 20
                }
            })
            addView(TextView(this@MainActivity).apply {
                text = "Loading Kamweflex Admin Panel..."
                setTextColor(Color.WHITE)
                textSize = 15f
                gravity = Gravity.CENTER
            })
        }

        root.addView(webView)
        root.addView(loadingOverlay)
        setContentView(root)

        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        configureWebView()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (::webView.isInitialized && webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        val adminEntryUrl = "${BuildConfig.KAMWEFLEX_WEB_URL.trimEnd('/')}/admin-panel.html"
        scope.launch {
            useRemoteLiveBundle = checkRemoteAdminEntryAvailable()
            webView.loadUrl(adminEntryUrl)
        }
    }

    override fun onDestroy() {
        scope.cancel()
        runCatching { webView.destroy() }
        super.onDestroy()
    }

    private suspend fun checkRemoteAdminEntryAvailable(): Boolean = withContext(Dispatchers.IO) {
        val manifestUrl = "${BuildConfig.KAMWEFLEX_WEB_URL.trimEnd('/')}/admin-panel-manifest.json"
        runCatching {
            val req = Request.Builder()
                .url(manifestUrl)
                .header("Cache-Control", "no-store")
                .get()
                .build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@use false
                val ctype = resp.header("Content-Type").orEmpty().lowercase()
                if (!ctype.contains("json")) return@use false
                val json = JSONObject(resp.body?.string().orEmpty())
                json.optBoolean("adminOnly", false)
            }
        }.getOrDefault(false)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = false
            useWideViewPort = true
            loadWithOverviewMode = true
            userAgentString = "$userAgentString KamweFlexAndroidWebView/1 KamweflexAdminAPK/1"
        }

        webView.addJavascriptInterface(AdminNativeBridge(), "KamweflexAdminNative")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val uri = request?.url ?: return null
                if (useRemoteLiveBundle) return null
                if (!AdminUrlGuard.isAllowedAdminWebRequest(uri)) return null
                val rawPath = uri.path.orEmpty().trimStart('/')
                val assetRelPath = when {
                    rawPath.isEmpty() || rawPath == "admin-panel.html" -> "admin-panel/admin-panel.html"
                    else -> "admin-panel/$rawPath"
                }
                return openPackagedAsset(assetRelPath)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return true
                val host = uri.host?.lowercase().orEmpty()
                if (host == "kamweflex-bf4ae.web.app" || host == "kamweflex-bf4ae.firebaseapp.com") {
                    if (AdminUrlGuard.isAllowedNavigationTarget(uri)) {
                        return false
                    }
                    // Strictly isolate to Admin Panel only — never open consumer site routes.
                    view?.loadUrl("${BuildConfig.KAMWEFLEX_WEB_URL.trimEnd('/')}/admin-panel.html")
                    return true
                }
                runCatching {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                }
                return true
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                loadingOverlay.visibility = View.GONE
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback
                val allowMultiple = fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                val acceptTypes = fileChooserParams?.acceptTypes
                    ?.filter { it.isNotBlank() }
                    ?.toTypedArray()
                    ?: arrayOf("*/*")
                val picker = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (acceptTypes.size == 1) acceptTypes[0] else "*/*"
                    if (acceptTypes.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, acceptTypes)
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                }
                return try {
                    fileChooserLauncher.launch(Intent.createChooser(picker, "Select File for Kamweflex Admin"))
                    true
                } catch (_: Throwable) {
                    fileUploadCallback = null
                    false
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                Toast.makeText(this, "Preparing download...", Toast.LENGTH_SHORT).show()
                return@setDownloadListener
            }
            val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
            runCatching {
                val req = DownloadManager.Request(Uri.parse(url)).apply {
                    setMimeType(mimeType)
                    addRequestHeader("User-Agent", userAgent)
                    setTitle(fileName)
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                }
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(req)
                Toast.makeText(this, "Downloading $fileName", Toast.LENGTH_SHORT).show()
            }.onFailure {
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
            }
        }
    }

    private fun openPackagedAsset(assetPath: String): WebResourceResponse? {
        return try {
            val stream = assets.open(assetPath)
            val ext = assetPath.substringAfterLast('.', "").lowercase()
            val mime = when (ext) {
                "html" -> "text/html"
                "js", "mjs" -> "application/javascript"
                "css" -> "text/css"
                "json" -> "application/json"
                "png" -> "image/png"
                "webp" -> "image/webp"
                "svg" -> "image/svg+xml"
                "ico" -> "image/x-icon"
                "woff2" -> "font/woff2"
                else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
            }
            val headers = mapOf("Access-Control-Allow-Origin" to "*")
            WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream)
        } catch (_: Throwable) {
            null
        }
    }

    private fun deliverGoogleTokenToJs(token: String) {
        val escaped = JSONObject.quote(token)
        webView.post {
            webView.evaluateJavascript("window.__onKamweflexNativeGoogleToken?.($escaped);", null)
        }
    }

    private inner class AdminNativeBridge {
        @JavascriptInterface
        fun postMessage(payload: String) {
            // Exposes presence of native bridge to src/firebase.ts
        }

        @JavascriptInterface
        fun requestGoogleSignIn() {
            runOnUiThread {
                val client = googleClient
                if (client == null) {
                    Toast.makeText(
                        this@MainActivity,
                        "Google client ID missing. Please sign in with Email & Password.",
                        Toast.LENGTH_LONG
                    ).show()
                    deliverGoogleTokenToJs("")
                } else {
                    googleSignInLauncher.launch(client.signInIntent)
                }
            }
        }

        @JavascriptInterface
        fun saveBase64Download(base64Data: String, fileName: String, mimeType: String) {
            runCatching {
                val cleanName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "kamweflex-admin-export.bin" }
                val bytes = Base64.decode(base64Data.substringAfter(","), Base64.DEFAULT)
                val target = File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    cleanName
                )
                FileOutputStream(target).use { it.write(bytes) }
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Saved to Downloads/$cleanName", Toast.LENGTH_LONG).show()
                }
            }
        }
    }
}
