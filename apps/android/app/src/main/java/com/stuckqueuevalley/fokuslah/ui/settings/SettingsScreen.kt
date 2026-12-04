package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSuppressionMode

@Composable
fun SettingsScreen(
    isLoggingOut: Boolean,
    onLogoutClick: () -> Unit,
    onDevicesClick: () -> Unit = {},
    notificationSuppressionState: NotificationSuppressionUiState? = null,
    onSelectNotificationSuppressionMode: (NotificationSuppressionMode) -> Unit = {},
) {
    Scaffold { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text = stringResource(R.string.settings_title),
                style = MaterialTheme.typography.headlineMedium,
            )

            Text(
                text = stringResource(R.string.settings_version, BuildConfig.VERSION_NAME),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            OutlinedButton(
                onClick = onDevicesClick,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(stringResource(R.string.devices_title))
            }

            if (notificationSuppressionState != null &&
                notificationSuppressionState.loaded &&
                !notificationSuppressionState.featureDisabled
            ) {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(
                            text = stringResource(R.string.notification_suppression_mode_title),
                            style = MaterialTheme.typography.titleMedium,
                        )
                        Text(
                            text = stringResource(R.string.notification_suppression_mode_subtitle),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            RadioButton(
                                selected = notificationSuppressionState.mode == NotificationSuppressionMode.BLOCKED_APPS,
                                enabled = !notificationSuppressionState.saving,
                                onClick = {
                                    onSelectNotificationSuppressionMode(NotificationSuppressionMode.BLOCKED_APPS)
                                },
                            )
                            Text(
                                text = stringResource(R.string.notification_suppression_mode_blocked_only),
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            RadioButton(
                                selected = notificationSuppressionState.mode == NotificationSuppressionMode.ALL_NON_EXEMPT,
                                enabled = !notificationSuppressionState.saving,
                                onClick = {
                                    onSelectNotificationSuppressionMode(NotificationSuppressionMode.ALL_NON_EXEMPT)
                                },
                            )
                            Text(
                                text = stringResource(R.string.notification_suppression_mode_all_non_exempt),
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        if (notificationSuppressionState.updateError) {
                            Text(
                                text = stringResource(R.string.home_policy_update_failed),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error,
                            )
                        }
                    }
                }
            }

            OutlinedButton(
                onClick = onLogoutClick,
                enabled = !isLoggingOut,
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
