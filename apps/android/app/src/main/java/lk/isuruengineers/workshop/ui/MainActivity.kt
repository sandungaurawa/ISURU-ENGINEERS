package lk.isuruengineers.workshop.ui

import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.viewModels
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import lk.isuruengineers.workshop.data.local.CachedCustomerEntity
import lk.isuruengineers.workshop.data.local.CachedDashboardEntity
import lk.isuruengineers.workshop.data.local.CachedJobEntity
import lk.isuruengineers.workshop.data.local.CachedMaterialEntity
import lk.isuruengineers.workshop.data.local.CachedSupplierEntity
import lk.isuruengineers.workshop.data.network.LocalNetworkAccess
import java.text.NumberFormat
import androidx.compose.ui.graphics.Color
import lk.isuruengineers.workshop.BuildConfig
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val adminModules = listOf(
    AdminModule("suppliers", "Suppliers", "api/suppliers"),
    AdminModule("job-types", "Job Types", "api/job-types"),
    AdminModule("quotations", "Quotations", "api/quotations"),
    AdminModule("categories", "Material Categories", "api/categories"),
    AdminModule("standard-material-sizes", "Standard Material Sizes", "api/standard-material-sizes"),
    AdminModule("inventory", "Inventory", "api/inventory"),
    AdminModule("material-receipts", "Material Receipts", "api/material-receipts"),
    AdminModule("material-issue", "Material Issues", "api/material-issues"),
    AdminModule("material-reservations", "Material Reservations", "api/material-reservations"),
    AdminModule("material-cutting", "Material Cutting & Offcuts", "api/material-cuts"),
    AdminModule("material-usage", "Material Usage", "api/material-usage"),
    AdminModule("material-returns", "Material Returns", "api/material-returns"),
    AdminModule("scrap", "Scrap Management", "api/material-scrap"),
    AdminModule("labour", "Labour & Payroll", "api/labour"),
    AdminModule("expenses", "Expenses", "api/expenses"),
    AdminModule("invoices", "Invoices & Payments", "api/invoices"),
    AdminModule("reports", "Reports", "api/reports"),
    AdminModule("users", "User Management", "api/admin/users?view=all"),
)

private data class AdminModule(val id: String, val title: String, val apiPath: String)

private fun visibleModules(role: String?) = adminModules.filter {
    it.id != "expenses" || role == "admin" || role == "manager"
}

private val isuruLightColors = lightColorScheme(
    primary = Color(0xFF8A4A3A),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFEDE7DF),
    onPrimaryContainer = Color(0xFF4A2820),
    secondary = Color(0xFF282727),
    onSecondary = Color(0xFFFFFFFF),
    background = Color(0xFFF4F1ED),
    onBackground = Color(0xFF262321),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF262321),
    surfaceVariant = Color(0xFFEDE7DF),
    outline = Color(0xFFD8D0C5),
)

class MainActivity : ComponentActivity() {
    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = isuruLightColors) {
                val state by viewModel.uiState.collectAsStateWithLifecycle()
                Surface(
                    modifier = Modifier
                        .fillMaxSize()
                        .windowInsetsPadding(WindowInsets.safeDrawing),
                ) {
                    val account = state.account
                    if (account == null) {
                        LoginScreen(
                            loading = state.loading,
                            error = state.error,
                            onLogin = viewModel::login,
                        )
                    } else if (account.mustChangePassword) {
                        PasswordChangeRequired(
                            error = state.error,
                            onLogout = viewModel::logout,
                        )
                    } else {
                        var selectedTab by rememberSaveable { mutableStateOf("dashboard") }
                        var selectedJobId by rememberSaveable { mutableStateOf<String?>(null) }
                        var selectedModuleId by rememberSaveable { mutableStateOf<String?>(null) }
                        WorkshopHome(
                            state = state,
                            selectedTab = selectedTab,
                            selectedJob = state.jobs.firstOrNull { it.id == selectedJobId },
                            selectedModule = selectedModuleId,
                            onOpenModule = { id ->
                                visibleModules(state.account?.role).firstOrNull { it.id == id }?.let { module ->
                                    selectedModuleId = id
                                    viewModel.openModule(module.title, module.apiPath)
                                }
                            },
                            onBackFromModule = { selectedModuleId = null },
                            onSelectTab = { tab ->
                                selectedTab = tab
                                selectedJobId = null
                                selectedModuleId = null
                                when (tab) {
                                    "dashboard" -> viewModel.refreshDashboard()
                                    "jobs" -> viewModel.refreshJobs()
                                    "materials" -> viewModel.refreshMaterials()
                                    "customers" -> viewModel.refreshCustomers()
                                    "suppliers" -> viewModel.refreshSuppliers()
                                    "more" -> Unit
                                }
                            },
                            onRefreshDashboard = viewModel::refreshDashboard,
                            onRefreshJobs = viewModel::refreshJobs,
                            onRefreshMaterials = viewModel::refreshMaterials,
                            onRefreshCustomers = viewModel::refreshCustomers,
                            onSaveCustomer = viewModel::saveCustomer,
                            onSetCustomerActive = viewModel::setCustomerActive,
                            onRefreshSuppliers = viewModel::refreshSuppliers,
                            onSaveSupplier = viewModel::saveSupplier,
                            onSetSupplierActive = viewModel::setSupplierActive,
                            onOpenJob = { selectedJobId = it },
                            onBackFromJob = { selectedJobId = null },
                            onLogout = viewModel::logout,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun LoginScreen(
    loading: Boolean,
    error: String?,
    onLogin: (String, String) -> Unit,
) {
    var username by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var permissionError by rememberSaveable { mutableStateOf<String?>(null) }
    val context = LocalContext.current
    val localNetworkPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            permissionError = null
            onLogin(username, password)
        } else {
            permissionError = "Allow local network access to connect to the workshop server."
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(4.dp))
        Box(
            modifier = Modifier
                .height(4.dp)
                .fillMaxWidth(0.18f),
        ) {
            Surface(color = Color(0xFF8A4A3A), modifier = Modifier.fillMaxSize()) {}
        }
        Spacer(Modifier.height(16.dp))
        Text("ISURU ENGINEERS", style = MaterialTheme.typography.headlineMedium)
        Text("Workshop Management", style = MaterialTheme.typography.titleMedium)
        Spacer(Modifier.height(24.dp))
        OutlinedTextField(
            value = username,
            onValueChange = { username = it },
            label = { Text("Username") },
            singleLine = true,
            enabled = !loading,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            singleLine = true,
            enabled = !loading,
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
        )
        val visibleError = permissionError ?: error
        if (visibleError != null) {
            Spacer(Modifier.height(12.dp))
            Text(visibleError, color = MaterialTheme.colorScheme.error)
        }
        Spacer(Modifier.height(20.dp))
        Button(
            onClick = {
                permissionError = null
                if (
                    LocalNetworkAccess.isPermissionRequired() &&
                    !LocalNetworkAccess.isGranted(context)
                ) {
                    localNetworkPermissionLauncher.launch(LocalNetworkAccess.PERMISSION)
                } else {
                    onLogin(username, password)
                }
            },
            enabled = !loading && username.isNotBlank() && password.isNotEmpty(),
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (loading) CircularProgressIndicator()
            else Text("Sign in")
        }
    }
}

@Composable
private fun WorkshopHome(
    state: AppUiState,
    selectedTab: String,
    selectedJob: CachedJobEntity?,
    selectedModule: String?,
    onOpenModule: (String) -> Unit,
    onBackFromModule: () -> Unit,
    onSelectTab: (String) -> Unit,
    onRefreshDashboard: () -> Unit,
    onRefreshJobs: () -> Unit,
    onRefreshMaterials: () -> Unit,
    onRefreshCustomers: () -> Unit,
    onSaveCustomer: (String?, String, String, String, String, String, String, String, () -> Unit) -> Unit,
    onSetCustomerActive: (CachedCustomerEntity, Boolean) -> Unit,
    onRefreshSuppliers: () -> Unit,
    onSaveSupplier: (String?, String, String, String, String, String, String, String, () -> Unit) -> Unit,
    onSetSupplierActive: (CachedSupplierEntity, Boolean) -> Unit,
    onOpenJob: (String) -> Unit,
    onBackFromJob: () -> Unit,
    onLogout: () -> Unit,
) {
    val context = LocalContext.current
    val needsLocalNetworkPermission = LocalNetworkAccess.isPermissionRequired() &&
        !LocalNetworkAccess.isGranted(context)
    val localNetworkPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) onSelectTab(selectedTab)
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text("ISURU ENGINEERS", style = MaterialTheme.typography.titleLarge)
                Text(state.account?.fullName.orEmpty(), style = MaterialTheme.typography.bodyMedium)
                Spacer(Modifier.height(4.dp))
                Box(
                    modifier = Modifier
                        .height(2.dp)
                        .fillMaxWidth(0.16f),
                ) {
                    Surface(
                        color = Color(0xFF8A4A3A),
                        modifier = Modifier.fillMaxSize(),
                    ) {}
                }
            }
            TextButton(onClick = onLogout, enabled = !state.loading) {
                Text("Sign out")
            }
        }
        if (needsLocalNetworkPermission) {
            Column(modifier = Modifier.padding(horizontal = 16.dp)) {
                Text("Local network access is required to sync workshop data.")
                Button(
                    onClick = {
                        localNetworkPermissionLauncher.launch(LocalNetworkAccess.PERMISSION)
                    },
                ) {
                    Text("Allow local network access")
                }
            }
        }
        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            when (selectedTab) {
                "jobs" -> {
                    if (selectedJob == null) {
                        JobsScreen(state, onRefreshJobs, onOpenJob)
                    } else {
                        JobDetailScreen(selectedJob, onBackFromJob)
                    }
                }
                "materials" -> MaterialsScreen(state, onRefreshMaterials)
                "customers" -> CustomersScreen(
                    state = state,
                    canManage = state.account?.role?.lowercase() in listOf("admin", "manager"),
                    onRefresh = onRefreshCustomers,
                    onSaveCustomer = onSaveCustomer,
                    onSetCustomerActive = onSetCustomerActive,
                )
                "suppliers" -> SuppliersScreen(
                    state = state,
                    canManage = state.account?.role?.lowercase() in listOf("admin", "manager"),
                    onRefresh = onRefreshSuppliers,
                    onSaveSupplier = onSaveSupplier,
                    onSetSupplierActive = onSetSupplierActive,
                )
                "more" -> {
                    val modules = visibleModules(state.account?.role)
                    val module = modules.firstOrNull { it.id == selectedModule }
                    if (module == null) {
                        MoreModulesScreen(modules, onOpenModule)
                    } else {
                        AdminModuleDetailScreen(
                            title = module.title,
                            state = state,
                            onBack = onBackFromModule,
                        )
                    }
                }
                else -> DashboardScreen(state, onRefreshDashboard)
            }
        }
        NavigationBar {
            NavigationBarItem(
                selected = selectedTab == "dashboard",
                onClick = { onSelectTab("dashboard") },
                icon = { Text("D") },
                label = { Text("Dashboard") },
            )
            NavigationBarItem(
                selected = selectedTab == "jobs",
                onClick = { onSelectTab("jobs") },
                icon = { Text("J") },
                label = { Text("Jobs") },
            )
            NavigationBarItem(
                selected = selectedTab == "materials",
                onClick = { onSelectTab("materials") },
                icon = { Text("M") },
                label = { Text("Materials") },
            )
            NavigationBarItem(
                selected = selectedTab == "customers",
                onClick = { onSelectTab("customers") },
                icon = { Text("C") },
                label = { Text("Customers") },
            )
            NavigationBarItem(
                selected = selectedTab == "more",
                onClick = { onSelectTab("more") },
                icon = { Text("...") },
                label = { Text("More") },
            )
        }
    }
}

@Composable
private fun DashboardScreen(state: AppUiState, onRefresh: () -> Unit) {
    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Dashboard", style = MaterialTheme.typography.headlineSmall)
            OutlinedButton(onClick = onRefresh, enabled = !state.dashboardLoading) {
                if (state.dashboardLoading) CircularProgressIndicator()
                else Text("Refresh")
            }
        }
        if (state.offline) {
            Text("Offline mode: showing saved information.", color = MaterialTheme.colorScheme.error)
        }
        if (state.error != null) Text(state.error, color = MaterialTheme.colorScheme.error)
        val dashboard = state.dashboard
        if (dashboard == null && state.dashboardLoading) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
        } else if (dashboard == null) {
            Text("Dashboard information is not available yet.")
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item { MetricCard("Open jobs", dashboard.openJobs) }
                item { MetricCard("Active materials", dashboard.activeMaterials) }
                item { MetricCard("Active customers", dashboard.activeCustomers) }
            }
        }
    }
}

@Composable
private fun MetricCard(label: String, value: Int) {
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(20.dp)) {
            Text(label, style = MaterialTheme.typography.titleMedium)
            Text(value.toString(), style = MaterialTheme.typography.headlineMedium)
        }
    }
}

@Composable
private fun JobsScreen(
    state: AppUiState,
    onRefresh: () -> Unit,
    onOpenJob: (String) -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Workshop jobs", style = MaterialTheme.typography.headlineSmall)
            OutlinedButton(onClick = onRefresh, enabled = !state.refreshing) {
                if (state.refreshing) CircularProgressIndicator()
                else Text("Refresh")
            }
        }
        if (state.offline) {
            Text("Offline mode: showing saved jobs.", color = MaterialTheme.colorScheme.error)
        }
        if (state.error != null) Text(state.error, color = MaterialTheme.colorScheme.error)
        Text("${state.jobs.size} recent jobs", style = MaterialTheme.typography.labelLarge)
        if (state.jobs.isEmpty() && state.refreshing) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
        } else if (state.jobs.isEmpty()) {
            Text("No jobs are available.")
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(state.jobs, key = CachedJobEntity::id) { job ->
                    JobCard(job) { onOpenJob(job.id) }
                }
            }
        }
    }
}

@Composable
private fun JobDetailScreen(job: CachedJobEntity, onBack: () -> Unit) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            TextButton(onClick = onBack) {
                Text("Back to jobs")
            }
        }
        item {
            Column {
                Text(job.title, style = MaterialTheme.typography.headlineSmall)
                Text(job.jobCode, style = MaterialTheme.typography.labelLarge)
            }
        }
        item {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    JobDetailRow("Status", job.status.replace('_', ' '))
                    JobDetailRow("Customer", job.customerName)
                    JobDetailRow("Job type", job.jobTypeName)
                    job.startDate?.let { JobDetailRow("Start date", it) }
                    job.dueDate?.let { JobDetailRow("Due date", it) }
                    job.completedAt?.let { JobDetailRow("Completed", it.take(10)) }
                    job.estimatedAmount?.let {
                        JobDetailRow("Estimated amount", "LKR ${NumberFormat.getNumberInstance().format(it)}")
                    }
                }
            }
        }
        job.description?.takeIf(String::isNotBlank)?.let { description ->
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Description", style = MaterialTheme.typography.titleMedium)
                        Text(description)
                    }
                }
            }
        }
        job.notes?.takeIf(String::isNotBlank)?.let { notes ->
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Notes", style = MaterialTheme.typography.titleMedium)
                        Text(notes)
                    }
                }
            }
        }
    }
}

@Composable
private fun JobDetailRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, style = MaterialTheme.typography.labelLarge)
        Text(value, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun MaterialsScreen(state: AppUiState, onRefresh: () -> Unit) {
    var search by rememberSaveable { mutableStateOf("") }
    val visibleMaterials = state.materials.filter { material ->
        search.isBlank() ||
            material.name.contains(search, ignoreCase = true) ||
            material.sku?.contains(search, ignoreCase = true) == true ||
            material.category?.contains(search, ignoreCase = true) == true
    }

    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Materials", style = MaterialTheme.typography.headlineSmall)
            OutlinedButton(onClick = onRefresh, enabled = !state.materialsLoading) {
                if (state.materialsLoading) CircularProgressIndicator()
                else Text("Refresh")
            }
        }
        Text("Read-only stock overview", style = MaterialTheme.typography.bodyMedium)
        OutlinedTextField(
            value = search,
            onValueChange = { search = it },
            label = { Text("Search materials") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        if (state.offline) {
            Text("Offline mode: showing saved materials.", color = MaterialTheme.colorScheme.error)
        }
        if (state.error != null) Text(state.error, color = MaterialTheme.colorScheme.error)
        if (state.materials.isEmpty() && state.materialsLoading) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
        } else if (state.materials.isEmpty()) {
            Text("No active materials are available.")
        } else if (visibleMaterials.isEmpty()) {
            Text("No materials match your search.")
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(visibleMaterials, key = CachedMaterialEntity::id) { material ->
                    MaterialCard(material)
                }
            }
        }
    }
}

@Composable
private fun CustomersScreen(
    state: AppUiState,
    canManage: Boolean,
    onRefresh: () -> Unit,
    onSaveCustomer: (String?, String, String, String, String, String, String, String, () -> Unit) -> Unit,
    onSetCustomerActive: (CachedCustomerEntity, Boolean) -> Unit,
) {
    var search by rememberSaveable { mutableStateOf("") }
    var includeInactive by rememberSaveable { mutableStateOf(false) }
    var addCustomer by rememberSaveable { mutableStateOf(false) }
    var editingCustomerId by rememberSaveable { mutableStateOf<String?>(null) }
    var pendingStatusChange by remember { mutableStateOf<CachedCustomerEntity?>(null) }
    val editingCustomer = state.customers.firstOrNull { it.id == editingCustomerId }
    val visibleCustomers = state.customers.filter { customer ->
        (includeInactive || customer.isActive) &&
            (
                search.isBlank() ||
                    customer.name.contains(search, ignoreCase = true) ||
                    customer.customerCode?.contains(search, ignoreCase = true) == true ||
                    customer.phone?.contains(search, ignoreCase = true) == true ||
                    customer.email?.contains(search, ignoreCase = true) == true
                )
    }

    LaunchedEffect(state.customersMessage) {
        if (state.customersMessage != null) {
            addCustomer = false
            editingCustomerId = null
            pendingStatusChange = null
        }
    }

    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Customers", style = MaterialTheme.typography.headlineSmall)
            OutlinedButton(onClick = onRefresh, enabled = !state.customersLoading) {
                if (state.customersLoading) CircularProgressIndicator()
                else Text("Refresh")
            }
        }
        Text("Customer contacts and business details", style = MaterialTheme.typography.bodyMedium)
        if (state.customersOffline) {
            Text(
                "Offline mode: saved customers are read-only; changes are disabled.",
                color = MaterialTheme.colorScheme.error,
            )
        }
        state.customersError?.let {
            Text(it, color = MaterialTheme.colorScheme.error)
        }
        state.customersMessage?.let {
            Text(it, color = MaterialTheme.colorScheme.primary)
        }
        OutlinedTextField(
            value = search,
            onValueChange = { search = it },
            label = { Text("Search name, code, phone or email") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        if (canManage) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(
                    checked = includeInactive,
                    onCheckedChange = { includeInactive = it },
                )
                Text("Include inactive customers", modifier = Modifier.weight(1f))
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
            ) {
                OutlinedButton(
                    onClick = {
                        addCustomer = true
                        editingCustomerId = null
                    },
                    enabled = !state.customersOffline && !state.customersSaving,
                ) {
                    Text("Add customer")
                }
            }
        }
        val customerLabel = if (visibleCustomers.size == 1) "customer" else "customers"
        Text(
            "${visibleCustomers.size} $customerLabel · ${state.customers.count { it.isActive }} active",
            style = MaterialTheme.typography.labelLarge,
        )
        if (state.customers.isEmpty() && state.customersLoading) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
        } else if (visibleCustomers.isEmpty()) {
            Text(
                if (search.isBlank()) "No customers are available." else "No customers match your search.",
            )
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(visibleCustomers, key = CachedCustomerEntity::id) { customer ->
                    CustomerCard(
                        customer = customer,
                        canManage = canManage && !state.customersOffline,
                        saving = state.customersSaving,
                        onEdit = {
                            editingCustomerId = customer.id
                            addCustomer = false
                        },
                        onToggleActive = { pendingStatusChange = customer },
                    )
                }
            }
        }
    }

    if (addCustomer || editingCustomer != null) {
        CustomerEditorDialog(
            customer = editingCustomer,
            saving = state.customersSaving,
            error = state.customersError,
            onDismiss = {
                if (!state.customersSaving) {
                    addCustomer = false
                    editingCustomerId = null
                }
            },
            onSave = { customerCode, name, phone, email, address, type, notes ->
                onSaveCustomer(
                    editingCustomer?.id,
                    customerCode,
                    name,
                    phone,
                    email,
                    address,
                    type,
                    notes,
                ) {
                    addCustomer = false
                    editingCustomerId = null
                }
            },
        )
    }

    pendingStatusChange?.let { customer ->
        val action = if (customer.isActive) "deactivate" else "activate"
        AlertDialog(
            onDismissRequest = { if (!state.customersSaving) pendingStatusChange = null },
            title = { Text("${action.replaceFirstChar(Char::uppercase)} customer?") },
            text = { Text("Are you sure you want to $action ${customer.name}?") },
            confirmButton = {
                Button(
                    onClick = {
                        onSetCustomerActive(customer, !customer.isActive)
                    },
                    enabled = !state.customersSaving,
                ) {
                    Text(if (state.customersSaving) "Saving..." else action.replaceFirstChar(Char::uppercase))
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { pendingStatusChange = null },
                    enabled = !state.customersSaving,
                ) {
                    Text("Cancel")
                }
            },
        )
    }
}

@Composable
private fun CustomerEditorDialog(
    customer: CachedCustomerEntity?,
    saving: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onSave: (String, String, String, String, String, String, String) -> Unit,
) {
    val key = customer?.id ?: "new-customer"
    var customerCode by rememberSaveable(key) { mutableStateOf(customer?.customerCode.orEmpty()) }
    var name by rememberSaveable(key) { mutableStateOf(customer?.name.orEmpty()) }
    var phone by rememberSaveable(key) { mutableStateOf(customer?.phone.orEmpty()) }
    var email by rememberSaveable(key) { mutableStateOf(customer?.email.orEmpty()) }
    var address by rememberSaveable(key) { mutableStateOf(customer?.address.orEmpty()) }
    var customerType by rememberSaveable(key) {
        mutableStateOf(customer?.customerType ?: "individual")
    }
    var notes by rememberSaveable(key) { mutableStateOf(customer?.notes.orEmpty()) }

    AlertDialog(
        onDismissRequest = { if (!saving) onDismiss() },
        title = { Text(if (customer == null) "Add customer" else "Edit customer") },
        text = {
            Column(
                modifier = Modifier.heightIn(max = 480.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(
                    value = customerCode,
                    onValueChange = { customerCode = it },
                    label = { Text("Customer code (optional)") },
                    singleLine = true,
                    enabled = !saving,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Name *") },
                    singleLine = true,
                    enabled = !saving,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { customerType = "individual" },
                        enabled = !saving,
                    ) {
                        Text(if (customerType == "individual") "✓ Individual" else "Individual")
                    }
                    OutlinedButton(
                        onClick = { customerType = "business" },
                        enabled = !saving,
                    ) {
                        Text(if (customerType == "business") "✓ Business" else "Business")
                    }
                }
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text("Phone") },
                    singleLine = true,
                    enabled = !saving,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email") },
                    singleLine = true,
                    enabled = !saving,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    label = { Text("Address") },
                    minLines = 2,
                    enabled = !saving,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it },
                    label = { Text("Notes") },
                    minLines = 2,
                    enabled = !saving,
                    modifier = Modifier.fillMaxWidth(),
                )
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    onSave(customerCode, name, phone, email, address, customerType, notes)
                },
                enabled = !saving && name.trim().length >= 2,
            ) {
                Text(if (saving) "Saving..." else "Save")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !saving) {
                Text("Cancel")
            }
        },
    )
}

@Composable
private fun CustomerCard(
    customer: CachedCustomerEntity,
    canManage: Boolean,
    saving: Boolean,
    onEdit: () -> Unit,
    onToggleActive: () -> Unit,
) {
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(customer.name, style = MaterialTheme.typography.titleMedium)
                Text(
                    if (customer.isActive) "Active" else "Inactive",
                    color = if (customer.isActive) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.error
                    },
                )
            }
            customer.customerCode?.takeIf(String::isNotBlank)?.let {
                Text("Code: $it", style = MaterialTheme.typography.bodySmall)
            }
            Text(customer.customerType.replaceFirstChar(Char::uppercase))
            customer.phone?.takeIf(String::isNotBlank)?.let { Text("Phone: $it") }
            customer.email?.takeIf(String::isNotBlank)?.let { Text("Email: $it") }
            customer.address?.takeIf(String::isNotBlank)?.let { Text("Address: $it") }
            if (canManage) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton(onClick = onEdit, enabled = !saving) { Text("Edit") }
                    TextButton(onClick = onToggleActive, enabled = !saving) {
                        Text(if (customer.isActive) "Deactivate" else "Activate")
                    }
                }
            }
        }
    }
}

@Composable
private fun MaterialCard(material: CachedMaterialEntity) {
    val stock = NumberFormat.getNumberInstance().format(material.currentStock)
    val unit = material.unit?.let { " $it" }.orEmpty()
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(material.name, style = MaterialTheme.typography.titleMedium)
            material.sku?.let { Text("Code: $it", style = MaterialTheme.typography.bodySmall) }
            Text(material.category ?: "Uncategorized")
            Text("Stock: $stock$unit")
            Text("Tracking: ${material.trackingMethod.replace('_', ' ')}")
            if (material.reorderLevel > 0 && material.currentStock <= material.reorderLevel) {
                Text("Low stock", color = MaterialTheme.colorScheme.error)
            }
        }
    }
}

@Composable
private fun JobCard(job: CachedJobEntity, onClick: () -> Unit) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(job.jobCode, style = MaterialTheme.typography.labelLarge)
            Text(job.title, style = MaterialTheme.typography.titleMedium)
            Text("${job.customerName} · ${job.jobTypeName}")
            Spacer(Modifier.height(4.dp))
            Text("Status: ${job.status.replace('_', ' ')}")
            if (!job.dueDate.isNullOrBlank()) Text("Due: ${job.dueDate}")
        }
    }
}

@Composable
private fun SuppliersScreen(
    state: AppUiState,
    canManage: Boolean,
    onRefresh: () -> Unit,
    onSaveSupplier: (String?, String, String, String, String, String, String, String, () -> Unit) -> Unit,
    onSetSupplierActive: (CachedSupplierEntity, Boolean) -> Unit,
) {
    var search by rememberSaveable { mutableStateOf("") }
    var includeInactive by rememberSaveable { mutableStateOf(false) }
    var editorOpen by rememberSaveable { mutableStateOf(false) }
    var editingSupplierId by rememberSaveable { mutableStateOf<String?>(null) }
    var pendingStatusChange by remember { mutableStateOf<CachedSupplierEntity?>(null) }
    val editingSupplier = state.suppliers.firstOrNull { it.id == editingSupplierId }
    val visibleSuppliers = state.suppliers.filter { supplier ->
        (includeInactive || supplier.isActive) &&
            (
                search.isBlank() ||
                    supplier.name.contains(search, ignoreCase = true) ||
                    supplier.supplierCode?.contains(search, ignoreCase = true) == true ||
                    supplier.contactPerson?.contains(search, ignoreCase = true) == true ||
                    supplier.phone?.contains(search, ignoreCase = true) == true
                )
    }

    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Suppliers", style = MaterialTheme.typography.headlineSmall)
            OutlinedButton(onClick = onRefresh, enabled = !state.suppliersLoading) {
                if (state.suppliersLoading) CircularProgressIndicator()
                else Text("Refresh")
            }
        }
        Text("Material supplier contacts", style = MaterialTheme.typography.bodyMedium)
        if (state.suppliersOffline) {
            Text(
                "Offline mode: saved suppliers are read-only; changes are disabled.",
                color = MaterialTheme.colorScheme.error,
            )
        }
        state.suppliersError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        state.suppliersMessage?.let { Text(it, color = MaterialTheme.colorScheme.primary) }
        OutlinedTextField(
            value = search,
            onValueChange = { search = it },
            label = { Text("Search supplier") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        if (canManage) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = includeInactive, onCheckedChange = { includeInactive = it })
                Text("Include inactive", modifier = Modifier.weight(1f))
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                OutlinedButton(
                    onClick = {
                        editingSupplierId = null
                        editorOpen = true
                    },
                    enabled = !state.suppliersOffline && !state.suppliersSaving,
                ) {
                    Text("Add supplier")
                }
            }
        }
        if (visibleSuppliers.isEmpty() && state.suppliersLoading) {
            CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
        } else if (visibleSuppliers.isEmpty()) {
            Text("No suppliers are available.")
        } else {
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(visibleSuppliers, key = CachedSupplierEntity::id) { supplier ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(supplier.name, style = MaterialTheme.typography.titleMedium)
                                Text(
                                    if (supplier.isActive) "Active" else "Inactive",
                                    color = if (supplier.isActive) {
                                        MaterialTheme.colorScheme.primary
                                    } else {
                                        MaterialTheme.colorScheme.error
                                    },
                                )
                            }
                            supplier.supplierCode?.takeIf(String::isNotBlank)?.let { Text("Code: $it") }
                            supplier.contactPerson?.takeIf(String::isNotBlank)?.let { Text("Contact: $it") }
                            supplier.phone?.takeIf(String::isNotBlank)?.let { Text("Phone: $it") }
                            supplier.email?.takeIf(String::isNotBlank)?.let { Text("Email: $it") }
                            supplier.address?.takeIf(String::isNotBlank)?.let { Text("Address: $it") }
                            if (canManage && !state.suppliersOffline) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    TextButton(
                                        onClick = {
                                            editingSupplierId = supplier.id
                                            editorOpen = true
                                        },
                                        enabled = !state.suppliersSaving,
                                    ) { Text("Edit") }
                                    TextButton(
                                        onClick = { pendingStatusChange = supplier },
                                        enabled = !state.suppliersSaving,
                                    ) {
                                        Text(if (supplier.isActive) "Deactivate" else "Activate")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (editorOpen || editingSupplier != null) {
        SupplierEditorDialog(
            supplier = editingSupplier,
            saving = state.suppliersSaving,
            error = state.suppliersError,
            onDismiss = {
                if (!state.suppliersSaving) {
                    editorOpen = false
                    editingSupplierId = null
                }
            },
            onSave = { code, name, contact, phone, email, address, notes ->
                onSaveSupplier(
                    editingSupplier?.id,
                    code,
                    name,
                    contact,
                    phone,
                    email,
                    address,
                    notes,
                ) {
                    editorOpen = false
                    editingSupplierId = null
                }
            },
        )
    }

    pendingStatusChange?.let { supplier ->
        val action = if (supplier.isActive) "deactivate" else "activate"
        AlertDialog(
            onDismissRequest = { if (!state.suppliersSaving) pendingStatusChange = null },
            title = { Text("${action.replaceFirstChar(Char::uppercase)} supplier?") },
            text = { Text("Are you sure you want to $action ${supplier.name}?") },
            confirmButton = {
                Button(
                    onClick = { onSetSupplierActive(supplier, !supplier.isActive) },
                    enabled = !state.suppliersSaving,
                ) { Text(action.replaceFirstChar(Char::uppercase)) }
            },
            dismissButton = {
                TextButton(onClick = { pendingStatusChange = null }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun SupplierEditorDialog(
    supplier: CachedSupplierEntity?,
    saving: Boolean,
    error: String?,
    onDismiss: () -> Unit,
    onSave: (String, String, String, String, String, String, String) -> Unit,
) {
    val key = supplier?.id ?: "new-supplier"
    var code by rememberSaveable(key) { mutableStateOf(supplier?.supplierCode.orEmpty()) }
    var name by rememberSaveable(key) { mutableStateOf(supplier?.name.orEmpty()) }
    var contact by rememberSaveable(key) { mutableStateOf(supplier?.contactPerson.orEmpty()) }
    var phone by rememberSaveable(key) { mutableStateOf(supplier?.phone.orEmpty()) }
    var email by rememberSaveable(key) { mutableStateOf(supplier?.email.orEmpty()) }
    var address by rememberSaveable(key) { mutableStateOf(supplier?.address.orEmpty()) }
    var notes by rememberSaveable(key) { mutableStateOf(supplier?.notes.orEmpty()) }

    AlertDialog(
        onDismissRequest = { if (!saving) onDismiss() },
        title = { Text(if (supplier == null) "Add supplier" else "Edit supplier") },
        text = {
            Column(
                modifier = Modifier.heightIn(max = 480.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(value = code, onValueChange = { code = it }, label = { Text("Supplier code") }, singleLine = true, enabled = !saving, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Name *") }, singleLine = true, enabled = !saving, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = contact, onValueChange = { contact = it }, label = { Text("Contact person") }, singleLine = true, enabled = !saving, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("Phone") }, singleLine = true, enabled = !saving, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, enabled = !saving, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = address, onValueChange = { address = it }, label = { Text("Address") }, minLines = 2, enabled = !saving, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = notes, onValueChange = { notes = it }, label = { Text("Notes") }, minLines = 2, enabled = !saving, modifier = Modifier.fillMaxWidth())
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(code, name, contact, phone, email, address, notes) },
                enabled = !saving && name.trim().isNotEmpty(),
            ) { Text(if (saving) "Saving..." else "Save") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !saving) { Text("Cancel") }
        },
    )
}

@Composable
private fun MoreModulesScreen(modules: List<AdminModule>, onOpenModule: (String) -> Unit) {
    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Text("Admin modules", style = MaterialTheme.typography.headlineSmall)
        Text("All workshop management modules")
        Spacer(Modifier.height(12.dp))
        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(modules, key = AdminModule::id) { module ->
                Card(
                    modifier = Modifier.fillMaxWidth().clickable { onOpenModule(module.id) },
                ) {
                    Text(
                        module.title,
                        modifier = Modifier.padding(16.dp),
                        style = MaterialTheme.typography.titleMedium,
                    )
                }
            }
        }
    }
}

@Composable
private fun AdminModuleDetailScreen(
    title: String,
    state: AppUiState,
    onBack: () -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        TextButton(onClick = onBack) { Text("Back to modules") }
        Text(title, style = MaterialTheme.typography.headlineSmall)
        Text(
            "Connected to the full web module",
            style = MaterialTheme.typography.bodySmall,
        )
        Spacer(Modifier.height(8.dp))
        val context = LocalContext.current
        val section = adminModules.firstOrNull { it.title == title }?.id
        AndroidView(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            factory = { viewContext ->
                val webView = WebView(viewContext)
                webView.settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    cacheMode = WebSettings.LOAD_DEFAULT
                    mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                }
                webView.webViewClient = WebViewClient()
                val baseUrl = BuildConfig.API_BASE_URL
                val app = viewContext.applicationContext as lk.isuruengineers.workshop.WorkshopApplication
                val httpUrl = baseUrl.toHttpUrlOrNull()
                if (httpUrl != null) {
                    val cookie = app.graph.cookieJar.sessionCookie(httpUrl)
                    if (cookie != null) {
                        CookieManager.getInstance().setAcceptCookie(true)
                        CookieManager.getInstance().setCookie(baseUrl, "${cookie.name}=${cookie.value}; Path=/")
                        CookieManager.getInstance().flush()
                        webView.loadUrl(
                            "$baseUrl?section=${section ?: ""}",
                            mapOf("Cookie" to "${cookie.name}=${cookie.value}"),
                        )
                    } else {
                        webView.loadUrl("$baseUrl?section=${section ?: ""}")
                    }
                } else {
                    webView.loadUrl("$baseUrl?section=${section ?: ""}")
                }
                webView
            },
            update = { it.settings.userAgentString = "${it.settings.userAgentString} ISURU-Android" },
        )
    }
}

private fun findJsonRecords(json: JsonObject): List<JsonObject> {
    for ((_, value) in json.entrySet()) {
        if (value.isJsonArray) {
            val array = value.asJsonArray
            val records = array
                .mapNotNull { element -> if (element.isJsonObject) element.asJsonObject else null }
            if (records.isNotEmpty()) return records
        }
    }
    return emptyList()
}

@Composable
private fun JsonRecordCard(record: JsonObject) {
    val preferredKeys = listOf(
        "name",
        "title",
        "job_code",
        "quotation_code",
        "invoice_code",
        "transaction_code",
        "supplier_name",
        "customer_name",
        "sku",
        "code",
    )
    val title = preferredKeys.firstNotNullOfOrNull { key ->
        record.get(key)?.takeIf { it.isJsonPrimitive }?.asString?.takeIf(String::isNotBlank)
    } ?: "Record"
    val status = listOf("status", "tracking_method")
        .firstNotNullOfOrNull { key ->
            record.get(key)?.takeIf { it.isJsonPrimitive }?.asString
                ?.takeIf(String::isNotBlank)
                ?.replace('_', ' ')
        }

    Card(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(title, style = MaterialTheme.typography.titleMedium)
            status?.let { Text(it) }
            val details = record.entrySet()
                .filter { (key, value) ->
                    key !in preferredKeys &&
                        key != "id" &&
                        key != "is_active" &&
                        key != "status" &&
                        key != "tracking_method" &&
                        value.isJsonPrimitive
                }
                .take(5)
            for ((key, value) in details) {
                val text = value.asString
                if (text.isNotBlank()) Text("${key.replace('_', ' ')}: $text")
            }
        }
    }
}

@Composable
private fun PasswordChangeRequired(error: String?, onLogout: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("Password change required", style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(12.dp))
        Text(error ?: "Change your password in the web app before using the Android app.")
        Spacer(Modifier.height(20.dp))
        Button(onClick = onLogout) {
            Text("Sign out")
        }
    }
}
