<?php
declare(strict_types=1);
require __DIR__ . '/auth.php';
$nonce = base64_encode(random_bytes(18));
header("Content-Security-Policy: default-src 'none'; script-src 'nonce-$nonce'; style-src 'nonce-$nonce'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
header('Referrer-Policy: no-referrer');
?>
<!doctype html>
<html lang="ja" translate="no">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ホ盾食堂さん用 整形｜専用整形</title>
  <style nonce="<?= $nonce ?>">
    <?php readfile(__DIR__ . '/private.css'); ?>
    h1 { margin: 14px 0 4px; }
    h2 { font-size: 18px; margin: 10px 0; }
    p { margin: 8px 0; }
    .hint { font-size: 14px; color: #536174; }
    .source { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin: 18px 0 8px; }
    .secondary { background: white; color: #344054; border: 1px solid #a5afbe; }
    textarea { white-space: pre; tab-size: 2; }
    #status, #issues { white-space: pre-wrap; }
    #status:not(:empty) { padding: 10px 12px; background: #eef4fa; border-radius: 6px; }
    summary { color: #245493; cursor: pointer; }
    details { margin: 12px 0; }
    #applyButton { background: #12634e; }
    @media (max-width: 600px) { main { padding: 16px; } .actions button { flex-grow: 1; } }
  </style>
</head>
<body>
<main class="writer-main">
  <a href="index.php">専用整形へ戻る</a>
  <h1>ホ盾食堂さん用 整形</h1>
  <h2>アドリブ番号をキャラ別に振り直す</h2>
  <p>「＊」の素材番号を先頭に移し、OS・YUなどの英字ごとに1から振り直します。特典を含む全トラックをまとめて入れてください。</p>
  <p class="hint">例　＊足音OS2-1 → ＊OS1　足音<br>同じ番号を使うループも「ループ：OS1足音」にそろえます。</p>
  <p>ループ指示の閉じ括弧を全角の「）」にそろえ、空白行が2行以上続くところは1行だけ残します。</p>
  <p>「＝」で囲まれた見出しからタイトルや括弧内の補足を除き、上下の区切り線と「トラック９」「トラック特典」などの3行に整えます。番号の全角・半角は元のままです。</p>
  <div class="source">
    <label for="scriptInput">台本を貼り付けるか、ファイルを読み込んでください。</label>
    <input id="file" type="file" accept=".txt,.docx,.doc" hidden autocomplete="off">
    <button type="button" id="chooseFile" class="secondary">Word・TXTを読み込む</button>
  </div>
  <textarea id="scriptInput" rows="14" spellcheck="false" autocomplete="off" wrap="off"></textarea>
  <p class="hint">ブラウザ内で処理し、自動保存はしません。Wordは本文のテキストだけを読み込みます。元ファイルは変更しません。</p>
  <div class="actions">
    <button id="previewButton" type="button">変更内容を確認</button>
    <button id="undoButton" type="button" class="secondary" disabled>元に戻す</button>
    <button id="copyButton" type="button" class="secondary">台本をコピー</button>
    <button id="downloadButton" type="button" class="secondary" disabled>整形済みTXTを保存</button>
  </div>
  <p id="status" role="status"></p>
  <p id="issues" role="alert"></p>
  <section id="previewSection" hidden>
    <div id="numberPreview">
      <h2>番号の対応表</h2>
      <textarea id="mapping" rows="7" readonly wrap="off" aria-label="番号の対応表"></textarea>
      <details open>
        <summary>番号・表記を変更する行を確認</summary>
        <textarea id="changeList" rows="10" readonly wrap="off" aria-label="変更一覧"></textarea>
      </details>
    </div>
    <details id="headingPreview">
      <summary>トラック見出しの変更を確認（整形前の行番号）</summary>
      <textarea id="headingList" rows="12" readonly wrap="off" aria-label="トラック見出しの変更一覧"></textarea>
    </details>
    <details id="blankPreview">
      <summary>空白行を詰める箇所を確認（整形前の行番号）</summary>
      <textarea id="blankList" rows="6" readonly wrap="off" aria-label="空白行の変更一覧"></textarea>
    </details>
    <div class="actions">
      <button id="applyButton" type="button">台本に適用する</button>
      <button id="cancelButton" type="button" class="secondary">キャンセル</button>
    </div>
  </section>
</main>
<script nonce="<?= $nonce ?>"><?php readfile(__DIR__ . '/track-merge/formatter.js'); ?></script>
<script nonce="<?= $nonce ?>"><?php readfile(__DIR__ . '/track-merge/word.js'); ?></script>
<script nonce="<?= $nonce ?>"><?php readfile(__DIR__ . '/writer-hotate/formatter.js'); ?></script>
<script nonce="<?= $nonce ?>"><?php readfile(__DIR__ . '/writer-hotate/app.js'); ?></script>
</body>
</html>
