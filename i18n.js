/* Cealin 全站多语言（i18n）：原生 ES5 + 内联字典，零外部依赖
 * 支持：简体中文（默认）/ English / 日本語 / 한국어 / Español
 * 用法：
 *   1) 静态文案 → 在元素上加 data-i18n="key"（文本）、data-i18n-ph="key"（placeholder）、
 *      data-i18n-title="key"（title 属性）、data-i18n-aria="key"（aria-label）
 *   2) 动态文案 → JS 中调用 window.cealinT('key', { n: 1 })
 *   3) 文本由 JS 生成、需要随语言刷新的模块 → window.cealinOnLangChange(function (code) { ... })
 * 语言选择保存在 localStorage（键 cealin_lang），全站页面共享。
 */
(function (w, d) {
  'use strict';

  var STORE_KEY = 'cealin_lang';
  var DEFAULT_LANG = 'zh';

  var LANGS = [
    { code: 'zh', label: '简体中文', short: '中文', html: 'zh-CN' },
    { code: 'en', label: 'English', short: 'EN', html: 'en' },
    { code: 'ja', label: '日本語', short: '日本語', html: 'ja' },
    { code: 'ko', label: '한국어', short: '한국어', html: 'ko' },
    { code: 'es', label: 'Español', short: 'ES', html: 'es' }
  ];

  var DICT = {
    /* ---------- 页面标题 ---------- */
    'title.guest': { zh: '游客界面 - 新林元素网', en: 'Guest area - Cealin', ja: 'ゲストページ - Cealin', ko: '게스트 페이지 - Cealin', es: 'Área de invitado - Cealin' },
    'title.admin': { zh: '管理员界面 - 新林元素网', en: 'Admin - Cealin', ja: '管理者ページ - Cealin', ko: '관리자 페이지 - Cealin', es: 'Administración - Cealin' },
    'title.chat': { zh: '聊天室 - 新林元素网', en: 'Chat room - Cealin', ja: 'チャットルーム - Cealin', ko: '채팅방 - Cealin', es: 'Sala de chat - Cealin' },
    'title.project': { zh: '项目 - 新林元素网', en: 'Projects - Cealin', ja: 'プロジェクト - Cealin', ko: '프로젝트 - Cealin', es: 'Proyectos - Cealin' },
    'title.platform': { zh: '平台 - 新林元素网', en: 'Platform - Cealin', ja: 'プラットフォーム - Cealin', ko: '플랫폼 - Cealin', es: 'Plataforma - Cealin' },
    'title.settings': { zh: '设置 - 新林元素网', en: 'Settings - Cealin', ja: '設定 - Cealin', ko: '설정 - Cealin', es: 'Ajustes - Cealin' },
    'title.notice': { zh: '公告管理 - 新林元素网', en: 'Manage notices - Cealin', ja: 'お知らせ管理 - Cealin', ko: '공지사항 관리 - Cealin', es: 'Gestionar anuncios - Cealin' },
    'title.suggestion': { zh: '建议 - 新林元素网', en: 'Feedback - Cealin', ja: 'ご意見 - Cealin', ko: '의견 - Cealin', es: 'Sugerencias - Cealin' },
    'title.account': { zh: '账号 - 新林元素网', en: 'Account - Cealin', ja: 'アカウント - Cealin', ko: '계정 - Cealin', es: 'Cuenta - Cealin' },
    'title.mine': { zh: '我的 - 新林元素网', en: 'Me - Cealin', ja: 'マイページ - Cealin', ko: '내 정보 - Cealin', es: 'Mi cuenta - Cealin' },
    'title.download': { zh: '下载 - 新林元素网', en: 'Download - Cealin', ja: 'ダウンロード - Cealin', ko: '다운로드 - Cealin', es: 'Descargas - Cealin' },

    /* ---------- 导航与通用 ---------- */
    'brand.name': { zh: '新林元素网', en: 'Cealin', ja: 'Cealin', ko: 'Cealin', es: 'Cealin' },
    'video.title': { zh: '视频', en: 'Videos', ja: '動画', ko: '동영상', es: 'Videos' },
    'video.sub': { zh: '影像与短片', en: 'Clips and short videos', ja: '映像とショート', ko: '영상과 숏폼', es: 'Clips y vídeos cortos' },
    'nav.video': { zh: '视频', en: 'Videos', ja: '動画', ko: '동영상', es: 'Videos' },
    'nav.home': { zh: '首页', en: 'Home', ja: 'ホーム', ko: '홈', es: 'Inicio' },
    'nav.project': { zh: '项目', en: 'Projects', ja: 'プロジェクト', ko: '프로젝트', es: 'Proyectos' },
    'nav.platform': { zh: '平台', en: 'Platform', ja: 'プラットフォーム', ko: '플랫폼', es: 'Plataforma' },
    'nav.chat': { zh: '聊天室', en: 'Chat', ja: 'チャット', ko: '채팅방', es: 'Chat' },
    'nav.suggestion': { zh: '建议', en: 'Feedback', ja: 'ご意見', ko: '의견', es: 'Sugerencias' },
    'nav.notice': { zh: '公告', en: 'Notices', ja: 'お知らせ', ko: '공지사항', es: 'Anuncios' },
    'nav.mine': { zh: '我的', en: 'Me', ja: 'マイページ', ko: '내 정보', es: 'Mi cuenta' },
    'nav.download': { zh: '下载', en: 'Downloads', ja: 'ダウンロード', ko: '다운로드', es: 'Descargas' },
    'nav.settingsTitle': { zh: '设置', en: 'Settings', ja: '設定', ko: '설정', es: 'Ajustes' },
    'nav.settings': { zh: '设置', en: 'Settings', ja: '設定', ko: '설정', es: 'Ajustes' },
    'nav.game': { zh: '游戏', en: 'Games', ja: 'ゲーム', ko: '게임', es: 'Juegos' },
    'title.game': { zh: '游戏 - 新林元素网', en: 'Games - Cealin', ja: 'ゲーム - Cealin', ko: '게임 - Cealin', es: 'Juegos - Cealin' },

    /* ---------- 单机游戏：霓虹打砖块 ---------- */
    'game.title': { zh: '霓虹打砖块', en: 'Neon Breakout', ja: 'ネオン・ブロック崩し', ko: '네온 브레이크아웃', es: 'Neón Breakout' },
    'game.sub': { zh: '单机小游戏 · 纯本地运行，不联网、不可联机', en: 'Offline mini game · runs locally, no network, no multiplayer', ja: 'オフラインのミニゲーム · ローカル動作、通信なし', ko: '오프라인 미니 게임 · 로컬 실행, 네트워크 없음', es: 'Minijuego sin conexión · se ejecuta localmente, sin red' },
    'game.score': { zh: '得分', en: 'Score', ja: 'スコア', ko: '점수', es: 'Puntos' },
    'game.level': { zh: '关卡', en: 'Level', ja: 'レベル', ko: '레벨', es: 'Nivel' },
    'game.lives': { zh: '生命', en: 'Lives', ja: 'ライフ', ko: '생명', es: 'Vidas' },
    'game.best': { zh: '最高分', en: 'Best', ja: 'ベスト', ko: '최고점', es: 'Récord' },
    'game.start': { zh: '开始游戏', en: 'Start', ja: 'スタート', ko: '시작', es: 'Jugar' },
    'game.pause': { zh: '暂停', en: 'Pause', ja: '一時停止', ko: '일시정지', es: 'Pausa' },
    'game.resume': { zh: '继续', en: 'Resume', ja: '再開', ko: '계속', es: 'Continuar' },
    'game.restart': { zh: '重新开始', en: 'Restart', ja: 'やり直す', ko: '다시 시작', es: 'Reiniciar' },
    'game.playAgain': { zh: '再来一局', en: 'Play again', ja: 'もう一度', ko: '다시 하기', es: 'Otra vez' },
    'game.soundOn': { zh: '音效开', en: 'Sound on', ja: 'サウンド ON', ko: '소리 켬', es: 'Sonido activo' },
    'game.soundOff': { zh: '音效关', en: 'Sound off', ja: 'サウンド OFF', ko: '소리 끔', es: 'Sonido apagado' },
    'game.hint': { zh: '鼠标移动 / 手指拖动 / ← → 控制挡板；空格或 Esc 暂停', en: 'Move the mouse, drag with a finger, or press ← → ; Space or Esc pauses', ja: 'マウス移動・指でドラッグ・← → でパドル操作。スペース / Esc で一時停止', ko: '마우스 이동 · 손가락 드래그 · ← → 로 패들 조작, 스페이스 / Esc 일시정지', es: 'Mueve el ratón, arrastra con el dedo o usa ← → ; Espacio o Esc pausa' },
    'game.readyDesc': { zh: '用挡板接住小球打光全部砖块，清屏后进入下一关且球速加快；接住掉落的道具可获得「挡板加宽」与「多球」。得分与排行只保存在本机。', en: 'Bounce the ball with the paddle and clear every brick; clearing a level raises the ball speed. Catch the falling power-ups for a wider paddle and multi-ball. Scores stay on this device only.', ja: 'パドルでボールを打ち返してブロックを全部消すと次のレベルへ進み、球速が上がります。落ちてくるアイテムを取るとパドル拡張やマルチボールが発生。記録はこの端末のみに保存されます。', ko: '패들로 공을 받아 모든 벽돌을 없애면 다음 레벨로 넘어가고 공 속도가 빨라집니다. 떨어지는 아이템을 받으면 패들 확장과 멀티볼이 발동합니다. 점수는 이 기기에만 저장됩니다.', es: 'Golpea con la pala y elimina todos los ladrillos; al limpiar el nivel la bola acelera. Atrapa los objetos para pala ancha y multi-bola. Las puntuaciones solo se guardan en este dispositivo.' },
    'game.pausedTitle': { zh: '已暂停', en: 'Paused', ja: '一時停止中', ko: '일시정지', es: 'En pausa' },
    'game.pausedDesc': { zh: '按空格或点「继续」回到游戏', en: 'Press Space or hit Resume to continue', ja: 'スペースか「再開」で戻れます', ko: '스페이스나 "계속"을 눌러 재개하세요', es: 'Pulsa Espacio o «Continuar» para volver' },
    'game.overTitle': { zh: '游戏结束', en: 'Game over', ja: 'ゲームオーバー', ko: '게임 종료', es: 'Fin del juego' },
    'game.newRecord': { zh: '新纪录', en: 'New record', ja: '新記録', ko: '신기록', es: 'Nuevo récord' },
    'game.finalScore': { zh: '本局得分', en: 'Final score', ja: '今回のスコア', ko: '이번 점수', es: 'Puntuación' },
    'game.reachLevel': { zh: '到达第 {n} 关', en: 'reached level {n}', ja: 'レベル {n} 到達', ko: '레벨 {n} 도달', es: 'nivel {n}' },
    'game.levelUp': { zh: '第 {n} 关', en: 'Level {n}', ja: 'レベル {n}', ko: '레벨 {n}', es: 'Nivel {n}' },
    'game.board': { zh: '本机排行 TOP 5', en: 'Local top 5', ja: 'この端末のトップ5', ko: '이 기기 TOP 5', es: 'Top 5 local' },
    'game.boardEmpty': { zh: '还没有记录，先玩一局吧', en: 'No records yet — play a round', ja: '記録はまだありません', ko: '기록이 없습니다. 한 판 해보세요', es: 'Aún sin registros: juega una ronda' },
    'game.colRank': { zh: '#', en: '#', ja: '#', ko: '#', es: '#' },
    'game.colScore': { zh: '分数', en: 'Score', ja: 'スコア', ko: '점수', es: 'Puntos' },
    'game.colDate': { zh: '日期', en: 'Date', ja: '日付', ko: '날짜', es: 'Fecha' },

    /* ---------- 3D 山地速降单车 ---------- */
    'nav.bike': { zh: '单车', en: 'Bike', ja: 'バイク', ko: '바이크', es: 'Bici' },
    'title.bike': { zh: '单车 - 新林元素网', en: 'Bike - Cealin', ja: 'バイク - Cealin', ko: '바이크 - Cealin', es: 'Bici - Cealin' },
    'bike.title': { zh: '山地速降', en: 'Mountain Downhill', ja: 'マウンテン・ダウンヒル', ko: '마운틴 다운힐', es: 'Descenso de montaña' },
    'bike.sub': { zh: '低多边形 3D 速降 · 真实刚体物理 · 纯单机不联机', en: 'Low-poly 3D downhill · real rigid-body physics · offline only, no multiplayer', ja: 'ローポリ3Dダウンヒル · 本格的な剛体物理 · 完全オフライン', ko: '로우폴리 3D 다운힐 · 실제 강체 물리 · 완전 오프라인', es: 'Descenso 3D low-poly · física de cuerpo rígido · solo sin conexión' },
    'bike.time': { zh: '用时', en: 'Time', ja: 'タイム', ko: '기록', es: 'Tiempo' },
    'bike.best': { zh: '最佳用时', en: 'Best', ja: 'ベスト', ko: '최고 기록', es: 'Mejor' },
    'bike.speed': { zh: '速度', en: 'Speed', ja: '速度', ko: '속도', es: 'Velocidad' },
    'bike.dist': { zh: '里程', en: 'Distance', ja: '距離', ko: '거리', es: 'Distancia' },
    'bike.trick': { zh: '特技分', en: 'Tricks', ja: 'トリック', ko: '트릭', es: 'Trucos' },
    'bike.crashCount': { zh: '摔倒', en: 'Crashes', ja: '転倒', ko: '넘어짐', es: 'Caídas' },
    'bike.cp': { zh: '检查点', en: 'Checkpoint', ja: 'チェックポイント', ko: '체크포인트', es: 'Control' },
    'bike.surf': { zh: '路面', en: 'Surface', ja: '路面', ko: '노면', es: 'Firme' },
    'bike.start': { zh: '开始下坡', en: 'Start run', ja: 'スタート', ko: '출발', es: 'Empezar' },
    'bike.pause': { zh: '暂停', en: 'Pause', ja: '一時停止', ko: '일시정지', es: 'Pausa' },
    'bike.resume': { zh: '继续', en: 'Resume', ja: '再開', ko: '계속', es: 'Continuar' },
    'bike.restart': { zh: '重新开始', en: 'Restart', ja: 'やり直す', ko: '다시 시작', es: 'Reiniciar' },
    'bike.playAgain': { zh: '再冲一次', en: 'Ride again', ja: 'もう一度', ko: '다시 도전', es: 'Otra bajada' },
    'bike.hint': { zh: 'W 油门 / S 刹车 / ↑ 前倾 / ↓ 后仰抬前轮 / A D 或 ← → 转向与空中旋转 / 空格 兔跳 / R 复位 / Esc 暂停', en: 'W throttle / S brake / up arrow lean forward / down arrow lean back to lift the front wheel / A D or arrows steer and spin / space hop / R reset / Esc pause', ja: 'W アクセル / S ブレーキ / ↑ 前傾 / ↓ 後傾で前輪を上げる / A D または ← → 操舵と回転 / Space ホップ / R リセット / Esc 一時停止', ko: 'W 가속 / S 브레이크 / ↑ 앞으로 / ↓ 뒤로 젖혀 앞바퀴 들기 / A D 또는 화살표 조향·회전 / Space 홉 / R 리셋 / Esc 일시정지', es: 'W gas / S freno / flecha arriba inclinarse adelante / flecha abajo inclinarse atrás para levantar la rueda / A D o flechas girar y rotar / espacio salto / R reiniciar / Esc pausa' },
    'bike.readyTitle': { zh: '准备下坡', en: 'Ready to drop in', ja: 'スタート準備', ko: '출발 준비', es: 'Listo para bajar' },
    'bike.readyDesc': { zh: '半山腰开闸，顺着 1.4 公里的土路冲到底。压住车身、抓准落点，摔一次就要重新推车上路。', en: 'Drop in from the ridge and bomb 1.4 km of dirt to the bottom. Hold the line, land clean — a crash costs you time.', ja: '尾根から飛び込み、1.4kmのダートを駆け下りる。姿勢を保ち、着地を決めよう。転倒はタイムロス。', ko: '능선에서 출발해 1.4km 흙길을 내려갑니다. 자세를 잡고 착지하세요. 넘어지면 시간이 늘어납니다.', es: 'Sal desde la cresta y baja 1,4 km de tierra. Mantén la trazada y aterriza limpio: una caída cuesta tiempo.' },
    'bike.pausedTitle': { zh: '已暂停', en: 'Paused', ja: '一時停止中', ko: '일시정지됨', es: 'En pausa' },
    'bike.pausedDesc': { zh: '按 Esc 或下面的按钮继续下坡。', en: 'Press Esc or the button below to keep riding.', ja: 'Esc または下のボタンで再開します。', ko: 'Esc 또는 아래 버튼으로 계속합니다.', es: 'Pulsa Esc o el botón para seguir.' },
    'bike.finishTitle': { zh: '到达终点', en: 'Finish line', ja: 'ゴール', ko: '결승선', es: 'Meta' },
    'bike.finishDesc': { zh: '成绩已保存在本机浏览器，不会上传。', en: 'Saved on this device only — nothing is uploaded.', ja: '記録はこの端末にのみ保存されます。', ko: '기록은 이 기기에만 저장됩니다.', es: 'Guardado solo en este dispositivo.' },
    'bike.checkpoint': { zh: '检查点', en: 'Checkpoint', ja: 'チェックポイント', ko: '체크포인트', es: 'Control' },
    'bike.crashed': { zh: '摔车了！回到最近检查点', en: 'You crashed — back to the last checkpoint', ja: '転倒！最寄りのチェックポイントへ', ko: '넘어졌습니다 — 마지막 체크포인트로', es: '¡Caída! Vuelves al último control' },
    'bike.resetDone': { zh: '已回到检查点', en: 'Reset to checkpoint', ja: 'チェックポイントに戻りました', ko: '체크포인트로 복귀', es: 'Vuelto al control' },
    'bike.trickFlip': { zh: '空翻', en: 'flip', ja: 'フリップ', ko: '플립', es: 'vuelta' },
    'bike.trickSpin': { zh: '转体', en: 'spin', ja: 'スピン', ko: '스핀', es: 'giro' },
    'bike.surfDirt': { zh: '泥地', en: 'Mud', ja: 'マッド', ko: '머드', es: 'Barro' },
    'bike.surfGravel': { zh: '碎石', en: 'Gravel', ja: 'グラベル', ko: '자갈', es: 'Grava' },
    'bike.surfRoot': { zh: '树根段', en: 'Roots', ja: 'ルーツ', ko: '뿌리', es: 'Raíces' },
    'bike.surfGrass': { zh: '草坡', en: 'Grass', ja: 'グラス', ko: '잔디', es: 'Hierba' },
    'bike.tGas': { zh: '油门', en: 'Gas', ja: 'アクセル', ko: '가속', es: 'Gas' },
    'bike.tBrake': { zh: '刹车', en: 'Brake', ja: 'ブレーキ', ko: '브레이크', es: 'Freno' },
    'bike.tLeanB': { zh: '后仰', en: 'Back', ja: '後傾', ko: '뒤로', es: 'Atrás' },
    'bike.tLeanF': { zh: '前倾', en: 'Fwd', ja: '前傾', ko: '앞으로', es: 'Adelante' },
    'bike.tSteerL': { zh: '左转', en: 'Left', ja: '左折', ko: '좌회전', es: 'Izq.' },
    'bike.tSteerR': { zh: '右转', en: 'Right', ja: '右折', ko: '우회전', es: 'Der.' },
    'bike.tJump': { zh: '兔跳', en: 'Hop', ja: 'ホップ', ko: '홉', es: 'Salto' },
    'bike.helpTitle': { zh: '怎么骑', en: 'How to ride', ja: '操作方法', ko: '조작 방법', es: 'Cómo jugar' },
    'bike.helpBody': { zh: '油门给扭矩，坡道给重力，抓地力有上限：泥地容易打滑、碎石颠、树根连续冲击、草坡中等。空中用左右键旋转车身，落地角度太大就翻车。', en: 'Throttle gives torque, the slope gives gravity, grip has a hard limit: mud slips, gravel rattles, roots hammer the wheels, grass is in between. Spin the bike in the air — land too sideways and you eat dirt.', ja: 'アクセルはトルク、坂は重力、グリップには限界があります。マッドは滑り、グラベルは振動、ルーツは連続衝撃、グラスは中間。空中で回転させ、着地角度が大きいと転倒します。', ko: '가속은 토크, 경사는 중력, 접지력에는 한계가 있습니다. 머드는 미끄럽고 자갈은 튀고 뿌리는 연속 충격을 줍니다. 공중에서 회전하고 착지 각도가 크면 넘어집니다.', es: 'El gas da par, la pendiente da gravedad y la adherencia tiene límite: el barro resbala, la grava vibra, las raíces golpean. Gira en el aire y aterriza recto.' },
    'bike.menuTitle': { zh: '速降', en: 'Downhill', ja: 'ダウンヒル', ko: '다운힐', es: 'Descenso' },
    'bike.menuSub': { zh: '黄昏山林 · 单人速降', en: 'Dusk ridge · solo descent', ja: '黄昏の林道・ソロ降下', ko: '황혼의 숲길 · 솔로 다운힐', es: 'Cresta al atardecer · descenso en solitario' },
    'bike.menuRide': { zh: '开始骑行', en: 'Start ride', ja: 'ライド開始', ko: '라이딩 시작', es: 'Empezar a rodar' },
    'bike.menuGarage': { zh: '我的车库', en: 'My garage', ja: 'マイガレージ', ko: '내 차고', es: 'Mi garaje' },
    'bike.menuBoard': { zh: '排行榜', en: 'Leaderboard', ja: 'ランキング', ko: '리더보드', es: 'Clasificación' },
    'bike.menuReplay': { zh: '回放', en: 'Replay', ja: 'リプレイ', ko: '리플레이', es: 'Repetición' },
    'bike.menuHelp': { zh: '操作', en: 'Controls', ja: '操作方法', ko: '조작', es: 'Controles' },
    'bike.menuSettings': { zh: '设置', en: 'Settings', ja: '設定', ko: '설정', es: 'Ajustes' },
    'bike.back': { zh: '返回', en: 'Back', ja: '戻る', ko: '뒤로', es: 'Volver' },
    'bike.backToMenu': { zh: '返回主菜单', en: 'Main menu', ja: 'メインメニュー', ko: '메인 메뉴', es: 'Menú principal' },
    'bike.home': { zh: '返回首页', en: 'Back to home', ja: 'ホームへ戻る', ko: '홈으로 가기', es: 'Volver al inicio' },
    'bike.fullscreen': { zh: '全屏', en: 'Fullscreen', ja: '全画面', ko: '전체 화면', es: 'Pantalla completa' },
    'bike.exitFullscreen': { zh: '退出全屏', en: 'Exit fullscreen', ja: '全画面を終了', ko: '전체 화면 종료', es: 'Salir de pantalla completa' },
    'bike.fullscreenOn': { zh: '已全屏', en: 'On', ja: '全画面中', ko: '전체 화면', es: 'Activada' },
    'bike.fullscreenOff': { zh: '窗口', en: 'Window', ja: 'ウィンドウ', ko: '창 모드', es: 'Ventana' },
    'bike.wheelie': { zh: '后轮滑行', en: 'Wheelie', ja: 'ウィリー', ko: '윌리', es: 'Wheelie' },
    'bike.wheelieBest': { zh: '最长后轮', en: 'Best wheelie', ja: '最長ウィリー', ko: '최장 윌리', es: 'Mejor wheelie' },
    'bike.wheelieOver': { zh: '后仰过度，翻了！', en: 'Too far back — you looped out!', ja: '後ろに倒れすぎて転倒！', ko: '뒤로 너무 젖혀져 넘어졌습니다!', es: 'Te has pasado hacia atrás y has volcado.' },
    'bike.garageDesc': { zh: '选一套车漆，立刻生效并保存在本机。', en: 'Pick a paint job — it applies instantly and is saved on this device.', ja: 'カラーを選ぶと即時反映され、この端末に保存されます。', ko: '색상을 고르면 바로 적용되고 이 기기에 저장됩니다.', es: 'Elige un color: se aplica al instante y se guarda en este dispositivo.' },
    'bike.skinSunset': { zh: '落日橙', en: 'Sunset', ja: '夕焼けオレンジ', ko: '노을 오렌지', es: 'Naranja atardecer' },
    'bike.skinForest': { zh: '林间绿', en: 'Forest', ja: 'フォレストグリーン', ko: '숲 그린', es: 'Verde bosque' },
    'bike.skinNeon': { zh: '霓虹青', en: 'Neon', ja: 'ネオンシアン', ko: '네온 시안', es: 'Cian neón' },
    'bike.skinBone': { zh: '骨白', en: 'Bone', ja: 'ボーンホワイト', ko: '본 화이트', es: 'Hueso' },
    'bike.boardDesc': { zh: '只统计这台设备上的成绩，不会上传。', en: 'Only runs saved on this device are listed — nothing is uploaded.', ja: 'この端末の記録のみを表示します。アップロードはされません。', ko: '이 기기에 저장된 기록만 표시되며 업로드되지 않습니다.', es: 'Solo se muestran las marcas de este dispositivo; no se sube nada.' },
    'bike.boardEmpty': { zh: '还没有成绩，先骑一趟吧。', en: 'No runs yet — take a ride first.', ja: 'まだ記録がありません。まず走ってみましょう。', ko: '아직 기록이 없습니다. 먼저 한 번 달려보세요.', es: 'Aún no hay marcas. ¡Haz una bajada!' },
    'bike.boardTime': { zh: '用时', en: 'Time', ja: 'タイム', ko: '기록', es: 'Tiempo' },
    'bike.boardTrick': { zh: '特技分', en: 'Tricks', ja: 'トリック', ko: '트릭', es: 'Trucos' },
    'bike.boardDate': { zh: '日期', en: 'Date', ja: '日付', ko: '날짜', es: 'Fecha' },
    'bike.replayDesc': { zh: '回放刚骑完的这一趟，约 2 倍速。', en: 'Replay the run you just finished, at about double speed.', ja: 'いま走ったランを約2倍速で再生します。', ko: '방금 달린 런을 약 2배속으로 재생합니다.', es: 'Reproduce la bajada que acabas de hacer, a doble velocidad.' },
    'bike.replayEmpty': { zh: '还没有可回放的轨迹，先骑到终点吧。', en: 'Nothing to replay yet — reach the finish line first.', ja: '再生できる走行データがありません。まずゴールを目指しましょう。', ko: '재생할 주행 기록이 없습니다. 먼저 결승선에 도착하세요.', es: 'Aún no hay trayectoria. Llega primero a la meta.' },
    'bike.replayPlay': { zh: '回放这一趟', en: 'Replay this run', ja: 'このランを再生', ko: '이 런 재생', es: 'Repetir esta bajada' },
    'bike.replayTip': { zh: '回放中，按「停止」回到菜单。', en: 'Replaying — press stop to go back.', ja: '再生中です。「停止」で戻ります。', ko: '재생 중입니다. 중지하면 돌아갑니다.', es: 'Reproduciendo. Pulsa detener para volver.' },
    'bike.replayStop': { zh: '停止回放', en: 'Stop replay', ja: '再生停止', ko: '재생 중지', es: 'Detener' },
    'bike.helpPitchUp': { zh: '↑ 前倾（压低车头 / 空中前翻）', en: '↑ Lean forward (nose down / front flip)', ja: '↑ 前傾（車頭を下げる／前方回転）', ko: '↑ 앞으로 (앞 숙이기 / 공중 앞돌기)', es: '↑ Inclinarse adelante (bajar el morro / mortal adelante)' },
    'bike.helpPitchDown': { zh: '↓ 后仰（抬前轮做 wheelie / 空中后翻）', en: '↓ Lean back (lift the front wheel / backflip)', ja: '↓ 後傾（前輪を上げる／後方回転）', ko: '↓ 뒤로 (앞바퀴 들기 / 공중 뒷돌기)', es: '↓ Inclinarse atrás (levantar la rueda / mortal atrás)' },
    'bike.helpGas': { zh: 'W 油门', en: 'W Throttle', ja: 'W アクセル', ko: 'W 가속', es: 'W Acelerar' },
    'bike.helpBrake': { zh: 'S 刹车', en: 'S Brake', ja: 'S ブレーキ', ko: 'S 브레이크', es: 'S Freno' },
    'bike.helpSteer': { zh: 'A / D 或 ← → 转向与空中旋转', en: 'A / D or ← → steer and spin in the air', ja: 'A / D または ← → 操舵と空中回転', ko: 'A / D 또는 ← → 조향 및 공중 회전', es: 'A / D o ← → girar y rotar en el aire' },
    'bike.helpJump': { zh: '空格 兔跳', en: 'Space Hop', ja: 'Space ホップ', ko: 'Space 홉', es: 'Espacio Salto' },
    'bike.helpReset': { zh: 'R 回到检查点', en: 'R Back to checkpoint', ja: 'R チェックポイントへ', ko: 'R 체크포인트로', es: 'R Volver al punto de control' },
    'bike.helpPause': { zh: 'Esc 暂停', en: 'Esc Pause', ja: 'Esc 一時停止', ko: 'Esc 일시정지', es: 'Esc Pausa' },
    'bike.helpWheelie': { zh: '后仰加油门抬起前轮，保持后轮滑行累计特技分；后仰过头会翻车。', en: 'Lean back with throttle to lift the front wheel and bank trick points while you hold it. Lean too far and you loop out.', ja: '後傾＋アクセルで前輪が浮き、そのまま維持するとトリック点が入ります。倒しすぎると転倒します。', ko: '뒤로 젖히며 가속하면 앞바퀴가 들리고 유지할수록 트릭 점수가 쌓입니다. 너무 젖히면 넘어집니다.', es: 'Inclínate atrás con gas para levantar la rueda delantera y sumar puntos mientras la mantienes. Si te pasas, vuelcas.' },
    'bike.settingsDesc': { zh: '显示与画质设置保存在本机。', en: 'Display and quality settings are saved on this device.', ja: '表示と画質の設定はこの端末に保存されます。', ko: '화면 및 화질 설정은 이 기기에 저장됩니다.', es: 'Los ajustes de pantalla y calidad se guardan en este dispositivo.' },
    'bike.settingsFullscreen': { zh: '全屏显示', en: 'Fullscreen', ja: '全画面表示', ko: '전체 화면', es: 'Pantalla completa' },
    'bike.settingsQuality': { zh: '画质', en: 'Quality', ja: '画質', ko: '화질', es: 'Calidad' },
    'bike.qualityLow': { zh: '流畅', en: 'Fast', ja: '軽量', ko: '가볍게', es: 'Rápida' },
    'bike.qualityHigh': { zh: '高清', en: 'Sharp', ja: '高画質', ko: '고화질', es: 'Nítida' },
    'bike.menuTrack': { zh: '选择赛道', en: 'Select track', ja: 'コース選択', ko: '코스 선택', es: 'Elegir circuito' },
    'bike.mapNight': { zh: '暗夜山脊', en: 'Night Ridge', ja: '夜の尾根', ko: '밤 능선', es: 'Cresta nocturna' },
    'bike.mapNightDesc': { zh: '低光夜骑 · 长坡乱石', en: 'Night ride · long rocky', ja: '夜間走行 · 岩場', ko: '야간 라이딩 · 자갈', es: 'Noche · piedras' },
    'bike.mapDesert': { zh: '沙漠蚀谷', en: 'Desert Gulch', ja: '砂漠の谷', ko: '사막 협곡', es: 'Barranco desértico' },
    'bike.mapDesertDesc': { zh: '沙地软陷 · 大跳台', en: 'Soft sand · big gaps', ja: '軟砂 · 大ジャンプ', ko: '모래 · 대형 점프', es: 'Arena · saltos grandes' },
    'bike.mapSnow': { zh: '雪线速降', en: 'Snowline DH', ja: '雪線ダウンヒル', ko: '설선 다운힐', es: 'Descenso nevado' },
    'bike.mapSnowDesc': { zh: '冰雪低抓地 · 高速滑降', en: 'Ice · low grip', ja: '氷雪 · 低グリップ', ko: '빙설 · 낮은 접지', es: 'Hielo · poco agarre' },
    'bike.mapFactory': { zh: '废弃工厂', en: 'Abandoned Works', ja: '廃工場', ko: '폐공장', es: 'Fábrica abandonada' },
    'bike.mapFactoryDesc': { zh: '硬质地面 · 连续落差', en: 'Hard ground · drops', ja: '硬い路面 · 落差', ko: '단단한 노면 · 낙차', es: 'Suelo duro · caídas' },
    'bike.mapCustom': { zh: '自定义赛道', en: 'Custom Track', ja: 'カスタムコース', ko: '커스텀 코스', es: 'Circuito propio' },
    'bike.mapCustomDesc': { zh: '你亲手调的参数', en: 'Your own settings', ja: '自分で調整した設定', ko: '직접 설정한 값', es: 'Tus ajustes' },
    'bike.paintTitle': { zh: '涂装', en: 'Paint', ja: 'ペイント', ko: '도색', es: 'Pintura' },
    'bike.paintNote': { zh: '自定义车架、轮圈、头盔与骑行服颜色，不消耗零件。', en: 'Recolor frame, rims, helmet and jersey for free.', ja: 'フレーム・リム・ヘルメット・ジャージの色を自由に変更。', ko: '프레임·림·헬멧·저지 색상 무료 변경.', es: 'Cambia colores de cuadro, llantas, casco y maillot.' },
    'bike.paintFrame': { zh: '车架', en: 'Frame', ja: 'フレーム', ko: '프레임', es: 'Cuadro' },
    'bike.paintRim': { zh: '轮圈', en: 'Rims', ja: 'リム', ko: '림', es: 'Llantas' },
    'bike.paintHelmet': { zh: '头盔', en: 'Helmet', ja: 'ヘルメット', ko: '헬멧', es: 'Casco' },
    'bike.paintShirt': { zh: '骑行服', en: 'Jersey', ja: 'ジャージ', ko: '저지', es: 'Maillot' },
    'bike.paintReset': { zh: '恢复原色', en: 'Reset color', ja: '元の色', ko: '원래 색', es: 'Color original' },
    'bike.upgTitle': { zh: '性能改装', en: 'Upgrades', ja: '性能カスタム', ko: '성능 튜닝', es: 'Mejoras' },
    'bike.upgEngine': { zh: '传动系统', en: 'Drivetrain', ja: 'ドライブトレイン', ko: '구동계', es: 'Transmisión' },
    'bike.upgEngineNote': { zh: '提升踩踏输出与极速', en: 'More output and top speed', ja: '出力と最高速アップ', ko: '출력과 최고 속도 향상', es: 'Más potencia y punta' },
    'bike.upgGrip': { zh: '胎面抓地', en: 'Tire grip', ja: 'タイヤグリップ', ko: '타이어 접지', es: 'Agarre' },
    'bike.upgGripNote': { zh: '提升弯道咬地与刹车', en: 'Better cornering and braking', ja: 'コーナーと制動向上', ko: '코너링·제동 향상', es: 'Mejor curva y frenada' },
    'bike.upgSusp': { zh: '悬挂吸震', en: 'Suspension', ja: 'サスペンション', ko: '서스펜션', es: 'Suspensión' },
    'bike.upgSuspNote': { zh: '容许更大角度落地', en: 'Tolerate harder landings', ja: '着地の許容範囲が広がる', ko: '착지 허용 범위 확대', es: 'Aterrizajes más duros' },
    'bike.upgTrick': { zh: '空中控制', en: 'Air control', ja: 'エアコントロール', ko: '공중 컨트롤', es: 'Control aéreo' },
    'bike.upgTrickNote': { zh: '提升腾空与转体灵敏度', en: 'Faster flips and spins', ja: '回転の切れが上がる', ko: '회전 반응 향상', es: 'Giros más rápidos' },
    'bike.upgParts': { zh: '零件库存', en: 'Parts', ja: '部品在庫', ko: '부품 재고', es: 'Piezas' },
    'bike.upgCostNote': { zh: '每级消耗', en: 'cost per level', ja: '1レベルあたり', ko: '레벨당', es: 'por nivel' },
    'bike.upgFull': { zh: '已满级', en: 'Maxed', ja: 'MAX', ko: '최대', es: 'Máximo' },
    'bike.upgNoParts': { zh: '零件不足，跑赛道收集零件', en: 'Not enough parts — collect on track', ja: '部品不足。コースで集めよう', ko: '부품 부족 — 코스에서 수집', es: 'Faltan piezas — recógelas en pista' },
    'bike.customTitle': { zh: '自定义赛道', en: 'Custom track', ja: 'カスタムコース', ko: '커스텀 코스', es: 'Circuito propio' },
    'bike.customNote': { zh: '调参数生成一条专属赛道，生成后出现在上方列表末尾。', en: 'Tune the values to build your own track; it is added to the list.', ja: '数値を調整して自分専用コースを生成。リスト末尾に追加。', ko: '값을 조정해 전용 코스를 만듭니다. 목록 끝에 추가됩니다.', es: 'Ajusta y genera tu circuito; se añade al final.' },
    'bike.customLength': { zh: '赛道长度', en: 'Length', ja: 'コース長', ko: '코스 길이', es: 'Longitud' },
    'bike.customTurn': { zh: '弯道密度', en: 'Curves', ja: 'カーブ密度', ko: '커브 밀도', es: 'Curvas' },
    'bike.customWidth': { zh: '路宽', en: 'Width', ja: '道幅', ko: '도로 폭', es: 'Ancho' },
    'bike.customRough': { zh: '颠簸程度', en: 'Roughness', ja: '荒れ具合', ko: '요철 정도', es: 'Baches' },
    'bike.customJump': { zh: '跳台密度', en: 'Jumps', ja: 'ジャンプ密度', ko: '점프 밀도', es: 'Saltos' },
    'bike.customSeed': { zh: '随机种子', en: 'Seed', ja: 'シード', ko: '시드', es: 'Semilla' },
    'bike.customDice': { zh: '换一个', en: 'Shuffle', ja: '別の値', ko: '다른 값', es: 'Cambiar' },
    'bike.customBuild': { zh: '生成并开跑', en: 'Build and ride', ja: '生成して走る', ko: '생성 후 주행', es: 'Crear y rodar' },
    'bike.customSaved': { zh: '自定义赛道已生成', en: 'Custom track ready', ja: 'カスタムコース生成完了', ko: '커스텀 코스 생성 완료', es: 'Circuito listo' },
    'bike.customStyleTrail': { zh: '林道', en: 'Forest', ja: '林道', ko: '숲길', es: 'Bosque' },
    'bike.customStyleOutdoor': { zh: '土场', en: 'Dirt park', ja: 'ダート', ko: '흙 트랙', es: 'Tierra' },
    'bike.customStyleUrban': { zh: '城市', en: 'Urban', ja: '街', ko: '도심', es: 'Urbano' },
    'bike.customStyleDune': { zh: '沙丘', en: 'Dunes', ja: '砂丘', ko: '모래언덕', es: 'Dunas' },
    'bike.customStyleSnow': { zh: '雪地', en: 'Snow', ja: '雪', ko: '설원', es: 'Nieve' },
    'bike.customStyleFactory': { zh: '工厂', en: 'Factory', ja: '工場', ko: '공장', es: 'Fábrica' },
  'bike.customStyleIndoor': { zh: '室内馆', en: 'Indoor hall', ja: '屋内ホール', ko: '실내 홀', es: 'Pabellón indoor' },
  'bike.customStyleStair': { zh: '楼阶段', en: 'Stair set', ja: '階段', ko: '계단', es: 'Escalinata' },
  'bike.customStyleRidge': { zh: '岩脊', en: 'Rock ridge', ja: '岩稜', ko: '암릉', es: 'Cresta rocosa' },
  'bike.customStyleMud': { zh: '泥沼', en: 'Mud bog', ja: '泥沼', ko: '진흙탕', es: 'Ciénaga' },
  'bike.customStyleNight': { zh: '夜林', en: 'Night woods', ja: '夜の森', ko: '밤 숲', es: 'Bosque nocturno' },
    'bike.camFirst': { zh: '第一人称', en: 'First person', ja: '一人称', ko: '1인칭', es: 'Primera persona' },
    'bike.camThird': { zh: '第三人称', en: 'Third person', ja: '三人称', ko: '3인칭', es: 'Tercera persona' },
    'bike.styleOil': { zh: '油画', en: 'Oil paint', ja: '油絵', ko: '유화', es: 'Óleo' },
    'bike.styleReal': { zh: '写实', en: 'Realistic', ja: '写実', ko: '사실적', es: 'Realista' },
    'bike.pickupPart': { zh: '拿到零件 +1', en: 'Part +1', ja: '部品 +1', ko: '부품 +1', es: 'Pieza +1' },
    'bike.soundOn': { zh: '音效开', en: 'Sound on', ja: '効果音オン', ko: '효과음 켜기', es: 'Sonido sí' },
    'bike.soundOff': { zh: '音效关', en: 'Sound off', ja: '効果音オフ', ko: '효과음 끄기', es: 'Sonido no' },
    'bike.helpCam': { zh: '切换视角', en: 'Switch camera', ja: '視点切替', ko: '시점 전환', es: 'Cambiar cámara' },
    'bike.helpSound': { zh: '音效开关', en: 'Toggle sound', ja: '効果音切替', ko: '효과음 전환', es: 'Alternar sonido' },
    'bike.trackDone': { zh: '通关', en: 'Cleared', ja: 'クリア', ko: '클리어', es: 'Completado' },
    'bike.trackTodo': { zh: '未通关', en: 'Not cleared', ja: '未クリア', ko: '미클리어', es: 'Sin completar' },
    'bike.trackParts': { zh: '零件', en: 'Parts', ja: '部品', ko: '부품', es: 'Piezas' },
    'bike.timeTitle': { zh: '时刻与光线', en: 'Time of day', ja: '時間と光線', ko: '시간과 광선', es: 'Hora y luz' },
  'bike.timeNote': { zh: '拖动可改一天中的时间，天色、阴影与光线强度实时变化。', en: 'Drag to change the time of day; sky, shadows and light intensity adapt live.', ja: 'ドラッグで時刻を変更。空、影、光量が実時に変わります。', ko: '드래그해 시간을 바꾸면 하늘·그림자·광선이 실시간으로 바뀑니다.', es: 'Arrastra para cambiar la hora; el cielo, las sombras y la luz se adaptan al instante.' },
  'bike.timeHour': { zh: '时间', en: 'Hour', ja: '時刻', ko: '시간', es: 'Hora' },
  'bike.autoTimeOn': { zh: '自动昼夜：开', en: 'Auto day cycle: on', ja: '自動昼夜：オン', ko: '자동 낮밤: 켜기', es: 'Ciclo automático: sí' },
  'bike.autoTimeOff': { zh: '自动昼夜：关', en: 'Auto day cycle: off', ja: '自動昼夜：オフ', ko: '자동 낮밤: 끄기', es: 'Ciclo automático: no' },
  'bike.camTitle': { zh: '镜头自定义', en: 'Camera', ja: 'カメラ', ko: '카메라', es: 'Cámara' },
  'bike.camDist': { zh: '跟随距离', en: 'Distance', ja: '距離', ko: '거리', es: 'Distancia' },
  'bike.camHigh': { zh: '机位高度', en: 'Height', ja: '高さ', ko: '높이', es: 'Altura' },
  'bike.camFov': { zh: '视野角度', en: 'Field of view', ja: '画角', ko: '화각', es: 'Ángulo de visión' },
  'bike.camReset': { zh: '镜头复位', en: 'Reset camera', ja: 'カメラを初期化', ko: '카메라 초기화', es: 'Restablecer cámara' },
  'bike.achTitle': { zh: '成就', en: 'Achievements', ja: '実績', ko: '업적', es: 'Logros' },
    'bike.achGot': { zh: '成就达成', en: 'Achievement', ja: '実績達成', ko: '업적 달성', es: 'Logro' },
    'bike.achDone': { zh: '已达成', en: 'Unlocked', ja: '達成済み', ko: '달성', es: 'Conseguido' },
    'bike.achUndone': { zh: '未达成', en: 'Locked', ja: '未達成', ko: '미달성', es: 'Pendiente' },
    'bike.achClear1': { zh: '首次通关', en: 'First clear', ja: '初クリア', ko: '첫 클리어', es: 'Primer logro' },
    'bike.achClear5': { zh: '通关 5 条赛道', en: 'Clear 5 tracks', ja: '5コースクリア', ko: '5개 코스 클리어', es: 'Completa 5 pistas' },
    'bike.achClearAll': { zh: '通关全部赛道', en: 'Clear all tracks', ja: '全コースクリア', ko: '모든 코스 클리어', es: 'Completa todas' },
    'bike.achParts10': { zh: '收集 10 个零件', en: 'Collect 10 parts', ja: '部品10個', ko: '부품 10개', es: 'Recoge 10 piezas' },
    'bike.achParts50': { zh: '收集 50 个零件', en: 'Collect 50 parts', ja: '部品50個', ko: '부품 50개', es: 'Recoge 50 piezas' },
    'bike.achAir3': { zh: '滞空 3 秒以上', en: 'Air time 3s+', ja: '3秒以上の滞空', ko: '3초 이상 체공', es: '3 s en el aire' },
    'bike.achTrick': { zh: '技巧分破千', en: '1000 trick score', ja: 'トリック1000点', ko: '트릭 1000점', es: '1000 de trucos' },
    'bike.achCollect': { zh: '单赛道零件全收', en: 'All parts on a track', ja: 'コース部品コンプ', ko: '코스 부품 완수', es: 'Todas las piezas' },
    'bike.achNoCrash': { zh: '零失误通关', en: 'Clear without crashing', ja: 'ノークラッシュ', ko: '무사고 클리어', es: 'Sin caídas' },
    'bike.achUpg': { zh: '改装全满', en: 'Max all upgrades', ja: 'カスタム全強化', ko: '튜닝 풀강', es: 'Mejoras al máximo' },
    'bike.progTitle': { zh: '进度', en: 'Progress', ja: '進行度', ko: '진행도', es: 'Progreso' },
    'bike.progCleared': { zh: '通关', en: 'Cleared', ja: 'クリア', ko: '클리어', es: 'Completadas' },
    'bike.mapDusk': { zh: '黄昏林道', en: 'Dusk Forest', ja: '夕暮れの林道', ko: '황혼 숲길', es: 'Senda del crepúsculo' },
    'bike.mapDuskDesc': { zh: '暖橙黄昏 · 缓坡起伏', en: 'Warm dusk · rolling', ja: '夕焼け · 緩い起伏', ko: '따뜻한 노을 · 완만', es: 'Atardecer cálido · ondulado' },
    'bike.mapRain': { zh: '雨后泥地', en: 'Rain Mud', ja: '雨上がりの泥', ko: '비 온 뒤 진흙', es: 'Barro tras la lluvia' },
    'bike.mapRainDesc': { zh: '湿滑泥地 · 抓地力低', en: 'Wet mud · low grip', ja: '濡れた泥 · 低グリップ', ko: '젖은 진흙 · 낮은 접지', es: 'Barro mojado · poco agarre' },
    'bike.mapRidge': { zh: '岩石山脊', en: 'Rock Ridge', ja: '岩の尾根', ko: '바위 능선', es: 'Cresta rocosa' },
    'bike.mapRidgeDesc': { zh: '陡峭碎石 · 大落差跳跃', en: 'Steep rocks · big drops', ja: '急な岩 · 大落差', ko: '가파른 자갈 · 큰 낙차', es: 'Roca abrupta · grandes saltos' },
  'bike.mapIndoor': { zh: '\u5ba4\u5185 BMX \u573a', en: 'Indoor BMX', ja: '\u5c4b\u5185BMX\u5834', ko: '\uc2e4\ub0b4 BMX\uc7a5', es: 'BMX indoor' },
  'bike.mapIndoorDesc': { zh: '\u5e73\u6574\u6728\u5730\u677f \u00b7 \u8fde\u7eed\u5c0f\u8df3', en: 'Wood floor \u00b7 pump rhythm', ja: '\u5e73\u3089\u306a\u5e8a \u00b7 \u9023\u7d9a\u30b8\u30e3\u30f3\u30d7', ko: '\ud3c9\ud3c9\ud55c \ub9c8\ub8e8 \u00b7 \uc5f0\uc18d \uc810\ud504', es: 'Suelo liso \u00b7 saltos seguidos' },
  'bike.mapBmxOut': { zh: '\u5ba4\u5916\u571f\u5730\u573a', en: 'Outdoor Dirt Park', ja: '\u5c4b\u5916\u571f\u306e\u30d1\u30fc\u30af', ko: '\uc57c\uc678 \ud759 \ud30c\ud06c', es: 'Parque de tierra' },
  'bike.mapBmxOutDesc': { zh: '\u571f\u5761 pump \u00b7 \u6ce2\u6d6a\u8d77\u4f0f', en: 'Dirt pumps \u00b7 rollers', ja: '\u571f\u306e\u30d1\u30f3\u30d7 \u00b7 \u6ce2\u72b6', ko: '\ud759 \ud38c\ud504 \u00b7 \ud30c\ub3c4', es: 'Pumps de tierra \u00b7 olas' },
  'bike.mapStairs': { zh: '\u697c\u68af\u63a5\u843d', en: 'Stair Drops', ja: '\u968e\u6bb5\u30c9\u30ed\u30c3\u30d7', ko: '\uacc4\ub2e8 \ub4dc\ub78d', es: 'Escaleras' },
  'bike.mapStairsDesc': { zh: '\u4e09\u6bb5\u53f0\u9636 \u00b7 \u786c\u8fb9\u843d\u5dee', en: 'Three stair sets \u00b7 hard edges', ja: '3\u9023\u968e\u6bb5 \u00b7 \u51f8\u51f9\u843d\u5dee', ko: '3\uac1c \uacc4\ub2e8 \u00b7 \ub099\ucc28', es: 'Tres tramos \u00b7 desniveles' },
  'bike.mapCity': { zh: '\u57ce\u5e02\u901f\u964d', en: 'Urban Downhill', ja: '\u30b7\u30c6\u30a3\u30c0\u30a6\u30f3\u30d2\u30eb', ko: '\ub3c4\uc2ec \ub2e4\uc6b4\ud790', es: 'Descenso urbano' },
  'bike.mapCityDesc': { zh: '\u9713\u8679\u8857\u533a \u00b7 \u9ad8\u7a7a\u629b\u53f0', en: 'Neon blocks \u00b7 big sends', ja: '\u30cd\u30aa\u30f3\u8857 \u00b7 \u5927\u30b8\u30e3\u30f3\u30d7', ko: '\ub124\uc628 \uac70\ub9ac \u00b7 \ub300\ud615 \uc810\ud504', es: 'Bloques ne\u00f3n \u00b7 saltos' },
  'bike.gearBike': { zh: '\u81ea\u884c\u8f66', en: 'Bike', ja: '\u30d0\u30a4\u30af', ko: '\uc790\uc804\uac70', es: 'Bici' },
  'bike.gearBag': { zh: '\u80cc\u5305', en: 'Backpack', ja: '\u30d0\u30c3\u30af\u30d1\u30c3\u30af', ko: '\ubc31\ud328', es: 'Mochila' },
  'bike.gearHelmet': { zh: '\u5934\u76d4', en: 'Helmet', ja: '\u30d8\u30eb\u30e1\u30c3\u30c8', ko: '\ud5ec\ubc84\uc2dc', es: 'Casco' },
  'bike.gearGlass': { zh: '\u773c\u955c', en: 'Glasses', ja: '\u30b4\u30fc\u30b0\u30eb', ko: '\uace0\uae00', es: 'Gafas' },
  'bike.gearBagNote': { zh: '\u80cc\u5305\u4e0d\u5f71\u54cd\u624b\u611f\uff0c\u53ea\u6539\u53d8\u8eab\u540e\u8f6e\u5ed3\u3002', en: 'Backpacks are cosmetic only.', ja: '\u30d0\u30c3\u30af\u30d1\u30c3\u30af\u306f\u898b\u305f\u76ee\u3060\u3051\u3067\u3059\u3002', ko: '\ubc31\ud328\ub294 \uc678\ud615\ub9cc \ubcc0\uacbd\ud569\ub2c8\ub2e4.', es: 'Solo est\u00e9tica.' },
  'bike.gearHelmetNote': { zh: '\u5934\u76d4\u4e3a\u5916\u89c2\u4ef6\uff0c\u4e0d\u5f71\u54cd\u6454\u8f66\u5224\u5b9a\u3002', en: 'Helmets are cosmetic only.', ja: '\u30d8\u30eb\u30e1\u30c3\u30c8\u306f\u898b\u305f\u76ee\u3060\u3051\u3067\u3059\u3002', ko: '\ud5ec\ubc84\uc2dc\ub294 \uc678\ud615\ub9cc \ubcc0\uacbd\ud569\ub2c8\ub2e4.', es: 'Solo est\u00e9tica.' },
  'bike.gearGlassNote': { zh: '\u773c\u955c\u4e3a\u5916\u89c2\u4ef6\uff0c\u53ef\u914d\u5408\u4efb\u610f\u5934\u76d4\u3002', en: 'Glasses are cosmetic only.', ja: '\u30b4\u30fc\u30b0\u30eb\u306f\u898b\u305f\u76ee\u3060\u3051\u3067\u3059\u3002', ko: '\uace0\uae00\uc740 \uc678\ud615\ub9cc \ubcc0\uacbd\ud569\ub2c8\ub2e4.', es: 'Solo est\u00e9tica.' },
  'bike.gearLook': { zh: '\u5916\u89c2', en: 'Style', ja: '\u898b\u305f\u76ee', ko: '\uc678\ud615', es: 'Estilo' },
  'bike.gearOn': { zh: '\u5df2\u9009', en: 'On', ja: '\u9078\u629e\u4e2d', ko: '\uc120\ud0dd', es: 'Activo' },
  'bike.gearClassic': { zh: '\u7ecf\u5178', en: 'Classic', ja: '\u30af\u30e9\u30b7\u30c3\u30af', ko: '\ud074\ub798\uc2dd', es: 'Cl\u00e1sico' },
  'bike.gearSafe': { zh: '\u5b89\u5168', en: 'Safe', ja: '\u5b89\u5168', ko: '\uc548\uc804', es: 'Seguro' },
  'bike.gearRace': { zh: '\u7ade\u901f', en: 'Race', ja: '\u30ec\u30fc\u30b9', ko: '\ub808\uc774\uc2a4', es: 'Carrera' },
  'bike.gearRetro': { zh: '\u590d\u53e4', en: 'Retro', ja: '\u30ec\u30c8\u30ed', ko: '\ub808\ud2b8\ub85c', es: 'Retro' },
  'bike.gearLight': { zh: '\u8f7b\u88c5', en: 'Light', ja: '\u30ce\u30fc\u30ae\u30a2', ko: '\uac00\ubcbc\uc6b4', es: 'Ligero' },
  'bike.gearDaily': { zh: '\u65e5\u5e38', en: 'Daily', ja: '\u65e5\u5e38', ko: '\uc77c\uc0c1', es: 'Diario' },
  'bike.gearEnduro': { zh: '\u8d8a\u91ce', en: 'Enduro', ja: '\u30a8\u30f3\u30c7\u30e5\u30ed', ko: '\uc564\ub4c0\ub85c', es: 'Enduro' },
  'bike.gearUrban': { zh: '\u8857\u5934', en: 'Street', ja: '\u30b9\u30c8\u30ea\u30fc\u30c8', ko: '\uc2a4\ud2b8\ub9ac\ud2b8', es: 'Calle' },
  'bike.gearOffroad': { zh: '\u8d8a\u91ce', en: 'Trail', ja: '\u30c8\u30ec\u30a4\u30eb', ko: '\ud2b8\ub808\uc77c', es: 'Monte' },
  'bike.helmetOpen': { zh: '\u767d\u8272\u534a\u76d4', en: 'Open shell', ja: '\u534a\u30d8\u30eb', ko: '\ubc18 \ud5ec\ubc84\uc2dc', es: 'Semi' },
  'bike.helmetFull': { zh: '\u5168\u76d4', en: 'Full face', ja: '\u30d5\u30eb\u30d5\u30a7\u30a4\u30b9', ko: '\ud480\ud398\uc774\uc2a4', es: 'Integral' },
  'bike.helmetAero': { zh: '\u6d41\u7ebf\u7ade\u901f', en: 'Aero', ja: '\u30a8\u30a2\u30ed', ko: '\uc5d0\uc5b4\ub85c', es: 'Aero' },
  'bike.helmetVintage': { zh: '\u590d\u53e4\u76ae\u76d4', en: 'Vintage', ja: '\u30f4\u30a3\u30f3\u30c6\u30fc\u30b8', ko: '\ube48\ud2f0\uc9c0', es: 'Vintage' },
  'bike.bagNone': { zh: '\u4e0d\u80cc\u5305', en: 'None', ja: '\u306a\u3057', ko: '\uc5c6\uc74c', es: 'Ninguna' },
  'bike.bagDaypack': { zh: '\u53cc\u80a9\u80cc\u5305', en: 'Daypack', ja: '\u30c7\u30a4\u30d1\u30c3\u30af', ko: '\ub370\uc774\ud329', es: 'Mochila' },
  'bike.bagHydro': { zh: '\u8d8a\u91ce\u6c34\u888b', en: 'Hydration', ja: '\u30cf\u30a4\u30c9\u30ec\u30fc\u30b7\u30e7\u30f3', ko: '\ubb3c\ud1b5', es: 'Hidrataci\u00f3n' },
  'bike.bagMessenger': { zh: '\u90ae\u5dee\u5305', en: 'Messenger', ja: '\u30e1\u30c3\u30bb\u30f3\u30b8\u30e3\u30fc', ko: '\uba54\uc2e0\uc800', es: 'Mensajero' },
  'bike.glassNone': { zh: '\u4e0d\u6234\u773c\u955c', en: 'None', ja: '\u306a\u3057', ko: '\uc5c6\uc74c', es: 'Ninguna' },
  'bike.glassGoggle': { zh: '\u62a4\u76ee\u955c', en: 'Goggles', ja: '\u30b4\u30fc\u30b0\u30eb', ko: '\uace0\uae00', es: 'Gafas' },
  'bike.glassSport': { zh: '\u8fd0\u52a8\u58a8\u955c', en: 'Sport shades', ja: '\u30b5\u30f3\u30b0\u30e9\u30b9', ko: '\uc120\uae00\ub77c\uc2a4', es: 'Deportivas' },
  'bike.glassRound': { zh: '\u590d\u53e4\u5706\u955c', en: 'Round retro', ja: '\u4e38\u30e1\u30ac\u30cd', ko: '\ub465\uadfc \uc548\uacbd', es: 'Redondas' },
    'bike.diffEasy': { zh: '轻松', en: 'Easy', ja: 'やさしい', ko: '쉬움', es: 'Fácil' },
    'bike.diffNormal': { zh: '中等', en: 'Medium', ja: 'ふつう', ko: '보통', es: 'Medio' },
    'bike.diffHard': { zh: '困难', en: 'Hard', ja: 'むずかしい', ko: '어려움', es: 'Difícil' },
    'bike.trackNote': { zh: '每条赛道地形、路面与难度都不同，成绩按赛道分别记录。', en: 'Each track has its own terrain, surface and difficulty; best runs are stored per track.', ja: 'コースごとに地形・路面・難度が異なり、記録はコース別に保存されます。', ko: '코스마다 지형·노면·난이도가 다르며 기록은 코스별로 저장됩니다.', es: 'Cada circuito tiene su terreno, firme y dificultad; los récords se guardan por circuito.' },
    'bike.garageNote': { zh: '每辆车的重量、抓地、加速与弹跳都不同，选定后立即生效。', en: 'Every bike differs in weight, grip, acceleration and bounce; the choice applies immediately.', ja: '車ごとに重さ・グリップ・加速・跳ねが異なり、選ぶとすぐ反映されます。', ko: '자전거마다 무게·접지·가속·반동이 다르며 선택 즉시 적용됩니다.', es: 'Cada bici cambia en peso, agarre, aceleración y rebote; se aplica al instante.' },
    'bike.specMass': { zh: '车重', en: 'Weight', ja: '重量', ko: '무게', es: 'Peso' },
    'bike.specGrip': { zh: '抓地', en: 'Grip', ja: 'グリップ', ko: '접지', es: 'Agarre' },
    'bike.specAcc': { zh: '加速', en: 'Accel', ja: '加速', ko: '가속', es: 'Aceler.' },
    'bike.specJump': { zh: '弹跳', en: 'Bounce', ja: '跳ね', ko: '반동', es: 'Rebote' },
    'bike.bikeDirt': { zh: '泥巴佬 Dirt', en: 'MudRider Dirt', ja: 'マッドライダー Dirt', ko: '머드라이더 Dirt', es: 'MudRider Dirt' },
    'bike.bikeEnduro': { zh: '林道客 Enduro', en: 'Trailgoer Enduro', ja: 'トレイル Enduro', ko: '트레일 Enduro', es: 'Senderista Enduro' },
    'bike.bikeDh': { zh: '速降猛兽 DH', en: 'Downhill Beast DH', ja: 'ダウンヒル DH', ko: '다운힐 비스트 DH', es: 'Bestia DH' },
    'bike.bikeBmx': { zh: '街式小钢炮 BMX', en: 'Street Cannon BMX', ja: 'ストリート BMX', ko: '스트리트 BMX', es: 'Cañón BMX' },
    'bike.tagAllRound': { zh: '全能', en: 'All-round', ja: 'オールラウンド', ko: '올라운드', es: 'Todoterreno' },
    'bike.tagTrail': { zh: '林道', en: 'Trail', ja: 'トレイル', ko: '트레일', es: 'Senda' },
    'bike.tagSpeed': { zh: '速降', en: 'Downhill', ja: 'ダウンヒル', ko: '다운힐', es: 'Descenso' },
    'bike.tagStreet': { zh: '街式', en: 'Street', ja: 'ストリート', ko: '스트리트', es: 'Calle' },
    'bike.boardNote': { zh: '成绩只存在本机浏览器里，不上传、不联机。', en: 'Records live only in this browser, never uploaded, no multiplayer.', ja: '記録はこのブラウザ内だけに保存され、送信やオンライン対戦はありません。', ko: '기록은 이 브라우저에만 저장되며 업로드나 온라인 대전은 없습니다.', es: 'Los récords solo se guardan en este navegador, sin subirlos ni jugar en línea.' },
    'bike.settingsNote': { zh: '画质设置会影响帧率。', en: 'Quality affects frame rate.', ja: '画質はフレームレートに影響します。', ko: '화질은 프레임률에 영향을 줍니다.', es: 'La calidad afecta a los FPS.' },
    'bike.settingsReset': { zh: '清空本赛道成绩', en: 'Clear this track record', ja: 'このコースの記録を消す', ko: '이 코스 기록 지우기', es: 'Borrar récord del circuito' },
    'bike.settingsResetDone': { zh: '已清空本赛道成绩', en: 'This track record cleared', ja: 'このコースの記録を消しました', ko: '이 코스 기록을 지웠습니다', es: 'Récord del circuito borrado' },

    'lang.aria': { zh: '切换语言', en: 'Change language', ja: '言語を切り替える', ko: '언어 변경', es: 'Cambiar idioma' },

    'common.notice': { zh: '公告', en: 'Notice', ja: 'お知らせ', ko: '공지사항', es: 'Anuncio' },
    'common.loading': { zh: '加载中…', en: 'Loading…', ja: '読み込み中…', ko: '불러오는 중…', es: 'Cargando…' },
    'common.backHome': { zh: '返回首页', en: 'Back to home', ja: 'ホームに戻る', ko: '홈으로 돌아가기', es: 'Volver al inicio' },
    'common.guest': { zh: '访客', en: 'Guest', ja: 'ゲスト', ko: '게스트', es: 'Invitado' },
    'common.anonymous': { zh: '匿名', en: 'Anonymous', ja: '匿名', ko: '익명', es: 'Anónimo' },
    'common.delete': { zh: '删除', en: 'Delete', ja: '削除', ko: '삭제', es: 'Eliminar' },
    'common.cancel': { zh: '取消', en: 'Cancel', ja: 'キャンセル', ko: '취소', es: 'Cancelar' },
    'common.close': { zh: '关闭', en: 'Close', ja: '閉じる', ko: '닫기', es: 'Cerrar' },

    /* ---------- 时间 ---------- */
    'time.justNow': { zh: '刚刚', en: 'just now', ja: 'たった今', ko: '방금', es: 'ahora mismo' },
    'time.minAgo': { zh: '{n} 分钟前', en: '{n} min ago', ja: '{n} 分前', ko: '{n}분 전', es: 'hace {n} min' },
    'time.hourAgo': { zh: '{n} 小时前', en: '{n} h ago', ja: '{n} 時間前', ko: '{n}시간 전', es: 'hace {n} h' },
    'time.dayAgo': { zh: '{n} 天前', en: '{n} d ago', ja: '{n} 日前', ko: '{n}일 전', es: 'hace {n} d' },

    /* ---------- 首页 ---------- */
    'idx.gate.title': { zh: '欢迎来到Cealin生态系统', en: 'Welcome to the Cealin ecosystem', ja: 'Cealin エコシステムへようこそ', ko: 'Cealin 생태계에 오신 것을 환영합니다', es: 'Bienvenido al ecosistema Cealin' },
    'idx.gate.titleAdmin': { zh: '欢迎来到Cealin管理员系统', en: 'Welcome to the Cealin admin console', ja: 'Cealin 管理システムへようこそ', ko: 'Cealin 관리자 시스템에 오신 것을 환영합니다', es: 'Bienvenido al panel de administración de Cealin' },
    'idx.gate.sub': { zh: '登录后即可浏览站内全部内容', en: 'Sign in to browse everything on the site', ja: 'ログインするとサイト内のすべてを閲覧できます', ko: '로그인하면 사이트의 모든 콘텐츠를 볼 수 있습니다', es: 'Inicia sesión para ver todo el sitio' },
    'idx.gate.guest': { zh: '游客登录', en: 'Continue as guest', ja: 'ゲストとしてログイン', ko: '게스트로 로그인', es: 'Entrar como invitado' },
    'idx.gate.admin': { zh: '管理员登录', en: 'Admin sign-in', ja: '管理者としてログイン', ko: '관리자 로그인', es: 'Entrar como administrador' },
    'idx.gate.pwd': { zh: '管理员密码', en: 'Admin password', ja: '管理者パスワード', ko: '관리자 비밀번호', es: 'Contraseña de administrador' },
    'idx.gate.confirm': { zh: '验证并进入', en: 'Verify and continue', ja: '認証して進む', ko: '인증 후 입장', es: 'Verificar y entrar' },
    'idx.gate.pwdEmpty': { zh: '请输入管理员密码', en: 'Please enter the admin password', ja: '管理者パスワードを入力してください', ko: '관리자 비밀번호를 입력해 주세요', es: 'Introduce la contraseña de administrador' },
    'idx.gate.pwdWrong': { zh: '密码错误', en: 'Incorrect password', ja: 'パスワードが違います', ko: '비밀번호가 올바르지 않습니다', es: 'Contraseña incorrecta' },
    'idx.sub': { zh: '新林元素网 · 设计与灵感', en: 'Cealin · Design and inspiration', ja: 'Cealin · デザインとインスピレーション', ko: 'Cealin · 디자인과 영감', es: 'Cealin · Diseño e inspiración' },
    'idx.latest': { zh: '最新动态', en: 'Latest', ja: '最新の投稿', ko: '최신 소식', es: 'Novedades' },
    'idx.visitor': { zh: '访客留言 →', en: 'Guest messages →', ja: 'ゲストのメッセージ →', ko: '게스트 메시지 →', es: 'Mensajes de invitados →' },
    'idx.visitorCount': { zh: '访客留言 {n} 条 →', en: '{n} guest messages →', ja: 'ゲストのメッセージ {n} 件 →', ko: '게스트 메시지 {n}개 →', es: '{n} mensajes de invitados →' },

    /* ---------- 桌面客户端页（client.html） ---------- */
    'client.navHome': { zh: '首页', en: 'Home', ja: 'ホーム', ko: '홈', es: 'Inicio' },
    'client.badge': { zh: '桌面客户端', en: 'Desktop client', ja: 'デスクトップ版', ko: '데스크톱 클라이언트', es: 'Cliente de escritorio' },
    'client.sub': { zh: '已登录，可直接浏览 Cealin', en: 'Signed in — browse Cealin right away', ja: 'ログイン済みですぐに閲覧できます', ko: '로그인되어 바로 둘러볼 수 있습니다', es: 'Sesión iniciada: explora Cealin al instante' },
    'client.account': { zh: '当前账号', en: 'Current account', ja: '現在のアカウント', ko: '현재 계정', es: 'Cuenta actual' },
    'client.anon': { zh: '未知账号', en: 'Unknown account', ja: '不明なアカウント', ko: '알 수 없는 계정', es: 'Cuenta desconocida' },
    'client.official': { zh: '官方', en: 'Official', ja: '公式', ko: '공식', es: 'Oficial' },
    'client.notice': { zh: '公告', en: 'Notices', ja: 'お知らせ', ko: '공지사항', es: 'Anuncios' },
    'client.readonly': { zh: '只读', en: 'read-only', ja: '閲覧のみ', ko: '읽기 전용', es: 'solo lectura' },
    'client.enterChat': { zh: '进入聊天室', en: 'Enter the chat', ja: 'チャットに参加', ko: '채팅방 들어가기', es: 'Entrar al chat' },
    'client.friends': { zh: '好友', en: 'Friends', ja: '友達', ko: '친구', es: 'Amigos' },
    'client.articles': { zh: '文章', en: 'Articles', ja: '記事', ko: '글', es: 'Artículos' },
    'client.webVersion': { zh: '在浏览器中打开网页版', en: 'Open the web version in a browser', ja: 'ブラウザでWeb版を開く', ko: '브라우저에서 웹 버전 열기', es: 'Abrir la versión web en el navegador' },

    /* ---------- 游客页 ---------- */
    'guest.title': { zh: '游客界面', en: 'Guest area', ja: 'ゲストページ', ko: '게스트 페이지', es: 'Zona de invitados' },
    'guest.sub': { zh: '以游客身份浏览 Cealin', en: 'Browsing Cealin as a guest', ja: 'ゲストとして Cealin を閲覧中', ko: '게스트로 Cealin 둘러보기', es: 'Explorando Cealin como invitado' },
    'guest.readonly': { zh: '游客只读', en: 'read-only', ja: '閲覧のみ', ko: '읽기 전용', es: 'solo lectura' },
    'guest.enterChat': { zh: '进入聊天室', en: 'Enter the chat', ja: 'チャットに参加', ko: '채팅방 들어가기', es: 'Entrar al chat' },
    'guest.accountTitle': { zh: '已有账号', en: 'Already have an account', ja: 'アカウントをお持ちの方', ko: '이미 계정이 있으신가요', es: '¿Ya tienes cuenta?' },
    'guest.accountSub': { zh: '登录后即可使用聊天室等全部功能', en: 'Sign in to unlock the chat room and the rest', ja: 'ログインするとチャットなどの全機能が使えます', ko: '로그인하면 채팅방 등 모든 기능을 사용할 수 있습니다', es: 'Inicia sesión para usar el chat y el resto de funciones' },
    'guest.accountBtn': { zh: '进入登录界面', en: 'Go to sign-in', ja: 'ログイン画面へ', ko: '로그인 화면으로', es: 'Ir a iniciar sesión' },
    'guest.noticeFallback': { zh: '欢迎来到 Cealin，公告内容加载中，请稍后再试。', en: 'Welcome to Cealin. The notice is still loading—please try again in a moment.', ja: 'Cealin へようこそ。お知らせを読み込み中です。しばらくしてからもう一度お試しください。', ko: 'Cealin에 오신 것을 환영합니다. 공지사항을 불러오는 중이니 잠시 후 다시 확인해 주세요.', es: 'Bienvenido a Cealin. El anuncio se está cargando; inténtalo de nuevo en un momento.' },

    /* ---------- 项目页 ---------- */
    'project.title': { zh: '项目', en: 'Projects', ja: 'プロジェクト', ko: '프로젝트', es: 'Proyectos' },
    'project.sub': { zh: '精选作品与创作实践', en: 'Selected works and creative practice', ja: '選りすぐりの作品と制作の記録', ko: '엄선한 작업과 창작의 기록', es: 'Obras seleccionadas y proceso creativo' },
    'project.aurora.tag': { zh: '视觉 · WebGL', en: 'Visual · WebGL', ja: 'ビジュアル · WebGL', ko: '비주얼 · WebGL', es: 'Visual · WebGL' },
    'project.aurora.desc': { zh: '极光视觉实验，基于 WebGL 的动态光影生成器，让色彩在夜幕中缓慢呼吸。', en: 'An aurora experiment: a WebGL light-and-shadow generator that lets colour breathe slowly through the night.', ja: 'オーロラをテーマにしたビジュアル実験。WebGL で光と影を動かし、色彩が夜空にゆっくりと息づくように揺らぎます。', ko: '오로라를 테마로 한 비주얼 실험입니다. WebGL로 빛과 그림자를 움직여, 색채가 밤하늘에서 천천히 숨 쉬듯 흔들립니다.', es: 'Un experimento inspirado en la aurora: un generador de luz y sombra en WebGL que hace que el color respire despacio en la noche.' },
    'project.nimbus.tag': { zh: '工具 · 笔记', en: 'Tool · Notes', ja: 'ツール · ノート', ko: '도구 · 노트', es: 'Herramienta · Notas' },
    'project.nimbus.desc': { zh: '极简轻量的离线笔记工具，只保留记录本身，专注、安静、零打扰。', en: 'A minimal offline notebook that keeps nothing but the note itself—quiet, focused and free of distractions.', ja: '必要最低限のオフラインノート。記録することだけに集中できる、静かで邪魔の入らないツールです。', ko: '꼭 필요한 것만 남긴 오프라인 노트 도구. 기록에만 집중할 수 있도록 조용하고 방해 요소가 없습니다.', es: 'Un cuaderno offline minimalista que conserva solo lo esencial: concentración, calma y cero distracciones.' },
    'project.sable.tag': { zh: '界面 · 主题', en: 'Interface · Themes', ja: 'UI · テーマ', ko: '인터페이스 · 테마', es: 'Interfaz · Temas' },
    'project.sable.desc': { zh: '为创作者打造的高质感暗色界面套件，克制、细腻、经得起长久凝视。', en: 'A refined dark interface kit for creators: restrained, delicate and made to be looked at for a long time.', ja: '作り手のための質感の高いダークUIキット。控えめで繊細、長く見つめても飽きのこない仕上がりです。', ko: '크리에이터를 위한 고급 다크 UI 키트. 절제되고 섬세하며 오래 바라봐도 편안합니다.', es: 'Un kit de interfaz oscura de alta calidad para creadores: sobrio, delicado y agradable de mirar durante horas.' },
    'project.drift.tag': { zh: '声音 · 氛围', en: 'Sound · Ambience', ja: 'サウンド · アンビエンス', ko: '사운드 · 앰비언스', es: 'Sonido · Ambiente' },
    'project.drift.desc': { zh: '沉浸式声景漫游，用风声、水声与山谷的回响，把时间放慢下来。', en: 'An immersive soundscape walk that slows time down with wind, water and the echo of the valley.', ja: '風の音、水の音、谷のこだまに身をゆだねる没入型サウンドスケープ。時間の流れがゆるやかになります。', ko: '바람 소리와 물소리, 계곡의 메아리에 몸을 맡기는 몰입형 사운드스케이프. 시간이 천천히 흐릅니다.', es: 'Un paseo sonoro inmersivo que ralentiza el tiempo con el viento, el agua y el eco del valle.' },
    'project.board': { zh: '访客留言', en: 'Guest messages', ja: 'ゲストのメッセージ', ko: '게스트 메시지', es: 'Mensajes de invitados' },
    'project.namePh': { zh: '昵称（默认访客）', en: 'Name (defaults to Guest)', ja: 'ニックネーム（未入力ならゲスト）', ko: '닉네임(입력하지 않으면 게스트)', es: 'Nombre (por defecto, Invitado)' },
    'project.textPh': { zh: '留下你的想法…', en: 'Share your thoughts…', ja: 'あなたの想いを残してください…', ko: '생각을 남겨 주세요…', es: 'Deja tu comentario…' },
    'project.submit': { zh: '发表留言', en: 'Post message', ja: '投稿する', ko: '남기기', es: 'Publicar' },
    'project.boardName': { zh: '云端留言板', en: 'Cloud guestbook', ja: 'クラウド掲示板', ko: '클라우드 방명록', es: 'Libro de visitas en la nube' },
    'project.boardEmpty': { zh: '还没有留言，写下第一条吧。', en: 'No messages yet—be the first to write one.', ja: 'まだメッセージはありません。最初のひとことを書いてみませんか。', ko: '아직 메시지가 없습니다. 첫 글을 남겨 보세요.', es: 'Aún no hay mensajes: sé el primero en escribir.' },
    'project.localMode': { zh: '本地模式', en: 'Local mode', ja: 'ローカルモード', ko: '로컬 모드', es: 'Modo local' },
    'project.localHint': { zh: '部署后可跨设备同步', en: 'Sync across devices once deployed', ja: 'デプロイすると端末をまたいで同期できます', ko: '배포하면 여러 기기에서 동기화됩니다', es: 'Se sincronizará entre dispositivos al desplegar' },
    'project.count': { zh: '{n} 条留言', en: '{n} messages', ja: '{n} 件のメッセージ', ko: '메시지 {n}개', es: '{n} mensajes' },

    /* ---------- 平台页 ---------- */
    'platform.title': { zh: '平台', en: 'Platform', ja: 'プラットフォーム', ko: '플랫폼', es: 'Plataforma' },
    'platform.sub': { zh: '内容发布与互动空间', en: 'A place to publish and connect', ja: '投稿と交流のための場所', ko: '게시와 소통을 위한 공간', es: 'Un espacio para publicar y conectar' },
    'platform.namePh': { zh: '昵称（默认访客）', en: 'Name (defaults to Guest)', ja: 'ニックネーム（未入力ならゲスト）', ko: '닉네임(입력하지 않으면 게스트)', es: 'Nombre (por defecto, Invitado)' },
    'platform.textPh': { zh: '分享此刻的想法或创作…', en: 'Share a thought or something you made…', ja: '今の想いや作品を共有しましょう…', ko: '지금의 생각이나 작업을 나눠 보세요…', es: 'Comparte una idea o algo que hayas creado…' },
    'platform.hint': { zh: '发布后展示在下方动态流', en: 'New posts appear in the feed below', ja: '投稿は下のタイムラインに表示されます', ko: '게시한 글은 아래 피드에 표시됩니다', es: 'Lo que publiques aparecerá en el muro de abajo' },
    'platform.publish': { zh: '发布动态', en: 'Post', ja: '投稿する', ko: '게시하기', es: 'Publicar' },
    'platform.feed': { zh: '创作与动态', en: 'Posts', ja: '作品とつぶやき', ko: '작업과 소식', es: 'Publicaciones' },
    'platform.count': { zh: '{n} 条动态', en: '{n} posts', ja: '{n} 件の投稿', ko: '게시물 {n}개', es: '{n} publicaciones' },

    /* ---------- 设置页 ---------- */
    'settings.title': { zh: '设置', en: 'Settings', ja: '設定', ko: '설정', es: 'Ajustes' },
    'settings.dark': { zh: '深色模式', en: 'Dark mode', ja: 'ダークモード', ko: '다크 모드', es: 'Modo oscuro' },
    'settings.notify': { zh: '通知提醒', en: 'Notifications', ja: '通知', ko: '알림', es: 'Notificaciones' },
    'settings.autoplay': { zh: '自动播放', en: 'Autoplay', ja: '自動再生', ko: '자동 재생', es: 'Reproducción automática' },
    'settings.feedback': { zh: '意见反馈', en: 'Feedback', ja: 'ご意見', ko: '의견', es: 'Sugerencias' },
    'settings.about': { zh: '关于', en: 'About', ja: 'このサイトについて', ko: '정보', es: 'Acerca de' },
    'settings.hint': { zh: '设置会自动保存到本地，下次打开仍然生效', en: 'Your settings are saved on this device and stay the way you left them', ja: '設定はこの端末に自動保存され、次回も引き継がれます', ko: '설정은 이 기기에 자동 저장되어 다음에도 그대로 유지됩니다', es: 'Los ajustes se guardan en este dispositivo y se mantienen la próxima vez' },
    'settings.version': { zh: 'CEALIN · 个人', en: 'CEALIN · Personal', ja: 'CEALIN · パーソナル', ko: 'CEALIN · 개인', es: 'CEALIN · Personal' },
    'settings.twofa': { zh: '二级验证（登录邮箱验证码）', en: 'Two-step verification (email code at sign-in)', ja: '二段階認証（ログイン時のメールコード）', ko: '2단계 인증(로그인 시 이메일 코드)', es: 'Verificación en dos pasos (código por correo al entrar)' },
    'settings.twofaHint': { zh: '开启后登录需邮箱验证码；关闭则仅凭密码登录', en: 'On: signing in also needs an email code. Off: your password alone is enough.', ja: 'オンにするとログイン時にメールの確認コードが必要です。オフならパスワードのみで入れます。', ko: '켜면 로그인 시 이메일 인증 코드가 필요하고, 끄면 비밀번호만으로 로그인합니다.', es: 'Activado: al entrar también se pide un código por correo. Desactivado: basta la contraseña.' },
    'settings.twofaMail': { zh: '验证码将发送至已绑定邮箱：{mail}', en: 'Codes go to your bound email: {mail}', ja: '確認コードは登録メール（{mail}）に届きます', ko: '인증 코드는 등록된 이메일({mail})로 전송됩니다', es: 'Los códigos se envían a tu correo vinculado: {mail}' },
    'settings.twofaPwdTip': { zh: '请输入当前密码以确认', en: 'Enter your current password to confirm', ja: '確認のため現在のパスワードを入力してください', ko: '확인을 위해 현재 비밀번호를 입력하세요', es: 'Escribe tu contraseña actual para confirmar' },
    'settings.confirm': { zh: '确定', en: 'Confirm', ja: '確定', ko: '확인', es: 'Confirmar' },
    'settings.cancel': { zh: '取消', en: 'Cancel', ja: 'キャンセル', ko: '취소', es: 'Cancelar' },
    'settings.twofaSaved': { zh: '已开启二级验证，下次登录需输入邮箱验证码', en: 'Two-step verification is on—next sign-in needs an email code', ja: '二段階認証を有効にしました。次回ログイン時はメールの確認コードが必要です', ko: '2단계 인증을 켰습니다. 다음 로그인부터 이메일 인증 코드가 필요합니다', es: 'Verificación en dos pasos activada: el próximo acceso pedirá un código por correo' },
    'settings.twofaNeedEmail': { zh: '该账号尚未绑定邮箱，请先在账号页绑定邮箱后再开启', en: 'No email is linked to this account yet—link one on the account page first', ja: 'このアカウントにはメールが未登録です。先にアカウントページで登録してください', ko: '아직 이메일이 연결되지 않았습니다. 먼저 계정 페이지에서 이메일을 등록하세요', es: 'Esta cuenta no tiene correo vinculado: vincúlalo antes en la página de cuenta' },
    'settings.twofaOffTip': { zh: '已关闭二级验证，以后登录只需密码', en: 'Two-step verification is off—from now on your password alone signs you in', ja: '二段階認証を無効にしました。今後はパスワードのみでログインできます', ko: '2단계 인증을 껐습니다. 이제 비밀번호만으로 로그인합니다', es: 'Verificación en dos pasos desactivada: desde ahora basta tu contraseña' },

    /* ---------- 公告管理 ---------- */
    'na.title': { zh: '公告管理', en: 'Notice management', ja: 'お知らせ管理', ko: '공지사항 관리', es: 'Gestión de anuncios' },
    'na.sub': { zh: '在线编辑 · 保存后即时生效', en: 'Edit online—changes go live as soon as you save', ja: 'オンラインで編集 · 保存するとすぐ反映されます', ko: '온라인 편집 · 저장하면 바로 반영됩니다', es: 'Edita en línea: los cambios se publican al guardar' },
    'na.loginTip': { zh: '仅管理员可编辑公告，请输入密码后进入编辑界面', en: 'Only admins can edit the notice. Enter the password to continue.', ja: 'お知らせを編集できるのは管理者のみです。パスワードを入力して進んでください。', ko: '공지사항은 관리자만 수정할 수 있습니다. 비밀번호를 입력하고 진행해 주세요.', es: 'Solo los administradores pueden editar el anuncio. Introduce la contraseña para continuar.' },
    'na.clientOnly': { zh: '公告管理仅在 Cealin-admin 管理员客户端内开放，请使用管理员专用客户端进入。', en: 'Notice management is available only inside the Cealin-admin client. Please use the admin app.', ja: 'お知らせ管理は Cealin-admin クライアント内でのみ利用できます。管理者専用アプリから入ってください。', ko: '공지사항 관리는 Cealin-admin 클라이언트에서만 사용할 수 있습니다. 관리자 전용 앱으로 접속해 주세요.', es: 'La gestión de anuncios solo está disponible en el cliente Cealin-admin. Usa la app de administración.' },
    'na.viewTitle': { zh: '当前公告', en: 'Current notice', ja: '現在のお知らせ', ko: '현재 공지사항', es: 'Anuncio actual' },
    'na.viewEmpty': { zh: '暂无公告', en: 'No notice yet', ja: 'お知らせはまだありません', ko: '등록된 공지사항이 없습니다', es: 'Todavía no hay anuncios' },
    'na.pwdPh': { zh: '管理员密码', en: 'Admin password', ja: '管理者パスワード', ko: '관리자 비밀번호', es: 'Contraseña de administrador' },
    'na.verify': { zh: '验证身份', en: 'Verify', ja: '認証する', ko: '인증하기', es: 'Verificar' },
    'na.pwdHint': { zh: '管理员密码不对外公开，如需修改可在 KV 键 admin_pwd 中调整', en: 'The admin password is private; to change it, edit the admin_pwd key in KV', ja: '管理者パスワードは公開していません。変更する場合は KV の admin_pwd キーを編集してください', ko: '관리자 비밀번호는 공개되지 않습니다. 변경하려면 KV의 admin_pwd 키를 수정하세요', es: 'La contraseña de administrador no es pública; para cambiarla, edita la clave admin_pwd en KV' },
    'na.editTip': { zh: '公告内容（2000 字以内，留空保存将恢复默认公告）', en: 'Notice content (up to 2,000 characters; saving an empty field restores the default notice)', ja: 'お知らせの内容（2,000 文字以内。空欄で保存すると既定のお知らせに戻ります）', ko: '공지사항 내용(2,000자 이내, 비워 두고 저장하면 기본 공지로 돌아갑니다)', es: 'Contenido del anuncio (máx. 2000 caracteres; si lo dejas vacío, se restaura el anuncio predeterminado)' },
    'na.textPh': { zh: '在此输入公告内容……', en: 'Write the notice here…', ja: 'ここにお知らせの内容を入力してください…', ko: '여기에 공지사항 내용을 입력하세요…', es: 'Escribe aquí el anuncio…' },
    'na.save': { zh: '保存公告', en: 'Save notice', ja: 'お知らせを保存', ko: '공지 저장', es: 'Guardar anuncio' },
    'na.msg.deploy': { zh: '部署后可在线更新公告', en: 'Deploy to update the notice online', ja: 'デプロイするとオンラインで更新できます', ko: '배포하면 온라인에서 수정할 수 있습니다', es: 'Despliega para actualizar el anuncio en línea' },
    'na.msg.pwdEmpty': { zh: '请输入密码', en: 'Please enter the password', ja: 'パスワードを入力してください', ko: '비밀번호를 입력해 주세요', es: 'Introduce la contraseña' },
    'na.msg.deployLogin': { zh: '部署后可在线登录', en: 'Deploy to sign in online', ja: 'デプロイするとオンラインでログインできます', ko: '배포하면 온라인에서 로그인할 수 있습니다', es: 'Despliega para iniciar sesión en línea' },
    'na.msg.pwdWrong': { zh: '密码错误', en: 'Incorrect password', ja: 'パスワードが違います', ko: '비밀번호가 올바르지 않습니다', es: 'Contraseña incorrecta' },
    'na.msg.tooLong': { zh: '公告内容不能超过2000字', en: 'The notice cannot exceed 2,000 characters', ja: 'お知らせは 2,000 文字以内で入力してください', ko: '공지사항은 2,000자를 넘을 수 없습니다', es: 'El anuncio no puede superar los 2000 caracteres' },
    'na.msg.expired': { zh: '管理员身份已过期，请刷新页面重新登录', en: 'Your admin session has expired. Refresh the page and sign in again.', ja: '管理者の認証が切れました。ページを再読み込みしてログインし直してください。', ko: '관리자 인증이 만료되었습니다. 페이지를 새로 고친 뒤 다시 로그인해 주세요.', es: 'Tu sesión de administrador ha caducado. Actualiza la página y vuelve a entrar.' },
    'na.msg.saved': { zh: '公告已保存', en: 'Notice saved', ja: 'お知らせを保存しました', ko: '공지사항을 저장했습니다', es: 'Anuncio guardado' },
    'na.msg.saveFailed': { zh: '保存失败', en: 'Couldn’t save', ja: '保存に失敗しました', ko: '저장하지 못했습니다', es: 'No se pudo guardar' },
    'na.msg.translated': { zh: '公告已保存，并已自动翻译为 5 种语言', en: 'Notice saved and auto-translated into 5 languages', ja: 'お知らせを保存し、5 言語に自動翻訳しました', ko: '공지사항을 저장하고 5개 언어로 자동 번역했습니다', es: 'Anuncio guardado y traducido automáticamente a 5 idiomas' },
    'na.msg.translateFail': { zh: '公告已保存，但部分语言翻译失败，这些语言将显示中文原文', en: 'Notice saved, but some translations failed—those languages will show the Chinese original', ja: 'お知らせは保存しましたが、一部の言語の翻訳に失敗しました。その言語では中国語の原文を表示します', ko: '공지사항은 저장했지만 일부 언어 번역에 실패했습니다. 해당 언어에서는 중국어 원문이 표시됩니다', es: 'Anuncio guardado, pero algunas traducciones fallaron; esos idiomas mostrarán el original en chino' },

    /* ---------- 建议页 ---------- */
    'sug.title': { zh: '建议', en: 'Feedback', ja: 'ご意見', ko: '의견', es: 'Sugerencias' },
    'sug.sub': { zh: '你的想法，让 Cealin 更好', en: 'Your ideas make Cealin better', ja: 'あなたの声が Cealin を良くします', ko: '여러분의 의견이 Cealin을 더 좋게 만듭니다', es: 'Tus ideas hacen que Cealin mejore' },
    'sug.boxTitle': { zh: '提交建议', en: 'Send feedback', ja: 'ご意見を送る', ko: '의견 보내기', es: 'Enviar sugerencia' },
    'sug.tip': { zh: '可匿名提交，昵称留空将记为「匿名」；邮箱仅用于管理员回复，不会公开展示。', en: 'You can stay anonymous—leave the name blank and you’ll appear as “Anonymous”. Your email is used only for replies and is never shown publicly.', ja: '匿名で送信できます。ニックネームを空欄にすると「匿名」として扱われます。メールアドレスは返信のみに使用し、公開されることはありません。', ko: '익명으로 보낼 수 있습니다. 닉네임을 비워 두면 ‘익명’으로 표시됩니다. 이메일은 답변에만 사용되며 공개되지 않습니다.', es: 'Puedes enviarlo de forma anónima: si dejas el nombre vacío aparecerás como «Anónimo». El correo solo se usa para responderte y nunca se muestra públicamente.' },
    'sug.name': { zh: '昵称（可选）', en: 'Name (optional)', ja: 'ニックネーム（任意）', ko: '닉네임(선택)', es: 'Nombre (opcional)' },
    'sug.namePh': { zh: '留空则记为匿名', en: 'Leave blank to stay anonymous', ja: '空欄の場合は匿名になります', ko: '비워 두면 익명으로 표시됩니다', es: 'Déjalo vacío para permanecer en el anonimato' },
    'sug.email': { zh: '邮箱（可选）', en: 'Email (optional)', ja: 'メールアドレス（任意）', ko: '이메일(선택)', es: 'Correo electrónico (opcional)' },
    'sug.emailPh': { zh: '选填', en: 'Optional', ja: '任意', ko: '선택 사항', es: 'Opcional' },
    'sug.content': { zh: '建议内容', en: 'Your suggestion', ja: 'ご意見の内容', ko: '의견 내용', es: 'Tu sugerencia' },
    'sug.contentPh': { zh: '写下你的建议、反馈或想法…', en: 'Tell us what you’d like to see improved…', ja: 'ご意見やフィードバック、アイデアをお書きください…', ko: '개선 의견이나 피드백, 아이디어를 적어 주세요…', es: 'Cuéntanos qué te gustaría mejorar…' },
    'sug.count': { zh: '{n} / 1000', en: '{n} / 1000', ja: '{n} / 1000', ko: '{n} / 1000', es: '{n} / 1000' },
    'sug.submit': { zh: '提交建议', en: 'Send suggestion', ja: '送信する', ko: '보내기', es: 'Enviar sugerencia' },
    'sug.msg.empty': { zh: '建议内容不能为空', en: 'Please write your suggestion first', ja: 'ご意見の内容を入力してください', ko: '의견 내용을 입력해 주세요', es: 'Escribe tu sugerencia primero' },
    'sug.msg.tooLong': { zh: '建议内容不能超过 1000 字', en: 'Suggestions cannot exceed 1,000 characters', ja: 'ご意見は 1,000 文字以内で入力してください', ko: '의견은 1,000자를 넘을 수 없습니다', es: 'La sugerencia no puede superar los 1000 caracteres' },
    'sug.msg.emailBad': { zh: '邮箱格式不正确', en: 'That email address doesn’t look right', ja: 'メールアドレスの形式が正しくありません', ko: '이메일 형식이 올바르지 않습니다', es: 'El correo no parece válido' },
    'sug.msg.sending': { zh: '提交中…', en: 'Sending…', ja: '送信中…', ko: '보내는 중…', es: 'Enviando…' },
    'sug.msg.sent': { zh: '建议已提交，感谢你的反馈！', en: 'Sent—thank you for the feedback!', ja: '送信しました。ご意見ありがとうございます！', ko: '보냈습니다. 의견 감사합니다!', es: '¡Enviado! Gracias por tu opinión.' },
    'sug.msg.failed': { zh: '提交失败，请稍后重试', en: 'Couldn’t send—please try again in a moment', ja: '送信できませんでした。しばらくしてから再度お試しください', ko: '보내지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo enviar; inténtalo de nuevo en un momento' },
    'sug.msg.netErr': { zh: '网络异常，提交失败', en: 'Network error—nothing was sent', ja: '通信エラーで送信できませんでした', ko: '네트워크 오류로 보내지 못했습니다', es: 'Error de red: no se envió nada' },

    /* ---------- 管理页 ---------- */
    'ad.title': { zh: '管理员界面', en: 'Admin console', ja: '管理画面', ko: '관리자 페이지', es: 'Panel de administración' },
    'ad.sub': { zh: '欢迎回来，管理员', en: 'Welcome back, admin', ja: 'おかえりなさい、管理者さま', ko: '다시 오신 것을 환영합니다, 관리자님', es: 'Bienvenido de nuevo, administrador' },
    'ad.noticeTitle': { zh: '编辑公告', en: 'Edit notice', ja: 'お知らせを編集', ko: '공지사항 편집', es: 'Editar anuncio' },
    'ad.authTip': { zh: '管理员会话已过期，请返回首页重新登录。', en: 'Your admin session has expired. Please go back to the home page and sign in again.', ja: '管理者セッションの有効期限が切れました。ホームに戻ってログインし直してください。', ko: '관리자 세션이 만료되었습니다. 홈으로 돌아가 다시 로그인해 주세요.', es: 'Tu sesión de administrador ha caducado. Vuelve al inicio e inicia sesión de nuevo.' },
    'ad.textPh': { zh: '输入公告内容…', en: 'Write the notice…', ja: 'お知らせの内容を入力…', ko: '공지사항 내용 입력…', es: 'Escribe el anuncio…' },
    'ad.saveNotice': { zh: '保存公告', en: 'Save notice', ja: 'お知らせを保存', ko: '공지 저장', es: 'Guardar anuncio' },
    'ad.roomsTitle': { zh: '聊天室管理', en: 'Chat rooms', ja: 'チャットルーム管理', ko: '채팅방 관리', es: 'Salas de chat' },
    'ad.roomsTip': { zh: '查看已注册房间代码、消息数量与昵称占用情况。', en: 'Review registered room codes, message counts and the names in use.', ja: '登録済みのルームコード、メッセージ数、使用中のニックネームを確認できます。', ko: '등록된 방 코드와 메시지 수, 사용 중인 닉네임을 확인합니다.', es: 'Consulta los códigos de sala registrados, el número de mensajes y los nombres en uso.' },
    'ad.refresh': { zh: '刷新列表', en: 'Refresh', ja: '更新', ko: '새로 고침', es: 'Actualizar' },
    'ad.sugTitle': { zh: '建议管理', en: 'Feedback', ja: 'ご意見の管理', ko: '의견 관리', es: 'Gestión de sugerencias' },
    'ad.sugTip': { zh: '查看访客提交的建议，可删除单条。', en: 'Review suggestions from visitors and delete individual entries.', ja: 'ゲストから届いたご意見を確認し、必要に応じて削除できます。', ko: '방문자가 보낸 의견을 확인하고 개별 삭제할 수 있습니다.', es: 'Revisa las sugerencias recibidas y elimina las que quieras.' },
    'ad.enter': { zh: '进入聊天室', en: 'Enter the chat', ja: 'チャットに参加', ko: '채팅방 들어가기', es: 'Entrar al chat' },
    'ad.back': { zh: '返回首页', en: 'Back to home', ja: 'ホームに戻る', ko: '홈으로 돌아가기', es: 'Volver al inicio' },
    'ad.neverActive': { zh: '从未活跃', en: 'Never active', ja: '稼働なし', ko: '활동 없음', es: 'Sin actividad' },
    'ad.querying': { zh: '查询中…', en: 'Loading…', ja: '照会中…', ko: '조회 중…', es: 'Consultando…' },
    'ad.roomCount': { zh: '已注册房间 {n} 个', en: '{n} rooms registered', ja: '登録ルーム {n} 件', ko: '등록된 방 {n}개', es: '{n} salas registradas' },
    'ad.roomEmpty': { zh: '暂无已注册房间', en: 'No rooms registered yet', ja: '登録されたルームはありません', ko: '등록된 방이 없습니다', es: 'Aún no hay salas registradas' },
    'ad.names': { zh: '昵称：', en: 'Names: ', ja: 'ニックネーム：', ko: '닉네임: ', es: 'Nombres: ' },
    'ad.online': { zh: '（在线）', en: ' (online)', ja: '（オンライン）', ko: ' (온라인)', es: ' (en línea)' },
    'ad.noNames': { zh: '暂无昵称占用', en: 'No names in use', ja: '使用中のニックネームはありません', ko: '사용 중인 닉네임 없음', es: 'Sin nombres en uso' },
    'ad.revoke': { zh: '取消授权', en: 'Unverify', ja: '認証を取り消す', ko: '인증 취소', es: 'Quitar verificación' },
    'ad.verify': { zh: '官方授权', en: 'Verify', ja: '公式認証', ko: '공식 인증', es: 'Verificar' },
    'ad.bannedWord': { zh: '已封禁', en: 'Banned', ja: '利用停止中', ko: '차단됨', es: 'Bloqueada' },
    'ad.banWord': { zh: '封禁', en: 'Ban', ja: '利用停止', ko: '차단', es: 'Bloquear' },
    'ad.bannedTag': { zh: '已封禁 · {t}', en: 'Banned · {t}', ja: '利用停止 · {t}', ko: '차단 · {t}', es: 'Bloqueada · {t}' },
    'ad.verifiedTag': { zh: '官方认证 · {t}', en: 'Verified · {t}', ja: '公式認証 · {t}', ko: '공식 인증 · {t}', es: 'Verificada · {t}' },
    'ad.roomMeta': { zh: '消息 {m} 条 · 在线 {o} 人 · 最近活跃 {t}', en: '{m} messages · {o} online · last active {t}', ja: 'メッセージ {m} 件 · オンライン {o} 人 · 最終活動 {t}', ko: '메시지 {m}개 · 온라인 {o}명 · 최근 활동 {t}', es: '{m} mensajes · {o} en línea · última actividad {t}' },
    'ad.reported': { zh: '该房间被举报过', en: 'This room has been reported', ja: '通報されたルームです', ko: '신고된 방입니다', es: 'Esta sala ha sido reportada' },
    'ad.relogin': { zh: '请返回首页重新登录后使用', en: 'Please go back to the home page and sign in again', ja: 'ホームに戻ってログインし直してください', ko: '홈으로 돌아가 다시 로그인해 주세요', es: 'Vuelve al inicio e inicia sesión de nuevo' },
    'ad.pwdExpired': { zh: '密码错误或登录已过期，请返回首页重新登录', en: 'Incorrect password or session expired—go back to the home page and sign in again', ja: 'パスワードが違うか、ログインの有効期限が切れています。ホームに戻ってログインし直してください', ko: '비밀번호가 틀렸거나 로그인이 만료되었습니다. 홈으로 돌아가 다시 로그인해 주세요', es: 'Contraseña incorrecta o sesión caducada: vuelve al inicio e inicia sesión de nuevo' },
    'ad.queryFailed': { zh: '查询失败，请稍后重试', en: 'Couldn’t load—please try again in a moment', ja: '取得に失敗しました。しばらくしてから再度お試しください', ko: '불러오지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo cargar; inténtalo de nuevo en un momento' },
    'ad.netQuery': { zh: '网络异常，查询失败', en: 'Network error—nothing was loaded', ja: '通信エラーで取得できませんでした', ko: '네트워크 오류로 불러오지 못했습니다', es: 'Error de red: no se pudo cargar' },
    'ad.deleted': { zh: '已删除 {code}，云端数据已全部清除', en: 'Deleted {code}; all its cloud data has been cleared', ja: '{code} を削除しました。クラウド上のデータもすべて消去されました', ko: '{code}을(를) 삭제했습니다. 클라우드 데이터도 모두 지웠습니다', es: 'Se eliminó {code} y se borraron todos sus datos en la nube' },
    'ad.verifiedDone': { zh: '已授权 {code} 为官方认证房间', en: '{code} is now a verified room', ja: '{code} を公式認証ルームにしました', ko: '{code}을(를) 공식 인증 방으로 지정했습니다', es: '{code} ahora es una sala verificada' },
    'ad.unverifiedDone': { zh: '已取消 {code} 的官方授权', en: 'Verification removed from {code}', ja: '{code} の公式認証を取り消しました', ko: '{code}의 공식 인증을 취소했습니다', es: 'Se retiró la verificación de {code}' },
    'ad.bannedDone': { zh: '已封禁 {code}', en: '{code} has been banned', ja: '{code} を利用停止にしました', ko: '{code}을(를) 차단했습니다', es: 'Se bloqueó {code}' },
    'ad.opFailed': { zh: '操作失败，请稍后重试', en: 'That didn’t work—please try again in a moment', ja: '操作に失敗しました。しばらくしてから再度お試しください', ko: '작업을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo completar; inténtalo de nuevo en un momento' },
    'ad.netOp': { zh: '网络异常，操作失败', en: 'Network error—nothing changed', ja: '通信エラーで操作できませんでした', ko: '네트워크 오류로 작업하지 못했습니다', es: 'Error de red: no se aplicó ningún cambio' },
    'ad.confirmBan': { zh: '确认封禁聊天室 {code} ？封禁后该房间将被标记，10 天后自动清除。', en: 'Ban room {code}? It will be flagged and cleared automatically after 10 days.', ja: 'ルーム {code} を利用停止にしますか？ 停止後はマークされ、10 日後に自動で削除されます。', ko: '{code} 방을 차단할까요? 차단되면 표시되며 10일 후 자동으로 정리됩니다.', es: '¿Bloquear la sala {code}? Quedará marcada y se eliminará automáticamente en 10 días.' },
    'ad.confirmVerify': { zh: '确认授权聊天室 {code} 为官方认证房间？授权后该房间将显示认证横幅与金色 V 标。', en: 'Verify room {code}? Verified rooms show a banner and a gold badge.', ja: 'ルーム {code} を公式認証にしますか？ 認証後はバナーと金色のVマークが表示されます。', ko: '{code} 방을 공식 인증할까요? 인증되면 배너와 금색 V 표시가 나타납니다.', es: '¿Verificar la sala {code}? Las salas verificadas muestran un banner y una insignia dorada.' },
    'ad.confirmUnverify': { zh: '确认取消聊天室 {code} 的官方授权？', en: 'Remove verification from room {code}?', ja: 'ルーム {code} の公式認証を取り消しますか？', ko: '{code} 방의 공식 인증을 취소할까요?', es: '¿Retirar la verificación de la sala {code}?' },
    'ad.confirmDelete': { zh: '确认删除聊天室 {code} ？将立即清除该房间全部数据（消息、昵称、在线状态），不可恢复。', en: 'Delete room {code}? All its data—messages, names and presence—will be erased immediately and cannot be recovered.', ja: 'ルーム {code} を削除しますか？ メッセージ、ニックネーム、オンライン状況などすべてのデータが直ちに消去され、元に戻せません。', ko: '{code} 방을 삭제할까요? 메시지, 닉네임, 접속 상태 등 모든 데이터가 즉시 삭제되며 복구할 수 없습니다.', es: '¿Eliminar la sala {code}? Se borrarán de inmediato todos sus datos (mensajes, nombres y presencia) y no se podrán recuperar.' },
    'ad.sugCount': { zh: '共 {n} 条建议', en: '{n} suggestions', ja: 'ご意見 {n} 件', ko: '의견 {n}개', es: '{n} sugerencias' },
    'ad.sugEmpty': { zh: '暂无建议', en: 'No suggestions yet', ja: 'ご意見はまだありません', ko: '의견이 없습니다', es: 'Aún no hay sugerencias' },
    'ad.noEmail': { zh: '未留邮箱', en: 'no email', ja: 'メール未登録', ko: '이메일 없음', es: 'sin correo' },
    'ad.sugDeleted': { zh: '建议已删除', en: 'Suggestion deleted', ja: 'ご意見を削除しました', ko: '의견을 삭제했습니다', es: 'Sugerencia eliminada' },
    'ad.roomDeleted': { zh: '聊天室 {code} 已删除', en: 'Room {code} deleted', ja: 'チャットルーム {code} を削除しました', ko: '채팅방 {code}이(가) 삭제되었습니다', es: 'Sala {code} eliminada' },
    'ad.confirmDelSug': { zh: '确认删除这条建议？删除后不可恢复。', en: 'Delete this suggestion? This can’t be undone.', ja: 'このご意見を削除しますか？ 削除すると元に戻せません。', ko: '이 의견을 삭제할까요? 삭제 후에는 되돌릴 수 없습니다.', es: '¿Eliminar esta sugerencia? No se puede deshacer.' },
    'ad.noticeCount': { zh: '{n} / 2000', en: '{n} / 2000', ja: '{n} / 2000', ko: '{n} / 2000', es: '{n} / 2000' },

    'ad.noticeEmpty': { zh: '公告内容不能为空', en: 'The notice cannot be empty', ja: 'お知らせの内容を入力してください', ko: '공지사항 내용을 입력해 주세요', es: 'El anuncio no puede estar vacío' },
    'ad.noticeTooLong': { zh: '公告内容不能超过2000字', en: 'The notice cannot exceed 2,000 characters', ja: 'お知らせは 2,000 文字以内で入力してください', ko: '공지사항은 2,000자를 넘을 수 없습니다', es: 'El anuncio no puede superar los 2000 caracteres' },
    'ad.noticeSaved': { zh: '公告已保存', en: 'Notice saved', ja: 'お知らせを保存しました', ko: '공지사항을 저장했습니다', es: 'Anuncio guardado' },
    'ad.noticeSaveFailed': { zh: '保存失败，请稍后重试', en: 'Couldn’t save—please try again in a moment', ja: '保存に失敗しました。しばらくしてから再度お試しください', ko: '저장하지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo guardar; inténtalo de nuevo en un momento' },
    'ad.noticeTranslated': { zh: '公告已保存，并已自动翻译为 5 种语言', en: 'Notice saved and auto-translated into 5 languages', ja: 'お知らせを保存し、5 言語に自動翻訳しました', ko: '공지사항을 저장하고 5개 언어로 자동 번역했습니다', es: 'Anuncio guardado y traducido automáticamente a 5 idiomas' },
    'ad.noticeTranslateFail': { zh: '公告已保存，但部分语言翻译失败，这些语言将显示中文原文', en: 'Notice saved, but some translations failed—those languages will show the Chinese original', ja: 'お知らせは保存しましたが、一部の言語の翻訳に失敗しました。その言語では中国語の原文を表示します', ko: '공지사항은 저장했지만 일부 언어 번역에 실패했습니다. 해당 언어에서는 중국어 원문이 표시됩니다', es: 'Anuncio guardado, pero algunas traducciones fallaron; esos idiomas mostrarán el original en chino' },
    'ad.netSave': { zh: '网络异常，保存失败', en: 'Network error—nothing was saved', ja: '通信エラーで保存できませんでした', ko: '네트워크 오류로 저장하지 못했습니다', es: 'Error de red: no se guardó nada' },
    'ad.noticeFallback': { zh: '欢迎来到 Cealin，请文明交流。', en: 'Welcome to Cealin. Please keep the conversation friendly.', ja: 'Cealin へようこそ。お互い気持ちよくやり取りしましょう。', ko: 'Cealin에 오신 것을 환영합니다. 서로 배려하며 대화해 주세요.', es: 'Bienvenido a Cealin. Mantengamos una conversación respetuosa.' },
    'ad.offTitle': { zh: '官方账号', en: 'Official accounts', ja: '公式アカウント', ko: '공식 계정', es: 'Cuentas oficiales' },
    'ad.offDesc': { zh: '按编号或名称搜索账号（支持部分匹配，不区分大小写），也可直接查看全部账号；可授予或取消官方身份。官方账号在聊天室发言时昵称后显示金色「官方」标识。', en: 'Search by account ID or name (partial match, case-insensitive), or browse all accounts at once. You can grant or revoke official status; official accounts show a gold “Official” badge after their name in chat.', ja: 'アカウントIDまたは名前で検索できます（部分一致・大文字小文字を区別しません）。すべてのアカウントを一覧表示することもできます。公式ステータスの付与・解除が可能で、公式アカウントはチャットで名前の後に金色の「公式」バッジが表示されます。', ko: '계정 ID 또는 이름으로 검색할 수 있습니다(부분 일치, 대소문자 구분 없음). 전체 계정을 한 번에 볼 수도 있습니다. 공식 상태를 부여하거나 해제할 수 있으며, 공식 계정은 채팅에서 이름 뒤에 금색 「공식」 배지가 표시됩니다.', es: 'Busca por ID o nombre de cuenta (coincidencia parcial, sin distinguir mayúsculas) o consulta todas las cuentas de una vez. Puedes conceder o retirar el estado oficial; las cuentas oficiales muestran una insignia dorada «Oficial» tras su nombre en el chat.' },
    'ad.offPh': { zh: '输入编号或名称（可输入部分）', en: 'Account ID or name (partial is fine)', ja: 'IDまたは名前を入力（一部でも可）', ko: 'ID 또는 이름 입력(일부만 입력해도 됨)', es: 'ID o nombre (puede ser parcial)' },
    'ad.offSearch': { zh: '搜索', en: 'Search', ja: '検索', ko: '검색', es: 'Buscar' },
    'ad.offSearching': { zh: '搜索中…', en: 'Searching…', ja: '検索中…', ko: '검색 중…', es: 'Buscando…' },
    'ad.offNeedQuery': { zh: '请先输入编号再搜索', en: 'Enter an ID to search', ja: 'IDを入力してから検索してください', ko: 'ID를 입력한 뒤 검색해 주세요', es: 'Introduce un ID para buscar' },
    'ad.offCount': { zh: '匹配账号 {n} 个', en: '{n} accounts matched', ja: '一致するアカウント {n} 件', ko: '일치하는 계정 {n}개', es: '{n} cuentas coinciden' },
    'ad.offEmpty': { zh: '没有匹配的账号', en: 'No accounts matched', ja: '一致するアカウントはありません', ko: '일치하는 계정이 없습니다', es: 'Ninguna cuenta coincide' },
    'ad.offTruncated': { zh: '匹配结果较多，仅显示前 50 个，请输入更完整的编号或名称缩小范围', en: 'Too many matches—showing the first 50. Enter a fuller ID or name to narrow it down.', ja: '一致件数が多いため先頭50件のみ表示しています。IDまたは名前を詳しく入力して絞り込んでください', ko: '일치 결과가 많아 앞의 50개만 표시합니다. ID 또는 이름을 더 정확히 입력해 범위를 좁혀 주세요', es: 'Hay demasiadas coincidencias: se muestran las primeras 50. Escribe un ID o nombre más completo para acotar.' },
    'ad.ovTitle': { zh: '概览', en: 'Overview', ja: '概要', ko: '개요', es: 'Resumen' },
    'ad.ovDesc': { zh: '在线人数、账号总数与聊天室数为实时读取结果；消息条数为抽样估算、存储占用为抽样推算，仅供容量参考。统计与搜索结果最多缓存 60 秒。', en: 'Online users, total accounts and chat rooms are read live; message totals are sampled estimates and storage usage is extrapolated, for capacity reference only. Stats and searches are cached for up to 60 seconds.', ja: 'オンライン人数・アカウント総数・チャットルーム数はリアルタイムに取得した値です。メッセージ数はサンプリングによる推定値、ストレージ使用量は抽出推算値で、容量の目安としてのみご利用ください。統計と検索の結果は最大 60 秒キャッシュされます。', ko: '온라인 인원, 전체 계정 수, 채팅방 수는 실시간으로 읽은 값입니다. 메시지 수는 표본 추정치, 저장 공간 사용량은 표본 추산치로 용량 참고용입니다. 통계와 검색 결과는 최대 60초간 캐시됩니다.', es: 'Los usuarios en línea, las cuentas totales y las salas se leen en tiempo real; el total de mensajes es una estimación por muestreo y el almacenamiento se extrapola, solo como referencia de capacidad. Las estadísticas y búsquedas se guardan en caché hasta 60 segundos.' },
    'ad.ovOnline': { zh: '在线人数', en: 'Online now', ja: 'オンライン人数', ko: '온라인 인원', es: 'En línea' },
    'ad.ovRate': { zh: '占账号总数 {p}%', en: '{p}% of all accounts', ja: '全アカウントの {p}%', ko: '전체 계정의 {p}%', es: '{p}% del total de cuentas' },
    'ad.ovNoAccount': { zh: '暂无账号数据', en: 'No accounts yet', ja: 'アカウントデータがありません', ko: '계정 데이터가 없습니다', es: 'Aún no hay datos de cuentas' },
    'ad.ovAccounts': { zh: '账号总数', en: 'Total accounts', ja: 'アカウント総数', ko: '전체 계정 수', es: 'Cuentas totales' },
    'ad.ovOffline': { zh: '离线 {n} 个', en: '{n} offline', ja: 'オフライン {n} 件', ko: '오프라인 {n}개', es: '{n} sin conexión' },
    'ad.ovRooms': { zh: '聊天室数量', en: 'Chat rooms', ja: 'チャットルーム数', ko: '채팅방 수', es: 'Salas de chat' },
    'ad.ovRoomsSub': { zh: '已读取 {n} 个房间的消息数', en: 'Message counts read from {n} rooms', ja: '{n} 件のルームからメッセージ数を取得', ko: '{n}개 방의 메시지 수를 읽음', es: 'Recuento de mensajes leído en {n} salas' },
    'ad.ovMessages': { zh: '消息总条数', en: 'Total messages', ja: 'メッセージ総数', ko: '전체 메시지 수', es: 'Mensajes totales' },
    'ad.ovMessagesSub': { zh: '按全部聊天室累计', en: 'Summed across all chat rooms', ja: 'すべてのルームの合計', ko: '모든 채팅방 합계', es: 'Suma de todas las salas' },
    'ad.ovMessagesEst': {
      zh: '抽样 {n} 个房间估算（共 {t} 个房间），非全量精确值',
      en: 'Estimated from {n} of {t} rooms—not an exact total',
      ja: '{t} 件中 {n} 件のルームを抽出した推定値（全体の正確な値ではありません）',
      ko: '{t}개 중 {n}개 방을 표본으로 한 추정치(전체 정확값 아님)',
      es: 'Estimado a partir de {n} de {t} salas; no es un total exacto'
    },
    'ad.ovQuota': {
      zh: '容量与配额 · 心跳间隔 <b>{h}</b> 分钟 · 在线判定 <b>{w}</b> 分钟 · 按 <b>{d}</b> 位日活、人均在线 <b>{m}</b> 分钟估算：每人约 <b>{per}</b> 次心跳，合计约 <b>{n}</b> 次写入/天。Workers KV 免费额度为 1000 次写入/天，付费版 100 万次写入/月，超出需升级。以上为按当前配置推算的静态说明，不是实时配额数据。',
      en: 'Capacity & quotas · heartbeat every <b>{h}</b> min · online threshold <b>{w}</b> min · with <b>{d}</b> daily active users online about <b>{m}</b> min each: about <b>{per}</b> heartbeats per user, roughly <b>{n}</b> writes per day. Workers KV includes 1,000 writes/day on the free plan and 1,000,000 writes/month on paid plans; above that an upgrade is required. These figures are a static calculation from the current configuration, not live quota data.',
      ja: '容量と割り当て · ハートビート間隔 <b>{h}</b> 分 · オンライン判定 <b>{w}</b> 分 · 日次アクティブ <b>{d}</b> 人・1人あたり平均 <b>{m}</b> 分オンラインと仮定：1人あたり約 <b>{per}</b> 回、合計で約 <b>{n}</b> 回の書き込み/日。Workers KV は無料枠が 1 日 1,000 回、有料版が月 100 万回の書き込みで、超過時はアップグレードが必要です。本表示は現在の設定から算出した静的な説明であり、リアルタイムの割り当て値ではありません。',
      ko: '용량 및 할당량 · 하트비트 간격 <b>{h}</b>분 · 온라인 판정 <b>{w}</b>분 · 일일 활성 사용자 <b>{d}</b>명, 1인당 평균 <b>{m}</b>분 접속 가정: 1인당 약 <b>{per}</b>회, 합계 약 <b>{n}</b>회 쓰기/일. Workers KV 무료 한도는 하루 1,000회 쓰기, 유료 플랜은 월 100만 회 쓰기이며 초과 시 업그레이드가 필요합니다. 이 안내는 현재 설정으로 계산한 정적 설명이며 실시간 할당량 데이터가 아닙니다.',
      es: 'Capacidad y cuotas · latido cada <b>{h}</b> min · umbral de conexión <b>{w}</b> min · con <b>{d}</b> usuarios activos al día y <b>{m}</b> min en línea de media: unas <b>{per}</b> latidos por usuario y en total unas <b>{n}</b> escrituras al día. Workers KV incluye 1.000 escrituras/día en el plan gratuito y 1.000.000 al mes en el de pago; por encima hay que ampliar. Estas cifras son un cálculo estático según la configuración actual, no datos de cuota en tiempo real.'
    },
    'ad.ovKvKeys': { zh: 'KV 键总数', en: 'KV keys', ja: 'KV キー総数', ko: 'KV 키 총수', es: 'Claves KV' },
    'ad.ovKvSub': { zh: '账号 {a} · 心跳 {p} · 房间 {r} · 建议 {s}', en: 'accounts {a} · heartbeat {p} · rooms {r} · suggestions {s}', ja: 'アカウント {a} · ハートビート {p} · ルーム {r} · 提案 {s}', ko: '계정 {a} · 하트비트 {p} · 방 {r} · 건의 {s}', es: 'cuentas {a} · latidos {p} · salas {r} · sugerencias {s}' },
    'ad.ovStorage': { zh: '存储占用', en: 'Storage usage', ja: 'ストレージ使用量', ko: '저장 공간 사용량', es: 'Uso de almacenamiento' },
    'ad.ovEstimate': { zh: '估算', en: 'Estimate', ja: '推定', ko: '추정', es: 'Estimado' },
    'ad.ovSizeSub': { zh: '由 {n} 个抽样键推算，非精确服务器指标', en: 'Extrapolated from {n} sampled keys—not an exact server metric', ja: '{n} 件のキーを抽出して算出した概算値（正確なサーバー指標ではありません）', ko: '{n}개 키를 표본으로 추산한 값(정확한 서버 지표가 아님)', es: 'Extrapolado de {n} claves muestreadas; no es una métrica exacta del servidor' },
    'ad.ovUpdated': { zh: '更新于 {t}', en: 'Updated {t}', ja: '{t} 更新', ko: '{t} 업데이트', es: 'Actualizado {t}' },
    'ad.ovRefresh': { zh: '刷新概览', en: 'Refresh overview', ja: '概要を更新', ko: '개요 새로고침', es: 'Actualizar resumen' },
    'ad.ovLoading': { zh: '正在统计…', en: 'Counting…', ja: '集計中…', ko: '집계 중…', es: 'Calculando…' },
    'ad.ovTruncated': { zh: '数据量超出单次统计上限，键数与消息数为部分统计结果', en: 'Data exceeded the per-request limit—key and message counts are partial', ja: 'データ量が1回の集計上限を超えているため、キー数とメッセージ数は一部のみの集計です', ko: '데이터가 1회 집계 한도를 초과해 키 수와 메시지 수는 일부만 집계되었습니다', es: 'Los datos superan el límite por solicitud: los recuentos de claves y mensajes son parciales' },
    'ad.accAll': { zh: '全部账号', en: 'All accounts', ja: 'すべてのアカウント', ko: '전체 계정', es: 'Todas las cuentas' },
    'ad.accSortHint': { zh: '排序：在线优先，离线在后；同组按最近活跃时间倒序。', en: 'Order: online first, offline after; newest activity first within each group.', ja: '並び順：オンラインが先、オフラインが後。各グループ内は最終アクティブの新しい順です。', ko: '정렬: 온라인 우선, 오프라인은 뒤로. 같은 그룹에서는 최근 활동 순입니다.', es: 'Orden: en línea primero, sin conexión después; dentro de cada grupo, actividad más reciente primero.' },
    'ad.accShowing': { zh: '共 {total} 个账号 · 在线 {online} · 显示前 {shown} 个', en: '{total} accounts · {online} online · showing first {shown}', ja: '全 {total} 件 · オンライン {online} 件 · 先頭 {shown} 件を表示', ko: '전체 {total}개 · 온라인 {online}개 · 앞의 {shown}개 표시', es: '{total} cuentas · {online} en línea · mostrando las primeras {shown}' },
    'ad.accMatched': { zh: '匹配 {matched} 个，共 {total} 个账号 · 在线 {online} · 显示 {shown} 个', en: '{matched} matched of {total} accounts · {online} online · showing {shown}', ja: '一致 {matched} 件／全 {total} 件 · オンライン {online} 件 · {shown} 件表示', ko: '일치 {matched}개 / 전체 {total}개 · 온라인 {online}개 · {shown}개 표시', es: '{matched} de {total} cuentas coinciden · {online} en línea · mostrando {shown}' },
    'ad.accTruncated': { zh: '账号较多，仅显示前 {n} 个（共 {total} 个匹配），可用搜索缩小范围', en: 'Showing the first {n} of {total} accounts—use search to narrow it down', ja: 'アカウントが多いため先頭 {n} 件のみ表示しています（一致 {total} 件）。検索で絞り込めます', ko: '계정이 많아 앞의 {n}개만 표시합니다(일치 {total}개). 검색으로 범위를 좁혀 보세요', es: 'Se muestran las primeras {n} de {total} cuentas; usa la búsqueda para acotar' },
    'ad.accPartial': { zh: '数据量较大，列表与统计可能不完整', en: 'Large dataset—the list and counts may be incomplete', ja: 'データ量が多いため、一覧と集計が不完全な場合があります', ko: '데이터가 많아 목록과 집계가 불완전할 수 있습니다', es: 'Hay muchos datos; la lista y los recuentos pueden estar incompletos' },
    'ad.accEmpty': { zh: '还没有任何账号', en: 'No accounts yet', ja: 'アカウントはまだありません', ko: '아직 계정이 없습니다', es: 'Aún no hay cuentas' },
    'ad.accOnline': { zh: '在线', en: 'Online', ja: 'オンライン', ko: '온라인', es: 'En línea' },
    'ad.accOffline': { zh: '离线', en: 'Offline', ja: 'オフライン', ko: '오프라인', es: 'Sin conexión' },
    'ad.accNow': { zh: '刚刚活跃', en: 'Active now', ja: '現在オンライン', ko: '방금 활동', es: 'Activo ahora' },
    'ad.accLastSeen': { zh: '最近活跃 {t}', en: 'Last seen {t}', ja: '最終アクティブ {t}', ko: '최근 활동 {t}', es: 'Última actividad {t}' },
    'ad.accNoSeen': { zh: '暂无活跃记录', en: 'No activity yet', ja: 'アクティブ記録なし', ko: '활동 기록 없음', es: 'Sin actividad registrada' },
    'ad.accEmail': { zh: '邮箱 {email}', en: 'Email {email}', ja: 'メール {email}', ko: '이메일 {email}', es: 'Correo {email}' },
    'ad.offCreated': { zh: '注册于 {t}', en: 'Registered {t}', ja: '{t} に登録', ko: '{t} 가입', es: 'Registro: {t}' },
    'ad.offTag': { zh: '官方', en: 'Official', ja: '公式', ko: '공식', es: 'Oficial' },
    'ad.offGrant': { zh: '授予官方', en: 'Grant official', ja: '公式にする', ko: '공식 지정', es: 'Hacer oficial' },
    'ad.offRevoke': { zh: '取消官方', en: 'Revoke official', ja: '公式を解除', ko: '공식 해제', es: 'Quitar oficial' },
    'ad.offGrantedDone': { zh: '已将 {id} 设为官方账号', en: '{id} is now an official account', ja: '{id} を公式アカウントにしました', ko: '{id}을(를) 공식 계정으로 지정했습니다', es: '{id} ahora es una cuenta oficial' },
    'ad.offRevokedDone': { zh: '已取消 {id} 的官方身份', en: 'Official status removed from {id}', ja: '{id} の公式ステータスを解除しました', ko: '{id}의 공식 상태를 해제했습니다', es: 'Se retiró el estado oficial de {id}' },

    /* ---------- 聊天室 ---------- */
    'chat.title': { zh: '聊天室', en: 'Chat', ja: 'チャット', ko: '채팅방', es: 'Chat' },
    'chat.sub': { zh: '四字代码 · 随时畅聊', en: 'Four-character codes, chat any time', ja: '4 文字コードですぐにチャット', ko: '네 글자 코드로 바로 대화', es: 'Códigos de cuatro caracteres para chatear cuando quieras' },
    'chat.editEntry': { zh: '编辑公告', en: 'Edit notice', ja: 'お知らせを編集', ko: '공지사항 편집', es: 'Editar anuncio' },
    'chat.roomTip': { zh: '每个聊天室有唯一四字代码，分享代码即可邀请朋友加入', en: 'Every room has its own four-character code—share it to invite friends', ja: 'ルームごとに固有の4文字コードがあります。コードを伝えれば友だちを招待できます', ko: '방마다 고유한 네 글자 코드가 있습니다. 코드를 공유하면 친구를 초대할 수 있습니다', es: 'Cada sala tiene su propio código de cuatro caracteres: compártelo para invitar a tus amigos' },
    'chat.nick': { zh: '昵称', en: 'Nickname', ja: 'ニックネーム', ko: '닉네임', es: 'Nombre' },
    'chat.nickPh': { zh: '给自己起个名字', en: 'Pick a name for yourself', ja: '表示名を決めてください', ko: '사용할 이름을 정해 주세요', es: 'Elige un nombre' },
    'chat.code': { zh: '房间代码', en: 'Room code', ja: 'ルームコード', ko: '방 코드', es: 'Código de sala' },
    'chat.codePh': { zh: '四字代码', en: 'Four-character code', ja: '4 文字のコード', ko: '네 글자 코드', es: 'Código de cuatro caracteres' },
    'chat.join': { zh: '加入房间', en: 'Join room', ja: 'ルームに参加', ko: '방 들어가기', es: 'Entrar en la sala' },
    'chat.create': { zh: '创建房间', en: 'Create room', ja: 'ルームを作成', ko: '방 만들기', es: 'Crear sala' },
    'chat.settings': { zh: '设置', en: 'Settings', ja: '設定', ko: '설정', es: 'Ajustes' },
    'chat.leave': { zh: '退出房间', en: 'Leave room', ja: 'ルームを出る', ko: '방 나가기', es: 'Salir de la sala' },
    'chat.newCodePh': { zh: '新四字代码', en: 'New four-character code', ja: '新しい4文字コード', ko: '새 네 글자 코드', es: 'Nuevo código de cuatro caracteres' },
    'chat.random': { zh: '随机生成', en: 'Generate', ja: 'ランダム生成', ko: '무작위 생성', es: 'Generar' },
    'chat.confirmChange': { zh: '确认更改', en: 'Confirm', ja: '変更する', ko: '변경하기', es: 'Confirmar' },
    'chat.settingsTitle': { zh: '聊天室设置', en: 'Room settings', ja: 'ルーム設定', ko: '채팅방 설정', es: 'Ajustes de la sala' },
    'chat.report': { zh: '举报房间', en: 'Report room', ja: 'ルームを報告', ko: '방 신고', es: 'Reportar sala' },
    'chat.reportDone': { zh: '已举报', en: 'Reported', ja: '報告済み', ko: '신고 완료', es: 'Reportada' },
    'chat.rename': { zh: '给聊天室起名', en: 'Name this room', ja: 'ルームに名前を付ける', ko: '채팅방 이름 정하기', es: 'Poner nombre a la sala' },
    'chat.renamePh': { zh: '输入房间显示名称（留空则恢复显示代码）', en: 'Room display name (leave blank to show the code again)', ja: 'ルームの表示名を入力（空欄にするとコード表示に戻ります）', ko: '채팅방 표시 이름 입력(비워 두면 코드로 표시됩니다)', es: 'Nombre visible de la sala (si lo dejas vacío, se vuelve a mostrar el código)' },
    'chat.saveName': { zh: '保存名称', en: 'Save name', ja: '名前を保存', ko: '이름 저장', es: 'Guardar nombre' },
    'chat.changeCode': { zh: '更改代码', en: 'Change code', ja: 'コードを変更', ko: '코드 변경', es: 'Cambiar código' },
    'chat.verified': { zh: '官方认证聊天室', en: 'Verified room', ja: '公式認証ルーム', ko: '공식 인증 채팅방', es: 'Sala verificada' },
    'chat.official': { zh: '官方', en: 'Official', ja: '公式', ko: '공식', es: 'Oficial' },
    'chat.banned': { zh: '聊天室已被封禁', en: 'This room has been banned', ja: 'このルームは利用停止中です', ko: '이 채팅방은 차단되었습니다', es: 'Esta sala ha sido bloqueada' },
    'chat.msgPh': { zh: '说点什么…', en: 'Say something…', ja: 'メッセージを入力…', ko: '메시지를 입력하세요…', es: 'Escribe algo…' },
    'chat.msgPhBanned': { zh: '聊天室已被封禁，无法发送消息', en: 'This room is banned—you can’t send messages', ja: '利用停止中のためメッセージを送信できません', ko: '차단된 채팅방이라 메시지를 보낼 수 없습니다', es: 'La sala está bloqueada: no puedes enviar mensajes' },
    'chat.send': { zh: '发送', en: 'Send', ja: '送信', ko: '보내기', es: 'Enviar' },
    'chat.roomCode': { zh: '房间代码 {code}', en: 'Room code {code}', ja: 'ルームコード {code}', ko: '방 코드 {code}', es: 'Código de sala {code}' },
    'chat.myName': { zh: '昵称：{name}', en: 'You: {name}', ja: 'ニックネーム：{name}', ko: '닉네임: {name}', es: 'Tú: {name}' },
    'chat.myNameAcc': { zh: '昵称：{name} · 账号 {id}', en: 'You: {name} · ID {id}', ja: 'ニックネーム：{name} · ID {id}', ko: '닉네임: {name} · ID {id}', es: 'Tú: {name} · ID {id}' },
    'chat.accHint': { zh: '已登录账号 {id}，进房自动使用账号名称作为昵称', en: 'Signed in as {id}—your account name is used as the nickname', ja: 'アカウント {id} でログイン中：ニックネームにはアカウント名を自動で使います', ko: '계정 {id}(으)로 로그인됨 — 계정 이름이 닉네임으로 자동 사용됩니다', es: 'Sesión iniciada como {id}: tu nombre de cuenta se usa como nombre en el chat' },
    'chat.accHintTaken': { zh: '账号名称「{name}」在房内已被使用，可临时改用其他昵称，此时消息不关联账号', en: '“{name}” is already in this room—use another nickname for now; such messages won’t be linked to your account', ja: '「{name}」はこのルームで使用中です。別のニックネームで入れますが、そのメッセージはアカウントに紐づきません', ko: '이 방에서 「{name}」이(가) 이미 사용 중입니다. 다른 닉네임으로 입장할 수 있지만 해당 메시지는 계정에 연결되지 않습니다', es: '«{name}» ya está en esta sala: usa otro nombre por ahora; esos mensajes no quedarán vinculados a tu cuenta' },
    'chat.mine': { zh: '我', en: 'You', ja: '自分', ko: '나', es: 'Yo' },
    'chat.noticeFallback': { zh: '欢迎来到 Cealin 聊天室，请文明交流，聊天记录云端同步。', en: 'Welcome to the Cealin chat. Keep it friendly—messages sync to the cloud.', ja: 'Cealin チャットへようこそ。気持ちよく会話しましょう。メッセージはクラウドに同期されます。', ko: 'Cealin 채팅방에 오신 것을 환영합니다. 서로 배려하며 대화해 주세요. 메시지는 클라우드에 동기화됩니다.', es: 'Bienvenido al chat de Cealin. Conversemos con respeto: los mensajes se sincronizan en la nube.' },
    'chat.offline': { zh: '部署后可跨设备聊天', en: 'Deploy to chat across devices', ja: 'デプロイすると端末をまたいでチャットできます', ko: '배포하면 여러 기기에서 대화할 수 있습니다', es: 'Despliega para chatear entre dispositivos' },
    'chat.needNick': { zh: '请先输入昵称', en: 'Enter a nickname first', ja: '先にニックネームを入力してください', ko: '먼저 닉네임을 입력해 주세요', es: 'Primero escribe un nombre' },
    'chat.codeRule': { zh: '房间代码为四字代码（字母或数字）', en: 'Room codes are four letters or digits', ja: 'ルームコードは4文字の英数字です', ko: '방 코드는 영문 또는 숫자 네 글자입니다', es: 'El código debe tener cuatro letras o números' },
    'chat.codeRule4': { zh: '房间代码须为4位字母或数字', en: 'The room code must be 4 letters or numbers', ja: 'ルームコードは4文字の英数字で入力してください', ko: '방 코드는 영문 또는 숫자 네 글자여야 합니다', es: 'El código debe tener 4 letras o números' },
    'chat.createFailed': { zh: '创建房间失败', en: 'Couldn’t create the room', ja: 'ルームを作成できませんでした', ko: '방을 만들지 못했습니다', es: 'No se pudo crear la sala' },
    'chat.joinFailed': { zh: '加入房间失败', en: 'Couldn’t join the room', ja: 'ルームに参加できませんでした', ko: '방에 들어가지 못했습니다', es: 'No se pudo entrar en la sala' },
    'chat.reportOk': { zh: '已举报该聊天室，感谢反馈', en: 'Room reported—thanks for letting us know', ja: 'ルームを報告しました。ご協力ありがとうございます', ko: '방을 신고했습니다. 알려 주셔서 감사합니다', es: 'Sala reportada. Gracias por avisarnos' },
    'chat.reportFailed': { zh: '举报失败，请稍后重试', en: 'Couldn’t report the room—please try again in a moment', ja: '報告できませんでした。しばらくしてから再度お試しください', ko: '신고하지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo reportar; inténtalo de nuevo en un momento' },
    'chat.nameSaved': { zh: '房间名称已保存为「{name}」', en: 'Room name saved as “{name}”', ja: 'ルーム名を「{name}」として保存しました', ko: '채팅방 이름을 ‘{name}’(으)로 저장했습니다', es: 'Nombre de la sala guardado como «{name}»' },
    'chat.nameCleared': { zh: '已恢复显示房间代码', en: 'Showing the room code again', ja: 'コード表示に戻しました', ko: '코드 표시로 돌아갔습니다', es: 'Se vuelve a mostrar el código de la sala' },
    'chat.saveFailed': { zh: '保存失败', en: 'Couldn’t save', ja: '保存できませんでした', ko: '저장하지 못했습니다', es: 'No se pudo guardar' },
    'chat.saveFailedRetry': { zh: '保存失败，请稍后重试', en: 'Couldn’t save—please try again in a moment', ja: '保存できませんでした。しばらくしてから再度お試しください', ko: '저장하지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo guardar; inténtalo de nuevo en un momento' },
    'chat.changeFailed': { zh: '更改失败', en: 'Couldn’t change it', ja: '変更できませんでした', ko: '변경하지 못했습니다', es: 'No se pudo cambiar' },
    'chat.codeUpdated': { zh: '房间代码已更新为 {code}', en: 'Room code updated to {code}', ja: 'ルームコードを {code} に更新しました', ko: '방 코드를 {code}(으)로 변경했습니다', es: 'El código de la sala ahora es {code}' },
    'chat.empty': { zh: '暂无消息，来发第一条吧', en: 'No messages yet—say hello', ja: 'まだメッセージはありません。最初のひとことを送ってみましょう', ko: '아직 메시지가 없습니다. 먼저 인사해 보세요', es: 'Aún no hay mensajes: sé el primero en escribir' },

    /* ---------- 账号（注册 / 编号登录） ---------- */
    'acc.title': { zh: '账号', en: 'Account', ja: 'アカウント', ko: '계정', es: 'Cuenta' },
  'acc.heroTitle': { zh: 'Cealin，常联系。', en: 'Cealin, stay in touch.', ja: 'Cealin、いつでもつながる。', ko: 'Cealin, 언제나 연결.', es: 'Cealin, siempre en contacto.' },
  'acc.heroPoint1': { zh: '邮箱验证码注册，密码经加盐哈希存储', en: 'Sign up with an email code; passwords are salted and hashed', ja: 'メール確認コードで登録、パスワードはソルト付きハッシュで保存', ko: '이메일 인증 코드로 가입, 비밀번호는 솔트 해시로 저장', es: 'Alta con código de correo; contraseñas con hash y sal' },
  'acc.heroPoint2': { zh: '一个账号，可用聊天室、文章、留言与下载', en: 'One account for chat, articles, guestbook and downloads', ja: '1つのアカウントでチャット・記事・掲示板・ダウンロード', ko: '하나의 계정으로 채팅, 글, 방명록, 다운로드', es: 'Una cuenta para chat, artículos, mensajes y descargas' },
    'acc.sub': { zh: '用邮箱验证码注册，每次登录也都需要邮箱验证码', en: 'Sign up with an email code—every login also requires one', ja: 'メール確認コードで登録します。ログインのたびに確認コードも必要です', ko: '이메일 인증 코드로 가입하며, 로그인할 때마다 인증 코드도 필요합니다', es: 'Regístrate con un código de correo: cada inicio de sesión también lo pide' },
    'acc.needLogin': { zh: '未登录无法使用站内功能，请先注册或登录', en: 'You cannot use any feature of this site without signing in—please sign up or log in first', ja: 'ログインしないとサイト内の機能はご利用いただけません。先に登録またはログインしてください', ko: '로그인하지 않으면 사이트 기능을 사용할 수 없습니다. 먼저 가입하거나 로그인해 주세요', es: 'No puedes usar ninguna función del sitio sin iniciar sesión: regístrate o inicia sesión primero' },
    'acc.tabRegister': { zh: '注册', en: 'Sign up', ja: '新規登録', ko: '회원가입', es: 'Registrarse' },
  'acc.tabPwdLogin': { zh: '密码登录', en: 'Password', ja: 'パスワード', ko: '비밀번호', es: 'Contraseña' },
  'acc.tabCodeLogin': { zh: '验证码登录', en: 'Email code', ja: 'コード', ko: '인증 코드', es: 'Código' },
  'acc.codeLoginTip': { zh: '输入账号绑定的邮箱，收到 6 位验证码即可登录，全程不需要密码', en: 'Enter the email bound to your account — a 6-digit code signs you in, no password needed', ja: 'アカウントに登録したメールアドレスを入力し、6桁のコードでログインします（パスワード不要）', ko: '계정에 등록된 이메일을 입력하면 6자리 코드로 로그인됩니다(비밀번호 불필요)', es: 'Introduce el correo vinculado a tu cuenta: con un código de 6 dígitos entras sin contraseña' },
  'acc.codeLoginSubmit': { zh: '验证码登录', en: 'Sign in with code', ja: 'コードでログイン', ko: '코드로 로그인', es: 'Entrar con código' },
  'acc.codeLoginNote': { zh: '还没有账号？切到「注册」，用邮箱验证码开通，同样不需要密码。', en: 'No account yet? Switch to Sign up and open one with an email code — no password needed either.', ja: 'アカウントをお持ちでない方は「新規登録」へ。メールコードだけで開設できます。', ko: '계정이 없으신가요? “회원가입”에서 이메일 코드로 개설할 수 있습니다.', es: '¿Aún no tienes cuenta? Ve a Registrarse y ábrela con un código de correo, sin contraseña.' },
    'acc.tabLogin': { zh: '登录', en: 'Log in', ja: 'ログイン', ko: '로그인', es: 'Iniciar sesión' },
    'acc.name': { zh: '名称', en: 'Name', ja: '名前', ko: '이름', es: 'Nombre' },
    'acc.namePh': { zh: '给自己起个名称（可重名）', en: 'Pick a name (duplicates are fine)', ja: '好きな名前を入力（重複可）', ko: '사용할 이름을 입력하세요 (중복 가능)', es: 'Elige un nombre (puede repetirse)' },
    'acc.pwd': { zh: '密码', en: 'Password', ja: 'パスワード', ko: '비밀번호', es: 'Contraseña' },
    'acc.pwdPh': { zh: '至少 6 位', en: 'At least 6 characters', ja: '6文字以上', ko: '6자 이상', es: 'Mínimo 6 caracteres' },
    'acc.pwdHint': { zh: '密码经 SHA-256 加盐哈希后存储，不会明文保存', en: 'Passwords are stored as salted SHA-256 hashes—never in plain text', ja: 'パスワードはソルト付きSHA-256でハッシュ化して保存され、平文では保持しません', ko: '비밀번호는 솔트를 더해 SHA-256으로 해시하여 저장되며 평문으로 보관하지 않습니다', es: 'La contraseña se guarda como hash SHA-256 con sal, nunca en texto plano' },
    'acc.registerBtn': { zh: '注册并获取编号', en: 'Sign up and get my ID', ja: '登録してIDを取得', ko: '가입하고 ID 받기', es: 'Registrarme y obtener mi ID' },
    'acc.registering': { zh: '正在注册…', en: 'Signing you up…', ja: '登録しています…', ko: '가입 처리 중…', es: 'Creando tu cuenta…' },
    'acc.id': { zh: '编号', en: 'Account ID', ja: 'アカウントID', ko: '계정 ID', es: 'ID de cuenta' },
    'acc.idPh': { zh: '账号编号（6 或 8 位）', en: 'Account ID (6 or 8 characters)', ja: 'アカウントID（6桁または8桁）', ko: '계정 ID (6자리 또는 8자리)', es: 'ID de cuenta (6 u 8 caracteres)' },
    'acc.idHint': { zh: '登录只认编号，不认名称', en: 'Only the ID works for signing in—names are not accepted', ja: 'ログインに使えるのはIDのみで、名前ではログインできません', ko: '로그인은 ID로만 가능하며 이름으로는 로그인할 수 없습니다', es: 'Solo el ID sirve para entrar, el nombre no' },
    'acc.loginBtn': { zh: '登录', en: 'Log in', ja: 'ログイン', ko: '로그인', es: 'Entrar' },
    'acc.loggingIn': { zh: '正在登录…', en: 'Logging in…', ja: 'ログインしています…', ko: '로그인 중…', es: 'Entrando…' },
    'acc.codeLoginBtn': { zh: '用邮箱验证码登录（免密码）', en: 'Sign in with an email code (no password)', ja: 'メール確認コードでログイン（パスワード不要）', ko: '이메일 인증 코드로 로그인(비밀번호 불필요)', es: 'Entrar con código de correo (sin contraseña)' },
    'acc.regEmail': { zh: '邮箱', en: 'Email', ja: 'メールアドレス', ko: '이메일', es: 'Correo electrónico' },
    'acc.regEmailPh': { zh: '用于接收验证码与找回密码', en: 'Used for verification codes and password recovery', ja: '確認コードの受信とパスワード再設定に使用します', ko: '인증 코드 수신과 비밀번호 찾기에 사용됩니다', es: 'Se usa para códigos de verificación y recuperar la contraseña' },
    'acc.regEmailBad': { zh: '邮箱格式不正确', en: 'That email address is not valid', ja: 'メールアドレスの形式が正しくありません', ko: '이메일 형식이 올바르지 않습니다', es: 'El correo no es válido' },
    'acc.loginEmailPh': { zh: '已绑定邮箱可留空；首次登录请填写用于绑定', en: 'Leave blank if already linked; first login needs it', ja: '登録済みなら空欄可。初回ログイン時は入力してください', ko: '이미 등록했다면 비워두세요. 첫 로그인 시 입력하세요', es: 'Déjalo vacío si ya lo vinculaste; el primer inicio de sesión lo requiere' },
    'acc.regEmailRequired': { zh: '请填写邮箱', en: 'Please enter your email', ja: 'メールアドレスを入力してください', ko: '이메일을 입력해 주세요', es: 'Escribe tu correo' },
    'acc.codeLabel': { zh: '邮箱验证码', en: 'Email code', ja: 'メール確認コード', ko: '이메일 인증 코드', es: 'Código de correo' },
    'acc.codePh': { zh: '6 位数字', en: '6 digits', ja: '6桁の数字', ko: '6자리 숫자', es: '6 dígitos' },
    'acc.codeBad': { zh: '验证码应为 6 位数字', en: 'The code must be 6 digits', ja: '確認コードは6桁の数字です', ko: '인증 코드는 6자리 숫자입니다', es: 'El código debe tener 6 dígitos' },
    'acc.codeRequired': { zh: '请输入邮箱验证码', en: 'Please enter the email code', ja: 'メール確認コードを入力してください', ko: '이메일 인증 코드를 입력해 주세요', es: 'Escribe el código del correo' },
    'acc.sendCode': { zh: '获取验证码', en: 'Get code', ja: 'コードを取得', ko: '코드 받기', es: 'Obtener código' },
    'acc.needCodeTip': { zh: '该账号已开启二级验证，请输入邮箱验证码完成登录', en: 'This account uses two-step verification—enter the email code to finish signing in', ja: 'このアカウントは二段階認証が有効です。メールの確認コードを入力してログインしてください', ko: '이 계정은 2단계 인증을 사용합니다. 이메일 인증 코드를 입력해 로그인하세요', es: 'Esta cuenta usa verificación en dos pasos: introduce el código del correo para entrar' },
    'acc.codeSent': { zh: '验证码已发送，请查收邮箱（10 分钟内有效）', en: 'Code sent—check your inbox (valid for 10 minutes)', ja: '確認コードを送信しました。メールをご確認ください（10分間有効）', ko: '인증 코드를 보냈습니다. 메일을 확인해 주세요(10분간 유효)', es: 'Código enviado: revisa tu correo (válido 10 minutos)' },
    'acc.codeSentTo': { zh: '验证码已发送至 {email}（10 分钟内有效）', en: 'Code sent to {email} (valid for 10 minutes)', ja: '確認コードを {email} に送信しました（10分間有効）', ko: '{email}(으)로 인증 코드를 보냈습니다(10분간 유효)', es: 'Código enviado a {email} (válido 10 minutos)' },
    'acc.codeWait': { zh: '{n} 秒后可重发', en: 'Resend in {n}s', ja: '{n} 秒後に再送できます', ko: '{n}초 후 재전송 가능', es: 'Reenviar en {n}s' },
    'acc.forgotPwd': { zh: '忘记密码？用邮箱验证码重置', en: 'Forgot your password? Reset it with an email code', ja: 'パスワードをお忘れですか？メールの確認コードで再設定', ko: '비밀번호를 잊으셨나요? 이메일 인증 코드로 재설정', es: '¿Olvidaste tu contraseña? Restablécala con un código de correo' },
    'acc.resetSelfTitle': { zh: '输入账号绑定的邮箱，获取验证码后即可自行设置新密码，无需等待管理员', en: 'Enter the email linked to your account, get a code, then set a new password yourself—no admin needed', ja: 'アカウントに登録したメールアドレスを入力し、確認コードを取得すれば、新しいパスワードを自分で設定できます', ko: '계정에 등록된 이메일을 입력해 인증 코드를 받으면 새 비밀번호를 직접 설정할 수 있습니다', es: 'Escribe el correo vinculado a tu cuenta, pide un código y define tú mismo la nueva contraseña' },
    'acc.resetSendCode': { zh: '发送验证码', en: 'Send code', ja: 'コードを送信', ko: '코드 보내기', es: 'Enviar código' },
    'acc.resetNewPwd': { zh: '新密码', en: 'New password', ja: '新しいパスワード', ko: '새 비밀번호', es: 'Nueva contraseña' },
    'acc.resetNewPwd2': { zh: '确认新密码', en: 'Confirm new password', ja: '新しいパスワード（確認）', ko: '새 비밀번호 확인', es: 'Confirma la nueva contraseña' },
    'acc.resetPwdMismatch': { zh: '两次输入的新密码不一致', en: 'The two passwords do not match', ja: 'パスワードが一致しません', ko: '비밀번호가 일치하지 않습니다', es: 'Las contraseñas no coinciden' },
    'acc.resetSelfSubmit': { zh: '重置密码', en: 'Reset password', ja: 'パスワードを再設定', ko: '비밀번호 재설정', es: 'Restablecer contraseña' },
    'acc.resetSelfSending': { zh: '正在重置…', en: 'Resetting…', ja: '再設定しています…', ko: '재설정 중…', es: 'Restableciendo…' },
    'acc.resetDone': { zh: '密码已重置，请用新密码登录', en: 'Password reset—sign in with your new password', ja: 'パスワードを再設定しました。新しいパスワードでログインしてください', ko: '비밀번호가 재설정되었습니다. 새 비밀번호로 로그인해 주세요', es: 'Contraseña restablecida: inicia sesión con la nueva' },
    'acc.resetBack': { zh: '返回登录', en: 'Back to sign in', ja: 'ログインに戻る', ko: '로그인으로 돌아가기', es: 'Volver al acceso' },
    'acc.resetNoEmailTip': { zh: '账号没有绑定邮箱？无法自助重置，请联系管理员处理', en: 'No email linked? Self-service reset is unavailable—please contact the admin', ja: 'メールアドレス未登録の場合、自己再設定はできません。管理者にお問い合わせください', ko: '이메일이 등록되어 있지 않으면 직접 재설정할 수 없습니다. 관리자에게 문의해 주세요', es: '¿Sin correo vinculado? No puedes restablecerla por tu cuenta: contacta con el administrador' },
    'acc.adminContact': { zh: '联系管理员邮箱：', en: 'Admin email:', ja: '管理者メール：', ko: '관리자 이메일:', es: 'Correo del administrador:' },
    'acc.mailFail': { zh: '验证码发送失败，请稍后重试', en: 'Could not send the code—please try again', ja: '確認コードを送信できませんでした。しばらくしてからお試しください', ko: '인증 코드를 보내지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo enviar el código: inténtalo de nuevo' },
    'acc.loginOk': { zh: '登录成功，正在进入游客界面…', en: 'Logged in—taking you to the guest area…', ja: 'ログインしました。ゲストページへ移動します…', ko: '로그인했습니다. 게스트 페이지로 이동합니다…', es: 'Sesión iniciada: te llevamos al área de invitado…' },
    'acc.created': { zh: '注册成功，以后用这个邮箱登录', en: 'All set—use this email to log in from now on', ja: '登録が完了しました。以後このメールアドレスでログインします', ko: '가입이 완료되었습니다. 앞으로 이 이메일로 로그인합니다', es: 'Registro completado: usa este correo para entrar de ahora en adelante' },
    'acc.keepSafe': { zh: '请务必记住编号，它是登录的唯一凭证，遗失后无法找回', en: 'Be sure to remember this ID—it is the only way to log in and cannot be recovered', ja: 'このIDは必ず控えてください。ログインに必要な唯一の情報で、紛失すると復元できません', ko: '이 ID를 반드시 기억해 주세요. 로그인에 필요한 유일한 수단이며 분실하면 복구할 수 없습니다', es: 'Guarda bien este ID: es la única forma de entrar y no se puede recuperar' },
    'acc.copy': { zh: '复制编号', en: 'Copy ID', ja: 'IDをコピー', ko: 'ID 복사', es: 'Copiar ID' },
    'acc.copied': { zh: '已复制', en: 'Copied', ja: 'コピーしました', ko: '복사됨', es: 'Copiado' },
    'acc.goLogin': { zh: '用这个编号登录', en: 'Log in with this ID', ja: 'このIDでログイン', ko: '이 ID로 로그인', es: 'Entrar con este ID' },
    'acc.setTitle': { zh: '账号设置', en: 'Account settings', ja: 'アカウント設定', ko: '계정 설정', es: 'Ajustes de la cuenta' },
    'acc.curIdLabel': { zh: '当前登录编号', en: 'Current ID', ja: '現在のアカウントID', ko: '현재 계정 ID', es: 'ID actual' },
    'acc.toMine': {
      zh: '账号设置（更改密码、更改编号、退出登录）已移至',
      en: 'Password, ID and sign-out settings have moved to',
      ja: 'パスワード・ID の変更やログアウトはこちらに移動しました：',
      ko: '비밀번호·ID 변경과 로그아웃은 다음 페이지로 이동했습니다:',
      es: 'Los ajustes de contraseña, ID y cierre de sesión están ahora en'
    },

    'acc.newId': { zh: '新编号', en: 'New ID', ja: '新しいID', ko: '새 ID', es: 'Nuevo ID' },
    'acc.newIdPh': { zh: '8 位：数字、字母或 @', en: '8 characters: digits, letters or @', ja: '8桁：数字・英字・@', ko: '8자리: 숫자, 영문, @', es: '8 caracteres: números, letras o @' },
    'acc.chgRule': { zh: '须为 8 位，只能使用数字、字母（大小写均可）和 @，且不能与他人重复', en: 'Must be 8 characters, using only digits, letters (either case) and @, and it must not be taken', ja: '8桁で、数字・英字（大文字小文字）・@ のみ使用できます。他の人と重複はできません', ko: '8자리여야 하며 숫자, 영문(대소문자), @만 사용할 수 있고 다른 사람과 중복될 수 없습니다', es: 'Debe tener 8 caracteres y solo puede incluir números, letras (mayúsculas o minúsculas) y @, sin coincidir con otro' },
    'acc.chgLen': { zh: '还需要输入满 8 位', en: 'Still needs to reach 8 characters', ja: '8桁まであと少しです', ko: '8자리까지 입력이 필요합니다', es: 'Todavía debe llegar a 8 caracteres' },
    'acc.chgChar': { zh: '只能使用数字、字母和 @', en: 'Only digits, letters and @ are allowed', ja: '数字・英字・@ のみ使用できます', ko: '숫자, 영문, @만 사용할 수 있습니다', es: 'Solo se permiten números, letras y @' },
    'acc.chgSame': { zh: '与原编号相同，请换一个', en: 'Same as your current ID—pick another', ja: '現在のIDと同じです。別のIDにしてください', ko: '현재 ID와 같습니다. 다른 ID를 입력해 주세요', es: 'Es igual a tu ID actual: elige otro' },
    'acc.chgOk': { zh: '格式可用，输入密码后即可更改', en: 'Format looks good—enter your password to change it', ja: '形式は問題ありません。パスワードを入力すると変更できます', ko: '형식이 올바릅니다. 비밀번호를 입력하면 변경할 수 있습니다', es: 'El formato es válido: introduce tu contraseña para cambiarlo' },
    'acc.changeBtn': { zh: '更改编号', en: 'Change ID', ja: 'IDを変更', ko: 'ID 변경', es: 'Cambiar ID' },
    'acc.changing': { zh: '正在更改…', en: 'Changing…', ja: '変更しています…', ko: '변경 중…', es: 'Cambiando…' },
    'acc.changed': { zh: '编号已更改，此后请使用新编号登录', en: 'Your ID has been changed—use the new one from now on', ja: 'IDを変更しました。今後は新しいIDでログインしてください', ko: 'ID를 변경했습니다. 이제 새 ID로 로그인해 주세요', es: 'Tu ID ha cambiado: usa el nuevo de ahora en adelante' },
    'acc.changeOk': { zh: '更改成功，登录状态已同步', en: 'Changed successfully—your session is already updated', ja: '変更しました。ログイン状態も更新済みです', ko: '변경했습니다. 로그인 상태도 갱신되었습니다', es: 'Cambiado: tu sesión ya está actualizada' },
    /* 账号设置分区标题：更改密码 / 更改编号（代码）/ 登录状态 */
    'acc.secPwd': { zh: '更改密码', en: 'Change password', ja: 'パスワードを変更', ko: '비밀번호 변경', es: 'Cambiar contraseña' },
    'acc.secId': { zh: '更改编号（代码）', en: 'Change ID (code)', ja: 'アカウントID（コード）を変更', ko: 'ID(코드) 변경', es: 'Cambiar ID (código)' },
    'acc.secSession': { zh: '登录状态', en: 'Login status', ja: 'ログイン状態', ko: '로그인 상태', es: 'Estado de la sesión' },
    /* 更改密码表单 */
    'acc.curPwd': { zh: '当前密码', en: 'Current password', ja: '現在のパスワード', ko: '현재 비밀번호', es: 'Contraseña actual' },
    'acc.curPwdPh': { zh: '请输入当前密码', en: 'Enter your current password', ja: '現在のパスワードを入力してください', ko: '현재 비밀번호를 입력하세요', es: 'Escribe tu contraseña actual' },
    'acc.newPwd': { zh: '新密码', en: 'New password', ja: '新しいパスワード', ko: '새 비밀번호', es: 'Nueva contraseña' },
    'acc.newPwdPh': { zh: '6–64 位', en: '6–64 characters', ja: '6～64文字', ko: '6~64자', es: 'De 6 a 64 caracteres' },
    'acc.confirmPwd': { zh: '确认新密码', en: 'Confirm new password', ja: '新しいパスワード（確認）', ko: '새 비밀번호 확인', es: 'Confirmar la nueva contraseña' },
    'acc.confirmPwdPh': { zh: '再输入一次新密码', en: 'Type the new password again', ja: 'もう一度入力してください', ko: '새 비밀번호를 다시 입력하세요', es: 'Escribe de nuevo la nueva contraseña' },
    'acc.pwdRule': { zh: '新密码 6–64 位，且不能与当前密码相同', en: 'The new password must be 6–64 characters long and differ from your current one', ja: '新しいパスワードは6～64文字で、現在のパスワードと異なる必要があります', ko: '새 비밀번호는 6~64자이며 현재 비밀번호와 달라야 합니다', es: 'La nueva contraseña debe tener entre 6 y 64 caracteres y ser distinta de la actual' },
    'acc.pwdBtn': { zh: '更改密码', en: 'Change password', ja: 'パスワードを変更', ko: '비밀번호 변경', es: 'Cambiar contraseña' },
    'acc.pwdChanging': { zh: '正在更改…', en: 'Changing…', ja: '変更しています…', ko: '변경 중…', es: 'Cambiando…' },
    'acc.pwdOk': { zh: '密码已更改', en: 'Your password has been changed', ja: 'パスワードを変更しました', ko: '비밀번호를 변경했습니다', es: 'Tu contraseña se ha cambiado' },
    /* 退出登录 */
    'acc.logoutBtn': { zh: '退出登录', en: 'Log out', ja: 'ログアウト', ko: '로그아웃', es: 'Cerrar sesión' },
    'acc.logoutHint': { zh: '退出后将清除本机的登录状态，需重新登录才能使用站内功能', en: 'Logging out clears the sign-in state on this device—you will need to log in again to use the site', ja: 'ログアウトするとこの端末のログイン状態が消去され、サイト内の機能を使うには再度ログインが必要です', ko: '로그아웃하면 이 기기의 로그인 상태가 삭제되며, 사이트 기능을 사용하려면 다시 로그인해야 합니다', es: 'Al cerrar sesión se borra el estado de acceso en este dispositivo: tendrás que iniciar sesión de nuevo para usar el sitio' },
    'acc.logoutOk': { zh: '已退出登录，正在返回登录页…', en: 'Signed out—returning to the sign-in page…', ja: 'ログアウトしました。ログインページに戻ります…', ko: '로그아웃했습니다. 로그인 페이지로 이동합니다…', es: 'Sesión cerrada: volviendo a la página de acceso…' },

    'acc.err.name_required': { zh: '请输入名称', en: 'Please enter a name', ja: '名前を入力してください', ko: '이름을 입력해 주세요', es: 'Escribe un nombre' },
    'acc.err.name_long': { zh: '名称最多 20 个字符', en: 'Names can be up to 20 characters', ja: '名前は20文字以内で入力してください', ko: '이름은 최대 20자까지 가능합니다', es: 'El nombre admite hasta 20 caracteres' },
    'acc.err.pwd_short': { zh: '密码至少需要 6 位', en: 'Password must be at least 6 characters', ja: 'パスワードは6文字以上で入力してください', ko: '비밀번호는 6자 이상이어야 합니다', es: 'La contraseña debe tener al menos 6 caracteres' },
    'acc.err.pwd_long': { zh: '密码最长 64 位', en: 'Password must be 64 characters or less', ja: 'パスワードは64文字以内で入力してください', ko: '비밀번호는 64자 이하여야 합니다', es: 'La contraseña no puede superar los 64 caracteres' },
    'acc.err.pwd_required': { zh: '请输入密码', en: 'Please enter your password', ja: 'パスワードを入力してください', ko: '비밀번호를 입력해 주세요', es: 'Escribe tu contraseña' },
    'acc.err.id_short': { zh: '请输入 6 位或 8 位账号编号', en: 'Enter a 6- or 8-character account ID', ja: '6桁または8桁のアカウントIDを入力してください', ko: '6자리 또는 8자리 계정 ID를 입력해 주세요', es: 'Escribe un ID de 6 u 8 caracteres' },
    'acc.err.id_bad': { zh: '编号格式不正确', en: 'That ID format is not valid', ja: 'IDの形式が正しくありません', ko: 'ID 형식이 올바르지 않습니다', es: 'El formato del ID no es válido' },
    'acc.err.bad_cred': { zh: '编号或密码错误', en: 'Wrong ID or password', ja: 'IDまたはパスワードが違います', ko: 'ID 또는 비밀번호가 올바르지 않습니다', es: 'ID o contraseña incorrectos' },
    'acc.err.hash_bad': { zh: '密码哈希格式不正确', en: 'The password hash format is invalid', ja: 'パスワードハッシュの形式が正しくありません', ko: '비밀번호 해시 형식이 올바르지 않습니다', es: 'El formato del hash de contraseña no es válido' },
    'acc.err.salt_bad': { zh: '盐格式不正确', en: 'The salt format is invalid', ja: 'ソルトの形式が正しくありません', ko: '솔트 형식이 올바르지 않습니다', es: 'El formato de la sal no es válido' },
    'acc.err.id_exhausted': { zh: '编号分配失败，请稍后重试', en: 'Could not assign an ID—please try again', ja: 'IDを発行できませんでした。しばらくしてからお試しください', ko: 'ID를 발급하지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo asignar un ID: inténtalo de nuevo' },
    'acc.err.no_crypto': { zh: '当前环境不支持安全哈希，请用 https 打开', en: 'Secure hashing is unavailable here—please open the site over https', ja: 'この環境では安全なハッシュ化を利用できません。https で開いてください', ko: '이 환경에서는 안전한 해시를 사용할 수 없습니다. https로 열어 주세요', es: 'Este entorno no admite hash seguro: abre la página con https' },
    'acc.err.net': { zh: '网络异常，请稍后重试', en: 'Network problem—please try again', ja: '通信エラーです。しばらくしてからお試しください', ko: '네트워크 오류입니다. 잠시 후 다시 시도해 주세요', es: 'Error de red: inténtalo de nuevo' },
    'acc.err.server': { zh: '服务异常，请稍后重试', en: 'Something went wrong—please try again', ja: 'サーバーエラーです。しばらくしてからお試しください', ko: '서버 오류입니다. 잠시 후 다시 시도해 주세요', es: 'Error del servidor: inténtalo de nuevo' },
    'acc.err.not_login': { zh: '请先登录后再操作', en: 'Log in first to continue', ja: '操作するには先にログインしてください', ko: '작업하려면 먼저 로그인해 주세요', es: 'Inicia sesión para continuar' },
    'acc.err.pwd_same': { zh: '新密码不能与当前密码相同', en: 'The new password must differ from your current one', ja: '新しいパスワードは現在のパスワードと異なる必要があります', ko: '새 비밀번호는 현재 비밀번호와 달라야 합니다', es: 'La nueva contraseña debe ser distinta de la actual' },
    'acc.err.new_pwd_required': { zh: '请输入新密码', en: 'Please enter a new password', ja: '新しいパスワードを入力してください', ko: '새 비밀번호를 입력해 주세요', es: 'Escribe una contraseña nueva' },
    'acc.err.pwd_mismatch': { zh: '两次输入的新密码不一致', en: 'The two new passwords do not match', ja: '新しいパスワードが一致しません', ko: '새 비밀번호가 일치하지 않습니다', es: 'Las dos contraseñas nuevas no coinciden' },
    'acc.err.new_id_required': { zh: '请输入新编号', en: 'Enter a new ID', ja: '新しいIDを入力してください', ko: '새 ID를 입력해 주세요', es: 'Escribe un nuevo ID' },
    'acc.err.id_len': { zh: '新编号必须是 8 位', en: 'The new ID must be exactly 8 characters', ja: '新しいIDは8桁にしてください', ko: '새 ID는 8자리여야 합니다', es: 'El nuevo ID debe tener exactamente 8 caracteres' },
    'acc.err.id_char': { zh: '新编号只能包含数字、字母和 @', en: 'The new ID may only contain digits, letters and @', ja: '新しいIDに使えるのは数字・英字・@ のみです', ko: '새 ID에는 숫자, 영문, @만 사용할 수 있습니다', es: 'El nuevo ID solo puede contener números, letras y @' },
    'acc.err.id_same': { zh: '新编号与原编号相同', en: 'The new ID matches your current one', ja: '新しいIDが現在のIDと同じです', ko: '새 ID가 현재 ID와 같습니다', es: 'El nuevo ID es igual al actual' },
    'acc.err.id_taken': { zh: '该编号已被占用，请换一个', en: 'That ID is already taken—pick another', ja: 'そのIDはすでに使われています。別のIDにしてください', ko: '이미 사용 중인 ID입니다. 다른 ID를 입력해 주세요', es: 'Ese ID ya está en uso: elige otro' },
    'acc.err.id_not_found': { zh: '账号不存在或已被更改', en: 'That account no longer exists', ja: 'アカウントが見つかりません', ko: '계정을 찾을 수 없습니다', es: 'Esa cuenta ya no existe' },
    'acc.err.admin_pwd': { zh: '管理员密码校验失败，请重新登录后台', en: 'Admin password check failed—sign in to the console again', ja: '管理者パスワードの確認に失敗しました。管理画面に再ログインしてください', ko: '관리자 비밀번호 확인에 실패했습니다. 관리자 화면에 다시 로그인해 주세요', es: 'La contraseña de administrador no es válida: vuelve a entrar en el panel' },
    'acc.err.email_required': { zh: '请填写邮箱并完成验证', en: 'Enter your email and complete verification', ja: 'メールアドレスを入力し、確認を完了してください', ko: '이메일을 입력하고 인증을 완료해 주세요', es: 'Escribe tu correo y completa la verificación' },
    'acc.err.email_bad': { zh: '邮箱格式不正确', en: 'That email address is not valid', ja: 'メールアドレスの形式が正しくありません', ko: '이메일 형식이 올바르지 않습니다', es: 'El correo no es válido' },
    'acc.err.code_required': { zh: '请输入邮箱验证码', en: 'Please enter the email code', ja: 'メール確認コードを入力してください', ko: '이메일 인증 코드를 입력해 주세요', es: 'Escribe el código del correo' },
    'acc.err.code_bad': { zh: '验证码不正确或已失效，请重新获取', en: 'The code is wrong or expired—request a new one', ja: '確認コードが正しくないか期限切れです。再取得してください', ko: '인증 코드가 올바르지 않거나 만료되었습니다. 다시 받아 주세요', es: 'El código es incorrecto o ha caducado: pide otro' },
    'acc.err.code_cooldown': { zh: '验证码发送过于频繁，请稍后再试', en: 'Codes were requested too often—try again shortly', ja: '確認コードの送信が頻繁すぎます。しばらくしてからお試しください', ko: '인증 코드 요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요', es: 'Se pidieron códigos demasiado seguido: inténtalo en un momento' },
    'acc.err.code_daily': { zh: '该邮箱今日收码次数已达上限，请明天再试', en: 'This email has reached its daily code limit—try again tomorrow', ja: 'このメールアドレスは本日の送信上限に達しました。明日お試しください', ko: '이 이메일은 오늘 받을 수 있는 횟수를 초과했습니다. 내일 다시 시도해 주세요', es: 'Este correo alcanzó el límite diario de códigos: prueba mañana' },
    'acc.err.no_email': { zh: '该账号未绑定邮箱，请联系管理员', en: 'This account has no linked email—contact the admin', ja: 'このアカウントにはメールアドレスが登録されていません。管理者にご連絡ください', ko: '이 계정에는 이메일이 등록되어 있지 않습니다. 관리자에게 문의해 주세요', es: 'Esta cuenta no tiene correo vinculado: contacta al administrador' },
    'acc.err.email_unbound': { zh: '该账号尚未绑定邮箱，无法自助重置密码，请联系管理员', en: 'This account has no linked email—self-service reset is unavailable; contact the admin', ja: 'このアカウントにはメールアドレスが登録されていないため、自己再設定はできません。管理者にお問い合わせください', ko: '이 계정에는 이메일이 등록되어 있지 않아 직접 재설정할 수 없습니다. 관리자에게 문의해 주세요', es: 'Esta cuenta no tiene correo vinculado: no puedes restablecerla por tu cuenta; contacta con el administrador' },
    'acc.err.mail_fail': { zh: '验证码发送失败，请稍后重试', en: 'Could not send the code—please try again later', ja: '確認コードを送信できませんでした。しばらくしてからお試しください', ko: '인증 코드를 보내지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo enviar el código: inténtalo más tarde' },
    'acc.err.mail_not_configured': { zh: '邮件服务未配置，暂时无法发送验证码', en: 'Mail service is not configured—codes cannot be sent right now', ja: 'メール送信サービスが未設定のため、確認コードを送信できません', ko: '메일 서비스가 설정되지 않아 인증 코드를 보낼 수 없습니다', es: 'El servicio de correo no está configurado: no se pueden enviar códigos' },
    'acc.err.scene_bad': { zh: '不支持的验证码场景，请刷新页面重试', en: 'Unsupported verification scenario—reload the page and try again', ja: 'サポートされていない確認シナリオです。ページを再読み込みしてください', ko: '지원하지 않는 인증 시나리오입니다. 페이지를 새로고침해 주세요', es: 'Escenario de verificación no admitido: recarga la página' },
    'acc.err.no_kv': { zh: '服务未配置存储，请稍后重试', en: 'Storage is not configured—try again later', ja: 'ストレージが未設定です。しばらくしてからお試しください', ko: '스토리지가 설정되지 않았습니다. 잠시 후 다시 시도해 주세요', es: 'El almacenamiento no está configurado: inténtalo más tarde' },
    'acc.nameOk': { zh: '名称已保存', en: 'Name saved', ja: '名前を保存しました', ko: '이름이 저장되었습니다', es: 'Nombre guardado' },
    'mine.emailLabel': { zh: '邮箱', en: 'Email', ja: 'メールアドレス', ko: '이메일', es: 'Correo electrónico' },
    'mine.setNameTitle': { zh: '设置名称', en: 'Set name', ja: '名前を設定', ko: '이름 설정', es: 'Definir nombre' },
    'mine.setNameHint': { zh: '名称可以与他人重复，随时可以修改', en: 'Duplicates are allowed—you can change it anytime', ja: '名前は重複可能です。いつでも変更できます', ko: '이름은 중복 가능하며 언제든지 변경할 수 있습니다', es: 'Puede repetirse y puedes cambiarlo cuando quieras' },
    'acc.regStep1Tip': { zh: '第一步先验证邮箱：验证码正确后才能设定密码', en: 'Step 1: verify your email—only then can you set a password', ja: 'ステップ1：まずメールを確認します。確認コードが正しくないとパスワードを設定できません', ko: '1단계: 먼저 이메일을 인증합니다. 인증 코드가 맞아야 비밀번호를 설정할 수 있습니다', es: 'Paso 1: verifica tu correo; solo entonces podrás poner una contraseña' },
    'acc.nextBtn': { zh: '下一步', en: 'Next', ja: '次へ', ko: '다음', es: 'Siguiente' },
    'acc.checking': { zh: '正在验证…', en: 'Verifying…', ja: '確認中…', ko: '확인 중…', es: 'Verificando…' },
    'acc.setPwdTip': { zh: '第二步：邮箱已验证通过，请设定登录密码', en: 'Step 2: email verified—now set your login password', ja: 'ステップ2：メール確認が完了しました。ログイン用パスワードを設定してください', ko: '2단계: 이메일 인증이 완료되었습니다. 로그인 비밀번호를 설정하세요', es: 'Paso 2: correo verificado; define tu contraseña de acceso' },
    'acc.setPwdBtn': { zh: '完成注册', en: 'Finish signing up', ja: '登録を完了する', ko: '가입 완료', es: 'Terminar el registro' },
    'acc.setNameTip': { zh: '第三步：设置名称。名称可以与他人重复，也可以先跳过，稍后在「我的」里设置', en: 'Step 3: set a name. Duplicates are allowed, or skip it and set one later in “Mine”', ja: 'ステップ3：名前を設定します。重複可、スキップして後で「マイページ」で設定することもできます', ko: '3단계: 이름을 설정합니다. 중복 가능하며, 건너뛰고 나중에 ‘내 정보’에서 설정할 수 있습니다', es: 'Paso 3: pon un nombre. Puede repetirse o puedes omitirlo y ponerlo luego en «Mío»' },
    'acc.setNameBtn': { zh: '保存名称', en: 'Save name', ja: '名前を保存', ko: '이름 저장', es: 'Guardar nombre' },
    'acc.skipName': { zh: '暂不设置', en: 'Skip for now', ja: '後で設定する', ko: '나중에 설정', es: 'Omitir por ahora' },
    'acc.nameLater': { zh: '已跳过名称设置，随时可在「我的」里补设', en: 'Name skipped—you can set it anytime in “Mine”', ja: '名前の設定をスキップしました。「マイページ」でいつでも設定できます', ko: '이름 설정을 건너뛰었습니다. ‘내 정보’에서 언제든지 설정할 수 있습니다', es: 'Nombre omitido: puedes ponerlo cuando quieras en «Mío»' },
    'acc.keepSafeEmail': { zh: '每次登录都会向该邮箱发送验证码，请确保邮箱可用', en: 'Every login sends a code to this email—keep it accessible', ja: 'ログインのたびにこのメールアドレスへ確認コードを送ります。受信できる状態にしてください', ko: '로그인할 때마다 이 이메일로 인증 코드를 보냅니다. 수신 가능한 상태로 유지해 주세요', es: 'Cada inicio de sesión envía un código a este correo: mantenlo accesible' },
    'acc.goLoginEmail': { zh: '用这个邮箱登录', en: 'Log in with this email', ja: 'このメールアドレスでログイン', ko: '이 이메일로 로그인', es: 'Entrar con este correo' },
    'acc.loginAccount': { zh: '邮箱', en: 'Email', ja: 'メールアドレス', ko: '이메일', es: 'Correo electrónico' },
    'acc.loginAccountPh': { zh: '你的邮箱（老账号也可输入编号）', en: 'Your email (older accounts may enter an ID)', ja: 'メールアドレス（旧アカウントはIDでも可）', ko: '이메일 (이전 계정은 ID도 가능)', es: 'Tu correo (las cuentas antiguas pueden usar su ID)' },
    'acc.loginHint2': { zh: '每次登录都需要邮箱验证码，加好友时用它核对身份', en: 'Every login needs an email code—it doubles as identity proof for friend requests', ja: 'ログインのたびにメール確認コードが必要です。友だち追加時の本人確認にも使います', ko: '로그인할 때마다 이메일 인증 코드가 필요하며, 친구 추가 시 본인 확인에도 사용됩니다', es: 'Cada inicio de sesión pide un código de correo, que también sirve para verificar tu identidad al añadir amigos' },
    'acc.err.reg_token_bad': { zh: '注册会话已失效，请重新获取验证码', en: 'This sign-up session expired—request a new code', ja: '登録セッションの有効期限が切れました。確認コードを取り直してください', ko: '가입 세션이 만료되었습니다. 인증 코드를 다시 받아 주세요', es: 'La sesión de registro caducó: pide un código nuevo' },
    'acc.err.email_exists': { zh: '该邮箱已注册，请直接登录', en: 'This email is already registered—just log in', ja: 'このメールアドレスは登録済みです。そのままログインしてください', ko: '이미 가입된 이메일입니다. 바로 로그인해 주세요', es: 'Este correo ya está registrado: inicia sesión directamente' },

    /* ---------- 我的（个人中心） ---------- */
    'mine.title': { zh: '我的', en: 'Me', ja: 'マイページ', ko: '내 정보', es: 'Mi cuenta' },
    'mine.sub': {
      zh: '账号信息与安全设置都在这里',
      en: 'Your account details and security settings, all in one place',
      ja: 'アカウント情報とセキュリティ設定をここにまとめています',
      ko: '계정 정보와 보안 설정을 이곳에서 관리합니다',
      es: 'Los datos de tu cuenta y su seguridad, todo en un mismo lugar'
    },
    'mine.infoTitle': { zh: '账号信息', en: 'Account details', ja: 'アカウント情報', ko: '계정 정보', es: 'Datos de la cuenta' },
    'mine.idLabel': { zh: '账号编号', en: 'Account ID', ja: 'アカウントID', ko: '계정 ID', es: 'ID de cuenta' },
    'mine.nameLabel': { zh: '名称', en: 'Name', ja: '名前', ko: '이름', es: 'Nombre' },
    'mine.official': { zh: '官方认证', en: 'Verified', ja: '公式認証', ko: '공식 인증', es: 'Cuenta verificada' },
    'mine.created': { zh: '注册时间', en: 'Joined', ja: '登録日', ko: '가입일', es: 'Fecha de alta' },

    /* ---------- 文章：列表页 ---------- */
    /* 文章：列表页（补充） */
    'art.clear': { zh: '清除筛选', en: 'Clear filters', ja: '絞り込み解除', ko: '필터 초기화', es: 'Limpiar filtros' },
    'art.empty': { zh: '还没有文章', en: 'No articles yet', ja: 'まだ記事がありません', ko: '아직 게시글이 없습니다', es: 'Todavía no hay artículos' },
    'art.emptyMatch': { zh: '没有匹配的文章', en: 'No matching articles', ja: '一致する記事がありません', ko: '일치하는 게시글이 없습니다', es: 'No hay artículos que coincidan' },
    'art.fileBadge': { zh: '附件 {n}', en: '{n} file', ja: '添付 {n}', ko: '첨부 {n}', es: '{n} adj.' },
    'art.imgBadge': { zh: '图 {n}', en: '{n} img', ja: '画像 {n}', ko: '이미지 {n}', es: '{n} img' },
    'art.loadFail': { zh: '加载失败，请稍后重试', en: 'Failed to load. Please try again later', ja: '読み込みに失敗しました。後でもう一度お試しください', ko: '불러오지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo cargar. Inténtalo de nuevo más tarde' },
    'art.next': { zh: '下一页', en: 'Next', ja: '次へ', ko: '다음', es: 'Siguiente' },
    'art.page': { zh: '第 {p} / {t} 页', en: 'Page {p} of {t}', ja: '{p} / {t} ページ', ko: '{p} / {t} 페이지', es: 'Página {p} de {t}' },
    'art.prev': { zh: '上一页', en: 'Previous', ja: '前へ', ko: '이전', es: 'Anterior' },
    'art.sortHot': { zh: '最热', en: 'Most viewed', ja: '人気', ko: '인기', es: 'Más vistos' },
    'art.sortNew': { zh: '最新', en: 'Newest', ja: '新着', ko: '최신', es: 'Recientes' },
    'art.sub': { zh: '技术、生活与思考的记录', en: 'Notes on tech, life and ideas', ja: '技術・暮らし・思考の記録', ko: '기술, 일상, 생각의 기록', es: 'Notas sobre tecnología, vida e ideas' },
    'art.tagAll': { zh: '标签', en: 'Tags', ja: 'タグ', ko: '태그', es: 'Etiquetas' },
    'art.title': { zh: '文章', en: 'Articles', ja: '記事', ko: '게시글', es: 'Artículos' },
    'art.total': { zh: '共 {n} 篇', en: '{n} in total', ja: '全 {n} 件', ko: '총 {n}건', es: '{n} en total' },
    'art.views': { zh: '{n} 阅读', en: '{n} views', ja: '閲覧 {n}', ko: '조회 {n}', es: '{n} visitas' },
    'art.writeBtn': { zh: '写文章', en: 'Write', ja: '書く', ko: '글쓰기', es: 'Escribir' },
    /* 文章：详情页 */
    'artd.back': { zh: '返回文章区', en: 'Back to articles', ja: '記事一覧へ戻る', ko: '게시글 목록으로', es: 'Volver a los artículos' },
    'artd.download': { zh: '下载', en: 'Download', ja: 'ダウンロード', ko: '다운로드', es: 'Descargar' },
    'artd.edit': { zh: '编辑本文', en: 'Edit this article', ja: 'この記事を編集', ko: '이 글 수정', es: 'Editar este artículo' },
    'artd.files': { zh: '附件', en: 'Attachments', ja: '添付ファイル', ko: '첨부 파일', es: 'Adjuntos' },
    'artd.images': { zh: '图片', en: 'Images', ja: '画像', ko: '이미지', es: 'Imágenes' },
    'artd.links': { zh: '相关链接', en: 'Related links', ja: '関連リンク', ko: '관련 링크', es: 'Enlaces relacionados' },
    'artd.loadFail': { zh: '加载失败，请稍后重试', en: 'Failed to load. Please try again later', ja: '読み込みに失敗しました。後でもう一度お試しください', ko: '불러오지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo cargar. Inténtalo de nuevo más tarde' },
    'artd.notFound': { zh: '文章不存在或已删除', en: 'This article does not exist or has been deleted', ja: '記事が存在しないか削除されています', ko: '게시글이 없거나 삭제되었습니다', es: 'El artículo no existe o se ha eliminado' },
    'artd.notPublic': { zh: '该文章尚未公开，仅作者本人可查看', en: 'This article is not public yet; only the author can view it', ja: 'この記事はまだ公開されていません。執筆者のみ閲覧できます', ko: '아직 공개되지 않은 글로 작성자만 볼 수 있습니다', es: 'Este artículo aún no es público; solo el autor puede verlo' },
    'artd.pending': { zh: '待审核', en: 'Pending review', ja: '審査中', ko: '검토 대기', es: 'Pendiente de revisión' },
    'artd.reason': { zh: '理由：{r}', en: 'Reason: {r}', ja: '理由：{r}', ko: '사유: {r}', es: 'Motivo: {r}' },
    'artd.rejected': { zh: '已驳回', en: 'Rejected', ja: '却下されました', ko: '반려됨', es: 'Rechazado' },
    'artd.updated': { zh: '编辑于 {t}', en: 'Edited {t}', ja: '編集日 {t}', ko: '수정 {t}', es: 'Editado {t}' },
    'artd.views': { zh: '{n} 次阅读', en: '{n} views', ja: '{n} 回閲覧', ko: '{n}회 조회', es: '{n} visitas' },
    /* 文章：写作页 */
    'wr.addLink': { zh: '+ 添加链接', en: '+ Add link', ja: '+ リンクを追加', ko: '+ 링크 추가', es: '+ Añadir enlace' },
    'wr.addTag': { zh: '添加', en: 'Add', ja: '追加', ko: '추가', es: 'Añadir' },
    'wr.bodyLabel': { zh: '正文', en: 'Body', ja: '本文', ko: '본문', es: 'Texto' },
    'wr.bodyPh': { zh: '10-20000 字，支持换行与链接', en: '10-20000 characters; line breaks and links supported', ja: '10〜20000 文字。改行とリンクに対応', ko: '10~20000자, 줄바꿈과 링크 지원', es: 'De 10 a 20000 caracteres; admite saltos de línea y enlaces' },
    'wr.cancel': { zh: '取消', en: 'Cancel', ja: 'キャンセル', ko: '취소', es: 'Cancelar' },
    'wr.chooseFiles': { zh: '+ 选择附件', en: '+ Choose files', ja: '+ ファイルを選択', ko: '+ 파일 선택', es: '+ Elegir archivos' },
    'wr.chooseImages': { zh: '+ 选择图片', en: '+ Choose images', ja: '+ 画像を選択', ko: '+ 이미지 선택', es: '+ Elegir imágenes' },
    'wr.compressing': { zh: '压缩图片中…', en: 'Compressing images…', ja: '画像を圧縮中…', ko: '이미지 압축 중…', es: 'Comprimiendo imágenes…' },
    'wr.edit': { zh: '编辑', en: 'Edit', ja: '編集', ko: '수정', es: 'Editar' },
    'wr.editTitle': { zh: '编辑文章', en: 'Edit article', ja: '記事を編集', ko: '글 수정', es: 'Editar artículo' },
    'wr.errAsset': { zh: '附件上传失败', en: 'File upload failed', ja: 'ファイルのアップロードに失敗しました', ko: '파일 업로드에 실패했습니다', es: 'Error al subir el archivo' },
    'wr.errBody': { zh: '正文需为 10-20000 字', en: 'The body must be 10-20000 characters', ja: '本文は 10〜20000 文字にしてください', ko: '본문은 10~20000자여야 합니다', es: 'El texto debe tener entre 10 y 20000 caracteres' },
    'wr.errFileBig': { zh: '单个附件不能超过 2MB', en: 'Each file must be 2MB or smaller', ja: '1 件あたり 2MB までです', ko: '개당 2MB를 넘을 수 없습니다', es: 'Cada archivo debe ser de 2MB o menos' },
    'wr.errFileMax': { zh: '附件最多 3 个', en: 'Up to 3 files', ja: '添付は最大 3 件です', ko: '첨부는 최대 3개입니다', es: 'Máximo 3 adjuntos' },
    'wr.errFileRead': { zh: '附件读取失败，请重试', en: 'Could not read the file, please try again', ja: 'ファイルを読み込めませんでした。もう一度お試しください', ko: '파일을 읽지 못했습니다. 다시 시도해 주세요', es: 'No se pudo leer el archivo; inténtalo de nuevo' },
    'wr.errFileTotal': { zh: '附件合计超过 3MB', en: 'Files exceed 3MB in total', ja: '添付の合計が 3MB を超えています', ko: '첨부 합계가 3MB를 넘습니다', es: 'Los adjuntos superan 3MB en total' },
    'wr.errImgBig': { zh: '图片压缩后仍超过 300KB，请换一张', en: 'The image is still over 300KB after compression; please choose another', ja: '圧縮後も 300KB を超えています。別の画像を選んでください', ko: '압축 후에도 300KB를 넘습니다. 다른 이미지를 선택해 주세요', es: 'La imagen sigue superando 300KB tras comprimirla; elige otra' },
    'wr.errImgMax': { zh: '图片最多 6 张', en: 'Up to 6 images', ja: '画像は最大 6 枚です', ko: '이미지는 최대 6장입니다', es: 'Máximo 6 imágenes' },
    'wr.errImgRead': { zh: '图片读取失败，请重试', en: 'Could not read the image, please try again', ja: '画像を読み込めませんでした。もう一度お試しください', ko: '이미지를 읽지 못했습니다. 다시 시도해 주세요', es: 'No se pudo leer la imagen; inténtalo de nuevo' },
    'wr.errImgTotal': { zh: '图片合计超过 1.2MB', en: 'Images exceed 1.2MB in total', ja: '画像の合計が 1.2MB を超えています', ko: '이미지 합계가 1.2MB를 넘습니다', es: 'Las imágenes superan 1.2MB en total' },
    'wr.errLinkBad': { zh: '链接需以 http:// 或 https:// 开头', en: 'Links must start with http:// or https://', ja: 'リンクは http:// または https:// で始まる必要があります', ko: '링크는 http:// 또는 https://로 시작해야 합니다', es: 'Los enlaces deben empezar por http:// o https://' },
    'wr.errLinkMax': { zh: '链接最多 10 条', en: 'Up to 10 links', ja: 'リンクは最大 10 件です', ko: '링크는 최대 10개입니다', es: 'Máximo 10 enlaces' },
    'wr.errNet': { zh: '网络异常，请稍后重试', en: 'Network error, please try again later', ja: '通信エラーです。後でもう一度お試しください', ko: '네트워크 오류입니다. 잠시 후 다시 시도해 주세요', es: 'Error de red; inténtalo de nuevo más tarde' },
    'wr.errTagLen': { zh: '单个标签不超过 20 字', en: 'Each tag must be at most 20 characters', ja: 'タグは 1 つ 20 文字までです', ko: '태그는 개당 20자 이하여야 합니다', es: 'Cada etiqueta debe tener como máximo 20 caracteres' },
    'wr.errTagMax': { zh: '标签最多 5 个', en: 'Up to 5 tags', ja: 'タグは最大 5 個です', ko: '태그는 최대 5개입니다', es: 'Máximo 5 etiquetas' },
    'wr.errTitle': { zh: '标题需为 10-120 字', en: 'The title must be 10-120 characters', ja: 'タイトルは 10〜120 文字にしてください', ko: '제목은 10~120자여야 합니다', es: 'El título debe tener entre 10 y 120 caracteres' },
    'wr.filesHint': { zh: '最多 3 个，单个不超过 2MB', en: 'Up to 3, max 2MB each', ja: '最大 3 件、1 件 2MB まで', ko: '최대 3개, 개당 2MB 이하', es: 'Hasta 3, máximo 2MB cada uno' },
    'wr.filesLabel': { zh: '附件', en: 'Attachments', ja: '添付ファイル', ko: '첨부 파일', es: 'Adjuntos' },
    'wr.imagesHint': { zh: '最多 6 张，自动压缩到 300KB 内', en: 'Up to 6, auto-compressed to under 300KB', ja: '最大 6 枚、300KB 以内に自動圧縮', ko: '최대 6장, 300KB 이내로 자동 압축', es: 'Hasta 6, comprimidas automáticamente a menos de 300KB' },
    'wr.imagesLabel': { zh: '图片', en: 'Images', ja: '画像', ko: '이미지', es: 'Imágenes' },
    'wr.linksHint': { zh: '最多 10 条，需以 http(s):// 开头', en: 'Up to 10, must start with http(s)://', ja: '最大 10 件、http(s):// で始まる必要があります', ko: '최대 10개, http(s)://로 시작해야 합니다', es: 'Hasta 10, deben empezar por http(s)://' },
    'wr.linksLabel': { zh: '相关链接', en: 'Related links', ja: '関連リンク', ko: '관련 링크', es: 'Enlaces relacionados' },
    'wr.loadFail': { zh: '加载失败，请稍后重试', en: 'Failed to load. Please try again later', ja: '読み込みに失敗しました。後でもう一度お試しください', ko: '불러오지 못했습니다. 잠시 후 다시 시도해 주세요', es: 'No se pudo cargar. Inténtalo de nuevo más tarde' },
    'wr.loginRequired': { zh: '请先登录后再投稿', en: 'Please sign in before submitting', ja: '投稿する前にログインしてください', ko: '글을 쓰려면 먼저 로그인해 주세요', es: 'Inicia sesión antes de enviar' },
    'wr.myEmpty': { zh: '还没有投稿', en: 'No submissions yet', ja: 'まだ投稿がありません', ko: '아직 작성한 글이 없습니다', es: 'Todavía no has enviado nada' },
    'wr.myTitle': { zh: '我的投稿', en: 'My submissions', ja: '自分の投稿', ko: '내 게시글', es: 'Mis envíos' },
    'wr.notOwner': { zh: '只能编辑自己的文章', en: 'You can only edit your own articles', ja: '自分の記事だけ編集できます', ko: '자신의 글만 수정할 수 있습니다', es: 'Solo puedes editar tus propios artículos' },
    'wr.remove': { zh: '删除', en: 'Delete', ja: '削除', ko: '삭제', es: 'Eliminar' },
    'wr.statusApproved': { zh: '已通过', en: 'Approved', ja: '承認済み', ko: '승인됨', es: 'Aprobado' },
    'wr.statusPending': { zh: '待审核', en: 'Pending review', ja: '審査中', ko: '검토 대기', es: 'Pendiente de revisión' },
    'wr.statusRejected': { zh: '已驳回', en: 'Rejected', ja: '却下', ko: '반려됨', es: 'Rechazado' },
    'wr.sub': { zh: '提交后由管理员审核，通过后公开展示', en: 'Submissions are reviewed by an admin and published once approved', ja: '投稿は管理者が審査し、承認後に公開されます', ko: '관리자 검토 후 승인되면 공개됩니다', es: 'El administrador revisa los envíos y se publican al aprobarlos' },
    'wr.submit': { zh: '提交审核', en: 'Submit for review', ja: '審査に提出', ko: '검토 요청', es: 'Enviar a revisión' },
    'wr.submitted': { zh: '已提交，等待审核', en: 'Submitted. Waiting for review', ja: '送信しました。審査をお待ちください', ko: '제출했습니다. 검토를 기다려 주세요', es: 'Enviado. Esperando revisión' },
    'wr.submitting': { zh: '提交中…', en: 'Submitting…', ja: '送信中…', ko: '제출 중…', es: 'Enviando…' },
    'wr.tagPh': { zh: '输入后按回车', en: 'Type and press Enter', ja: '入力して Enter', ko: '입력 후 Enter', es: 'Escribe y pulsa Enter' },
    'wr.tagsHint': { zh: '回车添加，最多 5 个', en: 'Press Enter to add, up to 5', ja: 'Enter で追加、最大 5 個', ko: 'Enter로 추가, 최대 5개', es: 'Pulsa Enter para añadir, hasta 5' },
    'wr.tagsLabel': { zh: '标签', en: 'Tags', ja: 'タグ', ko: '태그', es: 'Etiquetas' },
    'wr.title': { zh: '写文章', en: 'Write an article', ja: '記事を書く', ko: '글쓰기', es: 'Escribir un artículo' },
    'wr.titleLabel': { zh: '标题', en: 'Title', ja: 'タイトル', ko: '제목', es: 'Título' },
    'wr.titlePh': { zh: '10-120 字', en: '10-120 characters', ja: '10〜120 文字', ko: '10~120자', es: 'De 10 a 120 caracteres' },
    'wr.uploading': { zh: '上传中…', en: 'Uploading…', ja: 'アップロード中…', ko: '업로드 중…', es: 'Subiendo…' },
    'wr.view': { zh: '查看', en: 'View', ja: '閲覧', ko: '보기', es: 'Ver' },
    'wr.waitUpload': { zh: '文件还在上传，请稍候', en: 'Files are still uploading, please wait', ja: 'ファイルをアップロード中です。お待ちください', ko: '파일 업로드 중입니다. 잠시만 기다려 주세요', es: 'Los archivos aún se están subiendo, espera por favor' },
    /* 文章：后台审核 */
    'ad.artAll': { zh: '全部文章', en: 'All articles', ja: 'すべての記事', ko: '전체 글', es: 'Todos los artículos' },
    'ad.artAllCount': { zh: '共 {n} 篇', en: '{n} in total', ja: '全 {n} 件', ko: '총 {n}건', es: '{n} en total' },
    'ad.artApprove': { zh: '通过', en: 'Approve', ja: '承認', ko: '승인', es: 'Aprobar' },
    'ad.artApproveOk': { zh: '已通过，文章已公开', en: 'Approved. The article is now public', ja: '承認しました。記事を公開しました', ko: '승인했습니다. 글이 공개되었습니다', es: 'Aprobado. El artículo ya es público' },
    'ad.artAttMeta': { zh: '图 {img} · 附件 {file}', en: '{img} images · {file} files', ja: '画像 {img} · 添付 {file}', ko: '이미지 {img} · 첨부 {file}', es: '{img} imágenes · {file} adjuntos' },
    'ad.artDelConfirm1': { zh: '确定删除这篇文章？', en: 'Delete this article?', ja: 'この記事を削除しますか？', ko: '이 글을 삭제할까요?', es: '¿Eliminar este artículo?' },
    'ad.artDelConfirm2': { zh: '将同时删除该文章的全部图片与附件，且无法恢复。再次确认删除？', en: 'All images and attachments of this article will be deleted too, and this cannot be undone. Delete anyway?', ja: 'この記事の画像と添付ファイルもすべて削除され、元に戻せません。本当に削除しますか？', ko: '이 글의 이미지와 첨부 파일도 모두 삭제되며 되돌릴 수 없습니다. 정말 삭제할까요?', es: 'También se eliminarán todas las imágenes y adjuntos, sin posibilidad de recuperarlos. ¿Eliminar de todos modos?' },
    'ad.artDeleted': { zh: '已删除文章及其附件', en: 'Article and its attachments deleted', ja: '記事と添付ファイルを削除しました', ko: '글과 첨부 파일을 삭제했습니다', es: 'Artículo y adjuntos eliminados' },
    'ad.artEmptyAll': { zh: '没有符合条件的文章', en: 'No articles match', ja: '条件に合う記事がありません', ko: '조건에 맞는 글이 없습니다', es: 'Ningún artículo coincide' },
    'ad.artEmptyPending': { zh: '暂无待审文章', en: 'No pending articles', ja: '審査待ちの記事はありません', ko: '대기 중인 글이 없습니다', es: 'No hay artículos pendientes' },
    'ad.artExpand': { zh: '展开预览', en: 'Preview', ja: 'プレビュー', ko: '미리보기', es: 'Vista previa' },
    'ad.artNext': { zh: '下一页', en: 'Next', ja: '次へ', ko: '다음', es: 'Siguiente' },
    'ad.artPageInfo': { zh: '第 {page} / {total} 页', en: 'Page {page} of {total}', ja: '{page} / {total} ページ', ko: '{page} / {total} 페이지', es: 'Página {page} de {total}' },
    'ad.artPendCount': { zh: '待审 {n} 篇', en: '{n} pending', ja: '審査待ち {n} 件', ko: '대기 {n}건', es: '{n} pendientes' },
    'ad.artPending': { zh: '待审文章', en: 'Pending articles', ja: '審査待ちの記事', ko: '심사 대기 글', es: 'Artículos pendientes' },
    'ad.artPrev': { zh: '上一页', en: 'Previous', ja: '前へ', ko: '이전', es: 'Anterior' },
    'ad.artReasonPrefix': { zh: '驳回理由：', en: 'Rejection reason: ', ja: '却下理由：', ko: '반려 사유: ', es: 'Motivo del rechazo: ' },
    'ad.artRefresh': { zh: '刷新', en: 'Refresh', ja: '更新', ko: '새로고침', es: 'Actualizar' },
    'ad.artReject': { zh: '驳回', en: 'Reject', ja: '却下', ko: '반려', es: 'Rechazar' },
    'ad.artRejectEmpty': { zh: '驳回理由不能为空', en: 'The rejection reason cannot be empty', ja: '却下理由は必須です', ko: '반려 사유는 비울 수 없습니다', es: 'El motivo del rechazo no puede estar vacío' },
    'ad.artRejectOk': { zh: '已驳回', en: 'Rejected', ja: '却下しました', ko: '반려했습니다', es: 'Rechazado' },
    'ad.artRejectPrompt': { zh: '请填写驳回理由（会展示给作者）', en: 'Enter the rejection reason (shown to the author)', ja: '却下理由を入力してください（執筆者に表示されます）', ko: '반려 사유를 입력해 주세요(작성자에게 표시됩니다)', es: 'Escribe el motivo del rechazo (lo verá el autor)' },
    'ad.artRevoke': { zh: '撤销审核', en: 'Undo review', ja: '審査を取り消す', ko: '심사 취소', es: 'Anular revisión' },
    'ad.artRevokeConfirm': { zh: '撤销后文章会退回待审状态，作者需重新等待审核。确认撤销？', en: 'Undoing the review returns the article to pending, so it needs reviewing again. Undo?', ja: '取り消すと記事は審査待ちに戻り、再審査が必要になります。取り消しますか？', ko: '취소하면 글이 다시 검토 대기로 돌아가 재심사가 필요합니다. 취소할까요?', es: 'Al anular la revisión el artículo vuelve a estar pendiente y deberá revisarse de nuevo. ¿Anular?' },
    'ad.artRevokeOk': { zh: '已撤销，文章退回待审', en: 'Review undone; the article is pending again', ja: '取り消しました。記事は審査待ちに戻りました', ko: '취소했습니다. 글이 다시 검토 대기로 돌아갔습니다', es: 'Revisión anulada; el artículo vuelve a estar pendiente' },
    'ad.artSearchBtn': { zh: '搜索', en: 'Search', ja: '検索', ko: '검색', es: 'Buscar' },
    'ad.artSearchPh': { zh: '搜索标题或作者', en: 'Search title or author', ja: 'タイトル・執筆者で検索', ko: '제목 또는 작성자 검색', es: 'Buscar por título o autor' },
    'ad.artStApproved': { zh: '已通过', en: 'Approved', ja: '承認済み', ko: '승인됨', es: 'Aprobado' },
    'ad.artStPending': { zh: '待审核', en: 'Pending review', ja: '審査中', ko: '검토 대기', es: 'Pendiente' },
    'ad.artStRejected': { zh: '已驳回', en: 'Rejected', ja: '却下', ko: '반려됨', es: 'Rechazado' },
    'ad.artStatusAll': { zh: '全部状态', en: 'All statuses', ja: 'すべての状態', ko: '전체 상태', es: 'Todos los estados' },
    'ad.artTip': { zh: '列表 30 秒内缓存，重复展开不会反复读取', en: 'Lists are cached for 30 seconds to save KV reads', ja: '一覧は 30 秒間キャッシュされ、再表示でも読み取りは発生しません', ko: '목록은 30초 동안 캐시되어 다시 열어도 KV 읽기가 발생하지 않습니다', es: 'Las listas se guardan en caché 30 segundos para ahorrar lecturas de KV' },
    'ad.artTitle': { zh: '文章审核', en: 'Article review', ja: '記事の審査', ko: '게시글 심사', es: 'Revisión de artículos' },
    'ad.artView': { zh: '查看', en: 'View', ja: '閲覧', ko: '보기', es: 'Ver' },
    /* 文章 AI 预审 */
    'ad.aiBtn': { zh: 'AI 预审', en: 'AI pre-review', ja: 'AI 事前審査', ko: 'AI 사전 검토', es: 'Pre-revisión IA' },
    'ad.aiRunning': { zh: 'AI 预审中…', en: 'AI reviewing…', ja: 'AI 審査中…', ko: 'AI 검토 중…', es: 'IA revisando…' },
    'ad.aiConfirm': { zh: '将对 {n} 篇待审文章做 AI 预审（正文 + 图片/附件），继续？', en: 'Run AI pre-review on {n} pending article(s), text and attachments?', ja: '{n} 件の審査待ち記事を AI で事前審査します（本文＋添付）。続行しますか？', ko: '대기 중인 게시글 {n}건을 AI로 사전 검토합니다(본문+첨부). 계속할까요?', es: '¿Pre-revisar con IA {n} artículo(s) pendientes (texto y adjuntos)?' },
    'ad.aiProgress': { zh: '正在预审第 {i}/{n} 篇…', en: 'Reviewing {i}/{n}…', ja: '{i}/{n} 件目を審査中…', ko: '{i}/{n}번째 검토 중…', es: 'Revisando {i}/{n}…' },
    'ad.aiDone': { zh: 'AI 预审完成，共 {n} 篇', en: 'AI pre-review finished: {n} article(s)', ja: 'AI 事前審査が完了しました（{n} 件）', ko: 'AI 사전 검토 완료: {n}건', es: 'Pre-revisión IA completada: {n} artículo(s)' },
    'ad.aiDonePartial': { zh: '完成 {n} 篇，{f} 篇失败', en: '{n} done, {f} failed', ja: '{n} 件完了、{f} 件失敗', ko: '{n}건 완료, {f}건 실패', es: '{n} completado(s), {f} fallido(s)' },
    'ad.aiNoPending': { zh: '没有待审文章', en: 'No pending articles', ja: '審査待ちの記事はありません', ko: '검토 대기 게시글이 없습니다', es: 'No hay artículos pendientes' },
    'ad.aiNoSuggestion': { zh: '该文章还没有 AI 建议', en: 'No AI suggestion for this article yet', ja: 'この記事にはまだ AI 提案がありません', ko: '이 게시글에는 아직 AI 제안이 없습니다', es: 'Este artículo aún no tiene sugerencia de IA' },
    'ad.aiNoBinding': { zh: '未启用 AI 审核：缺少 Workers AI 绑定', en: 'AI review is off: the Workers AI binding is missing', ja: 'AI 審査は無効です：Workers AI バインディングがありません', ko: 'AI 검토가 비활성화되었습니다: Workers AI 바인딩이 없습니다', es: 'Revisión IA desactivada: falta el binding de Workers AI' },
    'ad.aiPassVerdict': { zh: '建议通过', en: 'suggest approve', ja: '承認を提案', ko: '승인 제안', es: 'sugiere aprobar' },
    'ad.aiRejectVerdict': { zh: '建议驳回', en: 'suggest reject', ja: '却下を提案', ko: '반려 제안', es: 'sugiere rechazar' },
    'ad.aiLine': { zh: 'AI 建议：{v} · 置信度 {s}% · {r}', en: 'AI: {v} · confidence {s}% · {r}', ja: 'AI 提案：{v}・確信度 {s}%・{r}', ko: 'AI 제안: {v} · 신뢰도 {s}% · {r}', es: 'IA: {v} · confianza {s}% · {r}' },
    'ad.aiAssetLine': { zh: '附件审核：{r}', en: 'Attachments: {r}', ja: '添付の審査：{r}', ko: '첨부 검토: {r}', es: 'Adjuntos: {r}' },
    'ad.aiAdopt': { zh: '采纳 AI 建议', en: 'Apply AI suggestion', ja: 'AI 提案を採用', ko: 'AI 제안 채택', es: 'Aplicar sugerencia de IA' },
    'ad.aiNotePrefix': { zh: 'AI 预审：', en: 'AI pre-review: ', ja: 'AI 事前審査：', ko: 'AI 사전 검토: ', es: 'Pre-revisión IA: ' },
    'ad.aiFailed': { zh: 'AI 预审未出结果：{r}', en: 'AI pre-review gave no verdict: {r}', ja: 'AI 事前審査で結果が出ませんでした：{r}', ko: 'AI 사전 검토 결과가 없습니다: {r}', es: 'La pre-revisión IA no dio veredicto: {r}' },
    'ad.aiConfirmPass': { zh: '确认按 AI 建议通过并公开该文章？', en: 'Approve and publish this article as the AI suggests?', ja: 'AI 提案どおり承認して公開しますか？', ko: 'AI 제안대로 승인하여 공개할까요?', es: '¿Aprobar y publicar este artículo según la IA?' },
    'ad.aiConfirmReject': { zh: '确认按 AI 建议驳回该文章？', en: 'Reject this article as the AI suggests?', ja: 'AI 提案どおり却下しますか？', ko: 'AI 제안대로 반려할까요?', es: '¿Rechazar este artículo según la IA?' },
    /* 文章：导航 */
    'nav.articles': { zh: '文章', en: 'Articles', ja: '記事', ko: '게시글', es: 'Artículos' },
    /* 文章：页面标题 */
    'title.article': { zh: '文章详情 - 新林元素网', en: 'Article - Cealin', ja: '記事の詳細 - Cealin', ko: '게시글 상세 - Cealin', es: 'Detalle del artículo - Cealin' },
    'title.articles': { zh: '文章 - 新林元素网', en: 'Articles - Cealin', ja: '記事 - Cealin', ko: '게시글 - Cealin', es: 'Artículos - Cealin' },
    'title.write': { zh: '写文章 - 新林元素网', en: 'Write an article - Cealin', ja: '記事を書く - Cealin', ko: '글쓰기 - Cealin', es: 'Escribir un artículo - Cealin' },

    /* ---------- 好友 / 私聊 ---------- */
    'nav.friends': { zh: '朋友', en: 'Friends', ja: 'フレンド', ko: '친구', es: 'Amigos' },
    'title.friends': { zh: '好友 - 新林元素网', en: 'Friends - Cealin', ja: 'フレンド - Cealin', ko: '친구 - Cealin', es: 'Amigos - Cealin' },
    'title.dm': { zh: '私聊 - 新林元素网', en: 'Private chat - Cealin', ja: '個別チャット - Cealin', ko: '1:1 채팅 - Cealin', es: 'Chat privado - Cealin' },

    'fr.title': { zh: '好友', en: 'Friends', ja: 'フレンド', ko: '친구', es: 'Amigos' },
    'fr.sub': { zh: '用编号找到彼此，对方同意后即可私聊', en: 'Find each other by account ID—once accepted, chat privately', ja: '番号でお互いを見つけ、承認されると個別チャットができます', ko: '번호로 서로를 찾고, 상대가 수락하면 1:1 채팅을 할 수 있습니다', es: 'Encuéntrense por número de cuenta y, al aceptar, podrán chatear en privado' },
    'fr.searchTitle': { zh: '添加好友', en: 'Add a friend', ja: 'フレンドを追加', ko: '친구 추가', es: 'Añadir amigo' },
    'fr.searchLabel': { zh: '对方账号编号', en: 'Their account ID', ja: '相手のアカウント番号', ko: '상대 계정 번호', es: 'Número de cuenta de la otra persona' },
    'fr.searchPh': { zh: '输入完整编号，如 ABCD2345', en: 'Enter the full ID, e.g. ABCD2345', ja: '完全な番号を入力（例：ABCD2345）', ko: '전체 번호를 입력하세요 (예: ABCD2345)', es: 'Introduce el número completo, p. ej. ABCD2345' },
    'fr.searchBtn': { zh: '搜索', en: 'Search', ja: '検索', ko: '검색', es: 'Buscar' },
    'fr.official': { zh: '官方', en: 'Official', ja: '公式', ko: '공식', es: 'Oficial' },
    'fr.self': { zh: '这是你自己的编号', en: 'That is your own ID', ja: 'これはあなた自身の番号です', ko: '본인 계정 번호입니다', es: 'Ese es tu propio número' },
    'fr.friend': { zh: '已是好友', en: 'Already friends', ja: 'すでにフレンドです', ko: '이미 친구입니다', es: 'Ya son amigos' },
    'fr.outgoing': { zh: '已发送申请，等待对方同意', en: 'Request sent—waiting for approval', ja: '申請済み：相手の承認待ちです', ko: '신청을 보냈습니다. 상대의 수락을 기다리는 중입니다', es: 'Solicitud enviada: esperando respuesta' },
    'fr.incoming': { zh: '对方已向你申请，请在下方处理', en: 'They already asked you—handle it below', ja: '相手から申請が届いています。下で処理してください', ko: '상대가 먼저 신청했습니다. 아래에서 처리하세요', es: 'Esa persona ya te envió una solicitud: gestiónala abajo' },
    'fr.verifyLabel': { zh: '验证语（可选）', en: 'Message (optional)', ja: '認証メッセージ（任意）', ko: '인증 메시지(선택)', es: 'Mensaje de verificación (opcional)' },
    'fr.verifyPh': { zh: '一句话说明你是谁，60 字以内', en: 'Say who you are in one line (max 60)', ja: '一言で自己紹介（60 文字以内）', ko: '한 줄로 소개해 주세요 (60자 이내)', es: 'Di quién eres en una línea (máx. 60)' },
    'fr.sendReq': { zh: '发送申请', en: 'Send request', ja: '申請を送信', ko: '신청 보내기', es: 'Enviar solicitud' },
    'fr.reqSent': { zh: '好友申请已发送，等待对方同意', en: 'Friend request sent—waiting for approval', ja: '申請を送信しました。承認をお待ちください', ko: '친구 신청을 보냈습니다. 수락을 기다려 주세요', es: 'Solicitud enviada: esperando aprobación' },
    'fr.reqTitle': { zh: '待处理申请', en: 'Pending requests', ja: '未処理の申請', ko: '처리할 신청', es: 'Solicitudes pendientes' },
    'fr.noReq': { zh: '暂无待处理申请', en: 'No pending requests', ja: '未処理の申請はありません', ko: '처리할 신청이 없습니다', es: 'No hay solicitudes pendientes' },
    'fr.pending': { zh: '条待处理', en: 'pending', ja: '件', ko: '건', es: 'pendientes' },
    'fr.accept': { zh: '同意', en: 'Accept', ja: '承認', ko: '수락', es: 'Aceptar' },
    'fr.reject': { zh: '拒绝', en: 'Decline', ja: '拒否', ko: '거절', es: 'Rechazar' },
    'fr.listTitle': { zh: '好友列表', en: 'Friend list', ja: 'フレンド一覧', ko: '친구 목록', es: 'Lista de amigos' },
    'fr.empty': { zh: '还没有好友，用编号搜索添加吧', en: 'No friends yet—search an ID to add one', ja: 'まだフレンドがいません。番号で検索して追加しましょう', ko: '아직 친구가 없습니다. 번호로 검색해 추가하세요', es: 'Aún no tienes amigos: busca un número para añadir' },
    'fr.loading': { zh: '加载中…', en: 'Loading…', ja: '読み込み中…', ko: '불러오는 중…', es: 'Cargando…' },
    'fr.delete': { zh: '删除', en: 'Remove', ja: '削除', ko: '삭제', es: 'Eliminar' },
    'fr.delConfirm': { zh: '确定删除好友 {name}？删除后双方都不再是好友。', en: 'Remove {name} from your friends? You will no longer be friends.', ja: 'フレンド {name} を削除しますか？双方ともフレンドではなくなります。', ko: '친구 {name} 님을 삭제할까요? 삭제하면 양쪽 모두 친구가 아니게 됩니다.', es: '¿Eliminar a {name}? Dejarán de ser amigos en ambos lados.' },
    'fr.delOk': { zh: '已删除好友', en: 'Friend removed', ja: 'フレンドを削除しました', ko: '친구를 삭제했습니다', es: 'Amigo eliminado' },
    'fr.accepted': { zh: '已添加为好友', en: 'Added as friend', ja: 'フレンドに追加しました', ko: '친구로 추가했습니다', es: 'Añadido como amigo' },
    'fr.rejected': { zh: '已拒绝该申请', en: 'Request declined', ja: '申請を拒否しました', ko: '신청을 거절했습니다', es: 'Solicitud rechazada' },
    'fr.online': { zh: '在线', en: 'Online', ja: 'オンライン', ko: '온라인', es: 'En línea' },
    'fr.offline': { zh: '离线', en: 'Offline', ja: 'オフライン', ko: '오프라인', es: 'Desconectado' },
    'fr.goChat': { zh: '去聊天', en: 'Chat', ja: 'チャットする', ko: '채팅하기', es: 'Chatear' },
    'fr.image': { zh: '图片', en: 'Image', ja: '画像', ko: '이미지', es: 'Imagen' },
    'fr.mine': { zh: '我：', en: 'You:', ja: '自分：', ko: '나:', es: 'Tú:' },
    'fr.notifyOn': { zh: '开启新消息通知', en: 'Enable notifications', ja: '新着通知をオンにする', ko: '새 메시지 알림 켜기', es: 'Activar notificaciones' },
    'fr.notifyGranted': { zh: '通知已开启', en: 'Notifications on', ja: '通知はオンです', ko: '알림이 켜졌습니다', es: 'Notificaciones activadas' },
    'fr.notifyDenied': { zh: '通知已被拒绝，请在浏览器设置中允许', en: 'Notifications blocked—allow them in browser settings', ja: '通知がブロックされています。ブラウザ設定で許可してください', ko: '알림이 차단되었습니다. 브라우저 설정에서 허용해 주세요', es: 'Notificaciones bloqueadas: permítelas en el navegador' },
    'fr.notifyUnsupported': { zh: '当前浏览器不支持通知', en: 'This browser does not support notifications', ja: 'このブラウザは通知に対応していません', ko: '이 브라우저는 알림을 지원하지 않습니다', es: 'Este navegador no admite notificaciones' },

    'fr.err.noid': { zh: '请输入 6~8 位账号编号', en: 'Enter a 6–8 character account ID', ja: '6〜8 文字の番号を入力してください', ko: '6~8자리 계정 번호를 입력하세요', es: 'Introduce un número de cuenta de 6–8 caracteres' },
    'fr.err.notfound': { zh: '未找到该编号对应的账号', en: 'No account with that ID', ja: 'その番号のアカウントが見つかりません', ko: '해당 번호의 계정을 찾을 수 없습니다', es: 'No existe ninguna cuenta con ese número' },
    'fr.err.self': { zh: '不能添加自己为好友', en: 'You cannot add yourself', ja: '自分自身は追加できません', ko: '본인은 친구로 추가할 수 없습니다', es: 'No puedes añadirte a ti mismo' },
    'fr.err.already': { zh: '你们已经是好友了', en: 'You are already friends', ja: 'すでにフレンドです', ko: '이미 친구입니다', es: 'Ya son amigos' },
    'fr.err.repeat': { zh: '已发送过申请，请等待对方同意', en: 'You already sent a request—wait for approval', ja: 'すでに申請済みです。承認をお待ちください', ko: '이미 신청했습니다. 수락을 기다려 주세요', es: 'Ya enviaste una solicitud: espera la respuesta' },
    'fr.err.incoming': { zh: '对方已向你申请，请直接同意', en: 'They already asked you—accept that request instead', ja: '相手から申請が届いています。そちらを承認してください', ko: '상대가 먼저 신청했습니다. 그 신청을 수락하세요', es: 'Esa persona ya te envió una solicitud: acéptala' },
    'fr.err.limit': { zh: '好友数量已达上限', en: 'Friend limit reached', ja: 'フレンド数の上限に達しました', ko: '친구 수 한도에 도달했습니다', es: 'Límite de amigos alcanzado' },
    'fr.err.notfriend': { zh: '你们还不是好友', en: 'You are not friends', ja: 'まだフレンドではありません', ko: '아직 친구가 아닙니다', es: 'No son amigos' },
    'fr.err.noreq': { zh: '该申请已不存在', en: 'That request no longer exists', ja: 'その申請は存在しません', ko: '해당 신청이 없습니다', es: 'Esa solicitud ya no existe' },
    'fr.err.nologin': { zh: '请先登录账号', en: 'Please sign in first', ja: '先にログインしてください', ko: '먼저 로그인하세요', es: 'Inicia sesión primero' },
    'fr.err.server': { zh: '服务暂时不可用，请稍后重试', en: 'Service unavailable—try again later', ja: '一時的に利用できません。後でお試しください', ko: '일시적으로 사용할 수 없습니다. 잠시 후 다시 시도하세요', es: 'Servicio no disponible: inténtalo más tarde' },
    'fr.err.network': { zh: '网络异常，请检查连接', en: 'Network error—check your connection', ja: '通信エラー：接続を確認してください', ko: '네트워크 오류: 연결을 확인하세요', es: 'Error de red: revisa la conexión' },
    'fr.err.forbidden': { zh: '无权访问', en: 'No permission', ja: '権限がありません', ko: '권한이 없습니다', es: 'Sin permiso' },

    'dm.back': { zh: '返回好友列表', en: 'Back to friends', ja: 'フレンド一覧に戻る', ko: '친구 목록으로', es: 'Volver a amigos' },
    'dm.me': { zh: '我', en: 'Me', ja: '自分', ko: '나', es: 'Yo' },
    'dm.ph': { zh: '输入消息…', en: 'Type a message…', ja: 'メッセージを入力…', ko: '메시지를 입력하세요…', es: 'Escribe un mensaje…' },
    'dm.send': { zh: '发送', en: 'Send', ja: '送信', ko: '보내기', es: 'Enviar' },
    'dm.img': { zh: '发送图片', en: 'Send an image', ja: '画像を送信', ko: '이미지 보내기', es: 'Enviar imagen' },
    'dm.imgLoading': { zh: '图片加载中…', en: 'Loading image…', ja: '画像を読み込み中…', ko: '이미지 불러오는 중…', es: 'Cargando imagen…' },
    'dm.empty': { zh: '还没有消息，打个招呼吧', en: 'No messages yet—say hi', ja: 'まだメッセージはありません。挨拶してみましょう', ko: '아직 메시지가 없습니다. 인사를 건네 보세요', es: 'Aún no hay mensajes: saluda' },
    'dm.compress': { zh: '图片压缩中…', en: 'Compressing image…', ja: '画像を圧縮中…', ko: '이미지 압축 중…', es: 'Comprimiendo imagen…' },
    'dm.imgBig': { zh: '图片过大，压缩后仍超过 300KB，请换一张', en: 'Image still over 300KB after compression—try another', ja: '圧縮後も 300KB を超えています。別の画像をお試しください', ko: '압축 후에도 300KB를 초과합니다. 다른 이미지를 사용하세요', es: 'Sigue superando 300KB tras comprimir: prueba otra' },
    'dm.imgFail': { zh: '图片读取失败，请重试', en: 'Could not read the image—try again', ja: '画像を読み込めませんでした。再試行してください', ko: '이미지를 읽지 못했습니다. 다시 시도하세요', es: 'No se pudo leer la imagen: reinténtalo' },
    'dm.sendFail': { zh: '发送失败，请重试', en: 'Send failed—try again', ja: '送信に失敗しました。再試行してください', ko: '전송 실패: 다시 시도하세요', es: 'Error al enviar: reinténtalo' },
    'dm.needText': { zh: '消息不能为空', en: 'Message cannot be empty', ja: 'メッセージが空です', ko: '메시지가 비어 있습니다', es: 'El mensaje no puede estar vacío' },
    'dm.badPeer': { zh: '会话对象无效，请从好友列表进入', en: 'Invalid conversation—open it from your friend list', ja: '会話相手が無効です。フレンド一覧から開いてください', ko: '대화 상대가 올바르지 않습니다. 친구 목록에서 열어 주세요', es: 'Conversación no válida: ábrela desde tu lista de amigos' },
    'dm.err.imgsize': { zh: '图片不能超过 300KB', en: 'Images must be 300KB or less', ja: '画像は 300KB 以下にしてください', ko: '이미지는 300KB 이하여야 합니다', es: 'Las imágenes deben pesar 300KB o menos' },
    'dm.err.empty': { zh: '消息内容不能为空', en: 'Message cannot be empty', ja: 'メッセージが空です', ko: '메시지가 비어 있습니다', es: 'El mensaje no puede estar vacío' },
    'dm.err.imggone': { zh: '图片已过期，无法查看', en: 'This image has expired', ja: '画像の有効期限が切れています', ko: '이미지가 만료되었습니다', es: 'Esta imagen ha caducado' },
    'dm.err.self': { zh: '不能给自己发消息', en: 'You cannot message yourself', ja: '自分には送信できません', ko: '본인에게는 보낼 수 없습니다', es: 'No puedes enviarte mensajes' },
    'dm.err.server': { zh: '私聊服务异常，请稍后重试', en: 'Chat service error, please try again later', ja: 'チャットサービスのエラーです。後でもう一度お試しください', ko: '채팅 서비스 오류입니다. 잠시 후 다시 시도해 주세요', es: 'Error del servicio de chat, inténtalo más tarde' },

    /* 聊天室通知开关 */
    'chat.notifyBtn': { zh: '开启消息通知', en: 'Enable notifications', ja: 'メッセージ通知をオンにする', ko: '메시지 알림 켜기', es: 'Activar notificaciones' },
    'chat.notifyOn': { zh: '通知已开启', en: 'Notifications on', ja: '通知はオンです', ko: '알림이 켜졌습니다', es: 'Notificaciones activadas' },

    /* ---------- 下载页（download.html） ---------- */
    'dl.title': { zh: '下载', en: 'Download', ja: 'ダウンロード', ko: '다운로드', es: 'Descargas' },
    'dl.sub': { zh: '选择适合你的平台与用途', en: 'Pick the build that fits your platform', ja: 'プラットフォームと用途に合わせて選んでください', ko: '플랫폼과 용도에 맞게 선택하세요', es: 'Elige la versión según tu plataforma' },
    'dl.version': { zh: '版本', en: 'Version', ja: 'バージョン', ko: '버전', es: 'Versión' },
    'dl.btn': { zh: '前往下载', en: 'Go to download', ja: 'ダウンロードページへ', ko: '다운로드 페이지로', es: 'Ir a descargar' },
    'dl.btnAndroid': { zh: '下载 APK', en: 'Download APK', ja: 'APK をダウンロード', ko: 'APK 다운로드', es: 'Descargar APK' },
    'dl.winClient': { zh: 'Windows 客户端', en: 'Windows client', ja: 'Windows クライアント', ko: 'Windows 클라이언트', es: 'Cliente para Windows' },
  'dl.winClientDesc': { zh: '桌面客户端，登录一次全站免登，支持聊天室、好友与文章。', en: 'Desktop client — sign in once and use the whole site; supports chat rooms, friends and articles.', ja: 'デスクトップ版。一度ログインすれば全サイトを利用でき、チャット・フレンド・記事に対応します。', ko: '데스크톱 클라이언트로 한 번 로그인하면 사이트 전체를 이용할 수 있으며 채팅방, 친구, 글을 지원합니다.', es: 'Cliente de escritorio: inicia sesión una vez y usa todo el sitio; admite salas de chat, amigos y artículos.' },
    'dl.preparing': { zh: '正在准备下载…', en: 'Preparing download…', ja: 'ダウンロードを準備中…', ko: '다운로드를 준비 중…', es: 'Preparando la descarga…' },
    'dl.winHint': { zh: '在本站直接下载，无需访问 GitHub。安装时若提示未知发布者，请选择“仍要运行”。', en: 'Downloads directly from this site, no GitHub needed. If Windows warns about an unknown publisher, choose “Run anyway”.', ja: 'このサイトから直接ダウンロードできます（GitHub は不要）。不明な発行元の警告が出たら「実行」を選んでください。', ko: '이 사이트에서 바로 내려받습니다(GitHub 접속 불필요). 알 수 없는 게시자 경고가 나오면 “실행”을 선택하세요.', es: 'Se descarga directamente desde este sitio, sin GitHub. Si Windows avisa de un editor desconocido, elige “Ejecutar de todos modos”.' },
    'dl.androidClient': { zh: 'Android 客户端', en: 'Android client', ja: 'Android クライアント', ko: 'Android 클라이언트', es: 'Cliente para Android' },
  'dl.androidClientDesc': { zh: '手机客户端，支持图文消息与好友私聊。', en: 'Mobile client with image messages and private chats.', ja: 'スマホ版。画像メッセージと友達との個別チャットに対応します。', ko: '모바일 클라이언트로 이미지 메시지와 친구 1:1 채팅을 지원합니다.', es: 'Cliente móvil con mensajes con imágenes y chats privados.' },
    'dl.androidHint': { zh: '直接在此页面下载，无需跳转云盘。', en: 'Downloads right here — no cloud drive needed.', ja: 'このページから直接ダウンロードできます。クラウドは不要です。', ko: '이 페이지에서 바로 다운로드할 수 있으며 클라우드가 필요 없습니다.', es: 'Se descarga desde esta misma página, sin pasar por la nube.' },
    'dl.note': { zh: '客户端最新版本为 26.11.22（Windows 端为 26.11.14）。Android 版与 Windows 版均可直接在此页面下载，无需访问 GitHub；安装时若提示未知来源或未知发布者，请按系统提示允许安装。', en: 'Latest clients: 26.11.22 on Android, 26.11.14 on Windows. Both download directly from this page, no GitHub needed. If your system warns about unknown sources or publishers, allow the install as prompted.', ja: '最新版は Android が 26.11.22、Windows が 26.11.14 です。どちらもこのページから直接ダウンロードできます（GitHub は不要）。不明な提供元・発行元の警告が出たら、案内に従って許可してください。', ko: '최신 버전은 Android 26.11.22, Windows 26.11.14입니다. 둘 다 이 페이지에서 바로 내려받을 수 있습니다(GitHub 접속 불필요). 알 수 없는 출처 또는 게시자 경고가 나오면 안내에 따라 허용하세요.', es: 'Últimas versiones: 26.11.22 en Android y 26.11.14 en Windows. Ambas se descargan desde esta página, sin GitHub. Si el sistema advierte sobre orígenes o editores desconocidos, permite la instalación.' },
  'dl.btnExe': { zh: '下载安装包', en: 'Download installer', ja: 'インストーラーをダウンロード', ko: '설치 파일 다운로드', es: 'Descargar instalador' },
  'dl.groupUser': { zh: '用户版', en: 'User builds', ja: 'ユーザー版', ko: '사용자용', es: 'Versión de usuario' },
  'dl.groupAdmin': { zh: '管理员版', en: 'Admin builds', ja: '管理者版', ko: '관리자용', es: 'Versión de administrador' },
  'dl.winAdmin': { zh: 'Windows 管理端', en: 'Windows admin', ja: 'Windows 管理版', ko: 'Windows 관리자용', es: 'Administrador para Windows' },
  'dl.winAdminDesc': { zh: '站点后台管理客户端，集中处理公告、聊天室、建议、账号、文章与手机消息审核。', en: 'Back-office desktop client: manage notices, chat rooms, suggestions, accounts, articles and phone-message reviews.', ja: 'サイト管理用デスクトップ。お知らせ、チャットルーム、提案、アカウント、記事、携帯メッセージの審査をまとめて処理します。', ko: '사이트 관리용 데스크톱 클라이언트로 공지, 채팅방, 건의, 계정, 글, 휴대폰 메시지 심사를 한곳에서 처리합니다.', es: 'Cliente de escritorio de administración: gestiona avisos, salas de chat, sugerencias, cuentas, artículos y revisiones de mensajes del móvil.' },
  'dl.androidAdmin': { zh: 'Android 管理端', en: 'Android admin', ja: 'Android 管理版', ko: 'Android 관리자용', es: 'Administrador para Android' },
  'dl.androidAdminDesc': { zh: '手机端后台管理，支持上拉菜单快速跳转到各管理模块。', en: 'Mobile back office with a pull-up drawer for quick jumps to each admin module.', ja: 'スマホ版の管理画面。上スワイプのドロワーから各管理モジュールへすぐ移動できます。', ko: '모바일 관리 화면으로, 위로 올리는 서랍 메뉴에서 각 관리 모듈로 바로 이동할 수 있습니다.', es: 'Administración móvil con un panel deslizante para saltar a cada módulo.' },
  'dl.adminHint': { zh: '仅供站点管理员使用，打开后需输入管理员密码登录。', en: 'For site administrators only — sign in with the admin password after launch.', ja: 'サイト管理者専用です。起動後に管理者パスワードでログインしてください。', ko: '사이트 관리자 전용이며, 실행 후 관리자 비밀번호로 로그인해야 합니다.', es: 'Solo para administradores del sitio; inicia sesión con la contraseña de administrador.' },
    'dl.btnZip': { zh: '下载压缩包', en: 'Download ZIP', ja: 'ZIP をダウンロード', ko: 'ZIP 다운로드', es: 'Descargar ZIP' },
    'dl.groupTools': { zh: '小工具', en: 'Utilities', ja: 'ユーティリティ', ko: '유틸리티', es: 'Utilidades' },
    'dl.island': { zh: '灵动岛 DynamicIsland', en: 'DynamicIsland', ja: 'DynamicIsland', ko: 'DynamicIsland', es: 'DynamicIsland' },
    'dl.islandDesc': { zh: 'Windows 桌面顶部悬浮小岛：消息通知、剪贴板历史、快捷动作与帧率监控，收起时只有一条窄边。', en: 'A floating island at the top of the Windows desktop: notifications, clipboard history, quick actions and FPS monitoring, collapsed into a slim bar.', ja: 'Windows デスクトップ上部のフローティングアイランド。通知・クリップボード履歴・クイック操作・FPS 表示に対応し、収納時は細いバーだけになります。', ko: 'Windows 데스크톱 상단의 플로팅 아일랜드. 알림, 클립보드 기록, 빠른 동작, FPS 표시를 지원하며 접으면 얇은 바로 표시됩니다.', es: 'Una isla flotante en la parte superior del escritorio de Windows: notificaciones, historial del portapapeles, acciones rápidas y monitor de FPS; plegada queda en una barra fina.' },
    'dl.islandHint': { zh: '下载 zip 解压后直接运行 DynamicIsland.exe，无需安装。首次运行若提示未知发布者，请选择“仍要运行”。', en: 'Unzip and run DynamicIsland.exe, no installation needed. If Windows warns about an unknown publisher, choose “Run anyway”.', ja: 'ZIP を解凍して DynamicIsland.exe を実行するだけです（インストール不要）。初回起動時に不明な発行元の警告が出たら「実行」を選んでください。', ko: 'ZIP 압축을 풀고 DynamicIsland.exe를 실행하면 됩니다(설치 불필요). 처음 실행 시 알 수 없는 게시자 경고가 나오면 실행을 선택하세요.', es: 'Descomprime el ZIP y ejecuta DynamicIsland.exe, sin instalación. Si Windows avisa de un editor desconocido, elige “Ejecutar de todos modos”.' },
    /* ---------- 举报中心与后台审核（article.html / chat.html / admin.html） ---------- */
    'rp.entry': { zh: '举报本文', en: 'Report this article', ja: 'この記事を報告', ko: '이 글 신고', es: 'Denunciar este artículo' },
    'rp.formTitle': { zh: '举报本文', en: 'Report this article', ja: 'この記事を報告', ko: '이 글 신고', es: 'Denunciar este artículo' },
    'rp.formTip': { zh: '请选择举报原因并补充必要说明，提交后由管理员审核处理。', en: 'Pick a reason and add any details you think matter. An administrator will review it.', ja: '通報理由を選び、必要に応じて補足してください。管理者が確認します。', ko: '신고 사유를 선택하고 필요한 설명을 적어 주세요. 관리자가 검토합니다.', es: 'Elige un motivo y añade los detalles que consideres necesarios. Un administrador lo revisará.' },
    'rp.reasonLabel': { zh: '举报原因', en: 'Reason', ja: '通報理由', ko: '신고 사유', es: 'Motivo' },
    'rp.detailLabel': { zh: '补充说明（可选）', en: 'Details (optional)', ja: '補足説明（任意）', ko: '추가 설명(선택)', es: 'Detalles (opcional)' },
    'rp.detailPh': { zh: '请简要说明问题（不超过 300 字）', en: 'Briefly describe the issue (up to 300 characters)', ja: '問題の内容を簡単に（300 文字以内）', ko: '문제를 간단히 적어 주세요(300자 이내)', es: 'Describe el problema brevemente (máx. 300 caracteres)' },
    'rp.submit': { zh: '提交举报', en: 'Submit report', ja: '通報を送信', ko: '신고 제출', es: 'Enviar denuncia' },
    'rp.submitting': { zh: '正在提交…', en: 'Submitting…', ja: '送信中…', ko: '제출 중…', es: 'Enviando…' },
    'rp.submitOk': { zh: '举报已提交，感谢反馈', en: 'Report submitted. Thank you.', ja: '通報を受け付けました。ありがとうございます。', ko: '신고가 접수되었습니다. 감사합니다.', es: 'Denuncia enviada. Gracias.' },
    'rp.submitFail': { zh: '提交失败，请稍后重试', en: 'Submission failed. Please try again later.', ja: '送信に失敗しました。後でもう一度お試しください。', ko: '제출에 실패했습니다. 잠시 후 다시 시도하세요.', es: 'No se pudo enviar. Inténtalo más tarde.' },
    'rp.duplicate': { zh: '你已举报过该内容，请勿重复提交', en: 'You already reported this. No need to resubmit.', ja: 'すでに通報済みです。再送信は不要です。', ko: '이미 신고한 항목입니다. 다시 제출할 필요가 없습니다.', es: 'Ya lo has denunciado; no hace falta repetirlo.' },
    'rp.rSpam': { zh: '垃圾广告', en: 'Spam', ja: 'スパム広告', ko: '스팸 광고', es: 'Spam' },
    'rp.rAbuse': { zh: '辱骂攻击', en: 'Harassment', ja: '暴言・攻撃', ko: '욕설·공격', es: 'Acoso' },
    'rp.rPorn': { zh: '色情低俗', en: 'Adult content', ja: 'わいせつ・低俗', ko: '음란·저속', es: 'Contenido adulto' },
    'rp.rIllegal': { zh: '违法违规', en: 'Illegal content', ja: '違法・規約違反', ko: '불법·규정 위반', es: 'Contenido ilegal' },
    'rp.rCopyright': { zh: '侵权盗用', en: 'Copyright infringement', ja: '権利侵害・盗用', ko: '권리 침해·도용', es: 'Infracción de derechos' },
    'rp.rRoom': { zh: '聊天室违规', en: 'Room violation', ja: 'チャットルームの違反', ko: '채팅방 규정 위반', es: 'Sala con infracción' },
    'rp.rOther': { zh: '其他', en: 'Other', ja: 'その他', ko: '기타', es: 'Otro' },
    'rp.adminTitle': { zh: '来自手机的消息', en: 'Messages from phone', ja: '携帯からのメッセージ', ko: '휴대폰에서 온 메시지', es: 'Mensajes desde el móvil' },
    'rp.adminTip': { zh: '查看用户提交的举报，可逐条通过或驳回。通过后：文章举报将驳回并下架该文章，聊天室举报将封禁该房间，账号举报仅记录处理结果、不作封号处理。', en: 'Review reports submitted by users and approve or dismiss each one. Approving rejects and takes down the article, bans the chat room, or — for accounts — only records the result without banning.', ja: 'ユーザーから提出された通報を確認し、承認または却下できます。承認すると、記事は却下して非公開、チャットルームは封鎖、アカウントは記録のみで凍結は行いません。', ko: '사용자가 제출한 신고를 확인하고 승인 또는 반려할 수 있습니다. 승인하면 글은 반려되어 내려가고, 채팅방은 차단되며, 계정은 기록만 하고 차단하지 않습니다.', es: 'Revisa las denuncias de los usuarios y apruébalas o recházalas. Al aprobar, el artículo se rechaza y se retira, la sala se bloquea y, en cuentas, solo se registra el resultado sin bloquear.' },
    'rp.stAll': { zh: '全部状态', en: 'All statuses', ja: 'すべての状態', ko: '전체 상태', es: 'Todos los estados' },
    'rp.stPending': { zh: '待处理', en: 'Pending', ja: '未処理', ko: '대기 중', es: 'Pendientes' },
    'rp.stPassed': { zh: '已通过', en: 'Passed', ja: '承認済み', ko: '승인됨', es: 'Aprobadas' },
    'rp.stRejected': { zh: '已驳回', en: 'Dismissed', ja: '却下済み', ko: '반려됨', es: 'Rechazadas' },
    'rp.count': { zh: '共 {n} 条 · 待处理 {p} 条', en: '{n} total · {p} pending', ja: '全 {n} 件・未処理 {p} 件', ko: '총 {n}건 · 대기 {p}건', es: '{n} en total · {p} pendientes' },
    'rp.empty': { zh: '暂无举报', en: 'No reports', ja: '通報はありません', ko: '신고가 없습니다', es: 'No hay denuncias' },
    'rp.typeArticle': { zh: '文章', en: 'Article', ja: '記事', ko: '글', es: 'Artículo' },
    'rp.typeRoom': { zh: '聊天室', en: 'Chat room', ja: 'チャットルーム', ko: '채팅방', es: 'Sala de chat' },
    'rp.typeAccount': { zh: '账号', en: 'Account', ja: 'アカウント', ko: '계정', es: 'Cuenta' },
    'rp.by': { zh: '举报人 {id}', en: 'Reporter {id}', ja: '通報者 {id}', ko: '신고자 {id}', es: 'Denunciante {id}' },
    'rp.byAnon': { zh: '匿名举报', en: 'Anonymous', ja: '匿名通報', ko: '익명 신고', es: 'Anónima' },
    'rp.pass': { zh: '通过', en: 'Approve', ja: '承認', ko: '승인', es: 'Aprobar' },
    'rp.reject': { zh: '驳回', en: 'Dismiss', ja: '却下', ko: '반려', es: 'Rechazar' },
    'rp.noteLine': { zh: '处理备注：{n}', en: 'Note: {n}', ja: '対応メモ：{n}', ko: '처리 메모: {n}', es: 'Nota: {n}' },
    'rp.confirmPass': { zh: '确定通过该举报？系统将按举报对象类型执行对应处置。', en: 'Approve this report? The matching action will be applied to the target.', ja: 'この通報を承認しますか？対象の種類に応じた処置が実行されます。', ko: '이 신고를 승인할까요? 대상 유형에 따라 조치가 실행됩니다.', es: '¿Aprobar esta denuncia? Se aplicará la acción correspondiente al objeto.' },
    'rp.confirmReject': { zh: '确定驳回该举报？', en: 'Dismiss this report?', ja: 'この通報を却下しますか？', ko: '이 신고를 반려할까요?', es: '¿Rechazar esta denuncia?' },
    'rp.notePrompt': { zh: '处理备注（可留空）', en: 'Note (optional)', ja: '対応メモ（空欄可）', ko: '처리 메모(선택)', es: 'Nota (opcional)' },
    'rp.handled': { zh: '处理完成：{e}', en: 'Done: {e}', ja: '処理完了：{e}', ko: '처리 완료: {e}', es: 'Hecho: {e}' },
    'rp.effArticle': { zh: '文章已驳回并下架', en: 'Article rejected and taken down', ja: '記事を却下して非公開にしました', ko: '글을 반려하고 내렸습니다', es: 'Artículo rechazado y retirado' },
    'rp.effArticleMissing': { zh: '目标文章不存在，仅记录结果', en: 'Target article not found; result recorded only', ja: '対象の記事が存在しないため記録のみ', ko: '대상 글이 없어 기록만 했습니다', es: 'El artículo no existe; solo se registró' },
    'rp.effRoom': { zh: '聊天室已封禁', en: 'Chat room banned', ja: 'チャットルームを封鎖しました', ko: '채팅방을 차단했습니다', es: 'Sala de chat bloqueada' },
    'rp.effAccount': { zh: '账号举报已记录（未封号）', en: 'Account report recorded (no ban)', ja: 'アカウント通報を記録（凍結なし）', ko: '계정 신고 기록됨(차단 없음)', es: 'Denuncia de cuenta registrada (sin bloqueo)' },
    'rp.effNone': { zh: '仅记录，未执行处置', en: 'Recorded only; no action taken', ja: '記録のみ、処置なし', ko: '기록만 하고 조치는 없음', es: 'Solo registrado, sin acción' },
    'rp.aiBtn': { zh: 'AI 预审', en: 'AI pre-review', ja: 'AI 事前審査', ko: 'AI 사전 검토', es: 'Pre-revisión IA' },
    'rp.aiRunning': { zh: 'AI 判定中…', en: 'AI reviewing…', ja: 'AI 判定中…', ko: 'AI 판정 중…', es: 'IA revisando…' },
    'rp.aiConfirm': { zh: '将用 AI 预审 {n} 条待处理举报，仅生成建议，不会自动处置。继续？', en: 'Run AI pre-review on {n} pending reports? It only produces suggestions, no automatic action.', ja: '未処理の通報 {n} 件を AI で事前審査します。提案のみで自動処置は行いません。続行しますか？', ko: '대기 중인 신고 {n}건을 AI로 사전 검토합니다. 제안만 생성하며 자동 조치는 없습니다. 계속할까요?', es: '¿Pre-revisar {n} denuncias pendientes con IA? Solo genera sugerencias, sin acciones automáticas.' },
    'rp.aiProgress': { zh: 'AI 判定中 {i}/{n}…', en: 'Reviewing {i}/{n}…', ja: '判定中 {i}/{n}…', ko: '판정 중 {i}/{n}…', es: 'Revisando {i}/{n}…' },
    'rp.aiDone': { zh: 'AI 预审完成，共 {n} 条，请人工确认后处置', en: 'AI pre-review done for {n} report(s); please confirm manually', ja: 'AI 事前審査が完了しました（{n} 件）。人の確認後に処置してください', ko: 'AI 사전 검토 완료({n}건). 사람이 확인 후 처리하세요', es: 'Pre-revisión IA completada ({n}); confirma manualmente' },
    'rp.aiDonePartial': { zh: 'AI 预审完成：成功 {n} 条，失败 {f} 条', en: 'AI pre-review done: {n} ok, {f} failed', ja: 'AI 事前審査完了：成功 {n} 件、失敗 {f} 件', ko: 'AI 사전 검토 완료: 성공 {n}건, 실패 {f}건', es: 'Pre-revisión IA: {n} correctas, {f} fallidas' },
    'rp.aiNoPending': { zh: '没有待处理的举报', en: 'No pending reports', ja: '未処理の通報はありません', ko: '대기 중인 신고가 없습니다', es: 'No hay denuncias pendientes' },
    'rp.aiNoSuggestion': { zh: '该举报暂无 AI 建议', en: 'No AI suggestion for this report', ja: 'この通報には AI 提案がありません', ko: '이 신고에는 AI 제안이 없습니다', es: 'Esta denuncia no tiene sugerencia de IA' },
    'rp.aiNoBinding': { zh: '未启用 AI 审核：请先绑定 Workers AI（变量名 AI）', en: 'AI review unavailable: bind Workers AI as "AI" first', ja: 'AI 審査が未設定です：Workers AI（変数名 AI）を先にバインドしてください', ko: 'AI 검토가 비활성화되었습니다: Workers AI(변수명 AI)를 먼저 바인딩하세요', es: 'Revisión IA no disponible: vincula Workers AI como "AI"' },
    'rp.aiPassVerdict': { zh: '疑似违规', en: 'Likely violating', ja: '違反の疑い', ko: '위반 의심', es: 'Posible infracción' },
    'rp.aiRejectVerdict': { zh: '未见违规', en: 'No violation seen', ja: '違反なし', ko: '위반 없음', es: 'Sin infracción' },
    'rp.aiLine': { zh: 'AI 建议：{v} · 置信度 {s}% · {r}', en: 'AI: {v} · confidence {s}% · {r}', ja: 'AI 提案：{v}・確信度 {s}%・{r}', ko: 'AI 제안: {v} · 신뢰도 {s}% · {r}', es: 'IA: {v} · confianza {s}% · {r}' },
    'rp.aiAdopt': { zh: '采纳 AI 建议', en: 'Adopt AI suggestion', ja: 'AI 提案を採用', ko: 'AI 제안 채택', es: 'Adoptar sugerencia' },
    'rp.aiNotePrefix': { zh: 'AI 预审：', en: 'AI pre-review: ', ja: 'AI 事前審査：', ko: 'AI 사전 검토: ', es: 'Pre-revisión IA: ' },
    'rp.aiFailed': { zh: 'AI 判定失败：{r}', en: 'AI check failed: {r}', ja: 'AI 判定に失敗：{r}', ko: 'AI 판정 실패: {r}', es: 'Falló la IA: {r}' },
  };

  var current = DEFAULT_LANG;
  var listeners = [];

  function findLang(code) {
    for (var i = 0; i < LANGS.length; i++) {
      if (LANGS[i].code === code) return LANGS[i];
    }
    return null;
  }

  function normalize(code) {
    return findLang(code) ? code : DEFAULT_LANG;
  }

  function t(key, vars) {
    var entry = DICT[key];
    if (!entry) return '';
    var s = entry[current];
    if (!s) s = entry[DEFAULT_LANG] || '';
    if (!s) return '';
    if (vars) {
      s = s.replace(/\{(\w+)\}/g, function (m, k) {
        return (vars[k] === undefined || vars[k] === null) ? m : String(vars[k]);
      });
    }
    return s;
  }

  function apply() {
    var nodes = d.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      var v = t(key);
      if (v) nodes[i].textContent = v;
    }
    var phs = d.querySelectorAll('[data-i18n-ph]');
    for (var j = 0; j < phs.length; j++) {
      var pv = t(phs[j].getAttribute('data-i18n-ph'));
      if (pv) phs[j].setAttribute('placeholder', pv);
    }
    var tts = d.querySelectorAll('[data-i18n-title]');
    for (var k = 0; k < tts.length; k++) {
      var tv = t(tts[k].getAttribute('data-i18n-title'));
      if (tv) tts[k].setAttribute('title', tv);
    }
    var ars = d.querySelectorAll('[data-i18n-aria]');
    for (var m = 0; m < ars.length; m++) {
      var av = t(ars[m].getAttribute('data-i18n-aria'));
      if (av) ars[m].setAttribute('aria-label', av);
    }
    var meta = findLang(current) || LANGS[0];
    d.documentElement.setAttribute('lang', meta.html);
  }

  function syncControls() {
    var picker = d.querySelector('.lang-picker');
    if (!picker) return;
    var meta = findLang(current) || LANGS[0];
    var label = picker.querySelector('.lang-cur');
    if (label) label.textContent = meta.short;
    var opts = picker.querySelectorAll('.lang-opt');
    for (var i = 0; i < opts.length; i++) {
      var on = opts[i].getAttribute('data-lang') === current;
      opts[i].className = 'lang-opt' + (on ? ' on' : '');
      opts[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  function setLang(code) {
    current = normalize(code);
    try { localStorage.setItem(STORE_KEY, current); } catch (e) {}
    apply();
    syncControls();
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](current); } catch (e) {}
    }
  }

  function onLangChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  var STYLE_TEXT = [
    '.lang-picker{position:relative;display:flex;align-items:center;}',
    '.lang-btn{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 12px;border-radius:999px;',
    'border:1px solid rgba(255,255,255,0.18);',
    'background:linear-gradient(135deg,rgba(255,255,255,0.14),rgba(255,255,255,0.05) 55%,rgba(200,169,110,0.10));',
    '-webkit-backdrop-filter:blur(20px) saturate(170%);backdrop-filter:blur(20px) saturate(170%);',
    'box-shadow:inset 0 1px 0 rgba(255,255,255,0.20),0 4px 16px rgba(0,0,0,0.18);',
    'color:rgba(247,244,238,0.72);font-family:inherit;font-size:13px;letter-spacing:0.04em;cursor:pointer;',
    'transition:color .3s cubic-bezier(.22,1,.36,1),border-color .3s cubic-bezier(.22,1,.36,1),box-shadow .3s cubic-bezier(.22,1,.36,1),transform .3s cubic-bezier(.22,1,.36,1);}',
    '.lang-btn:hover{color:#f7f4ee;border-color:rgba(200,169,110,0.55);',
    'box-shadow:inset 0 1px 0 rgba(255,255,255,0.26),0 8px 26px rgba(200,169,110,0.16);transform:translateY(-1px);}',
    '.lang-btn:active{transform:translateY(0) scale(0.98);}',
    '.lang-btn svg{width:15px;height:15px;flex:none;opacity:0.85;}',
    '.lang-cur{white-space:nowrap;}',
    '.lang-caret{transition:transform .3s cubic-bezier(.22,1,.36,1);}',
    '.lang-picker.open .lang-caret{transform:rotate(180deg);}',
    '.lang-menu{position:absolute;top:calc(100% + 12px);right:0;min-width:164px;padding:8px;border-radius:18px;',
    'background:linear-gradient(160deg,rgba(40,44,42,0.92),rgba(18,21,20,0.96));',
    'border:1px solid rgba(255,255,255,0.16);',
    'box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 18px 48px rgba(0,0,0,0.46);',
    '-webkit-backdrop-filter:blur(22px) saturate(170%);backdrop-filter:blur(22px) saturate(170%);',
    'opacity:0;transform:translateY(-6px) scale(0.98);pointer-events:none;z-index:40;',
    'transition:opacity .25s cubic-bezier(.22,1,.36,1),transform .25s cubic-bezier(.22,1,.36,1);}',
    '.lang-picker.open .lang-menu{opacity:1;transform:none;pointer-events:auto;}',
    '.lang-opt{display:flex;align-items:center;justify-content:space-between;width:100%;padding:9px 12px;',
    'border:none;background:none;border-radius:11px;color:rgba(247,244,238,0.72);font-family:inherit;',
    'font-size:13px;letter-spacing:0.03em;text-align:left;cursor:pointer;transition:background .2s ease,color .2s ease;}',
    '.lang-opt:hover{background:rgba(255,255,255,0.08);color:#f7f4ee;}',
    '.lang-opt.on{color:#c8a96e;}',
    '.lang-dot{width:5px;height:5px;border-radius:50%;background:#c8a96e;opacity:0;flex:none;margin-left:10px;}',
    '.lang-opt.on .lang-dot{opacity:1;}',
    '@media (max-width:860px){.lang-btn{height:32px;padding:0 10px;}.lang-btn .lang-cur{display:none;}}'
  ].join('');

  var GLOBE_SVG = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
    + '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.5"/>'
    + '<ellipse cx="12" cy="12" rx="4.2" ry="9" stroke="currentColor" stroke-width="1.3"/>'
    + '<path d="M3.3 9.2h17.4M3.3 14.8h17.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'
    + '</svg>';
  var CARET_SVG = '<svg class="lang-caret" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="11" height="11">'
    + '<path d="M6 9.5l6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
    + '</svg>';

  function buildControl() {
    if (!d.querySelector('.nav-right') || d.querySelector('.lang-picker')) return;

    var style = d.createElement('style');
    style.type = 'text/css';
    style.appendChild(d.createTextNode(STYLE_TEXT));
    (d.head || d.documentElement).appendChild(style);

    var meta = findLang(current) || LANGS[0];
    var picker = d.createElement('div');
    picker.className = 'lang-picker';

    var html = '<button type="button" class="lang-btn" data-i18n-aria="lang.aria" aria-haspopup="true" aria-expanded="false">'
      + GLOBE_SVG
      + '<span class="lang-cur">' + meta.short + '</span>'
      + CARET_SVG
      + '</button><div class="lang-menu" role="listbox">';
    for (var i = 0; i < LANGS.length; i++) {
      html += '<button type="button" class="lang-opt' + (LANGS[i].code === current ? ' on' : '')
        + '" role="option" data-lang="' + LANGS[i].code + '" aria-selected="' + (LANGS[i].code === current ? 'true' : 'false') + '">'
        + '<span>' + LANGS[i].label + '</span><span class="lang-dot"></span></button>';
    }
    html += '</div>';
    picker.innerHTML = html;

    var navRight = d.querySelector('.nav-right');
    var avatar = navRight.querySelector('.avatar');
    if (avatar) navRight.insertBefore(picker, avatar);
    else navRight.appendChild(picker);

    var btn = picker.querySelector('.lang-btn');
    var menu = picker.querySelector('.lang-menu');

    function openMenu() {
      picker.className = 'lang-picker open';
      btn.setAttribute('aria-expanded', 'true');
    }
    function closeMenu() {
      picker.className = 'lang-picker';
      btn.setAttribute('aria-expanded', 'false');
    }

    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (picker.className.indexOf('open') >= 0) closeMenu(); else openMenu();
    });
    menu.addEventListener('click', function (ev) {
      var node = ev.target;
      while (node && node !== menu && !node.getAttribute('data-lang')) node = node.parentNode;
      if (node && node !== menu && node.getAttribute('data-lang')) {
        setLang(node.getAttribute('data-lang'));
        closeMenu();
      }
      ev.stopPropagation();
    });
    d.addEventListener('click', function () { closeMenu(); });
    d.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.keyCode === 27) closeMenu();
    });
  }

  function start() {
    try {
      var saved = localStorage.getItem(STORE_KEY);
      current = normalize(saved || DEFAULT_LANG);
    } catch (e) {
      current = DEFAULT_LANG;
    }
    buildControl();
    apply();
    syncControls();
    // 多标签页 / 多窗口同步
    w.addEventListener('storage', function (ev) {
      if (ev && ev.key === STORE_KEY && ev.newValue) setLang(ev.newValue);
    });
  }

  w.cealinT = t;
  w.cealinSetLang = setLang;
  w.cealinOnLangChange = onLangChange;
  w.cealinLang = function () { return current; };

  if (d.readyState === 'loading') {
    d.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})(window, document);
