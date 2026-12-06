package com.stuckqueuevalley.fokuslah

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.stuckqueuevalley.fokuslah.data.api.AuthHandoffCrypto
import com.stuckqueuevalley.fokuslah.data.api.AuthHandoffManager
import com.stuckqueuevalley.fokuslah.domain.enforcement.AllowedApps
import com.stuckqueuevalley.fokuslah.ui.navigation.FokuslahNavHost
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahTheme
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var authHandoffManager: AuthHandoffManager

    private var pendingLockdownCode by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        handleIncomingIntent(intent)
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
        handleIncomingIntent(intent)
    }

    private fun handleIncomingIntent(intent: Intent?) {
        val uri = intent?.data?.toString() ?: return
        AllowedApps.extractLockdownCode(uri)?.let { code ->
            pendingLockdownCode = code
        }
        AuthHandoffCrypto.parseCallbackUri(uri)?.let { callback ->
            authHandoffManager.deliverCallback(callback)
        }
    }
}
