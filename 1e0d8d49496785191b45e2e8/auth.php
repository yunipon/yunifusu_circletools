<?php
declare(strict_types=1);

header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");

$configFile = dirname(__DIR__) . '/.private-access.php';
$config = is_file($configFile) ? require $configFile : [];
if (empty($config['password_hash']) || !is_string($config['password_hash'])) {
    http_response_code(503);
    exit('専用ページは準備中です。');
}

$secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
// localhostでの確認以外はHTTPSを必須とする。
$host = parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST);
if (!$secure && !in_array($host, ['localhost', '127.0.0.1', '[::1]'], true)) {
    http_response_code(403);
    exit('HTTPSでアクセスしてください。');
}
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_name('circletools_private');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/',
    'secure' => $secure,
    'httponly' => true,
    'samesite' => 'Strict',
]);
session_start();
if (isset($_SESSION['last_active']) && time() - $_SESSION['last_active'] > 1800) {
    $_SESSION = [];
    session_regenerate_id(true);
}
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $csrf = $_POST['csrf'] ?? '';
    if (!is_string($csrf) || !hash_equals($_SESSION['csrf'], $csrf)) {
        http_response_code(403);
        exit('ページを再読み込みしてお試しください。');
    }
    if (($_POST['action'] ?? '') === 'logout') {
        $_SESSION = [];
        session_regenerate_id(true);
        header('Location: index.php', true, 303);
        exit;
    }
    if (($_POST['action'] ?? '') === 'login') {
        // Cookieを削除しても回避できない、接続元単位の試行制限。
        $rateFile = sys_get_temp_dir() . '/circletools-login-' . hash('sha256', __DIR__ . ($_SERVER['REMOTE_ADDR'] ?? ''));
        $handle = fopen($rateFile, 'c+');
        if (!$handle || !flock($handle, LOCK_EX)) {
            http_response_code(503);
            exit('時間をおいて再度お試しください。');
        }
        $rate = json_decode(stream_get_contents($handle), true) ?: ['since' => time(), 'count' => 0];
        if (time() - $rate['since'] >= 300) $rate = ['since' => time(), 'count' => 0];
        $password = $_POST['password'] ?? '';
        $valid = $rate['count'] < 5 && is_string($password) && strlen($password) <= 256
            && password_verify($password, $config['password_hash']);
        if ($valid) {
            $rate = ['since' => time(), 'count' => 0];
        } else {
            $rate['count']++;
            $error = $rate['count'] >= 5 ? 'ログインを制限しています。5分後にお試しください。' : 'パスワードが違います。';
        }
        rewind($handle);
        ftruncate($handle, 0);
        fwrite($handle, json_encode($rate));
        fflush($handle);
        flock($handle, LOCK_UN);
        fclose($handle);
        if ($valid) {
            session_regenerate_id(true);
            $_SESSION['authenticated'] = true;
            $_SESSION['last_active'] = time();
            header('Location: index.php', true, 303);
            exit;
        }
    }
}

function privateEscape(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

if (empty($_SESSION['authenticated'])) {
    ?>
    <!doctype html>
    <html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>専用ページ ログイン</title><link rel="stylesheet" href="private.css"></head>
    <body><main><h1>専用ページ</h1><p>パスワードを入力してください。</p>
    <?php if ($error !== ''): ?><p role="alert"><?= privateEscape($error) ?></p><?php endif; ?>
    <form method="post" action="index.php"><input type="hidden" name="action" value="login"><input type="hidden" name="csrf" value="<?= privateEscape($_SESSION['csrf']) ?>"><label>パスワード<input type="password" name="password" autocomplete="current-password" required maxlength="256"></label><button>ログイン</button></form>
    </main></body></html>
    <?php
    exit;
}
$_SESSION['last_active'] = time();
