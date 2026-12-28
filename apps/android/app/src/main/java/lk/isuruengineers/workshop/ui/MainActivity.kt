package lk.isuruengineers.workshop.ui

import android.os.Bundle
import android.app.DownloadManager
import android.net.Uri
import android.os.Environment
import android.webkit.ValueCallback
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.URLUtil
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.viewModels
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material3.LocalContentColor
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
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
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.URL
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import lk.isuruengineers.workshop.BuildConfig
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val adminModules = listOf(
    AdminModule("customers-dashboard", "Customers & jobs dashboard", "Customers & jobs"),
    AdminModule("customers", "Customers", "Customers & jobs"),
    AdminModule("quotations", "Quotations", "Customers & jobs"),
    AdminModule("jobs", "Jobs / Projects", "Customers & jobs"),
    AdminModule("job-types", "Job Types", "Customers & jobs"),
    AdminModule("materials-dashboard", "Inventory dashboard", "Materials & inventory"),
    AdminModule("inventory", "My Stock", "Materials & inventory"),
    AdminModule("material-receipts", "Add Stock", "Materials & inventory"),
    AdminModule("use-materials", "Use Materials", "Materials & inventory"),
    AdminModule("categories", "Material Catalogue", "Materials & inventory"),
    AdminModule("standard-material-sizes", "Standard Material Sizes", "Materials & inventory"),
    AdminModule("products", "Materials", "Materials & inventory"),
    AdminModule("material-reservations", "Material Reservations", "Materials & inventory"),
    AdminModule("material-issue", "Material Issue", "Materials & inventory"),
    AdminModule("material-cutting", "Material Cutting & Offcuts", "Materials & inventory"),
    AdminModule("material-usage", "Material Usage", "Materials & inventory"),
    AdminModule("material-returns", "Material Returns", "Materials & inventory"),
    AdminModule("scrap", "Scrap Management", "Materials & inventory"),
    AdminModule("material-history", "History & Reports", "Materials & inventory"),
    AdminModule("tools", "Tool dashboard", "Tool Management"),
    AdminModule("tools-list", "All tools", "Tool Management"),
    AdminModule("tools-categories", "Tool categories", "Tool Management"),
    AdminModule("tools-register", "Register tool", "Tool Management"),
    AdminModule("tools-issue", "Issue tool", "Tool Management"),
    AdminModule("tools-return", "Return tool", "Tool Management"),
    AdminModule("tools-history", "Tool history", "Tool Management"),
    AdminModule("tools-reports", "Tool reports", "Tool Management"),
    AdminModule("finance-dashboard", "Finance dashboard", "Finance & operations"),
    AdminModule("labour", "Labour & Workers", "Finance & operations"),
    AdminModule("expenses", "Expenses", "Finance & operations"),
    AdminModule("invoices", "Invoices & Payments", "Finance & operations"),
    AdminModule("bank-accounts", "Bank Accounts", "Finance & operations"),
    AdminModule("suppliers", "Suppliers", "Finance & operations"),
    AdminModule("reports", "Reports & Analytics", "Analytics"),
    AdminModule("users", "User Management", "System"),
    AdminModule("audit-log", "Audit Log", "System"),
    AdminModule("settings", "Settings", "System"),
    AdminModule("user-guide", "User Guide", "System"),
    AdminModule("requests", "Workshop Requests", "System"),
)

private val staffModules = listOf(
    AdminModule("work", "My Work", "Workshop"),
    AdminModule("stock", "My Stock", "Workshop"),
    AdminModule("catalogue", "Material Catalogue", "Workshop"),
    AdminModule("equipment", "My Equipment", "Workshop"),
    AdminModule("records", "My Records", "Workshop"),
    AdminModule("requests", "Workshop Requests", "Workshop"),
    AdminModule("settings", "Settings", "Workshop"),
)

private data class AdminModule(val id: String, val title: String, val group: String)

private data class DashboardAction(
    val label: String,
    val glyph: String,
    val moduleId: String? = null,
    val tab: String? = null,
)

private fun visibleModules(role: String?): List<AdminModule> {
    return when (role?.lowercase()) {
        "staff" -> staffModules
        "manager" -> adminModules.filter { it.id != "users" && it.id != "audit-log" && it.id != "user-guide" }
        else -> adminModules
    }
}

private val isuruLightColors = lightColorScheme(
    primary = Color(0xFF8A4A3A),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFEDE7DF),
    onPrimaryContainer = Color(0xFF4A2820),
    secondary = Color(0xFF282727),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFEDE7DF),
    onSecondaryContainer = Color(0xFF4A2820),
    tertiary = Color(0xFF76564A),
    onTertiary = Color(0xFFFFFFFF),
    tertiaryContainer = Color(0xFFF1E6DB),
    onTertiaryContainer = Color(0xFF3D2B24),
    background = Color(0xFFF4F1ED),
    onBackground = Color(0xFF262321),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF262321),
    surfaceVariant = Color(0xFFEDE7DF),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFFAF8F5),
    surfaceContainer = Color(0xFFF4F1ED),
    surfaceContainerHigh = Color(0xFFEDE7DF),
    surfaceContainerHighest = Color(0xFFE7DED4),
    surfaceDim = Color(0xFFE4DED7),
    surfaceBright = Color(0xFFFFFFFF),
    outline = Color(0xFFD8D0C5),
)

@Composable
private fun NavGlyph(kind: String) {
    val color = LocalContentColor.current
    Canvas(Modifier.size(22.dp)) {
        val stroke = 1.8.dp.toPx()
        val corner = androidx.compose.ui.geometry.CornerRadius(3.dp.toPx())
        val w = size.width
        val h = size.height
        when (kind) {
            "dashboard" -> {
                for (row in 0..1) for (column in 0..1) {
                    drawRoundRect(
                        color = color,
                        topLeft = androidx.compose.ui.geometry.Offset(w * (0.12f + column * 0.43f), h * (0.12f + row * 0.43f)),
                        size = androidx.compose.ui.geometry.Size(w * 0.31f, h * 0.31f),
                        cornerRadius = corner,
                        style = Stroke(stroke),
                    )
                }
            }
            "jobs" -> {
                drawRoundRect(color, androidx.compose.ui.geometry.Offset(w * .12f, h * .3f), androidx.compose.ui.geometry.Size(w * .76f, h * .58f), corner, style = Stroke(stroke))
                drawRoundRect(color, androidx.compose.ui.geometry.Offset(w * .34f, h * .12f), androidx.compose.ui.geometry.Size(w * .32f, h * .28f), corner, style = Stroke(stroke))
                drawLine(color, androidx.compose.ui.geometry.Offset(w * .12f, h * .53f), androidx.compose.ui.geometry.Offset(w * .88f, h * .53f), stroke)
            }
            "materials" -> {
                for (layer in 0..2) {
                    val top = h * (.16f + layer * .26f)
                    val path = Path().apply {
                        moveTo(w * .5f, top)
                        lineTo(w * .9f, top + h * .15f)
                        lineTo(w * .5f, top + h * .3f)
                        lineTo(w * .1f, top + h * .15f)
                        close()
                    }
                    drawPath(path, color, style = Stroke(stroke))
                }
            }
            "customers" -> {
                drawCircle(color, radius = w * .17f, center = androidx.compose.ui.geometry.Offset(w * .5f, h * .3f), style = Stroke(stroke))
                drawArc(color, 195f, 150f, false, androidx.compose.ui.geometry.Offset(w * .21f, h * .42f), androidx.compose.ui.geometry.Size(w * .58f, h * .5f), style = Stroke(stroke))
            }
            else -> {
                for (column in 0..2) drawCircle(color, radius = w * .08f, center = androidx.compose.ui.geometry.Offset(w * (.22f + column * .28f), h * .5f))
            }
        }
    }
}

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
                    color = MaterialTheme.colorScheme.background,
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
                            loading = state.loading,
                            onChangePassword = viewModel::changePassword,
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
                                    selectedTab = "more"
                                    selectedModuleId = module.id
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
                            onOpenJob = {
                                selectedTab = "jobs"
                                selectedModuleId = null
                                selectedJobId = it
                            },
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
        PasswordInput(
            value = password,
            onValueChange = { password = it },
            label = "Password",
            enabled = !loading,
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
    val embeddedModuleOpen = selectedTab == "more" && selectedModule != null
    BackHandler(enabled = selectedJob != null || embeddedModuleOpen) {
        if (embeddedModuleOpen) onBackFromModule() else onBackFromJob()
    }
    val needsLocalNetworkPermission = LocalNetworkAccess.isPermissionRequired() &&
        !LocalNetworkAccess.isGranted(context)
    val localNetworkPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) onSelectTab(selectedTab)
    }

    Column(modifier = Modifier.fillMaxSize()) {
        if (!embeddedModuleOpen) Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("ISURU ENGINEERS", style = MaterialTheme.typography.titleLarge)
                Text(
                    "${state.account?.fullName.orEmpty()} · ${state.account?.role.orEmpty().uppercase()}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(5.dp))
                Surface(
                    color = Color(0xFF8A4A3A),
                    modifier = Modifier.fillMaxWidth(0.18f).height(2.dp),
                ) {}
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
                "materials" -> MaterialsScreen(
                    state = state,
                    onRefresh = onRefreshMaterials,
                    canViewPrices = state.account?.role?.lowercase() in listOf("admin", "manager"),
                )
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
                            section = module.id,
                        )
                    }
                }
                else -> DashboardScreen(
                    state = state,
                    onRefresh = onRefreshDashboard,
                    onSelectTab = onSelectTab,
                    onOpenModule = onOpenModule,
                    onOpenJob = onOpenJob,
                )
            }
        }
        if (!embeddedModuleOpen) NavigationBar {
            NavigationBarItem(
                selected = selectedTab == "dashboard",
                onClick = { onSelectTab("dashboard") },
                icon = { NavGlyph("dashboard") },
                label = { Text("Dashboard") },
            )
            NavigationBarItem(
                selected = selectedTab == "jobs",
                onClick = { onSelectTab("jobs") },
                icon = { NavGlyph("jobs") },
                label = { Text("Jobs") },
            )
            NavigationBarItem(
                selected = selectedTab == "materials",
                onClick = { onSelectTab("materials") },
                icon = { NavGlyph("materials") },
                label = { Text("Materials") },
            )
            NavigationBarItem(
                selected = selectedTab == "customers",
                onClick = { onSelectTab("customers") },
                icon = { NavGlyph("customers") },
                label = { Text("Customers") },
            )
            NavigationBarItem(
                selected = selectedTab == "more",
                onClick = { onSelectTab("more") },
                icon = { NavGlyph("more") },
                label = { Text("More") },
            )
        }
    }
}

@Composable
private fun DashboardScreen(
    state: AppUiState,
    onRefresh: () -> Unit,
    onSelectTab: (String) -> Unit,
    onOpenModule: (String) -> Unit,
    onOpenJob: (String) -> Unit,
) {
    val today = java.time.LocalDate.now().toString()
    val openJobs = state.jobs.filter { it.status != "COMPLETED" && it.status != "CANCELLED" }
    val dueToday = openJobs.count { it.dueDate == today }
    val overdue = openJobs.count { it.dueDate != null && it.dueDate < today }
    val lowStock = state.materials.count {
        it.reorderLevel > 0 && it.currentStock <= it.reorderLevel
    }
    val dashboard = state.dashboard
    val quickActions = if (state.account?.role?.equals("staff", ignoreCase = true) == true) {
        listOf(
            DashboardAction("My work", "jobs", moduleId = "work"),
            DashboardAction("My stock", "materials", moduleId = "stock"),
            DashboardAction("Tools", "more", moduleId = "equipment"),
            DashboardAction("Requests", "dashboard", moduleId = "requests"),
        )
    } else {
        listOf(
            DashboardAction("Quotation", "jobs", moduleId = "quotations"),
            DashboardAction("New job", "jobs", moduleId = "jobs"),
            DashboardAction("Receive stock", "materials", moduleId = "material-receipts"),
            DashboardAction("Invoice & payments", "dashboard", moduleId = "invoices"),
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Business overview", style = MaterialTheme.typography.headlineSmall)
                    Text("Today at your workshop", style = MaterialTheme.typography.bodyMedium)
                }
                OutlinedButton(onClick = onRefresh, enabled = !state.dashboardLoading) {
                    if (state.dashboardLoading) CircularProgressIndicator()
                    else Text("Refresh")
                }
            }
        }
        if (state.offline || state.error != null) {
            item {
                Surface(
                    color = MaterialTheme.colorScheme.errorContainer,
                    shape = MaterialTheme.shapes.medium,
                ) {
                    Text(
                        state.error ?: "Offline mode: showing saved information.",
                        modifier = Modifier.padding(12.dp),
                        color = MaterialTheme.colorScheme.onErrorContainer,
                    )
                }
            }
        }
        if (dashboard == null && state.dashboardLoading) {
            item {
                Box(Modifier.fillMaxWidth().padding(30.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            }
        } else if (dashboard == null) {
            item {
                Card(Modifier.fillMaxWidth()) {
                    Text("Dashboard information is not available yet.", Modifier.padding(16.dp))
                }
            }
        } else {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        MetricCard("Open jobs", dashboard.openJobs, Modifier.weight(1f), "Workshop queue") {
                            onSelectTab("jobs")
                        }
                        MetricCard("Due today", dueToday, Modifier.weight(1f), "Overdue: $overdue") {
                            onSelectTab("jobs")
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        MetricCard(
                            "Low stock",
                            lowStock,
                            Modifier.weight(1f),
                            if (lowStock == 0) "${dashboard.activeMaterials} active materials" else "Review stock soon",
                        ) {
                            onSelectTab("materials")
                        }
                        MetricCard("Active customers", dashboard.activeCustomers, Modifier.weight(1f), "Customer directory") {
                            onSelectTab("customers")
                        }
                    }
                }
            }
            item {
                Text("Quick actions", style = MaterialTheme.typography.titleMedium)
            }
            items(
                quickActions.chunked(2),
                key = { row -> row.joinToString("|") { it.moduleId ?: it.tab.orEmpty() } },
            ) { row ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    row.forEach { action ->
                        QuickActionCard(
                            action = action,
                            modifier = Modifier.weight(1f),
                            onClick = {
                                action.moduleId?.let(onOpenModule)
                                action.tab?.let(onSelectTab)
                            },
                        )
                    }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text("Workshop activity", style = MaterialTheme.typography.titleMedium)
                        Text("Your upcoming and active work", style = MaterialTheme.typography.bodySmall)
                    }
                    TextButton(onClick = { onSelectTab("jobs") }) { Text("All jobs →") }
                }
            }
            val nextJobs = openJobs.sortedWith(
                compareBy<CachedJobEntity> { it.dueDate ?: "9999-12-31" }.thenBy { it.title },
            ).take(4)
            if (nextJobs.isEmpty()) {
                item {
                    Card(Modifier.fillMaxWidth()) {
                        Text("No open workshop jobs.", Modifier.padding(16.dp))
                    }
                }
            } else {
                items(nextJobs, key = CachedJobEntity::id) { job ->
                    JobCard(job) { onOpenJob(job.id) }
                }
            }
        }
    }
}

@Composable
private fun QuickActionCard(
    action: DashboardAction,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Card(
        modifier = modifier.heightIn(min = 68.dp).clickable(onClick = onClick),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 11.dp),
            horizontalArrangement = Arrangement.spacedBy(9.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Surface(
                modifier = Modifier.size(34.dp),
                shape = MaterialTheme.shapes.small,
                color = MaterialTheme.colorScheme.primaryContainer,
            ) {
                Box(contentAlignment = Alignment.Center) {
                    NavGlyph(action.glyph)
                }
            }
            Text(
                action.label,
                modifier = Modifier.weight(1f),
                style = MaterialTheme.typography.labelLarge,
                maxLines = 2,
            )
        }
    }
}

@Composable
private fun MetricCard(
    label: String,
    value: Int,
    modifier: Modifier = Modifier,
    supportingText: String,
    onClick: () -> Unit,
) {
    Card(modifier = modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(label, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(value.toString(), style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.primary)
            Text(supportingText, style = MaterialTheme.typography.labelSmall)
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
private fun MaterialsScreen(
    state: AppUiState,
    onRefresh: () -> Unit,
    canViewPrices: Boolean,
) {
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
                    MaterialCard(material, canViewPrices)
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
private fun MaterialCard(material: CachedMaterialEntity, canViewPrices: Boolean) {
    val stock = NumberFormat.getNumberInstance().format(material.currentStock)
    val unit = material.unit?.let { " $it" }.orEmpty()
    val stockStatus = when {
        material.currentStock <= 0 -> "Out of stock"
        material.reorderLevel > 0 && material.currentStock <= material.reorderLevel -> "Low stock"
        else -> "In stock"
    }
    val stockStatusBackground = when (stockStatus) {
        "Out of stock" -> Color(0xFFFDECEC)
        "Low stock" -> Color(0xFFFFF4D6)
        else -> Color(0xFFE7F5EB)
    }
    val stockStatusForeground = when (stockStatus) {
        "Out of stock" -> Color(0xFFB42318)
        "Low stock" -> Color(0xFF8A4A00)
        else -> Color(0xFF18794E)
    }
    Card(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top,
        ) {
            MaterialThumbnail(
                imageUrl = material.subcategoryImageUrl,
                label = material.subcategoryName ?: material.name,
            )
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        material.name,
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.weight(1f),
                    )
                    Surface(
                        color = stockStatusBackground,
                        shape = RoundedCornerShape(50),
                    ) {
                        Text(
                            stockStatus,
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp),
                            style = MaterialTheme.typography.labelSmall,
                            color = stockStatusForeground,
                        )
                    }
                }
                material.sku?.let { Text("Code: $it", style = MaterialTheme.typography.bodySmall) }
                Text(
                    listOfNotNull(material.category, material.subcategoryName)
                        .distinct()
                        .joinToString(" · ")
                        .ifBlank { "Uncategorized" },
                    style = MaterialTheme.typography.bodyMedium,
                )
                material.sizeDetails?.takeIf(String::isNotBlank)?.let {
                    Text("Measurements: $it", style = MaterialTheme.typography.bodyMedium)
                }
                Text("Stock: $stock$unit")
                material.rack?.takeIf(String::isNotBlank)?.let { Text("Location: $it") }
                if (canViewPrices && (material.costPrice != null || material.sellingPrice != null)) {
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        material.costPrice?.let { price ->
                            MaterialPrice(
                                modifier = Modifier.weight(1f),
                                label = "Cost price",
                                value = price,
                            )
                        }
                        material.sellingPrice?.let { price ->
                            MaterialPrice(
                                modifier = Modifier.weight(1f),
                                label = "Selling price",
                                value = price,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MaterialPrice(modifier: Modifier = Modifier, label: String, value: Double) {
    val formatter = remember {
        NumberFormat.getNumberInstance(java.util.Locale.forLanguageTag("en-LK")).apply {
            minimumFractionDigits = 2
            maximumFractionDigits = 2
        }
    }
    Surface(
        modifier = modifier,
        color = MaterialTheme.colorScheme.surfaceVariant,
        shape = RoundedCornerShape(10.dp),
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall)
            Text("Rs. ${formatter.format(value)}", style = MaterialTheme.typography.labelLarge)
        }
    }
}

@Composable
private fun MaterialThumbnail(imageUrl: String?, label: String) {
    if (imageUrl.isNullOrBlank()) return

    var bitmap by remember(imageUrl) { mutableStateOf<Bitmap?>(null) }
    LaunchedEffect(imageUrl) {
        bitmap = withContext(Dispatchers.IO) {
            try {
                URL(imageUrl).openConnection().apply {
                    connectTimeout = 7_000
                    readTimeout = 7_000
                }.getInputStream().use { input -> BitmapFactory.decodeStream(input) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                null
            }
        }
    }

    Surface(
        modifier = Modifier.size(64.dp).clip(RoundedCornerShape(12.dp)),
        color = MaterialTheme.colorScheme.surfaceVariant,
    ) {
        if (bitmap != null) {
            Image(
                bitmap = bitmap!!.asImageBitmap(),
                contentDescription = "$label image",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            Box(contentAlignment = Alignment.Center) {
                Text(
                    label.trim().firstOrNull()?.uppercase() ?: "M",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.primary,
                )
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
    var query by rememberSaveable { mutableStateOf("") }
    val visibleModules = modules.filter { module ->
        query.isBlank() ||
            module.title.contains(query.trim(), ignoreCase = true) ||
            module.group.contains(query.trim(), ignoreCase = true)
    }
    Column(modifier = Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Text("Workshop sections", style = MaterialTheme.typography.headlineSmall)
        Text("Search or choose a business area", style = MaterialTheme.typography.bodyMedium)
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            label = { Text("Search sections") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(6.dp))
        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            visibleModules.groupBy(AdminModule::group).forEach { (group, groupModules) ->
                item(key = "heading:$group") {
                    Text(
                        "$group  ·  ${groupModules.size}",
                        modifier = Modifier.padding(top = 8.dp, bottom = 3.dp),
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                items(groupModules, key = AdminModule::id) { module ->
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 56.dp)
                            .clickable { onOpenModule(module.id) },
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Surface(
                                color = MaterialTheme.colorScheme.primaryContainer,
                                shape = MaterialTheme.shapes.medium,
                            ) {
                                NavGlyph(if (group == "Materials & inventory") "materials" else "jobs")
                            }
                            Text(module.title, modifier = Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                            Text("→", color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
            if (visibleModules.isEmpty()) {
                item {
                    Text(
                        "No workshop sections match your search.",
                        modifier = Modifier.padding(vertical = 20.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun AdminModuleDetailScreen(
    section: String,
) {
    var pendingFileCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }
    val filePicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        pendingFileCallback?.onReceiveValue(uri?.let { arrayOf(it) })
        pendingFileCallback = null
    }
    AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { viewContext ->
            val webView = WebView(viewContext)
            webView.settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                safeBrowsingEnabled = true
                userAgentString = "$userAgentString ISURU-Android"
            }
            webView.webViewClient = WebViewClient()
            webView.webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?,
                ): Boolean {
                    pendingFileCallback?.onReceiveValue(null)
                    pendingFileCallback = filePathCallback
                    filePicker.launch(arrayOf("*/*"))
                    return true
                }
            }
            webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
                runCatching {
                    val request = DownloadManager.Request(Uri.parse(url))
                        .setTitle(URLUtil.guessFileName(url, contentDisposition, mimeType))
                        .setMimeType(mimeType)
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        .setDestinationInExternalFilesDir(viewContext, Environment.DIRECTORY_DOWNLOADS, URLUtil.guessFileName(url, contentDisposition, mimeType))
                    CookieManager.getInstance().getCookie(url)?.let { request.addRequestHeader("Cookie", it) }
                    request.addRequestHeader("User-Agent", userAgent)
                    viewContext.getSystemService(DownloadManager::class.java).enqueue(request)
                    Toast.makeText(viewContext, "Download started", Toast.LENGTH_SHORT).show()
                }.onFailure {
                    Toast.makeText(viewContext, "Unable to download this file", Toast.LENGTH_LONG).show()
                }
            }
            val baseUrl = BuildConfig.API_BASE_URL
            val app = viewContext.applicationContext as lk.isuruengineers.workshop.WorkshopApplication
            val httpUrl = baseUrl.toHttpUrlOrNull()
            if (httpUrl != null) {
                val cookie = app.graph.cookieJar.sessionCookie(httpUrl)
                if (cookie != null) {
                    CookieManager.getInstance().setAcceptCookie(true)
                    CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false)
                    CookieManager.getInstance().setCookie(baseUrl, "${cookie.name}=${cookie.value}; Path=/")
                    CookieManager.getInstance().flush()
                    webView.loadUrl("${baseUrl}?section=${Uri.encode(section)}")
                } else {
                    webView.loadUrl("${baseUrl}?section=${Uri.encode(section)}")
                }
            } else {
                webView.loadUrl("${baseUrl}?section=${Uri.encode(section)}")
            }
            webView
        },
    )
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
private fun PasswordChangeRequired(
    error: String?,
    loading: Boolean,
    onChangePassword: (String, String, String) -> Unit,
    onLogout: () -> Unit,
) {
    var currentPassword by rememberSaveable { mutableStateOf("") }
    var newPassword by rememberSaveable { mutableStateOf("") }
    var confirmPassword by rememberSaveable { mutableStateOf("") }
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Card(modifier = Modifier.fillMaxWidth().heightIn(max = 620.dp)) {
            Column(
                modifier = Modifier.padding(22.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("Set your password", style = MaterialTheme.typography.headlineSmall)
                Text("Choose a new password to continue to the workshop system.")
                PasswordInput(
                    value = currentPassword,
                    onValueChange = { currentPassword = it },
                    label = "Temporary password",
                    enabled = !loading,
                )
                PasswordInput(
                    value = newPassword,
                    onValueChange = { newPassword = it },
                    label = "New password",
                    supportingText = "Use 8 to 128 characters.",
                    enabled = !loading,
                )
                PasswordInput(
                    value = confirmPassword,
                    onValueChange = { confirmPassword = it },
                    label = "Confirm new password",
                    enabled = !loading,
                )
                if (error != null) Text(error, color = MaterialTheme.colorScheme.error)
                Button(
                    onClick = { onChangePassword(currentPassword, newPassword, confirmPassword) },
                    enabled = !loading && currentPassword.isNotBlank() && newPassword.isNotBlank() && confirmPassword.isNotBlank(),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (loading) CircularProgressIndicator()
                    else Text("Save new password")
                }
                TextButton(onClick = onLogout, enabled = !loading, modifier = Modifier.fillMaxWidth()) {
                    Text("Sign out")
                }
            }
        }
    }
}

@Composable
private fun PasswordInput(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    enabled: Boolean,
    supportingText: String? = null,
) {
    var visible by rememberSaveable { mutableStateOf(false) }
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        supportingText = supportingText?.let { hint -> { Text(hint) } },
        singleLine = true,
        enabled = enabled,
        visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
        trailingIcon = {
            TextButton(
                onClick = { visible = !visible },
                enabled = value.isNotEmpty() && enabled,
            ) {
                Text(if (visible) "Hide" else "Show")
            }
        },
        modifier = Modifier.fillMaxWidth(),
    )
}
