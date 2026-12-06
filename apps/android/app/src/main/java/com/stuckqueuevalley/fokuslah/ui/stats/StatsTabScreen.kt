package com.stuckqueuevalley.fokuslah.ui.stats

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.sdk.model.AnalyticsTrendDtoOutputPointsInner
import com.stuckqueuevalley.fokuslah.sdk.model.FocusSessionListDtoOutputItemsInner
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPastelTile
import com.stuckqueuevalley.fokuslah.ui.design.RefreshOnResumeEffect
import com.stuckqueuevalley.fokuslah.ui.status.formatMinutesCompact
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.roundToInt

private val shortDateFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("MMM d")
private val sessionDateFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("MMM d · HH:mm")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StatsTabScreen(
    state: StatsTabUiState,
    onSelectRange: (StatsRange) -> Unit,
    onRefresh: () -> Unit,
    onAutoRefresh: () -> Unit = onRefresh,
    contentPadding: PaddingValues = PaddingValues(0.dp),
) {
    val palette = MaterialTheme.fokuslahColors
    val overview = state.overview
    val focusMinutes = overview?.let { (it.focusSeconds / 60L).toInt().coerceAtLeast(0) } ?: 0
    val productiveMinutes = overview?.let { (it.productiveSeconds / 60L).toInt().coerceAtLeast(0) } ?: 0
    val productivityPct = overview?.productivityPercent?.toDouble()?.roundToInt()
    val goalPct = overview?.completionPercentCapped?.toDouble()?.roundToInt()

    RefreshOnResumeEffect(onRefresh = onAutoRefresh)

    FokuslahAuraBackground {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(contentPadding),
        ) {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
                title = {
                    Text(
                        text = stringResource(R.string.nav_stats),
                        style = MaterialTheme.typography.headlineMedium,
                    )
                },
                actions = {
                    IconButton(onClick = onRefresh, enabled = !state.isRefreshing) {
                        if (state.isRefreshing) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                strokeWidth = 2.dp,
                            )
                        } else {
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_refresh),
                                contentDescription = stringResource(R.string.home_sync_now),
                            )
                        }
                    }
                },
            )

            PullToRefreshBox(
                isRefreshing = state.isRefreshing,
                onRefresh = onRefresh,
                modifier = Modifier.fillMaxSize(),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    FilterChip(
                        selected = state.range == StatsRange.DAYS_7,
                        onClick = { onSelectRange(StatsRange.DAYS_7) },
                        label = { Text(stringResource(R.string.stats_range_7d)) },
                    )
                    FilterChip(
                        selected = state.range == StatsRange.DAYS_30,
                        onClick = { onSelectRange(StatsRange.DAYS_30) },
                        label = { Text(stringResource(R.string.stats_range_30d)) },
                    )
                }

                if (state.error) {
                    FokuslahCard(
                        containerColor = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                    ) {
                        Text(
                            text = stringResource(R.string.stats_load_error),
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        FokuslahOutlinedPillButton(
                            text = stringResource(R.string.retry),
                            onClick = onRefresh,
                        )
                    }
                }

                // 2x2 Bento KPI Grid
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    FokuslahPastelTile(
                        containerColor = palette.lavenderTile,
                        contentColor = palette.onLavenderTile,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(
                            text = formatMinutesCompact(focusMinutes),
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Text(
                            text = stringResource(R.string.stats_kpi_focus_time),
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.onLavenderTile.copy(alpha = 0.78f),
                        )
                    }
                    FokuslahPastelTile(
                        containerColor = palette.sageTile,
                        contentColor = palette.onSageTile,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(
                            text = formatMinutesCompact(productiveMinutes),
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Text(
                            text = stringResource(R.string.stats_kpi_productive_time),
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.onSageTile.copy(alpha = 0.78f),
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    FokuslahPastelTile(
                        containerColor = palette.skyTile,
                        contentColor = palette.onSkyTile,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(
                            text = productivityPct?.let { "$it%" } ?: "—",
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Text(
                            text = stringResource(R.string.home_kpi_productivity),
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.onSkyTile.copy(alpha = 0.78f),
                        )
                    }
                    FokuslahPastelTile(
                        containerColor = palette.peachTile,
                        contentColor = palette.onPeachTile,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(
                            text = goalPct?.let { "$it%" } ?: "—",
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Text(
                            text = stringResource(R.string.stats_kpi_goal_progress),
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.onPeachTile.copy(alpha = 0.78f),
                        )
                    }
                }

                // Focus Trend Bar Chart
                FocusTrendChartCard(points = state.trendPoints)

                // Recent Sessions History
                Text(
                    text = stringResource(R.string.stats_recent_sessions_title),
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.padding(top = 4.dp, start = 4.dp),
                )
                if (state.recentSessions.isEmpty() && !state.isLoading) {
                    FokuslahCard {
                        Text(
                            text = stringResource(R.string.stats_sessions_empty),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                } else {
                    for (session in state.recentSessions) {
                        SessionHistoryCard(session = session)
                    }
                }
                }
            }
        }
    }
}

@Composable
private fun FocusTrendChartCard(points: List<AnalyticsTrendDtoOutputPointsInner>) {
    val palette = MaterialTheme.fokuslahColors
    val minutesList = points.map { (it.focusSeconds / 60).coerceAtLeast(0) }
    val maxMinutes = (minutesList.maxOrNull() ?: 0).coerceAtLeast(15)
    val totalMinutes = minutesList.sum()

    FokuslahCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = stringResource(R.string.stats_trend_title),
                style = MaterialTheme.typography.titleMedium,
            )
            FokuslahBadge(
                text = formatMinutesCompact(totalMinutes),
                containerColor = palette.lavenderTile,
                contentColor = palette.onLavenderTile,
            )
        }

        if (points.isEmpty()) {
            Text(
                text = stringResource(R.string.stats_trend_empty),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            val barColor = palette.accentIndigo
            val emptyBarColor = palette.ringTrack
            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(140.dp)
                    .padding(top = 6.dp),
            ) {
                val count = minutesList.size
                val slotWidth = size.width / count.coerceAtLeast(1)
                val barWidth = (slotWidth * 0.58f).coerceIn(4.dp.toPx(), 24.dp.toPx())
                val radius = CornerRadius(barWidth / 2f, barWidth / 2f)
                val maxHeight = size.height - 6.dp.toPx()

                minutesList.forEachIndexed { index, mins ->
                    val x = index * slotWidth + (slotWidth - barWidth) / 2f
                    val ratio = (mins.toFloat() / maxMinutes.toFloat()).coerceIn(0f, 1f)
                    val barHeight = if (mins > 0) {
                        (maxHeight * ratio).coerceAtLeast(8.dp.toPx())
                    } else {
                        4.dp.toPx()
                    }
                    val top = size.height - barHeight
                    drawRoundRect(
                        color = if (mins > 0) barColor else emptyBarColor,
                        topLeft = Offset(x, top),
                        size = Size(barWidth, barHeight),
                        cornerRadius = radius,
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = points.first().date.format(shortDateFormatter),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (points.size >= 3) {
                    Text(
                        text = points[points.size / 2].date.format(shortDateFormatter),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Text(
                    text = points.last().date.format(shortDateFormatter),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun SessionHistoryCard(session: FocusSessionListDtoOutputItemsInner) {
    val palette = MaterialTheme.fokuslahColors
    val durationMin = (session.focusSeconds / 60).coerceAtLeast(0)
    val prodPct = session.productivityPercent?.toDouble()?.roundToInt()
    val localDateText = runCatching {
        session.startedAt.atZoneSameInstant(ZoneId.systemDefault()).format(sessionDateFormatter)
    }.getOrDefault("")

    val (catBg, catFg, catRes) = when (session.category) {
        FocusSessionListDtoOutputItemsInner.Category.STUDY ->
            Triple(palette.lavenderTile, palette.onLavenderTile, R.string.session_category_study)
        FocusSessionListDtoOutputItemsInner.Category.WORK ->
            Triple(palette.skyTile, palette.onSkyTile, R.string.session_category_work)
        else ->
            Triple(palette.peachTile, palette.onPeachTile, R.string.session_category_personal)
    }

    FokuslahCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            FokuslahBadge(
                text = stringResource(catRes),
                containerColor = catBg,
                contentColor = catFg,
            )
            Text(
                text = localDateText,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(
            text = session.name,
            style = MaterialTheme.typography.titleMedium,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = stringResource(R.string.stats_session_duration, durationMin),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (prodPct != null) {
                FokuslahBadge(
                    text = stringResource(R.string.stats_session_productivity, prodPct),
                    containerColor = palette.sageTile,
                    contentColor = palette.onSageTile,
                )
            }
        }
    }
}
