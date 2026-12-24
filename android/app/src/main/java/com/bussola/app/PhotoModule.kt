package com.bussola.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.MediaStore
import android.util.Base64
import androidx.core.content.FileProvider
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class PhotoModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule() {

  private val pendingPhotoFileRef = java.util.concurrent.atomic.AtomicReference<File?>(null)
  private var pendingPromise: Promise? = null

  private val activityEventListener: ActivityEventListener =
    object : BaseActivityEventListener() {
      override fun onActivityResult(
        activity: Activity,
        requestCode: Int,
        resultCode: Int,
        data: Intent?,
      ) {
        if (requestCode != CAMERA_REQUEST) return
        val promise = pendingPromise ?: return
        pendingPromise = null
        val file = pendingPhotoFileRef.getAndSet(null)
        if (resultCode == Activity.RESULT_OK && file != null) {
          promise.resolve("file://" + file.absolutePath)
        } else {
          promise.reject("photo_cancelled", "Foto cancelada ou sem câmera disponível")
        }
      }
    }

  override fun getName(): String = "Photo"

  @ReactMethod
  fun takePhoto(promise: Promise) {
    if (pendingPromise != null) {
      promise.reject("photo_busy", "Captura já em andamento")
      return
    }
    val currentActivity = reactContext.currentActivity
    if (currentActivity == null) {
      promise.reject("photo_no_activity", "Sem activity disponível")
      return
    }
    val captureIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
    val resolver = reactContext.packageManager.resolveActivity(captureIntent, 0)
    if (resolver == null) {
      promise.reject("photo_no_camera_app", "Nenhum app de câmera disponível")
      return
    }
    try {
      val dir = File(reactContext.filesDir, "photos")
      if (!dir.exists()) dir.mkdirs()
      val stamp = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date())
      val file = File(dir, "fn-$stamp.jpg")
      val uri: Uri = FileProvider.getUriForFile(
        reactContext,
        "com.bussola.app.fileprovider",
        file,
      )
      captureIntent.putExtra(MediaStore.EXTRA_OUTPUT, uri)
      captureIntent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
      pendingPromise = promise
      pendingPhotoFileRef.set(file)
      currentActivity.startActivityForResult(captureIntent, CAMERA_REQUEST)
    } catch (e: Exception) {
      pendingPromise = null
      pendingPhotoFileRef.set(null)
      promise.reject("photo_error", e.message)
    }
  }

  /**
   * Lê os bytes de uma foto guardada e devolve em base64 (ideia #113).
   *
   * É o que permite subir a foto para a nuvem: o `cloud.ts` recebe o base64 e
   * envia-o para a tabela `photos`. O caminho vem do `takePhoto` (`file://…`)
   * ou de um download anterior; o prefixo é removido para ler o ficheiro real.
   */
  @ReactMethod
  fun readPhoto(path: String, promise: Promise) {
    try {
      val file = File(path.removePrefix("file://"))
      if (!file.exists()) {
        promise.reject("photo_not_found", "Ficheiro não encontrado")
        return
      }
      promise.resolve(Base64.encodeToString(file.readBytes(), Base64.NO_WRAP))
    } catch (e: Exception) {
      promise.reject("photo_read_error", e.message)
    }
  }

  /**
   * Grava bytes (base64) numa foto em `filesDir/photos` e devolve o caminho
   * `file://` (ideia #113). É o caminho inverso do `readPhoto`: recebe a foto
   * da nuvem (tabela `photos`) e materializa-a no disco para o ecrã mostrar.
   *
   * O nome é sanitizado para não sair do directório — vem da rede, e um `../`
   * não pode escrever fora de `photos`.
   */
  @ReactMethod
  fun writePhoto(name: String, base64: String, promise: Promise) {
    try {
      val dir = File(reactContext.filesDir, "photos")
      if (!dir.exists()) dir.mkdirs()
      val safe = name.replace(Regex("[^A-Za-z0-9._-]"), "_").take(100)
      val file = File(dir, safe)
      file.writeBytes(Base64.decode(base64, Base64.DEFAULT))
      promise.resolve("file://" + file.absolutePath)
    } catch (e: Exception) {
      promise.reject("photo_write_error", e.message)
    }
  }

  /**
   * Diz se uma foto local existe (ideia #113). O download só corre quando a
   * foto falta — um restauro de backup noutra aparelho traz um `photoPath`
   * velho que já não existe, e sem esta consulta havia de reler bytes todos os
   * arranques só para decidir se descarrega.
   */
  @ReactMethod
  fun photoExists(path: String, promise: Promise) {
    try {
      promise.resolve(File(path.removePrefix("file://")).exists())
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  /**
   * Apaga as fotos locais em `filesDir/photos` (ideia #139, central de
   * privacidade) e devolve quantas foram removidas. A nuvem não é tocada:
   * a limpeza é só do que vive neste aparelho, e apaga ficheiros dentro do
   * directório de fotos sem seguir links nem subdirectórios.
   */
  @ReactMethod
  fun clearPhotos(promise: Promise) {
    try {
      val dir = File(reactContext.filesDir, "photos")
      val files = dir.listFiles()?.filter { it.isFile } ?: emptyList()
      var removed = 0
      for (file in files) {
        if (file.delete()) removed++
      }
      promise.resolve(removed)
    } catch (e: Exception) {
      promise.reject("photo_clear_error", e.message)
    }
  }

  override fun initialize() {
    super.initialize()
    reactContext.addActivityEventListener(activityEventListener)
  }

  override fun invalidate() {
    reactContext.removeActivityEventListener(activityEventListener)
    pendingPromise = null
    super.invalidate()
  }

  companion object {
    private const val CAMERA_REQUEST = 4901
  }
}