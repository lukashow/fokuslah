package com.stuckqueuevalley.fokuslah.ui.allowlist

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R

/** Two-condition Android app allowlist editor (android-app.md §2, enforcement.md §3). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AllowlistScreen(
    state: AllowlistUiState,
    onSearchChange: (String) -> Unit,
    onToggleFocus: (String, Boolean) -> Unit,
    onToggleDaily: (String, Boolean) -> Unit,
    onSave: () -> Unit,
    onBack: () -> Unit,
) {
    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.allowlist_title)) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_arrow_left),
                            contentDescription = stringResource(R.string.common_back),
                        )
                    }
                },
            )
        },
        bottomBar = {
            Button(
                onClick = onSave,
                enabled = !state.isLoading && !state.isSaving && !state.loadFailed,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
            ) {
                Text(
                    stringResource(
                        if (state.isSaving) R.string.allowlist_saving else R.string.allowlist_save,
                    ),
                )
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            OutlinedTextField(
                value = state.searchQuery,
                onValueChange = onSearchChange,
                singleLine = true,
                label = { Text(stringResource(R.string.allowlist_search)) },
                modifier = Modifier.fillMaxWidth(),
            )

            if (state.savedBanner) {
                Text(
                    text = stringResource(R.string.allowlist_saved),
                    color = MaterialTheme.colorScheme.primary,
                    style = MaterialTheme.typography.bodySmall,
                )
            }

            state.error?.let { err ->
                val msg = when (err) {
                    AllowlistError.FEATURE_DISABLED -> R.string.enforcement_error_disabled
                    AllowlistError.RULE_LIMIT -> R.string.allowlist_error_limit
                    AllowlistError.NETWORK -> R.string.allowlist_error_network
                }
                Text(
                    text = stringResource(msg),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall,
                )
            }

            if (state.isLoading) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator()
                }
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    items(state.filteredApps, key = { it.packageName }) { app ->
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = app.label,
                                            style = MaterialTheme.typography.titleSmall,
                                        )
                                        Text(
                                            text = app.packageName,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    if (app.isSystemCritical) {
                                        Text(
                                            text = stringResource(R.string.allowlist_system_critical),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = stringResource(R.string.allowlist_during_focus),
                                        style = MaterialTheme.typography.bodySmall,
                                    )
                                    Switch(
                                        checked = app.allowDuringFocus,
                                        onCheckedChange = { onToggleFocus(app.packageName, it) },
                                        enabled = !app.isSystemCritical,
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = stringResource(R.string.allowlist_before_daily_goal),
                                        style = MaterialTheme.typography.bodySmall,
                                    )
                                    Switch(
                                        checked = app.allowBeforeDailyGoal,
                                        onCheckedChange = { onToggleDaily(app.packageName, it) },
                                        enabled = !app.isSystemCritical,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
