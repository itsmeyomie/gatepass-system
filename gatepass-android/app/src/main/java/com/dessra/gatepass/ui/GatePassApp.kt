package com.dessra.gatepass.ui

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.dessra.gatepass.data.ApprovalRepository
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.GatePassRepository
import com.dessra.gatepass.data.PlateCaptureRepository
import com.dessra.gatepass.ui.approvals.ApprovalDetailScreen
import com.dessra.gatepass.ui.approvals.ApprovalListScreen
import com.dessra.gatepass.ui.approvals.DeptHomeScreen
import com.dessra.gatepass.ui.capture.CaptureScreen
import com.dessra.gatepass.ui.captures.CapturesScreen
import com.dessra.gatepass.ui.gatepass.GatePassListScreen
import com.dessra.gatepass.ui.home.HomeScreen
import com.dessra.gatepass.ui.login.LoginScreen
import com.dessra.gatepass.ui.mileage.CompanyCarMileageScreen

private fun homeRouteForRole(role: String?): String =
    if (role == "Department Officer") "deptHome" else "home"

@Composable
fun GatePassApp(
    authRepository: AuthRepository,
    plateCaptureRepository: PlateCaptureRepository,
    approvalRepository: ApprovalRepository,
    gatePassRepository: GatePassRepository,
) {
    val navController = rememberNavController()
    val currentUser by authRepository.currentUser.collectAsState()

    LaunchedEffect(currentUser?.uid, currentUser?.role) {
        val target = if (currentUser == null) {
            "login"
        } else {
            homeRouteForRole(currentUser?.role)
        }
        if (navController.currentDestination?.route != target) {
            navController.navigate(target) {
                popUpTo(0) { inclusive = true }
                launchSingleTop = true
            }
        }
    }

    Scaffold(modifier = Modifier.fillMaxSize()) { padding ->
        NavHost(
            navController = navController,
            startDestination = if (currentUser != null) homeRouteForRole(currentUser?.role) else "login",
            modifier = Modifier.padding(padding),
        ) {
            composable("login") {
                LoginScreen(
                    authRepository = authRepository,
                    isDemoMode = authRepository.isDemoMode,
                    onLoggedIn = {
                        val route = homeRouteForRole(authRepository.currentUser.value?.role)
                        navController.navigate(route) {
                            popUpTo("login") { inclusive = true }
                        }
                    },
                )
            }

            composable("home") {
                HomeScreen(
                    authRepository = authRepository,
                    onCapturePlate = { navController.navigate("capture") },
                    onViewCaptures = { navController.navigate("captures") },
                    onCompanyCarMileage = { navController.navigate("companyCarMileage") },
                    onViewGatePasses = { navController.navigate("gatePasses") },
                    onLogout = {
                        authRepository.logout()
                        navController.navigate("login") {
                            popUpTo(0) { inclusive = true }
                        }
                    },
                )
            }

            composable("companyCarMileage") {
                CompanyCarMileageScreen(
                    authRepository = authRepository,
                    gatePassRepository = gatePassRepository,
                    onBack = { navController.popBackStack() },
                    onViewPasses = { navController.navigate("gatePasses") },
                )
            }

            composable("gatePasses") {
                GatePassListScreen(
                    gatePassRepository = gatePassRepository,
                    onBack = { navController.popBackStack() },
                )
            }

            composable("deptHome") {
                DeptHomeScreen(
                    authRepository = authRepository,
                    approvalRepository = approvalRepository,
                    onViewApprovals = { navController.navigate("approvals") },
                    onLogout = {
                        authRepository.logout()
                        navController.navigate("login") {
                            popUpTo(0) { inclusive = true }
                        }
                    },
                )
            }

            composable("approvals") {
                ApprovalListScreen(
                    authRepository = authRepository,
                    approvalRepository = approvalRepository,
                    onBack = { navController.popBackStack() },
                    onOpenDetail = { id -> navController.navigate("approvalDetail/$id") },
                )
            }

            composable(
                route = "approvalDetail/{approvalId}",
                arguments = listOf(navArgument("approvalId") { type = NavType.StringType }),
            ) { backStackEntry ->
                val approvalId = backStackEntry.arguments?.getString("approvalId") ?: return@composable
                ApprovalDetailScreen(
                    approvalId = approvalId,
                    authRepository = authRepository,
                    approvalRepository = approvalRepository,
                    onBack = { navController.popBackStack() },
                )
            }

            composable("capture") {
                CaptureScreen(
                    authRepository = authRepository,
                    plateCaptureRepository = plateCaptureRepository,
                    onViewCaptures = { navController.navigate("captures") },
                    onBack = { navController.popBackStack() },
                    onLogout = {
                        authRepository.logout()
                        navController.navigate("login") {
                            popUpTo(0) { inclusive = true }
                        }
                    },
                )
            }

            composable("captures") {
                CapturesScreen(
                    plateCaptureRepository = plateCaptureRepository,
                    onBack = { navController.popBackStack() },
                )
            }
        }
    }
}
