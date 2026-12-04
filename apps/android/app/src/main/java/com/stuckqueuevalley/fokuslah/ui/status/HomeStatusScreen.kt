package com.stuckqueuevalley.fokuslah.ui.status

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSuppressionMode
import com.stuckqueuevalley.fokuslah.service.FokuslahAccessibilityService
import com.stuckqueuevalley.fokuslah.ui.block.UnlockSheet
import com.stuckqueuevalley.fokuslah.ui.block.UnlockUiState
import com.stuckqueuevalley.fokuslah.ui.permissions.PermissionStatusChecker

/**
 * Companion Home Status Screen (android-app.md §2 & §5):
 * displays current lock status, active session observer state, daily goal progress,
 * and quick navigation to permissions, allowlist, lockdown QR, devices, and settings.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeStatusScreen(
    state: HomeStatusUiState,
    unlockState: UnlockUiState,
    onRefresh: () -> Unit,
    onToggleFocusLock: (Boolean) -> Unit = {},
    onToggleDailyLock: (Boolean) -> Unit = {},
    onToggleSuppressNotifications: (Boolean) -> Unit = {},
    onSelectNotificationSuppressionMode: (NotificationSuppressionMode) -> Unit = {},
    onOpenPermissions: () -> Unit,
    onOpenAllowlist: () -> Unit,
    onOpenLockdownScan: () -> Unit,
    onOpenDevices: () -> Unit,
    onOpenSettings: () -> Unit,
    onPhraseChange: (String) -> Unit,
    onTemporaryUnlock: (Int) -> Unit,
    onEmergencyUnlock: () -> Unit,
    onDismissUnlock: () -> Unit,
) {
    var showUnlockSheet by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val serviceConnected by FokuslahAccessibilityService.connectedFlow.collectAsStateWithLifecycle()
    val accessibilityActive = serviceConnected && PermissionStatusChecker.isAccessibilityEnabled(context)
    val enf = state.enforcement
    val nowMs = System.currentTimeMillis()
    val isLocked = enf != null && enf.androidActive && nowMs < enf.validUntilEpochMs
    val blockingConfigured = isLocked || state.policy.androidFocusEnabled || state.policy.androidDailyEnabled

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.app_name)) },
                actions = {
                    IconButton(onClick = onRefresh, enabled = !state.isSyncing) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_refresh),
                            contentDescription = stringResource(R.string.home_sync_now),
                        )
                    }
                    IconButton(onClick = onOpenSettings) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_settings),
                            contentDescription = stringResource(R.string.settings_title),
                        )
                    }
                },
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (blockingConfigured && !state.featureDisabled && !accessibilityActive) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                    ),
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = stringResource(R.string.home_accessibility_inactive_title),
                            style = MaterialTheme.typography.titleSmall,
                        )
                        Text(
                            text = stringResource(R.string.home_accessibility_inactive_body),
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Button(
                            onClick = onOpenPermissions,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(stringResource(R.string.home_accessibility_inactive_action))
                        }
                    }
                }
            }

            Card(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_lock),
                            contentDescription = null,
                            tint = if (isLocked) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            text = stringResource(
                                when {
                                    state.featureDisabled -> R.string.home_lock_disabled
                                    isLocked && enf.focusLockActive -> R.string.home_lock_focus_active
                                    isLocked && enf.dailyLockActive -> R.string.home_lock_daily_active
                                    else -> R.string.home_lock_inactive
                                },
                            ),
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }

                    if (isLocked && enf.suppressNotifications) {
                        val snoozeRes = when (enf.notificationSuppressionMode) {
                            NotificationSuppressionMode.BLOCKED_APPS ->
                                R.string.home_notifications_snoozed_blocked_only
                            NotificationSuppressionMode.ALL_NON_EXEMPT ->
                                R.string.home_notifications_snoozed
                        }
                        Text(
                            text = stringResource(snoozeRes),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }

                    if (isLocked) {
                        OutlinedButton(
                            onClick = { showUnlockSheet = true },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(stringResource(R.string.block_screen_request_unlock))
                        }
                    }
                }
            }

            val target = enf?.dailyTargetMinutes
            if (target != null && target > 0) {
                val progress = enf.dailyProgressMinutes.toInt().coerceAtLeast(0)
                val fraction = (progress.toFloat() / target.toFloat()).coerceIn(0f, 1f)
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = stringResource(R.string.home_daily_goal_title),
                            style = MaterialTheme.typography.titleSmall,
                        )
                        LinearProgressIndicator(
                            progress = { fraction },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Text(
                            text = stringResource(R.string.home_daily_goal_progress, progress, target),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            if (state.policy.loaded && !state.featureDisabled) {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = stringResource(R.string.home_policy_title),
                            style = MaterialTheme.typography.titleSmall,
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
                                selected = state.policy.notificationSuppressionMode == NotificationSuppressionMode.BLOCKED_APPS,
                                enabled = !state.policy.saving,
                                onClick = {
                                    onSelectNotificationSuppressionMode(NotificationSuppressionMode.BLOCKED_APPS)
                                },
                            )
                            PolicyRadioRow(
                                label = stringResource(R.string.notification_suppression_mode_all_non_exempt),
                                selected = state.policy.notificationSuppressionMode == NotificationSuppressionMode.ALL_NON_EXEMPT,
                                enabled = !state.policy.saving,
                                onClick = {
                                    onSelectNotificationSuppressionMode(NotificationSuppressionMode.ALL_NON_EXEMPT)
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
            }

            Button(onClick = onOpenPermissions, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.home_nav_permissions))
            }
            OutlinedButton(onClick = onOpenAllowlist, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.home_nav_allowlist))
            }
            OutlinedButton(onClick = onOpenLockdownScan, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.home_nav_lockdown_scan))
            }
            OutlinedButton(onClick = onOpenDevices, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.devices_title))
            }
        }
    }

    if (showUnlockSheet) {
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
