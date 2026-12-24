<?php
declare(strict_types=1);
require __DIR__ . '/auth.php';

// 認証後のページに必要なコードだけを埋め込み、ファイル選択後の通信を許可しない。
$nonce = base64_encode(random_bytes(18));
header("Content-Security-Policy: default-src 'none'; script-src 'nonce-$nonce'; style-src 'nonce-$nonce'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
header('Referrer-Policy: no-referrer');
?>
<!doctype html>
<html lang="ja" translate="no">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>トラック別台本の結合・見出し統一｜専用整形</title>
  <style nonce="<?= $nonce ?>">
    <?php readfile(__DIR__ . '/private.css'); ?>
    <?php readfile(__DIR__ . '/track-merge/style.css'); ?>
  </style>
</head>
<body>
<main class="writer-main">
  <nav><a href="index.php">専用整形へ戻る</a><span>ブラウザ内で処理・自動保存なし</span></nav>
  <h1>トラック別台本の結合・見出し統一</h1>
  <div class="intro">
    <p>トラック番号順に並べ、見出しからタイトルを取り除きます。<br>
      本文のセリフ・ト書き・空白・改行はそのまま残します。</p>
    <pre aria-label="統一後の見出し例">＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
トラック01
＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝</pre>
  </div>

  <section aria-labelledby="input-title">
    <div class="section-heading">
      <h2 id="input-title">1. ファイルを選ぶ</h2>
      <button id="demo" class="text-button" type="button">サンプルで試す</button>
    </div>
    <div id="dropzone">
      <p>TXTとWordをここにドロップできます。</p>
      <p><strong>TXTがあればTXTだけ</strong>を使い、TXTがなければWord（.docx・.doc）の本文を読み込みます。</p>
      <div class="actions">
        <button id="choose-files" type="button">ファイルを選ぶ</button>
        <button id="choose-folder" type="button" class="secondary">フォルダを選ぶ</button>
      </div>
      <input id="files" type="file" accept=".txt,.doc,.docx" multiple autocomplete="off" hidden>
      <input id="folder" type="file" webkitdirectory multiple autocomplete="off" hidden>
    </div>
    <p class="help">1ファイルにつき1トラック。1ファイル20MB、合計80MBまで。元ファイルは変更しません。</p>
    <p id="import-status" class="help" role="status"></p>
    <p id="word-note" class="help" hidden>Wordの段落・手動改行は改行に変換します。文字の装飾や画像、ヘッダー・フッターは含みません。保存前にプレビューをご確認ください。</p>
  </section>

  <section aria-labelledby="review-title">
    <div class="section-heading">
      <h2 id="review-title">2. 見出しを確認 <span id="count"></span></h2>
      <button id="clear" class="text-button" type="button" disabled>すべて外す</button>
    </div>
    <p id="empty-state">読み込んだ台本の番号と、置き換える見出しがここに並びます。</p>
    <div id="file-list"></div>
    <label class="check-option"><input id="allow-gaps" type="checkbox" autocomplete="off">トラック番号の欠番を許可する</label>
    <p class="help">同じ番号が複数ある場合は結合できません。見出しがない場合は、本文をすべて残して先頭に追加できます。</p>
  </section>

  <section aria-labelledby="output-title">
    <h2 id="output-title">3. 本文を検証して保存</h2>
    <div class="save-row">
      <label for="output-name">保存ファイル名<input id="output-name" type="text" value="台本_統合.txt" autocomplete="off" spellcheck="false"></label>
      <button id="prepare" type="button" disabled>結合・本文を検証</button>
    </div>
    <p class="help">UTF-8（BOM付き）で保存します。ファイル間に直前のファイルと同じ形式の改行を2つ追加します。</p>
    <p id="result-status" class="result-status" role="status">ファイルの選択を待っています。</p>
    <div id="downloads" class="actions" hidden>
      <button id="download" type="button">統合TXTを保存</button>
      <button id="download-report" class="secondary" type="button">検証レポートを保存（JSON）</button>
    </div>
    <details id="preview-section" hidden>
      <summary>統合後の台本を確認</summary>
      <p class="help">プレビューは読み取り専用です。保存には検証済みのデータを使います。</p>
      <textarea id="preview" rows="14" readonly wrap="off" autocomplete="off" spellcheck="false" aria-label="統合後の台本"></textarea>
    </details>
  </section>
  <noscript>この機能を使うにはJavaScriptを有効にしてください。</noscript>
</main>
<script nonce="<?= $nonce ?>"><?php readfile(__DIR__ . '/track-merge/formatter.js'); ?></script>
<script nonce="<?= $nonce ?>"><?php readfile(__DIR__ . '/track-merge/word.js'); ?></script>
<script nonce="<?= $nonce ?>"><?php readfile(__DIR__ . '/track-merge/app.js'); ?></script>
</body>
</html>
