package com.stuckqueuevalley.fokuslah.ui.navigation

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.ui.auth.LoginScreen
import com.stuckqueuevalley.fokuslah.ui.auth.LoginViewModel
import com.stuckqueuevalley.fokuslah.ui.companion.CameraCompanionScreen
import com.stuckqueuevalley.fokuslah.ui.companion.CameraCompanionViewModel
import com.stuckqueuevalley.fokuslah.ui.companion.CompanionOfferSheet
import com.stuckqueuevalley.fokuslah.ui.companion.CompanionOfferViewModel
import com.stuckqueuevalley.fokuslah.ui.devices.DevicesScreen
import com.stuckqueuevalley.fokuslah.ui.devices.DevicesViewModel
import com.stuckqueuevalley.fokuslah.ui.settings.SettingsScreen
import com.stuckqueuevalley.fokuslah.ui.settings.SettingsViewModel

object Routes {
    const val LOGIN = "login"
    const val HOME = "home"
    const val SETTINGS = "settings"
    const val DEVICES = "devices"
    const val COMPANION = "companion"
}

@Composable
fun FokuslahNavHost(
    sessionViewModel: SessionViewModel = hiltViewModel(),
    companionOfferViewModel: CompanionOfferViewModel = hiltViewModel(),
) {
    val authState by sessionViewModel.authState.collectAsStateWithLifecycle()

    if (authState == AuthSessionState.LOADING) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }

    val navController = rememberNavController()
    val context = LocalContext.current
    val startDestination = remember {
        if (authState == AuthSessionState.AUTHENTICATED) Routes.HOME else Routes.LOGIN
    }
    val companionState by companionOfferViewModel.state.collectAsStateWithLifecycle()

    LaunchedEffect(authState) {
        if (authState == AuthSessionState.UNAUTHENTICATED &&
            navController.currentDestination?.route != Routes.LOGIN
        ) {
            navController.navigate(Routes.LOGIN) {
                popUpTo(0) { inclusive = true }
            }
        }
    }

    LaunchedEffect(companionState.openCompanionScreen, authState) {
        if (companionState.openCompanionScreen && authState == AuthSessionState.AUTHENTICATED) {
            companionOfferViewModel.consumeNavigationToCompanion()
            navController.navigate(Routes.COMPANION) {
                launchSingleTop = true
            }
        }
    }

    NavHost(navController = navController, startDestination = startDestination) {
        composable(Routes.LOGIN) {
            val vm: LoginViewModel = hiltViewModel()
            val state by vm.state.collectAsStateWithLifecycle()
            LoginScreen(
                state = state,
                onEmailChange = vm::onEmailChange,
                onPasswordChange = vm::onPasswordChange,
                onLogin = vm::login,
                onRegisterClick = {
                    val intent = Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("${BuildConfig.WEB_APP_URL}/register"),
                    )
                    runCatching { context.startActivity(intent) }
                },
                onLoginSuccess = {
                    navController.navigate(Routes.HOME) {
                        popUpTo(Routes.LOGIN) { inclusive = true }
                    }
                },
            )
        }
        composable(Routes.HOME) {
            val vm: SettingsViewModel = hiltViewModel()
            val isLoggingOut by vm.isLoggingOut.collectAsStateWithLifecycle()
            SettingsScreen(
                isLoggingOut = isLoggingOut,
                onLogoutClick = {
                    vm.logout {
                        navController.navigate(Routes.LOGIN) {
                            popUpTo(0) { inclusive = true }
                        }
                    }
                },
                onDevicesClick = { navController.navigate(Routes.DEVICES) },
            )
        }
        composable(Routes.SETTINGS) {
            val vm: SettingsViewModel = hiltViewModel()
            val isLoggingOut by vm.isLoggingOut.collectAsStateWithLifecycle()
            SettingsScreen(
                isLoggingOut = isLoggingOut,
                onLogoutClick = {
                    vm.logout {
                        navController.navigate(Routes.LOGIN) {
                            popUpTo(0) { inclusive = true }
                        }
                    }
                },
                onDevicesClick = { navController.navigate(Routes.DEVICES) },
            )
        }
        composable(Routes.DEVICES) {
            val vm: DevicesViewModel = hiltViewModel()
            val state by vm.state.collectAsStateWithLifecycle()
            DevicesScreen(
                state = state,
                onRefresh = vm::load,
                onStartRename = vm::startRename,
                onRenameTextChange = vm::onRenameTextChange,
                onConfirmRename = vm::confirmRename,
                onCancelRename = vm::cancelRename,
                onRemove = vm::remove,
                onBack = { navController.popBackStack() },
            )
        }
        composable(Routes.COMPANION) {
            val companionVm: CameraCompanionViewModel = hiltViewModel()
            val connState by companionVm.connectionState.collectAsStateWithLifecycle()
            val monitoringState by companionVm.monitoringState.collectAsStateWithLifecycle()
            CameraCompanionScreen(
                connectionState = connState,
                monitoringState = monitoringState,
                onStartService = { companionVm.startService(context) },
                onStartCalibration = companionVm::startCalibration,
                onCancelCalibration = companionVm::cancelCalibration,
                onTogglePreview = companionVm::togglePreview,
                onAttachPreview = companionVm::attachPreview,
                onDetachPreview = companionVm::detachPreview,
                onStop = {
                    companionVm.stopCompanion(context)
                    navController.popBackStack()
                },
            )
        }
    }

    val activeOffer = companionState.activeOffer
    if (authState == AuthSessionState.AUTHENTICATED && activeOffer != null) {
        CompanionOfferSheet(
            offer = activeOffer,
            isAccepting = companionState.isAccepting,
            error = companionState.error,
            onAccept = companionOfferViewModel::acceptOffer,
            onDismiss = companionOfferViewModel::dismissOffer,
        )
    }
}
