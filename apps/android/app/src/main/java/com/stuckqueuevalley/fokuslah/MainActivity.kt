package com.stuckqueuevalley.fokuslah

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.stuckqueuevalley.fokuslah.domain.enforcement.AllowedApps
import com.stuckqueuevalley.fokuslah.ui.navigation.FokuslahNavHost
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahTheme
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private var pendingLockdownCode by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        pendingLockdownCode = extractCodeFromIntent(intent)
        setContent {
            FokuslahTheme {
                FokuslahNavHost(
                    pendingLockdownCode = pendingLockdownCode,
                    onConsumeLockdownCode = { pendingLockdownCode = null },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        extractCodeFromIntent(intent)?.let { code ->
            pendingLockdownCode = code
        }
    }

    private fun extractCodeFromIntent(intent: Intent?): String? {
        val uri = intent?.data?.toString() ?: return null
        return AllowedApps.extractLockdownCode(uri)
    }
}
