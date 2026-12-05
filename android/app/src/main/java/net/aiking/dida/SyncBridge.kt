package net.aiking.dida

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

internal class SyncBridge(context: Context) {
    private val sessions = SessionVault(context)
    private val preferences = context.getSharedPreferences("dida_ui", Context.MODE_PRIVATE)
    private val storage = object : SQLiteOpenHelper(context, "dida.db", null, 1) {
        override fun onCreate(db: SQLiteDatabase) {
            db.execSQL("CREATE TABLE sync_state (id INTEGER PRIMARY KEY, snapshot TEXT NOT NULL)")
        }

        override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
            error("Unsupported sync database upgrade")
        }
    }

    fun local(operation: String, params: JSONObject): Any = when (operation) {
        "loadListSelection" -> preferences.getString("list_id", null) ?: JSONObject.NULL
        "saveListSelection" -> {
            val listId = params.getString("listId")
            require(listId.matches(Regex("[a-zA-Z0-9_-]{1,128}")))
            check(preferences.edit().putString("list_id", listId).commit())
            JSONObject.NULL
        }
        "load" -> storage.readableDatabase.rawQuery(
            "SELECT snapshot FROM sync_state WHERE id = 1", null
        ).use { if (it.moveToFirst()) it.getString(0) else JSONObject.NULL }
        "save" -> {
            val value = params.getString("value")
            require(value.length <= 64 * 1024 * 1024)
            val values = ContentValues().apply {
                put("id", 1)
                put("snapshot", value)
            }
            check(storage.writableDatabase.replaceOrThrow("sync_state", null, values) == 1L)
            JSONObject.NULL
        }
        else -> error("Unsupported storage operation")
    }

    fun network(operation: String, params: JSONObject): Any = when (operation) {
        "hasSession" -> runCatching { sessions.read() != null }.getOrDefault(false)
        "forgetSession" -> {
            sessions.clear()
            JSONObject.NULL
        }
        "request" -> request(params)
        else -> error("Unsupported sync operation")
    }

    private fun request(params: JSONObject): JSONObject {
        val method = params.getString("method")
        val path = params.getString("path")
        require(
            (method == "POST" && path in POST_PATHS) ||
                (method == "GET" && (path in GET_PATHS || pull.matches(path)))
        )
        val connection = URL(BuildConfig.API_ORIGIN + "/api/v1" + path).openConnection() as HttpURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 15_000
            connection.readTimeout = 20_000
            connection.requestMethod = method
            connection.setRequestProperty("X-Dida-Client", "native")
            // A fresh login can replace a token that has become unreadable.
            if (path != "/auth/login") {
                sessions.read()?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
            }
            if (!params.isNull("body")) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(params.getJSONObject("body").toString()) }
            }
            val status = connection.responseCode
            val stream = if (status >= 400) connection.errorStream else connection.inputStream
            val data = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (status in 200..299 && path == "/auth/login") {
                val session = JSONObject(data)
                sessions.write(session.getString("token"))
                session.remove("token")
                return JSONObject().put("status", status).put("body", session.toString())
            }
            if (status in 200..299 && path == "/auth/logout") sessions.clear()
            return JSONObject().put("status", status).put("body", data)
        } finally {
            connection.disconnect()
        }
    }

    fun close() = storage.close()

    private companion object {
        val POST_PATHS = setOf("/auth/login", "/auth/logout", "/sync/push")
        val GET_PATHS = setOf("/auth/session")
        val pull = Regex("/sync/pull\\?after=[0-9]+(?:&until=[0-9]+)?")
    }
}
