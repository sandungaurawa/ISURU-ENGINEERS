package lk.isuruengineers.workshop.data.network

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import lk.isuruengineers.workshop.BuildConfig
import okhttp3.HttpUrl.Companion.toHttpUrl

object LocalNetworkAccess {
    const val PERMISSION = "android.permission.ACCESS_LOCAL_NETWORK"

    fun isPermissionRequired(): Boolean =
        Build.VERSION.SDK_INT >= 37 && isLocalHost(BuildConfig.API_BASE_URL.toHttpUrl().host)

    fun isGranted(context: Context): Boolean =
        !isPermissionRequired() ||
            context.checkSelfPermission(PERMISSION) == PackageManager.PERMISSION_GRANTED

    private fun isLocalHost(host: String): Boolean {
        val normalizedHost = host.lowercase()
        if (
            normalizedHost == "localhost" ||
            normalizedHost.endsWith(".local") ||
            normalizedHost.endsWith(".lan") ||
            normalizedHost.endsWith(".home.arpa") ||
            normalizedHost == "::1" ||
            normalizedHost.startsWith("fc") ||
            normalizedHost.startsWith("fd") ||
            normalizedHost.startsWith("fe80:")
        ) {
            return true
        }

        val parts = normalizedHost.split('.')
        if (parts.size != 4) return false
        val octets = parts.map { it.toIntOrNull() ?: return false }
        if (octets.any { it !in 0..255 }) return false

        val first = octets[0]
        val second = octets[1]
        return first == 10 ||
            first == 127 ||
            (first == 172 && second in 16..31) ||
            (first == 192 && second == 168) ||
            (first == 169 && second == 254)
    }
}
