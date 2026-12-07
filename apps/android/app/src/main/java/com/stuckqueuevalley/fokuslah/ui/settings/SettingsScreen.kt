package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSnoozeScope
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahPillShape
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    isLoggingOut: Boolean,
    onLogoutClick: () -> Unit,
    profile: SettingsProfile? = null,
    onDevicesClick: () -> Unit = {},
    onBlockedAppsClick: () -> Unit = {},
    phoneBlockingState: PhoneBlockingSettingsUiState? = null,
    onToggleFocusLock: (Boolean) -> Unit = {},
    onToggleDailyLock: (Boolean) -> Unit = {},
    onToggleSuppressNotifications: (Boolean) -> Unit = {},
    onSelectNotificationSnoozeScope: (NotificationSnoozeScope) -> Unit = {},
    onLockdownScanClick: () -> Unit = {},
    endpointState: EndpointSettingsState? = null,
    onApiUrlChange: (String) -> Unit = {},
    onWebAppUrlChange: (String) -> Unit = {},
    onSaveEndpoints: () -> Unit = {},
    onResetEndpoints: () -> Unit = {},
    contentPadding: PaddingValues = PaddingValues(0.dp),
) {
    val palette = MaterialTheme.fokuslahColors
    val isFull = BuildConfig.ENABLE_APP_BLOCKING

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
                        text = stringResource(R.string.settings_title),
                        style = MaterialTheme.typography.headlineMedium,
                    )
                },
            )

            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .imePadding()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                if (profile != null) {
                    FokuslahCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(CircleShape)
                                    .background(palette.lavenderTile),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = profile.displayName.firstOrNull()?.uppercase() ?: "F",
                                    style = MaterialTheme.typography.titleLarge,
                                    color = palette.onLavenderTile,
                                )
                            }
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(2.dp),
                            ) {
                                Text(
                                    text = profile.displayName,
                                    style = MaterialTheme.typography.titleMedium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = profile.email,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }

                FokuslahCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = stringResource(R.string.app_name),
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                text = stringResource(R.string.settings_version, BuildConfig.VERSION_NAME),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        FokuslahBadge(
                            text = stringResource(
                                if (isFull) R.string.edition_full_label else R.string.edition_standard_label,
                            ),
                            containerColor = if (isFull) palette.lavenderTile else palette.skyTile,
                            contentColor = if (isFull) palette.onLavenderTile else palette.onSkyTile,
                        )
                    }

                    FokuslahOutlinedPillButton(
                        text = stringResource(R.string.devices_title),
                        onClick = onDevicesClick,
                        iconRes = R.drawable.ic_tabler_device_mobile,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                if (isFull && phoneBlockingState != null && !phoneBlockingState.featureDisabled) {
                    FokuslahOutlinedPillButton(
                        text = stringResource(R.string.home_nav_allowlist),
                        onClick = onBlockedAppsClick,
                        iconRes = R.drawable.ic_tabler_lock,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    FokuslahCard {
                        Text(
                            text = stringResource(R.string.home_policy_title),
                            style = MaterialTheme.typography.titleMedium,
                        )
                        SettingsPolicySwitchRow(
                            label = stringResource(R.string.home_policy_focus_lock),
                            checked = phoneBlockingState.androidFocusEnabled,
                            enabled = !phoneBlockingState.saving,
                            onCheckedChange = onToggleFocusLock,
                        )
                        SettingsPolicySwitchRow(
                            label = stringResource(R.string.home_policy_daily_lock),
                            checked = phoneBlockingState.androidDailyEnabled,
                            enabled = !phoneBlockingState.saving,
                            onCheckedChange = onToggleDailyLock,
                        )
                        SettingsPolicySwitchRow(
                            label = stringResource(R.string.home_policy_suppress_notifications),
                            checked = phoneBlockingState.suppressNotifications,
                            enabled = !phoneBlockingState.saving,
                            onCheckedChange = onToggleSuppressNotifications,
                        )
                        if (phoneBlockingState.suppressNotifications) {
                            Text(
                                text = stringResource(R.string.notification_suppression_mode_title),
                                style = MaterialTheme.typography.titleSmall,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                            Text(
                                text = stringResource(R.string.notification_suppression_mode_subtitle),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            NotificationModeRadioRow(
                                label = stringResource(R.string.notification_suppression_mode_blocked_only),
                                selected = phoneBlockingState.notificationSuppressionMode == NotificationSnoozeScope.BLOCKED_APPS,
                                enabled = !phoneBlockingState.saving,
                                onClick = {
                                    onSelectNotificationSnoozeScope(NotificationSnoozeScope.BLOCKED_APPS)
                                },
                            )
                            NotificationModeRadioRow(
                                label = stringResource(R.string.notification_suppression_mode_all_non_exempt),
                                selected = phoneBlockingState.notificationSuppressionMode == NotificationSnoozeScope.ALL_NON_EXEMPT,
                                enabled = !phoneBlockingState.saving,
                                onClick = {
                                    onSelectNotificationSnoozeScope(NotificationSnoozeScope.ALL_NON_EXEMPT)
                                },
                            )
                        }
                        if (phoneBlockingState.dailyGoalRequired) {
                            Text(
                                text = stringResource(R.string.home_policy_daily_goal_required),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error,
                            )
                        } else if (phoneBlockingState.offlineDisabledNotice) {
                            Text(
                                text = stringResource(R.string.policy_offline_disabled_notice),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        } else if (phoneBlockingState.offlineRequiresConnection) {
                            Text(
                                text = stringResource(R.string.policy_offline_requires_connection),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error,
                            )
                        } else if (phoneBlockingState.updateError) {
                            Text(
                                text = stringResource(R.string.home_policy_update_failed),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error,
                            )
                        }
                        FokuslahOutlinedPillButton(
                            text = stringResource(R.string.home_nav_lockdown_scan),
                            onClick = onLockdownScanClick,
                            iconRes = R.drawable.ic_tabler_shield_lock,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 4.dp),
                        )
                    }
                }

                if (endpointState != null) {
                    EndpointSettingsCard(
                        state = endpointState,
                        onApiUrlChange = onApiUrlChange,
                        onWebAppUrlChange = onWebAppUrlChange,
                        onSave = onSaveEndpoints,
                        onReset = onResetEndpoints,
                    )
                }

                OutlinedButton(
                    onClick = onLogoutClick,
                    enabled = !isLoggingOut && endpointState?.isSaving != true,
                    shape = FokuslahPillShape,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (isLoggingOut) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                        )
                    } else {
                        Text(stringResource(R.string.settings_logout))
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsPolicySwitchRow(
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
private fun NotificationModeRadioRow(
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
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.weight(1f),
        )
    }
}
