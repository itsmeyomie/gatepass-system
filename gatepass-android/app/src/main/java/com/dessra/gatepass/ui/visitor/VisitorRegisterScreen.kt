package com.dessra.gatepass.ui.visitor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dessra.gatepass.data.AuthRepository
import com.dessra.gatepass.data.GatePassDepartments
import com.dessra.gatepass.data.Visitor
import com.dessra.gatepass.data.VisitorRepository
import com.dessra.gatepass.ui.theme.GatePassColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VisitorRegisterScreen(
    authRepository: AuthRepository,
    visitorRepository: VisitorRepository,
    initialPlate: String?,
    onBack: () -> Unit,
    onRegistered: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var fullName by remember { mutableStateOf("") }
    var idNumber by remember { mutableStateOf("") }
    var company by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var purpose by remember { mutableStateOf("") }
    var department by remember { mutableStateOf(GatePassDepartments.names.first()) }
    var personVisited by remember { mutableStateOf("") }
    var vehiclePlate by remember { mutableStateOf(initialPlate.orEmpty()) }
    var vehicleMake by remember { mutableStateOf("") }
    var vehicleModel by remember { mutableStateOf("") }
    var vehicleColor by remember { mutableStateOf("") }
    var driverName by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var loading by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Register Visitor") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = GatePassColors.Purple,
                    titleContentColor = Color.White,
                    navigationIconContentColor = Color.White,
                ),
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text("Visitor details", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
            OutlinedTextField(fullName, { fullName = it }, label = { Text("Full name *") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(idNumber, { idNumber = it }, label = { Text("ID / Passport number *") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(company, { company = it }, label = { Text("Company") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(phone, { phone = it }, label = { Text("Phone number") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(email, { email = it }, label = { Text("Email") }, modifier = Modifier.fillMaxWidth())

            Spacer(Modifier.height(8.dp))
            Text("Visit", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
            OutlinedTextField(purpose, { purpose = it }, label = { Text("Purpose *") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(
                department,
                { department = it },
                label = { Text("Department *") },
                modifier = Modifier.fillMaxWidth(),
                supportingText = { Text(GatePassDepartments.names.joinToString(", ")) },
            )
            OutlinedTextField(personVisited, { personVisited = it }, label = { Text("Person visited *") }, modifier = Modifier.fillMaxWidth())

            Spacer(Modifier.height(8.dp))
            Text("Vehicle", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
            OutlinedTextField(vehiclePlate, { vehiclePlate = it }, label = { Text("Plate number") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(vehicleMake, { vehicleMake = it }, label = { Text("Make") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(vehicleModel, { vehicleModel = it }, label = { Text("Model") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(vehicleColor, { vehicleColor = it }, label = { Text("Colour") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(driverName, { driverName = it }, label = { Text("Driver (if different)") }, modifier = Modifier.fillMaxWidth())

            error?.let {
                Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }

            Button(
                onClick = {
                    if (fullName.isBlank() || idNumber.isBlank() || purpose.isBlank() || personVisited.isBlank()) {
                        error = "Fill all required fields (*)."
                        return@Button
                    }
                    if (!GatePassDepartments.names.contains(department.trim())) {
                        error = "Use an exact department name from the list."
                        return@Button
                    }
                    loading = true
                    error = null
                    scope.launch {
                        val officer = authRepository.currentUser.value?.fullName ?: "Security Officer"
                        val result = visitorRepository.registerVisitor(
                            Visitor(
                                fullName = fullName,
                                idType = "National ID",
                                idNumber = idNumber,
                                company = company.takeIf { it.isNotBlank() },
                                phone = phone.takeIf { it.isNotBlank() },
                                email = email.takeIf { it.isNotBlank() },
                                purpose = purpose,
                                department = department.trim(),
                                personVisited = personVisited,
                                vehiclePlate = vehiclePlate.takeIf { it.isNotBlank() },
                                vehicleMake = vehicleMake.takeIf { it.isNotBlank() },
                                vehicleModel = vehicleModel.takeIf { it.isNotBlank() },
                                vehicleColor = vehicleColor.takeIf { it.isNotBlank() },
                                driverName = driverName.takeIf { it.isNotBlank() },
                                registeredBy = officer,
                            ),
                        )
                        loading = false
                        result.onSuccess { onRegistered() }
                            .onFailure { e -> error = e.message ?: "Registration failed" }
                    }
                },
                enabled = !loading,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = GatePassColors.Purple),
            ) {
                if (loading) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.height(20.dp))
                } else {
                    Text("Submit for approval")
                }
            }
        }
    }
}
