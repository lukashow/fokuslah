package com.stuckqueuevalley.fokuslah.ui.navigation

import android.content.Intent
import android.net.Uri
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import java.util.Locale
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.enforcement.AppPresetCategory
import com.stuckqueuevalley.fokuslah.ui.allowlist.AllowlistScreen
import com.stuckqueuevalley.fokuslah.ui.allowlist.AllowlistViewModel
import com.stuckqueuevalley.fokuslah.ui.allowlist.BlocklistPresetsScreen
import com.stuckqueuevalley.fokuslah.ui.allowlist.PresetCategoryDetailScreen
import com.stuckqueuevalley.fokuslah.ui.auth.LoginScreen
import com.stuckqueuevalley.fokuslah.ui.auth.LoginViewModel
import com.stuckqueuevalley.fokuslah.ui.block.UnlockViewModel
import com.stuckqueuevalley.fokuslah.ui.companion.CameraCompanionScreen
import com.stuckqueuevalley.fokuslah.ui.companion.CameraCompanionViewModel
import com.stuckqueuevalley.fokuslah.ui.companion.CompanionOfferSheet
import com.stuckqueuevalley.fokuslah.ui.companion.CompanionOfferViewModel
import com.stuckqueuevalley.fokuslah.ui.devices.DevicesScreen
import com.stuckqueuevalley.fokuslah.ui.devices.DevicesViewModel
import com.stuckqueuevalley.fokuslah.ui.lockdown.LockdownScanScreen
import com.stuckqueuevalley.fokuslah.ui.lockdown.LockdownScanViewModel
import com.stuckqueuevalley.fokuslah.ui.permissions.PermissionsScreen
import com.stuckqueuevalley.fokuslah.ui.settings.EndpointSettingsViewModel
import com.stuckqueuevalley.fokuslah.ui.settings.PhoneBlockingSettingsViewModel
import com.stuckqueuevalley.fokuslah.ui.settings.SettingsScreen
import com.stuckqueuevalley.fokuslah.ui.settings.SettingsViewModel
import com.stuckqueuevalley.fokuslah.ui.stats.StatsTabScreen
import com.stuckqueuevalley.fokuslah.ui.stats.StatsTabViewModel
import com.stuckqueuevalley.fokuslah.ui.status.HomeStatusScreen
import com.stuckqueuevalley.fokuslah.ui.status.HomeStatusViewModel
import com.stuckqueuevalley.fokuslah.ui.tasks.TasksTabScreen
import com.stuckqueuevalley.fokuslah.ui.tasks.TasksTabViewModel
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

object Routes {
    const val LOGIN = "login"
    const val HOME = "home"
    const val TASKS = "tasks"
    const val STATS = "stats"
    const val SETTINGS = "settings"
    const val DEVICES = "devices"
    const val COMPANION = "companion"
    const val PERMISSIONS = "permissions"
    const val ALLOWLIST = "allowlist"
    const val ALLOWLIST_PRESETS = "allowlist/presets"
    const val ALLOWLIST_PRESET_CATEGORY = "allowlist/presets/{categoryId}"
    const val LOCKDOWN_SCAN = "lockdown_scan"

    fun allowlistPresetCategory(category: AppPresetCategory): String =
        "allowlist/presets/${category.id}"
}

private data class BottomTab(
    val route: String,
    @StringRes val labelRes: Int,
    @DrawableRes val iconRes: Int,
)

private val bottomTabs = listOf(
    BottomTab(Routes.HOME, R.string.nav_home, R.drawable.ic_tabler_home),
    BottomTab(Routes.TASKS, R.string.nav_tasks, R.drawable.ic_tabler_list_check),
    BottomTab(Routes.STATS, R.string.nav_stats, R.drawable.ic_tabler_chart_bar),
    BottomTab(Routes.SETTINGS, R.string.nav_settings, R.drawable.ic_tabler_settings),
)

private val topLevelRoutes = bottomTabs.map { it.route }.toSet()

internal fun shouldNavigateToLogin(
    authState: AuthSessionState,
    currentRoute: String?,
): Boolean = authState == AuthSessionState.UNAUTHENTICATED &&
    currentRoute != null &&
    currentRoute != Routes.LOGIN

internal fun shouldNavigateToCompanion(
    openCompanionScreen: Boolean,
    authState: AuthSessionState,
    currentRoute: String?,
): Boolean = openCompanionScreen &&
    authState == AuthSessionState.AUTHENTICATED &&
    currentRoute != null

internal fun shouldNavigateToLockdownScan(
    enableAppBlocking: Boolean,
    pendingLockdownCode: String?,
    authState: AuthSessionState,
    currentRoute: String?,
): Boolean = enableAppBlocking &&
    !pendingLockdownCode.isNullOrBlank() &&
    authState == AuthSessionState.AUTHENTICATED &&
    currentRoute != null &&
    currentRoute != Routes.LOCKDOWN_SCAN

@Composable
fun FokuslahNavHost(
    pendingLockdownCode: String? = null,
    onConsumeLockdownCode: () -> Unit = {},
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
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route
    val showBottomBar = authState == AuthSessionState.AUTHENTICATED && currentRoute in topLevelRoutes

    LaunchedEffect(authState, currentRoute) {
        if (shouldNavigateToLogin(authState, currentRoute)) {
            navController.navigate(Routes.LOGIN) {
                popUpTo(0) { inclusive = true }
            }
        }
    }

    LaunchedEffect(companionState.openCompanionScreen, authState, currentRoute) {
        if (shouldNavigateToCompanion(companionState.openCompanionScreen, authState, currentRoute)) {
            companionOfferViewModel.consumeNavigationToCompanion()
            navController.navigate(Routes.COMPANION) {
                launchSingleTop = true
            }
        }
    }

    LaunchedEffect(pendingLockdownCode, authState, currentRoute) {
        if (shouldNavigateToLockdownScan(
                enableAppBlocking = BuildConfig.ENABLE_APP_BLOCKING,
                pendingLockdownCode = pendingLockdownCode,
                authState = authState,
                currentRoute = currentRoute,
            )
        ) {
            navController.navigate(Routes.LOCKDOWN_SCAN) {
                launchSingleTop = true
            }
        }
    }

    val palette = MaterialTheme.fokuslahColors

    Scaffold(
        containerColor = Color.Transparent,
        bottomBar = {
            if (showBottomBar) {
                NavigationBar(
                    containerColor = palette.navSurface,
                    tonalElevation = 0.dp,
                ) {
                    for (tab in bottomTabs) {
                        val selected = currentRoute == tab.route
                        NavigationBarItem(
                            selected = selected,
                            onClick = {
                                if (!selected) {
                                    navController.navigate(tab.route) {
                                        popUpTo(navController.graph.findStartDestination().id) {
                                            saveState = true
                                        }
                                        launchSingleTop = true
                                        restoreState = true
                                    }
                                }
                            },
                            icon = {
                                Icon(
                                    painter = painterResource(tab.iconRes),
                                    contentDescription = stringResource(tab.labelRes),
                                    modifier = Modifier.size(22.dp),
                                )
                            },
                            label = {
                                Text(
                                    text = stringResource(tab.labelRes),
                                    style = MaterialTheme.typography.labelSmall,
                                )
                            },
                        )
                    }
                }
            }
        },
    ) { scaffoldPadding ->
        NavHost(navController = navController, startDestination = startDestination) {
            composable(Routes.LOGIN) {
                val vm: LoginViewModel = hiltViewModel()
                val endpointVm: EndpointSettingsViewModel = hiltViewModel()
                val state by vm.state.collectAsStateWithLifecycle()
                val endpointState by endpointVm.state.collectAsStateWithLifecycle()
                LoginScreen(
                    state = state,
                    onEmailChange = vm::onEmailChange,
                    onPasswordChange = vm::onPasswordChange,
                    onLogin = vm::login,
                    onBrowserSignIn = {
                        val handoffUrl = vm.prepareBrowserSignIn(Locale.getDefault().toLanguageTag())
                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(handoffUrl))
                        runCatching { context.startActivity(intent) }
                    },
                    onRegisterClick = {
                        val intent = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("${endpointVm.currentWebAppUrl}/register"),
                        )
                        runCatching { context.startActivity(intent) }
                    },
                    onLoginSuccess = {
                        navController.navigate(Routes.HOME) {
                            popUpTo(Routes.LOGIN) { inclusive = true }
                        }
                    },
                    endpointState = if (BuildConfig.ENABLE_CUSTOM_ENDPOINTS) endpointState else null,
                    onOpenEndpointSettings = endpointVm::syncFromStorage,
                    onApiUrlChange = endpointVm::onApiUrlChange,
                    onWebAppUrlChange = endpointVm::onWebAppUrlChange,
                    onSaveEndpoints = { onSaved -> endpointVm.save { onSaved() } },
                    onResetEndpoints = { onReset -> endpointVm.resetToDefaults { onReset() } },
                )
            }
            composable(Routes.HOME) {
                val statusVm: HomeStatusViewModel = hiltViewModel()
                val unlockVm: UnlockViewModel = hiltViewModel()
                val statusState by statusVm.state.collectAsStateWithLifecycle()
                val unlockState by unlockVm.state.collectAsStateWithLifecycle()
                HomeStatusScreen(
                    state = statusState,
                    unlockState = unlockState,
                    onRefresh = { statusVm.refresh() },
                    onAutoRefresh = statusVm::refreshIfStale,
                    onQuickLogWater = { statusVm.logQuickWater() },
                    onOpenPermissions = { navController.navigate(Routes.PERMISSIONS) },
                    onOpenAllowlist = { navController.navigate(Routes.ALLOWLIST) },
                    onOpenSettings = {
                        navController.navigate(Routes.SETTINGS) {
                            popUpTo(navController.graph.findStartDestination().id) {
                                saveState = true
                            }
                            launchSingleTop = true
                            restoreState = true
                        }
                    },
                    onPhraseChange = unlockVm::onPhraseChange,
                    onTemporaryUnlock = unlockVm::requestTemporaryUnlock,
                    onEmergencyUnlock = unlockVm::requestEmergencyUnlock,
                    onDismissUnlock = unlockVm::reset,
                    contentPadding = scaffoldPadding,
                )
            }
            composable(Routes.TASKS) {
                val vm: TasksTabViewModel = hiltViewModel()
                val state by vm.state.collectAsStateWithLifecycle()
                TasksTabScreen(
                    state = state,
                    onRefresh = { vm.refresh() },
                    onAutoRefresh = vm::refreshIfStale,
                    onSelectFilter = vm::setFilter,
                    onToggleTaskDone = vm::toggleTaskDone,
                    onCreateTask = vm::createTask,
                    onClearCreateError = vm::clearCreateError,
                    onToggleHabitCheckIn = vm::toggleHabitCheckIn,
                    onLogWater = vm::logWater,
                    contentPadding = scaffoldPadding,
                )
            }
            composable(Routes.STATS) {
                val vm: StatsTabViewModel = hiltViewModel()
                val state by vm.state.collectAsStateWithLifecycle()
                StatsTabScreen(
                    state = state,
                    onSelectRange = vm::selectRange,
                    onRefresh = { vm.refresh() },
                    onAutoRefresh = vm::refreshIfStale,
                    contentPadding = scaffoldPadding,
                )
            }
            composable(Routes.PERMISSIONS) {
                PermissionsScreen(onBack = { navController.popBackStack() })
            }
            composable(Routes.ALLOWLIST) {
                val vm: AllowlistViewModel = hiltViewModel()
                val state by vm.state.collectAsStateWithLifecycle()
                AllowlistScreen(
                    state = state,
                    onSearchChange = vm::onSearchChange,
                    onToggleBlocked = vm::toggleBlocked,
                    onOpenPresets = { navController.navigate(Routes.ALLOWLIST_PRESETS) },
                    onSave = vm::save,
                    onBack = { navController.popBackStack() },
                )
            }
            composable(Routes.ALLOWLIST_PRESETS) { entry ->
                val parentEntry = remember(entry) { navController.getBackStackEntry(Routes.ALLOWLIST) }
                val vm: AllowlistViewModel = hiltViewModel(parentEntry)
                val state by vm.state.collectAsStateWithLifecycle()
                BlocklistPresetsScreen(
                    state = state,
                    onCategoryClick = { category ->
                        navController.navigate(Routes.allowlistPresetCategory(category))
                    },
                    onSetCategoryEnabled = vm::setCategoryEnabled,
                    onBack = { navController.popBackStack() },
                )
            }
            composable(Routes.ALLOWLIST_PRESET_CATEGORY) { entry ->
                val category = AppPresetCategory.fromId(entry.arguments?.getString("categoryId"))
                if (category == null) {
                    LaunchedEffect(Unit) { navController.popBackStack() }
                } else {
                    val parentEntry = remember(entry) { navController.getBackStackEntry(Routes.ALLOWLIST) }
                    val vm: AllowlistViewModel = hiltViewModel(parentEntry)
                    val state by vm.state.collectAsStateWithLifecycle()
                    PresetCategoryDetailScreen(
                        category = category,
                        state = state,
                        onToggleBlocked = vm::toggleBlocked,
                        onSave = vm::save,
                        onBack = { navController.popBackStack() },
                    )
                }
            }
            composable(Routes.LOCKDOWN_SCAN) {
                val vm: LockdownScanViewModel = hiltViewModel()
                val state by vm.state.collectAsStateWithLifecycle()
                LockdownScanScreen(
                    state = state,
                    initialCode = pendingLockdownCode,
                    onCodeInputChange = vm::onCodeInputChange,
                    onSubmitCode = vm::submitCode,
                    onClaimed = {
                        onConsumeLockdownCode()
                        navController.popBackStack()
                    },
                    onBack = {
                        onConsumeLockdownCode()
                        navController.popBackStack()
                    },
                )
            }
            composable(Routes.SETTINGS) {
                val vm: SettingsViewModel = hiltViewModel()
                val endpointVm: EndpointSettingsViewModel = hiltViewModel()
                val phoneBlockingVm: PhoneBlockingSettingsViewModel = hiltViewModel()
                val isLoggingOut by vm.isLoggingOut.collectAsStateWithLifecycle()
                val profile by vm.profile.collectAsStateWithLifecycle()
                val endpointState by endpointVm.state.collectAsStateWithLifecycle()
                val phoneBlockingState by phoneBlockingVm.state.collectAsStateWithLifecycle()
                LaunchedEffect(Unit) {
                    vm.loadProfile()
                    if (BuildConfig.ENABLE_APP_BLOCKING) phoneBlockingVm.refresh()
                }
                SettingsScreen(
                    isLoggingOut = isLoggingOut,
                    profile = profile,
                    onLogoutClick = {
                        vm.logout {
                            navController.navigate(Routes.LOGIN) {
                                popUpTo(0) { inclusive = true }
                            }
                        }
                    },
                    onDevicesClick = { navController.navigate(Routes.DEVICES) },
                    onBlockedAppsClick = { navController.navigate(Routes.ALLOWLIST) },
                    phoneBlockingState = if (BuildConfig.ENABLE_APP_BLOCKING) phoneBlockingState else null,
                    onToggleFocusLock = phoneBlockingVm::toggleFocusLock,
                    onToggleDailyLock = phoneBlockingVm::toggleDailyLock,
                    onToggleSuppressNotifications = phoneBlockingVm::toggleSuppressNotifications,
                    onSelectNotificationSnoozeScope = phoneBlockingVm::selectNotificationSuppressionMode,
                    onLockdownScanClick = { navController.navigate(Routes.LOCKDOWN_SCAN) },
                    endpointState = if (BuildConfig.ENABLE_CUSTOM_ENDPOINTS) endpointState else null,
                    onApiUrlChange = endpointVm::onApiUrlChange,
                    onWebAppUrlChange = endpointVm::onWebAppUrlChange,
                    onSaveEndpoints = {
                        endpointVm.save { loggedOut ->
                            if (loggedOut) {
                                navController.navigate(Routes.LOGIN) {
                                    popUpTo(0) { inclusive = true }
                                }
                            }
                        }
                    },
                    onResetEndpoints = {
                        endpointVm.resetToDefaults { loggedOut ->
                            if (loggedOut) {
                                navController.navigate(Routes.LOGIN) {
                                    popUpTo(0) { inclusive = true }
                                }
                            }
                        }
                    },
                    contentPadding = scaffoldPadding,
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
