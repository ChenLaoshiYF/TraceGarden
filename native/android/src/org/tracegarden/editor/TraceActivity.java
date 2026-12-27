package org.tracegarden.editor;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.content.pm.PackageManager;
import android.Manifest;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.SequenceInputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class TraceActivity extends Activity {
    private static final String HOST = "https://appassets.androidplatform.net";
    private static final String ENTRY = HOST + "/editor.html";
    private static final int OPEN = 1, SAVE = 2, BLOCK = 48 * 1024, MAX = 16 * 1024 * 1024;
    private static final String INPUT = "|tgarden|dxf|svg|step|stp|zip|gtp|gbp|json|fz|fzz|fzp|fzpz|fzb|fzbz|ino|ms10|ms11|ms12|ms13|ms14|ms15|ms16|ms17|ms18|ms19|kicad_pcb|kicad_sch|brd|sch|cir|sp|spice|net|asc|pdf|png|jpg|jpeg|webp|gbr|gtl|gbl|gko|gm1|gts|gbs|gto|gbo|drl|";
    private static final String OUTPUT = "|tgarden|dxf|svg|csv|json|zip|fz|fzz|fzpz|ino|png|cir|ms10|ms11|ms12|ms13|ms14|ms15|ms16|ms17|ms18|ms19|kicad_pcb|kicad_sch|net|brd|sch|sp|spice|asc|gbr|gtl|gbl|gko|gm1|gts|gbs|gto|gbo|drl|";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView editor;
    private WebMessagePort port;
    private int dialog, callId, cursor;
    private String saveName;
    private byte[] bytes;

    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        android.content.pm.PackageInfo runtime = WebView.getCurrentWebViewPackage();
        final String version = runtime == null || runtime.versionName == null ? "" : runtime.versionName;
        if (runtime == null || version.matches("([0-9]|[1-7][0-9]|8[0-2])\\..*")) {
            TextView error = new TextView(this);
            error.setText("请启用或更新 Android System WebView 后重新打开迹光。最低需要版本 83。");
            error.setGravity(android.view.Gravity.CENTER);
            setContentView(error);
            return;
        }
        final boolean legacy = version.matches("(8[3-9]|9[0-6])\\..*");
        editor = new WebView(this);
        editor.setBackgroundColor(0xff101c27);
        WebSettings cfg = editor.getSettings();
        cfg.setAllowContentAccess(false);
        cfg.setAllowFileAccess(false);
        cfg.setBlockNetworkLoads(true);
        cfg.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        cfg.setJavaScriptCanOpenWindowsAutomatically(false);
        cfg.setGeolocationEnabled(false);
        cfg.setDomStorageEnabled(true);
        cfg.setJavaScriptEnabled(true);
        cfg.setCacheMode(WebSettings.LOAD_NO_CACHE);
        editor.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return true;  // Never follow links or open other apps.
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if (req.isForMainFrame() && ENTRY.equals(req.getUrl().toString()) && "GET".equals(req.getMethod())) {
                    try {
                        InputStream html = getAssets().open("editor.html");
                        if (legacy) {
                            InputStream alternative = getAssets().open("legacy-head");
                            int prefix = alternative.available();
                            if (html.skip(prefix) != prefix) {
                                alternative.close(); html.close();
                                throw new IOException("Cannot open editor");
                            }
                            html = new SequenceInputStream(alternative,html);
                        }
                        return new WebResourceResponse("text/html","UTF-8",200,"OK",
                            Collections.singletonMap("Cache-Control","no-store"),html);
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",null,
                    new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (port != null || !ENTRY.equals(url) || !ENTRY.equals(view.getUrl())) return;
                WebMessagePort[] channel = view.createWebMessageChannel();
                port = channel[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort input, WebMessage message) {
                        if (input == port && ENTRY.equals(view.getUrl())) receive(message.getData());
                    }
                });
                view.postWebMessage(new WebMessage("tracegarden-native-v2",new WebMessagePort[]{channel[1]}),Uri.parse(HOST));
            }
        });
        setContentView(editor);
        editor.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest req) {
                String[] r=req.getResources();
                if (pendingCamera!=null || !ENTRY.equals(editor.getUrl()) ||
                    !HOST.equals(req.getOrigin().toString().replaceFirst("/$", "")) ||
                    r.length!=1 || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r[0])) {
                    req.deny(); return;
                }
                if (canFilm()) req.grant(r);
                else {
                    pendingCamera=req;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, 19);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest req) {
                if (req==pendingCamera) pendingCamera=null;
            }
        });
        editor.loadUrl(ENTRY);
    }

    private PermissionRequest pendingCamera;
    private TextToSpeech speech;
    private Voice offline;
    private int loadingSpeech=-1;
    private void cancelLoading() {
        if (loadingSpeech==-1) return;
        int pending=loadingSpeech;loadingSpeech=-1;
        if(speech!=null) speech.shutdown();
        speech=null;offline=null;
        reply(pending,"speech");
    }
    private boolean canFilm() {
        return checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED;
    }
    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] results) {
        super.onRequestPermissionsResult(code,perms,results);
        PermissionRequest req=pendingCamera;
        if (code!=19 || req==null) return;
        pendingCamera=null;
        if (canFilm() && editor!=null && ENTRY.equals(editor.getUrl())) req.grant(req.getResources());
        else req.deny();
    }
    private void speak(int id,String text) {
        if (text.length()>600) { reply(id,"speech"); return; }
        cancelLoading();
        if (text.isEmpty()) { if (speech!=null) speech.stop(); reply(id,"ok"); return; }
        if (speech==null) {
            loadingSpeech=id;
            editor.postDelayed(()->{if (loadingSpeech==id) cancelLoading();},6500);
            final WebView ui=editor;
            speech=new TextToSpeech(this,status->ui.post(()->{
                if (speech==null || loadingSpeech!=id) return;
                loadingSpeech=-1;
                if (status==TextToSpeech.SUCCESS && speech.getVoices()!=null)
                    for (Voice voice:speech.getVoices())
                        if (!voice.isNetworkConnectionRequired() && "zh".equals(voice.getLocale().getLanguage())) {
                            offline=voice;
                            if ("CN".equals(voice.getLocale().getCountry())) break;
                        }
                if (offline==null) { speech.shutdown(); speech=null; reply(id,"speech"); }
                else speak(id,text);
            }));
        } else {
            boolean ok=hasWindowFocus() && offline!=null && speech.setVoice(offline)==TextToSpeech.SUCCESS &&
                speech.speak(text,TextToSpeech.QUEUE_FLUSH,null,"part-"+id)==TextToSpeech.SUCCESS;
            reply(id,ok?"ok":"speech");
        }
    }
    @Override protected void onStop() {
        if (speech!=null) speech.stop();
        cancelLoading();
        super.onStop();
    }
    private static boolean allowed(String name, String types) {
        if (name == null || name.length() > 255 || !name.equals(name.trim())) return false;
        int dot = name.lastIndexOf('.');
        if (dot <= 0 || name.matches("(?s).*[\\\\/:*?\"<>|\\p{Cntrl}].*")) return false;
        return types.contains("|"+name.substring(dot+1).toLowerCase(Locale.ROOT)+"|");
    }
    private void clear() { bytes = null; saveName = null; cursor = 0; }
    private void reply(int id, String status, JSONObject result) {
        if (port == null) return;
        try {
            result.put("id",id).put("status",status);
            port.postMessage(new WebMessage(result.toString()));
        } catch (JSONException | IllegalStateException ignored) { }
    }
    private void reply(int id, String status) { reply(id,status,new JSONObject()); }
    private void pick(int id, int mode) {
        Intent intent = new Intent(mode == OPEN ? Intent.ACTION_OPEN_DOCUMENT : Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mode == OPEN ? "*/*" : "application/octet-stream");
        intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
        if (mode == SAVE) intent.putExtra(Intent.EXTRA_TITLE,saveName);
        dialog = mode;
        callId = id;
        try {
            startActivityForResult(intent,mode);
        } catch (RuntimeException e) {
            dialog = 0;
            clear();
            reply(id,mode == OPEN ? "read" : "write");
        }
    }
    private void receive(String payload) {
        int id = -1;
        try {
            if (payload == null || payload.length() > 70000) return;
            JSONObject msg = new JSONObject(payload);
            id = msg.getInt("id");
            if ("stopSpeech".equals(msg.optString("op"))) {cancelLoading();if (speech!=null) speech.stop();return;}
            if (dialog != 0) { reply(id,"busy"); return; }
            switch (msg.getString("op")) {
                case "speak": speak(id,msg.getString("text")); return;
                case "website": {
                    String address;
                    switch(msg.optString("key")) {
                        case "site": address="https://chenlaoshiyf.github.io/TraceGarden/";break;
                        case "update": address="https://chenlaoshiyf.github.io/TraceGarden/#download";break;
                        case "repo": address="https://github.com/ChenLaoshiYF/TraceGarden";break;
                        case "platformio": address="https://docs.platformio.org/en/latest/core/installation/index.html";break;
                        default: reply(id,"format");return;
                    }
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(address)).addCategory(Intent.CATEGORY_BROWSABLE));
                        reply(id,"ok");
                    } catch(android.content.ActivityNotFoundException e) { reply(id,"browser"); }
                    return;
                }
                case "open": clear(); pick(id,OPEN); return;
                case "start":
                    clear();
                    int size = msg.getInt("size");
                    String name = msg.getString("name");
                    if (size < 0 || size > MAX) { reply(id,"size"); return; }
                    if (!allowed(name,OUTPUT)) { reply(id,"format"); return; }
                    bytes = new byte[size];
                    saveName = name;
                    break;
                case "read":
                    if (bytes == null || saveName != null || msg.getInt("offset") != cursor) throw new IOException();
                    int part = Math.min(BLOCK,bytes.length-cursor);
                    String data = Base64.encodeToString(bytes,cursor,part,Base64.NO_WRAP);
                    cursor += part;
                    reply(id,"ok",new JSONObject().put("data",data)); return;
                case "write":
                    if (bytes == null || saveName == null || msg.getInt("offset") != cursor) throw new IOException();
                    byte[] block = Base64.decode(msg.getString("data"),Base64.NO_WRAP);
                    if (block.length != Math.min(BLOCK,bytes.length-cursor)) throw new IOException();
                    System.arraycopy(block,0,bytes,cursor,block.length);
                    cursor += block.length;
                    break;
                case "save":
                    if (saveName == null || bytes == null || cursor != bytes.length) throw new IOException();
                    pick(id,SAVE); return;
                case "clear": clear(); break;
                default: throw new IOException();
            }
            reply(id,"ok");
        } catch (JSONException | IOException | IllegalArgumentException e) {
            clear();
            reply(id,"transfer");
        }
    }
    @Override protected void onActivityResult(int mode, int result, Intent intent) {
        super.onActivityResult(mode,result,intent);
        if (dialog == 0 || dialog != mode) return;
        final int id = callId;
        final Uri uri = intent == null ? null : intent.getData();
        if (result != RESULT_OK || uri == null || !"content".equalsIgnoreCase(uri.getScheme())) {
            dialog = 0;
            clear();
            reply(id,"cancel");
            return;
        }
        final byte[] out = bytes;
        worker.execute(() -> {
            try {
                if (mode == SAVE) {
                    try (OutputStream stream = getContentResolver().openOutputStream(uri,"wt")) {
                        if (stream == null || out == null) throw new IOException();
                        stream.write(out);
                        stream.flush();
                    }
                    finishTransfer(id,"ok",null,null);
                } else {
                    String title = null;
                    try (Cursor c = getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE},null,null,null)) {
                        if (c != null && c.moveToFirst()) {
                            title = c.getString(0);
                            if (!c.isNull(1) && c.getLong(1)>MAX) {finishTransfer(id,"size",null,null);return;}
                        }
                    }
                    if (!allowed(title,INPUT)) {finishTransfer(id,"format",null,null);return;}
                    ByteArrayOutputStream data = new ByteArrayOutputStream();
                    try (InputStream stream = getContentResolver().openInputStream(uri)) {
                        if (stream == null) throw new IOException();
                        byte[] scratch = new byte[32768];
                        int n;
                        while ((n = stream.read(scratch)) != -1) {
                            if (data.size()+n>MAX) {finishTransfer(id,"size",null,null);return;}
                            data.write(scratch,0,n);
                        }
                    }
                    finishTransfer(id,"ok",title,data.toByteArray());
                }
            } catch (IOException | RuntimeException e) {
                finishTransfer(id,mode == SAVE ? "write" : "read",null,null);
            }
        });
    }
    private void finishTransfer(int id, String status, String title, byte[] data) {
        runOnUiThread(() -> {
            if (port == null) return;
            dialog = 0;
            clear();
            if (data == null) { reply(id,status); return; }
            bytes = data;
            try { reply(id,status,new JSONObject().put("name",title).put("size",data.length)); }
            catch (JSONException e) { clear(); reply(id,"read"); }
        });
    }
    @Override public void onBackPressed() {
        if (editor == null) { finish(); return; }
        editor.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(d){d.close();return true;}"+
            "const p=document.getElementById('popup');if(p&&!p.hidden){p.hidden=true;return true;}"+
            "const c=document.body.classList;if(c.contains('inspect')||c.contains('parts')){c.remove('inspect','parts');return true;}"+
            "if(typeof routeStart==='string'&&routeStart){document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return true;}return false;})()",
            handled -> { if (!"true".equals(handled)) moveTaskToBack(true); });
    }
    @Override protected void onDestroy() {
        if (port != null) { port.close(); port = null; }
        if (speech!=null) { speech.shutdown(); speech=null; }
        worker.shutdownNow();
        clear();
        if (editor != null) {
            editor.stopLoading();
            editor.destroy();
            editor = null;
        }
        super.onDestroy();
    }
}
