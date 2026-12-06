package com.stuckqueuevalley.fokuslah.data.api

import android.content.Context
import android.content.SharedPreferences
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.inject.Inject
import javax.inject.Singleton

data class BrowserAuthCallback(
    val code: String,
    val state: String,
)

/**
 * Pure RFC 7636 (S256) PKCE helpers and URI builders/parsers for browser sign-in handoff.
 */
object AuthHandoffCrypto {
    private val secureRandom = SecureRandom()
    private val base64UrlNoPad = Base64.getUrlEncoder().withoutPadding()
    private val validCodePattern = Regex("^[A-Za-z0-9_-]{20,128}$")
    private val validStatePattern = Regex("^[A-Za-z0-9_-]{16,128}$")

    fun generateCodeVerifier(): String {
        val bytes = ByteArray(32)
        secureRandom.nextBytes(bytes)
        return base64UrlNoPad.encodeToString(bytes)
    }

    fun deriveCodeChallenge(codeVerifier: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(codeVerifier.toByteArray(StandardCharsets.US_ASCII))
        return base64UrlNoPad.encodeToString(digest)
    }

    fun generateState(): String {
        val bytes = ByteArray(24)
        secureRandom.nextBytes(bytes)
        return base64UrlNoPad.encodeToString(bytes)
    }

    fun resolveWebLocale(languageTag: String): String {
        val lower = languageTag.lowercase()
        return when {
            lower.startsWith("ms") -> "ms"
            lower.startsWith("zh") -> "zh-CN"
            else -> "en"
        }
    }

    fun buildHandoffUrl(
        webAppUrl: String,
        languageTag: String,
        codeChallenge: String,
        state: String,
    ): String {
        val base = webAppUrl.trim().trimEnd('/')
        val locale = resolveWebLocale(languageTag)
        val encodedChallenge = URLEncoder.encode(codeChallenge, StandardCharsets.UTF_8.name())
        val encodedState = URLEncoder.encode(state, StandardCharsets.UTF_8.name())
        return "$base/$locale/android-handoff?code_challenge=$encodedChallenge&state=$encodedState"
    }

    fun parseCallbackUri(rawUri: String?): BrowserAuthCallback? {
        if (rawUri.isNullOrBlank()) return null
        val uri = runCatching { URI(rawUri) }.getOrNull() ?: return null
        if (!uri.scheme.equals("fokuslah", ignoreCase = true)) return null
        if (!uri.host.equals("auth-callback", ignoreCase = true)) return null
        val query = uri.rawQuery ?: return null
        val params = query.split('&')
            .mapNotNull { part ->
                val idx = part.indexOf('=')
                if (idx <= 0) null
                else {
                    val key = URLDecoder.decode(part.substring(0, idx), StandardCharsets.UTF_8.name())
                    val value = URLDecoder.decode(part.substring(idx + 1), StandardCharsets.UTF_8.name())
                    key to value
                }
            }
            .toMap()
        val code = params["code"]?.trim() ?: return null
        val state = params["state"]?.trim() ?: return null
        if (!validCodePattern.matches(code) || !validStatePattern.matches(state)) return null
        return BrowserAuthCallback(code = code, state = state)
    }
}

interface AuthHandoffCoordinator {
    val pendingCallback: StateFlow<BrowserAuthCallback?>
    fun startHandoff(webAppUrl: String, languageTag: String): String
    fun deliverCallback(callback: BrowserAuthCallback)
    fun clearCallback()
    fun consumeVerifierForState(returnedState: String): String?
}

class InMemoryAuthHandoffCoordinator : AuthHandoffCoordinator {
    private var storedVerifier: String? = null
    private var storedState: String? = null
    private val _pendingCallback = MutableStateFlow<BrowserAuthCallback?>(null)
    override val pendingCallback: StateFlow<BrowserAuthCallback?> = _pendingCallback.asStateFlow()

    override fun startHandoff(webAppUrl: String, languageTag: String): String {
        val verifier = AuthHandoffCrypto.generateCodeVerifier()
        val challenge = AuthHandoffCrypto.deriveCodeChallenge(verifier)
        val state = AuthHandoffCrypto.generateState()
        storedVerifier = verifier
        storedState = state
        return AuthHandoffCrypto.buildHandoffUrl(webAppUrl, languageTag, challenge, state)
    }

    override fun deliverCallback(callback: BrowserAuthCallback) {
        _pendingCallback.value = callback
    }

    override fun clearCallback() {
        _pendingCallback.value = null
    }

    override fun consumeVerifierForState(returnedState: String): String? {
        val state = storedState
        val verifier = storedVerifier
        storedState = null
        storedVerifier = null
        if (state.isNullOrBlank() || verifier.isNullOrBlank() || state != returnedState) return null
        return verifier
    }
}

/**
 * Coordinates the PKCE browser sign-in handoff across Activity recreation and process restarts.
 */
@Singleton
class AuthHandoffManager @Inject constructor(
    @ApplicationContext context: Context,
) : AuthHandoffCoordinator {
    private val prefs: SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val _pendingCallback = MutableStateFlow<BrowserAuthCallback?>(null)
    override val pendingCallback: StateFlow<BrowserAuthCallback?> = _pendingCallback.asStateFlow()

    override fun startHandoff(webAppUrl: String, languageTag: String): String {
        val verifier = AuthHandoffCrypto.generateCodeVerifier()
        val challenge = AuthHandoffCrypto.deriveCodeChallenge(verifier)
        val state = AuthHandoffCrypto.generateState()
        prefs.edit()
            .putString(KEY_VERIFIER, verifier)
            .putString(KEY_STATE, state)
            .putLong(KEY_CREATED_AT, System.currentTimeMillis())
            .apply()
        return AuthHandoffCrypto.buildHandoffUrl(
            webAppUrl = webAppUrl,
            languageTag = languageTag,
            codeChallenge = challenge,
            state = state,
        )
    }

    override fun deliverCallback(callback: BrowserAuthCallback) {
        _pendingCallback.value = callback
    }

    override fun clearCallback() {
        _pendingCallback.value = null
    }

    override fun consumeVerifierForState(returnedState: String): String? {
        val storedState = prefs.getString(KEY_STATE, null)
        val storedVerifier = prefs.getString(KEY_VERIFIER, null)
        val createdAt = prefs.getLong(KEY_CREATED_AT, 0L)
        prefs.edit().clear().apply()
        if (storedState.isNullOrBlank() || storedVerifier.isNullOrBlank()) return null
        if (System.currentTimeMillis() - createdAt > PENDING_TTL_MS) return null
        if (storedState != returnedState) return null
        return storedVerifier
    }

    private companion object {
        const val PREFS_NAME = "fokuslah_auth_handoff"
        const val KEY_VERIFIER = "code_verifier"
        const val KEY_STATE = "state"
        const val KEY_CREATED_AT = "created_at"
        const val PENDING_TTL_MS = 15 * 60 * 1000L
    }
}
