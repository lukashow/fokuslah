package com.stuckqueuevalley.fokuslah.ui.stats

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.ProductivityRepository
import com.stuckqueuevalley.fokuslah.sdk.api.AnalyticsApi
import com.stuckqueuevalley.fokuslah.sdk.model.AnalyticsOverviewDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.AnalyticsTrendDtoOutputPointsInner
import com.stuckqueuevalley.fokuslah.sdk.model.FocusSessionListDtoOutputItemsInner
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class StatsRange(val days: Long, val overviewPeriod: AnalyticsApi.PeriodAnalyticsOverview) {
    DAYS_7(7L, AnalyticsApi.PeriodAnalyticsOverview.WEEKLY),
    DAYS_30(30L, AnalyticsApi.PeriodAnalyticsOverview.MONTHLY),
}

data class StatsTabUiState(
    val range: StatsRange = StatsRange.DAYS_7,
    val isLoading: Boolean = true,
    val isRefreshing: Boolean = false,
    val error: Boolean = false,
    val overview: AnalyticsOverviewDtoOutput? = null,
    val trendPoints: List<AnalyticsTrendDtoOutputPointsInner> = emptyList(),
    val recentSessions: List<FocusSessionListDtoOutputItemsInner> = emptyList(),
)

@HiltViewModel
class StatsTabViewModel @Inject constructor(
    private val repository: ProductivityRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(StatsTabUiState())
    val state: StateFlow<StatsTabUiState> = _state.asStateFlow()
    private var lastRefreshStartedAtMs = 0L

    init {
        refresh()
    }

    fun selectRange(range: StatsRange) {
        if (_state.value.range == range) return
        _state.update { it.copy(range = range) }
        refresh(force = true)
    }

    fun refresh(force: Boolean = false, silent: Boolean = false) {
        if (_state.value.isRefreshing && !force) return
        val now = System.currentTimeMillis()
        if (silent && !force && now - lastRefreshStartedAtMs < AUTO_REFRESH_MIN_INTERVAL_MS) return
        lastRefreshStartedAtMs = now
        val range = _state.value.range
        if (!silent) {
            _state.update { it.copy(isRefreshing = true, error = false) }
        }
        viewModelScope.launch {
            coroutineScope {
                val overviewDeferred = async { repository.getOverview(range.overviewPeriod) }
                val trendDeferred = async { repository.getTrends(range.days) }
                val sessionsDeferred = async { repository.getRecentSessions(limit = 20) }

                val overviewResult = overviewDeferred.await()
                val trendResult = trendDeferred.await()
                val sessionsResult = sessionsDeferred.await()

                val allFailed = overviewResult.isFailure && trendResult.isFailure && sessionsResult.isFailure

                _state.update { current ->
                    current.copy(
                        isLoading = false,
                        isRefreshing = false,
                        error = allFailed,
                        overview = overviewResult.getOrNull() ?: current.overview,
                        trendPoints = trendResult.getOrNull()?.points ?: current.trendPoints,
                        recentSessions = sessionsResult.getOrNull() ?: current.recentSessions,
                    )
                }
            }
        }
    }

    fun refreshIfStale() {
        refresh(silent = true)
    }

    private companion object {
        const val AUTO_REFRESH_MIN_INTERVAL_MS = 1_500L
    }
}
