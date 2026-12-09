<?php $pageTitle = "キャラクター位置タイムライン"; ?>

<!DOCTYPE html>
<html lang="ja">
<head>
  <?php include __DIR__ . '/../header.php'; ?>
  <link rel="stylesheet" href="../character-timeline.css?v=<?php echo filemtime(__DIR__ . '/../character-timeline.css'); ?>">
</head>
<body>
  <?php include __DIR__ . '/../menu.php'; ?>
  <main class="app-shell">
    <header class="page-header">
      <div>
        <p class="eyebrow">SUB TOOL</p>
        <h1>キャラクター配置タイムライン</h1>
        <p class="lead">複数人台本を解析し、通常発話・同時発話・ループ/BGVと音声位置を上から下へ表示します。</p>
      </div>
      <span class="local-note">解析はブラウザ内のみ</span>
    </header>

    <section class="input-panel">
      <label for="scriptInput">台本を貼り付け</label>
      <textarea id="scriptInput" spellcheck="false" placeholder="複数人の台本を貼り付けてください"></textarea>
      <div class="actions">
        <button type="button" id="analyzeBtn" class="primary">タイムライン生成</button>
        <button type="button" id="sampleBtn">サンプルを入力</button>
        <button type="button" id="clearBtn">クリア</button>
      </div>
    </section>

    <section id="resultArea" class="results" hidden>
      <div id="summary" class="summary-grid"></div>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>トラック概要</h2>
            <p>各トラック内にある「◇音声」の左右位置指定を数えます。</p>
          </div>
        </div>
        <div id="overview" class="overview-wrap"></div>
      </section>

      <section class="panel timeline-panel">
        <div class="panel-heading timeline-heading">
          <div>
            <h2>台本・タイムライン比較</h2>
            <p>横軸は音声位置です。色＝キャラクター、濃さ＝距離、↑↓＝上下、斜線＝ループ/BGVを表します。</p>
          </div>
          <div class="timeline-controls">
            <div id="characterLegend" class="legend character-legend" aria-label="キャラクター色の凡例"></div>
            <label class="track-picker">表示トラック
              <select id="trackSelect"></select>
            </label>
          </div>
        </div>
        <div id="positionTracker" class="position-tracker" hidden></div>
        <details id="positionMapPanel" class="position-map-panel" open>
          <summary>立ち位置マップ（試作）</summary>
          <label class="map-control">表示方式<select id="positionMapMode"><option value="characters">キャラクターを移動</option><option value="listener">主人公を回転</option></select></label>
          <label id="positionMapAnchorControl" class="map-control" hidden>基準キャラ<select id="positionMapAnchor"></select></label>
          <label id="positionMapLookaheadControl" class="map-control" hidden><input type="checkbox" id="positionMapLookahead"> 先取り補正（試作）</label>
          <p class="position-map-help">先取り補正は初期オフです。《状況：主人公が振り返る》の行から、同じトラックの次の位置指示にある方向だけを先取りします。距離・上下は維持します。未登場キャラは先に表示しません。</p>
          <p id="positionMapCaption" class="position-map-caption"></p>
          <svg id="positionMap" viewBox="0 0 300 300" role="img" aria-label="マイクを中心としたキャラクターの立ち位置">
            <circle cx="150" cy="150" r="119" class="map-distance-ring"/>
            <circle cx="150" cy="150" r="95" class="map-distance-ring"/>
            <circle cx="150" cy="150" r="71" class="map-distance-ring"/>
            <text id="mapFrontLabel" x="150" y="14" class="map-axis">正面</text><text id="mapRearLabel" x="150" y="295" class="map-axis">背後</text>
            <text id="mapLeftLabel" x="12" y="154" class="map-axis">左</text><text id="mapRightLabel" x="288" y="154" class="map-axis">右</text>
            <g id="mapHead" class="map-head"><ellipse cx="150" cy="151" rx="33" ry="40"/><ellipse cx="115" cy="151" rx="5" ry="11"/><ellipse cx="185" cy="151" rx="5" ry="11"/><path d="M141 114 L150 103 L159 114"/><path d="M135 139 Q140 135 145 139 M155 139 Q160 135 165 139" fill="none"/><text x="150" y="169" class="map-axis">MIC</text></g>
            <g id="positionMapCharacters"></g>
          </svg>
          <p class="position-map-help">鼻の向きが正面。距離は頭からの間隔、上下は↑↓。薄い顔は待機、点線の輪はループ。同じトラック内で最後の出番を終えた顔は消えます。線の先が指定位置です。主人公回転では基準キャラを上側に固定します（距離は変化します）。各キャラは最後の位置指定をそのまま使用します。</p>
        </details>
        <p style="font-size: 12px; color: #667085;">SEは右端に最大4列で表示し、空いた列を再利用します。S番号をクリックすると全文・範囲を表示します。4列に収まらないSEは「＋件数」から確認できます。「ここから／中断／再開／ここまで」付きの◆SEのみ対象です。</p>
        <div id="timeline" class="timeline-wrap"></div>
      </section>

      <section id="warningPanel" class="warning-panel" hidden>
        <h2>判定上の注意</h2>
        <ul id="warningList"></ul>
      </section>
    </section>
  </main>
  <?php include __DIR__ . '/../footer.php'; ?>
  <script src="../script-tool/character-timeline.js?v=<?php echo filemtime(__DIR__ . '/../script-tool/character-timeline.js'); ?>"></script>
</body>
</html>
