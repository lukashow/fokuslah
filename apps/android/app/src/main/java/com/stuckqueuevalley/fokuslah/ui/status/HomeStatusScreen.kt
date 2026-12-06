package com.stuckqueuevalley.fokuslah.ui.status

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
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSnoozeScope
import com.stuckqueuevalley.fokuslah.sdk.model.ActiveFocusSessionDtoOutputSession
import com.stuckqueuevalley.fokuslah.service.FokuslahAccessibilityService
import com.stuckqueuevalley.fokuslah.ui.block.UnlockSheet
import com.stuckqueuevalley.fokuslah.ui.block.UnlockUiState
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahGoalRing
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPastelTile
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPillButton
import com.stuckqueuevalley.fokuslah.ui.design.RefreshOnResumeEffect
import com.stuckqueuevalley.fokuslah.ui.permissions.PermissionStatusChecker
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahPillShape
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

/**
 * Fokuslah Bento Home screen:
 * - Standard flavor: Live dashboard (greeting, active session, daily goal ring, focus &
 *   productivity tiles, quick hydration log, Hand Detection Companion, devices).
 * - Full flavor: adds App Blocking lock status, policy switches, permissions, allowlist, and lockdown QR.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeStatusScreen(
    state: HomeStatusUiState,
    unlockState: UnlockUiState,
    onRefresh: () -> Unit,
    onAutoRefresh: () -> Unit = onRefresh,
    onQuickLogWater: () -> Unit = {},
    onToggleFocusLock: (Boolean) -> Unit = {},
    onToggleDailyLock: (Boolean) -> Unit = {},
    onToggleSuppressNotifications: (Boolean) -> Unit = {},
    onSelectNotificationSnoozeScope: (NotificationSnoozeScope) -> Unit = {},
    onOpenPermissions: () -> Unit,
    onOpenAllowlist: () -> Unit,
    onOpenLockdownScan: () -> Unit,
    onOpenDevices: () -> Unit,
    onOpenSettings: () -> Unit,
    onPhraseChange: (String) -> Unit,
    onTemporaryUnlock: (Int) -> Unit,
    onEmergencyUnlock: () -> Unit,
    onDismissUnlock: () -> Unit,
    contentPadding: PaddingValues = PaddingValues(0.dp),
) {
    var showUnlockSheet by remember { mutableStateOf(false) }
    val appBlockingEnabled = BuildConfig.ENABLE_APP_BLOCKING
    val context = LocalContext.current
    val serviceConnected by FokuslahAccessibilityService.connectedFlow.collectAsStateWithLifecycle()
    val accessibilityActive = appBlockingEnabled &&
        serviceConnected &&
        PermissionStatusChecker.isAccessibilityEnabled(context)
    val enf = state.enforcement
    val dash = state.dashboard
    val nowMs = System.currentTimeMillis()
    val isLocked = appBlockingEnabled && enf != null && enf.androidActive && nowMs < enf.validUntilEpochMs
    val blockingConfigured = appBlockingEnabled &&
        (isLocked || state.policy.androidFocusEnabled || state.policy.androidDailyEnabled)
    val palette = MaterialTheme.fokuslahColors

    val goalTarget = dash.dailyTargetMinutes ?: enf?.dailyTargetMinutes
    val goalProgress = if (dash.loaded) {
        dash.dailyProductiveMinutes
    } else {
        enf?.dailyProgressMinutes?.toInt()?.coerceAtLeast(0) ?: 0
    }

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
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(
                            text = if (!dash.displayName.isNullOrBlank()) {
                                stringResource(R.string.home_greeting, dash.displayName)
                            } else {
                                stringResource(R.string.app_name)
                            },
                            style = MaterialTheme.typography.headlineMedium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                        FokuslahBadge(
                            text = stringResource(
                                if (appBlockingEnabled) R.string.edition_full_short else R.string.edition_standard_short,
                            ),
                            containerColor = if (appBlockingEnabled) palette.lavenderTile else palette.skyTile,
                            contentColor = if (appBlockingEnabled) palette.onLavenderTile else palette.onSkyTile,
                        )
                    }
                },
                actions = {
                    IconButton(onClick = onRefresh, enabled = !state.isSyncing) {
                        if (state.isSyncing) {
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
                isRefreshing = state.isSyncing,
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
                // Live Active Focus Session banner (from Web/Desktop)
                dash.activeSession?.let { active ->
                    ActiveSessionCard(session = active)
                }

                // Today's focus goal ring (works in BOTH standard and full flavors)
                if (goalTarget != null && goalTarget > 0) {
                    val fraction = (goalProgress.toFloat() / goalTarget.toFloat()).coerceIn(0f, 1f)
                    val percent = dash.dailyCompletionPercent ?: (fraction * 100).toInt()
                    FokuslahCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(20.dp),
                        ) {
                            FokuslahGoalRing(
                                progress = fraction,
                                centerLabel = "$percent%",
                                centerSubtitle = stringResource(R.string.home_daily_goal_ring_label),
                            )
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(
                                    text = stringResource(R.string.home_daily_goal_title),
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                Text(
                                    text = stringResource(R.string.home_daily_goal_progress, goalProgress, goalTarget),
                                    style = MaterialTheme.typography.headlineMedium,
                                )
                            }
                        }
                    }
                }

                // 2-column Bento KPI row: Today's Focus + Productivity
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    FokuslahPastelTile(
                        containerColor = palette.skyTile,
                        contentColor = palette.onSkyTile,
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_clock),
                            contentDescription = null,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            text = formatMinutesCompact(dash.dailyFocusMinutes),
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Text(
                            text = stringResource(R.string.home_kpi_focus_today),
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.onSkyTile.copy(alpha = 0.78f),
                        )
                    }
                    FokuslahPastelTile(
                        containerColor = palette.sageTile,
                        contentColor = palette.onSageTile,
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_sparkles),
                            contentDescription = null,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            text = dash.dailyProductivityPercent?.let { "$it%" } ?: "—",
                            style = MaterialTheme.typography.headlineMedium,
                        )
                        Text(
                            text = stringResource(R.string.home_kpi_productivity),
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.onSageTile.copy(alpha = 0.78f),
                        )
                    }
                }

                // Quick Hydration Bento tile with 1-tap +250ml button
                FokuslahPastelTile(
                    containerColor = palette.waterTile,
                    contentColor = palette.onWaterTile,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_droplet),
                                contentDescription = null,
                                modifier = Modifier.size(24.dp),
                            )
                            Column {
                                Text(
                                    text = stringResource(R.string.home_hydration_title),
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                Text(
                                    text = stringResource(
                                        R.string.home_hydration_summary,
                                        dash.hydrationMl,
                                        dash.hydrationCount,
                                    ),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = palette.onWaterTile.copy(alpha = 0.82f),
                                )
                            }
                        }
                        FokuslahPillButton(
                            text = stringResource(R.string.hydration_quick_add_250),
                            onClick = onQuickLogWater,
                            enabled = !dash.isLoggingWater,
                        )
                    }
                }

                // Hand Detection Companion card (BOTH standard & full flavors)
                FokuslahCard(
                    containerColor = palette.lavenderTile,
                    contentColor = palette.onLavenderTile,
                    borderColor = palette.cardBorder,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_camera),
                            contentDescription = null,
                            modifier = Modifier.size(24.dp),
                        )
                        Text(
                            text = stringResource(R.string.home_companion_ready_title),
                            style = MaterialTheme.typography.titleLarge,
                        )
                    }
                    Text(
                        text = stringResource(R.string.home_companion_ready_body),
                        style = MaterialTheme.typography.bodyMedium,
                        color = palette.onLavenderTile.copy(alpha = 0.82f),
                    )
                    FokuslahBadge(
                        text = stringResource(R.string.home_companion_on_device_badge),
                        containerColor = palette.cardSurface,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                        iconRes = R.drawable.ic_tabler_sparkles,
                    )
                }

                // Full flavor ONLY: App Blocking & Lockdown sections
                if (appBlockingEnabled) {
                    if (blockingConfigured && !state.featureDisabled && !accessibilityActive) {
                        FokuslahCard(
                            containerColor = MaterialTheme.colorScheme.errorContainer,
                            contentColor = MaterialTheme.colorScheme.onErrorContainer,
                            borderColor = MaterialTheme.colorScheme.error.copy(alpha = 0.3f),
                        ) {
                            Text(
                                text = stringResource(R.string.home_accessibility_inactive_title),
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                text = stringResource(R.string.home_accessibility_inactive_body),
                                style = MaterialTheme.typography.bodySmall,
                            )
                            FokuslahPillButton(
                                text = stringResource(R.string.home_accessibility_inactive_action),
                                onClick = onOpenPermissions,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }

                    FokuslahCard {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_lock),
                                contentDescription = null,
                                tint = if (isLocked) palette.accentIndigo
                                else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Text(
                                text = stringResource(
                                    when {
                                        state.featureDisabled -> R.string.home_lock_disabled
                                        isLocked && enf != null && enf.focusLockActive -> R.string.home_lock_focus_active
                                        isLocked && enf != null && enf.dailyLockActive -> R.string.home_lock_daily_active
                                        else -> R.string.home_lock_inactive
                                    },
                                ),
                                style = MaterialTheme.typography.titleMedium,
                            )
                        }

                        if (isLocked && enf != null && enf.suppressNotifications) {
                            Text(
                                text = stringResource(
                                    if (enf.notificationSuppressionMode == NotificationSnoozeScope.BLOCKED_APPS) {
                                        R.string.home_notifications_snoozed_blocked_only
                                    } else {
                                        R.string.home_notifications_snoozed
                                    },
                                ),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }

                        if (isLocked) {
                            FokuslahOutlinedPillButton(
                                text = stringResource(R.string.block_screen_request_unlock),
                                onClick = { showUnlockSheet = true },
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }

                    if (state.policy.loaded && !state.featureDisabled) {
                        FokuslahCard {
                            Text(
                                text = stringResource(R.string.home_policy_title),
                                style = MaterialTheme.typography.titleMedium,
                            )
                            PolicySwitchRow(
                                label = stringResource(R.string.home_policy_focus_lock),
                                checked = state.policy.androidFocusEnabled,
                                enabled = !state.policy.saving,
                                onCheckedChange = onToggleFocusLock,
                            )
                            PolicySwitchRow(
                                label = stringResource(R.string.home_policy_daily_lock),
                                checked = state.policy.androidDailyEnabled,
                                enabled = !state.policy.saving,
                                onCheckedChange = onToggleDailyLock,
                            )
                            PolicySwitchRow(
                                label = stringResource(R.string.home_policy_suppress_notifications),
                                checked = state.policy.suppressNotifications,
                                enabled = !state.policy.saving,
                                onCheckedChange = onToggleSuppressNotifications,
                            )
                            if (state.policy.suppressNotifications) {
                                Text(
                                    text = stringResource(R.string.notification_suppression_mode_title),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                PolicyRadioRow(
                                    label = stringResource(R.string.notification_suppression_mode_blocked_only),
                                    selected = state.policy.notificationSuppressionMode == NotificationSnoozeScope.BLOCKED_APPS,
                                    enabled = !state.policy.saving,
                                    onClick = {
                                        onSelectNotificationSnoozeScope(NotificationSnoozeScope.BLOCKED_APPS)
                                    },
                                )
                                PolicyRadioRow(
                                    label = stringResource(R.string.notification_suppression_mode_all_non_exempt),
                                    selected = state.policy.notificationSuppressionMode == NotificationSnoozeScope.ALL_NON_EXEMPT,
                                    enabled = !state.policy.saving,
                                    onClick = {
                                        onSelectNotificationSnoozeScope(NotificationSnoozeScope.ALL_NON_EXEMPT)
                                    },
                                )
                            }
                            if (state.policy.dailyGoalRequired) {
                                Text(
                                    text = stringResource(R.string.home_policy_daily_goal_required),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error,
                                )
                            } else if (state.policy.updateError) {
                                Text(
                                    text = stringResource(R.string.home_policy_update_failed),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error,
                                )
                            }
                        }
                    }

                    FokuslahPillButton(
                        text = stringResource(R.string.home_nav_permissions),
                        onClick = onOpenPermissions,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    FokuslahOutlinedPillButton(
                        text = stringResource(R.string.home_nav_allowlist),
                        onClick = onOpenAllowlist,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    FokuslahOutlinedPillButton(
                        text = stringResource(R.string.home_nav_lockdown_scan),
                        onClick = onOpenLockdownScan,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                FokuslahOutlinedPillButton(
                    text = stringResource(R.string.devices_title),
                    onClick = onOpenDevices,
                    iconRes = R.drawable.ic_tabler_device_mobile,
                    modifier = Modifier.fillMaxWidth(),
                )
                }
            }
        }
    }

    if (showUnlockSheet && appBlockingEnabled) {
        UnlockSheet(
            state = unlockState,
            onPhraseChange = onPhraseChange,
            onTemporaryUnlock = onTemporaryUnlock,
            onEmergencyUnlock = onEmergencyUnlock,
            onUnlocked = {
                showUnlockSheet = false
                onDismissUnlock()
            },
            onDismiss = {
                showUnlockSheet = false
                onDismissUnlock()
            },
        )
    }
}

@Composable
private fun ActiveSessionCard(session: ActiveFocusSessionDtoOutputSession) {
    val palette = MaterialTheme.fokuslahColors
    val phaseLabel = when (session.currentPhase) {
        ActiveFocusSessionDtoOutputSession.CurrentPhase.FOCUS ->
            stringResource(R.string.session_phase_focus)
        ActiveFocusSessionDtoOutputSession.CurrentPhase.SHORT_BREAK ->
            stringResource(R.string.session_phase_short_break)
        ActiveFocusSessionDtoOutputSession.CurrentPhase.LONG_BREAK ->
            stringResource(R.string.session_phase_long_break)
        else -> stringResource(R.string.session_phase_focus)
    }
    val runStateLabel = when (session.runState) {
        ActiveFocusSessionDtoOutputSession.RunState.RUNNING ->
            stringResource(R.string.session_state_running)
        ActiveFocusSessionDtoOutputSession.RunState.PAUSED ->
            stringResource(R.string.session_state_paused)
        ActiveFocusSessionDtoOutputSession.RunState.AUTO_PAUSED ->
            stringResource(R.string.session_state_auto_paused)
        else -> stringResource(R.string.session_state_running)
    }
    val progress = if (session.phasePlannedSeconds > 0) {
        (session.phaseElapsedSeconds.toFloat() / session.phasePlannedSeconds.toFloat()).coerceIn(0f, 1f)
    } else {
        0f
    }
    val remainingMin = ((session.phasePlannedSeconds - session.phaseElapsedSeconds).coerceAtLeast(0) + 59) / 60

    FokuslahCard(
        containerColor = palette.peachTile,
        contentColor = palette.onPeachTile,
        borderColor = palette.cardBorder,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            FokuslahBadge(
                text = runStateLabel,
                containerColor = palette.cardSurface,
                contentColor = MaterialTheme.colorScheme.onSurface,
                iconRes = R.drawable.ic_tabler_flame,
            )
            Text(
                text = stringResource(
                    R.string.home_active_session_cycle,
                    session.currentCycle,
                    session.plannedCycles,
                ),
                style = MaterialTheme.typography.labelMedium,
                color = palette.onPeachTile.copy(alpha = 0.8f),
            )
        }
        Text(
            text = session.name,
            style = MaterialTheme.typography.titleLarge,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = stringResource(R.string.home_active_session_phase_remaining, phaseLabel, remainingMin),
            style = MaterialTheme.typography.bodySmall,
            color = palette.onPeachTile.copy(alpha = 0.84f),
        )
        LinearProgressIndicator(
            progress = { progress },
            color = palette.onPeachTile,
            trackColor = palette.onPeachTile.copy(alpha = 0.18f),
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(FokuslahPillShape),
        )
    }
}

@Composable
private fun PolicySwitchRow(
    label: String,
    checked: Boolean,
    enabled: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.weight(1f).padding(end = 12.dp),
        )
        Switch(
            checked = checked,
            enabled = enabled,
            onCheckedChange = onCheckedChange,
        )
    }
}

@Composable
private fun PolicyRadioRow(
    label: String,
    selected: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        RadioButton(
            selected = selected,
            enabled = enabled,
            onClick = onClick,
        )
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.weight(1f),
        )
    }
}

internal fun formatMinutesCompact(totalMinutes: Int): String {
    val safe = totalMinutes.coerceAtLeast(0)
    val hours = safe / 60
    val mins = safe % 60
    return when {
        hours > 0 && mins > 0 -> "${hours}h ${mins}m"
        hours > 0 -> "${hours}h"
        else -> "${mins}m"
    }
}
