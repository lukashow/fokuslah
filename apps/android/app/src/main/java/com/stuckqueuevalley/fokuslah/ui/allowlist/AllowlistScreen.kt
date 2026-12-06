package com.stuckqueuevalley.fokuslah.ui.allowlist

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPillButton
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

/** Two-condition Android app blocklist editor. */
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
    val palette = MaterialTheme.fokuslahColors
    FokuslahAuraBackground {
        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
                    title = {
                        Text(
                            text = stringResource(R.string.allowlist_title),
                            style = MaterialTheme.typography.headlineMedium,
                        )
                    },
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
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                ) {
                    FokuslahPillButton(
                        text = stringResource(
                            if (state.isSaving) R.string.allowlist_saving else R.string.allowlist_save,
                        ),
                        onClick = onSave,
                        enabled = !state.isLoading && !state.isSaving && !state.loadFailed,
                        modifier = Modifier.fillMaxWidth(),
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
                    FokuslahBadge(
                        text = stringResource(R.string.allowlist_saved),
                        containerColor = palette.sageTile,
                        contentColor = palette.onSageTile,
                        iconRes = R.drawable.ic_tabler_check,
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
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        contentPadding = PaddingValues(bottom = 12.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(state.filteredApps, key = { it.packageName }) { app ->
                            FokuslahCard(contentPadding = PaddingValues(16.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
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
                                        FokuslahBadge(
                                            text = stringResource(R.string.allowlist_system_critical),
                                            containerColor = palette.lavenderTile,
                                            contentColor = palette.onLavenderTile,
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
                                        checked = app.blockDuringFocus,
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
                                        checked = app.blockBeforeDailyGoal,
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
