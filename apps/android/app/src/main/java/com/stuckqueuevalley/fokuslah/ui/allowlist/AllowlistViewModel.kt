package com.stuckqueuevalley.fokuslah.ui.allowlist

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.local.RuntimeExemptPackagesProvider
import com.stuckqueuevalley.fokuslah.sdk.model.ReplaceAndroidAppRulesDtoRulesInner
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import javax.inject.Inject

data class AllowlistAppRow(
    val packageName: String,
    val label: String,
    val isSystemCritical: Boolean,
    val blockDuringFocus: Boolean,
    val blockBeforeDailyGoal: Boolean,
)

enum class AllowlistError {
    FEATURE_DISABLED,
    RULE_LIMIT,
    NETWORK,
}

data class AllowlistUiState(
    val isLoading: Boolean = true,
    val isSaving: Boolean = false,
    val loadFailed: Boolean = false,
    val savedBanner: Boolean = false,
    val searchQuery: String = "",
    val apps: List<AllowlistAppRow> = emptyList(),
    val error: AllowlistError? = null,
) {
    val filteredApps: List<AllowlistAppRow>
        get() {
            val q = searchQuery.trim().lowercase()
            if (q.isEmpty()) return apps
            return apps.filter {
                it.label.lowercase().contains(q) || it.packageName.lowercase().contains(q)
            }
        }
}

@HiltViewModel
class AllowlistViewModel @Inject constructor(
    private val enforcementRepository: EnforcementRepository,
    private val appProvider: RuntimeExemptPackagesProvider,
) : ViewModel() {

    private val _state = MutableStateFlow(AllowlistUiState())
    val state: StateFlow<AllowlistUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        _state.update { it.copy(isLoading = true, loadFailed = false, error = null, savedBanner = false) }
        viewModelScope.launch {
            val launchable = withContext(Dispatchers.IO) { appProvider.getLaunchableApps() }
            enforcementRepository.listAndroidRules()
                .onSuccess { savedRules ->
                    val savedMap = savedRules.associateBy { it.packageName }
                    val rows = launchable.map { app ->
                        val rule = savedMap[app.packageName]
                        AllowlistAppRow(
                            packageName = app.packageName,
                            label = app.label,
                            isSystemCritical = app.isSystemCritical,
                            blockDuringFocus = !app.isSystemCritical && (rule?.blockDuringFocus == true),
                            blockBeforeDailyGoal = !app.isSystemCritical && (rule?.blockBeforeDailyGoal == true),
                        )
                    }.toMutableList()
                    // Preserve saved rules for packages not currently launchable on this device.
                    val knownPkgs = rows.map { it.packageName }.toSet()
                    for (rule in savedRules) {
                        if (rule.packageName !in knownPkgs) {
                            rows.add(
                                AllowlistAppRow(
                                    packageName = rule.packageName,
                                    label = rule.label,
                                    isSystemCritical = false,
                                    blockDuringFocus = rule.blockDuringFocus,
                                    blockBeforeDailyGoal = rule.blockBeforeDailyGoal,
                                ),
                            )
                        }
                    }
                    _state.update {
                        it.copy(
                            isLoading = false,
                            loadFailed = false,
                            apps = rows.sortedWith(
                                compareByDescending<AllowlistAppRow> { r ->
                                    r.blockDuringFocus || r.blockBeforeDailyGoal
                                }
                                    .thenBy { r -> r.isSystemCritical }
                                    .thenBy { r -> r.label.lowercase() },
                            ),
                        )
                    }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            isLoading = false,
                            loadFailed = true,
                            apps = launchable.map { app ->
                                AllowlistAppRow(
                                    packageName = app.packageName,
                                    label = app.label,
                                    isSystemCritical = app.isSystemCritical,
                                    blockDuringFocus = false,
                                    blockBeforeDailyGoal = false,
                                )
                            },
                            error = mapError(err),
                        )
                    }
                }
        }
    }

    fun onSearchChange(query: String) {
        _state.update { it.copy(searchQuery = query) }
    }

    fun toggleFocus(packageName: String, enabled: Boolean) {
        _state.update { current ->
            current.copy(
                savedBanner = false,
                apps = current.apps.map { row ->
                    if (row.packageName == packageName && !row.isSystemCritical) {
                        row.copy(blockDuringFocus = enabled)
                    } else row
                },
            )
        }
    }

    fun toggleDaily(packageName: String, enabled: Boolean) {
        _state.update { current ->
            current.copy(
                savedBanner = false,
                apps = current.apps.map { row ->
                    if (row.packageName == packageName && !row.isSystemCritical) {
                        row.copy(blockBeforeDailyGoal = enabled)
                    } else row
                },
            )
        }
    }

    fun save() {
        if (_state.value.isSaving || _state.value.loadFailed) return
        _state.update { it.copy(isSaving = true, error = null, savedBanner = false) }
        viewModelScope.launch {
            // Only send explicitly selected non-critical rules; never publish installed inventory (FR-AND-17).
            val payload = _state.value.apps
                .filter { !it.isSystemCritical && (it.blockDuringFocus || it.blockBeforeDailyGoal) }
                .map { row ->
                    ReplaceAndroidAppRulesDtoRulesInner(
                        blockBeforeDailyGoal = row.blockBeforeDailyGoal,
                        blockDuringFocus = row.blockDuringFocus,
                        label = row.label,
                        packageName = row.packageName,
                    )
                }
            enforcementRepository.replaceAndroidRules(payload)
                .onSuccess {
                    _state.update { it.copy(isSaving = false, savedBanner = true) }
                }
                .onFailure { err ->
                    _state.update { it.copy(isSaving = false, error = mapError(err)) }
                }
        }
    }

    private fun mapError(error: Throwable): AllowlistError {
        if (error is EnforcementApiException) {
            return when (error.errorCode) {
                "FEATURE_DISABLED" -> AllowlistError.FEATURE_DISABLED
                "ANDROID_RULE_LIMIT" -> AllowlistError.RULE_LIMIT
                else -> AllowlistError.NETWORK
            }
        }
        return AllowlistError.NETWORK
    }
}
