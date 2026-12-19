package com.homeai.client

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private val prefsName = "homeai_client_prefs"
    private val keyUrl = "server_url"
    private val defaultUrl = "http://192.168.1.100:8124"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.parseColor("#020617")
        window.navigationBarColor = Color.parseColor("#020617")

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#020617"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // Compact top bar for changing the ZimaOS / HOMEAI server URL anytime
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(28, 16, 20, 16)
            setBackgroundColor(Color.parseColor("#0f172a"))
        }
        val title = TextView(this).apply {
            text = "HOMEAI Client"
            setTextColor(Color.WHITE)
            textSize = 15f
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val urlBtn = TextView(this).apply {
            text = "Server-URL"
            setTextColor(Color.parseColor("#38bdf8"))
            textSize = 13f
            setPadding(20, 10, 20, 10)
            setOnClickListener { promptServerUrl() }
        }
        bar.addView(title)
        bar.addView(urlBtn)

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            setBackgroundColor(Color.parseColor("#020617"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            webViewClient = WebViewClient()
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    runOnUiThread {
                        if (ContextCompat.checkSelfPermission(
                                this@MainActivity,
                                Manifest.permission.RECORD_AUDIO
                            ) == PackageManager.PERMISSION_GRANTED
                        ) {
                            request.grant(request.resources)
                        } else {
                            ActivityCompat.requestPermissions(
                                this@MainActivity,
                                arrayOf(Manifest.permission.RECORD_AUDIO),
                                101
                            )
                            request.deny()
                        }
                    }
                }
            }
        }

        val container = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            addView(webView)
        }

        root.addView(bar)
        root.addView(container)
        setContentView(root)

        val saved = getSharedPreferences(prefsName, MODE_PRIVATE).getString(keyUrl, null)
        if (saved.isNullOrBlank()) {
            promptServerUrl()
        } else {
            webView.loadUrl(saved)
        }
    }

    private fun promptServerUrl() {
        val prefs = getSharedPreferences(prefsName, MODE_PRIVATE)
        val current = prefs.getString(keyUrl, defaultUrl) ?: defaultUrl
        val input = EditText(this).apply {
            setText(current)
            hint = "http://192.168.x.x:8124"
            setSingleLine(true)
        }
        AlertDialog.Builder(this)
            .setTitle("HOMEAI Server-Adresse")
            .setMessage("Gib die Adresse deines ZimaOS HOMEAI-Servers ein:")
            .setView(input)
            .setPositiveButton("Verbinden") { _, _ ->
                val raw = input.text.toString().trim()
                val normalized = if (raw.startsWith("http://") || raw.startsWith("https://")) {
                    raw
                } else {
                    "http://$raw"
                }
                prefs.edit().putString(keyUrl, normalized).apply()
                webView.loadUrl(normalized)
            }
            .setNegativeButton("Abbrechen", null)
            .show()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
