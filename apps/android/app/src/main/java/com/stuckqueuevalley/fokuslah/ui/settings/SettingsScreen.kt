package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.R

@Composable
fun SettingsScreen(
    isLoggingOut: Boolean,
    onLogoutClick: () -> Unit,
    onDevicesClick: () -> Unit = {},
    endpointState: EndpointSettingsState? = null,
    onApiUrlChange: (String) -> Unit = {},
    onWebAppUrlChange: (String) -> Unit = {},
    onSaveEndpoints: () -> Unit = {},
    onResetEndpoints: () -> Unit = {},
) {
    Scaffold { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .imePadding()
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
