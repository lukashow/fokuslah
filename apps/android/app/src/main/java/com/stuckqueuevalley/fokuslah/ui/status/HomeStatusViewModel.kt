package com.stuckqueuevalley.fokuslah.ui.status

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.api.ProductivityRepository
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSnoozeScope
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedEnforcementState
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedPhoneBlockingPolicy
import com.stuckqueuevalley.fokuslah.sdk.api.AnalyticsApi
import com.stuckqueuevalley.fokuslah.sdk.model.ActiveFocusSessionDtoOutputSession
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject
import kotlin.math.roundToInt

data class AndroidPolicyUiState(
    val androidFocusEnabled: Boolean = true,
    val androidDailyEnabled: Boolean = false,
    val suppressNotifications: Boolean = true,
    val notificationSuppressionMode: NotificationSnoozeScope = NotificationSnoozeScope.BLOCKED_APPS,
)

data class HomeDashboardUiState(
    val loaded: Boolean = false,
    val displayName: String? = null,
    val dailyFocusMinutes: Int = 0,
    val dailyProductiveMinutes: Int = 0,
    val dailyTargetMinutes: Int? = null,
    val dailyCompletionPercent: Int? = null,
    val dailyProductivityPercent: Int? = null,
    val activeSession: ActiveFocusSessionDtoOutputSession? = null,
    val hydrationMl: Int = 0,
    val hydrationCount: Int = 0,
    val isLoggingWater: Boolean = false,
)

data class HomeStatusUiState(
    val enforcement: PersistedEnforcementState? = null,
    val policy: AndroidPolicyUiState = AndroidPolicyUiState(),
    val dashboard: HomeDashboardUiState = HomeDashboardUiState(),
    val isSyncing: Boolean = false,
    val featureDisabled: Boolean = false,
    val syncError: Boolean = false,
)

private data class SyncFlags(
    val isSyncing: Boolean = false,
    val featureDisabled: Boolean = false,
    val syncError: Boolean = false,
)

@HiltViewModel
class HomeStatusViewModel @Inject constructor(
    private val enforcementRepository: EnforcementRepository,
    private val productivityRepository: ProductivityRepository,
) : ViewModel() {

    private val syncFlags = MutableStateFlow(SyncFlags())
    private val dashboard = MutableStateFlow(HomeDashboardUiState())
    private var lastRefreshStartedAtMs = 0L

    val state: StateFlow<HomeStatusUiState> = combine(
        enforcementRepository.state,
        enforcementRepository.policy,
        dashboard,
        syncFlags,
    ) { enforcement, persistedPolicy, dashboardState, flags ->
        HomeStatusUiState(
            enforcement = enforcement,
            policy = mapPolicyState(persistedPolicy),
            dashboard = dashboardState,
            isSyncing = flags.isSyncing,
            featureDisabled = flags.featureDisabled,
            syncError = flags.syncError,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = HomeStatusUiState(
            enforcement = enforcementRepository.state.value,
            policy = mapPolicyState(enforcementRepository.policy.value),
        ),
    )

    init {
        refresh()
    }

    fun refresh(silent: Boolean = false) {
        if (syncFlags.value.isSyncing) return
        val now = System.currentTimeMillis()
        if (silent && now - lastRefreshStartedAtMs < AUTO_REFRESH_MIN_INTERVAL_MS) return
        lastRefreshStartedAtMs = now
        if (!silent) {
            syncFlags.update { it.copy(isSyncing = true, syncError = false) }
        }
        viewModelScope.launch {
            coroutineScope {
                val dashboardJob = async { loadDashboardInternal() }
                val enforcementJob = if (BuildConfig.ENABLE_APP_BLOCKING) {
                    async { syncEnforcementInternal() }
                } else {
                    null
                }
                dashboardJob.await()
                enforcementJob?.await()
            }
            if (!silent) {
                syncFlags.update { it.copy(isSyncing = false) }
            }
        }
    }

    fun refreshIfStale() {
        refresh(silent = true)
    }

    fun logQuickWater(amountMl: Int = 250) {
        if (dashboard.value.isLoggingWater) return
        dashboard.update { it.copy(isLoggingWater = true) }
        viewModelScope.launch {
            productivityRepository.logWater(amountMl)
                .onSuccess {
                    productivityRepository.getHydrationSummary()
                        .onSuccess { summary ->
                            dashboard.update {
                                it.copy(
                                    hydrationMl = summary.totalMl.toInt().coerceAtLeast(0),
                                    hydrationCount = summary.count.toInt().coerceAtLeast(0),
                                    isLoggingWater = false,
                                )
                            }
                        }
                        .onFailure {
                            dashboard.update {
                                it.copy(
                                    hydrationMl = it.hydrationMl + amountMl,
                                    hydrationCount = it.hydrationCount + 1,
                                    isLoggingWater = false,
                                )
                            }
                        }
                }
                .onFailure {
                    dashboard.update { it.copy(isLoggingWater = false) }
                }
        }
    }

    private suspend fun loadDashboardInternal() = coroutineScope {
        val meDeferred = async { productivityRepository.getMe() }
        val activeDeferred = async { productivityRepository.getActiveSession() }
        val overviewDeferred = async {
            productivityRepository.getOverview(AnalyticsApi.PeriodAnalyticsOverview.DAILY)
        }
        val hydrationDeferred = async { productivityRepository.getHydrationSummary() }

        val me = meDeferred.await().getOrNull()
        val activeSessionResult = activeDeferred.await()
        val overview = overviewDeferred.await().getOrNull()
        val hydration = hydrationDeferred.await().getOrNull()

        dashboard.update { current ->
            current.copy(
                loaded = true,
                displayName = me?.displayName ?: current.displayName,
                activeSession = if (activeSessionResult.isSuccess) {
                    activeSessionResult.getOrNull()
                } else {
                    current.activeSession
                },
                dailyFocusMinutes = overview?.let { (it.focusSeconds / 60L).toInt().coerceAtLeast(0) }
                    ?: current.dailyFocusMinutes,
                dailyProductiveMinutes = overview?.let { (it.productiveSeconds / 60L).toInt().coerceAtLeast(0) }
                    ?: current.dailyProductiveMinutes,
                dailyTargetMinutes = overview?.targetMinutes?.toInt() ?: current.dailyTargetMinutes,
                dailyCompletionPercent = overview?.completionPercentCapped?.toDouble()?.roundToInt()
                    ?: current.dailyCompletionPercent,
                dailyProductivityPercent = overview?.productivityPercent?.toDouble()?.roundToInt()
                    ?: current.dailyProductivityPercent,
                hydrationMl = hydration?.totalMl?.toInt()?.coerceAtLeast(0) ?: current.hydrationMl,
                hydrationCount = hydration?.count?.toInt()?.coerceAtLeast(0) ?: current.hydrationCount,
            )
        }
    }

    private suspend fun syncEnforcementInternal() {
        enforcementRepository.syncState()
            .onSuccess {
                syncFlags.update { it.copy(featureDisabled = false, syncError = false) }
            }
            .onFailure { err ->
                if (err is EnforcementApiException && err.errorCode == "FEATURE_DISABLED") {
                    syncFlags.update { it.copy(featureDisabled = true) }
                } else {
                    syncFlags.update { it.copy(syncError = true) }
                }
            }
        loadSettingsInternal()
    }

    private suspend fun loadSettingsInternal() {
        enforcementRepository.refreshPolicy()
            .onSuccess { synced ->
                syncFlags.update { it.copy(featureDisabled = synced == null) }
            }
            .onFailure { err ->
                if (err is EnforcementApiException && err.errorCode == "FEATURE_DISABLED") {
                    syncFlags.update { it.copy(featureDisabled = true) }
                }
            }
    }

    private fun mapPolicyState(persisted: PersistedPhoneBlockingPolicy): AndroidPolicyUiState =
        AndroidPolicyUiState(
            androidFocusEnabled = persisted.androidFocusEnabled,
            androidDailyEnabled = persisted.androidDailyEnabled,
            suppressNotifications = persisted.suppressNotifications,
            notificationSuppressionMode = persisted.notificationSuppressionMode,
        )

    private companion object {
        const val AUTO_REFRESH_MIN_INTERVAL_MS = 1_500L
    }
}
