package com.dessra.gatepass

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.ui.login.LoginScreen
import com.dessra.gatepass.ui.theme.GatePassTheme
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class LoginScreenTest {

    @get:Rule
    val composeRule = createComposeRule()

    private lateinit var authRepository: AuthRepository

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        context.getSharedPreferences("gatepass_auth", android.content.Context.MODE_PRIVATE)
            .edit()
            .clear()
            .apply()
        authRepository = AuthRepository(context)
    }

    @Test
    fun loginScreen_showsBrandingAndSignInButton() {
        composeRule.setContent {
            GatePassTheme {
                LoginScreen(
                    authRepository = authRepository,
                    isDemoMode = true,
                    onLoggedIn = {},
                )
            }
        }

        composeRule.onNodeWithText("Dessra GatePass").assertIsDisplayed()
        composeRule.onNodeWithText("Sign In").assertIsDisplayed()
        composeRule.onNodeWithText("Dessra Smart Gate — Field & Department App").assertIsDisplayed()
    }

    @Test
    fun loginScreen_demoSignInSucceeds() {
        var loggedIn = false

        composeRule.setContent {
            GatePassTheme {
                LoginScreen(
                    authRepository = authRepository,
                    isDemoMode = true,
                    onLoggedIn = { loggedIn = true },
                )
            }
        }

        composeRule.onNodeWithText("Sign In").performClick()
        composeRule.waitUntil(timeoutMillis = 5_000) { loggedIn }

        assertTrue(loggedIn)
        assertTrue(authRepository.currentUser.value?.role == "Security Officer")
    }
}
