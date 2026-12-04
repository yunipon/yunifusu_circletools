<?php require __DIR__ . '/auth.php'; ?>
<!doctype html>
<html lang="ja">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>専用整形</title><link rel="stylesheet" href="private.css"></head>
<body><main>
<h1>専用整形</h1>
<p>ライター別の整形ページをここに追加していきます。</p>
<p>現在、登録されているページはありません。</p>
<form method="post" action="index.php"><input type="hidden" name="action" value="logout"><input type="hidden" name="csrf" value="<?= privateEscape($_SESSION['csrf']) ?>"><button>ログアウト</button></form>
</main></body>
</html>
