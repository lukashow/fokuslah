package com.stuckqueuevalley.fokuslah.ui.allowlist

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.enforcement.AppPresetCategory
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPillButton
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahRadii
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

/** Preset categories overview screen: one-tap Enable/Disable per category + tap card for detail. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BlocklistPresetsScreen(
    state: AllowlistUiState,
    onCategoryClick: (AppPresetCategory) -> Unit,
    onSetCategoryEnabled: (AppPresetCategory, Boolean) -> Unit,
    onBack: () -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    val categories = state.presetCategories

    FokuslahAuraBackground {
        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
                    title = {
                        Text(
                            text = stringResource(R.string.presets_title),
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
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = stringResource(R.string.presets_intro),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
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
                } else if (categories.isEmpty()) {
                    FokuslahCard {
                        Text(
                            text = stringResource(R.string.presets_empty),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                } else {
                    LazyColumn(
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        contentPadding = PaddingValues(bottom = 16.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(categories, key = { it.category.id }) { summary ->
                            PresetCategoryCard(
                                summary = summary,
                                isSavingThis = state.savingCategory == summary.category,
                                anySaving = state.isSaving || state.savingCategory != null,
                                onCardClick = { onCategoryClick(summary.category) },
                                onToggleAll = { enabled ->
                                    onSetCategoryEnabled(summary.category, enabled)
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PresetCategoryCard(
    summary: PresetCategorySummary,
    isSavingThis: Boolean,
    anySaving: Boolean,
    onCardClick: () -> Unit,
    onToggleAll: (Boolean) -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    val (tileBg, tileFg) = categoryTileColors(summary.category)

    FokuslahCard(
        modifier = Modifier
            .clip(RoundedCornerShape(FokuslahRadii.Card))
            .clickable(onClick = onCardClick),
        contentPadding = PaddingValues(18.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(42.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(tileBg),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painter = painterResource(summary.category.iconRes()),
                    contentDescription = null,
                    tint = tileFg,
                    modifier = Modifier.size(22.dp),
                )
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    text = stringResource(summary.category.titleRes()),
                    style = MaterialTheme.typography.titleMedium,
                )
                Text(
                    text = stringResource(R.string.presets_apps_count, summary.totalCount),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            FokuslahBadge(
                text = stringResource(R.string.presets_blocked_count, summary.blockedCount),
                containerColor = when {
                    summary.isFullyEnabled -> palette.sageTile
                    summary.blockedCount > 0 -> palette.lavenderTile
                    else -> palette.mistTile
                },
                contentColor = when {
                    summary.isFullyEnabled -> palette.onSageTile
                    summary.blockedCount > 0 -> palette.onLavenderTile
                    else -> palette.onMistTile
                },
            )

            Icon(
                painter = painterResource(R.drawable.ic_tabler_chevron_right),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(18.dp),
            )
        }

        if (summary.isFullyEnabled) {
            FokuslahOutlinedPillButton(
                text = stringResource(
                    if (isSavingThis) R.string.allowlist_saving else R.string.presets_action_disable,
                ),
                onClick = { onToggleAll(false) },
                enabled = !anySaving,
                modifier = Modifier.fillMaxWidth(),
            )
        } else {
            FokuslahPillButton(
                text = stringResource(
                    if (isSavingThis) R.string.allowlist_saving else R.string.presets_action_enable,
                ),
                onClick = { onToggleAll(true) },
                enabled = !anySaving,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@StringRes
internal fun AppPresetCategory.titleRes(): Int = when (this) {
    AppPresetCategory.GAMES -> R.string.presets_category_games
    AppPresetCategory.SOCIAL_MEDIA -> R.string.presets_category_social_media
    AppPresetCategory.VIDEO_ENTERTAINMENT -> R.string.presets_category_video_entertainment
    AppPresetCategory.MESSAGING -> R.string.presets_category_messaging
    AppPresetCategory.SHOPPING -> R.string.presets_category_shopping
}

@DrawableRes
internal fun AppPresetCategory.iconRes(): Int = when (this) {
    AppPresetCategory.GAMES -> R.drawable.ic_tabler_puzzle
    AppPresetCategory.SOCIAL_MEDIA -> R.drawable.ic_tabler_users
    AppPresetCategory.VIDEO_ENTERTAINMENT -> R.drawable.ic_tabler_player_play
    AppPresetCategory.MESSAGING -> R.drawable.ic_tabler_message_chatbot
    AppPresetCategory.SHOPPING -> R.drawable.ic_tabler_briefcase
}

@Composable
private fun categoryTileColors(category: AppPresetCategory): Pair<Color, Color> {
    val palette = MaterialTheme.fokuslahColors
    return when (category) {
        AppPresetCategory.GAMES -> palette.lavenderTile to palette.onLavenderTile
        AppPresetCategory.SOCIAL_MEDIA -> palette.peachTile to palette.onPeachTile
        AppPresetCategory.VIDEO_ENTERTAINMENT -> palette.skyTile to palette.onSkyTile
        AppPresetCategory.MESSAGING -> palette.sageTile to palette.onSageTile
        AppPresetCategory.SHOPPING -> palette.waterTile to palette.onWaterTile
    }
}
