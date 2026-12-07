package com.stuckqueuevalley.fokuslah.ui.allowlist

import android.util.LruCache
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.enforcement.AppPresetCategory
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPillButton
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

/** Lists all installed apps in a single preset category using the same card UI as Blocked apps. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PresetCategoryDetailScreen(
    category: AppPresetCategory,
    state: AllowlistUiState,
    onToggleBlocked: (String, Boolean) -> Unit,
    onSave: () -> Unit,
    onBack: () -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    val iconCache = remember { LruCache<String, ImageBitmap>(120) }
    val apps = state.appsForCategory(category)
    val blockedCount = apps.count { it.isBlocked }

    FokuslahAuraBackground {
        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
                    title = {
                        Text(
                            text = stringResource(category.titleRes()),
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
                FokuslahBadge(
                    text = stringResource(R.string.presets_blocked_ratio, blockedCount, apps.size),
                    containerColor = if (apps.isNotEmpty() && blockedCount == apps.size) {
                        palette.sageTile
                    } else {
                        palette.lavenderTile
                    },
                    contentColor = if (apps.isNotEmpty() && blockedCount == apps.size) {
                        palette.onSageTile
                    } else {
                        palette.onLavenderTile
                    },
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

                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 12.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    items(apps, key = { it.packageName }) { app ->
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
