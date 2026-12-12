package com.kamweflex.app

import android.net.Uri
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * ============================================================================
 * KAMWEFLEX ISOLATED ANDROID PAYMENT ENGINE (PAYSTACK + WITHDRAWAL INVARIANTS)
 * ============================================================================
 * DO NOT MODIFY PAYMENT INVARIANTS OR BYPASS SERVER VERIFICATION WHEN EDITING UI.
 *
 * All Paystack deposit initialization, reference verification, bank directory loading,
 * 10-digit NUBAN verification, kamweflex://payment deep-link extraction, and withdrawal
 * preflight validation live here so Compose screen redesigns (e.g. Spotify UI updates)
 * cannot accidentally break wallet crediting or payouts.
 */
data class DepositMethodOption(
    val id: String,
    val title: String,
    val subtitle: String,
    val checkoutHint: String,
    val channels: List<String>
)

val KAMWEFLEX_DEPOSIT_METHODS = listOf(
    DepositMethodOption(
        id = "card",
        title = "Pay with Card",
        subtitle = "Enter Visa, Mastercard or Verve card details",
        checkoutHint = "Enter your card number, expiry date, and CVV in the secure Paystack card form.",
        channels = listOf("card")
    ),
    DepositMethodOption(
        id = "bank_transfer",
        title = "Pay with Bank Transfer",
        subtitle = "Get an instant bank account number & transfer",
        checkoutHint = "Transfer the exact Naira amount to the generated Paystack account, then tap \"I've sent the money\".",
        channels = listOf("bank_transfer")
    ),
    DepositMethodOption(
        id = "ussd",
        title = "Pay with USSD Transfer Code",
        subtitle = "Pick your bank & dial *737#, *901#, *919#, *966#",
        checkoutHint = "Select your bank inside Paystack to reveal its USSD transfer code and dial it on your phone.",
        channels = listOf("ussd")
    ),
    DepositMethodOption(
        id = "bank",
        title = "Pay with Bank Account",
        subtitle = "Select Nigerian bank & authorize direct debit",
        checkoutHint = "Choose your Nigerian bank and authorize direct account payment in Paystack.",
        channels = listOf("bank")
    ),
    DepositMethodOption(
        id = "google_pay",
        title = "Pay with Google Pay",
        subtitle = "Pay with your Google Pay wallet & saved cards",
        checkoutHint = "Complete payment using your Google Pay wallet or saved payment details in Paystack.",
        channels = listOf("google_pay")
    ),
    DepositMethodOption(
        id = "qr",
        title = "Scan QR Code",
        subtitle = "Scan Paystack QR code with your banking app",
        checkoutHint = "Scan the Paystack QR code shown using your mobile banking or NQR app.",
        channels = listOf("qr")
    ),
    DepositMethodOption(
        id = "all",
        title = "All Paystack Options",
        subtitle = "Open full Paystack menu to switch methods",
        checkoutHint = "Switch between Card, Bank Transfer, USSD, Bank, QR, or Google Pay inside Paystack.",
        channels = listOf("card", "bank_transfer", "bank", "ussd", "qr", "google_pay")
    )
)

fun didPaystackFallbackFromRequested(
    requestedChannels: List<String>,
    effectiveChannels: List<String>
): Boolean {
    if (requestedChannels.size != 1 || effectiveChannels.isEmpty()) return false
    val target = requestedChannels.first().trim().lowercase()
    return target.isNotEmpty() && effectiveChannels.none { it.equals(target, ignoreCase = true) }
}

data class WithdrawalPreflightOutcome(
    val valid: Boolean,
    val errorMessage: String = "",
    val cleanCoins: Double = 0.0,
    val amountNaira: Double = 0.0,
    val withdrawableCoins: Double = 0.0,
    val cleanBankName: String = "",
    val cleanBankCode: String = "",
    val cleanAccountNumber: String = "",
    val cleanAccountName: String = ""
)

class KamweflexPaymentEngine(
    private val apiClient: KamweflexApiClient,
    private val repository: KamweflexRepository
) {
    suspend fun initializeDeposit(
        coins: Double,
        email: String,
        displayName: String,
        uid: String,
        economy: CoinEconomySettings,
        channels: List<String> = emptyList()
    ): PaystackInitResult {
        val cleanCoins = max(economy.minDepositCoins, coins.roundToInt().toDouble())
        val amountNaira = max(100.0, cleanCoins * economy.nairaPerCoin)
        return apiClient.initializePaystackDeposit(
            amountNaira = amountNaira,
            coins = cleanCoins,
            email = email.ifBlank { "user@kamweflex.com" },
            displayName = displayName.ifBlank { "Kamweflex User" },
            uid = uid,
            channels = channels
        )
    }

    suspend fun initializeDepositNaira(
        amountNaira: Double,
        channels: List<String>,
        email: String,
        displayName: String,
        uid: String,
        economy: CoinEconomySettings
    ): PaystackInitResult {
        val cleanNaira = max(100.0, amountNaira.roundToInt().toDouble())
        val coins = cleanNaira / max(0.01, economy.nairaPerCoin)
        return apiClient.initializePaystackDeposit(
            amountNaira = cleanNaira,
            coins = coins,
            email = email.ifBlank { "user@kamweflex.com" },
            displayName = displayName.ifBlank { "Kamweflex User" },
            uid = uid,
            channels = channels
        )
    }

    suspend fun pollTransactionStatus(reference: String): PaystackVerifyResult =
        apiClient.checkPaystackTransactionStatus(reference)

    suspend fun verifyAndCreditDeposit(
        reference: String,
        economy: CoinEconomySettings
    ): Result<Double> {
        val cleanRef = reference.trim().take(150)
        if (cleanRef.length < 4) {
            return Result.failure(IllegalArgumentException("Enter a valid Paystack transaction reference."))
        }
        val verified = apiClient.verifyPaystackReference(cleanRef)
        if (!verified.paid) {
            return Result.failure(
                IllegalStateException(
                    verified.error.ifBlank { "Payment not completed yet for reference $cleanRef." }
                )
            )
        }
        val coins = if (verified.coins > 0.0) {
            verified.coins
        } else {
            verified.amountNaira / max(0.01, economy.nairaPerCoin)
        }
        val creditRes = repository.completeVerifiedPaystackDeposit(
            reference = cleanRef,
            coins = coins,
            amountNaira = max(100.0, verified.amountNaira),
            transactionId = verified.transactionId,
            serverBalance = verified.balance
        )
        return creditRes.map { coins }
    }

    suspend fun fetchBanks(): List<PaystackBankItem> = apiClient.fetchPaystackBanks()

    suspend fun resolveBankAccount(accountNumber: String, bankCode: String): ResolvedBankAccount =
        apiClient.resolveBankAccount(accountNumber, bankCode)

    fun extractPaystackReference(uri: Uri?): String? {
        if (uri == null) return null
        val ref = uri.getQueryParameter("reference") ?: uri.getQueryParameter("trxref")
        return ref?.trim()?.takeIf { it.isNotBlank() }
    }

    fun validateWithdrawalRequest(
        requestedCoins: Double,
        profile: UserPublicProfile,
        economy: CoinEconomySettings,
        bankName: String,
        bankCode: String,
        accountNumber: String,
        accountName: String
    ): WithdrawalPreflightOutcome {
        val minWithdraw = max(10.0, economy.minimumWithdrawalCoins)
        val cleanCoins = requestedCoins.roundToInt().toDouble()
        val withdrawable = max(0.0, profile.kmCoins - max(0.0, profile.nonWithdrawableCoins))
        val cleanAcct = accountNumber.filter(Char::isDigit).take(10)
        val cleanName = accountName.trim().take(130)
        val cleanBank = bankName.trim().take(115).ifBlank { "Nigerian Bank" }
        val cleanCode = bankCode.trim().take(18)

        if (cleanCoins < minWithdraw) {
            return WithdrawalPreflightOutcome(
                valid = false,
                errorMessage = "Minimum withdrawal is ${minWithdraw.toInt()} KM Coins (${formatNairaFromCoins(minWithdraw, economy.nairaPerCoin)}).",
                withdrawableCoins = withdrawable
            )
        }
        if (cleanCoins > withdrawable) {
            val msg = if (profile.nonWithdrawableCoins > 0.0) {
                "Admin-gifted KM Coins cannot be withdrawn. Withdrawable balance: ${withdrawable.toInt()} KM Coins."
            } else {
                "Insufficient withdrawable KM Coins balance (${withdrawable.toInt()} available)."
            }
            return WithdrawalPreflightOutcome(
                valid = false,
                errorMessage = msg,
                withdrawableCoins = withdrawable
            )
        }
        if (cleanAcct.length != 10) {
            return WithdrawalPreflightOutcome(
                valid = false,
                errorMessage = "Enter a valid 10-digit Nigerian bank account number.",
                withdrawableCoins = withdrawable
            )
        }
        if (cleanName.length < 2) {
            return WithdrawalPreflightOutcome(
                valid = false,
                errorMessage = "Verify your bank account name before requesting payout.",
                withdrawableCoins = withdrawable
            )
        }
        return WithdrawalPreflightOutcome(
            valid = true,
            cleanCoins = cleanCoins,
            amountNaira = max(1.0, cleanCoins * economy.nairaPerCoin),
            withdrawableCoins = withdrawable,
            cleanBankName = cleanBank,
            cleanBankCode = cleanCode,
            cleanAccountNumber = cleanAcct,
            cleanAccountName = cleanName
        )
    }

    suspend fun submitValidatedWithdrawal(
        requestedCoins: Double,
        profile: UserPublicProfile,
        economy: CoinEconomySettings,
        bankName: String,
        bankCode: String,
        accountNumber: String,
        accountName: String
    ): Result<Unit> {
        val check = validateWithdrawalRequest(
            requestedCoins = requestedCoins,
            profile = profile,
            economy = economy,
            bankName = bankName,
            bankCode = bankCode,
            accountNumber = accountNumber,
            accountName = accountName
        )
        if (!check.valid) {
            return Result.failure(IllegalArgumentException(check.errorMessage))
        }
        return repository.requestWithdrawal(
            coins = check.cleanCoins,
            bankName = check.cleanBankName,
            bankCode = check.cleanBankCode,
            accountNumber = check.cleanAccountNumber,
            accountName = check.cleanAccountName
        )
    }
}
