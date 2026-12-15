package com.reussiteoffline.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;

/**
 * v67.0 — Coque Android officielle de Nova Éducation, **autonome hors ligne**.
 *
 * L’APK embarque la totalité du site dans `assets/www` et le sert depuis un
 * petit serveur HTTP local (`http://127.0.0.1:<port>`). L’application s’ouvre
 * donc **sans aucune connexion Internet**, dès le premier lancement : cours,
 * fiches, QCM et exercices sont déjà dans le téléphone ; la connexion se fait
 * avec un vrai compte, vérifié localement hors réseau.
 * Aucun traqueur, aucune publicité, aucune permission imposée.
 */
public class MainActivity extends Activity {

    private static final String REMOTE_URL = "https://reussite-offline.vercel.app/";
    private static final String HOST = "reussite-offline.vercel.app";
    private static final String LOCAL_HOST = "127.0.0.1";
    /** v80.17 — préférences locales : le port du serveur d’assets y est mémorisé. */
    private static final String PREFS_NAME = "reussite_offline_prefs";
    private static final String PREF_ASSET_PORT = "asset_server_port";
    private static final String LOCAL_ASSETS_ROOT = "www";
    private static final int REQ_NOTIFICATIONS = 1001;
    private static final int REQ_MICROPHONE = 1002;
    private static final String JS_BRIDGE = "ReussiteNative";
    /**
     * v76.5 — pont de **lecture par l’IA** : la synthèse vocale du téléphone lit
     * le cours et les exercices, en local (aucun texte envoyé sur le réseau).
     */
    private static final String JS_TTS_BRIDGE = "ReussiteTts";

    private FrameLayout root;
    private LocalAssetServer assetServer;
    private String localUrl;
    private WebView webView;
    private ProgressBar progress;
    private View offlineView;
    private PermissionRequest pendingMicrophoneRequest;
    /** v67.0 — lien profond Google reçu avant que le WebView ne soit prêt. */
    private String pendingAuthCallback;
    private boolean pageReady;
    /** v76.5 — moteur vocal Android (TextToSpeech), initialisé à la demande. */
    private TextToSpeech tts;
    private volatile boolean ttsReady;
    private volatile String ttsStatus = "initializing";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);

        webView = new WebView(this);
        configureWebView(webView);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        progress = new ProgressBar(this);
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(96, 96);
        progressParams.gravity = Gravity.CENTER;
        root.addView(progress, progressParams);

        offlineView = buildOfflineView();
        offlineView.setVisibility(View.GONE);
        root.addView(offlineView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
        startReminderSchedule();

        // v54.0 — ouverture immédiate sur la copie embarquée, sans réseau.
        localUrl = startLocalServer();
        if (localUrl != null) {
            webView.loadUrl(localUrl);
        } else if (isOnline()) {
            webView.loadUrl(REMOTE_URL);
        } else {
            showOffline();
        }

        askNotificationPermission();
        initTextToSpeech();

        // v67.0 — l’application a pu être relancée par le retour Google
        // (processus tué pendant la connexion dans le navigateur).
        dispatchAuthCallback(getIntent());
    }

    /**
     * v80.17 — Démarre le serveur local d’assets et renvoie l’URL de l’application.
     *
     * Le port est **mémorisé** : l’origine `http://127.0.0.1:<port>` reste la même
     * à chaque lancement. C’est ce qui conserve la session Cloud (localStorage) et
     * la progression hors ligne (IndexedDB) — sans quoi l’écran des comptes
     * répondait « session absente » à chaque ouverture de l’application.
     */
    private String startLocalServer() {
        try {
            int remembered = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getInt(PREF_ASSET_PORT, 0);
            assetServer = new LocalAssetServer(getApplicationContext(), LOCAL_ASSETS_ROOT, remembered);
            int port = assetServer.start();
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                    .edit()
                    .putInt(PREF_ASSET_PORT, port)
                    .apply();
            return "http://" + LOCAL_HOST + ":" + port + "/index.html?source=apk&v=67";
        } catch (Exception e) {
            assetServer = null;
            return null;
        }
    }

    /**
     * v67.0 — retour de la connexion Google : le navigateur rouvre
     * `reussiteoffline://auth-callback?code=…` et on transmet le lien au WebView,
     * qui échange le code puis ouvre la session.
     */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        dispatchAuthCallback(intent);
    }

    /* ——— v68.0 — micro : état réel et demande robuste ————————————— */

    private static final String PREFS_MIC = "reussite-offline-prefs";
    private static final String KEY_MIC_ASKED = "microphone-asked";

    private boolean microphoneGranted() {
        if (Build.VERSION.SDK_INT < 23) return true;
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean microphoneAskedBefore() {
        return getSharedPreferences(PREFS_MIC, MODE_PRIVATE).getBoolean(KEY_MIC_ASKED, false);
    }

    private boolean microphoneCanPrompt() {
        if (Build.VERSION.SDK_INT < 23) return false;
        try {
            return shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO);
        } catch (Exception e) {
            return false;
        }
    }

    private String readMicrophoneStatus() {
        if (microphoneGranted()) return "granted";
        if (microphoneAskedBefore() && !microphoneCanPrompt()) return "denied";
        return "prompt";
    }

    private void askMicrophonePermission() {
        if (microphoneGranted()) return;
        if (microphoneAskedBefore() && !microphoneCanPrompt()) {
            // Refus définitif : Android n’affichera plus la fenêtre.
            Toast.makeText(this, R.string.micro_settings_hint, Toast.LENGTH_LONG).show();
            return;
        }
        getSharedPreferences(PREFS_MIC, MODE_PRIVATE).edit().putBoolean(KEY_MIC_ASKED, true).apply();
        if (Build.VERSION.SDK_INT >= 23) {
            try {
                requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, REQ_MICROPHONE);
            } catch (Exception ignored) {
                // Aucune fenêtre possible : l’interface proposera les réglages.
            }
        }
    }

    private void dispatchAuthCallback(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if (!"reussiteoffline".equals(data.getScheme()) || !"auth-callback".equals(data.getHost())) return;
        deliverAuthCallback(data.toString());
    }

    /** Transmet le lien de retour au WebView (ou le garde pour la fin du chargement). */
    private void deliverAuthCallback(final String url) {
        pendingAuthCallback = url;
        if (webView == null || !pageReady) return;
        pendingAuthCallback = null;
        final String script =
                "window.__reussiteHandleAuthCallback && window.__reussiteHandleAuthCallback("
                        + JSONObject.quote(url) + ");";
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                webView.evaluateJavascript(script, null);
            }
        });
    }

    @Override
    protected void onDestroy() {
        stopTextToSpeech();
        if (tts != null) {
            try {
                tts.shutdown();
            } catch (Exception ignored) {
                // Moteur déjà libéré par le système.
            }
            tts = null;
            ttsReady = false;
        }
        if (assetServer != null) {
            assetServer.stop();
            assetServer = null;
        }
        super.onDestroy();
    }

    private void configureWebView(WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        // v56.0 — pont natif : le stockage de l’APK est déjà protégé par le
        // bac à sable de l’application, l’écran « Autorisations » ne doit plus
        // annoncer « stockage indisponible » ni échouer à chaque tentative.
        view.addJavascriptInterface(new NativeStorageBridge(), JS_BRIDGE);
        // v76.5 — lecture par l’IA : voix du téléphone, disponible hors ligne.
        view.addJavascriptInterface(new NativeTtsBridge(), JS_TTS_BRIDGE);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " ReussiteOffline/70.0");

        view.setBackgroundColor(Color.WHITE);
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String host = uri.getHost();
                String scheme = uri.getScheme();
                if (LOCAL_HOST.equals(host) || HOST.equals(host)) {
                    return false;
                }
                if ("file".equals(scheme)) return false;
                if ("reussiteoffline".equals(scheme)) {
                    // Retour Google attrapé dans le WebView : on le traite nous-mêmes.
                    deliverAuthCallback(uri.toString());
                    return true;
                }
                openExternally(uri);
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                progress.setVisibility(View.GONE);
                offlineView.setVisibility(View.GONE);
                pageReady = true;
                if (pendingAuthCallback != null) {
                    deliverAuthCallback(pendingAuthCallback);
                }
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                progress.setVisibility(View.GONE);
                // La copie locale ne doit jamais échouer ; si elle manque, on tente
                // le site (si Internet est disponible), sinon on explique la situation.
                if (localUrl != null && isOnline() && !localUrl.equals(v.getUrl())) {
                    v.loadUrl(REMOTE_URL);
                    return;
                }
                if (localUrl != null && REMOTE_URL.equals(v.getUrl())) {
                    v.loadUrl(localUrl);
                    return;
                }
                showOffline();
            }
        });

        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        boolean wantsAudio = false;
                        for (String resource : request.getResources()) {
                            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                                wantsAudio = true;
                            }
                        }
                        if (!wantsAudio) {
                            request.deny();
                            return;
                        }
                        if (microphoneGranted()) {
                            try {
                                request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                            } catch (Exception ignored) {
                                // Requête déjà annulée par le WebView : l’interface réessaiera.
                            }
                            return;
                        }
                        if (microphoneAskedBefore() && !microphoneCanPrompt()) {
                            // Refus définitif : on refuse proprement, l’interface
                            // propose d’ouvrir les réglages Android.
                            try {
                                request.deny();
                            } catch (Exception ignored) {
                                /* requête déjà close */
                            }
                            Toast.makeText(MainActivity.this, R.string.micro_settings_hint, Toast.LENGTH_LONG).show();
                            return;
                        }
                        pendingMicrophoneRequest = request;
                        askMicrophonePermission();
                    }
                });
            }
        });
    }

    /**
     * v56.0 — Pont JavaScript du stockage.
     *
     * Le WebView écrit dans le répertoire privé de l’application : Android ne
     * l’efface pas pour récupérer de l’espace (contrairement au quota d’un
     * navigateur). Les méthodes répondent donc « protégé » et la fenêtre
     * d’autorisations l’affiche correctement.
     */
    /* ——— v76.5 — lecture par l’IA (TextToSpeech, 100 % local) ——————— */

    private void initTextToSpeech() {
        if (tts != null) return;
        try {
            tts = new TextToSpeech(getApplicationContext(), new TextToSpeech.OnInitListener() {
                @Override
                public void onInit(int status) {
                    if (status != TextToSpeech.SUCCESS || tts == null) {
                        ttsStatus = "missing";
                        ttsReady = false;
                        return;
                    }
                    int result = tts.setLanguage(Locale.FRENCH);
                    if (result == TextToSpeech.LANG_MISSING_DATA
                            || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                        ttsStatus = "missing-language";
                        ttsReady = false;
                        return;
                    }
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {
                            emitTtsEvent("start", utteranceId);
                        }

                        @Override
                        public void onDone(String utteranceId) {
                            emitTtsEvent("done", utteranceId);
                        }

                        @Override
                        public void onError(String utteranceId) {
                            emitTtsEvent("error", utteranceId);
                        }

                        @Override
                        public void onError(String utteranceId, int errorCode) {
                            emitTtsEvent("error", utteranceId);
                        }
                    });
                    ttsReady = true;
                    ttsStatus = "ready";
                }
            });
        } catch (Exception e) {
            ttsStatus = "missing";
            ttsReady = false;
        }
    }

    private void stopTextToSpeech() {
        try {
            if (tts != null) tts.stop();
        } catch (Exception ignored) {
            // Rien à arrêter.
        }
    }

    /** Renvoie un évènement de lecture au WebView, sans jamais interpréter de HTML. */
    private void emitTtsEvent(final String event, final String utteranceId) {
        if (webView == null) return;
        final String script = "window.__reussiteTtsEvent && window.__reussiteTtsEvent("
                + "{\"event\":" + JSONObject.quote(event)
                + ",\"id\":" + JSONObject.quote(utteranceId == null ? "" : utteranceId) + "});";
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    webView.evaluateJavascript(script, null);
                } catch (Exception ignored) {
                    // Page fermée : la lecture est de toute façon arrêtée.
                }
            }
        });
    }

    /**
     * Pont exposé au WebView sous le nom `ReussiteTts`. L’autorisation est
     * demandée **dans l’application** avant tout appel : ce pont ne lit que le
     * texte du cours, sans accès aux fichiers, au réseau ni aux comptes.
     */
    public class NativeTtsBridge {
        @JavascriptInterface
        public String ttsStatus() {
            return ttsStatus;
        }

        @JavascriptInterface
        public boolean isSpeaking() {
            try {
                return tts != null && tts.isSpeaking();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean speak(String text, float rate, String utteranceId) {
            if (text == null) return false;
            String clean = text.trim();
            if (clean.isEmpty() || clean.length() > 3800) return false;
            if (utteranceId == null || utteranceId.length() > 64) return false;
            initTextToSpeech();
            if (tts == null || !ttsReady) return false;
            try {
                float safeRate = Math.min(1.8f, Math.max(0.5f, rate));
                tts.setSpeechRate(safeRate);
                int result = tts.speak(clean, TextToSpeech.QUEUE_FLUSH, null, utteranceId);
                return result == TextToSpeech.SUCCESS;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void stopSpeaking() {
            stopTextToSpeech();
        }
    }

    public class NativeStorageBridge {
        @JavascriptInterface
        public boolean storagePersisted() {
            return true;
        }

        @JavascriptInterface
        public boolean requestStoragePermission() {
            return true;
        }

        @JavascriptInterface
        public String storageKind() {
            return "app-sandbox";
        }

        /* ——— v68.0 — autorisation du micro (état réel Android) ————————— */

        /**
         * État réel de l’autorisation micro, sans déclencher de fenêtre :
         * `granted`, `prompt` (Android peut encore demander) ou `denied`
         * (refus définitif : il faut passer par les réglages du téléphone).
         */
        @JavascriptInterface
        public String microphoneStatus() {
            return readMicrophoneStatus();
        }

        /** Vrai quand Android ne proposera plus la fenêtre de demande. */
        @JavascriptInterface
        public boolean microphoneBlocked() {
            return "denied".equals(readMicrophoneStatus());
        }

        /**
         * Demande l’autorisation micro. Renvoie l’état immédiat ; l’interface
         * interroge ensuite `microphoneStatus()` (la fenêtre Android est
         * asynchrone).
         */
        @JavascriptInterface
        public String requestMicrophone() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    askMicrophonePermission();
                }
            });
            return readMicrophoneStatus();
        }

        /** Ouvre la fiche de l’application dans les réglages Android. */
        @JavascriptInterface
        public boolean openAppSettings() {
            try {
                Intent intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", getPackageName(), null));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /* ——— v67.0 — connexion Google (navigateur système) ————————————— */

        /** Permet à l’interface de savoir qu’elle tourne dans l’APK. */
        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        /**
         * Ouvre la page de connexion Google dans le **navigateur du téléphone** :
         * Google refuse les WebView intégrés, et le retour se fait par le lien
         * profond `reussiteoffline://auth-callback`. Seules les adresses de
         * confiance sont acceptées (Supabase et Google).
         */
        @JavascriptInterface
        public boolean openAuthUrl(String url) {
            if (url == null || url.length() < 12 || url.length() > 4096) return false;
            Uri uri;
            try {
                uri = Uri.parse(url);
            } catch (Exception e) {
                return false;
            }
            if (!"https".equals(uri.getScheme())) return false;
            String host = uri.getHost();
            if (host == null) return false;
            String lower = host.toLowerCase(Locale.US);
            boolean trusted = lower.endsWith(".supabase.co")
                    || "supabase.co".equals(lower)
                    || "accounts.google.com".equals(lower)
                    || HOST.equals(lower)
                    || lower.endsWith(".vercel.app");
            if (!trusted) return false;
            openExternally(uri);
            return true;
        }

        /* ——— v66.0 — mise à jour intégrée des données ————————————————— */

        /** Version installée (« 66.0 »), affichée dans la fenêtre de mise à jour. */
        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        /** Numéro de version (66), comparé au manifeste publié. */
        @JavascriptInterface
        public int appVersionCode() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
            } catch (Exception e) {
                return 0;
            }
        }

        /**
         * Télécharge le nouvel APK avec le gestionnaire du système : la barre de
         * notifications suit la progression et Android propose « Installer » dès
         * la fin. Même paquet, même signature : comptes et progression sont
         * conservés.
         */
        @JavascriptInterface
        public boolean downloadApkUpdate(String url) {
            final Uri uri = safeUpdateUri(url);
            if (uri == null) return false;
            try {
                DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (manager == null) return false;
                String fileName = "reussite-offline-" + appVersionCode() + "-maj.apk";
                DownloadManager.Request request = new DownloadManager.Request(uri);
                request.setTitle("Nova Éducation — mise à jour");
                request.setDescription("Téléchargement de la nouvelle version de l’application");
                request.setMimeType("application/vnd.android.package-archive");
                request.setAllowedOverMetered(true);
                request.setAllowedOverRoaming(false);
                request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                manager.enqueue(request);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        Toast.makeText(
                                MainActivity.this,
                                "Mise à jour en téléchargement : ouvre la notification pour installer.",
                                Toast.LENGTH_LONG).show();
                    }
                });
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** Secours : ouvre la page de téléchargement dans le navigateur du téléphone. */
        @JavascriptInterface
        public boolean openUpdate(String url) {
            final Uri uri = safeUpdateUri(url);
            if (uri == null) return false;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openExternally(uri);
                }
            });
            return true;
        }
    }

    /**
     * Seules les adresses de publication connues sont acceptées : une page
     * piégée ne peut pas faire installer un fichier arbitraire.
     */
    private Uri safeUpdateUri(String url) {
        try {
            Uri uri = Uri.parse(url);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (!"https".equals(scheme) || host == null) return null;
            boolean allowed = HOST.equals(host)
                    || "cdn.jsdelivr.net".equals(host)
                    || host.endsWith(".vercel.app");
            if (!allowed) return null;
            if (!uri.getPath().endsWith(".apk")) return null;
            return uri;
        } catch (Exception e) {
            return null;
        }
    }

    private View buildOfflineView() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.WHITE);
        layout.setPadding(48, 48, 48, 48);

        TextView title = new TextView(this);
        title.setText(R.string.offline_title);
        title.setTextSize(22);
        title.setTextColor(Color.parseColor("#0F172A"));
        title.setGravity(Gravity.CENTER);
        layout.addView(title);

        TextView body = new TextView(this);
        body.setText(R.string.offline_body);
        body.setTextSize(14);
        body.setTextColor(Color.parseColor("#475569"));
        body.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams bodyParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bodyParams.topMargin = 16;
        layout.addView(body, bodyParams);

        Button retry = new Button(this);
        retry.setText(R.string.offline_retry);
        retry.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                offlineView.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
                progress.setVisibility(View.VISIBLE);
                if (localUrl != null) {
                    webView.loadUrl(localUrl);
                } else if (isOnline()) {
                    webView.loadUrl(REMOTE_URL);
                } else {
                    showOffline();
                }
            }
        });
        LinearLayout.LayoutParams retryParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        retryParams.topMargin = 24;
        retryParams.gravity = Gravity.CENTER;
        layout.addView(retry, retryParams);

        return layout;
    }

    private void showOffline() {
        if (offlineView != null) {
            offlineView.setVisibility(View.VISIBLE);
            webView.setVisibility(View.GONE);
        }
    }

    private boolean isOnline() {
        try {
            ConnectivityManager manager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (manager == null) return true;
            NetworkInfo info = manager.getActiveNetworkInfo();
            return info != null && info.isConnected();
        } catch (Exception e) {
            return true;
        }
    }

    private void openExternally(Uri uri) {
        if (uri == null) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Exception ignored) {
            // Aucun navigateur disponible : on reste dans l’application.
        }
    }

    /** Duolingo-like : demande douce de la permission de notification (Android 13+). */
    private void askNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        new AlertDialog.Builder(this)
                .setTitle(R.string.perm_title)
                .setMessage(R.string.perm_body)
                .setPositiveButton(R.string.perm_allow, new android.content.DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(android.content.DialogInterface dialog, int which) {
                        requestPermissions(
                                new String[] { Manifest.permission.POST_NOTIFICATIONS }, REQ_NOTIFICATIONS);
                    }
                })
                .setNegativeButton(R.string.perm_later, null)
                .show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_MICROPHONE) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (pendingMicrophoneRequest != null) {
                try {
                    if (granted) {
                        pendingMicrophoneRequest.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                    } else {
                        pendingMicrophoneRequest.deny();
                    }
                } catch (Exception ignored) {
                    // La requête WebView a expiré pendant la fenêtre Android :
                    // l’interface relance getUserMedia et sera servie directement.
                }
                pendingMicrophoneRequest = null;
            }
            if (!granted) {
                Toast.makeText(this, R.string.micro_denied_hint, Toast.LENGTH_LONG).show();
            }
            webView.evaluateJavascript(
                    "(function(){var b=window.__reussiteMicroResult;if(typeof b==='function'){b("
                            + JSONObject.quote(granted ? "granted" : readMicrophoneStatus()) + ");}})();",
                    null);
        }
    }

    /** Rappel quotidien à 19 h, comme la série Duolingo. */
    private void startReminderSchedule() {
        try {
            AlarmManager manager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (manager == null) return;
            Intent intent = new Intent(this, ReminderReceiver.class);
            int flags = Build.VERSION.SDK_INT >= 23
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pending = PendingIntent.getBroadcast(this, 54, intent, flags);
            Calendar calendar = Calendar.getInstance();
            calendar.set(Calendar.HOUR_OF_DAY, 19);
            calendar.set(Calendar.MINUTE, 0);
            calendar.set(Calendar.SECOND, 0);
            if (calendar.getTimeInMillis() < System.currentTimeMillis()) {
                calendar.add(Calendar.DAY_OF_YEAR, 1);
            }
            manager.setInexactRepeating(AlarmManager.RTC_WAKEUP, calendar.getTimeInMillis(),
                    AlarmManager.INTERVAL_DAY, pending);
        } catch (Exception ignored) {
            // Les rappels système restent un bonus : l’application fonctionne sans.
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onPause() {
        // La lecture s’arrête quand l’application passe en arrière-plan.
        // v76.6 — on prévient la page pour qu’elle garde la place exacte : la
        // reprise se fera sur la même phrase, jamais en la sautant.
        stopTextToSpeech();
        emitTtsEvent("stopped", "");
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (offlineView != null && offlineView.getVisibility() == View.VISIBLE) {
            // Réessai silencieux de la copie locale, sans exiger Internet.
            if (localUrl != null) {
                offlineView.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
                webView.loadUrl(localUrl);
            } else if (isOnline()) {
                offlineView.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
                webView.loadUrl(REMOTE_URL);
            }
        }
    }
}
