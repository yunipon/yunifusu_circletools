<?php require __DIR__ . '/auth.php'; ?>
<!doctype html>
<html lang="ja">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>37級犬築士さん用 整形</title><link rel="stylesheet" href="private.css"><script src="writer-37.js" defer></script></head>
<body><main class="writer-main">
<a href="index.php">専用整形へ戻る</a>
<h1>37級犬築士さん用 整形</h1>
<p>＊行の数字を半角にし、＊直後の空白と「演技」を削除、秒数の前を全角スペース1つにそろえます。回数は次行の「■編集：○回ループ」へ移し、その下に空白行を1行入れます。</p>
<label for="scriptInput">台本</label>
<textarea id="scriptInput" rows="16" spellcheck="false"></textarea>
<div class="actions"><button id="previewButton">変更内容を確認</button><button id="undoButton" disabled>元に戻す</button><button id="copyButton">台本をコピー</button></div>
<p id="status" role="status"></p>
<section id="previewSection" hidden><h2>変更一覧</h2><textarea id="changeList" rows="12" readonly aria-label="変更一覧"></textarea><p>この内容で置換してOKですか？</p><div class="actions"><button id="applyButton">適用する</button><button id="cancelButton">キャンセル</button></div></section>
</main></body></html>
