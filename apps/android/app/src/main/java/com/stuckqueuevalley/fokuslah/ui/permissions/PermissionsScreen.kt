package com.stuckqueuevalley.fokuslah.ui.permissions

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.stuckqueuevalley.fokuslah.R

private enum class DisclosureTarget {
    ACCESSIBILITY,
    NOTIFICATION_LISTENER,
}

/**
 * Prominent disclosure and permission setup screen (android-app.md §2, enforcement.md §9).
 * Always displays a clear disclosure dialog before opening Accessibility or Notification Listener
 * system settings.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PermissionsScreen(
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var statuses by remember { mutableStateOf(PermissionStatusChecker.check(context)) }
    var disclosure by remember { mutableStateOf<DisclosureTarget?>(null) }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) {
        statuses = PermissionStatusChecker.check(context)
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                statuses = PermissionStatusChecker.check(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.permissions_title)) },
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
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = stringResource(R.string.permissions_intro),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            PermissionCard(
                title = stringResource(R.string.permissions_accessibility_title),
                description = stringResource(R.string.permissions_accessibility_summary),
                granted = statuses.accessibilityEnabled,
                onAction = { disclosure = DisclosureTarget.ACCESSIBILITY },
            )

            PermissionCard(
                title = stringResource(R.string.permissions_notification_listener_title),
                description = stringResource(R.string.permissions_notification_listener_summary),
                granted = statuses.notificationListenerEnabled,
                onAction = { disclosure = DisclosureTarget.NOTIFICATION_LISTENER },
            )

            PermissionCard(
                title = stringResource(R.string.permissions_post_notifications_title),
                description = stringResource(R.string.permissions_post_notifications_summary),
                granted = statuses.postNotificationsGranted,
                onAction = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                },
            )

            PermissionCard(
                title = stringResource(R.string.permissions_battery_title),
                description = stringResource(R.string.permissions_battery_summary),
                granted = statuses.batteryOptimizationIgnored,
                onAction = {
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                        data = Uri.parse("package:${context.packageName}")
                    }
                    runCatching { context.startActivity(intent) }
                },
            )
        }
    }

    disclosure?.let { target ->
        val (titleRes, bodyRes, action) = when (target) {
            DisclosureTarget.ACCESSIBILITY -> Triple(
                R.string.disclosure_accessibility_title,
                R.string.disclosure_accessibility_body,
                Settings.ACTION_ACCESSIBILITY_SETTINGS,
            )
            DisclosureTarget.NOTIFICATION_LISTENER -> Triple(
                R.string.disclosure_notification_title,
                R.string.disclosure_notification_body,
                Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS,
            )
        }
        AlertDialog(
            onDismissRequest = { disclosure = null },
            title = { Text(stringResource(titleRes)) },
            text = { Text(stringResource(bodyRes)) },
            confirmButton = {
                Button(
                    onClick = {
                        disclosure = null
                        runCatching { context.startActivity(Intent(action)) }
                    },
                ) {
                    Text(stringResource(R.string.disclosure_continue))
                }
            },
            dismissButton = {
                TextButton(onClick = { disclosure = null }) {
                    Text(stringResource(R.string.common_cancel))
                }
            },
        )
    }
}

@Composable
private fun PermissionCard(
    title: String,
    description: String,
    granted: Boolean,
    onAction: () -> Unit,
) {
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.weight(1f),
                )
                Text(
                    text = stringResource(
                        if (granted) R.string.permissions_status_enabled
                        else R.string.permissions_status_disabled,
                    ),
                    style = MaterialTheme.typography.labelMedium,
                    color = if (granted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                )
            }
            Text(
                text = description,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (!granted) {
                OutlinedButton(onClick = onAction) {
                    Text(stringResource(R.string.permissions_open_settings))
                }
            }
        }
    }
}
