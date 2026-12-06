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
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahPillShape
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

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

    FokuslahAuraBackground {
        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
                    title = {
                        Text(
                            text = stringResource(R.string.permissions_title),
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
        ) { padding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = stringResource(R.string.permissions_intro),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 4.dp),
                )

                PermissionCard(
                    title = stringResource(R.string.permissions_accessibility_title),
                    description = stringResource(R.string.permissions_accessibility_summary),
                    granted = statuses.accessibilityEnabled,
                    onEnable = { disclosure = DisclosureTarget.ACCESSIBILITY },
                    onManage = {
                        runCatching { context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
                    },
                )

                PermissionCard(
                    title = stringResource(R.string.permissions_notification_listener_title),
                    description = stringResource(R.string.permissions_notification_listener_summary),
                    granted = statuses.notificationListenerEnabled,
                    onEnable = { disclosure = DisclosureTarget.NOTIFICATION_LISTENER },
                    onManage = {
                        runCatching {
                            context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                        }
                    },
                )

                PermissionCard(
                    title = stringResource(R.string.permissions_post_notifications_title),
                    description = stringResource(R.string.permissions_post_notifications_summary),
                    granted = statuses.postNotificationsGranted,
                    onEnable = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        } else {
                            openAppNotificationSettings(context)
                        }
                    },
                    onManage = { openAppNotificationSettings(context) },
                )

                PermissionCard(
                    title = stringResource(R.string.permissions_battery_title),
                    description = stringResource(R.string.permissions_battery_summary),
                    granted = statuses.batteryOptimizationIgnored,
                    onEnable = {
                        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                            data = Uri.parse("package:${context.packageName}")
                        }
                        runCatching { context.startActivity(intent) }
                    },
                    onManage = { openBatteryOptimizationSettings(context) },
                )
            }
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
                    shape = FokuslahPillShape,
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
    onEnable: () -> Unit,
    onManage: () -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    FokuslahCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.weight(1f).padding(end = 8.dp),
            )
            FokuslahBadge(
                text = stringResource(
                    if (granted) R.string.permissions_status_enabled
                    else R.string.permissions_status_disabled,
                ),
                containerColor = if (granted) palette.sageTile else palette.peachTile,
                contentColor = if (granted) palette.onSageTile else palette.onPeachTile,
            )
        }
        Text(
            text = description,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (!granted) {
            FokuslahOutlinedPillButton(
                text = stringResource(R.string.permissions_open_settings),
                onClick = onEnable,
            )
        } else {
            TextButton(
                onClick = onManage,
                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_tabler_settings),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = stringResource(R.string.permissions_manage_settings),
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }
    }
}

private fun openAppNotificationSettings(context: android.content.Context) {
    val notifIntent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
        putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
    }
    if (runCatching { context.startActivity(notifIntent) }.isFailure) {
        openAppDetailsSettings(context)
    }
}

private fun openBatteryOptimizationSettings(context: android.content.Context) {
    val batteryIntent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
    if (runCatching { context.startActivity(batteryIntent) }.isFailure) {
        openAppDetailsSettings(context)
    }
}

private fun openAppDetailsSettings(context: android.content.Context) {
    val detailsIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.parse("package:${context.packageName}")
    }
    runCatching { context.startActivity(detailsIntent) }
}
