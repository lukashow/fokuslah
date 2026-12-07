package com.stuckqueuevalley.fokuslah.ui.allowlist

import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.graphics.drawable.toBitmap
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPillButton
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahRadii
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Simplified single-checkbox Android app blocklist editor with Presets entry point. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AllowlistScreen(
    state: AllowlistUiState,
    onSearchChange: (String) -> Unit,
    onToggleBlocked: (String, Boolean) -> Unit,
    onOpenPresets: () -> Unit,
    onSave: () -> Unit,
    onBack: () -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    val iconCache = remember { LruCache<String, ImageBitmap>(120) }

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
                        enabled = !state.isLoading && !state.isSaving && state.savingCategory == null && !state.loadFailed,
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

                FokuslahOutlinedPillButton(
                    text = stringResource(R.string.allowlist_presets_button),
                    onClick = onOpenPresets,
                    enabled = !state.isLoading && !state.loadFailed,
                    iconRes = R.drawable.ic_tabler_sparkles,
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

                AllowlistErrorBanner(error = state.error)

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
                            BlockedAppCard(
                                app = app,
                                iconCache = iconCache,
                                onToggleBlocked = { onToggleBlocked(app.packageName, it) },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun AllowlistErrorBanner(error: AllowlistError?) {
    error?.let { err ->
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
}

@Composable
internal fun BlockedAppCard(
    app: AllowlistAppRow,
    iconCache: LruCache<String, ImageBitmap>,
    onToggleBlocked: (Boolean) -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    val toggleEnabled = !app.isSystemCritical

    FokuslahCard(
        modifier = Modifier
            .clip(RoundedCornerShape(FokuslahRadii.Card))
            .clickable(
                enabled = toggleEnabled,
                role = Role.Checkbox,
                onClick = { onToggleBlocked(!app.isBlocked) },
            ),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            AppIconTile(
                packageName = app.packageName,
                iconCache = iconCache,
                modifier = Modifier.size(42.dp),
            )

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    text = app.label,
                    style = MaterialTheme.typography.titleSmall,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                when {
                    app.isSystemCritical -> {
                        Text(
                            text = stringResource(R.string.allowlist_system_critical),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    app.isBlocked -> {
                        Text(
                            text = stringResource(R.string.allowlist_blocked_label),
                            style = MaterialTheme.typography.bodySmall,
                            color = palette.accentIndigo,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            Checkbox(
                checked = app.isBlocked,
                onCheckedChange = null,
                enabled = toggleEnabled,
            )
        }
    }
}

@Composable
internal fun AppIconTile(
    packageName: String,
    iconCache: LruCache<String, ImageBitmap>,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val iconSizePx = with(LocalDensity.current) { 42.dp.roundToPx().coerceAtLeast(48) }
    val bitmap by produceState<ImageBitmap?>(
        initialValue = iconCache.get(packageName),
        key1 = packageName,
    ) {
        if (value != null) return@produceState
        val loaded = withContext(Dispatchers.IO) {
            runCatching {
                context.packageManager
                    .getApplicationIcon(packageName)
                    .toBitmap(width = iconSizePx, height = iconSizePx)
                    .asImageBitmap()
            }.getOrNull()
        }
        if (loaded != null) {
            iconCache.put(packageName, loaded)
            value = loaded
        }
    }

    val shape = RoundedCornerShape(10.dp)
    if (bitmap != null) {
        Image(
            bitmap = bitmap!!,
            contentDescription = null,
            modifier = modifier.clip(shape),
        )
    } else {
        val palette = MaterialTheme.fokuslahColors
        Box(
            modifier = modifier
                .clip(shape)
                .background(palette.mistTile),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_tabler_brand_android),
                contentDescription = null,
                tint = palette.onMistTile,
                modifier = Modifier.size(22.dp),
            )
        }
    }
}
