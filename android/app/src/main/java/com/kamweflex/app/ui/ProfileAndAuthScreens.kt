package com.kamweflex.app.ui

import android.content.Intent
import android.content.ClipboardManager
import android.content.ClipData
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Dialpad
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Payment
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.kamweflex.app.AppUpdateState
import com.kamweflex.app.BuildConfig
import com.kamweflex.app.CoinEconomySettings
import com.kamweflex.app.DepositMethodOption
import com.kamweflex.app.KAMWEFLEX_DEPOSIT_METHODS
import com.kamweflex.app.KamweflexFirebase
import com.kamweflex.app.KamweflexPage
import com.kamweflex.app.KamweflexViewModel
import com.kamweflex.app.PaystackBankItem
import com.kamweflex.app.StudioJumpTarget
import com.kamweflex.app.ToastTone
import com.kamweflex.app.Track
import com.kamweflex.app.TransactionRecord
import com.kamweflex.app.UserNotificationItem
import com.kamweflex.app.UserPlaylist
import com.kamweflex.app.UserPrivateInfo
import com.kamweflex.app.UserPublicProfile
import com.kamweflex.app.didPaystackFallbackFromRequested
import com.kamweflex.app.formatNairaFromCoins
import kotlinx.coroutines.launch

@Composable
fun AuthSheetModal(
    vm: KamweflexViewModel,
    onDismiss: () -> Unit,
    onGoogleSignInClick: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    var mode by remember { mutableStateOf("signin") }
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var signUpAsArtist by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            color = palette.surface,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, palette.border, RoundedCornerShape(16.dp))
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = when (mode) {
                            "signup" -> "Join Kamweflex"
                            "reset" -> "Reset Password"
                            else -> "Sign In to Kamweflex"
                        },
                        color = palette.primaryAccent,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 18.sp
                    )
                    IconButton(onClick = onDismiss, modifier = Modifier.size(30.dp)) {
                        Icon(Icons.Default.Close, null, tint = palette.textMuted)
                    }
                }

                Spacer(Modifier.height(10.dp))
                if (mode == "signup") {
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it },
                        label = { Text("Display / Stage Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(8.dp))
                }

                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email Address") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                if (mode != "reset") {
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("Password") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                if (mode == "signup") {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Register as Creator / Artist", color = palette.textPrimary, fontSize = 13.sp)
                        Switch(checked = signUpAsArtist, onCheckedChange = { signUpAsArtist = it })
                    }
                }

                if (!errorMsg.isNullOrBlank()) {
                    Spacer(Modifier.height(8.dp))
                    Text(errorMsg!!, color = palette.danger, fontSize = 12.sp)
                }

                Spacer(Modifier.height(14.dp))
                Button(
                    enabled = !busy,
                    shape = RoundedCornerShape(50),
                    onClick = {
                        errorMsg = null
                        busy = true
                        when (mode) {
                            "signin" -> vm.signInWithEmail(email, password) { ok, err ->
                                busy = false
                                if (!ok) errorMsg = err
                            }
                            "signup" -> vm.registerWithEmail(
                                name.ifBlank { email.substringBefore("@") },
                                email,
                                password,
                                signUpAsArtist
                            ) { ok, err ->
                                busy = false
                                if (!ok) errorMsg = err
                            }
                            else -> vm.sendPasswordReset(email) { ok, msg ->
                                busy = false
                                if (ok) {
                                    vm.pushToast(msg, ToastTone.SUCCESS)
                                    mode = "signin"
                                } else errorMsg = msg
                            }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = palette.primaryAccent,
                        contentColor = Color.Black
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    if (busy) {
                        CircularProgressIndicator(color = Color.Black, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                    } else {
                        Text(
                            text = when (mode) {
                                "signup" -> "Create Account"
                                "reset" -> "Send Reset Link"
                                else -> "Sign In"
                            },
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                }

                if (mode != "reset") {
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = onGoogleSignInClick,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Continue with Google", color = palette.textPrimary, fontWeight = FontWeight.SemiBold)
                    }
                }

                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    TextButton(onClick = { mode = if (mode == "signup") "signin" else "signup"; errorMsg = null }) {
                        Text(
                            if (mode == "signup") "Already have account?" else "Create Account",
                            color = palette.primaryAccent,
                            fontSize = 12.sp
                        )
                    }
                    TextButton(onClick = { mode = "reset"; errorMsg = null }) {
                        Text("Forgot password?", color = palette.textMuted, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

private fun depositMethodIcon(methodId: String): ImageVector = when (methodId) {
    "card" -> Icons.Default.CreditCard
    "bank_transfer" -> Icons.Default.SwapHoriz
    "ussd" -> Icons.Default.Dialpad
    "bank" -> Icons.Default.AccountBalance
    "google_pay" -> Icons.Default.Payment
    "qr" -> Icons.Default.QrCode2
    else -> Icons.Default.Apps
}

private fun findBestMatchingBank(
    banks: List<PaystackBankItem>,
    savedBankCode: String?,
    savedBankName: String?
): PaystackBankItem? {
    if (banks.isEmpty()) return null
    val code = savedBankCode.orEmpty().trim()
    if (code.isNotEmpty()) {
        banks.firstOrNull { it.code.equals(code, ignoreCase = true) }?.let { return it }
    }
    val saved = savedBankName.orEmpty().filter(Char::isLetterOrDigit).lowercase()
    if (saved.isNotEmpty()) {
        banks.firstOrNull { bank ->
            val candidate = bank.name.filter(Char::isLetterOrDigit).lowercase()
            candidate == saved ||
                candidate.contains(saved) ||
                saved.contains(candidate) ||
                (saved.contains("uba") && candidate.contains("unitedbankforafrica")) ||
                (saved.contains("unitedbankforafrica") && candidate.contains("uba")) ||
                (saved.contains("gtb") && candidate.contains("guarantytrust")) ||
                (saved.contains("opay") && candidate.contains("opay")) ||
                (saved.contains("palmpay") && candidate.contains("palmpay"))
        }?.let { return it }
    }
    return banks.firstOrNull {
        it.name.contains("opay", ignoreCase = true) ||
            it.name.contains("access", ignoreCase = true)
    } ?: banks.firstOrNull()
}

@Composable
fun NigerianBankPickerDialog(
    banks: List<PaystackBankItem>,
    selectedBank: PaystackBankItem?,
    onRefresh: () -> Unit,
    onSelect: (PaystackBankItem) -> Unit,
    onDismiss: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    var query by remember { mutableStateOf("") }
    val filteredBanks = remember(banks, query) {
        val needle = query.trim().lowercase()
        if (needle.isEmpty()) banks
        else banks.filter {
            it.name.lowercase().contains(needle) || it.code.lowercase().contains(needle)
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)
    ) {
        Surface(
            color = palette.background,
            modifier = Modifier.fillMaxSize()
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .displayCutoutPadding()
                    .navigationBarsPadding()
                    .padding(14.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Select Nigerian Bank",
                            color = palette.textPrimary,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 18.sp
                        )
                        Text(
                            text = "${banks.size} live Paystack Nigerian banks",
                            color = palette.primaryAccent,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                    TextButton(onClick = onRefresh) {
                        Text("Refresh", color = palette.secondaryAccent, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textPrimary)
                    }
                }

                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    label = { Text("Search bank (OPay, GTBank, Access, UBA, PalmPay...)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(10.dp))

                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    if (filteredBanks.isEmpty()) {
                        item {
                            Text(
                                text = "No Nigerian bank matches \"$query\".",
                                color = palette.textMuted,
                                fontSize = 13.sp,
                                modifier = Modifier.padding(16.dp)
                            )
                        }
                    } else {
                        items(filteredBanks, key = { "${it.code}_${it.name}" }) { b ->
                            val isSelected = selectedBank?.code.equals(b.code, ignoreCase = true)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(if (isSelected) palette.primaryAccent.copy(alpha = 0.16f) else palette.surface)
                                    .border(
                                        1.dp,
                                        if (isSelected) palette.primaryAccent else palette.border.copy(alpha = 0.5f),
                                        RoundedCornerShape(10.dp)
                                    )
                                    .clickable {
                                        onSelect(b)
                                        onDismiss()
                                    }
                                    .padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = b.name,
                                    color = if (isSelected) palette.primaryAccent else palette.textPrimary,
                                    fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                    fontSize = 14.sp,
                                    modifier = Modifier.weight(1f)
                                )
                                if (isSelected) {
                                    Spacer(Modifier.width(8.dp))
                                    Icon(
                                        Icons.Default.Verified,
                                        contentDescription = "Selected",
                                        tint = palette.primaryAccent,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun WalletModal(
    vm: KamweflexViewModel,
    profile: UserPublicProfile?,
    privateInfo: UserPrivateInfo?,
    economy: CoinEconomySettings,
    banks: List<PaystackBankItem>,
    transactions: List<TransactionRecord>,
    pendingRef: String?,
    initialTab: String = "deposit",
    jumpNonce: Long = 0L,
    onDismiss: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val walletListState = rememberLazyListState()

    var tab by remember(initialTab, jumpNonce) { mutableStateOf(initialTab) }

    // 2-step Deposit state (Amount -> Method -> Checkout) matching Web Paystack UX
    val minDepositNaira = remember(economy.minDepositCoins, economy.nairaPerCoin) {
        maxOf(100, (economy.minDepositCoins * maxOf(0.01, economy.nairaPerCoin)).toInt())
    }
    var depositStep by remember { mutableStateOf("amount") } // "amount" | "method" | "checkout"
    var depositAmountNairaText by remember { mutableStateOf("1000") }
    var selectedMethodId by remember { mutableStateOf("card") }
    var launchingMethodId by remember { mutableStateOf<String?>(null) }
    var activeCheckoutUrl by remember { mutableStateOf("") }
    var activeFallbackNotice by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(initialTab, jumpNonce) {
        tab = initialTab
        if (initialTab == "deposit" && activeCheckoutUrl.isBlank()) {
            depositStep = "amount"
        }
        walletListState.animateScrollToItem(0)
    }

    fun openExternalCheckoutUrl(url: String) {
        val parsed = runCatching { Uri.parse(url) }.getOrNull()
        if (parsed == null || parsed.scheme != "https" || parsed.host.isNullOrBlank()) {
            vm.pushToast("Paystack returned an invalid secure checkout link. Please retry.", ToastTone.ERROR)
            return
        }
        runCatching {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(context, parsed)
        }.onFailure {
            runCatching {
                val browserIntent = Intent(Intent.ACTION_VIEW, parsed).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                }
                context.startActivity(Intent.createChooser(browserIntent, "Complete Paystack payment"))
            }.onFailure {
                vm.pushToast("No browser is available. Copy the secure payment link and open it in a browser.", ToastTone.WARNING)
            }
        }
    }

    fun launchDepositMethod(method: DepositMethodOption, amountNaira: Double) {
        if (busy || amountNaira < minDepositNaira) return
        selectedMethodId = method.id
        launchingMethodId = method.id
        busy = true
        activeFallbackNotice = ""
        vm.startPaystackDepositForMethod(amountNaira, method.channels) { res ->
            busy = false
            launchingMethodId = null
            if (res.ok && res.authorizationUrl.isNotBlank()) {
                val fellBack = didPaystackFallbackFromRequested(method.channels, res.effectiveChannels)
                if (fellBack) {
                    val notice = if (method.id == "google_pay") {
                        "Google Pay is not activated on this Paystack NGN merchant yet — opened Paystack Checkout so you can pay by Card or Transfer."
                    } else {
                        "${method.title} is unavailable on this Paystack account right now — opened Paystack Checkout."
                    }
                    activeFallbackNotice = notice
                    vm.pushToast(notice, ToastTone.WARNING)
                }
                activeCheckoutUrl = res.authorizationUrl
                depositStep = "checkout"
                openExternalCheckoutUrl(res.authorizationUrl)
            } else {
                vm.pushToast(res.error.ifBlank { "Failed to launch ${method.title}." }, ToastTone.ERROR)
            }
        }
    }

    // Withdrawal state with ALL Nigerian banks + Automatic Paystack Account Resolution
    var withdrawCoinsText by remember(economy.minimumWithdrawalCoins) {
        mutableStateOf(economy.minimumWithdrawalCoins.toInt().toString())
    }
    var selectedBank by remember(banks, privateInfo?.bankCode, privateInfo?.bankName) {
        mutableStateOf(findBestMatchingBank(banks, privateInfo?.bankCode, privateInfo?.bankName))
    }
    var bankPickerOpen by remember { mutableStateOf(false) }
    var accountNumber by remember(privateInfo?.bankAccountNumber) {
        mutableStateOf(privateInfo?.bankAccountNumber.orEmpty().filter(Char::isDigit).take(10))
    }
    var resolvedAccountName by remember { mutableStateOf("") }
    var resolvingAccount by remember { mutableStateOf(false) }
    var resolveError by remember { mutableStateOf("") }
    var resolveAttemptNonce by remember { mutableStateOf(0) }

    // Background polling while Paystack Custom Tab checkout session is open
    androidx.compose.runtime.LaunchedEffect(pendingRef, depositStep) {
        val cleanRef = pendingRef.orEmpty().trim()
        if (depositStep == "checkout" && cleanRef.isNotBlank()) {
            repeat(80) {
                kotlinx.coroutines.delay(2500L)
                val credited = vm.pollPaystackStatusAndCredit(cleanRef)
                if (credited) {
                    depositStep = "amount"
                    activeCheckoutUrl = ""
                    tab = "history"
                    return@LaunchedEffect
                }
            }
        }
    }

    // Automatic Paystack NUBAN account verification whenever bank + 10-digit account change
    androidx.compose.runtime.LaunchedEffect(accountNumber, selectedBank?.code, resolveAttemptNonce) {
        val cleanAcct = accountNumber.filter(Char::isDigit)
        val bank = selectedBank
        if (cleanAcct.length != 10 || bank == null || bank.code.isBlank()) {
            resolvingAccount = false
            resolvedAccountName = ""
            resolveError = ""
            return@LaunchedEffect
        }
        resolvingAccount = true
        resolvedAccountName = ""
        resolveError = ""
        val r = vm.paymentEngine.resolveBankAccount(cleanAcct, bank.code)
        if (accountNumber == cleanAcct && selectedBank?.code == bank.code) {
            resolvingAccount = false
            if (r.ok && r.accountName.isNotBlank()) {
                resolvedAccountName = r.accountName
                resolveError = ""
            } else {
                resolvedAccountName = ""
                resolveError = r.error.ifBlank { "Could not verify this account number with ${bank.name}." }
            }
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)
    ) {
        Surface(
            color = palette.background,
            modifier = Modifier.fillMaxSize()
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .displayCutoutPadding()
                    .navigationBarsPadding()
                    .padding(14.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.AccountBalanceWallet, null, tint = palette.secondaryAccent)
                        Spacer(Modifier.width(8.dp))
                        Text("KFX Wallet", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Default.Close, null, tint = palette.textPrimary)
                    }
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(palette.surface)
                        .padding(14.dp)
                ) {
                    Text("Available Balance", color = palette.textMuted, fontSize = 12.sp)
                    Text(
                        text = "${(profile?.kmCoins ?: 0.0).toInt()} KM Coins",
                        color = palette.secondaryAccent,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 26.sp
                    )
                    Text(
                        text = "Value: ${formatNairaFromCoins(profile?.kmCoins ?: 0.0, economy.nairaPerCoin)} (1 KM = ₦${economy.nairaPerCoin.toInt()})",
                        color = palette.primaryAccent,
                        fontSize = 12.sp
                    )
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf("deposit" to "Deposit", "withdraw" to "Withdraw", "history" to "History").forEach { (id, label) ->
                        val active = tab == id
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(50))
                                .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                .clickable {
                                    tab = id
                                    scope.launch { walletListState.animateScrollToItem(0) }
                                }
                                .padding(vertical = 9.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(label, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }

                LazyColumn(
                    state = walletListState,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    when (tab) {
                        "deposit" -> {
                            val cleanNaira = depositAmountNairaText.filter(Char::isDigit).toDoubleOrNull() ?: 0.0
                            val estimatedCoins = if (cleanNaira > 0.0) {
                                (cleanNaira / maxOf(0.01, economy.nairaPerCoin)).toInt()
                            } else 0
                            val selectedMethod = KAMWEFLEX_DEPOSIT_METHODS.firstOrNull { it.id == selectedMethodId }
                                ?: KAMWEFLEX_DEPOSIT_METHODS.first()

                            when (depositStep) {
                                "amount" -> {
                                    item {
                                        Text(
                                            text = "Step 1 · Enter Amount to Deposit (₦)",
                                            color = palette.textPrimary,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp
                                        )
                                        Spacer(Modifier.height(8.dp))
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                                            listOf(500, 1000, 2500, 5000, 10000).forEach { pack ->
                                                val chosen = depositAmountNairaText == pack.toString()
                                                Box(
                                                    modifier = Modifier
                                                        .weight(1f)
                                                        .clip(RoundedCornerShape(50))
                                                        .background(if (chosen) palette.primaryAccent.copy(alpha = 0.2f) else palette.surfaceElevated)
                                                        .border(
                                                            1.dp,
                                                            if (chosen) palette.primaryAccent else palette.border,
                                                            RoundedCornerShape(50)
                                                        )
                                                        .clickable { depositAmountNairaText = pack.toString() }
                                                        .padding(vertical = 7.dp),
                                                    contentAlignment = Alignment.Center
                                                ) {
                                                    Text(
                                                        text = "₦$pack",
                                                        fontSize = 11.sp,
                                                        fontWeight = FontWeight.Bold,
                                                        color = if (chosen) palette.primaryAccent else palette.secondaryAccent,
                                                        maxLines = 1
                                                    )
                                                }
                                            }
                                        }
                                    }
                                    item {
                                        OutlinedTextField(
                                            value = depositAmountNairaText,
                                            onValueChange = { depositAmountNairaText = it.filter(Char::isDigit).take(8) },
                                            label = { Text("Deposit Amount in Naira (Min ₦$minDepositNaira)") },
                                            singleLine = true,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                        Spacer(Modifier.height(8.dp))
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(palette.surface)
                                                .padding(12.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("You will receive:", color = palette.textMuted, fontSize = 13.sp)
                                            Text("+$estimatedCoins KM Coins", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                                        }
                                        Spacer(Modifier.height(12.dp))
                                        Button(
                                            enabled = cleanNaira >= minDepositNaira,
                                            shape = RoundedCornerShape(50),
                                            onClick = {
                                                depositStep = "method"
                                                scope.launch { walletListState.animateScrollToItem(0) }
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text("Continue to Deposit", fontWeight = FontWeight.ExtraBold)
                                        }
                                    }
                                }

                                "method" -> {
                                    item {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(palette.surface)
                                                .padding(12.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Column {
                                                Text("Deposit Total", color = palette.textMuted, fontSize = 11.sp)
                                                Text(
                                                    text = "₦${cleanNaira.toInt()} (+$estimatedCoins KM)",
                                                    color = palette.secondaryAccent,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    fontSize = 16.sp
                                                )
                                            }
                                            TextButton(
                                                enabled = !busy,
                                                onClick = { depositStep = "amount" }
                                            ) {
                                                Text("Change Amount", color = palette.primaryAccent, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                            }
                                        }
                                    }
                                    item {
                                        Text(
                                            text = "Select Deposit Method",
                                            color = palette.textPrimary,
                                            fontWeight = FontWeight.ExtraBold,
                                            fontSize = 15.sp
                                        )
                                        Text(
                                            text = "Tap any method below to open that exact payment screen immediately.",
                                            color = palette.textMuted,
                                            fontSize = 11.sp
                                        )
                                        Spacer(Modifier.height(8.dp))
                                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                            KAMWEFLEX_DEPOSIT_METHODS.forEach { method ->
                                                val isLaunching = launchingMethodId == method.id
                                                val chosen = method.id == selectedMethodId
                                                Row(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .clip(RoundedCornerShape(12.dp))
                                                        .background(
                                                            if (isLaunching || chosen) palette.primaryAccent.copy(alpha = 0.14f)
                                                            else palette.surface
                                                        )
                                                        .border(
                                                            1.dp,
                                                            if (isLaunching || chosen) palette.primaryAccent else palette.border,
                                                            RoundedCornerShape(12.dp)
                                                        )
                                                        .clickable(enabled = !busy) {
                                                            launchDepositMethod(method, cleanNaira)
                                                        }
                                                        .padding(horizontal = 12.dp, vertical = 12.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(38.dp)
                                                            .clip(RoundedCornerShape(10.dp))
                                                            .background(
                                                                if (isLaunching || chosen) palette.primaryAccent.copy(alpha = 0.22f)
                                                                else palette.surfaceElevated
                                                            ),
                                                        contentAlignment = Alignment.Center
                                                    ) {
                                                        Icon(
                                                            imageVector = depositMethodIcon(method.id),
                                                            contentDescription = method.title,
                                                            tint = if (isLaunching || chosen) palette.primaryAccent else palette.secondaryAccent,
                                                            modifier = Modifier.size(20.dp)
                                                        )
                                                    }
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Text(
                                                            text = method.title,
                                                            color = if (isLaunching || chosen) palette.primaryAccent else palette.textPrimary,
                                                            fontWeight = FontWeight.Bold,
                                                            fontSize = 14.sp
                                                        )
                                                        Text(
                                                            text = if (isLaunching) "Opening ${method.title}..." else method.subtitle,
                                                            color = if (isLaunching) palette.secondaryAccent else palette.textMuted,
                                                            fontSize = 11.sp
                                                        )
                                                    }
                                                    if (isLaunching) {
                                                        CircularProgressIndicator(
                                                            color = palette.primaryAccent,
                                                            strokeWidth = 2.dp,
                                                            modifier = Modifier.size(18.dp)
                                                        )
                                                    } else {
                                                        Icon(
                                                            imageVector = Icons.Default.ChevronRight,
                                                            contentDescription = "Open ${method.title}",
                                                            tint = if (chosen) palette.primaryAccent else palette.textMuted,
                                                            modifier = Modifier.size(20.dp)
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }

                                else -> {
                                    item {
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(palette.surface)
                                                .padding(16.dp),
                                            horizontalAlignment = Alignment.CenterHorizontally,
                                            verticalArrangement = Arrangement.spacedBy(10.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(46.dp)
                                                    .clip(RoundedCornerShape(12.dp))
                                                    .background(palette.primaryAccent.copy(alpha = 0.16f)),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Icon(
                                                    imageVector = depositMethodIcon(selectedMethod.id),
                                                    contentDescription = selectedMethod.title,
                                                    tint = palette.primaryAccent,
                                                    modifier = Modifier.size(24.dp)
                                                )
                                            }
                                            CircularProgressIndicator(color = palette.primaryAccent, modifier = Modifier.size(24.dp))
                                            Text(
                                                text = "Completing ${selectedMethod.title}...",
                                                color = palette.textPrimary,
                                                fontWeight = FontWeight.ExtraBold,
                                                fontSize = 15.sp
                                            )
                                            Text(
                                                text = "${selectedMethod.checkoutHint} Once payment succeeds, +$estimatedCoins KM Coins will credit automatically.",
                                                color = palette.textMuted,
                                                fontSize = 12.sp
                                            )
                                            if (activeFallbackNotice.isNotBlank()) {
                                                Box(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .clip(RoundedCornerShape(8.dp))
                                                        .background(palette.secondaryAccent.copy(alpha = 0.12f))
                                                        .border(1.dp, palette.secondaryAccent.copy(alpha = 0.45f), RoundedCornerShape(8.dp))
                                                        .padding(10.dp)
                                                ) {
                                                    Text(
                                                        text = activeFallbackNotice,
                                                        color = palette.secondaryAccent,
                                                        fontSize = 11.sp,
                                                        fontWeight = FontWeight.Medium
                                                    )
                                                }
                                            }
                                            if (activeCheckoutUrl.isNotBlank()) {
                                                Button(
                                                    onClick = { openExternalCheckoutUrl(activeCheckoutUrl) },
                                                    shape = RoundedCornerShape(50),
                                                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                                    modifier = Modifier.fillMaxWidth()
                                                ) {
                                                    Text("Open ${selectedMethod.title} Again", fontWeight = FontWeight.ExtraBold)
                                                }
                                                OutlinedButton(
                                                    onClick = {
                                                        val copied = runCatching {
                                                            val clipboard = context.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                                                ?: error("Clipboard unavailable")
                                                            clipboard.setPrimaryClip(ClipData.newPlainText("Kamweflex Paystack checkout", activeCheckoutUrl))
                                                        }.isSuccess
                                                        vm.pushToast(
                                                            if (copied) "Secure payment link copied. Open it in your browser to continue." else "Could not access clipboard. Please reopen checkout.",
                                                            if (copied) ToastTone.SUCCESS else ToastTone.WARNING
                                                        )
                                                    },
                                                    shape = RoundedCornerShape(50),
                                                    modifier = Modifier.fillMaxWidth()
                                                ) {
                                                    Text("Copy Secure Payment Link", color = palette.secondaryAccent, fontWeight = FontWeight.Bold)
                                                }
                                            }
                                            OutlinedButton(
                                                onClick = { vm.verifyPendingPaystackDeposit() },
                                                shape = RoundedCornerShape(50),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Text("Check Payment Status", color = palette.secondaryAccent, fontWeight = FontWeight.Bold)
                                            }
                                            TextButton(onClick = {
                                                depositStep = "method"
                                                activeCheckoutUrl = ""
                                                activeFallbackNotice = ""
                                            }) {
                                                Text("Choose Another Payment Method", color = palette.textMuted, fontSize = 12.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        "withdraw" -> {
                            item {
                                Text(
                                    text = "Bank (${banks.size} live Nigerian banks on Paystack)",
                                    color = palette.textMuted,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                                Spacer(Modifier.height(4.dp))
                                OutlinedButton(
                                    onClick = {
                                        if (banks.size < 30) vm.refreshBanksList()
                                        bankPickerOpen = true
                                    },
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = selectedBank?.name ?: "Tap to choose Nigerian bank",
                                        color = palette.textPrimary,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                                Spacer(Modifier.height(10.dp))
                                OutlinedTextField(
                                    value = accountNumber,
                                    onValueChange = {
                                        accountNumber = it.filter(Char::isDigit).take(10)
                                    },
                                    label = { Text("10-Digit Bank Account Number (Auto-Verifies)") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )

                                Spacer(Modifier.height(8.dp))
                                when {
                                    resolvingAccount -> {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(palette.surface)
                                                .padding(horizontal = 12.dp, vertical = 10.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            CircularProgressIndicator(
                                                color = palette.primaryAccent,
                                                strokeWidth = 2.dp,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(Modifier.width(10.dp))
                                            Text(
                                                text = "Verifying account holder with Paystack...",
                                                color = palette.textMuted,
                                                fontSize = 12.sp
                                            )
                                        }
                                    }
                                    resolvedAccountName.isNotBlank() -> {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(palette.primaryAccent.copy(alpha = 0.14f))
                                                .border(1.dp, palette.primaryAccent.copy(alpha = 0.5f), RoundedCornerShape(8.dp))
                                                .padding(horizontal = 12.dp, vertical = 10.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                                            Spacer(Modifier.width(8.dp))
                                            Column {
                                                Text("Paystack Verified Account", color = palette.primaryAccent, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                                Text(resolvedAccountName, color = palette.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                                            }
                                        }
                                    }
                                    resolveError.isNotBlank() -> {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(palette.danger.copy(alpha = 0.14f))
                                                .padding(horizontal = 12.dp, vertical = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text(
                                                text = resolveError,
                                                color = palette.danger,
                                                fontSize = 12.sp,
                                                modifier = Modifier.weight(1f)
                                            )
                                            TextButton(onClick = { resolveAttemptNonce++ }) {
                                                Text("Retry", color = palette.secondaryAccent, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                            }
                                        }
                                    }
                                }

                                Spacer(Modifier.height(10.dp))
                                val coinsNum = withdrawCoinsText.toDoubleOrNull() ?: 0.0
                                OutlinedTextField(
                                    value = withdrawCoinsText,
                                    onValueChange = { withdrawCoinsText = it.filter(Char::isDigit) },
                                    label = { Text("KM Coins to Withdraw (Min ${economy.minimumWithdrawalCoins.toInt()})") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                if (coinsNum > 0.0) {
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = "Payout Value: ${formatNairaFromCoins(coinsNum, economy.nairaPerCoin)}",
                                        color = palette.secondaryAccent,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                                Spacer(Modifier.height(10.dp))
                                Button(
                                    enabled = !busy &&
                                        !resolvingAccount &&
                                        selectedBank != null &&
                                        resolvedAccountName.isNotBlank() &&
                                        accountNumber.length == 10,
                                    shape = RoundedCornerShape(50),
                                    onClick = {
                                        val bank = selectedBank ?: return@Button
                                        val coins = withdrawCoinsText.toDoubleOrNull() ?: 0.0
                                        busy = true
                                        vm.submitValidatedWithdrawal(
                                            coins = coins,
                                            bankName = bank.name,
                                            bankCode = bank.code,
                                            accountNumber = accountNumber.trim(),
                                            accountName = resolvedAccountName
                                        ) { ok, _ ->
                                            busy = false
                                            if (ok) tab = "history"
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.secondaryAccent, contentColor = Color.Black),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Submit Payout Request", fontWeight = FontWeight.ExtraBold)
                                }
                            }
                        }

                        else -> {
                            items(transactions, key = { it.id }) { tx ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(palette.surface)
                                        .padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${tx.type.uppercase()} · ${tx.status}", color = palette.primaryAccent, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                        Text(tx.description, color = palette.textMuted, fontSize = 11.sp)
                                    }
                                    Text(
                                        text = "${tx.amountCoins.toInt()} KM",
                                        color = palette.secondaryAccent,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 14.sp
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (bankPickerOpen) {
        NigerianBankPickerDialog(
            banks = banks,
            selectedBank = selectedBank,
            onRefresh = { vm.refreshBanksList() },
            onSelect = { bank -> selectedBank = bank },
            onDismiss = { bankPickerOpen = false }
        )
    }
}

@Composable
fun ProfileScreen(
    vm: KamweflexViewModel,
    profile: UserPublicProfile?,
    privateInfo: UserPrivateInfo?,
    notifications: List<UserNotificationItem>
) {
    val palette = LocalKamweflexColors.current
    val scope = rememberCoroutineScope()
    val banks by vm.banksList.collectAsState()
    val appUpdateState by vm.appUpdateState.collectAsState()

    androidx.compose.runtime.LaunchedEffect(Unit) {
        if (banks.size < 30) {
            vm.refreshBanksList()
        }
    }

    if (profile == null) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(palette.background)
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("Sign in to sync your Favorites, Playlists, Wallet, and Artist Studio.", color = palette.textPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(14.dp))
            Button(
                onClick = { vm.openAuthModal(true) },
                shape = RoundedCornerShape(50),
                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
            ) {
                Text("Sign In / Join Kamweflex", fontWeight = FontWeight.ExtraBold)
            }
            Spacer(Modifier.height(12.dp))
            OutlinedButton(
                onClick = { vm.checkForAppUpdate(silent = false) },
                shape = RoundedCornerShape(50)
            ) {
                Icon(Icons.Default.Sync, contentDescription = null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(6.dp))
                Text("Check GitHub Update (v${BuildConfig.VERSION_NAME})", color = palette.textPrimary, fontSize = 12.sp)
            }
        }
        return
    }

    var displayName by remember(profile.uid) { mutableStateOf(profile.displayName) }
    var stageName by remember(profile.uid) { mutableStateOf(profile.stageName) }
    var bio by remember(profile.uid) { mutableStateOf(profile.bio) }
    var country by remember(profile.uid) { mutableStateOf(profile.country) }
    var genre by remember(profile.uid) { mutableStateOf(profile.genre) }
    var phone by remember(privateInfo?.phoneNumber) { mutableStateOf(privateInfo?.phoneNumber.orEmpty()) }
    var selectedBank by remember(banks, privateInfo?.bankCode, privateInfo?.bankName) {
        mutableStateOf(findBestMatchingBank(banks, privateInfo?.bankCode, privateInfo?.bankName))
    }
    var bankPickerOpen by remember { mutableStateOf(false) }
    var accNumber by remember(privateInfo?.bankAccountNumber) {
        mutableStateOf(privateInfo?.bankAccountNumber.orEmpty().filter(Char::isDigit).take(10))
    }
    var accName by remember(privateInfo?.bankAccountName) { mutableStateOf(privateInfo?.bankAccountName.orEmpty()) }
    var resolvingAcc by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }

    androidx.compose.runtime.LaunchedEffect(accNumber, selectedBank?.code) {
        val clean = accNumber.filter(Char::isDigit)
        val bank = selectedBank
        if (clean.length == 10 && bank != null && bank.code.isNotBlank()) {
            resolvingAcc = true
            val res = vm.paymentEngine.resolveBankAccount(clean, bank.code)
            if (accNumber == clean && selectedBank?.code == bank.code) {
                resolvingAcc = false
                if (res.ok && res.accountName.isNotBlank()) {
                    accName = res.accountName
                }
            }
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
    ) {
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(palette.surface)
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(profile.effectiveName, color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                        if (profile.artistVerified) {
                            Spacer(Modifier.width(5.dp))
                            Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                        }
                    }
                    Text(profile.role.uppercase(), color = palette.secondaryAccent, fontSize = 12.sp)
                }
                IconButton(onClick = { vm.signOut() }) {
                    Icon(Icons.Default.Logout, contentDescription = "Sign Out", tint = palette.danger)
                }
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = { vm.jumpToWallet("deposit") },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(containerColor = palette.surfaceElevated, contentColor = palette.textPrimary),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Wallet & Deposit", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                    Button(
                        onClick = { vm.jumpToWallet("withdraw") },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0EA5E9), contentColor = Color.White),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Withdraw Funds", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = { vm.jumpToStudio(StudioJumpTarget.RELEASES) },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Artist Studio", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    }
                    Button(
                        onClick = { vm.jumpToStudio(StudioJumpTarget.UPLOAD) },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(containerColor = palette.secondaryAccent, contentColor = Color.Black),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Upload Track", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                    }
                }
            }
        }

        if (profile.isPrivilegedAdmin) {
            item {
                OutlinedButton(
                    onClick = { vm.navigateTo(KamweflexPage.ADMIN_CENTER) },
                    shape = RoundedCornerShape(50),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Open Admin Moderation Center", color = palette.primaryAccent, fontWeight = FontWeight.Bold)
                }
            }
        }

        item {
            Text("Account & Payout Settings", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = displayName, onValueChange = { displayName = it }, label = { Text("Display Name") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = stageName, onValueChange = { stageName = it }, label = { Text("Stage Name") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = bio, onValueChange = { bio = it }, label = { Text("Bio") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = country, onValueChange = { country = it }, label = { Text("Country") }, modifier = Modifier.weight(1f))
                OutlinedTextField(value = genre, onValueChange = { genre = it }, label = { Text("Genre") }, modifier = Modifier.weight(1f))
            }
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone Number") }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            OutlinedButton(
                onClick = { bankPickerOpen = true },
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "Bank: ${selectedBank?.name ?: privateInfo?.bankName?.ifBlank { null } ?: "Tap to select Nigerian bank"}",
                    color = palette.textPrimary,
                    fontWeight = FontWeight.SemiBold
                )
            }
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(
                value = accNumber,
                onValueChange = { accNumber = it.filter(Char::isDigit).take(10) },
                label = { Text("10-Digit Account Number") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(
                value = if (resolvingAcc) "Verifying with Paystack..." else accName,
                onValueChange = {},
                readOnly = true,
                label = { Text("Verified Account Name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            Button(
                enabled = !saving,
                shape = RoundedCornerShape(50),
                onClick = {
                    saving = true
                    scope.launch {
                        val bName = selectedBank?.name ?: privateInfo?.bankName.orEmpty()
                        val bCode = selectedBank?.code ?: privateInfo?.bankCode.orEmpty()
                        val res = vm.repository.saveProfileAndBankDetails(
                            displayName, stageName, bio, country, genre, phone, bName, accNumber, accName, bCode
                        )
                        saving = false
                        if (res.isSuccess) vm.pushToast("Profile synced across Android & Web!", ToastTone.SUCCESS)
                        else vm.pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.ERROR)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (saving) "Saving..." else "Save Profile Changes", fontWeight = FontWeight.ExtraBold)
            }
        }

        item {
            val hasUpdateReady = appUpdateState is AppUpdateState.UpdateAvailable ||
                appUpdateState is AppUpdateState.ReadyToInstall ||
                appUpdateState is AppUpdateState.NeedsInstallPermission ||
                appUpdateState is AppUpdateState.InstallerLaunched ||
                appUpdateState is AppUpdateState.Downloading
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(palette.surface)
                    .border(
                        1.dp,
                        if (hasUpdateReady) palette.primaryAccent.copy(alpha = 0.65f) else palette.border,
                        RoundedCornerShape(12.dp)
                    )
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Sync, contentDescription = null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("App Updates (GitHub Sync)", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }
                    Text(
                        text = "v${BuildConfig.VERSION_NAME}",
                        color = palette.textMuted,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                val statusSummary = when (val st = appUpdateState) {
                    is AppUpdateState.Checking -> "Checking GitHub for the latest APK..."
                    is AppUpdateState.UpToDate -> "You are running the latest build (v${st.info.versionName})."
                    is AppUpdateState.UpdateAvailable -> "New GitHub build v${st.info.versionName} is ready to update in-place."
                    is AppUpdateState.Downloading -> "Downloading update (${(st.progress * 100).toInt()}%)..."
                    is AppUpdateState.ReadyToInstall,
                    is AppUpdateState.InstallerLaunched -> "Downloaded APK ready to install over your current app."
                    is AppUpdateState.NeedsInstallPermission -> "Grant 'Install unknown apps' to finish updating."
                    is AppUpdateState.Error -> st.message
                    AppUpdateState.Idle -> "Installs updates pushed to GitHub without uninstalling your app."
                }
                Text(statusSummary, color = palette.textMuted, fontSize = 12.sp)
                Button(
                    onClick = {
                        if (hasUpdateReady) vm.openUpdateDialog() else vm.checkForAppUpdate(silent = false)
                    },
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (hasUpdateReady) palette.primaryAccent else palette.surfaceElevated,
                        contentColor = if (hasUpdateReady) Color.Black else palette.textPrimary
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = when {
                            appUpdateState is AppUpdateState.Checking -> "Checking GitHub..."
                            hasUpdateReady -> "Open Update Installer"
                            else -> "Check for GitHub Update"
                        },
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp
                    )
                }
            }
        }

        if (notifications.isNotEmpty()) {
            item {
                Text("Notifications Inbox", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            }
            items(notifications.take(12), key = { it.id }) { n ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(palette.surface)
                        .clickable(enabled = n.deepLinkPage != "live_invite") {
                            scope.launch { vm.repository.markNotificationRead(n.id) }
                        }
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Notifications, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(n.title, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(n.body, color = palette.textMuted, fontSize = 11.sp)
                        }
                    }
                    if (n.deepLinkPage == "live_invite" && n.relatedTrackId.isNotBlank() && !n.read) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = { vm.respondToPrivateLiveInvitation(n.relatedTrackId, n.id, false) },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Decline", fontSize = 11.sp)
                            }
                            Button(
                                onClick = { vm.respondToPrivateLiveInvitation(n.relatedTrackId, n.id, true) },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                            ) {
                                Text("Accept & Join", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }

        item { Spacer(Modifier.height(100.dp)) }
    }

    if (bankPickerOpen) {
        NigerianBankPickerDialog(
            banks = banks,
            selectedBank = selectedBank,
            onRefresh = { vm.refreshBanksList() },
            onSelect = { bank -> selectedBank = bank },
            onDismiss = { bankPickerOpen = false }
        )
    }
}

@Composable
fun PlaylistPickerDialog(
    track: Track,
    playlists: List<UserPlaylist>,
    vm: KamweflexViewModel,
    onDismiss: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    val scope = rememberCoroutineScope()
    var newName by remember { mutableStateOf("") }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            color = palette.surface,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, palette.border, RoundedCornerShape(16.dp))
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("Save \"${track.title}\" to Playlist", color = palette.primaryAccent, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(Modifier.height(10.dp))
                playlists.forEach { pl ->
                    val included = pl.trackIds.contains(track.id)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .clickable {
                                scope.launch {
                                    vm.repository.toggleTrackInPlaylist(pl.id, track.id)
                                }
                            }
                            .padding(vertical = 8.dp, horizontal = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(pl.name, color = palette.textPrimary, fontSize = 14.sp)
                        Text(if (included) "Saved ✓" else "+ Add", color = if (included) palette.primaryAccent else palette.textMuted, fontSize = 12.sp)
                    }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = newName,
                    onValueChange = { newName = it },
                    placeholder = { Text("Create new playlist") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(8.dp))
                Button(
                    shape = RoundedCornerShape(50),
                    onClick = {
                        val clean = newName.trim()
                        if (clean.isNotEmpty()) {
                            scope.launch {
                                if (vm.repository.createPlaylist(clean, track.id)) {
                                    vm.pushToast("Created \"$clean\" with \"${track.title}\"!", ToastTone.SUCCESS)
                                    onDismiss()
                                }
                            }
                        } else {
                            onDismiss()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (newName.isNotBlank()) "Create & Save" else "Done", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
