package com.stuckqueuevalley.fokuslah.ui.devices

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import com.stuckqueuevalley.fokuslah.sdk.model.DeviceWithPresenceOutput
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DevicesScreen(
    state: DevicesState,
    onRefresh: () -> Unit,
    onStartRename: (String, String) -> Unit,
    onRenameTextChange: (String) -> Unit,
    onConfirmRename: () -> Unit,
    onCancelRename: () -> Unit,
    onRemove: (String) -> Unit,
    onBack: () -> Unit,
) {
    FokuslahAuraBackground {
        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
                    title = {
                        Text(
                            text = stringResource(R.string.devices_title),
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
                    actions = {
                        IconButton(onClick = onRefresh, enabled = !state.isLoading) {
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_refresh),
                                contentDescription = stringResource(R.string.home_sync_now),
                            )
                        }
                    },
                )
            },
        ) { padding ->
            when {
                state.isLoading -> {
                    Box(
                        modifier = Modifier.fillMaxSize().padding(padding),
                        contentAlignment = Alignment.Center,
                    ) {
                        CircularProgressIndicator()
                    }
                }
                state.error -> {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(padding).padding(24.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        FokuslahCard {
                            Text(
                                text = stringResource(R.string.devices_error),
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            Spacer(Modifier.height(4.dp))
                            FokuslahOutlinedPillButton(
                                text = stringResource(R.string.retry),
                                onClick = onRefresh,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
                state.devices.isEmpty() -> {
                    Box(
                        modifier = Modifier.fillMaxSize().padding(padding).padding(24.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        FokuslahCard {
                            Text(
                                text = stringResource(R.string.devices_empty),
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
                else -> {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize().padding(padding),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(state.devices, key = { it.id.toString() }) { device ->
                            DeviceCard(
                                device = device,
                                onRename = { onStartRename(device.id.toString(), device.name) },
                                onRemove = { onRemove(device.id.toString()) },
                            )
                        }
                    }
                }
            }
        }
    }

    if (state.renamingDeviceId != null) {
        RenameDialog(
            text = state.renameText,
            onTextChange = onRenameTextChange,
            onConfirm = onConfirmRename,
            onDismiss = onCancelRename,
        )
    }
}

@Composable
private fun DeviceCard(
    device: DeviceWithPresenceOutput,
    onRename: () -> Unit,
    onRemove: () -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    FokuslahCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = device.name,
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(8.dp))
            FokuslahBadge(
                text = stringResource(
                    if (device.online) R.string.devices_online else R.string.devices_offline,
                ),
                containerColor = if (device.online) palette.sageTile else palette.mistTile,
                contentColor = if (device.online) palette.onSageTile else palette.onMistTile,
            )
        }
        Text(
            text = "${device.type.value} • ${device.platform.value}",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TextButton(onClick = onRename) {
                Text(stringResource(R.string.devices_rename))
            }
            TextButton(onClick = onRemove) {
                Text(
                    text = stringResource(R.string.devices_remove),
                    color = MaterialTheme.colorScheme.error,
                )
            }
        }
    }
}

@Composable
private fun RenameDialog(
    text: String,
    onTextChange: (String) -> Unit,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.devices_rename_title)) },
        text = {
            OutlinedTextField(
                value = text,
                onValueChange = onTextChange,
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        },
        confirmButton = {
            TextButton(onClick = onConfirm, enabled = text.isNotBlank()) {
                Text(stringResource(R.string.ok))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.cancel))
            }
        },
    )
}
