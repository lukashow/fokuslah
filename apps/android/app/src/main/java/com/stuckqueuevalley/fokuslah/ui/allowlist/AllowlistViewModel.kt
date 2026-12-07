package com.stuckqueuevalley.fokuslah.ui.allowlist

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.local.RuntimeExemptPackagesProvider
import com.stuckqueuevalley.fokuslah.domain.enforcement.AppCategoryClassifier
import com.stuckqueuevalley.fokuslah.domain.enforcement.AppPresetCategory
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
    val isBlocked: Boolean,
    val category: AppPresetCategory? = null,
)

data class PresetCategorySummary(
    val category: AppPresetCategory,
    val totalCount: Int,
    val blockedCount: Int,
) {
    val isFullyEnabled: Boolean get() = totalCount > 0 && blockedCount == totalCount
}

enum class AllowlistError {
    FEATURE_DISABLED,
    RULE_LIMIT,
    NETWORK,
}

data class AllowlistUiState(
    val isLoading: Boolean = true,
    val isSaving: Boolean = false,
    val savingCategory: AppPresetCategory? = null,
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

    val presetCategories: List<PresetCategorySummary>
        get() = AppPresetCategory.entries.mapNotNull { cat ->
            val inCategory = apps.filter { !it.isSystemCritical && it.category == cat }
            if (inCategory.isEmpty()) {
                null
            } else {
                PresetCategorySummary(
                    category = cat,
                    totalCount = inCategory.size,
                    blockedCount = inCategory.count { it.isBlocked },
                )
            }
        }

    fun appsForCategory(category: AppPresetCategory): List<AllowlistAppRow> =
        apps.filter { !it.isSystemCritical && it.category == category }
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
        _state.update {
            it.copy(
                isLoading = true,
                loadFailed = false,
                error = null,
                savedBanner = false,
                savingCategory = null,
            )
        }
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
                            isBlocked = !app.isSystemCritical &&
                                (rule?.blockDuringFocus == true || rule?.blockBeforeDailyGoal == true),
                            category = app.category,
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
                                    isBlocked = rule.blockDuringFocus || rule.blockBeforeDailyGoal,
                                    category = AppCategoryClassifier.classify(rule.packageName),
                                ),
                            )
                        }
                    }
                    _state.update {
                        it.copy(
                            isLoading = false,
                            loadFailed = false,
                            apps = sortRows(rows),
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
                                    isBlocked = false,
                                    category = app.category,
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

    fun toggleBlocked(packageName: String, enabled: Boolean) {
        _state.update { current ->
            current.copy(
                savedBanner = false,
                error = null,
                apps = current.apps.map { row ->
                    if (row.packageName == packageName && !row.isSystemCritical) {
                        row.copy(isBlocked = enabled)
                    } else {
                        row
                    }
                },
            )
        }
    }

    /**
     * Enables or disables blocking for every non-critical app in [category] and saves immediately
     * so preset actions take effect without requiring a second manual Save tap.
     */
    fun setCategoryEnabled(category: AppPresetCategory, enabled: Boolean) {
        val current = _state.value
        if (current.isLoading || current.isSaving || current.savingCategory != null || current.loadFailed) {
            return
        }
        val previousApps = current.apps
        val updatedApps = sortRows(
            previousApps.map { row ->
                if (!row.isSystemCritical && row.category == category) {
                    row.copy(isBlocked = enabled)
                } else {
                    row
                }
            },
        )
        _state.update {
            it.copy(
                savingCategory = category,
                error = null,
                savedBanner = false,
                apps = updatedApps,
            )
        }
        viewModelScope.launch {
            enforcementRepository.replaceAndroidRules(buildPayload(updatedApps))
                .onSuccess {
                    _state.update { it.copy(savingCategory = null, savedBanner = true) }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            savingCategory = null,
                            apps = previousApps,
                            error = mapError(err),
                        )
                    }
                }
        }
    }

    fun save() {
        val current = _state.value
        if (current.isSaving || current.savingCategory != null || current.loadFailed) return
        _state.update { it.copy(isSaving = true, error = null, savedBanner = false) }
        viewModelScope.launch {
            val payload = buildPayload(_state.value.apps)
            enforcementRepository.replaceAndroidRules(payload)
                .onSuccess {
                    _state.update {
                        it.copy(
                            isSaving = false,
                            savedBanner = true,
                            apps = sortRows(it.apps),
                        )
                    }
                }
                .onFailure { err ->
                    _state.update { it.copy(isSaving = false, error = mapError(err)) }
                }
        }
    }

    private fun buildPayload(rows: List<AllowlistAppRow>): List<ReplaceAndroidAppRulesDtoRulesInner> =
        // Only send explicitly selected non-critical rules; never publish installed inventory (FR-AND-17).
        // Blocking timing (during focus vs before daily goal) is controlled centrally by Phone Blocking Policy.
        rows
            .filter { !it.isSystemCritical && it.isBlocked }
            .map { row ->
                ReplaceAndroidAppRulesDtoRulesInner(
                    blockBeforeDailyGoal = true,
                    blockDuringFocus = true,
                    label = row.label,
                    packageName = row.packageName,
                )
            }

    private fun sortRows(rows: List<AllowlistAppRow>): List<AllowlistAppRow> =
        rows.sortedWith(
            compareByDescending<AllowlistAppRow> { it.isBlocked }
                .thenBy { it.isSystemCritical }
                .thenBy { it.label.lowercase() },
        )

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
