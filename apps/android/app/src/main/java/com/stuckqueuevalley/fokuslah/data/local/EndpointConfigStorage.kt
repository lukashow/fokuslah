package com.stuckqueuevalley.fokuslah.data.local

import android.content.Context
import android.content.SharedPreferences
import com.stuckqueuevalley.fokuslah.BuildConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

data class EndpointConfig(
    val apiUrl: String,
    val realtimeUrl: String,
    val webAppUrl: String,
    val isCustom: Boolean,
)

enum class EndpointValidationError {
    INVALID_URL,
    HTTPS_REQUIRED,
}

sealed interface EndpointSaveResult {
    data class Saved(val apiUrlChanged: Boolean) : EndpointSaveResult
    data class Invalid(
        val apiError: EndpointValidationError? = null,
        val webError: EndpointValidationError? = null,
    ) : EndpointSaveResult
}

object EndpointUrlValidator {
    fun normalize(raw: String): String = raw.trim().trimEnd('/')

    fun validate(raw: String, allowCleartextHttp: Boolean): Pair<String?, EndpointValidationError?> {
        val normalized = normalize(raw)
        if (normalized.isBlank()) return null to EndpointValidationError.INVALID_URL

        val parsed = normalized.toHttpUrlOrNull()
            ?: return null to EndpointValidationError.INVALID_URL

        if (parsed.query != null || parsed.fragment != null) {
            return null to EndpointValidationError.INVALID_URL
        }
        if (parsed.scheme == "http" && !allowCleartextHttp) {
            return null to EndpointValidationError.HTTPS_REQUIRED
        }
        if (parsed.scheme != "https" && parsed.scheme != "http") {
            return null to EndpointValidationError.INVALID_URL
        }
        if (parsed.host.isBlank()) {
            return null to EndpointValidationError.INVALID_URL
        }

        val canonical = parsed.toString().trimEnd('/')
        return canonical to null
    }
}

interface EndpointConfigStorage {
    val config: StateFlow<EndpointConfig>
    val currentApiUrl: String
    val currentRealtimeUrl: String
    val currentWebAppUrl: String
    val defaultApiUrl: String
    val defaultWebAppUrl: String
    val allowCleartextHttp: Boolean
    val isCustomEndpointsEnabled: Boolean

    fun validate(apiUrl: String, webAppUrl: String): EndpointSaveResult
    fun save(apiUrl: String, webAppUrl: String): EndpointSaveResult
    fun resetToDefaults(): Boolean
}

class InMemoryEndpointConfigStorage(
    override val defaultApiUrl: String = EndpointUrlValidator.normalize(BuildConfig.API_URL),
    private val defaultRealtimeUrl: String = EndpointUrlValidator.normalize(BuildConfig.REALTIME_URL),
    override val defaultWebAppUrl: String = EndpointUrlValidator.normalize(BuildConfig.WEB_APP_URL),
    override val allowCleartextHttp: Boolean = BuildConfig.DEBUG,
    override val isCustomEndpointsEnabled: Boolean = BuildConfig.ENABLE_CUSTOM_ENDPOINTS,
) : EndpointConfigStorage {

    private var apiOverride: String? = null
    private var webOverride: String? = null

    private val _config = MutableStateFlow(buildConfig())
    override val config: StateFlow<EndpointConfig> = _config.asStateFlow()

    override val currentApiUrl: String get() = _config.value.apiUrl
    override val currentRealtimeUrl: String get() = _config.value.realtimeUrl
    override val currentWebAppUrl: String get() = _config.value.webAppUrl

    override fun validate(apiUrl: String, webAppUrl: String): EndpointSaveResult {
        if (!isCustomEndpointsEnabled) return EndpointSaveResult.Saved(apiUrlChanged = false)
        val (validApi, apiErr) = EndpointUrlValidator.validate(apiUrl, allowCleartextHttp)
        val (validWeb, webErr) = EndpointUrlValidator.validate(webAppUrl, allowCleartextHttp)
        if (apiErr != null || webErr != null || validApi == null || validWeb == null) {
            return EndpointSaveResult.Invalid(apiError = apiErr, webError = webErr)
        }
        return EndpointSaveResult.Saved(apiUrlChanged = validApi != currentApiUrl)
    }

    override fun save(apiUrl: String, webAppUrl: String): EndpointSaveResult {
        if (!isCustomEndpointsEnabled) return EndpointSaveResult.Saved(apiUrlChanged = false)
        val (validApi, apiErr) = EndpointUrlValidator.validate(apiUrl, allowCleartextHttp)
        val (validWeb, webErr) = EndpointUrlValidator.validate(webAppUrl, allowCleartextHttp)
        if (apiErr != null || webErr != null || validApi == null || validWeb == null) {
            return EndpointSaveResult.Invalid(apiError = apiErr, webError = webErr)
        }
        val previousApi = currentApiUrl
        apiOverride = validApi.takeUnless { it == defaultApiUrl }
        webOverride = validWeb.takeUnless { it == defaultWebAppUrl }
        _config.value = buildConfig()
        return EndpointSaveResult.Saved(apiUrlChanged = _config.value.apiUrl != previousApi)
    }

    override fun resetToDefaults(): Boolean {
        val previousApi = currentApiUrl
        apiOverride = null
        webOverride = null
        _config.value = buildConfig()
        return _config.value.apiUrl != previousApi
    }

    private fun buildConfig(): EndpointConfig {
        val activeApiOverride = if (isCustomEndpointsEnabled) apiOverride else null
        val activeWebOverride = if (isCustomEndpointsEnabled) webOverride else null
        val effectiveApi = activeApiOverride ?: defaultApiUrl
        val effectiveRealtime = activeApiOverride ?: defaultRealtimeUrl
        val effectiveWeb = activeWebOverride ?: defaultWebAppUrl
        return EndpointConfig(
            apiUrl = effectiveApi,
            realtimeUrl = effectiveRealtime,
            webAppUrl = effectiveWeb,
            isCustom = activeApiOverride != null || activeWebOverride != null,
        )
    }
}

class EndpointConfigStore(
    context: Context,
    override val defaultApiUrl: String = EndpointUrlValidator.normalize(BuildConfig.API_URL),
    private val defaultRealtimeUrl: String = EndpointUrlValidator.normalize(BuildConfig.REALTIME_URL),
    override val defaultWebAppUrl: String = EndpointUrlValidator.normalize(BuildConfig.WEB_APP_URL),
    override val allowCleartextHttp: Boolean = BuildConfig.DEBUG,
    override val isCustomEndpointsEnabled: Boolean = BuildConfig.ENABLE_CUSTOM_ENDPOINTS,
) : EndpointConfigStorage {

    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val _config = MutableStateFlow(readConfig())
    override val config: StateFlow<EndpointConfig> = _config.asStateFlow()

    override val currentApiUrl: String get() = _config.value.apiUrl
    override val currentRealtimeUrl: String get() = _config.value.realtimeUrl
    override val currentWebAppUrl: String get() = _config.value.webAppUrl

    override fun validate(apiUrl: String, webAppUrl: String): EndpointSaveResult {
        if (!isCustomEndpointsEnabled) return EndpointSaveResult.Saved(apiUrlChanged = false)
        val (validApi, apiErr) = EndpointUrlValidator.validate(apiUrl, allowCleartextHttp)
        val (validWeb, webErr) = EndpointUrlValidator.validate(webAppUrl, allowCleartextHttp)
        if (apiErr != null || webErr != null || validApi == null || validWeb == null) {
            return EndpointSaveResult.Invalid(apiError = apiErr, webError = webErr)
        }
        return EndpointSaveResult.Saved(apiUrlChanged = validApi != currentApiUrl)
    }

    override fun save(apiUrl: String, webAppUrl: String): EndpointSaveResult {
        if (!isCustomEndpointsEnabled) return EndpointSaveResult.Saved(apiUrlChanged = false)
        val (validApi, apiErr) = EndpointUrlValidator.validate(apiUrl, allowCleartextHttp)
        val (validWeb, webErr) = EndpointUrlValidator.validate(webAppUrl, allowCleartextHttp)
        if (apiErr != null || webErr != null || validApi == null || validWeb == null) {
            return EndpointSaveResult.Invalid(apiError = apiErr, webError = webErr)
        }
        val previousApi = currentApiUrl
        val newApiOverride = validApi.takeUnless { it == defaultApiUrl }
        val newWebOverride = validWeb.takeUnless { it == defaultWebAppUrl }
        prefs.edit().apply {
            if (newApiOverride == null) remove(KEY_API_URL) else putString(KEY_API_URL, newApiOverride)
            if (newWebOverride == null) remove(KEY_WEB_APP_URL) else putString(KEY_WEB_APP_URL, newWebOverride)
            apply()
        }
        val updated = buildConfig(newApiOverride, newWebOverride)
        _config.value = updated
        return EndpointSaveResult.Saved(apiUrlChanged = updated.apiUrl != previousApi)
    }

    override fun resetToDefaults(): Boolean {
        val previousApi = currentApiUrl
        prefs.edit().remove(KEY_API_URL).remove(KEY_WEB_APP_URL).apply()
        val updated = buildConfig(null, null)
        _config.value = updated
        return updated.apiUrl != previousApi
    }

    private fun readConfig(): EndpointConfig {
        if (!isCustomEndpointsEnabled) return buildConfig(null, null)
        val storedApi = prefs.getString(KEY_API_URL, null)
            ?.let { EndpointUrlValidator.validate(it, allowCleartextHttp).first }
            ?.takeUnless { it == defaultApiUrl }
        val storedWeb = prefs.getString(KEY_WEB_APP_URL, null)
            ?.let { EndpointUrlValidator.validate(it, allowCleartextHttp).first }
            ?.takeUnless { it == defaultWebAppUrl }
        return buildConfig(storedApi, storedWeb)
    }

    private fun buildConfig(apiOverride: String?, webOverride: String?): EndpointConfig {
        val effectiveApi = apiOverride ?: defaultApiUrl
        val effectiveRealtime = apiOverride ?: defaultRealtimeUrl
        val effectiveWeb = webOverride ?: defaultWebAppUrl
        return EndpointConfig(
            apiUrl = effectiveApi,
            realtimeUrl = effectiveRealtime,
            webAppUrl = effectiveWeb,
            isCustom = apiOverride != null || webOverride != null,
        )
    }

    private companion object {
        const val PREFS_NAME = "fokuslah_endpoint_config"
        const val KEY_API_URL = "api_url"
        const val KEY_WEB_APP_URL = "web_app_url"
    }
}
