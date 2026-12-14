package com.kamweflex.app

import android.Manifest
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch

/**
 * Website-first Android shell. The trusted Kamweflex Firebase Hosting site supplies
 * the app interface; native Media3, FCM, Firebase auth, Paystack return verification,
 * and the existing APK updater remain owned by the Android layer.
 */
class MainActivity : ComponentActivity() {

    private val viewModel: KamweflexViewModel by viewModels()
    private var googleSignInClient: GoogleSignInClient? = null
    private var webView: WebView? = null
    private var nativeBridge: KamweflexWebBridge? = null
    private var pendingWebPermission: PermissionRequest? = null
    private var pendingFileChooser: android.webkit.ValueCallback<Array<Uri>>? = null
    private var lastUpdateDialogState: String = ""

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) refreshFcmToken()
            nativeBridge?.emitPushStatus()
        }

    private val webPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
            val request = pendingWebPermission
            pendingWebPermission = null
            if (request != null) {
                val allowed = result.values.all { it }
                if (allowed) request.grant(request.resources) else request.deny()
            }
        }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = pendingFileChooser
            pendingFileChooser = null
            if (callback != null) {
                val selected = if (result.resultCode == RESULT_OK) {
                    val data = result.data
                    when {
                        data?.clipData != null -> Array(data.clipData!!.itemCount) { index -> data.clipData!!.getItemAt(index).uri }
                        data?.data != null -> arrayOf(data.data!!)
                        else -> null
                    }
                } else null
                callback.onReceiveValue(selected)
            }
        }

    private val googleSignInLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode != RESULT_OK) {
                Toast.makeText(this, "Google sign-in was cancelled.", Toast.LENGTH_SHORT).show()
                return@registerForActivityResult
            }
            try {
                val account = GoogleSignIn.getSignedInAccountFromIntent(result.data)
                    .getResult(ApiException::class.java)
                val token = account.idToken
                if (token.isNullOrBlank()) {
                    Toast.makeText(this, "Google sign-in token is missing. Check Firebase OAuth configuration.", Toast.LENGTH_LONG).show()
                } else {
                    viewModel.signInWithGoogleIdToken(token) { ok, message ->
                        runOnUiThread {
                            Toast.makeText(
                                this,
                                if (ok) "Signed in successfully. Reload the page to refresh your session."
                                else (message ?: "Google sign-in failed."),
                                Toast.LENGTH_LONG
                            ).show()
                        }
                    }
                }
            } catch (exception: ApiException) {
                Toast.makeText(this, "Google sign-in failed (${exception.statusCode}).", Toast.LENGTH_LONG).show()
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )

        KamweflexFirebase.ensureInitialized(applicationContext)
        KamweflexMediaCache.ensureInitialized(applicationContext)
        KamweflexPlaybackBus.connect(applicationContext)

        requestPushNotificationPermission()
        refreshFcmToken()
        configureGoogleSignIn()
        createWebsiteInterface()
        handleIntentNavigation(intent)
        observeNativePlayback()
        observePlaybackCompletion()
        observeUpdateState()
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val view = webView
                if (view != null && view.canGoBack()) view.goBack() else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    private fun createWebsiteInterface() {
        val root = FrameLayout(this)
        val site = WebView(this)
        webView = site
        site.setBackgroundColor(Color.BLACK)
        site.settings.javaScriptEnabled = true
        site.settings.domStorageEnabled = true
        site.settings.databaseEnabled = true
        site.settings.mediaPlaybackRequiresUserGesture = false
        site.settings.javaScriptCanOpenWindowsAutomatically = true
        site.settings.setSupportMultipleWindows(true)
        site.settings.allowFileAccess = false
        site.settings.allowContentAccess = true
        site.settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(site, true)

        val trustedHost = Uri.parse(BuildConfig.KAMWEFLEX_MEDIA_BASE_URL).host.orEmpty()
        nativeBridge = KamweflexWebBridge(
            activity = this,
            webView = site,
            onGoogleSignInRequested = { launchGoogleSignIn() },
            onPushPermissionRequested = { requestPushNotificationPermission() }
        )

        // Inject the bridge before the first navigation. Android WebView exposes
        // JavascriptInterface objects to a page at navigation time; adding it only
        // from onPageStarted can be too late for the initial document.
        site.addJavascriptInterface(nativeBridge!!, "KamweflexNative")

        site.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "https" && uri.host.equals(trustedHost, ignoreCase = true)) return false
                if (uri.scheme == "http" || uri.scheme == "https") {
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                    return true
                }
                if (uri.scheme == "mailto" || uri.scheme == "tel") {
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                    return true
                }
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                val host = runCatching { Uri.parse(url).host }.getOrNull()
                if (!host.equals(trustedHost, ignoreCase = true)) {
                    // Never expose the native bridge to a non-Kamweflex document.
                    view.removeJavascriptInterface("KamweflexNative")
                }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                val host = runCatching { Uri.parse(url).host }.getOrNull()
                if (host.equals(trustedHost, ignoreCase = true)) {
                    // The page's React effects register the native event listeners after
                    // the document finishes loading. Retry the hello handshake briefly
                    // so the first playback snapshot and push status are not lost.
                    listOf(350L, 1_200L, 2_800L).forEach { delayMs ->
                        view.postDelayed({
                            val currentHost = runCatching { Uri.parse(view.url).host }.getOrNull()
                            if (currentHost.equals(trustedHost, ignoreCase = true)) {
                                view.evaluateJavascript(
                                    "if(window.KamweflexNative){window.KamweflexNative.postMessage(JSON.stringify({type:'hello'}));}",
                                    null
                                )
                            }
                        }, delayMs)
                    }
                    refreshFcmToken()
                }
            }
        }

        site.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: android.os.Message): Boolean {
                // Firebase Auth signInWithPopup requires a secondary WebView window.
                val popup = WebView(this@MainActivity)
                popup.settings.javaScriptEnabled = true
                popup.settings.domStorageEnabled = true
                popup.settings.javaScriptCanOpenWindowsAutomatically = true
                popup.settings.setSupportMultipleWindows(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(popup, true)
                popup.settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                popup.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(child: WebView, request: WebResourceRequest): Boolean {
                        val uri = request.url
                        return if (uri.scheme == "https" || uri.scheme == "http") false else {
                            runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                            true
                        }
                    }
                }
                popup.webChromeClient = this
                val transport = resultMsg.obj as WebView.WebViewTransport
                transport.webView = popup
                resultMsg.sendToTarget()
                (webView?.parent as? FrameLayout)?.addView(popup, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
                return true
            }

            override fun onCloseWindow(window: WebView) {
                (window.parent as? FrameLayout)?.removeView(window)
                window.stopLoading()
                window.destroy()
            }
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val requested = request.resources
                    val androidPermissions = mutableListOf<String>()
                    if (requested.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) androidPermissions.add(Manifest.permission.CAMERA)
                    if (requested.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) androidPermissions.add(Manifest.permission.RECORD_AUDIO)
                    val missing = androidPermissions.filter {
                        ContextCompat.checkSelfPermission(this@MainActivity, it) != PackageManager.PERMISSION_GRANTED
                    }
                    if (missing.isEmpty()) request.grant(requested)
                    else {
                        pendingWebPermission = request
                        webPermissionLauncher.launch(missing.toTypedArray())
                    }
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                if (pendingWebPermission === request) pendingWebPermission = null
            }

            override fun onShowFileChooser(
                view: WebView,
                filePathCallback: android.webkit.ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                pendingFileChooser?.onReceiveValue(null)
                pendingFileChooser = filePathCallback
                val intent = runCatching { fileChooserParams.createIntent() }.getOrElse {
                    Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                }
                return try {
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Throwable) {
                    pendingFileChooser = null
                    false
                }
            }
        }

        root.addView(site, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))

        // Keep the existing native updater reachable after replacing the old Compose drawer.
        val updateButton = Button(this).apply {
            text = "App Updates"
            textSize = 11f
            isAllCaps = false
            alpha = 0.92f
            setOnClickListener { viewModel.checkForAppUpdate(silent = false) }
        }
        val buttonParams = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.TOP or Gravity.END
        ).apply {
            topMargin = dp(8)
            marginEnd = dp(8)
        }
        root.addView(updateButton, buttonParams)
        setContentView(root)

        site.loadUrl(BuildConfig.KAMWEFLEX_MEDIA_BASE_URL.trimEnd('/') + "/")
    }

    private fun observeNativePlayback() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                KamweflexPlaybackBus.snapshot.collect {
                    nativeBridge?.emitPlaybackState()
                }
            }
        }
    }

    private fun observePlaybackCompletion() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                KamweflexPlaybackBus.completedTracks.collect { event ->
                    nativeBridge?.emitCompleted(event.track, event.durationSec)
                }
            }
        }
    }

    private fun observeUpdateState() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                viewModel.appUpdateState.collect { state ->
                    val key = state::class.java.simpleName + state.hashCode()
                    if (key == lastUpdateDialogState) return@collect
                    lastUpdateDialogState = key
                    when (state) {
                        is AppUpdateState.UpdateAvailable -> AlertDialog.Builder(this@MainActivity)
                            .setTitle("Kamweflex update available")
                            .setMessage("Version ${state.info.versionName} is ready to download.")
                            .setNegativeButton("Later", null)
                            .setPositiveButton("Download and install") { _, _ -> viewModel.startAppUpdateDownload() }
                            .show()
                        is AppUpdateState.ReadyToInstall -> AlertDialog.Builder(this@MainActivity)
                            .setTitle("Update ready")
                            .setMessage("Kamweflex ${state.info.versionName} is downloaded and ready to install.")
                            .setNegativeButton("Later", null)
                            .setPositiveButton("Install") { _, _ -> viewModel.startAppUpdateDownload() }
                            .show()
                        is AppUpdateState.NeedsInstallPermission -> AlertDialog.Builder(this@MainActivity)
                            .setTitle("Allow app installation")
                            .setMessage("Allow Kamweflex to install updates, then return to the app.")
                            .setNegativeButton("Later", null)
                            .setPositiveButton("Open settings") { _, _ -> viewModel.openInstallPermissionSettings() }
                            .show()
                        is AppUpdateState.Error -> AlertDialog.Builder(this@MainActivity)
                            .setTitle("App update")
                            .setMessage(state.message)
                            .setPositiveButton("OK", null)
                            .show()
                        else -> Unit
                    }
                }
            }
        }
    }

    private fun configureGoogleSignIn() {
        val clientId = BuildConfig.FIREBASE_OAUTH_CLIENT_ID.trim()
        if (clientId.isNotEmpty()) {
            val options = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(clientId)
                .requestEmail()
                .build()
            googleSignInClient = GoogleSignIn.getClient(this, options)
        }
    }

    private fun launchGoogleSignIn() {
        val client = googleSignInClient
        if (client == null) {
            Toast.makeText(this, "Google Sign-In is not configured for this build.", Toast.LENGTH_LONG).show()
            return
        }
        runCatching { googleSignInLauncher.launch(client.signInIntent) }
            .onFailure { Toast.makeText(this, "Google Sign-In unavailable on this device.", Toast.LENGTH_LONG).show() }
    }

    private fun handleIntentNavigation(sourceIntent: Intent?) {
        if (sourceIntent == null) return
        val deepLink = sourceIntent.data
        if (deepLink != null) {
            viewModel.handleIncomingDeepLink(deepLink)
            val trustedHost = Uri.parse(BuildConfig.KAMWEFLEX_MEDIA_BASE_URL).host.orEmpty()
            if (deepLink.scheme == "https" && deepLink.host.equals(trustedHost, ignoreCase = true)) {
                webView?.loadUrl(deepLink.toString())
            }
        }
        val notificationPage = sourceIntent.getStringExtra("deepLinkPage").orEmpty().trim()
        val notificationTrack = sourceIntent.getStringExtra("trackId")
            ?.takeIf { it.isNotBlank() }
            ?: sourceIntent.getStringExtra("relatedTrackId").orEmpty().trim()
        val notificationBroadcast = sourceIntent.getStringExtra("broadcastId")
            ?.takeIf { it.isNotBlank() }
            ?: sourceIntent.getStringExtra("relatedBroadcastId").orEmpty().trim()

        if (notificationBroadcast.isNotBlank()) {
            val url = Uri.parse(BuildConfig.KAMWEFLEX_MEDIA_BASE_URL).buildUpon()
                .appendQueryParameter("broadcastId", notificationBroadcast).build()
            webView?.loadUrl(url.toString())
        } else if (notificationPage.isNotBlank()) {
            val url = Uri.parse(BuildConfig.KAMWEFLEX_MEDIA_BASE_URL).buildUpon()
                .appendQueryParameter("page", notificationPage).build()
            webView?.loadUrl(url.toString())
        }
        if (notificationTrack.isNotBlank()) {
            val matched = viewModel.allTracks.value.firstOrNull { it.id == notificationTrack }
            if (matched != null) {
                KamweflexPlaybackBus.playTrack(matched, viewModel.allTracks.value.filter { it.id != matched.id && !it.isVideo })
            }
        }
    }

    private fun requestPushNotificationPermission() {
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            nativeBridge?.emitPushStatus()
        }
    }

    private fun refreshFcmToken() {
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                nativeBridge?.injectFcmToken(token)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntentNavigation(intent)
    }

    override fun onResume() {
        super.onResume()
        val pendingRef = viewModel.pendingPaystackRef.value
        if (!pendingRef.isNullOrBlank()) viewModel.verifyPendingPaystackDeposit(pendingRef)
        viewModel.resumePendingAppInstallIfPermitted()
    }

    override fun onDestroy() {
        pendingWebPermission?.deny()
        pendingWebPermission = null
        pendingFileChooser?.onReceiveValue(null)
        pendingFileChooser = null
        webView?.apply {
            removeJavascriptInterface("KamweflexNative")
            stopLoading()
            webChromeClient = null
            webViewClient = WebViewClient()
            destroy()
        }
        webView = null
        super.onDestroy()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
