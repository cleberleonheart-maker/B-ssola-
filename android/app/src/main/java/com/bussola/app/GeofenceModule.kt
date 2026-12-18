package com.bussola.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofenceStatusCodes
import com.google.android.gms.location.GeofencingClient
import com.google.android.gms.location.GeofencingEvent
import com.google.android.gms.location.GeofencingRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.tasks.Task
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.json.JSONObject

/**
 * O `PendingResult` do receptor tem prazo: se a espera for longa demais, o
 * Android mata o processo e a recuperação perde-se. Por isso o resultado é
 * fechado assim que a operação acaba — ou passados uns segundos, o que
 * acontecer primeiro. A recuperação deixa a marca de "voltar a registar" no
 * disco, por isso uma perda não fica sem reparo.
 */
private fun finishPending(
  pending: BroadcastReceiver.PendingResult,
  action: (close: () -> Unit) -> Unit,
) {
  val closed = java.util.concurrent.atomic.AtomicBoolean(false)
  val close = {
    if (closed.compareAndSet(false, true)) {
      Handler(Looper.getMainLooper()).post { pending.finish() }
    }
  }
  Handler(Looper.getMainLooper()).postDelayed({ close() }, 8000L)
  action(close)
}

/**
 * O aviso de chegada da cerca, disparado pelo Android.
 *
 * A PendingIntent leva o `GeofencingEvent` do Play Services: é dele que se
 * tiram os ids das cercas que dispararam. O nome e o título de cada cerca não
 * vêm aí (uma PendingIntent serve a todas), por isso vão buscar-se ao registo
 * em disco — que sobrevive à morte do processo, ao contrário de um mapa em
 * memória.
 */
class GeofenceReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val event = GeofencingEvent.fromIntent(intent) ?: return
    if (event.hasError()) {
      if (event.errorCode == GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE) {
        val pending = goAsync()
        finishPending(pending) { close ->
          GeofenceBridge.recover(context) { close() }
        }
      }
      return
    }
    if (event.geofenceTransition != Geofence.GEOFENCE_TRANSITION_ENTER) return
    val triggering = event.triggeringGeofences ?: return
    for (geofence in triggering) {
      val item = GeofenceBridge.lookup(context, geofence.requestId)
      val name = item?.name?.takeIf { it.isNotEmpty() }
        ?: context.getString(R.string.geofence_generic_waypoint)
      val title = item?.title?.takeIf { it.isNotEmpty() }
      GeofenceBridge.notifyArrival(context, geofence.requestId, title, name)
    }
  }
}

class GeofenceBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
      return
    }
    val pending = goAsync()
    finishPending(pending) { close ->
      GeofenceBridge.recover(context) { close() }
    }
  }
}

object GeofenceBridge {
  const val CHANNEL_ID = "bussola_geofence"

  private const val PREFS = "bussola_geofences"
  private const val PREFS_FLAGS = "bussola_geofences_sinal"
  private const val PREFIX = "geofence_"
  private const val NEEDS_REREGISTER = "needs_reregister"
  private const val LAST_FULL_SYNC = "last_full_sync"
  private const val LAST_REQUEST_AT = "last_request_at"
  private const val REQUEST_CODE = 7301

  /**
   * De quanto em quanto tempo se volta a registar o conjunto todo.
   *
   * É uma rede de segurança: o Android pode limpar as cercas sem avisar
   * (quando o utilizador força a paragem da app) e o registo em disco
   * continua a dizer que elas lá estão.
   */
  private const val FULL_SYNC_INTERVAL_MS = 10 * 60 * 1000L

  /** O Android não aceita registos seguidos: este é o intervalo mínimo. */
  private const val MIN_REQUEST_GAP_MS = 30 * 1000L

  /**
   * Todas as operações com o Play Services passam por aqui, uma de cada vez.
   *
   * A sincronização e a recuperação mexem no mesmo registo de cercas: se
   * corressem ao mesmo tempo, uma podia repor uma cerca que a outra tinha
   * acabado de remover. A fila dá a ordem sem inventar mais estado.
   */
  private val executor = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "bussola-geocercas").apply { isDaemon = true }
  }

  /**
   * Verdadeiro enquanto esta instância do processo não sincronizou ainda.
   *
   * O Android apaga as cercas quando o utilizador força a paragem da app ou
   * quando ela é atualizada, sem avisar ninguém. A primeira sincronização de
   * cada arranque volta a registar o conjunto todo — é assim que se descobre
   * o que o Android apagou.
   */
  private val sessionFresh = java.util.concurrent.atomic.AtomicBoolean(true)

  data class GeofenceItem(
    val id: String,
    val name: String,
    val title: String,
    val latitude: Double,
    val longitude: Double,
    val radius: Float,
  )

  /**
   * Corre a tarefa em fila e só passa à seguinte quando a anterior chama
   * `done`.
   *
   * A espera é longa porque uma tarefa pode estar à espera do intervalo
   * mínimo entre pedidos ao Android. Passado esse tempo a fila avança na
   * mesma: é melhor arriscar uma corrida do que travar a app inteira.
   */
  fun runExclusive(task: (done: () -> Unit) -> Unit) {
    executor.execute {
      val latch = CountDownLatch(1)
      val finished = java.util.concurrent.atomic.AtomicBoolean(false)
      try {
        task {
          if (finished.compareAndSet(false, true)) {
            latch.countDown()
          }
        }
        latch.await(240, TimeUnit.SECONDS)
      } catch (e: InterruptedException) {
        Thread.currentThread().interrupt()
      }
    }
  }

  fun canRegister(context: Context): Boolean {
    val fine = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.ACCESS_FINE_LOCATION,
    ) == PackageManager.PERMISSION_GRANTED
    if (!fine) return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val background = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.ACCESS_BACKGROUND_LOCATION,
      ) == PackageManager.PERMISSION_GRANTED
      if (!background) return false
    }
    return GoogleApiAvailability.getInstance()
      .isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS
  }

  fun pendingIntent(context: Context): PendingIntent {
    val mutability = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      PendingIntent.FLAG_MUTABLE
    } else {
      PendingIntent.FLAG_IMMUTABLE
    }
    val app = context.applicationContext
    return PendingIntent.getBroadcast(
      app,
      REQUEST_CODE,
      Intent(app, GeofenceReceiver::class.java)
        .setAction("com.bussola.app.GEOFENCE"),
      PendingIntent.FLAG_UPDATE_CURRENT or mutability,
    )
  }

  private fun build(item: GeofenceItem): Geofence =
    Geofence.Builder()
      .setRequestId(item.id)
      .setCircularRegion(item.latitude, item.longitude, item.radius)
      .setExpirationDuration(Geofence.NEVER_EXPIRE)
      .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER)
      .build()

  fun request(items: List<GeofenceItem>): GeofencingRequest =
    GeofencingRequest.Builder()
      .setInitialTrigger(0)
      .addGeofences(items.map { build(it) }.toMutableList())
      .build()

  fun markNeedsReregister(context: Context) {
    prefs(context).edit().putBoolean(NEEDS_REREGISTER, true).commit()
  }

  fun needsReregister(context: Context): Boolean =
    prefs(context).getBoolean(NEEDS_REREGISTER, false)

  fun clearNeedsReregister(context: Context) {
    prefs(context).edit().putBoolean(NEEDS_REREGISTER, false).commit()
  }

  /**
   * Convém voltar a registar o conjunto todo de vez em quando.
   *
   * O Android pode limpar as cercas sem avisar — quando o utilizador força a
   * paragem da app, quando o Play Services é actualizado, quando a app é
   * desinstalada e reinstallada. O registo em disco continua a dizer que
   * elas lá estão, por isso só um registo completo volta a pôr tudo no
   * lugar.
   *
   * A primeira sincronização de cada arranque da app é sempre completa: é
   * quando se descobre o que o Android apagou. As seguintes são
   * diferenciais — só entram as cercas novas ou movidas.
   */
  fun needsFullSync(context: Context): Boolean {
    if (needsReregister(context)) return true
    if (sessionFresh.get()) return true
    val elapsed = System.currentTimeMillis() - prefs(context).getLong(LAST_FULL_SYNC, 0L)
    return elapsed >= FULL_SYNC_INTERVAL_MS
  }

  fun markSyncDone(context: Context, full: Boolean) {
    sessionFresh.set(false)
    if (!full) return
    clearNeedsReregister(context)
    prefs(context).edit().putLong(LAST_FULL_SYNC, System.currentTimeMillis()).commit()
  }

  /**
   * O Android não aceita pedidos de registo seguidos: ao segundo pedido
   * responde `GEOFENCE_REQUEST_TOO_FREQUENT` e a app fica sem aviso de
   * chegada. Este é o tempo que falta para o próximo pedido poder passar.
   */
  fun slotDelayMs(context: Context): Long {
    val elapsed = System.currentTimeMillis() - prefs(context).getLong(LAST_REQUEST_AT, 0L)
    return (MIN_REQUEST_GAP_MS - elapsed).coerceAtLeast(0L)
  }

  fun markRequest(context: Context) {
    prefs(context).edit().putLong(LAST_REQUEST_AT, System.currentTimeMillis()).commit()
  }

  fun register(context: Context, items: List<GeofenceItem>): Task<Void> {
    val client = LocationServices.getGeofencingClient(context)
    return client.addGeofences(request(items), pendingIntent(context))
  }

  /**
   * Volta a registar as cercas guardadas em disco.
   *
   * O Android obriga a isto depois de um reinício e quando o Play Services
   * avisa que as cercas deixaram de estar disponíveis. Passa pela mesma fila
   * da sincronização, por isso nunca corre a meio dela.
   *
   * Antes de começar fica marcada a necessidade de um registo completo: se
   * isto falhar, a próxima sincronização repõe tudo em vez de mexer só no
   * que mudou.
   */
  fun recover(context: Context, onDone: () -> Unit) {
    runExclusive { done ->
      markNeedsReregister(context)
      val items = all(context)
      if (items.isEmpty() || !canRegister(context)) {
        done()
        onDone()
        return@runExclusive
      }
      register(context, items)
        .addOnSuccessListener {
          markSyncDone(context, true)
          done()
          onDone()
        }
        .addOnFailureListener {
          done()
          onDone()
        }
    }
  }

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        context.getString(R.string.geofence_channel_name),
        NotificationManager.IMPORTANCE_HIGH,
      ).apply {
        description = context.getString(R.string.geofence_channel_desc)
      }
      (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
        .createNotificationChannel(channel)
    }
  }

  /**
   * `title` chega do JavaScript e por isso já vem no idioma escolhido no app
   * (via `addGeofence`). O corpo é montado aqui e por isso vai em `strings.xml`:
   * escrevê-lo em Kotlin fixava o aviso em português mesmo com o app em inglês.
   */
  fun notifyArrival(context: Context, id: String, title: String?, name: String) {
    ensureChannel(context)
    val open = PendingIntent.getActivity(
      context,
      0,
      Intent(context, MainActivity::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_stat_alert)
      .setContentTitle(title ?: context.getString(R.string.geofence_arrived_title))
      .setContentText(context.getString(R.string.geofence_arrived_text, name))
      .setContentIntent(open)
      .setAutoCancel(true)
      .build()
    try {
      NotificationManagerCompat.from(context).notify(id.hashCode(), notification)
    } catch (_: SecurityException) {
    }
  }

  private fun prefs(context: Context): SharedPreferences =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun remember(context: Context, item: GeofenceItem) {
    val json = JSONObject()
      .put("name", item.name)
      .put("title", item.title)
      .put("latitude", item.latitude)
      .put("longitude", item.longitude)
      .put("radius", item.radius.toDouble())
    prefs(context).edit().putString(PREFIX + item.id, json.toString()).commit()
  }

  fun forget(context: Context, id: String) {
    prefs(context).edit().remove(PREFIX + id).commit()
  }

  fun forgetAll(context: Context, ids: List<String>) {
    val editor = prefs(context).edit()
    for (id in ids) editor.remove(PREFIX + id)
    editor.commit()
  }

  fun lookup(context: Context, id: String): GeofenceItem? {
    val raw = prefs(context).getString(PREFIX + id, null) ?: return null
    return try {
      val json = JSONObject(raw)
      GeofenceItem(
        id = id,
        name = json.optString("name", ""),
        title = json.optString("title", ""),
        latitude = json.optDouble("latitude", 0.0),
        longitude = json.optDouble("longitude", 0.0),
        radius = json.optDouble("radius", 0.0).toFloat(),
      )
    } catch (_: Exception) {
      null
    }
  }

  fun all(context: Context): List<GeofenceItem> {
    val items = mutableListOf<GeofenceItem>()
    for (key in prefs(context).all.keys) {
      if (!key.startsWith(PREFIX)) continue
      val id = key.removePrefix(PREFIX)
      val item = lookup(context, id) ?: continue
      items.add(item)
    }
    return items
  }

  fun replace(context: Context, items: List<GeofenceItem>) {
    val editor = prefs(context).edit()
    for (key in prefs(context).all.keys) {
      if (key.startsWith(PREFIX)) editor.remove(key)
    }
    for (item in items) {
      val json = JSONObject()
        .put("name", item.name)
        .put("title", item.title)
        .put("latitude", item.latitude)
        .put("longitude", item.longitude)
        .put("radius", item.radius.toDouble())
      editor.putString(PREFIX + item.id, json.toString())
    }
    editor.commit()
  }
}

/**
 * As cercas de chegada.
 *
 * A API do framework (`LocationManager.addProximityAlert`) está depreciada
 * desde o API 29 e é ela que fazia o aviso falhar nos aparelhos novos. O
 * Play Services assume as cercas: `GeofencingClient` é a API que continua a
 * funcionar, com registo no sistema (o aviso chega mesmo com o app fechado).
 */
class GeofenceModule(private val reactContext: ReactApplicationContext) :
  com.facebook.react.bridge.ReactContextBaseJavaModule() {

  override fun getName(): String = "Geofence"

  private val client: GeofencingClient by lazy {
    LocationServices.getGeofencingClient(reactContext)
  }

  /**
   * As cercas do Play Services exigem localização precisa: com a grosseira
   * só, o registo é recusado pelo sistema.
   */
  private fun hasFineLocationPermission(): Boolean =
    ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.ACCESS_FINE_LOCATION,
    ) == PackageManager.PERMISSION_GRANTED

  private fun hasBackgroundLocationPermission(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return hasFineLocationPermission()
    return ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.ACCESS_BACKGROUND_LOCATION,
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun playServicesReady(): Boolean =
    GoogleApiAvailability.getInstance()
      .isGooglePlayServicesAvailable(reactContext) == ConnectionResult.SUCCESS

  /**
   * O Android diz o que falhou com um número; o JavaScript precisa de uma
   * palavra que saiba traduzir.
   */
  private fun codigoDoErro(e: Throwable): String {
    val status = (e as? ApiException)?.statusCode
    return when (status) {
      GeofenceStatusCodes.GEOFENCE_TOO_MANY_GEOFENCES -> "too_many"
      GeofenceStatusCodes.GEOFENCE_INSUFFICIENT_LOCATION_PERMISSION -> "no_permission"
      GeofenceStatusCodes.GEOFENCE_REQUEST_TOO_FREQUENT -> "too_frequent"
      GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE -> "geofence_not_available"
      else -> "geofence_error"
    }
  }

  private fun parseItems(items: ReadableArray): List<GeofenceBridge.GeofenceItem> {
    val result = mutableListOf<GeofenceBridge.GeofenceItem>()
    val ids = mutableSetOf<String>()
    for (index in 0 until items.size()) {
      val map: ReadableMap = items.getMap(index)
        ?: throw IllegalArgumentException("Geofence sem dados")
      val id = map.getString("id")?.trim().orEmpty()
      if (id.isEmpty() || !ids.add(id)) {
        throw IllegalArgumentException("Geofence com identificador inválido")
      }
      val latitude = map.getDouble("latitude")
      val longitude = map.getDouble("longitude")
      if (!latitude.isFinite() || latitude < -90.0 || latitude > 90.0) {
        throw IllegalArgumentException("Geofence com latitude inválida")
      }
      if (!longitude.isFinite() || longitude < -180.0 || longitude > 180.0) {
        throw IllegalArgumentException("Geofence com longitude inválida")
      }
      val radius = map.getDouble("radius").toFloat()
      if (!radius.isFinite() || radius <= 0f) {
        throw IllegalArgumentException("Geofence com raio inválido")
      }
      result.add(
        GeofenceBridge.GeofenceItem(
          id = id,
          name = map.getString("name") ?: "",
          title = map.getString("title") ?: "",
          latitude = latitude,
          longitude = longitude,
          radius = maxOf(radius, MIN_RADIUS_METERS),
        ),
      )
    }
    return result
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun addGeofence(
    id: String,
    name: String,
    title: String,
    lat: Double,
    lon: Double,
    radius: Double,
    promise: Promise,
  ) {
    try {
      if (!playServicesReady()) {
        promise.reject(
          "no_play_services",
          "O Google Play Services não está disponível neste aparelho",
        )
        return
      }
      if (!hasFineLocationPermission()) {
        promise.reject(
          "no_permission",
          "O aviso de chegada precisa da localização precisa",
        )
        return
      }
      if (!hasBackgroundLocationPermission()) {
        promise.reject(
          "no_background_permission",
          "O aviso de chegada precisa da localização em segundo plano",
        )
        return
      }
      if (!lat.isFinite() || lat < -90.0 || lat > 90.0) {
        promise.reject("invalid_waypoint", "Latitude inválida")
        return
      }
      if (!lon.isFinite() || lon < -180.0 || lon > 180.0) {
        promise.reject("invalid_waypoint", "Longitude inválida")
        return
      }
      if (!radius.isFinite() || radius <= 0.0) {
        promise.reject("invalid_waypoint", "Raio inválido")
        return
      }
      val known = GeofenceBridge.lookup(reactContext, id)
      val total = GeofenceBridge.all(reactContext).size
      if (known == null && total >= MAX_GEOFENCES) {
        promise.reject(
          "too_many",
          "O Android avisa no máximo $MAX_GEOFENCES cercas de chegada",
        )
        return
      }
      val item = GeofenceBridge.GeofenceItem(
        id = id,
        name = name,
        title = title,
        latitude = lat,
        longitude = lon,
        radius = maxOf(radius.toFloat(), MIN_RADIUS_METERS),
      )
      GeofenceBridge.runExclusive { done ->
        try {
          val wait = GeofenceBridge.slotDelayMs(reactContext)
          val register = {
            GeofenceBridge.markRequest(reactContext)
            client.addGeofences(
              GeofenceBridge.request(listOf(item)),
              GeofenceBridge.pendingIntent(reactContext),
            )
              .addOnSuccessListener {
                GeofenceBridge.remember(reactContext, item)
                done()
                promise.resolve(null)
              }
              .addOnFailureListener { e ->
                done()
                promise.reject(codigoDoErro(e), e.message)
              }
          }
          if (wait > 0L) {
            Handler(Looper.getMainLooper()).postDelayed({ register() }, wait)
          } else {
            register()
          }
        } catch (e: Exception) {
          done()
          promise.reject(codigoDoErro(e), e.message)
        }
      }
    } catch (e: Exception) {
      promise.reject(codigoDoErro(e), e.message)
    }
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun syncGeofences(items: ReadableArray, promise: Promise) {
    val desired: List<GeofenceBridge.GeofenceItem>
    try {
      desired = parseItems(items)
    } catch (e: Exception) {
      promise.reject("invalid_waypoint", e.message)
      return
    }
    if (desired.size > MAX_GEOFENCES) {
      promise.reject(
        "too_many",
        "O Android avisa no máximo $MAX_GEOFENCES cercas de chegada",
      )
      return
    }
    GeofenceBridge.runExclusive { done ->
      try {
        val stored = GeofenceBridge.all(reactContext)
        val storedById = stored.associateBy { it.id }
        val desiredIds = desired.map { it.id }.toSet()
        val stale = stored.map { it.id }.filter { it !in desiredIds }.toMutableList()
        val full = GeofenceBridge.needsFullSync(reactContext)
        val toAdd = desired.filter { item ->
          val previous = storedById[item.id]
          full ||
            previous == null ||
            previous.latitude != item.latitude ||
            previous.longitude != item.longitude ||
            previous.radius != item.radius
        }
        val finish = {
          GeofenceBridge.replace(reactContext, desired)
          GeofenceBridge.markSyncDone(reactContext, full)
          done()
          promise.resolve(null)
        }
        val fail = { e: Throwable ->
          done()
          promise.reject(codigoDoErro(e), e.message)
        }
        if (toAdd.isEmpty() && stale.isEmpty()) {
          finish()
          return@runExclusive
        }
        val register = {
          if (toAdd.isEmpty()) {
            finish()
          } else {
            GeofenceBridge.markRequest(reactContext)
            client.addGeofences(
              GeofenceBridge.request(toAdd),
              GeofenceBridge.pendingIntent(reactContext),
            )
              .addOnSuccessListener { finish() }
              .addOnFailureListener { fail(it) }
          }
        }
        val work = {
          if (stale.isEmpty()) {
            register()
          } else {
            GeofenceBridge.markRequest(reactContext)
            client.removeGeofences(stale)
              .addOnSuccessListener {
                GeofenceBridge.forgetAll(reactContext, stale)
                val wait = GeofenceBridge.slotDelayMs(reactContext)
                if (wait > 0L) {
                  Handler(Looper.getMainLooper()).postDelayed({ register() }, wait)
                } else {
                  register()
                }
              }
              .addOnFailureListener { fail(it) }
          }
        }
        val delay = GeofenceBridge.slotDelayMs(reactContext)
        if (delay > 0L) {
          Handler(Looper.getMainLooper()).postDelayed({ work() }, delay)
        } else {
          work()
        }
      } catch (e: Exception) {
        done()
        promise.reject(codigoDoErro(e), e.message)
      }
    }
  }

  @ReactMethod
  fun removeGeofence(id: String, promise: Promise) {
    try {
      GeofenceBridge.runExclusive { done ->
        try {
          val wait = GeofenceBridge.slotDelayMs(reactContext)
          val remove = {
            GeofenceBridge.markRequest(reactContext)
            client.removeGeofences(listOf(id))
              .addOnSuccessListener {
                GeofenceBridge.forget(reactContext, id)
                done()
                promise.resolve(null)
              }
              .addOnFailureListener { e ->
                done()
                promise.reject(codigoDoErro(e), e.message)
              }
          }
          if (wait > 0L) {
            Handler(Looper.getMainLooper()).postDelayed({ remove() }, wait)
          } else {
            remove()
          }
        } catch (e: Exception) {
          done()
          promise.reject(codigoDoErro(e), e.message)
        }
      }
    } catch (e: Exception) {
      promise.reject(codigoDoErro(e), e.message)
    }
  }

  @ReactMethod
  fun requestNotificationPermission(promise: Promise) {
    if (Build.VERSION.SDK_INT < 33) {
      promise.resolve(true)
      return
    }
    val granted =
      ContextCompat.checkSelfPermission(
        reactContext,
        Manifest.permission.POST_NOTIFICATIONS,
      ) == PackageManager.PERMISSION_GRANTED
    promise.resolve(granted)
  }

  @ReactMethod
  fun notificationChannelEnabled(promise: Promise) {
    GeofenceBridge.ensureChannel(reactContext)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      promise.resolve(true)
      return
    }
    val manager =
      reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val channel = manager.getNotificationChannel(GeofenceBridge.CHANNEL_ID)
    promise.resolve(channel == null || channel.importance != NotificationManager.IMPORTANCE_NONE)
  }

  companion object {
    /** O limite do Android por aplicação. */
    private const val MAX_GEOFENCES = 100

    /** Abaixo disto o Android não garante a cerca. */
    private const val MIN_RADIUS_METERS = 100f
  }
}
