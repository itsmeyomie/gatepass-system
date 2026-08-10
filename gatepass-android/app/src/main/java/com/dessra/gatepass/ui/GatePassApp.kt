package com.dessra.gatepass.ui

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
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
import com.dessra.gatepass.ui.gatestatus.GateStatusScreen
import com.dessra.gatepass.ui.home.HomeScreen
import com.dessra.gatepass.ui.login.LoginScreen
import com.dessra.gatepass.ui.mileage.CompanyCarMileageScreen
import com.dessra.gatepass.data.VisitorRepository
import com.dessra.gatepass.data.CheckInMode
import com.dessra.gatepass.ui.checkin.GateCheckInScreen
import com.dessra.gatepass.ui.visitor.VisitorDetailScreen
import com.dessra.gatepass.ui.visitor.VisitorListScreen
import com.dessra.gatepass.data.AppRoles

private fun homeRouteForRole(role: String?): String = when (role) {
    "Department Officer" -> "deptHome"
    "Management" -> "home"
    else -> "home"
}

private fun NavHostController.navigateToLogin() {
    navigate("login") {
        popUpTo(graph.findStartDestination().id) { inclusive = true }
        launchSingleTop = true
    }
}

private fun NavHostController.navigateToHome(role: String?) {
    val route = homeRouteForRole(role)
    navigate(route) {
        popUpTo(graph.findStartDestination().id) { inclusive = true }
        launchSingleTop = true
    }
}

@Composable
fun GatePassApp(
    authRepository: AuthRepository,
    plateCaptureRepository: PlateCaptureRepository,
    approvalRepository: ApprovalRepository,
    gatePassRepository: GatePassRepository,
    visitorRepository: VisitorRepository,
    pendingApprovalId: String? = null,
    openApprovalsList: Boolean = false,
    openGateStatus: Boolean = false,
    onNotificationNavigationHandled: () -> Unit = {},
) {
    val navController = rememberNavController()
    val currentUser by authRepository.currentUser.collectAsState()

    LaunchedEffect(currentUser?.uid, currentUser?.role) {
        if (currentUser == null) {
            if (navController.currentDestination?.route != "login") {
                navController.navigateToLogin()
            }
        } else {
            val target = homeRouteForRole(currentUser?.role)
            if (navController.currentDestination?.route == "login") {
                navController.navigateToHome(currentUser?.role)
            } else if (navController.currentDestination?.route == null) {
                navController.navigate(target) { launchSingleTop = true }
            }
        }
    }

    LaunchedEffect(currentUser?.uid, pendingApprovalId, openApprovalsList, openGateStatus) {
        if (currentUser == null) return@LaunchedEffect
        when {
            !pendingApprovalId.isNullOrBlank() &&
                (AppRoles.canApproveVisitors(currentUser?.role) || AppRoles.canViewGateStatus(currentUser?.role)) -> {
                navController.navigate("approvalDetail/$pendingApprovalId") {
                    launchSingleTop = true
                }
                onNotificationNavigationHandled()
            }
            openGateStatus && AppRoles.canViewGateStatus(currentUser?.role) -> {
                navController.navigate("gateStatus") {
                    launchSingleTop = true
                }
                onNotificationNavigationHandled()
            }
            openApprovalsList && AppRoles.canApproveVisitors(currentUser?.role) -> {
                navController.navigate("approvals") {
                    launchSingleTop = true
                }
                onNotificationNavigationHandled()
            }
        }
    }

    Scaffold(modifier = Modifier.fillMaxSize()) { padding ->
        NavHost(
            navController = navController,
            startDestination = "login",
            modifier = Modifier.padding(padding),
        ) {
            composable("login") {
                LoginScreen(
                    authRepository = authRepository,
                    isDemoMode = authRepository.isDemoMode,
                    onLoggedIn = {
                        navController.navigateToHome(authRepository.currentUser.value?.role)
                    },
                )
            }

            composable("home") {
                HomeScreen(
                    authRepository = authRepository,
                    approvalRepository = approvalRepository,
                    onWalkInCheckIn = { navController.navigate("checkIn/foot") },
                    onVehicleCheckIn = { navController.navigate("checkIn/vehicle") },
                    onViewApprovals = { navController.navigate("approvals") },
                    onViewGateStatus = { navController.navigate("gateStatus") },
                    onViewCaptures = { navController.navigate("captures") },
                    onCompanyCarMileage = { navController.navigate("companyCarMileage") },
                    onViewGatePasses = { navController.navigate("gatePasses") },
                    onViewVisitors = { navController.navigate("visitors") },
                    onLogout = { authRepository.logout() },
                )
            }

            composable("companyCarMileage") {
                CompanyCarMileageScreen(
                    authRepository = authRepository,
                    gatePassRepository = gatePassRepository,
                    plateCaptureRepository = plateCaptureRepository,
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

            composable("visitors") {
                VisitorListScreen(
                    authRepository = authRepository,
                    visitorRepository = visitorRepository,
                    onBack = { navController.popBackStack() },
                    onOpenDetail = { id -> navController.navigate("visitorDetail/$id") },
                    onLogout = { authRepository.logout() },
                )
            }

            composable(
                route = "visitorDetail/{visitorId}",
                arguments = listOf(navArgument("visitorId") { type = NavType.StringType }),
            ) { backStackEntry ->
                val visitorId = backStackEntry.arguments?.getString("visitorId") ?: return@composable
                VisitorDetailScreen(
                    visitorId = visitorId,
                    authRepository = authRepository,
                    visitorRepository = visitorRepository,
                    onBack = { navController.popBackStack() },
                    onLogout = { authRepository.logout() },
                )
            }

            composable("deptHome") {
                DeptHomeScreen(
                    authRepository = authRepository,
                    approvalRepository = approvalRepository,
                    onViewApprovals = { navController.navigate("approvals") },
                    onLogout = { authRepository.logout() },
                )
            }

            composable("gateStatus") {
                GateStatusScreen(
                    authRepository = authRepository,
                    approvalRepository = approvalRepository,
                    onBack = { navController.popBackStack() },
                    onOpenDetail = { id -> navController.navigate("approvalDetail/$id") },
                    onLogout = { authRepository.logout() },
                )
            }

            composable("approvals") {
                ApprovalListScreen(
                    authRepository = authRepository,
                    approvalRepository = approvalRepository,
                    onBack = { navController.popBackStack() },
                    onOpenDetail = { id -> navController.navigate("approvalDetail/$id") },
                    onLogout = { authRepository.logout() },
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
                    visitorRepository = visitorRepository,
                    onBack = { navController.popBackStack() },
                    onLogout = { authRepository.logout() },
                )
            }

            composable(
                route = "checkIn/{mode}",
                arguments = listOf(navArgument("mode") { type = NavType.StringType; defaultValue = "vehicle" }),
            ) { backStackEntry ->
                val mode = when (backStackEntry.arguments?.getString("mode")) {
                    "foot" -> CheckInMode.ON_FOOT
                    else -> CheckInMode.WITH_VEHICLE
                }
                GateCheckInScreen(
                    authRepository = authRepository,
                    visitorRepository = visitorRepository,
                    plateCaptureRepository = plateCaptureRepository,
                    mode = mode,
                    onBack = { navController.popBackStack() },
                    onComplete = { navController.popBackStack() },
                )
            }

            composable("capture") {
                CaptureScreen(
                    authRepository = authRepository,
                    plateCaptureRepository = plateCaptureRepository,
                    onViewCaptures = { navController.navigate("captures") },
                    onBack = { navController.popBackStack() },
                    onLogout = { authRepository.logout() },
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
