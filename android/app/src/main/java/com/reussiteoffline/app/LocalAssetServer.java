package com.reussiteoffline.app;

import android.content.Context;
import android.content.res.AssetManager;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * v54.0 — Petit serveur HTTP local qui sert la copie hors ligne de l’application
 * embarquée dans l’APK (`assets/www`).
 *
 * Pourquoi un serveur local plutôt que `file://` ? Un origine `http://127.0.0.1`
 * est considérée comme sûre par la WebView : `localStorage`, `IndexedDB`, les
 * modules ES et les Service Workers fonctionnent normalement, exactement comme
 * sur le site. L’élève peut donc ouvrir l’application **sans aucune connexion**
 * et retrouver ses cours, son compte et ses progrès.
 *
 * Le serveur n’écoute que sur la boucle locale, ne sert que des fichiers
 * présents dans `assets/www`, refuse toute traversée de répertoire et s’arrête
 * avec l’activité.
 */
final class LocalAssetServer {

    private static final Map<String, String> MIME = new HashMap<String, String>();

    static {
        MIME.put("html", "text/html; charset=utf-8");
        MIME.put("js", "application/javascript; charset=utf-8");
        MIME.put("mjs", "application/javascript; charset=utf-8");
        MIME.put("css", "text/css; charset=utf-8");
        MIME.put("json", "application/json; charset=utf-8");
        MIME.put("webmanifest", "application/manifest+json; charset=utf-8");
        MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("jpeg", "image/jpeg");
        MIME.put("webp", "image/webp");
        MIME.put("ico", "image/x-icon");
        MIME.put("woff", "font/woff");
        MIME.put("woff2", "font/woff2");
        MIME.put("ttf", "font/ttf");
        MIME.put("txt", "text/plain; charset=utf-8");
        MIME.put("apk", "application/vnd.android.package-archive");
        MIME.put("mp3", "audio/mpeg");
    }

    private final AssetManager assets;
    private final String root;
    /** v80.17 — port déjà utilisé au lancement précédent (origine stable). */
    private final int preferredPort;
    private ServerSocket serverSocket;
    private Thread thread;
    private volatile boolean running;

    LocalAssetServer(Context context, String assetRoot) {
        this(context, assetRoot, 0);
    }

    LocalAssetServer(Context context, String assetRoot, int preferredPort) {
        this.assets = context.getApplicationContext().getAssets();
        this.root = assetRoot;
        this.preferredPort = preferredPort;
    }

    /**
     * v67.0 — ports **fixes** (essayés dans l’ordre) : l’origine
     * `http://127.0.0.1:<port>` reste la même d’un lancement à l’autre. C’est ce
     * qui permet à IndexedDB/localStorage de conserver les comptes et la session
     * (« rester connecté »). Un port libre parmi une petite liste suffit en
     * pratique ; le port dynamique reste le dernier recours.
     */
    static final int[] PREFERRED_PORTS = { 47821, 47822, 47823, 47824, 47825, 47826 };

    /** Démarre le serveur sur une boucle locale et renvoie son port. */
    int start() throws IOException {
        IOException last = null;
        // v80.17 — l’origine doit être **identique** d’un lancement à l’autre :
        // c’est elle qui porte la session Cloud (localStorage) et la progression
        // (IndexedDB). Un port différent = une origine différente = tout perdu.
        // Le port retenu au lancement précédent est donc essayé en premier, avec
        // SO_REUSEADDR pour repasser dessus malgré les connexions en TIME_WAIT.
        int[] candidates = new int[PREFERRED_PORTS.length + 1];
        candidates[0] = preferredPort;
        System.arraycopy(PREFERRED_PORTS, 0, candidates, 1, PREFERRED_PORTS.length);
        for (int candidate : candidates) {
            if (candidate <= 0) continue;
            try {
                serverSocket = bind(candidate);
                break;
            } catch (IOException e) {
                last = e;
            }
        }
        if (serverSocket == null) {
            // Dernier recours : un port libre quelconque (l’origine change, mais
            // l’application reste utilisable ; le prochain lancement réutilisera
            // ce port puisqu’il est mémorisé).
            if (last == null) throw new IOException("Aucun port local disponible");
            serverSocket = bind(0);
        }
        running = true;
        thread = new Thread(new Runnable() {
            @Override
            public void run() {
                loop();
            }
        }, "reussite-offline-assets");
        thread.setDaemon(true);
        thread.start();
        return serverSocket.getLocalPort();
    }

    /** Ouvre une socket d’écoute sur la boucle locale, en réutilisant le port. */
    private static ServerSocket bind(int port) throws IOException {
        ServerSocket socket = new ServerSocket();
        socket.setReuseAddress(true);
        socket.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), port), 8);
        return socket;
    }

    void stop() {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {
            // Arrêt best-effort : l’activité se ferme de toute façon.
        }
    }

    private void loop() {
        while (running) {
            Socket socket = null;
            try {
                socket = serverSocket.accept();
                handle(socket);
            } catch (IOException ignored) {
                // Socket fermée à l’arrêt de l’activité.
            } finally {
                if (socket != null) {
                    try {
                        socket.close();
                    } catch (IOException ignored) {
                        // Rien à faire.
                    }
                }
            }
        }
    }

    private void handle(Socket socket) {
        try {
            socket.setSoTimeout(5000);
            String requestLine = readLine(socket.getInputStream());
            if (requestLine == null || requestLine.length() < 3) {
                return;
            }
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                return;
            }
            String target = parts[1];
            // Consomme les en-têtes sans les interpréter.
            String header;
            do {
                header = readLine(socket.getInputStream());
            } while (header != null && header.length() > 0);

            String path = stripQuery(target);
            if (path.equals("/")) {
                path = "/index.html";
            }
            if (path.contains("..") || path.indexOf('\\') >= 0 || path.indexOf('\0') >= 0) {
                send(socket, 403, "text/plain; charset=utf-8", "Accès refusé.".getBytes("UTF-8"));
                return;
            }

            byte[] body = readAsset(path);
            if (body == null) {
                // v80.2 — une **route d’application** (sans extension) retombe sur
                // index.html, mais jamais un **fichier** : demander
                // `/get/reussite-offline.apk` ou `/app-release.json` renvoyait la
                // page HTML, d’où « Le serveur a renvoyé une page HTML au lieu de
                // l’APK » et un manifeste de version illisible. On répond 404.
                if (hasFileExtension(path)) {
                    String mime = path.endsWith(".json")
                        ? "application/json; charset=utf-8"
                        : "text/plain; charset=utf-8";
                    String message = path.endsWith(".json")
                        ? "{\"error\":\"not_found\",\"path\":\"" + path + "\"}"
                        : "Fichier absent de l’application installée : " + path;
                    send(socket, 404, mime, message.getBytes("UTF-8"));
                    return;
                }
                // Application monopage : toute route inconnue retombe sur index.html.
                body = readAsset("/index.html");
                if (body == null) {
                    send(socket, 404, "text/plain; charset=utf-8", "Ressource absente.".getBytes("UTF-8"));
                    return;
                }
                send(socket, 200, "text/html; charset=utf-8", body);
                return;
            }
            send(socket, 200, mimeFor(path), body);
        } catch (IOException ignored) {
            // Requête interrompue : aucune conséquence pour l’application.
        }
    }

    /**
     * v80.2 — Vrai si le chemin désigne un fichier (`.apk`, `.json`, `.js`…).
     * Ces chemins ne doivent **jamais** recevoir `index.html` : une page HTML à la
     * place d’un APK fait échouer l’installation d’une mise à jour.
     */
    private static boolean hasFileExtension(String path) {
        int slash = path.lastIndexOf('/');
        int dot = path.lastIndexOf('.');
        return dot > slash && dot >= 0 && path.length() - dot <= 6;
    }

    private byte[] readAsset(String path) {
        InputStream stream = null;
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        try {
            stream = assets.open(root + path);
            byte[] chunk = new byte[8192];
            int read;
            while ((read = stream.read(chunk)) > 0) {
                buffer.write(chunk, 0, read);
            }
            return buffer.toByteArray();
        } catch (IOException missing) {
            return null;
        } finally {
            if (stream != null) {
                try {
                    stream.close();
                } catch (IOException ignored) {
                    // Rien à faire.
                }
            }
        }
    }

    private void send(Socket socket, int status, String mime, byte[] body) throws IOException {
        String reason = status == 200 ? "OK" : status == 403 ? "Forbidden" : "Not Found";
        StringBuilder head = new StringBuilder();
        head.append("HTTP/1.1 ").append(status).append(' ').append(reason).append("\r\n");
        head.append("Content-Type: ").append(mime).append("\r\n");
        head.append("Content-Length: ").append(body.length).append("\r\n");
        head.append("Cache-Control: no-cache\r\n");
        head.append("X-Content-Type-Options: nosniff\r\n");
        head.append("Connection: close\r\n\r\n");
        OutputStream out = socket.getOutputStream();
        out.write(head.toString().getBytes("UTF-8"));
        out.write(body);
        out.flush();
    }

    private static String stripQuery(String target) {
        int cut = target.indexOf('?');
        String path = cut >= 0 ? target.substring(0, cut) : target;
        int hash = path.indexOf('#');
        if (hash >= 0) path = path.substring(0, hash);
        try {
            return java.net.URLDecoder.decode(path, "UTF-8");
        } catch (Exception e) {
            return path;
        }
    }

    private static String mimeFor(String path) {
        int dot = path.lastIndexOf('.');
        if (dot < 0) return "application/octet-stream";
        String ext = path.substring(dot + 1).toLowerCase(Locale.US);
        String found = MIME.get(ext);
        return found != null ? found : "application/octet-stream";
    }

    private static String readLine(InputStream input) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        int current;
        while ((current = input.read()) != -1) {
            if (current == '\n') break;
            if (current != '\r') line.write(current);
            if (line.size() > 8192) break;
        }
        if (current == -1 && line.size() == 0) return null;
        return new String(line.toByteArray(), "UTF-8");
    }
}
