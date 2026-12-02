package com.stuckqueuevalley.fokuslah

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.stuckqueuevalley.fokuslah.ui.navigation.FokuslahNavHost
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahTheme
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            FokuslahTheme {
                FokuslahNavHost()
            }
        }
    }
}
