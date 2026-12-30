<?php require __DIR__ . '/auth.php'; ?>
<!doctype html>
<html lang="ja">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>専用整形</title><link rel="stylesheet" href="private.css"></head>
<body><main>
<h1>専用整形</h1>
<h2>共通処理</h2>
<ul>
  <li><a href="common.php">共通処理を開く</a></li>
  <li><a href="track-merge.php">トラック別台本の結合・見出し統一（TXT・Word）</a></li>
</ul>
<h2>ライター別</h2>
<p>ライター別の整形ページを選んでください。</p>
<ul>
  <li><a href="writer-37.php">37級犬築士さん</a></li>
  <li><a href="writer-hotate.php">ホ盾食堂さん</a></li>
</ul>
<form method="post" action="index.php"><input type="hidden" name="action" value="logout"><input type="hidden" name="csrf" value="<?= privateEscape($_SESSION['csrf']) ?>"><button>ログアウト</button></form>
</main></body>
</html>
