package com.stuckqueuevalley.fokuslah.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedEnforcementState
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedPhoneBlockingPolicy
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.concurrent.atomic.AtomicBoolean

private val Context.enforcementDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "fokuslah_enforcement_state",
)

interface EnforcementStateStorage {
    val state: StateFlow<PersistedEnforcementState?>
    val policy: StateFlow<PersistedPhoneBlockingPolicy>
    fun getHydratedOrNull(): PersistedEnforcementState? = state.value
    suspend fun getCurrent(): PersistedEnforcementState?
    suspend fun saveIfNewer(next: PersistedEnforcementState): Boolean
    suspend fun updateStateInPlace(transform: (PersistedEnforcementState) -> PersistedEnforcementState)
    suspend fun getPolicy(): PersistedPhoneBlockingPolicy
    suspend fun savePolicy(next: PersistedPhoneBlockingPolicy)
    suspend fun clear()
}

/**
 * DataStore-backed persistence for the latest [PersistedEnforcementState] (FR-AND-04, BR-ENF-09)
 * and [PersistedPhoneBlockingPolicy].
 * Survives process death so AccessibilityService and NotificationListenerService keep enforcing
 * until [PersistedEnforcementState.validUntilEpochMs] expires (AC-AND-03, AC-AND-04), while
 * keeping phone-blocking policy controls visible and usable even when offline.
 */
class EnforcementStateStore(
    private val context: Context,
) : EnforcementStateStorage {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val hydrated = AtomicBoolean(false)
    private val _state = MutableStateFlow<PersistedEnforcementState?>(null)
    override val state: StateFlow<PersistedEnforcementState?> = _state.asStateFlow()

    private val _policy = MutableStateFlow(PersistedPhoneBlockingPolicy())
    override val policy: StateFlow<PersistedPhoneBlockingPolicy> = _policy.asStateFlow()

    init {
        scope.launch {
            context.enforcementDataStore.data.collect { prefs ->
                _state.value = decodeState(prefs[KEY_STATE])
                _policy.value = decodePolicy(prefs[KEY_POLICY]) ?: PersistedPhoneBlockingPolicy()
                hydrated.set(true)
            }
        }
    }

    override fun getHydratedOrNull(): PersistedEnforcementState? {
        if (!hydrated.get()) {
            return runBlocking(Dispatchers.IO) { getCurrent() }
        }
        return _state.value
    }

    override suspend fun getCurrent(): PersistedEnforcementState? {
        val prefs = context.enforcementDataStore.data.first()
        val parsed = decodeState(prefs[KEY_STATE])
        _state.value = parsed
        _policy.value = decodePolicy(prefs[KEY_POLICY]) ?: PersistedPhoneBlockingPolicy()
        hydrated.set(true)
        return parsed
    }

    override suspend fun saveIfNewer(next: PersistedEnforcementState): Boolean {
        var saved = false
        context.enforcementDataStore.edit { prefs ->
            val current = decodeState(prefs[KEY_STATE])
            if (current == null || next.version > current.version) {
                prefs[KEY_STATE] = json.encodeToString(next)
                saved = true
            }
        }
        if (saved) {
            _state.value = next
        }
        return saved
    }

    override suspend fun updateStateInPlace(
        transform: (PersistedEnforcementState) -> PersistedEnforcementState,
    ) {
        var updated: PersistedEnforcementState? = null
        context.enforcementDataStore.edit { prefs ->
            val current = decodeState(prefs[KEY_STATE]) ?: return@edit
            val next = transform(current)
            prefs[KEY_STATE] = json.encodeToString(next)
            updated = next
        }
        updated?.let { _state.value = it }
    }

    override suspend fun getPolicy(): PersistedPhoneBlockingPolicy {
        val prefs = context.enforcementDataStore.data.first()
        val parsed = decodePolicy(prefs[KEY_POLICY]) ?: PersistedPhoneBlockingPolicy()
        _policy.value = parsed
        return parsed
    }

    override suspend fun savePolicy(next: PersistedPhoneBlockingPolicy) {
        context.enforcementDataStore.edit { prefs ->
            prefs[KEY_POLICY] = json.encodeToString(next)
        }
        _policy.value = next
    }

    override suspend fun clear() {
        context.enforcementDataStore.edit { prefs ->
            prefs.remove(KEY_STATE)
            prefs.remove(KEY_POLICY)
        }
        _state.value = null
        _policy.value = PersistedPhoneBlockingPolicy()
    }

    private fun decodeState(raw: String?): PersistedEnforcementState? {
        if (raw.isNullOrBlank()) return null
        return runCatching { json.decodeFromString<PersistedEnforcementState>(raw) }.getOrNull()
    }

    private fun decodePolicy(raw: String?): PersistedPhoneBlockingPolicy? {
        if (raw.isNullOrBlank()) return null
        return runCatching { json.decodeFromString<PersistedPhoneBlockingPolicy>(raw) }.getOrNull()
    }

    companion object {
        private val KEY_STATE = stringPreferencesKey("persisted_enforcement_state_v1")
        private val KEY_POLICY = stringPreferencesKey("persisted_phone_blocking_policy_v1")
    }
}
