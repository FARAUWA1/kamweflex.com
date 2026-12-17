package com.kamweflex.app

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import com.google.firebase.messaging.FirebaseMessaging
import com.kamweflex.app.ui.KamweflexAppRoot

/**
 * Pure Native Kamweflex Android Activity.
 * Reads and syncs directly with production Firebase (Firestore, Auth, Storage, FCM)
 * and renders genuine Jetpack Compose UI matching the Kamweflex Spotify-styled website.
 * Music playback runs through the native Jetpack Media3 ExoPlayer Foreground Service.
 */
class MainActivity : ComponentActivity() {

    private val viewModel: KamweflexViewModel by viewModels()
    private var googleSignInClient: GoogleSignInClient? = null

    private val fcmAuthStateListener =
        com.google.firebase.auth.FirebaseAuth.AuthStateListener { firebaseAuth ->
            if (firebaseAuth.currentUser != null) refreshFcmToken()
        }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) {
                refreshFcmToken()
            }
        }

    private val googleSignInLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (result.resultCode != RESULT_OK) {
                viewModel.pushToast("Google sign-in was cancelled.", ToastTone.INFO)
                return@registerForActivityResult
            }
            try {
                val account = GoogleSignIn.getSignedInAccountFromIntent(result.data)
                    .getResult(ApiException::class.java)
                val token = account.idToken
                if (token.isNullOrBlank()) {
                    viewModel.pushToast(
                        "Google sign-in token is missing. Check Firebase OAuth configuration.",
                        ToastTone.ERROR
                    )
                } else {
                    viewModel.signInWithGoogleIdToken(token) { ok, message ->
                        if (!ok) {
                            viewModel.pushToast(message ?: "Google sign-in failed.", ToastTone.ERROR)
                        }
                    }
                }
            } catch (exception: ApiException) {
                viewModel.pushToast(
                    "Google sign-in failed (${exception.statusCode}).",
                    ToastTone.ERROR
                )
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )

        KamweflexFirebase.ensureInitialized(applicationContext)
        KamweflexFirebase.auth.addAuthStateListener(fcmAuthStateListener)
        KamweflexMediaCache.ensureInitialized(applicationContext)
        KamweflexPlaybackBus.connect(applicationContext)

        requestPushNotificationPermission()
        refreshFcmToken()

        val clientId = BuildConfig.FIREBASE_OAUTH_CLIENT_ID.trim()
        if (clientId.isNotEmpty()) {
            val options = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(clientId)
                .requestEmail()
                .build()
            googleSignInClient = GoogleSignIn.getClient(this, options)
        }

        setContent {
            KamweflexAppRoot(
                vm = viewModel,
                onGoogleSignInClick = { launchGoogleSignIn() },
                onOpenArtistStudio = { viewModel.navigateTo(KamweflexPage.ARTIST_STUDIO) }
            )
        }

        handleIntentNavigation(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntentNavigation(intent)
    }

    override fun onDestroy() {
        KamweflexFirebase.auth.removeAuthStateListener(fcmAuthStateListener)
        super.onDestroy()
    }

    override fun onResume() {
        super.onResume()
        // Re-save the FCM token after sign-in so devices that signed in after app launch register too.
        refreshFcmToken()
        val pendingRef = viewModel.pendingPaystackRef.value
        if (!pendingRef.isNullOrBlank()) {
            viewModel.verifyPendingPaystackDeposit(pendingRef)
        }
        viewModel.resumePendingAppInstallIfPermitted()
    }

    private fun launchGoogleSignIn() {
        val client = googleSignInClient
        if (client == null) {
            viewModel.pushToast("Google Sign-In is not configured for this build.", ToastTone.ERROR)
            return
        }
        runCatching {
            googleSignInLauncher.launch(client.signInIntent)
        }.onFailure {
            viewModel.pushToast("Google Sign-In unavailable on this device.", ToastTone.ERROR)
        }
    }

    private fun handleIntentNavigation(sourceIntent: Intent?) {
        if (sourceIntent == null) return
        if (sourceIntent.getBooleanExtra(KamweflexUpdateWorker.EXTRA_OPEN_APP_UPDATE, false)) {
            viewModel.openUpdateDialog()
            sourceIntent.removeExtra(KamweflexUpdateWorker.EXTRA_OPEN_APP_UPDATE)
        }
        val deepLink = sourceIntent.data
        if (deepLink != null) {
            viewModel.handleIncomingDeepLink(deepLink)
        }
        val notificationPage = sourceIntent.getStringExtra("deepLinkPage").orEmpty().trim()
        val notificationTrack = sourceIntent.getStringExtra("trackId")
            ?.takeIf { it.isNotBlank() }
            ?: sourceIntent.getStringExtra("relatedTrackId").orEmpty().trim()
        val notificationBroadcast = sourceIntent.getStringExtra("broadcastId")
            ?.takeIf { it.isNotBlank() }
            ?: sourceIntent.getStringExtra("relatedBroadcastId").orEmpty().trim()

        if (notificationBroadcast.isNotBlank()) {
            viewModel.joinLiveBroadcast(notificationBroadcast)
        } else if (notificationPage.isNotBlank()) {
            val targetPage = KamweflexPage.entries.firstOrNull {
                it.route.equals(notificationPage, ignoreCase = true)
            }
            if (targetPage != null) {
                viewModel.navigateTo(targetPage)
            }
        }
        if (notificationTrack.isNotBlank()) {
            val matched = viewModel.allTracks.value.firstOrNull { it.id == notificationTrack }
            if (matched != null) {
                viewModel.playTrack(matched, expandPlayer = !matched.isVideo)
            }
        }
    }

    private fun requestPushNotificationPermission() {
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            androidx.core.content.ContextCompat.checkSelfPermission(
                this,
                android.Manifest.permission.POST_NOTIFICATIONS
            ) != android.content.pm.PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermissionLauncher.launch(android.Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    private fun refreshFcmToken() {
        runCatching {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token ->
                    KamweflexFirebaseMessagingService.persistToken(applicationContext, token)
                }
        }
    }
}
