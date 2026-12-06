package com.stuckqueuevalley.fokuslah.ui.status

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.service.FokuslahAccessibilityService
import com.stuckqueuevalley.fokuslah.ui.block.UnlockSheet
import com.stuckqueuevalley.fokuslah.ui.block.UnlockUiState
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahGoalRing
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPillButton
import com.stuckqueuevalley.fokuslah.ui.permissions.PermissionStatusChecker
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

/**
 * Fokuslah Bento Home screen:
 * - Standard flavor: focused Hand Detection Companion status, daily goal ring, and device link.
 * - Full flavor: adds App Blocking lock status, policy switches, permissions, allowlist, and lockdown QR.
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
    val nowMs = System.currentTimeMillis()
    val isLocked = appBlockingEnabled && enf != null && enf.androidActive && nowMs < enf.validUntilEpochMs
    val blockingConfigured = appBlockingEnabled &&
        (isLocked || state.policy.androidFocusEnabled || state.policy.androidDailyEnabled)
    val palette = MaterialTheme.fokuslahColors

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
                            text = stringResource(R.string.app_name),
                            style = MaterialTheme.typography.headlineMedium,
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
                    if (appBlockingEnabled) {
                        IconButton(onClick = onRefresh, enabled = !state.isSyncing) {
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_refresh),
                                contentDescription = stringResource(R.string.home_sync_now),
                            )
                        }
                    }
                },
            )

            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                // Hero card: Hand Detection Companion status (present in BOTH standard & full flavors)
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

                // Daily goal ring card (when server goal data is present)
                val target = enf?.dailyTargetMinutes
                if (target != null && target > 0) {
                    val progress = enf.dailyProgressMinutes.toInt().coerceAtLeast(0)
                    val fraction = (progress.toFloat() / target.toFloat()).coerceIn(0f, 1f)
                    val percent = (fraction * 100).toInt()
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
                                    text = stringResource(R.string.home_daily_goal_progress, progress, target),
                                    style = MaterialTheme.typography.headlineMedium,
                                )
                            }
                        }
                    }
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
                                text = stringResource(R.string.home_notifications_snoozed),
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
