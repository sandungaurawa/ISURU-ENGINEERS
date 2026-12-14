package lk.isuruengineers.workshop.data.network

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class PersistentSessionCookieJar(context: Context) : CookieJar {
    private val preferences = context.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE)

    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val sessionCookie = cookies.lastOrNull { it.name == SESSION_COOKIE } ?: return
        if (sessionCookie.expiresAt <= System.currentTimeMillis() || sessionCookie.value.isEmpty()) {
            clear()
            return
        }

        val cookieData = JSONObject()
            .put("name", sessionCookie.name)
            .put("value", sessionCookie.value)
            .put("domain", sessionCookie.domain)
            .put("path", sessionCookie.path)
            .put("expiresAt", sessionCookie.expiresAt)
            .put("hostOnly", sessionCookie.hostOnly)
            .put("secure", sessionCookie.secure)
            .put("httpOnly", sessionCookie.httpOnly)
            .toString()

        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, encryptionKey())
        val encrypted = cipher.doFinal(cookieData.toByteArray(Charsets.UTF_8))
        val storedValue = cipher.iv + encrypted
        val saved = preferences.edit()
            .putString(COOKIE_PREFERENCE, Base64.encodeToString(storedValue, Base64.NO_WRAP))
            .commit()
        check(saved) { "Unable to securely store the workshop session." }
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val encoded = preferences.getString(COOKIE_PREFERENCE, null) ?: return emptyList()
        val storedValue = Base64.decode(encoded, Base64.NO_WRAP)
        check(storedValue.size > GCM_IV_LENGTH) { "Stored workshop session is invalid." }

        val iv = storedValue.copyOfRange(0, GCM_IV_LENGTH)
        val ciphertext = storedValue.copyOfRange(GCM_IV_LENGTH, storedValue.size)
        val cipher = Cipher.getInstance(CIPHER_TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, encryptionKey(), GCMParameterSpec(GCM_TAG_LENGTH, iv))
        val cookieData = JSONObject(String(cipher.doFinal(ciphertext), Charsets.UTF_8))
        val expiresAt = cookieData.getLong("expiresAt")
        if (expiresAt <= System.currentTimeMillis()) {
            clear()
            return emptyList()
        }
        val builder = Cookie.Builder()
            .name(cookieData.getString("name"))
            .value(cookieData.getString("value"))
            .path(cookieData.getString("path"))
            .expiresAt(expiresAt)

        if (cookieData.getBoolean("hostOnly")) {
            builder.hostOnlyDomain(cookieData.getString("domain"))
        } else {
            builder.domain(cookieData.getString("domain"))
        }
        if (cookieData.getBoolean("secure")) builder.secure()
        if (cookieData.getBoolean("httpOnly")) builder.httpOnly()

        val cookie = builder.build()
        return if (cookie.matches(url)) listOf(cookie) else emptyList()
    }

    @Synchronized
    fun clear() {
        val saved = preferences.edit().remove(COOKIE_PREFERENCE).commit()
        check(saved) { "Unable to clear the workshop session." }
    }

    @Synchronized
    fun sessionCookie(url: HttpUrl): Cookie? =
        loadForRequest(url).firstOrNull { it.name == SESSION_COOKIE }

    private fun encryptionKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEY_STORE).apply { load(null) }
        val existingKey = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existingKey != null) return existingKey

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEY_STORE)
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build(),
        )
        return generator.generateKey()
    }

    private companion object {
        const val ANDROID_KEY_STORE = "AndroidKeyStore"
        const val CIPHER_TRANSFORMATION = "AES/GCM/NoPadding"
        const val COOKIE_PREFERENCE = "isuru_session"
        const val GCM_IV_LENGTH = 12
        const val GCM_TAG_LENGTH = 128
        const val KEY_ALIAS = "isuru-workshop-session"
        const val PREFERENCES_NAME = "secure_workshop_session"
        const val SESSION_COOKIE = "isuru_session"
    }
}
