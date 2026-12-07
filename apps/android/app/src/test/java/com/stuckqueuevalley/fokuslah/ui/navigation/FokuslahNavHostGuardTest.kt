package com.stuckqueuevalley.fokuslah.ui.navigation

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FokuslahNavHostGuardTest {

    @Test
    fun shouldNavigateToLoginSkipsWhenGraphNotAttachedYet() {
        assertFalse(shouldNavigateToLogin(AuthSessionState.UNAUTHENTICATED, currentRoute = null))
        assertFalse(shouldNavigateToLogin(AuthSessionState.LOADING, currentRoute = null))
        assertFalse(shouldNavigateToLogin(AuthSessionState.AUTHENTICATED, currentRoute = null))
    }

    @Test
    fun shouldNavigateToLoginRedirectsOnlyFromNonLoginRouteWhenUnauthenticated() {
        assertFalse(shouldNavigateToLogin(AuthSessionState.UNAUTHENTICATED, currentRoute = Routes.LOGIN))
        assertTrue(shouldNavigateToLogin(AuthSessionState.UNAUTHENTICATED, currentRoute = Routes.HOME))
        assertTrue(shouldNavigateToLogin(AuthSessionState.UNAUTHENTICATED, currentRoute = Routes.SETTINGS))
        assertFalse(shouldNavigateToLogin(AuthSessionState.AUTHENTICATED, currentRoute = Routes.HOME))
    }

    @Test
    fun shouldNavigateToCompanionWaitsForGraphAndAuth() {
        assertFalse(shouldNavigateToCompanion(openCompanionScreen = true, AuthSessionState.AUTHENTICATED, currentRoute = null))
        assertFalse(shouldNavigateToCompanion(openCompanionScreen = true, AuthSessionState.UNAUTHENTICATED, currentRoute = Routes.LOGIN))
        assertFalse(shouldNavigateToCompanion(openCompanionScreen = false, AuthSessionState.AUTHENTICATED, currentRoute = Routes.HOME))
        assertTrue(shouldNavigateToCompanion(openCompanionScreen = true, AuthSessionState.AUTHENTICATED, currentRoute = Routes.HOME))
    }

    @Test
    fun shouldNavigateToLockdownScanWaitsForGraphAndAvoidsRedundantNavigation() {
        assertFalse(
            shouldNavigateToLockdownScan(
                enableAppBlocking = true,
                pendingLockdownCode = "LOCK-1234",
                authState = AuthSessionState.AUTHENTICATED,
                currentRoute = null,
            ),
        )
        assertFalse(
            shouldNavigateToLockdownScan(
                enableAppBlocking = false,
                pendingLockdownCode = "LOCK-1234",
                authState = AuthSessionState.AUTHENTICATED,
                currentRoute = Routes.HOME,
            ),
        )
        assertFalse(
            shouldNavigateToLockdownScan(
                enableAppBlocking = true,
                pendingLockdownCode = "LOCK-1234",
                authState = AuthSessionState.AUTHENTICATED,
                currentRoute = Routes.LOCKDOWN_SCAN,
            ),
        )
        assertTrue(
            shouldNavigateToLockdownScan(
                enableAppBlocking = true,
                pendingLockdownCode = "LOCK-1234",
                authState = AuthSessionState.AUTHENTICATED,
                currentRoute = Routes.HOME,
            ),
        )
    }
}
