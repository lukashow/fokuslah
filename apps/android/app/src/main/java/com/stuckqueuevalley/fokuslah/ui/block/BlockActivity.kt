package com.stuckqueuevalley.fokuslah.ui.block

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahTheme
import dagger.hilt.android.AndroidEntryPoint

/**
 * Full-screen block overlay shown when a disallowed app is opened during active enforcement
 * (FR-ENF-06, enforcement.md §3, AC-ENF-09).
 */
@AndroidEntryPoint
class BlockActivity : ComponentActivity() {

    private var blockedAppName by mutableStateOf("")
    private var focusEndsAt by mutableStateOf<Long?>(null)
    private var dailyLockOnly by mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        applyIntent(intent)

        setContent {
            FokuslahTheme {
                val unlockVm: UnlockViewModel = hiltViewModel()
                val unlockState by unlockVm.state.collectAsStateWithLifecycle()
                BlockScreen(
                    blockedAppName = blockedAppName,
                    focusEndsAtEpochMs = focusEndsAt,
                    dailyLockOnly = dailyLockOnly,
                    unlockState = unlockState,
                    onGoHome = {
                        val home = Intent(Intent.ACTION_MAIN).apply {
                            addCategory(Intent.CATEGORY_HOME)
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK
                        }
                        runCatching { startActivity(home) }
                        finish()
                    },
                    onPhraseChange = unlockVm::onPhraseChange,
                    onTemporaryUnlock = unlockVm::requestTemporaryUnlock,
                    onEmergencyUnlock = unlockVm::requestEmergencyUnlock,
                    onUnlocked = { finish() },
                    onDismissSheet = unlockVm::reset,
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        applyIntent(intent)
    }

    private fun applyIntent(intent: Intent) {
        val blockedPackage = intent.getStringExtra(EXTRA_BLOCKED_PACKAGE).orEmpty()
        blockedAppName = resolveAppLabel(blockedPackage)
        focusEndsAt = intent.getLongExtra(EXTRA_FOCUS_ENDS_AT_MS, -1L).takeIf { it > 0L }
        dailyLockOnly = intent.getBooleanExtra(EXTRA_DAILY_LOCK_ONLY, false)
    }

    private fun resolveAppLabel(packageName: String): String {
        if (packageName.isBlank()) return ""
        return runCatching {
            val info = packageManager.getApplicationInfo(packageName, 0)
            packageManager.getApplicationLabel(info).toString()
        }.getOrDefault(packageName)
    }

    companion object {
        const val EXTRA_BLOCKED_PACKAGE = "extra_blocked_package"
        const val EXTRA_FOCUS_ENDS_AT_MS = "extra_focus_ends_at_ms"
        const val EXTRA_DAILY_LOCK_ONLY = "extra_daily_lock_only"

        fun createIntent(
            context: Context,
            blockedPackage: String,
            focusEndsAtEpochMs: Long? = null,
            dailyLockOnly: Boolean = false,
        ): Intent = Intent(context, BlockActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_BLOCKED_PACKAGE, blockedPackage)
            if (focusEndsAtEpochMs != null) {
                putExtra(EXTRA_FOCUS_ENDS_AT_MS, focusEndsAtEpochMs)
            }
            putExtra(EXTRA_DAILY_LOCK_ONLY, dailyLockOnly)
        }
    }
}

@Composable
fun BlockScreen(
    blockedAppName: String,
    focusEndsAtEpochMs: Long?,
    dailyLockOnly: Boolean,
    unlockState: UnlockUiState,
    onGoHome: () -> Unit,
    onPhraseChange: (String) -> Unit,
    onTemporaryUnlock: (Int) -> Unit,
    onEmergencyUnlock: () -> Unit,
    onUnlocked: () -> Unit,
    onDismissSheet: () -> Unit,
) {
    var showUnlockSheet by remember { mutableStateOf(false) }
    val remainingMinutes = focusEndsAtEpochMs?.let {
        ((it - System.currentTimeMillis()).coerceAtLeast(0L) / 60_000L).toInt()
    }

    Surface(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(32.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_tabler_lock),
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(64.dp),
            )
            Spacer(modifier = Modifier.height(20.dp))
            Text(
                text = stringResource(
                    R.string.block_screen_title,
                    blockedAppName.ifBlank { stringResource(R.string.block_screen_app_fallback) },
                ),
                style = MaterialTheme.typography.headlineSmall,
                textAlign = TextAlign.Center,
            )
            Spacer(modifier = Modifier.height(12.dp))
            val subtitle = when {
                dailyLockOnly -> stringResource(R.string.block_screen_daily_lock_body)
                remainingMinutes != null && remainingMinutes > 0 ->
                    stringResource(R.string.block_screen_focus_remaining, remainingMinutes)
                else -> stringResource(R.string.block_screen_focus_body)
            }
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
            Spacer(modifier = Modifier.height(32.dp))
            Button(
                onClick = onGoHome,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(stringResource(R.string.block_screen_go_home))
            }
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedButton(
                onClick = { showUnlockSheet = true },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(stringResource(R.string.block_screen_request_unlock))
            }
        }
    }

    if (showUnlockSheet) {
        UnlockSheet(
            state = unlockState,
            onPhraseChange = onPhraseChange,
            onTemporaryUnlock = onTemporaryUnlock,
            onEmergencyUnlock = onEmergencyUnlock,
            onUnlocked = {
                showUnlockSheet = false
                onUnlocked()
            },
            onDismiss = {
                showUnlockSheet = false
                onDismissSheet()
            },
        )
    }
}
