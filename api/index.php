<?php
/*
 * Max DG Power — DG Set ERP API
 * Stores every record (leads, jobs, challans, invoices, masters …) in MySQL,
 * keeps uploaded photos / PDFs as files, and protects everything behind a login.
 * Database credentials come from api/config.php, which the deploy writes from
 * GitHub secrets (it is never committed).
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$cfgFile = __DIR__ . '/config.php';
if (!is_file($cfgFile)) { http_response_code(500); echo json_encode(['error' => 'Server is not configured yet']); exit; }
$cfg = require $cfgFile;

$secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('maxdg');
session_set_cookie_params(['lifetime' => 60 * 60 * 24 * 30, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Lax']);
session_start();

function out($data, int $code = 200): void { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }

function db(): PDO {
    static $pdo = null; global $cfg;
    if ($pdo) return $pdo;
    $host = $cfg['db_host'] ?? '127.0.0.1';
    $pdo = new PDO("mysql:host={$host};port=3306;dbname={$cfg['db_name']};charset=utf8mb4", $cfg['db_user'], $cfg['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("CREATE TABLE IF NOT EXISTS app_users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(60) NOT NULL UNIQUE,
        name VARCHAR(120) NOT NULL DEFAULT '',
        role VARCHAR(30) NOT NULL DEFAULT 'user',
        pass_hash VARCHAR(255) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS records (
        ent VARCHAR(40) NOT NULL,
        id VARCHAR(64) NOT NULL,
        data LONGTEXT NOT NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        updated_by VARCHAR(60) NOT NULL DEFAULT '',
        PRIMARY KEY (ent, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    return $pdo;
}

function userCount(): int { return (int) db()->query('SELECT COUNT(*) FROM app_users')->fetchColumn(); }

// one-time admin seed: a file uploaded straight to the server (never in git) becomes the first admin, then is deleted
function seedAdmin(): void {
    $f = __DIR__ . '/seed-admin.json';
    if (!is_file($f)) return;
    $d = json_decode((string) file_get_contents($f), true);
    if (userCount() === 0 && is_array($d) && !empty($d['username']) && !empty($d['pass_hash'])) {
        db()->prepare('INSERT INTO app_users (username, name, role, pass_hash) VALUES (?, ?, ?, ?)')
            ->execute([cleanUser((string) $d['username']), (string) ($d['name'] ?? $d['username']), 'admin', (string) $d['pass_hash']]);
    }
    @unlink($f);
}
function me(): ?array { return $_SESSION['u'] ?? null; }
function requireLogin(): array { $u = me(); if (!$u) out(['error' => 'login'], 401); return $u; }
function requireAdmin(): array { $u = requireLogin(); if (($u['role'] ?? '') !== 'admin') out(['error' => 'Only an admin can do this'], 403); return $u; }
function body(): array { $raw = file_get_contents('php://input'); $d = $raw ? json_decode($raw, true) : []; return is_array($d) ? $d : []; }
function post(): void { if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['error' => 'POST required'], 405); }
function cleanUser(string $s): string { return strtolower(trim($s)); }
function validUsername(string $u): bool { return (bool) preg_match('/^[a-z0-9._@-]{3,60}$/', $u); }

const FILE_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'application/pdf' => 'pdf'];
$filesDir = __DIR__ . '/files';

$r = $_GET['r'] ?? '';
try {
    switch ($r) {
        case 'status':
            seedAdmin();
            out(['ok' => true, 'setup' => userCount() === 0, 'user' => me()]);

        case 'setup': // first admin account; needs the one-time setup code
            post(); $in = body();
            if (userCount() > 0) out(['error' => 'Setup is already done. Please log in.'], 403);
            if (empty($cfg['setup_code']) || !hash_equals((string) $cfg['setup_code'], trim((string) ($in['code'] ?? '')))) out(['error' => 'Wrong setup code'], 403);
            $u = cleanUser((string) ($in['username'] ?? '')); $p = (string) ($in['password'] ?? ''); $n = trim((string) ($in['name'] ?? ''));
            if (!validUsername($u)) out(['error' => 'Username: 3–60 letters, numbers or . _ @ -'], 400);
            if (strlen($p) < 8) out(['error' => 'Password must be at least 8 characters'], 400);
            db()->prepare('INSERT INTO app_users (username, name, role, pass_hash) VALUES (?, ?, ?, ?)')->execute([$u, $n ?: $u, 'admin', password_hash($p, PASSWORD_DEFAULT)]);
            session_regenerate_id(true);
            $_SESSION['u'] = ['id' => (int) db()->lastInsertId(), 'username' => $u, 'name' => $n ?: $u, 'role' => 'admin'];
            out(['ok' => true, 'user' => $_SESSION['u']]);

        case 'login':
            post(); seedAdmin(); $in = body();
            $u = cleanUser((string) ($in['username'] ?? '')); $p = (string) ($in['password'] ?? '');
            $st = db()->prepare('SELECT * FROM app_users WHERE username = ?'); $st->execute([$u]); $row = $st->fetch();
            if (!$row || !password_verify($p, $row['pass_hash'])) { usleep(400000); out(['error' => 'Wrong username or password'], 401); }
            session_regenerate_id(true);
            $_SESSION['u'] = ['id' => (int) $row['id'], 'username' => $row['username'], 'name' => $row['name'], 'role' => $row['role']];
            out(['ok' => true, 'user' => $_SESSION['u']]);

        case 'logout':
            $_SESSION = []; session_destroy(); out(['ok' => true]);
    }

    // ---- everything below needs a login ----
    $user = requireLogin();
    switch ($r) {
        case 'all': // every record, grouped by entity
            $by = [];
            foreach (db()->query('SELECT ent, data FROM records ORDER BY updated_at DESC') as $row) {
                $d = json_decode($row['data'], true); if (is_array($d)) $by[$row['ent']][] = $d;
            }
            out(['data' => (object) $by]);

        case 'save': // batch of upserts / deletes: {ops:[{ent,id,data}|{ent,id,del:true}]}
            post(); $in = body(); $ops = $in['ops'] ?? [];
            if (!is_array($ops) || count($ops) > 2000) out(['error' => 'Bad request'], 400);
            $pdo = db(); $pdo->beginTransaction();
            $up = $pdo->prepare('INSERT INTO records (ent, id, data, updated_by) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_by = VALUES(updated_by)');
            $del = $pdo->prepare('DELETE FROM records WHERE ent = ? AND id = ?');
            foreach ($ops as $op) {
                $ent = (string) ($op['ent'] ?? ''); $id = (string) ($op['id'] ?? '');
                if (!preg_match('/^[A-Za-z]{1,40}$/', $ent) || !preg_match('/^[A-Za-z0-9_-]{1,64}$/', $id)) { $pdo->rollBack(); out(['error' => 'Bad record id'], 400); }
                if (!empty($op['del'])) { $del->execute([$ent, $id]); continue; }
                $data = $op['data'] ?? null; if (!is_array($data)) { $pdo->rollBack(); out(['error' => 'Bad record'], 400); }
                $data['id'] = $id;
                $up->execute([$ent, $id, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $user['username']]);
            }
            $pdo->commit();
            out(['ok' => true, 'saved' => count($ops)]);

        case 'upload': // photo or PDF -> stored file, returns its URL
            post();
            $f = $_FILES['file'] ?? null;
            if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) out(['error' => 'Upload failed'], 400);
            if ($f['size'] > 10 * 1024 * 1024) out(['error' => 'File is larger than 10 MB'], 400);
            $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
            if (!isset(FILE_TYPES[$mime])) out(['error' => 'Only photos (JPG, PNG, WEBP, GIF) and PDF files are allowed'], 400);
            $rel = date('Y') . '/' . date('m') . '/' . bin2hex(random_bytes(12)) . '.' . FILE_TYPES[$mime];
            $dest = $filesDir . '/' . $rel;
            if (!is_dir(dirname($dest))) mkdir(dirname($dest), 0755, true);
            if (!move_uploaded_file($f['tmp_name'], $dest)) out(['error' => 'Could not store the file'], 500);
            out(['ok' => true, 'url' => 'api/?r=file&f=' . $rel]);

        case 'file': // serve a stored file to logged-in users only
            $rel = (string) ($_GET['f'] ?? '');
            if (!preg_match('#^\d{4}/\d{2}/[a-f0-9]{24}\.(jpg|png|webp|gif|pdf)$#', $rel)) out(['error' => 'Not found'], 404);
            $path = $filesDir . '/' . $rel; if (!is_file($path)) out(['error' => 'Not found'], 404);
            $ext = pathinfo($path, PATHINFO_EXTENSION);
            header('Content-Type: ' . array_search($ext, FILE_TYPES, true));
            header('Content-Length: ' . filesize($path));
            header('Content-Disposition: inline; filename="' . basename($path) . '"');
            header('Cache-Control: private, max-age=86400');
            readfile($path); exit;

        case 'logins': // admin: list app logins
            requireAdmin();
            out(['users' => db()->query('SELECT id, username, name, role, created_at FROM app_users ORDER BY id')->fetchAll()]);

        case 'addlogin': // admin: create a login or reset its password
            post(); requireAdmin(); $in = body();
            $u = cleanUser((string) ($in['username'] ?? '')); $p = (string) ($in['password'] ?? ''); $n = trim((string) ($in['name'] ?? ''));
            $role = ($in['role'] ?? '') === 'admin' ? 'admin' : 'user';
            if (!validUsername($u)) out(['error' => 'Username: 3–60 letters, numbers or . _ @ -'], 400);
            if (strlen($p) < 8) out(['error' => 'Password must be at least 8 characters'], 400);
            db()->prepare('INSERT INTO app_users (username, name, role, pass_hash) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), role = VALUES(role), pass_hash = VALUES(pass_hash)')
                ->execute([$u, $n ?: $u, $role, password_hash($p, PASSWORD_DEFAULT)]);
            out(['ok' => true]);

        case 'dellogin': // admin: remove a login (not yourself)
            post(); $me = requireAdmin(); $in = body();
            $id = (int) ($in['id'] ?? 0); if ($id === (int) $me['id']) out(['error' => 'You cannot remove your own login'], 400);
            db()->prepare('DELETE FROM app_users WHERE id = ?')->execute([$id]);
            out(['ok' => true]);
    }
    out(['error' => 'Unknown request'], 404);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    error_log('[maxdg api] ' . $e->getMessage());
    out(['error' => 'Server error — please try again'], 500);
}
