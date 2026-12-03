package com.stuckqueuevalley.fokuslah.ui.navigation

import app.cash.turbine.test
import com.stuckqueuevalley.fokuslah.data.api.FakeTokenStorage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SessionViewModelTest {
    private val testDispatcher = UnconfinedTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(testDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun authStateTracksStoredSessionTransitions() = runTest(testDispatcher) {
        val storage = FakeTokenStorage()
        val viewModel = SessionViewModel(storage)

        viewModel.authState.test {
            assertEquals(AuthSessionState.UNAUTHENTICATED, awaitItem())
            storage.save("access-1", "refresh-1")
            assertEquals(AuthSessionState.AUTHENTICATED, awaitItem())
            storage.clear()
            assertEquals(AuthSessionState.UNAUTHENTICATED, awaitItem())
        }
    }
}
