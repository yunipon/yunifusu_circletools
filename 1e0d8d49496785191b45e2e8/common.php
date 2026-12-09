<?php require __DIR__ . '/auth.php'; ?>
<!doctype html>
<html lang="ja">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>共通処理</title><link rel="stylesheet" href="private.css"><script src="common.js?v=<?= filemtime(__DIR__ . '/common.js') ?>" defer></script></head>
<body><main class="writer-main">
<a href="index.php">専用整形へ戻る</a>
<h1>共通処理</h1>
<label for="scriptInput">台本</label>
<textarea id="scriptInput" rows="16" spellcheck="false"></textarea>
<section><h2>音声位置の補完</h2>
<p>話者タグ直後の指示部分に音声指定がない場合、そのキャラの直前の指定を話者タグの次行に追加します。演技指示と音声指示の順序は変更しません。トラックをまたいだ補完や、セリフ開始後の位置指定の先取りはしません。</p>
<div class="actions"><button id="previewAudioCompletion">音声位置の補完を確認</button><button id="undoAudioCompletion" disabled>補完を元に戻す</button></div>
<p id="audioCompletionStatus" role="status"></p>
<section id="audioCompletionPreview" hidden><h3>補完内容・要確認箇所</h3>
<textarea id="audioCompletionList" rows="12" readonly aria-label="音声位置の補完一覧"></textarea>
<p>候補の位置指示を追加してOKですか？ 要確認箇所は変更せず残します。</p>
<div class="actions"><button id="applyAudioCompletion">補完を適用する</button><button id="cancelAudioCompletion">キャンセル</button></div>
</section></section>
<section><h2>音声・演技の順序を統一</h2>
<p>「□演技：」のすぐ次の行が「◇音声：」の場合だけ入れ替えます。空白行・セリフ・ほかの指示はまたぎません。</p>
<div class="actions"><button id="previewAudioOrder">音声・演技の順序を確認</button><button id="undoAudioOrder" disabled>並べ替えを元に戻す</button></div>
<p id="audioOrderStatus" role="status"></p>
<section id="audioOrderPreview" hidden><h3>変更一覧</h3><textarea id="audioOrderList" rows="10" readonly aria-label="音声と演技の並べ替え一覧"></textarea>
<p>この順序に並べ替えてOKですか？</p><div class="actions"><button id="applyAudioOrder">並べ替えを適用する</button><button id="cancelAudioOrder">キャンセル</button></div></section>
</section>
<section><h2>長いト書きのチェック</h2>
<p>32文字以上のト書きを一覧にします。行頭の空白は除き、記号・行内の空白も文字数に含めます。台本は変更しません。</p>
<p>対象：◆・■・◇・□・※・＊・//・括弧で始まる行。トラック名・区切り線・%%%コメント内は対象外です。</p>
<button id="checkDirectionsButton">32文字以上のト書きを確認</button>
<p id="status" role="status"></p>
<label for="directionResults">チェック結果（検索用にコピーできます）</label>
<textarea id="directionResults" rows="12" readonly></textarea>
</section>
</main></body></html>
