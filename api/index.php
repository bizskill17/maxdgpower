<?php
/*
 * Max DG Power — DG Set ERP API
 * Stores every record (leads, jobs, challans, invoices, masters …) in MySQL,
 * keeps uploaded photos / PDFs as files, and protects everything behind a login.
 * Database credentials come from api/config.php, which the deploy writes from
 * GitHub secrets (it is never committed).
 */
declare(strict_types=1);
date_default_timezone_set('UTC');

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
    $pdo->exec("CREATE TABLE IF NOT EXISTS staff_logins (
        staff_id VARCHAR(64) PRIMARY KEY,
        login_id INT NOT NULL UNIQUE,
        FOREIGN KEY (login_id) REFERENCES app_users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS app_meta (k VARCHAR(60) PRIMARY KEY, v TEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    return $pdo;
}

// ---------- one table per form, one column per field (schema.php is generated from the forms) ----------
function schema(): array { static $s = null; return $s ?? ($s = require __DIR__ . '/schema.php'); }
function q(string $n): string { return '`' . str_replace('`', '', $n) . '`'; }
function ensureSchema(): void {
    static $done = false; if ($done) return; $done = true;
    $pdo = db(); $hash = md5(serialize(schema()) . 'v2');
    ensureStructuredTables();
    $st = $pdo->prepare('SELECT v FROM app_meta WHERE k = ?'); $st->execute(['schema_hash']);
    if ($st->fetchColumn() === $hash) return;
    $tables = [];
    foreach (schema() as $ent => $s) {
        $tables[$s['table']] = ['id' => 'VARCHAR(64) NOT NULL PRIMARY KEY'] + array_map(fn($c) => $c['type'] . ' NULL', array_column($s['cols'], null, 'col'));
        $tables[$s['table']] = array_map(fn($c) => is_array($c) ? $c['type'] . ' NULL' : $c, $tables[$s['table']]);
        foreach ($s['children'] as $ch) {
            $cols = ['id' => 'INT AUTO_INCREMENT PRIMARY KEY', $ch['fk'] => 'VARCHAR(64) NOT NULL', 'sort_order' => 'INT NOT NULL DEFAULT 0'];
            foreach ($ch['cols'] as $c) $cols[$c['col']] = $c['type'] . ' NULL';
            $tables[$ch['table']] = $cols;
            if (!empty($ch['photos'])) $tables[$ch['photos']['table']] = ['id' => 'INT AUTO_INCREMENT PRIMARY KEY', $ch['photos']['fk'] => 'INT NOT NULL', 'sort_order' => 'INT NOT NULL DEFAULT 0', $ch['photos']['col'] => 'VARCHAR(255) NOT NULL'];
        }
    }
    foreach ($tables as $t => $cols) {
        $defs = []; foreach ($cols as $c => $type) $defs[] = q($c) . ' ' . $type;
        $pdo->exec('CREATE TABLE IF NOT EXISTS ' . q($t) . ' (' . implode(', ', $defs) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $have = $pdo->query('SHOW COLUMNS FROM ' . q($t))->fetchAll(PDO::FETCH_COLUMN);
        foreach ($cols as $c => $type) if (!in_array($c, $have, true)) $pdo->exec('ALTER TABLE ' . q($t) . ' ADD COLUMN ' . q($c) . ' ' . str_replace(' PRIMARY KEY', '', $type));
        if (str_ends_with($t, '_items') || $t === 'job_item_photos') {
            $fk = array_keys($cols)[1];
            $idx = $pdo->query('SHOW INDEX FROM ' . q($t) . ' WHERE Key_name = ' . $pdo->quote('ix_' . $fk))->fetch();
            if (!$idx) $pdo->exec('ALTER TABLE ' . q($t) . ' ADD INDEX ' . q('ix_' . $fk) . ' (' . q($fk) . ')');
        }
    }
    $pdo->prepare('REPLACE INTO app_meta (k, v) VALUES (?, ?)')->execute(['schema_hash', $hash]);
    migrateJsonRecords();
}
function ensureStructuredTables(): void {
    $pdo = db();
    $sql = [
        "CREATE TABLE IF NOT EXISTS invoice_service_tasks (id INT AUTO_INCREMENT PRIMARY KEY, invoice_id VARCHAR(64) NOT NULL, sort_order INT NOT NULL DEFAULT 0, job_no VARCHAR(255), particular TEXT, assigned_date DATE, assignee VARCHAR(255), completed_date DATE, qty DECIMAL(15,3), rate DECIMAL(15,2), amount DECIMAL(15,2), gst_rate DECIMAL(6,2), remarks TEXT, INDEX idx_invoice_service_tasks_invoice (invoice_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS invoice_material_items (id INT AUTO_INCREMENT PRIMARY KEY, invoice_id VARCHAR(64) NOT NULL, sort_order INT NOT NULL DEFAULT 0, item VARCHAR(255), unit VARCHAR(255), qty DECIMAL(15,3), rate DECIMAL(15,2), days DECIMAL(15,3), amount DECIMAL(15,2), gst_rate DECIMAL(6,2), order_line_index INT, INDEX idx_invoice_material_items_invoice (invoice_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS trading_order_dispatch_items (id INT AUTO_INCREMENT PRIMARY KEY, order_id VARCHAR(64) NOT NULL, sort_order INT NOT NULL DEFAULT 0, order_line_index INT, item VARCHAR(255), unit VARCHAR(255), order_qty DECIMAL(15,3), dispatched_qty DECIMAL(15,3), rate DECIMAL(15,2), amount DECIMAL(15,2), remarks TEXT, INDEX idx_trading_dispatch_items_order (order_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS trading_dispatch_batches (id INT AUTO_INCREMENT PRIMARY KEY, order_id VARCHAR(64) NOT NULL, sort_order INT NOT NULL DEFAULT 0, dispatch_date DATE, dispatch_by VARCHAR(255), challan_no VARCHAR(255), document VARCHAR(255), document_name VARCHAR(255), INDEX idx_trading_dispatch_batches_order (order_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS trading_dispatch_batch_items (id INT AUTO_INCREMENT PRIMARY KEY, dispatch_batch_id INT NOT NULL, sort_order INT NOT NULL DEFAULT 0, order_line_index INT, item VARCHAR(255), unit VARCHAR(255), dispatched_qty DECIMAL(15,3), rate DECIMAL(15,2), amount DECIMAL(15,2), remarks TEXT, INDEX idx_dispatch_batch_items_batch (dispatch_batch_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS amc_completed_visits (id INT AUTO_INCREMENT PRIMARY KEY, contract_id VARCHAR(64) NOT NULL, sort_order INT NOT NULL DEFAULT 0, scheduled_date DATE, completed_date DATE, updated_by VARCHAR(255), INDEX idx_amc_completed_visits_contract (contract_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        "CREATE TABLE IF NOT EXISTS company_settings (id INT PRIMARY KEY, company_name VARCHAR(360), logo VARCHAR(255)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    ];
    foreach ($sql as $query) $pdo->exec($query);
    $invoiceMaterialColumns = $pdo->query('SHOW COLUMNS FROM invoice_material_items')->fetchAll(PDO::FETCH_COLUMN, 0);
    if (!in_array('days', $invoiceMaterialColumns, true)) $pdo->exec('ALTER TABLE invoice_material_items ADD COLUMN days DECIMAL(15,3) NULL AFTER rate');
    if (!in_array('gst_rate', $invoiceMaterialColumns, true)) $pdo->exec('ALTER TABLE invoice_material_items ADD COLUMN gst_rate DECIMAL(6,2) NULL AFTER amount');
    $invoiceTaskColumns = $pdo->query('SHOW COLUMNS FROM invoice_service_tasks')->fetchAll(PDO::FETCH_COLUMN, 0);
    if (!in_array('gst_rate', $invoiceTaskColumns, true)) $pdo->exec('ALTER TABLE invoice_service_tasks ADD COLUMN gst_rate DECIMAL(6,2) NULL AFTER amount');
}
function toDb(string $type, $v) {
    if ($v === null || $v === '' || is_array($v)) return null;
    $v = (string) $v;
    if (str_starts_with($type, 'DECIMAL')) { $v = str_replace([',', '₹', ' '], '', $v); return is_numeric($v) ? $v : null; }
    if ($type === 'DATE') return preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : null;
    if ($type === 'DATETIME') { $t = strtotime($v); return $t ? date('Y-m-d H:i:s', $t) : null; }
    if (preg_match('/^VARCHAR\((\d+)\)/', $type, $m)) return mb_substr($v, 0, (int) $m[1]);
    return $v;
}
function fromDb(string $type, $v) {
    if ($v === null) return null;
    if (str_starts_with($type, 'DECIMAL')) { $v = (string) $v; return str_contains($v, '.') ? rtrim(rtrim($v, '0'), '.') : $v; }
    if ($type === 'DATETIME') return str_replace(' ', 'T', (string) $v) . '.000Z';
    return (string) $v;
}
function jsonList($value): array { $list = json_decode((string) ($value ?? '[]'), true); return is_array($list) ? $list : []; }
function saveStructured(string $ent, string $id, array $data): void {
    $pdo = db();
    if ($ent === 'invoices') {
        $pdo->prepare('DELETE FROM invoice_service_tasks WHERE invoice_id = ?')->execute([$id]);
        $ins = $pdo->prepare('INSERT INTO invoice_service_tasks (invoice_id, sort_order, job_no, particular, assigned_date, assignee, completed_date, qty, rate, amount, gst_rate, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach (jsonList($data['selectedItems'] ?? '') as $i => $row) if (is_array($row)) $ins->execute([$id, $i, $row['job']['no'] ?? ($data['jobNo'] ?? ''), $row['task'] ?? '', toDb('DATE', $row['assigned'] ?? null), $row['assignee'] ?? '', toDb('DATE', $row['completed'] ?? null), toDb('DECIMAL(15,3)', $row['qty'] ?? null), toDb('DECIMAL(15,2)', $row['rate'] ?? null), toDb('DECIMAL(15,2)', $row['amount'] ?? null), toDb('DECIMAL(6,2)', $row['gstRate'] ?? ($data['gstRate'] ?? 18)), $row['remarks'] ?? '']);
        $pdo->prepare('DELETE FROM invoice_material_items WHERE invoice_id = ?')->execute([$id]);
        $ins = $pdo->prepare('INSERT INTO invoice_material_items (invoice_id, sort_order, item, unit, qty, rate, days, amount, gst_rate, order_line_index) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach (jsonList($data['materialInvoiceLines'] ?? '') as $i => $row) if (is_array($row)) $ins->execute([$id, $i, $row['item'] ?? '', $row['unit'] ?? '', toDb('DECIMAL(15,3)', $row['qty'] ?? null), toDb('DECIMAL(15,2)', $row['rate'] ?? null), toDb('DECIMAL(15,3)', $row['days'] ?? null), toDb('DECIMAL(15,2)', $row['amount'] ?? null), toDb('DECIMAL(6,2)', $row['gstRate'] ?? ($data['gstRate'] ?? 18)), $row['lineIndex'] ?? null]);
    } elseif ($ent === 'counterSales') {
        $pdo->prepare('DELETE FROM trading_order_dispatch_items WHERE order_id = ?')->execute([$id]);
        $ins = $pdo->prepare('INSERT INTO trading_order_dispatch_items (order_id, sort_order, order_line_index, item, unit, order_qty, dispatched_qty, rate, amount, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach (jsonList($data['dispatchItems'] ?? '') as $i => $row) if (is_array($row)) $ins->execute([$id, $i, $row['lineIndex'] ?? null, $row['item'] ?? '', $row['unit'] ?? '', toDb('DECIMAL(15,3)', $row['qty'] ?? null), toDb('DECIMAL(15,3)', $row['dispatchQty'] ?? null), toDb('DECIMAL(15,2)', $row['rate'] ?? null), toDb('DECIMAL(15,2)', $row['amount'] ?? null), $row['remark'] ?? ($row['remarks'] ?? '')]);
        $old = $pdo->prepare('SELECT id FROM trading_dispatch_batches WHERE order_id = ?'); $old->execute([$id]);
        foreach ($old->fetchAll(PDO::FETCH_COLUMN) as $batchId) $pdo->prepare('DELETE FROM trading_dispatch_batch_items WHERE dispatch_batch_id = ?')->execute([$batchId]);
        $pdo->prepare('DELETE FROM trading_dispatch_batches WHERE order_id = ?')->execute([$id]);
        $batch = $pdo->prepare('INSERT INTO trading_dispatch_batches (order_id, sort_order, dispatch_date, dispatch_by, challan_no, document, document_name) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $line = $pdo->prepare('INSERT INTO trading_dispatch_batch_items (dispatch_batch_id, sort_order, order_line_index, item, unit, dispatched_qty, rate, amount, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach (jsonList($data['dispatchHistory'] ?? '') as $i => $entry) if (is_array($entry)) { $batch->execute([$id, $i, toDb('DATE', $entry['date'] ?? null), $entry['dispatchBy'] ?? '', $entry['challanNo'] ?? '', $entry['document'] ?? '', $entry['documentName'] ?? '']); $batchId = (int) $pdo->lastInsertId(); foreach (jsonList($entry['items'] ?? []) as $j => $row) if (is_array($row)) $line->execute([$batchId, $j, $row['lineIndex'] ?? null, $row['item'] ?? '', $row['unit'] ?? '', toDb('DECIMAL(15,3)', $row['dispatchQty'] ?? ($row['qty'] ?? null)), toDb('DECIMAL(15,2)', $row['rate'] ?? null), toDb('DECIMAL(15,2)', $row['amount'] ?? null), $row['remark'] ?? ($row['remarks'] ?? '')]); }
    } elseif ($ent === 'amcContracts') {
        $pdo->prepare('DELETE FROM amc_completed_visits WHERE contract_id = ?')->execute([$id]);
        $ins = $pdo->prepare('INSERT INTO amc_completed_visits (contract_id, sort_order, scheduled_date, completed_date, updated_by) VALUES (?, ?, ?, ?, ?)');
        foreach (jsonList($data['completedVisits'] ?? '') as $i => $row) if (is_array($row)) $ins->execute([$id, $i, toDb('DATE', $row['scheduledDate'] ?? null), toDb('DATE', $row['completedDate'] ?? null), $row['updatedBy'] ?? '']);
    }
}
function hydrateStructured(string $ent, string $id, array &$record): void {
    $pdo = db();
    if ($ent === 'invoices') {
        $st = $pdo->prepare('SELECT * FROM invoice_service_tasks WHERE invoice_id = ? ORDER BY sort_order'); $st->execute([$id]); $record['selectedItems'] = json_encode(array_map(fn($r) => ['task' => $r['particular'] ?? '', 'assigned' => $r['assigned_date'] ?? '', 'assignee' => $r['assignee'] ?? '', 'completed' => $r['completed_date'] ?? '', 'qty' => $r['qty'] ?? '', 'rate' => $r['rate'] ?? '', 'amount' => $r['amount'] ?? '', 'gstRate' => $r['gst_rate'] ?? ($record['gstRate'] ?? 18), 'remarks' => $r['remarks'] ?? '', 'job' => ['no' => $r['job_no'] ?? '']], $st->fetchAll()), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $st = $pdo->prepare('SELECT * FROM invoice_material_items WHERE invoice_id = ? ORDER BY sort_order'); $st->execute([$id]); $record['materialInvoiceLines'] = json_encode(array_map(fn($r) => ['item' => $r['item'] ?? '', 'unit' => $r['unit'] ?? '', 'qty' => $r['qty'] ?? '', 'rate' => $r['rate'] ?? '', 'days' => $r['days'] ?? '', 'amount' => $r['amount'] ?? '', 'gstRate' => $r['gst_rate'] ?? ($record['gstRate'] ?? 18), 'lineIndex' => $r['order_line_index']], $st->fetchAll()), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    } elseif ($ent === 'amcContracts') {
        $st = $pdo->prepare('SELECT * FROM amc_completed_visits WHERE contract_id = ? ORDER BY sort_order'); $st->execute([$id]); $record['completedVisits'] = json_encode(array_map(fn($r) => ['scheduledDate' => $r['scheduled_date'] ?? '', 'completedDate' => $r['completed_date'] ?? '', 'updatedBy' => $r['updated_by'] ?? ''], $st->fetchAll()), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
function saveRecord(string $ent, string $id, array $data): void {
    $s = schema()[$ent] ?? null; if (!$s) return;
    $pdo = db(); $cols = ['id']; $vals = [$id];
    foreach ($s['cols'] as $key => $c) { $cols[] = $c['col']; $vals[] = toDb($c['type'], $data[$key] ?? null); }
    $upd = implode(', ', array_map(fn($c) => q($c) . ' = VALUES(' . q($c) . ')', array_slice($cols, 1)));
    $pdo->prepare('INSERT INTO ' . q($s['table']) . ' (' . implode(', ', array_map('q', $cols)) . ') VALUES (' . implode(', ', array_fill(0, count($cols), '?')) . ') ON DUPLICATE KEY UPDATE ' . $upd)->execute($vals);
    foreach ($s['children'] as $key => $ch) {
        deleteChildren($ch, $id);
        $list = json_decode((string) ($data[$key] ?? '[]'), true); if (!is_array($list)) continue;
        $ccols = array_merge([$ch['fk'], 'sort_order'], array_column($ch['cols'], 'col'));
        $ins = $pdo->prepare('INSERT INTO ' . q($ch['table']) . ' (' . implode(', ', array_map('q', $ccols)) . ') VALUES (' . implode(', ', array_fill(0, count($ccols), '?')) . ')');
        foreach (array_values($list) as $i => $row) {
            if (!is_array($row)) continue;
            $v = [$id, $i]; foreach ($ch['cols'] as $k => $c) $v[] = toDb($c['type'], $row[$k] ?? null);
            $ins->execute($v);
            if (!empty($ch['photos']) && !empty($row[$ch['photos']['key']]) && is_array($row[$ch['photos']['key']])) {
                $rid = (int) $pdo->lastInsertId(); $p = $ch['photos'];
                $pi = $pdo->prepare('INSERT INTO ' . q($p['table']) . ' (' . q($p['fk']) . ', sort_order, ' . q($p['col']) . ') VALUES (?, ?, ?)');
                foreach (array_values($row[$p['key']]) as $j => $url) if (is_string($url) && $url !== '') $pi->execute([$rid, $j, mb_substr($url, 0, 255)]);
            }
        }
    }
    saveStructured($ent, $id, $data);
}
function deleteChildren(array $ch, string $id): void {
    $pdo = db();
    if (!empty($ch['photos'])) $pdo->prepare('DELETE p FROM ' . q($ch['photos']['table']) . ' p JOIN ' . q($ch['table']) . ' c ON c.id = p.' . q($ch['photos']['fk']) . ' WHERE c.' . q($ch['fk']) . ' = ?')->execute([$id]);
    $pdo->prepare('DELETE FROM ' . q($ch['table']) . ' WHERE ' . q($ch['fk']) . ' = ?')->execute([$id]);
}
function deleteRecord(string $ent, string $id): void {
    $s = schema()[$ent] ?? null; if (!$s) return;
    foreach ($s['children'] as $ch) deleteChildren($ch, $id);
    db()->prepare('DELETE FROM ' . q($s['table']) . ' WHERE id = ?')->execute([$id]);
}
function billedJobTaskChanged(string $jobId, ?array $incoming): bool {
    $data = loadAll();
    $job = null;
    foreach ($data['serviceJobs'] ?? [] as $row) if (($row['id'] ?? '') === $jobId) { $job = $row; break; }
    if (!$job) return false;
    $old = json_decode((string) ($job['subtasks'] ?? '[]'), true);
    $next = $incoming === null ? [] : json_decode((string) ($incoming['subtasks'] ?? '[]'), true);
    if (!is_array($old)) $old = [];
    if (!is_array($next)) $next = [];
    $billed = [];
    foreach ($data['invoices'] ?? [] as $invoice) {
        if (($invoice['jobNo'] ?? '') !== ($job['no'] ?? '') && !str_starts_with((string) ($invoice['jobNo'] ?? ''), (string) ($job['no'] ?? '') . ' ')) continue;
        $lines = json_decode((string) ($invoice['selectedItems'] ?? '[]'), true);
        if (!is_array($lines)) continue;
        foreach ($lines as $line) if (is_array($line)) {
            $key = (string) ($line['task'] ?? '') . "\x1f" . (string) ($line['assigned'] ?? '') . "\x1f" . (string) ($line['assignee'] ?? '');
            $billed[$key] = true;
        }
    }
    if (!$billed) return false;
    $signature = static function (array $task): string {
        $qty = ($task['qty'] ?? '') === '' ? 1 : (float) $task['qty'];
        return json_encode([
            (string) ($task['task'] ?? ''), (string) ($task['assigned'] ?? ''), (string) ($task['assignee'] ?? ''),
            (string) ($task['completed'] ?? ''), (float) ($task['rate'] ?? 0), $qty,
            (($task['amount'] ?? '') === '' ? round((float) ($task['rate'] ?? 0) * $qty, 2) : (float) $task['amount']), (string) ($task['remarks'] ?? ''),
            array_values(is_array($task['photos'] ?? null) ? $task['photos'] : [])
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    };
    $protected = static function (array $tasks) use ($billed, $signature): array {
        $result = [];
        foreach ($tasks as $task) {
            if (!is_array($task)) continue;
            $key = (string) ($task['task'] ?? '') . "\x1f" . (string) ($task['assigned'] ?? '') . "\x1f" . (string) ($task['assignee'] ?? '');
            if (isset($billed[$key])) $result[] = $signature($task);
        }
        sort($result);
        return $result;
    };
    return $protected($old) !== $protected($next);
}
function loadAll(): array {
    $pdo = db(); $by = [];
    foreach (schema() as $ent => $s) {
        $rows = $pdo->query('SELECT * FROM ' . q($s['table']) . ' ORDER BY created_at DESC')->fetchAll(); if (!$rows) continue;
        $kids = [];
        foreach ($s['children'] as $key => $ch) {
            $photos = [];
            if (!empty($ch['photos'])) foreach ($pdo->query('SELECT * FROM ' . q($ch['photos']['table']) . ' ORDER BY sort_order') as $p) $photos[$p[$ch['photos']['fk']]][] = $p[$ch['photos']['col']];
            foreach ($pdo->query('SELECT * FROM ' . q($ch['table']) . ' ORDER BY sort_order') as $r) {
                $o = []; foreach ($ch['cols'] as $k => $c) { $v = fromDb($c['type'], $r[$c['col']]); $o[$k] = $v ?? ''; }
                if (!empty($ch['photos'])) $o[$ch['photos']['key']] = $photos[$r['id']] ?? [];
                $kids[$key][$r[$ch['fk']]][] = $o;
            }
        }
        foreach ($rows as $r) {
            $o = ['id' => $r['id']];
            foreach ($s['cols'] as $k => $c) { $v = fromDb($c['type'], $r[$c['col']] ?? null); if ($v !== null) $o[$k] = $v; }
            foreach ($s['children'] as $key => $ch) $o[$key] = json_encode($kids[$key][$r['id']] ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            hydrateStructured($ent, (string) $r['id'], $o);
            $by[$ent][] = $o;
        }
    }
    return $by;
}
// data saved before the switch (one JSON row per record) moves into the new tables once, then that table is removed
function migrateJsonRecords(): void {
    $pdo = db();
    if (!$pdo->query("SHOW TABLES LIKE 'records'")->fetch()) return;
    $pdo->beginTransaction();
    $n = 0;
    foreach ($pdo->query('SELECT ent, id, data FROM records') as $row) {
        $d = json_decode($row['data'], true); if (!is_array($d) || !isset(schema()[$row['ent']])) continue;
        saveRecord($row['ent'], $row['id'], $d); $n++;
    }
    $pdo->commit();
    $pdo->exec('DROP TABLE records');
    error_log("[maxdg api] moved $n records into separate tables");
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
            seedAdmin(); ensureSchema();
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
        case 'org_settings':
            if ($_SERVER['REQUEST_METHOD'] === 'POST') {
                post(); $in = body();
                $name = trim((string) ($in['name'] ?? ''));
                $logo = (string) ($in['logo'] ?? '');
                $address = trim((string) ($in['address'] ?? ''));
                if (strlen($address) > 3000) out(['error' => 'Address is too long'], 400);
                if ($name === '' || strlen($name) > 360) out(['error' => 'Org Name is required (up to 120 characters)'], 400);
                if ($logo !== '' && !preg_match('#^api/\\?r=file&f=\\d{4}/\\d{2}/[a-f0-9]{24}\\.(jpg|png|webp|gif)$#', $logo)) out(['error' => 'Invalid logo'], 400);
                $st = db()->prepare("INSERT INTO app_meta (k, v) VALUES ('org_settings', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)");
                $st->execute([json_encode(['name' => $name, 'logo' => $logo, 'address' => $address], JSON_UNESCAPED_UNICODE)]);
                db()->prepare('INSERT INTO company_settings (id, company_name, logo) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE company_name = VALUES(company_name), logo = VALUES(logo)')->execute([$name, $logo]);
            }
            $settings = db()->query('SELECT company_name, logo FROM company_settings WHERE id = 1')->fetch();
            if (!$settings) { $st = db()->prepare("SELECT v FROM app_meta WHERE k = 'org_settings'"); $st->execute(); $settings = json_decode((string) ($st->fetchColumn() ?: '{}'), true); $settings = ['company_name' => $settings['name'] ?? '', 'logo' => $settings['logo'] ?? '']; }
            $meta = db()->query("SELECT v FROM app_meta WHERE k = 'org_settings'")->fetchColumn();
            $details = json_decode((string) ($meta ?: '{}'), true) ?: [];
            out(['name' => $settings['company_name'] ?? '', 'logo' => $settings['logo'] ?? '', 'address' => $details['address'] ?? '']);

        case 'all': // every record, grouped by form
            ensureSchema();
            $logins = [];
            if ($user['role'] === 'admin') {
                $logins = db()->query('SELECT l.staff_id, u.username FROM staff_logins l JOIN app_users u ON u.id = l.login_id')
                    ->fetchAll(PDO::FETCH_KEY_PAIR);
            }
            out(['data' => (object) loadAll(), 'staffLogins' => (object) $logins]);

        case 'create_staff_login':
            post(); requireAdmin(); $in = body();
            $staff = $in['staff'] ?? null;
            if (!is_array($staff)) out(['error' => 'Employee details are required'], 400);
            $id = (string) ($staff['id'] ?? '');
            $name = trim((string) ($staff['name'] ?? ''));
            $mobile = trim((string) ($staff['mobile'] ?? ''));
            $username = cleanUser((string) ($in['username'] ?? ''));
            $password = (string) ($in['password'] ?? '');
            $isEdit = ($in['edit'] ?? false) === true;
            if (!preg_match('/^[A-Za-z0-9_-]{1,64}$/', $id) || $name === '' || $mobile === '') {
                out(['error' => 'Employee name and mobile number are required'], 400);
            }
            if (!validUsername($username)) out(['error' => 'Login ID: 3–60 letters, numbers or . _ @ -'], 400);
            ensureSchema();
            $pdo = db();
            $pdo->beginTransaction();
            try {
                $employee = $pdo->prepare('SELECT id FROM staff_users WHERE id = ? FOR UPDATE');
                $employee->execute([$id]);
                if ($isEdit !== (bool) $employee->fetchColumn()) {
                    $pdo->rollBack();
                    out(['error' => 'Employee record changed. Reload and try again.'], 409);
                }
                $link = $pdo->prepare('SELECT login_id FROM staff_logins WHERE staff_id = ?');
                $link->execute([$id]);
                $loginId = $link->fetchColumn();
                if (!$loginId && $isEdit) {
                    $existing = $pdo->prepare("SELECT id, pass_hash FROM app_users WHERE username = ? AND role = 'user' FOR UPDATE");
                    $existing->execute([$username]);
                    $account = $existing->fetch();
                    if ($account && $password !== '' && password_verify($password, $account['pass_hash'])) {
                        $pdo->prepare('INSERT INTO staff_logins (staff_id, login_id) VALUES (?, ?)')->execute([$id, $account['id']]);
                        $loginId = $account['id'];
                        $password = '';
                    }
                }
                if ((!$loginId || $password !== '') &&
                    (strlen($password) < 8 || strlen($password) > 72 || strpos($password, "\0") !== false)) {
                    $pdo->rollBack();
                    out(['error' => 'Enter a password between 8 and 72 bytes'], 400);
                }
                if ($loginId) {
                    $role = $pdo->prepare('SELECT role FROM app_users WHERE id = ? FOR UPDATE');
                    $role->execute([$loginId]);
                    if ($role->fetchColumn() !== 'user') {
                        $pdo->rollBack();
                        out(['error' => 'Only standard employee logins can be edited here'], 403);
                    }
                    $pdo->prepare("UPDATE app_users SET username = ?, name = ? WHERE id = ? AND role = 'user'")
                        ->execute([$username, $name, $loginId]);
                    if ($password !== '') {
                        $pdo->prepare("UPDATE app_users SET pass_hash = ? WHERE id = ? AND role = 'user'")
                            ->execute([password_hash($password, PASSWORD_DEFAULT), $loginId]);
                    }
                } else {
                    $pdo->prepare("INSERT INTO app_users (username, name, role, pass_hash) VALUES (?, ?, 'user', ?)")
                        ->execute([$username, $name, password_hash($password, PASSWORD_DEFAULT)]);
                    $pdo->prepare('INSERT INTO staff_logins (staff_id, login_id) VALUES (?, ?)')->execute([$id, $pdo->lastInsertId()]);
                }
                saveRecord('users', $id, $staff);
                $pdo->commit();
            } catch (PDOException $e) {
                if (($e->errorInfo[1] ?? null) !== 1062) throw $e;
                $pdo->rollBack();
                out(['error' => 'This Login ID is already in use. To link an existing employee login, enter its current password.'], 409);
            }
            out(['ok' => true, 'username' => $username]);

        case 'save': // batch of upserts / deletes: {ops:[{ent,id,data}|{ent,id,del:true}]}
            post(); $in = body(); $ops = $in['ops'] ?? [];
            if (!is_array($ops) || count($ops) > 2000) out(['error' => 'Bad request'], 400);
            ensureSchema(); $pdo = db(); $pdo->beginTransaction();
            foreach ($ops as $op) {
                $ent = (string) ($op['ent'] ?? ''); $id = (string) ($op['id'] ?? '');
                if (!isset(schema()[$ent]) || !preg_match('/^[A-Za-z0-9_-]{1,64}$/', $id)) { $pdo->rollBack(); out(['error' => 'Bad record'], 400); }
                if (!empty($op['del'])) { if ($ent === 'serviceJobs' && billedJobTaskChanged($id, null)) { $pdo->rollBack(); out(['error' => 'This job has invoiced tasks and cannot be deleted'], 409); } deleteRecord($ent, $id); continue; }
                $data = $op['data'] ?? null; if (!is_array($data)) { $pdo->rollBack(); out(['error' => 'Bad record'], 400); }
                if ($ent === 'serviceJobs' && billedJobTaskChanged($id, $data)) { $pdo->rollBack(); out(['error' => 'An invoiced task cannot be edited or deleted'], 409); }
                saveRecord($ent, $id, $data);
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
