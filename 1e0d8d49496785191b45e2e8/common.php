<?php require __DIR__ . '/auth.php'; ?>
<!doctype html>
<html lang="ja">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>共通処理</title><link rel="stylesheet" href="private.css"><script src="common.js" defer></script></head>
<body><main class="writer-main">
<a href="index.php">専用整形へ戻る</a>
<h1>共通処理</h1>
<label for="scriptInput">台本</label>
<textarea id="scriptInput" rows="16" spellcheck="false"></textarea>
<section><h2>長いト書きのチェック</h2>
<p>32文字以上のト書きを一覧にします。行頭の空白は除き、記号・行内の空白も文字数に含めます。台本は変更しません。</p>
<p>対象：◆・■・◇・□・※・＊・//・括弧で始まる行。トラック名・区切り線・%%%コメント内は対象外です。</p>
<button id="checkDirectionsButton">32文字以上のト書きを確認</button>
<p id="status" role="status"></p>
<label for="directionResults">チェック結果（検索用にコピーできます）</label>
<textarea id="directionResults" rows="12" readonly></textarea>
</section>
</main></body></html>
