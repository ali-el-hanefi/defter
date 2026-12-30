package io.github.alielhanefi.defter;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import com.google.android.gms.auth.api.identity.*;
import com.google.android.gms.common.api.Scope;
import java.io.*;
import java.util.*;
import org.json.*;

/** Defter'in Android kabuğu: site WebView içinde açılır, Google izni telefonun kendi hesabından alınır. */
public class MainActivity extends Activity {
  static final String HOST = "ali-el-hanefi.github.io", HOME = "https://" + HOST + "/defter/";
  static final int LOGIN = 1, PICK = 2;
  WebView web;
  ValueCallback<Uri[]> pick;
  String loginId, lastToken;
  final Map<String, Uri> shared = Collections.synchronizedMap(new LinkedHashMap<>());
  final Map<String, Save> saves = Collections.synchronizedMap(new HashMap<>());

  static class Save { OutputStream out; Uri uri; String name; }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.zemin));
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMediaPlaybackRequiresUserGesture(false);
    web.addJavascriptInterface(new Bridge(), "DefterAndroid");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (home(r.getUrl())) return false;
        if (r.isForMainFrame()) external(r.getUrl());
        return true;
      }
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!home(u) || !u.getPath().startsWith("/defter/__yerel/")) return null;
        Uri f = shared.get(u.getLastPathSegment());
        try {
          if (f != null) return new WebResourceResponse(getContentResolver().getType(f), null, getContentResolver().openInputStream(f));
        } catch (Exception ignored) { }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Yok", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
      }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (pick != null) pick.onReceiveValue(null);
        pick = cb;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        List<String> types = new ArrayList<>();
        for (String t : p.getAcceptTypes()) if (t.contains("/")) types.add(t);
        if (!types.isEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { pick = null; return false; }
        return true;
      }
    });
    if (Build.VERSION.SDK_INT <= 28 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE }, 3);
    web.loadUrl(b == null ? address(getIntent()) : HOME);
  }

  static boolean home(Uri u) { return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/defter/"); }

  void external(Uri u) {
    String s = u.getScheme();
    if (!"http".equals(s) && !"https".equals(s) && !"mailto".equals(s)) return;
    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
  }

  /** "Paylaş → Defter" ile gelen metin ve dosyalar */
  String address(Intent i) {
    if (i == null || i.getAction() == null || !i.getAction().startsWith(Intent.ACTION_SEND)) return HOME;
    Uri.Builder q = Uri.parse(HOME).buildUpon();
    if (i.getStringExtra(Intent.EXTRA_SUBJECT) != null) q.appendQueryParameter("title", i.getStringExtra(Intent.EXTRA_SUBJECT));
    List<Uri> files = new ArrayList<>();
    if (Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) { List<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (l != null) files.addAll(l); }
    else { Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) files.add(u); }
    JSONArray list = new JSONArray();
    for (Uri u : files) {
      if (!"content".equals(u.getScheme()) || (getPackageName() + ".").startsWith(u.getAuthority() + ".")) continue;
      String id = String.valueOf(System.nanoTime()), name = "dosya";
      try (Cursor c = getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0); } catch (Exception ignored) { }
      shared.put(id, u);
      try { list.put(new JSONObject().put("id", id).put("name", name).put("type", String.valueOf(getContentResolver().getType(u)))); } catch (JSONException ignored) { }
    }
    if (list.length() > 0) q.appendQueryParameter("dosyalar", list.toString());
    else if (i.getStringExtra(Intent.EXTRA_TEXT) != null) q.appendQueryParameter("text", i.getStringExtra(Intent.EXTRA_TEXT));
    return q.build().toString();
  }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); String a = address(i); if (!a.equals(HOME)) web.loadUrl(a); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }
  @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

  void answer(String id, String token, String error) {
    if (token != null) lastToken = token;
    runOnUiThread(() -> web.evaluateJavascript("Native.done(" + JSONObject.quote(id) + "," + JSONObject.quote(token == null ? "" : token) + "," + JSONObject.quote(error == null ? "" : error) + ")", null));
  }

  void authorize(String id, boolean interactive) {
    AuthorizationRequest r = AuthorizationRequest.builder().setRequestedScopes(Collections.singletonList(new Scope("https://www.googleapis.com/auth/drive.appdata"))).build();
    Identity.getAuthorizationClient(this).authorize(r)
      .addOnSuccessListener(x -> {
        if (!x.hasResolution()) { answer(id, x.getAccessToken(), "Drive izni verilmedi"); return; }
        PendingIntent p = x.getPendingIntent();
        if (!interactive || p == null) { answer(id, null, "giris"); return; }
        loginId = id;
        try { startIntentSenderForResult(p.getIntentSender(), LOGIN, null, 0, 0, 0); } catch (IntentSender.SendIntentException e) { answer(id, null, e.getMessage()); }
      })
      .addOnFailureListener(e -> answer(id, null, e.getMessage()));
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    super.onActivityResult(code, result, data);
    if (code == LOGIN && loginId != null) {
      String id = loginId;
      loginId = null;
      try { answer(id, Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data).getAccessToken(), "Drive izni verilmedi"); }
      catch (Exception e) { answer(id, null, "Giriş tamamlanmadı: " + e.getMessage()); }
    } else if (code == PICK && pick != null) {
      Uri[] out = null;
      if (result == RESULT_OK && data != null) {
        ClipData c = data.getClipData();
        if (c != null) { out = new Uri[c.getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = c.getItemAt(i).getUri(); }
        else if (data.getData() != null) out = new Uri[] { data.getData() };
      }
      pick.onReceiveValue(out);
      pick = null;
    }
  }

  class Bridge {
    @JavascriptInterface public void token(String id, boolean interactive) { runOnUiThread(() -> authorize(id, interactive)); }
    // yalnız bu cihazdaki jeton önbelleği silinir; izin Google hesabından kaldırılabilir
    @JavascriptInterface public void logout() {
      String t = lastToken;
      lastToken = null;
      if (t != null) new Thread(() -> { try { com.google.android.gms.auth.GoogleAuthUtil.clearToken(MainActivity.this, t); } catch (Exception ignored) { } }).start();
    }
    @JavascriptInterface public void open(String url) { runOnUiThread(() -> external(Uri.parse(url))); }
    @JavascriptInterface public void copy(String text) { runOnUiThread(() -> ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Defter", text))); }
    @JavascriptInterface public void share(String text) { runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))); }
    @JavascriptInterface public String saveStart(String name, String mime) {
      Save s = new Save();
      s.name = name.replaceAll("[\\\\/:*?\"<>|]", " ");
      try {
        if (Build.VERSION.SDK_INT >= 29) {
          ContentValues v = new ContentValues();
          v.put(MediaStore.Downloads.DISPLAY_NAME, s.name);
          v.put(MediaStore.Downloads.MIME_TYPE, mime);
          v.put(MediaStore.Downloads.IS_PENDING, 1);
          s.uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
          s.out = getContentResolver().openOutputStream(s.uri);
        } else s.out = new FileOutputStream(new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), s.name));
      } catch (Exception e) { toast("Kaydedilemedi: " + e.getMessage()); return ""; }
      String id = UUID.randomUUID().toString();
      saves.put(id, s);
      return id;
    }
    @JavascriptInterface public void saveChunk(String id, String data) {
      Save s = saves.get(id);
      try { if (s != null) s.out.write(Base64.decode(data, Base64.DEFAULT)); } catch (IOException e) { saves.remove(id); toast("Kaydedilemedi: " + e.getMessage()); }
    }
    @JavascriptInterface public void saveEnd(String id) {
      Save s = saves.remove(id);
      if (s == null) return;
      try {
        s.out.close();
        if (s.uri != null) { ContentValues v = new ContentValues(); v.put(MediaStore.Downloads.IS_PENDING, 0); getContentResolver().update(s.uri, v, null, null); }
        toast("İndirilenler'e kaydedildi: " + s.name);
      } catch (IOException e) { toast("Kaydedilemedi: " + e.getMessage()); }
    }
    void toast(String t) { runOnUiThread(() -> Toast.makeText(MainActivity.this, t, Toast.LENGTH_LONG).show()); }
  }
}
