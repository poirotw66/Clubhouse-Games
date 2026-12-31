import { RenderBudget, pixelRatio } from '@clubhouse/shared/renderBudget';
import { gameOutput } from '@clubhouse/shared/mix';
import { presentGame } from '@clubhouse/shared/flagship';
presentGame('02', '達達馬蹄', '暮光五欄盃');
import * as THREE from 'three';
import {
  setupPaddock,
  setupCourseSelector,
  TOUR_AI,
  createTournament,
  evaluateTourLeg,
  tournamentCup,
  tournamentCupIcon,
  createDuel,
  recordDuelTurn,
  evaluateDuel,
  b64u,
  deflateText,
  inflateText,
  makeBattleCodeFromRec,
  parseBattleCode,
  rivalPoseFrom,
  formatLeaderboardPayload,
} from './paddock.js';
import { HOOF_KEYS, hoofMask, StrideCoach, mountStrideCoach, mountFallReview } from './stride-coach.js';
import { CFG, LEG_CFG, MOD, dailyInfo, todayStr, makeLegStates, makeHorseState, simHorse, PHYSICS_TIERS, setPhysicsTier } from './physics.js';
import {
  DEFAULT_COURSE_ID,
  getCourse,
  getCourseWeather,
  buildCourseState,
  stepCourseFeatures,
  triggerPerfectSurge,
  getWaterApproachInfo,
} from './course-features.js';
import { createCup, cupReplay } from './sunset-cup.js';
import { SteeplechaseManager } from './steeplechase.js';
import { CockpitManager } from './cockpit.js';
import { SunlitPostFx } from './postfx.js';
import { createDerbyWorld } from './world-art.js';
import { buildSculptedHorse } from './horse-art.js';
import { openOriginLoreModal } from '@clubhouse/shared/originLoreDom';
import { CLIP_CLOP_LORE } from '@clubhouse/shared/lore/vanillaDom';

/* ================================================================
   Daily challenge display
================================================================ */
function dailyLabels(d){
  const zh=lang==='zh';
  const wind=d.drag>1.08?'m_headwind':d.drag<0.92?'m_tailwind':'m_breeze';
  const gnd=d.fric>1.08?'m_grippy':d.fric<0.92?'m_slick':'m_normalG';
  const slp=d.slope>0.08?'m_downhill':d.slope<-0.08?'m_uphill':'m_flat';
  const wname=zh?{day:'晴',dusk:'黃昏',rain:'雨天'}[d.weather]:d.weather;
  return tr(wind)+' · '+tr(gnd)+' · '+tr(slp)+' · '+wname;
}

/* ================================================================
   i18n (zh-Hant primary, en secondary)
================================================================ */
const I18N = {
  zh: {
    coach_title:"實蹄節奏",
    coach_practice:"步態練習 · 不計時、不上榜",
    coach_clean:"連續 {n} 拍",
    coach_next:"下一拍：按住 {pair} 抬蹄",
    coach_lift:"抬蹄中 · 準備放開 {pair}",
    coach_release:"現在放開 {pair}，踢地推進！",
    coach_release_all:"先放開！別讓四腳同時離地。",
    coach_diagonal:"改用對角：Q＋P 或 W＋O。",
    coach_add_partner:"補上同組另一腳：{pair}",
    coach_progress:"已完成 {n} / 3 項 · 跌倒不清除進度",
    coach_drill_0:"第一課 · 對角交替兩拍",
    coach_drill_1:"第二課 · 連續六拍不斷奏",
    coach_drill_2:"第三課 · 累積前進 5 公尺",
    coach_drill_3:"練習完成！繼續練，或正式開跑。",
    coach_race:"把節奏帶上賽道 →",
    coach_tumble:"落地後起身 · R",
    coach_queued:"已預約起身",
    coach_guide:"節拍提示",
    coach_unguided_goal:"連續 3 拍交替落地",
    coach_unguided_done:"3 / 3 · 達成",
    review_title:"失衡復盤",
    review_clock:"賽程繼續計時",
    review_trace:"失衡前",
    review_step:"第 {n} 步",
    review_inputs:"實際操作",
    review_contacts:"蹄印落地",
    review_press:"按住 {keys}",
    review_release:"放開 {keys}",
    review_held:"已按住 {keys}",
    review_no_input:"沒有按鍵變化",
    review_empty:"失衡前沒有落蹄",
    review_first:"對角落地",
    review_alternate:"對角交替成功",
    review_crowded:"接觸太近，未形成下一拍",
    review_repeat:"重複同組對角，未交替",
    review_late:"換組間隔太久，節拍中斷",
    review_partial:"缺少對角搭檔，未形成一拍",
    review_issue:"{step}沒有形成對角交替。",
    review_after:"這兩步已交替落地，之後才失衡。",
    review_only_one:"失衡前僅記錄到一拍。",
    review_retry:"從起點重試",
    paddock_eyebrow:"草地開放賽 · 隨時起跑",
    paddock_headline:"四隻腳，一場不太優雅的衝刺。",
    paddock_description:"不用先學會跑。找到兩拍節奏，跌倒了再笑著站起來。",
    paddock_distance:"到終點的距離",
    paddock_time:"你的挑戰時間",
    paddock_shortcut:"隨時起跑 · 也能直接點擊",
    paddock_opponent:"選個對手",
    paddock_school_label:"起跑前，試一下",
    paddock_school_title:"跑起來，只要兩拍。",
    paddock_school_copy:"點擊下方蹄印，或按住對角按鍵再放開。",
    paddock_pair_a:"左後＋右前",
    paddock_pair_b:"右後＋左前",
    paddock_gait_ready:"先試第 1 拍，再換第 2 拍。隨時可以直接起跑。",
    paddock_gait_next:"漂亮！放開第 1 拍，接著換 W＋O 的第 2 拍。",
    paddock_gait_done:"抓到節奏了！交替兩拍，讓馬蹄帶你衝向終點。",
    paddock_gait_first:"先從 Q＋P 的第 1 拍開始，再換另一組對角。",
    paddock_gait_four:"先放開這一組，再換另一組。四腳離地可會跌倒！",
    paddock_controls:"完整操作與小訣竅",
    paddock_more:"換個玩法",
    title:'達達馬蹄', subtitle:'CLIP-CLOP HORSE',
    tagline:'一款令人又氣又笑的四腿平衡賽馬遊戲',
    goal:'在 90 秒內跑完 50 公尺！',
    how1:'按住 Q／W／O／P：抬起對應的馬腿並向前擺動',
    how2:'放開按鍵：馬腿落地，順勢向後踢地推進',
    how3:'身體傾斜過頭就會跌倒，按 R 起身',
    tip:'訣竅：對角線兩腳快速輪替，千萬別四腳同時離地！',
    start:'衝向終點',
    credit:'靈感致敬：tsuyatt《おうまパカパカ Clip-Clop》',
    hud_time:'時間', hud_dist:'剩餘', hud_falls:'跌倒',
    fallen:'起身繼續 · R',
    result_title:'RESULT · 比賽結果', rank_label:'RANK · 稱號',
    st_time:'用時（秒）', st_falls:'跌倒次數', st_steps:'總步數', st_speed:'最高時速',
    dnf:'時間到！', retry:'再跑一次 (Space / Enter / R)',
    legQ:'左後', legW:'右後', legO:'左前', legP:'右前',
    ranks:['傳奇賽馬','賽馬','小馬','新生小馬'],
    tip_warn:'快倒了！', practice:'練習模式',
    lore_btn:'📜 文化源流與玩法圖鑑',
    board:'排行榜 · 成就', board_title:'LEADERBOARD · 排行榜', ach_title:'ACHIEVEMENTS · 成就',
    close:'關閉', new_record:'★ 新紀錄！',
    save_score:'存入排行', name_ph:'你的名字',
    share:'分享', copied:'已複製戰報！', board_empty:'還沒有任何紀錄，去跑一場吧！',
    practice_note:'練習模式：不計時不計紀錄',
    ai_solo:'獨跑', ai_pony:'小馬', ai_race:'賽馬', ai_legend:'傳奇',
    opp:'對手', opp_win:'你贏了！', opp_lose:'對手較快…', opp_dnf:'對手未完賽',
    duel:'雙人對戰', duel_next:'換 2P 上場 →', duel_again:'再來一戰！',
    duel_p1win:'1P 獲勝！', duel_p2win:'2P 獲勝！', duel_draw:'平手！',
    replay_skip:'▶ 略過（Space）', replay_tap:'點一下略過', retry_hint:'Space / Enter / R 鍵立即再跑一次',
    share_title:'SHARE · 分享戰報',
    share_native:'系統分享（含圖卡）', share_copy:'複製戰報', share_download:'下載圖卡',
    share_x:'分享到 X', share_line:'分享到 LINE',
    tour:'錦標賽', next_battle:'下一戰：', pts:'積分',
    champ9:'🏆 冠軍！', champ6:'🥈 亞軍', champ3:'🥉 季軍', champ0:'再接再厲！',
    leg_win:'勝', leg_lose:'負',
    code:'戰報碼', code_copy:'複製', code_import:'輸入戰報碼', code_load:'載入挑戰幽靈',
    code_clear:'清除挑戰幽靈', code_loaded:'已載入挑戰幽靈', code_invalid:'戰報碼無效或已損毀',
    code_ph:'貼上 CC1. 開頭的戰報碼…',
    perf_hi:'畫質：高', perf_mid:'畫質：中', perf_lo:'畫質：省電', perf_auto:'畫質：自動',
    perf_auto_drop:'偵測到低幀率，已自動調降畫質',
    daily:'每日挑戰', new_daily_best:'★ 今日最佳！',
    m_headwind:'逆風強', m_breeze:'微風', m_tailwind:'順風',
    m_grippy:'地面澀', m_normalG:'地面正常', m_slick:'地面滑',
    m_uphill:'上坡吃力', m_flat:'平路', m_downhill:'下坡助跑',
    lb_all:'世界', lb_today:'今日',
    lb_local:'本地', lb_world:'世界', lb_refresh:'重新整理',
    lb_upload:'上傳世界排行', lb_uploaded:'已上傳世界排行 ✓', lb_upload_fail:'上傳失敗，稍後再試',
    lb_rate:'太快了，一分鐘後再上傳', lb_need_name:'請先輸入名字',
    lb_not_configured:'世界排行尚未設定（需 Supabase）', lb_empty:'還沒有任何世界紀錄，去跑一場吧！',
    hud_speed:'時速', gait_walk:'慢步', gait_trot:'快步', gait_gallop:'疾馳', gait_fever:'極速奔馳',
    balance_label:'平衡', pair_a_badge:'A組', pair_b_badge:'B組',
    cadence_dock_title:'步態節奏',
    cadence_info_title:'【 核心步態訣竅 】',
    cadence_step1:'第 1 拍', cadence_step2:'第 2 拍',
    cadence_note1:'對角 A 組踢地推進', cadence_note2:'對角 B 組交替推進',
    combo_trot:'完美快步！', combo_gallop:'疾馳連擊！', combo_fever:'🔥 極速狂飆！',
    cockpit_left_title:'遙測與體徵儀表',
    cockpit_right_title:'戰術雷達與賽事情報',
    telemetry_cadence:'馬匹步態頻率 (RPM)',
    gait_idle:'靜止',
    rhythm_bar_title:'最佳跨欄節奏引導條',
    rhythm_ready:'對角交替蓄力中',
    radar_title:'障礙賽道等高線雷達',
    delta_title:'領先差距秒數 Delta',
    delta_lead:'領先',
    delta_lag:'落後',
    weather_title:'天氣與破風遙測儀',
    telem_wind:'風向風阻',
    telem_ground:'賽道抓地',
    telem_aero:'破風係數 Cd',
    tips_title:'騎術大師錦囊',
    mat_shift:'壓身破風',
    mat_jump:'節奏跨欄',
    mat_trim_l:'左傾重心',
    mat_trim_r:'右傾重心',
    mat_reset:'起身重整',
    mob_btn_aero:'破風',
    mob_btn_jump:'跨欄',
    pause:'暫停', pause_title:'比賽暫停', resume:'繼續騎乘', pause_menu:'回到主選單',
    mob_btn_reset:'重整',
    mob_btn_getup:'起身',
    perfect_hurdle:'★ 完美跨欄！',
    great_hurdle:'順利跨欄！',
    hurdle_clatter:'💥 撞倒障礙欄架！',
    tier_label:'物理手感模式',
    tier_arcade:'街機障礙賽模式 (推薦)',
    tier_classic:'經典極限模式 (BAL2=6)',
    rhythm_perfect:'完美節奏 ★ 蓄勢飛躍',
    rhythm_great:'節奏良好 · 準備起跳',
    rhythm_prep_hurdle:'跨欄準備 · 保持節奏',
    rhythm_pair_a:'節奏 A 組 (Q+P) 推進',
    rhythm_pair_b:'節奏 B 組 (W+O) 推進',
    radar_next_hurdle:'下一欄：{dist}m',
    radar_final_sprint:'🏁 終點衝刺直道！',
    radar_ghost:'幽靈挑戰者',
    radar_benchmark:'標準對照馬',
    delta_lead_target:'領先 {name}',
    delta_lag_target:'落後 {name}',
    wind_breeze:'微風 (平穩)',
    wind_tailwind:'順風推進 (助跑)',
    wind_headwind:'強逆風 (阻力)',
    grip_status:'草地乾爽 (抓地佳)',
    grip_slick_status:'草地濕滑 (抓地弱)',
    cd_aero_text:'0.60x ⚡ 壓身破風',
    cd_standard_text:'1.00x 🐎 標準姿態',
    tip_fall:'馬匹倒地！點擊或按 R 立即翻正起身！',
    tip_hurdle:'前方即將跨欄！雙蹄發力跳起，避免撞欄！',
    tip_lean_r:'重心偏移，輕按 ◀ 或 A 拉回平衡。',
    tip_lean_l:'重心偏移，輕按 ▶ 或 D 拉回平衡。',
    tip_stamina:'體力偏低，放開破風或 Shift 回復體力。',
    tip_sprint:'保持兩拍，按住破風或 Shift 可減少 40% 風阻。',
    tip_default:'交替對角兩拍：Q+P 與 W+O 輪流踢地推進！',
    paddock_warmup_optimal:'步態節奏極佳！暖身平路有助於養成完美兩拍。',
    paddock_warmup_fast:'節奏稍快，放慢一點點以獲得更穩定的步幅。',
    ach:{first:'初次完賽',legend:'傳奇賽馬',race:'賽馬等級',clean:'零跌倒完賽',sprint:'極速奔馳',tumble:'摔出名堂',marathon:'長跑健將'},
    achDesc:{first:'完成一場 50m',legend:'22 秒內完賽',race:'32 秒內完賽',clean:'完賽且零跌倒',sprint:'時速達 9 km/h',tumble:'累計跌倒 10 次',marathon:'累計跑 500m'},
    vol_high:'🔊 音量：100%（標準）',
    vol_comfort:'🔉 音量：50%（舒適推薦）',
    vol_soft:'🔈 音量：25%（輕柔）',
    vol_mute:'🔇 已靜音（Mute）',
    telemetry_toggle:'遙測',
    course_label:'特色賽道',
    course_royal_meadow:'皇家草地',
    course_royal_meadow_brief:'平衡 50m 經典賽道 · 加速拱門與胡蘿蔔強化',
    course_rainy_fen:'雨夜泥沼',
    course_rainy_fen_brief:'陰雨氛圍 · 3D 水障壕溝與泥濘帶挑戰',
    course_grand_derby:'黃金大障礙',
    course_grand_derby_brief:'密集複合欄架 · 水障與終點衝刺連環加速',
    draft_badge:'尾流加速',
    surge_badge:'完美跨欄爆衝',
    surge_arch:'加速拱門！',
    surge_carrot:'胡蘿蔔加速！',
    surge_water:'水障淨空！',
    water_status:'水障減速中',
    mud_status:'泥濘拖曳中',
    tip_draft:'進入宿敵尾流！維持貼身獲得速度加成！',
    tip_mud:'泥濘減速中！按跨欄或穩住重心衝出去！',
    toast_water_splash:'💦 濺入水障！減速可恢復',
    toast_water_clear:'✨ 淨空水障！速度爆衝',
    toast_mud_enter:'🟤 踩入泥濘！注意重心前傾',
    toast_mud_clear:'✨ 完美飛越泥濘帶！',
    toast_arch_boost:'⚡ 通過加速拱門！',
    toast_carrot:'🥕 收集胡蘿蔔！',
    toast_perfect_surge:'🔥 完美跨欄爆衝！',
    cs_course:'賽道',
    cs_carrots:'胡蘿蔔',
    cs_water:'水障',
    cs_mud:'泥濘',
    cs_surge:'最高爆衝',
    hud_rhythm:'節奏',
    hud_hurdle_streak:'連欄',
    steed_label:'出賽名駒',
    steed_thunder_name:'疾風 Thunder',
    steed_thunder_tag:'皇家白金 · 經典緋紅',
    steed_shadow_name:'墨影 Shadow',
    steed_shadow_tag:'黑曜駿馬 · 翡翠金紋',
    callout_perfect_main:'PERFECT LEAP!',
    callout_great_main:'GREAT LEAP!',
    callout_clean_main:'CLEAN CLEAR!',
    callout_water_main:'WATER CLEAR!',
    callout_streak:'CLEAN STREAK x{n}',
    res_hurdles_summary:'障礙淨空 {cleared}/{total} · 最高連欄 x{streak}',
  },
  en: {
    coach_title:"HOOFBEAT COACH",
    coach_practice:"GAIT SCHOOL · UNTIMED & UNRANKED",
    coach_clean:"{n} clean beats",
    coach_next:"Next: hold {pair} to lift",
    coach_lift:"Hooves up · get ready to release {pair}",
    coach_release:"Release {pair} now. Kick forward!",
    coach_release_all:"Release! Keep a pair on the ground.",
    coach_diagonal:"Use diagonals: Q + P or W + O.",
    coach_add_partner:"Add the other hoof: {pair}",
    coach_progress:"{n} / 3 drills · falls keep your progress",
    coach_drill_0:"Drill 1 · Alternate two diagonal beats",
    coach_drill_1:"Drill 2 · Land six clean beats in a row",
    coach_drill_2:"Drill 3 · Travel 5 m",
    coach_drill_3:"Ready to race! Keep practicing or go for it.",
    coach_race:"Take your rhythm to the race →",
    coach_tumble:"Get up on landing · R",
    coach_queued:"Recovery queued",
    coach_guide:"Beat cues",
    coach_unguided_goal:"Land 3 alternating beats in a row",
    coach_unguided_done:"3 / 3 · Complete",
    review_title:"Fall review",
    review_clock:"Race clock still running",
    review_trace:"Before fall",
    review_step:"Step {n}",
    review_inputs:"Your input",
    review_contacts:"Hoof contacts",
    review_press:"Hold {keys}",
    review_release:"Release {keys}",
    review_held:"Already holding {keys}",
    review_no_input:"No input change",
    review_empty:"No hoof contact before the fall",
    review_first:"Diagonal landed",
    review_alternate:"Alternated diagonals",
    review_crowded:"Contacts too close to form another beat",
    review_repeat:"Same diagonal landed again",
    review_late:"Too long between diagonals",
    review_partial:"Missing the diagonal partner",
    review_issue:"{step} didn’t form an alternating beat.",
    review_after:"Both steps alternated. The fall came afterwards.",
    review_only_one:"Only one beat landed before the fall.",
    review_retry:"Retry from start",
    paddock_eyebrow:"OPEN PADDOCK · READY WHEN YOU ARE",
    paddock_headline:"Four legs. One gloriously wobbly race.",
    paddock_description:"Find your two-beat rhythm. Take a tumble. Get up laughing and go again.",
    paddock_distance:"TO THE FINISH",
    paddock_time:"ON THE CLOCK",
    paddock_shortcut:"to start · or tap the button",
    paddock_opponent:"YOUR RIVAL",
    paddock_school_label:"TRY BEFORE YOU TROT",
    paddock_school_title:"Two beats. That’s your stride.",
    paddock_school_copy:"Tap a hoof pair, or hold the diagonal keys and release.",
    paddock_pair_a:"Left hind + right front",
    paddock_pair_b:"Right hind + left front",
    paddock_gait_ready:"Try beat 1, then beat 2. Or jump straight into the race.",
    paddock_gait_next:"Nice! Release beat 1, then switch to W + O for beat 2.",
    paddock_gait_done:"You’ve got the rhythm! Alternate the pairs and chase the finish.",
    paddock_gait_first:"Start with Q + P for beat 1, then switch diagonals.",
    paddock_gait_four:"Release one pair before the next. Four hooves up means a tumble!",
    paddock_controls:"All controls & a few good tips",
    paddock_more:"MORE WAYS TO PLAY",
    title:'Clip-Clop', subtitle:'CLIP-CLOP HORSE',
    tagline:'A maddening four-leg balancing race',
    goal:'Gallop 50 m within 90 seconds!',
    how1:'Hold Q/W/O/P to lift that leg and swing it forward',
    how2:'Release the key: the hoof stamps down and kicks back',
    how3:'Tilt too far and you fall — press R to get up',
    tip:'Tip: swap diagonal pairs quickly. Never lift all four legs at once!',
    start:'Let’s race',
    credit:'Homage to "Clip-Clop / Oumapakapaka" by tsuyatt',
    hud_time:'TIME', hud_dist:'TO GO', hud_falls:'FALLS',
    fallen:'Get up and continue · R',
    result_title:'RESULT', rank_label:'RANK',
    st_time:'Time (s)', st_falls:'Falls', st_steps:'Steps', st_speed:'Top speed',
    dnf:"TIME'S UP!", retry:'Run Again (Space / Enter / R)',
    legQ:'L-hind', legW:'R-hind', legO:'L-front', legP:'R-front',
    ranks:['Legendary Racehorse','Racehorse','Pony','Foal'],
    tip_warn:'Tilting!', practice:'Practice',
    lore_btn:'📜 Origin & Strategy',
    board:'Leaderboard · Achievements', board_title:'LEADERBOARD', ach_title:'ACHIEVEMENTS',
    close:'Close', new_record:'★ NEW RECORD!',
    save_score:'Save score', name_ph:'Your name',
    share:'Share', copied:'Result copied!', board_empty:'No records yet — go run one!',
    practice_note:'Practice: untimed, unranked',
    ai_solo:'Solo', ai_pony:'Pony', ai_race:'Racehorse', ai_legend:'Legend',
    opp:'OPP', opp_win:'You win!', opp_lose:'Opponent was faster…', opp_dnf:'Opponent did not finish',
    duel:'2P Duel', duel_next:"Player 2's turn →", duel_again:'Rematch!',
    duel_p1win:'Player 1 wins!', duel_p2win:'Player 2 wins!', duel_draw:'Draw!',
    replay_skip:'▶ Skip (Space)', replay_tap:'Tap to skip', retry_hint:'Press Space, Enter or R to retry',
    share_title:'SHARE YOUR RUN',
    share_native:'Share (with card)', share_copy:'Copy result', share_download:'Download card',
    share_x:'Share to X', share_line:'Share to LINE',
    tour:'Championship', next_battle:'Next: ', pts:'PTS',
    champ9:'🏆 Champion!', champ6:'🥈 Runner-up', champ3:'🥉 Third', champ0:'Keep trying!',
    leg_win:'WIN', leg_lose:'LOSS',
    code:'Battle code', code_copy:'Copy', code_import:'Enter battle code', code_load:'Load rival ghost',
    code_clear:'Clear rival ghost', code_loaded:'Rival ghost loaded', code_invalid:'Invalid or corrupted code',
    code_ph:'Paste a code starting with CC1.…',
    perf_hi:'Quality: High', perf_mid:'Quality: Medium', perf_lo:'Quality: Battery', perf_auto:'Quality: Auto',
    perf_auto_drop:'Low framerate — quality lowered automatically',
    daily:'Daily Race', new_daily_best:"★ Today's best!",
    m_headwind:'Strong headwind', m_breeze:'Light breeze', m_tailwind:'Tailwind',
    m_grippy:'Grippy ground', m_normalG:'Normal ground', m_slick:'Slick ground',
    m_uphill:'Tiring uphill', m_flat:'Flat', m_downhill:'Downhill boost',
    lb_all:'World', lb_today:'Today',
    lb_local:'Local', lb_world:'World', lb_refresh:'Refresh',
    lb_upload:'Upload to world board', lb_uploaded:'Uploaded ✓', lb_upload_fail:'Upload failed, try later',
    lb_rate:'Too fast — wait a minute between uploads', lb_need_name:'Enter a name first',
    lb_not_configured:'World board not configured (needs Supabase)', lb_empty:'No world records yet — go run one!',
    hud_speed:'SPEED', gait_walk:'WALK', gait_trot:'TROT', gait_gallop:'GALLOP', gait_fever:'OVERDRIVE',
    balance_label:'BALANCE', pair_a_badge:'Pair A', pair_b_badge:'Pair B',
    cadence_dock_title:'CADENCE',
    cadence_info_title:'【 CORE GAIT SECRET 】',
    cadence_step1:'BEAT 1', cadence_step2:'BEAT 2',
    cadence_note1:'Diagonal Pair A stamps down', cadence_note2:'Diagonal Pair B alternates',
    combo_trot:'PERFECT TROT!', combo_gallop:'GALLOP COMBO!', combo_fever:'🔥 OVERDRIVE!',
    cockpit_left_title:'TELEMETRY & VITALS',
    cockpit_right_title:'TACTICAL RADAR & INTEL',
    telemetry_cadence:'STRIDE CADENCE (RPM)',
    gait_idle:'IDLE',
    rhythm_bar_title:'RHYTHM PERFECT BAR',
    rhythm_ready:'READY FOR CADENCE',
    radar_title:'ELEVATION & STEEPLECHASE',
    delta_title:'RIVAL DELTA TIME',
    delta_lead:'LEAD',
    delta_lag:'LAG',
    weather_title:'WEATHER & AERO TELEMETRY',
    telem_wind:'WIND & DRAG',
    telem_ground:'TRACK GRIP',
    telem_aero:'DRAG COEFF Cd',
    tips_title:'MASTER JOCKEY TIPS',
    mat_shift:'AERO SPRINT',
    mat_jump:'HURDLE JUMP',
    mat_trim_l:'TRIM LEFT',
    mat_trim_r:'TRIM RIGHT',
    mat_reset:'GET UP',
    mob_btn_aero:'AERO',
    mob_btn_jump:'JUMP',
    pause:'Pause', pause_title:'Race paused', resume:'Resume', pause_menu:'Main menu',
    mob_btn_reset:'Reset',
    mob_btn_getup:'Get up',
    perfect_hurdle:'★ PERFECT HURDLE!',
    great_hurdle:'GREAT HURDLE!',
    hurdle_clatter:'💥 HURDLE HIT!',
    tier_label:'PHYSICS MODE',
    tier_arcade:'Arcade Mode (Recommended)',
    tier_classic:'Classic Purist (BAL2=6)',
    rhythm_perfect:'PERFECT RHYTHM ★ CHARGING',
    rhythm_great:'GREAT RHYTHM · PREP JUMP',
    rhythm_prep_hurdle:'HURDLE APPROACH · HOLD CADENCE',
    rhythm_pair_a:'BEAT A (Q+P) DRIVE',
    rhythm_pair_b:'BEAT B (W+O) DRIVE',
    radar_next_hurdle:'NEXT HURDLE: {dist}m',
    radar_final_sprint:'🏁 FINAL SPRINT!',
    radar_ghost:'GHOST RIVAL',
    radar_benchmark:'BENCHMARK',
    delta_lead_target:'LEAD {name}',
    delta_lag_target:'BEHIND {name}',
    wind_breeze:'BREEZE (CALM)',
    wind_tailwind:'TAILWIND (BOOST)',
    wind_headwind:'HEADWIND (DRAG)',
    grip_status:'DRY TURF (FIRM)',
    grip_slick_status:'WET TURF (SLICK)',
    cd_aero_text:'0.60x ⚡ AERO TUCK',
    cd_standard_text:'1.00x 🐎 UPRIGHT',
    tip_fall:'HORSE DOWN! Click or press R to get up!',
    tip_hurdle:'HURDLE AHEAD! Push off to leap cleanly!',
    tip_lean_r:'Losing balance! Tap ◀ or A to steady yourself.',
    tip_lean_l:'Losing balance! Tap ▶ or D to steady yourself.',
    tip_stamina:'Low stamina! Release Aero or Shift to recover.',
    tip_sprint:'Keep the beat. Hold Aero or Shift to cut drag by 40%.',
    tip_default:'Alternate diagonal beats: Q+P and W+O in rhythm!',
    paddock_warmup_optimal:'Cadence timing is optimal! Flat warmup builds clean rhythm.',
    paddock_warmup_fast:'Cadence slightly fast, pace yourself for stable stride.',
    ach:{first:'First Finish',legend:'Legendary',race:'Racehorse',clean:'Clean Run',sprint:'Full Gallop',tumble:'Seasoned Tumbler',marathon:'Distance Runner'},
    achDesc:{first:'Finish a 50 m race',legend:'Finish under 22 s',race:'Finish under 32 s',clean:'Finish with zero falls',sprint:'Reach 9 km/h',tumble:'Fall 10 times in total',marathon:'Run 500 m in total'},
    vol_high:'🔊 Volume: 100% (Full)',
    vol_comfort:'🔉 Volume: 50% (Comfort)',
    vol_soft:'🔈 Volume: 25% (Soft)',
    vol_mute:'🔇 Muted',
    telemetry_toggle:'Stats',
    course_label:'COURSE',
    course_royal_meadow:'Royal Meadow',
    course_royal_meadow_brief:'Balanced 50 m classic · Speed arches & carrots',
    course_rainy_fen:'Rainy Fen',
    course_rainy_fen_brief:'Moody rain · 3D water jumps & mud patches',
    course_grand_derby:'Grand Derby',
    course_grand_derby_brief:'Dense hurdles · Water jump & stretch boost chain',
    draft_badge:'DRAFT',
    surge_badge:'PERFECT SURGE',
    surge_arch:'SPEED ARCH!',
    surge_carrot:'CARROT BOOST!',
    surge_water:'CLEAN SPLASH!',
    water_status:'WATER DRAG',
    mud_status:'MUD DRAG',
    tip_draft:'Slipstream active! Stay close to lift your speed!',
    tip_mud:'Mud drag! Jump over or steady pitch forward!',
    toast_water_splash:'💦 Water splash! Recover speed',
    toast_water_clear:'✨ Water jump cleared! Surge!',
    toast_mud_enter:'🟤 Mud patch! Watch your nose pitch',
    toast_mud_clear:'✨ Cleared the mud strip!',
    toast_arch_boost:'⚡ Speed Arch boost!',
    toast_carrot:'🥕 Carrot collected!',
    toast_perfect_surge:'🔥 PERFECT SURGE!',
    cs_course:'Course',
    cs_carrots:'Carrots',
    cs_water:'Water',
    cs_mud:'Mud',
    cs_surge:'Max Surge',
    hud_rhythm:'RHYTHM',
    hud_hurdle_streak:'STREAK',
    steed_label:'CHAMPION STEED',
    steed_thunder_name:'Thunder',
    steed_thunder_tag:'Ivory Gold · Royal Crimson',
    steed_shadow_name:'Shadow',
    steed_shadow_tag:'Obsidian Bay · Emerald Gold',
    callout_perfect_main:'PERFECT LEAP!',
    callout_great_main:'GREAT LEAP!',
    callout_clean_main:'CLEAN CLEAR!',
    callout_water_main:'WATER CLEAR!',
    callout_streak:'CLEAN STREAK x{n}',
    res_hurdles_summary:'Hurdles {cleared}/{total} · Best Streak x{streak}',
  },
};
let lang = localStorage.getItem('cc_lang') || 'zh';
let refreshPaddock = () => {};
let refreshCourseSelector = () => {};
let refreshSteedUI = () => {};
const tr = (k, params) => {
  let text = (I18N[lang] && I18N[lang][k]) || I18N.zh[k] || k;
  if (typeof text === 'string' && params && typeof params === 'object') {
    for (const [pk, pv] of Object.entries(params)) {
      text = text.replaceAll('{' + pk + '}', pv);
    }
  }
  return text;
};
function applyI18n(){
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = tr(el.dataset.i18n); });
  if (matchMedia('(pointer: coarse)').matches) $('lbSkip').textContent = tr('replay_tap');
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = tr(el.dataset.i18nPh); });
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  langBtn.textContent = lang === 'zh' ? 'EN' : '中';
  if(typeof cockpit !== 'undefined' && cockpit) cockpit.tr = tr;
  if(typeof updateMuteBtnUI === 'function') updateMuteBtnUI();
  refreshPaddock();
  refreshCourseSelector();
  refreshSteedUI();
  if (typeof courseBadgeEl !== 'undefined' && courseBadgeEl && typeof courseState !== 'undefined' && courseState && courseState.enabled) {
    courseBadgeEl.textContent = tr(courseState.course.nameKey);
  }
  if (typeof renderCourseStats === 'function' && typeof resultScreen !== 'undefined' && !resultScreen.classList.contains('hidden')) {
    renderCourseStats();
  }
  cup.refresh();
}

/* ================================================================
   DOM refs
================================================================ */
const $ = id => document.getElementById(id);
const hudEl=$('hud'), hudTime=$('hudTime'), hudDist=$('hudDist'), hudFalls=$('hudFalls'),
      hudSpeed=$('hudSpeed'), gaitBadge=$('gaitBadge'),
      hudSteedImg=$('hudSteedImg'), hudSteedNum=$('hudSteedNum'),
      rhythmPill=$('rhythmPill'), rhythmMeterFill=$('rhythmMeterFill'), rhythmStreakVal=$('rhythmStreakVal'),
      hurdleStreakPill=$('hurdleStreakPill'), hudHurdleStreak=$('hudHurdleStreak'),
      hurdleCallout=$('hurdleCallout'), hurdleCalloutMain=$('hurdleCalloutMain'),
      hurdleCalloutStreak=$('hurdleCalloutStreak'), hurdleCalloutSub=$('hurdleCalloutSub'),
      raceProgressEl=$('raceProgress'), progFillEl=$('progFill'), progPlayerEl=$('progPlayer'),
      progRivalEl=$('progRival'), progGhostEl=$('progGhost'),
      progHurdleEls=[$('progH1'), $('progH2'), $('progH3')],
      courseBadgeEl=$('courseBadge'), progFeaturesEl=$('progFeatures'),
      draftBadgeEl=$('draftBadge'), surgeBadgeEl=$('surgeBadge'), hazardBadgeEl=$('hazardBadge'),
      courseStatsRow=$('courseStatsRow'),
      controlDock=$('controlDock'), actAeroBtn=$('actAero'), actAeroFill=$('actAeroFill'),
      actJumpBtn=$('actJump'), actResetBtn=$('actReset'), actResetLabel=$('actResetLabel'),
      actTrimLBtn=$('actTrimL'), actTrimRBtn=$('actTrimR'),
      balanceMeter=$('balanceMeter'), gyroBubble=$('gyroBubble'),
      cadenceBanner=$('cadenceBanner'), cadenceText=$('cadenceText'), cadenceCombo=$('cadenceCombo'),
      keyQ=$('key-KeyQ'), keyW=$('key-KeyW'), keyO=$('key-KeyO'), keyP=$('key-KeyP'),
      fallsPill=$('fallsPill'), aiPill=$('aiPill'), hudAi=$('hudAi'),
      langBtn=$('langBtn'), muteBtn=$('muteBtn'), ghostBtn=$('ghostBtn'),
      goBanner=$('goBanner'), countNumEl=$('countNum'), keysBar=$('keysBar'),
      tipWarnEl=$('tipWarn'), lbTop=$('lbTop'), lbBot=$('lbBot'),
      titleScreen=$('titleScreen'), startBtn=$('startBtn'), practiceBtn=$('practiceBtn'), duelBtn=$('duelBtn'),
      boardBtn=$('boardBtn'), boardScreen=$('boardScreen'), boardClose=$('boardClose'),
      loreBtn=$('loreBtn'), titleLoreBtn=$('titleLoreBtn'),
      perfBtn=$('perfBtn'), tourBtn=$('tourBtn'), codeImportBtn=$('codeImportBtn'),
      codeRow=$('codeRow'), codeInput=$('codeInput'), codeCopyBtn=$('codeCopyBtn'),
      codeScreen=$('codeScreen'), codeArea=$('codeArea'), codeLoadBtn=$('codeLoadBtn'),
      codeClearBtn=$('codeClearBtn'), codeCloseBtn=$('codeCloseBtn'), codeHint=$('codeHint'),
      shareScreen=$('shareScreen'), shareImg=$('shareImg'), shareClose=$('shareClose'),
      shareCopy=$('shareCopy'), shareDl=$('shareDl'), shareNative=$('shareNative'),
      shareX=$('shareX'), shareLine=$('shareLine'),
      resultScreen=$('resultScreen'), dnfBadge=$('dnfBadge'), newRecordEl=$('newRecord'),
      resSteedImg=$('resSteedImg'), resSteedName=$('resSteedName'), resSteedNum=$('resSteedNum'),
      resHurdlesBadge=$('resHurdlesBadge'),
      oppRow=$('oppRow'), duelRow=$('duelRow'),
      nameRow=$('nameRow'), nameInput=$('nameInput'), saveScoreBtn=$('saveScoreBtn'),
      achToastRow=$('achToastRow'), shareBtn=$('shareBtn'),
      uploadRow=$('uploadRow'), uploadBtn=$('uploadBtn'), worldList=$('worldList'),
      dayPill=$('dayPill'), hudDay=$('hudDay'), dailyBtn=$('dailyBtn'), dailyInfoEl=$('dailyInfo'),
      dailyBannerEl=$('dailyBanner'),
      rankText=$('rankText'), rankIcon=$('rankIcon'),
      stTime=$('stTime'), stFalls=$('stFalls'), stSteps=$('stSteps'), stSpeed=$('stSpeed'),
      retryBtn=$('retryBtn'), loadingEl=$('loading');

/* ================================================================
   Sound (WebAudio, fully synthesized)
================================================================ */
class Sfx {
  constructor(){
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuf = null;
    this.lastClopTime = 0;

    const savedVol = localStorage.getItem('cc_volume');
    if(savedVol !== null && ['0', '1', '2', '3'].includes(savedVol)){
      this.volumeLevel = parseInt(savedVol, 10);
    } else if(localStorage.getItem('cc_mute') === '1'){
      this.volumeLevel = 0;
    } else {
      this.volumeLevel = 2; // Default to 50% Comfort
    }
    this.muted = this.volumeLevel === 0;
    this.prevVolumeLevel = this.volumeLevel > 0 ? this.volumeLevel : 2;
  }

  getGain(){
    switch(this.volumeLevel){
      case 0: return 0.0;
      case 1: return 0.25;
      case 2: return 0.50;
      case 3: return 1.00;
      default: return 0.50;
    }
  }

  setVolume(lvl){
    this.volumeLevel = Math.max(0, Math.min(3, Number.isFinite(lvl) ? lvl : 2));
    this.muted = this.volumeLevel === 0;
    try{
      localStorage.setItem('cc_volume', String(this.volumeLevel));
      localStorage.setItem('cc_mute', this.muted ? '1' : '0');
    }catch(_){}
    if(this.masterGain && this.ctx && this.ctx.state !== 'closed'){
      try{
        const targetGain = this.getGain();
        this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.masterGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, .012);
      }catch(_){}
    }
    if(this.muted && this.crowd){
      this.crowdStop();
    }
    return this.volumeLevel;
  }

  cycleVolume(){
    const next = (this.volumeLevel + 1) % 4;
    return this.setVolume(next);
  }

  ensure(){
    if(!this.ctx){
      try{
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.getGain(), this.ctx.currentTime);
        this.masterGain.connect(gameOutput(this.ctx));

        // Generate 2.5s high-quality pink noise buffer for natural foley & crowd
        const len = Math.floor(this.ctx.sampleRate * 2.5);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for(let i = 0; i < len; i++){
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
        this.noiseBuf = buf;
      }catch(e){
        this.ctx = null;
      }
    }
    if(this.ctx && ['suspended','interrupted'].includes(this.ctx.state)) this.ctx.resume().catch(()=>{});
  }

  ok(){ return !!(this.ctx && !this.muted && this.volumeLevel > 0 && this.ctx.state !== 'closed'); }

  tone(type, f0, f1, dur, vol, when = 0){
    if(!this.ok()) return;
    try{
      const c = this.ctx, t = c.currentTime + when;
      const dest = this.masterGain || c.destination;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if(f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + dur + 0.02);
    }catch(_){}
  }

  noise(freq, q, dur, vol, when = 0){
    if(!this.ok() || !this.noiseBuf) return;
    try{
      const c = this.ctx, t = c.currentTime + when;
      const dest = this.masterGain || c.destination;
      const s = c.createBufferSource();
      s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(f).connect(g).connect(dest);
      s.start(t);
      s.stop(t + dur + 0.02);
    }catch(_){}
  }

  // Layered multi-band hoof-on-dirt Foley (earth thump + wood cavity + loam crunch)
  clop(leg = 0, p = 1){
    if(!this.ok()) return;
    try{
      const safeLeg = (typeof leg === 'number' && Number.isFinite(leg)) ? Math.floor(Math.abs(leg)) % 4 : 0;
      let power = (typeof p === 'number' && Number.isFinite(p)) ? p : 1;
      power = Math.max(0.15, Math.min(1.2, power));

      const c = this.ctx;
      const now = Math.max(0, c.currentTime);
      // De-clash: dampen rapid overlapping footsteps under 28ms
      const isClash = (now - this.lastClopTime) < 0.028 && (now >= this.lastClopTime);
      this.lastClopTime = now;
      const clashMul = isClash ? 0.65 : 1.0;

      const dest = this.masterGain || c.destination;

      // Hind legs (0, 1): deeper soil thump; Front legs (2, 3): crisper hollow snap
      const isHind = (safeLeg === 0 || safeLeg === 1);
      const baseFreq = isHind ? (225 + Math.random() * 24) : (305 + Math.random() * 28);
      const dropFreq = isHind ? 115 : 158;
      const dur = isHind ? 0.068 : 0.054;
      const vol = (isHind ? 0.092 : 0.084) * power * clashMul;

      // Band 1: Low earthen impact thump (110-150Hz sub-body)
      const subOsc = c.createOscillator();
      const subGain = c.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(isHind ? 128 : 148, now);
      subOsc.frequency.exponentialRampToValueAtTime(52, now + 0.058);
      subGain.gain.setValueAtTime(0.065 * power * clashMul, now);
      subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.062);
      subOsc.connect(subGain).connect(dest);
      subOsc.start(now);
      subOsc.stop(now + 0.07);

      // Band 2: Resonant acoustic hoof cavity
      const osc = c.createOscillator();
      const oscGain = c.createGain();
      const filter = c.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq * 1.08, now);
      osc.frequency.exponentialRampToValueAtTime(dropFreq, now + dur);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(baseFreq * 1.35, now);
      filter.Q.value = 2.5;

      oscGain.gain.setValueAtTime(vol, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filter).connect(oscGain).connect(dest);
      osc.start(now);
      osc.stop(now + dur + 0.015);

      // Band 3: Sandy loam grit & turf crunch burst
      if(this.noiseBuf){
        const src = c.createBufferSource();
        src.buffer = this.noiseBuf;
        const nFilter = c.createBiquadFilter();
        nFilter.type = 'bandpass';
        nFilter.frequency.setValueAtTime(isHind ? 640 : 960, now);
        nFilter.Q.value = 1.25;

        const nGain = c.createGain();
        const nVol = 0.028 * power * clashMul;
        nGain.gain.setValueAtTime(nVol, now);
        nGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.044);

        src.connect(nFilter).connect(nGain).connect(dest);
        src.start(now);
        src.stop(now + 0.052);
      }
    }catch(_){}
  }

  // Organic horse snort & nostril breath flutter
  snort(intensity = 1){
    if(!this.ok()) return;
    try{
      const c = this.ctx;
      const now = Math.max(0, c.currentTime);
      const dest = this.masterGain || c.destination;
      const p = (typeof intensity === 'number' && Number.isFinite(intensity))
        ? Math.max(0.2, Math.min(1.5, intensity))
        : 1.0;

      // Nostril air puff with flutter amplitude modulation
      if(this.noiseBuf){
        const src = c.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(400, now);
        f.frequency.exponentialRampToValueAtTime(240, now + 0.22);
        f.Q.value = 1.5;

        // Flutter oscillator (18Hz nostril vibration)
        const am = c.createOscillator();
        am.type = 'sine';
        am.frequency.setValueAtTime(18, now);
        const amGain = c.createGain();
        amGain.gain.setValueAtTime(0.4, now);

        const g = c.createGain();
        const vol = 0.08 * p;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        am.connect(amGain).connect(g.gain);

        src.connect(f).connect(g).connect(dest);
        src.start(now);
        src.stop(now + 0.26);
        am.start(now);
        am.stop(now + 0.26);
      }

      // Low chest cavity harmonic
      const osc = c.createOscillator();
      const og = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.16);
      og.gain.setValueAtTime(0.035 * p, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(og).connect(dest);
      osc.start(now);
      osc.stop(now + 0.18);
    }catch(_){}
  }

  thud(){
    if(!this.ok()) return;
    this.tone('sine', 80, 35, 0.22, 0.25);
    this.noise(260, 0.8, 0.10, 0.12);
  }

  fall(){
    if(!this.ok()) return;
    this.tone('triangle', 240, 60, 0.32, 0.18);
    this.tone('sine', 85, 35, 0.25, 0.24, 0.2);
    this.noise(400, 0.7, 0.15, 0.15, 0.2);
  }

  getup(){
    if(!this.ok()) return;
    this.clop(0, 0.6);
    setTimeout(() => this.clop(2, 0.75), 90);
    setTimeout(() => this.snort(0.85), 180);
  }

  // Graceful stadium countdown chimes
  go(){
    if(!this.ok()) return;
    const c = this.ctx, t = c.currentTime;
    const dest = this.masterGain || c.destination;
    [783.99, 1046.5].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain();
      const st = t + i * 0.08;
      o.type = 'sine';
      o.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.11, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
      o.connect(g).connect(dest);
      o.start(st);
      o.stop(st + 0.24);
    });
  }

  beep(){
    if(!this.ok()) return;
    const c = this.ctx, t = c.currentTime;
    const dest = this.masterGain || c.destination;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(587.33, t); // D5 stadium tone
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.11);
  }

  buzz(){
    if(!this.ok()) return;
    this.tone('sawtooth', 120, 90, 0.45, 0.12);
  }

  // Celebratory finish brass fanfare chord (warm filtered horn ensemble)
  fanfare(){
    if(!this.ok()) return;
    try{
      const c = this.ctx, now = c.currentTime;
      const dest = this.masterGain || c.destination;
      // Arpeggiated trumpet call into warm resolved C-major brass chord
      const call = [
        { f: 523.25, t: 0.00, d: 0.16, v: 0.085 },
        { f: 659.25, t: 0.11, d: 0.16, v: 0.09 },
        { f: 783.99, t: 0.22, d: 0.18, v: 0.095 },
      ];
      const chord = [261.63, 392.00, 523.25, 659.25, 1046.5];
      for(const n of call){
        const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(n.f, now + n.t);
        f.type = 'lowpass';
        f.frequency.setValueAtTime(1400, now + n.t);
        f.frequency.exponentialRampToValueAtTime(2400, now + n.t + 0.05);
        g.gain.setValueAtTime(0.001, now + n.t);
        g.gain.linearRampToValueAtTime(n.v, now + n.t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        o.connect(f).connect(g).connect(dest);
        o.start(now + n.t);
        o.stop(now + n.t + n.d + 0.03);
      }
      const ct = now + 0.34;
      for(const freq of chord){
        const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
        o.type = freq < 500 ? 'sawtooth' : 'triangle';
        o.frequency.setValueAtTime(freq, ct);
        f.type = 'lowpass';
        f.frequency.setValueAtTime(1100, ct);
        f.frequency.exponentialRampToValueAtTime(2200, ct + 0.18);
        f.frequency.exponentialRampToValueAtTime(950, ct + 0.95);
        g.gain.setValueAtTime(0.001, ct);
        g.gain.linearRampToValueAtTime(0.052, ct + 0.06);
        g.gain.setValueAtTime(0.048, ct + 0.55);
        g.gain.exponentialRampToValueAtTime(0.0008, ct + 1.05);
        o.connect(f).connect(g).connect(dest);
        o.start(ct);
        o.stop(ct + 1.1);
      }
    }catch(_){}
  }

  // Soft musical celeste chime only on milestone gait promotions
  cadenceChime(combo = 4){
    if(!this.ok()) return;
    const c = this.ctx;
    const now = c.currentTime;
    const dest = this.masterGain || c.destination;

    const chords = {
      4: [523.25, 659.25],          // C5, E5 (Trot / Gallop promotion)
      8: [659.25, 783.99, 1046.5],  // E5, G5, C6 (Fever mode promotion)
      16: [783.99, 1046.5, 1318.5], // G5, C6, E6 (Super Fever)
    };
    const notes = chords[combo] || [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      g.gain.setValueAtTime(0.0001, now + idx * 0.04);
      g.gain.linearRampToValueAtTime(0.065, now + idx * 0.04 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.28);
      osc.connect(g).connect(dest);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.3);
    });
  }

  jumpWhoosh(){
    if(!this.ok()) return;
    this.noise(850, 1.0, 0.16, 0.12);
    this.tone('sine', 220, 480, 0.20, 0.14);
  }

  jumpPerfect(){
    if(!this.ok()) return;
    this.jumpWhoosh();
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone('triangle', f, f * 1.015, 0.19, 0.095, i * 0.045);
      if(i === 2 || i === 4) this.tone('sine', f * 0.5, f * 0.5, 0.24, 0.055, i * 0.045);
    });
    setTimeout(() => this.snort(0.65), 180);
  }

  hurdleClatter(){
    if(!this.ok()) return;
    this.noise(450, 0.8, 0.14, 0.22);
    this.tone('triangle', 140, 50, 0.18, 0.22);
  }

  splash(){
    if(!this.ok()) return;
    this.noise(1150, 0.7, 0.24, 0.18);
    this.tone('sine', 260, 110, 0.18, 0.11);
  }

  mudSquish(){
    if(!this.ok()) return;
    this.noise(340, 1.4, 0.18, 0.14);
    this.tone('triangle', 115, 72, 0.14, 0.08);
  }

  pickupChime(isArch = false){
    if(!this.ok()) return;
    const notes = isArch ? [587.33, 880, 1174.66] : [659.25, 987.77];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f * 1.01, 0.16, isArch ? 0.09 : 0.075, i * 0.045);
    });
  }

  draftCue(){
    if(!this.ok()) return;
    this.noise(700, 1.6, 0.18, 0.07);
    this.tone('sine', 330, 520, 0.18, 0.055);
  }

  neigh(f0, f1, dur, vol, amRate, when = 0){
    if(!this.ok()) return;
    const c = this.ctx, t = c.currentTime + when;
    const dest = this.masterGain || c.destination;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.35, t + dur * 0.22);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);

    const vib = c.createOscillator();
    vib.frequency.value = amRate * 1.35;
    const vg = c.createGain();
    vg.gain.value = f0 * 0.09;
    vib.connect(vg).connect(o.frequency);

    const am = c.createOscillator();
    am.frequency.value = amRate;
    const amg = c.createGain();
    amg.gain.value = 0.45;

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * 0.7, t + 0.06);
    g.gain.setValueAtTime(vol * 0.7, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    am.connect(amg).connect(g.gain);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200; // smooth harsh high frequencies
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f0 * 1.5;
    bp.Q.value = 0.9;

    o.connect(bp).connect(lp).connect(g).connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    vib.start(t); vib.stop(t + dur + 0.05);
    am.start(t); am.stop(t + dur + 0.05);
  }

  whinny(){ this.neigh(520, 300, 1.1, 0.22, 10); } // victory whinny
  sadNeigh(){ this.neigh(430, 190, 0.8, 0.16, 6); } // fall complaint

  // Ambient meadow breeze + distant racecourse crowd murmur (swells during final 15m)
  crowdStart(){
    if(!this.ok() || this.crowd || !this.noiseBuf) return;
    try{
      const c = this.ctx;
      const dest = this.masterGain || c.destination;

      // Layer 1: Soft ambient meadow breeze with slow LFO sway
      const breezeSrc = c.createBufferSource();
      breezeSrc.buffer = this.noiseBuf;
      breezeSrc.loop = true;
      const breezeBp = c.createBiquadFilter();
      breezeBp.type = 'bandpass';
      breezeBp.frequency.value = 340;
      breezeBp.Q.value = 1.4;
      const breezeLfo = c.createOscillator();
      breezeLfo.frequency.value = 0.22;
      const breezeLfoGain = c.createGain();
      breezeLfoGain.gain.value = 110;
      breezeLfo.connect(breezeLfoGain).connect(breezeBp.frequency);
      const breezeGain = c.createGain();
      breezeGain.gain.setValueAtTime(0.001, c.currentTime);
      breezeGain.gain.linearRampToValueAtTime(0.022, c.currentTime + 0.9);
      breezeSrc.connect(breezeBp).connect(breezeGain).connect(dest);
      breezeSrc.start();
      breezeLfo.start();

      // Layer 2: Distant racecourse crowd murmur
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 620;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 460;
      bp.Q.value = 0.65;
      const g = c.createGain();
      g.gain.value = 0.012;
      src.connect(bp).connect(lp).connect(g).connect(dest);
      src.start();
      this.crowd = { src, g, bp, lp, breezeSrc, breezeLfo, breezeGain };
    }catch(_){}
  }

  crowdSet(sprintFrac){
    if(!this.crowd || !this.ctx) return;
    const t = this.ctx.currentTime;
    const v = Math.max(0, Math.min(1, sprintFrac));
    // Gentle distant murmur rises smoothly into a roaring grandstand crescendo over final 15m
    this.crowd.g.gain.setTargetAtTime(0.012 + v * 0.11, t, 0.35);
    this.crowd.bp.frequency.setTargetAtTime(460 + v * 340, t, 0.35);
    this.crowd.lp.frequency.setTargetAtTime(620 + v * 580, t, 0.35);
  }

  crowdBurst(){
    if(!this.crowd || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.crowd.bp.frequency.setTargetAtTime(880, t, 0.08);
    this.crowd.lp.frequency.setTargetAtTime(1450, t, 0.08);
    this.crowd.g.gain.cancelScheduledValues(t);
    this.crowd.g.gain.setTargetAtTime(0.20, t, 0.05);
  }

  crowdStop(){
    if(!this.crowd) return;
    const cr = this.crowd;
    this.crowd = null;
    try{
      const t = this.ctx ? this.ctx.currentTime : 0;
      cr.g.gain.setTargetAtTime(0, t, 0.28);
      if(cr.breezeGain) cr.breezeGain.gain.setTargetAtTime(0, t, 0.28);
      setTimeout(() => {
        try{ cr.src.stop(); }catch(e){}
        try{ cr.breezeSrc && cr.breezeSrc.stop(); }catch(e){}
        try{ cr.breezeLfo && cr.breezeLfo.stop(); }catch(e){}
      }, 1200);
    }catch(e){}
  }
}
const sfx = new Sfx();

/* ================================================================
   Three.js scene / world
================================================================ */
const touchDisplay = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({antialias: !touchDisplay || devicePixelRatio < 1.5});
renderer.setPixelRatio(pixelRatio(touchDisplay ? 1 : 0, touchDisplay));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.body.insertBefore(renderer.domElement, document.getElementById('ui'));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd8f5);
scene.fog = new THREE.Fog(0xbfe4f7, 30, 95);

const camera = new THREE.PerspectiveCamera(52, innerWidth/innerHeight, 0.1, 260);
camera.position.set(13.8, 2.15, 8.4);
camera.lookAt(12.0, -0.35, -0.8);

const hemi = new THREE.HemisphereLight(0xdaf0ff, 0x5c7d42, 1.12);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe9ba, 3.35);
sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-12; sun.shadow.camera.right=12;
sun.shadow.camera.top=11;  sun.shadow.camera.bottom=-11;
sun.shadow.camera.near=1; sun.shadow.camera.far=55;
sun.shadow.normalBias=0.03;
scene.add(sun); scene.add(sun.target);

// Warm golden-hour rim light from behind-track to sculpt horse silhouette & brass highlights
const rimLight = new THREE.DirectionalLight(0xffd27d, 1.45);
rimLight.castShadow = false;
rimLight.position.set(-8, 6.8, -8.5);
scene.add(rimLight); scene.add(rimLight.target);

const world = createDerbyWorld(scene, sun, hemi, rimLight);
const postfx = new SunlitPostFx(renderer);

/* ================================================================
   Speed lines & dynamic wind streaks
================================================================ */
const speedLines = [];
let speedLinesGroup = null;

function buildSpeedLines(){
  speedLinesGroup = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const count = 32;
  for(let i = 0; i < count; i++){
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(6);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const line = new THREE.Line(geo, mat.clone());
    line.visible = false;
    speedLinesGroup.add(line);
    speedLines.push({
      line,
      relX: Math.random() * 16 - 4,
      relY: 0.35 + Math.random() * 2.5,
      relZ: (Math.random() - 0.5) * 5.0,
      len: 1.4 + Math.random() * 1.9,
      spd: 14 + Math.random() * 14,
    });
  }
  scene.add(speedLinesGroup);
}

function updateSpeedLines(dt){
  if(!speedLinesGroup) return;
  const isDrafting = !!(typeof courseState !== 'undefined' && courseState && courseState.drafting);
  const isSurging = !!(typeof courseState !== 'undefined' && courseState && courseState.surgeTimer > 0);
  const active = G.state === 'run' && !G.fallPose && (G.vx > 1.35 || isDrafting || isSurging);
  const speedRatio = THREE.MathUtils.clamp((G.vx - 1.35) / 1.5, 0, 1);
  const targetOpacity = active ? Math.min(0.75, 0.18 + speedRatio * 0.42 + (isDrafting || isSurging ? 0.16 : 0)) : 0;
  const isFever = G.vx >= 2.4 || isSurging;

  for(const sl of speedLines){
    if(!active && sl.line.material.opacity <= 0.01){
      sl.line.visible = false;
      continue;
    }
    sl.line.visible = true;
    sl.line.material.opacity += (targetOpacity - sl.line.material.opacity) * Math.min(1, 8 * dt);
    if(isDrafting){
      sl.line.material.color.setHex(0x7ee8ff);
    } else if(isFever || (typeof cockpit !== 'undefined' && cockpit && cockpit.aeroActive)){
      sl.line.material.color.setHex((typeof cockpit !== 'undefined' && cockpit && cockpit.aeroActive) ? 0x67d8d0 : 0xffdf7a);
    } else {
      sl.line.material.color.setHex(0xfaf3e5);
    }
    sl.relX -= sl.spd * dt * Math.max(1, G.vx * 0.8);
    if(sl.relX < -5.5){
      sl.relX = 12 + Math.random() * 6;
      sl.relY = 0.35 + Math.random() * 2.5;
      sl.relZ = (Math.random() - 0.5) * 5.0;
    }
    const arr = sl.line.geometry.attributes.position.array;
    const x0 = G.x + sl.relX;
    const x1 = x0 + sl.len * (1 + speedRatio);
    arr[0] = x0; arr[1] = sl.relY; arr[2] = sl.relZ;
    arr[3] = x1; arr[4] = sl.relY; arr[5] = sl.relZ;
    sl.line.geometry.attributes.position.needsUpdate = true;
  }
}

/* ================================================================
   Sculpted Horses & Jockey Riders (Player, Ghost, AI Rival)
================================================================ */
const horseRoot = new THREE.Group();
const tilt = new THREE.Group();
tilt.position.y = CFG.bodyY;
horseRoot.add(tilt);
scene.add(horseRoot);

const legs = [];   // {cfg, hip, knee, band, th, da, lift, on, load, footX}
let neckRef=null, headRef=null;
const tailSegs=[];

const STEEDS = {
  thunder: {
    id: 'thunder',
    number: '01',
    portrait: './portraits/thunder.jpg',
    coat: 0xf4eee2,
    mane: 0x4b3526,
    silkPrimary: '#c85a2b',
    silkSecondary: '#faf3e5',
    silkAccent: '#1b4332',
    roughness: 0.72,
    nameKey: 'steed_thunder_name',
    tagKey: 'steed_thunder_tag',
  },
  shadow: {
    id: 'shadow',
    number: '07',
    portrait: './portraits/shadow.jpg',
    coat: 0x262530,
    mane: 0x100f16,
    silkPrimary: '#144430',
    silkSecondary: '#f2cf66',
    silkAccent: '#d4a234',
    roughness: 0.56,
    nameKey: 'steed_shadow_name',
    tagKey: 'steed_shadow_tag',
  },
};
let selectedSteed = STEEDS[localStorage.getItem('cc_steed')] ? localStorage.getItem('cc_steed') : 'thunder';
const getActiveSteed = () => STEEDS[selectedSteed] || STEEDS.thunder;

let horseParts=null;
function buildHorse(){
  const st = getActiveSteed();
  horseParts=buildSculptedHorse(horseRoot,tilt,{
    coat:st.coat,
    mane:st.mane,
    silkPrimary:st.silkPrimary,
    silkSecondary:st.silkSecondary,
    silkAccent:st.silkAccent,
    number:st.number,
  });
  for(const l of horseParts.legs)legs.push(l);
  neckRef=horseParts.neck; headRef=horseParts.head;
  for(const s of horseParts.tailSegs)tailSegs.push(s);
}

function syncSteedSelectionUI(){
  const st = getActiveSteed();
  const name = tr(st.nameKey);
  const tag = tr(st.tagKey);
  const row = $('steedRow');
  if(row){
    row.querySelectorAll('[data-steed]').forEach(btn => {
      const sel = btn.dataset.steed === st.id;
      btn.classList.toggle('sel', sel);
      btn.setAttribute('aria-pressed', String(sel));
    });
  }
  if(hudSteedImg){ hudSteedImg.src = st.portrait; hudSteedImg.alt = name; }
  if(hudSteedNum) hudSteedNum.textContent = '#' + st.number;
  if(resSteedImg){ resSteedImg.src = st.portrait; resSteedImg.alt = name; }
  if(resSteedName) resSteedName.textContent = name;
  if(resSteedNum) resSteedNum.textContent = '#' + st.number;
  if(typeof cockpit !== 'undefined' && cockpit && cockpit.setSteed){
    cockpit.setSteed({ portrait: st.portrait, name, meta: `#${st.number} · ${tag}` });
  }
}
refreshSteedUI = syncSteedSelectionUI;

function selectSteed(id){
  if(!STEEDS[id]) return;
  selectedSteed = id;
  try { localStorage.setItem('cc_steed', id); } catch(_) {}
  const st = getActiveSteed();
  if(horseParts && horseParts.setSteedAppearance){
    horseParts.setSteedAppearance(st);
  }
  syncSteedSelectionUI();
}

// World-art particle & decal adapters
function dustAt(x,z,n=1,spark=false){ world.burstTurf(x,z,n,spark); }
function printAt(x,z){ world.addHoofprint(x,z); }
function burstConfetti(x,z){ world.triggerFinishTape(x,z); }

/* ================================================================
   Ghost horse (best-run replay)
================================================================ */
const ghostRoot=new THREE.Group();
const ghostTilt=new THREE.Group();
ghostTilt.position.y=CFG.bodyY;
ghostRoot.add(ghostTilt);
ghostRoot.visible=false;
scene.add(ghostRoot);
let ghostParts=null;
function buildGhost(){
  ghostParts=buildSculptedHorse(ghostRoot,ghostTilt,{ghost:true});
}

// True hoof sync: knee bend is solved so the leg's visual reach matches the
// physics reach exactly — lifted hooves really leave the ground.
function applyLegVisual(leg,th,lift){
  const c=leg.cfg;
  leg.hip.rotation.z=th;
  const reach=(c.len-CFG.LIFT*lift)*Math.cos(th);
  const upper=c.len*0.51, lower=c.len*0.49;
  const cosK=THREE.MathUtils.clamp((reach-upper*Math.cos(th))/lower,0,1);
  const lowerAng=-Math.sign(th||1)*Math.acos(cosK);
  leg.knee.rotation.z=lowerAng-th;
}

/* ================================================================
   Live Title-Screen Attract Demo Horse (real physics galloping
   down the sunlit Derby diorama behind the translucent landing card)
================================================================ */
const DEMO = {
  S: makeHorseState(),
  L: makeLegStates(),
  acc: 0,
  simAcc: 0,
  phase: 0,
  t: 0,
  inp: [0, 0, 0, 0, 0],
  jumpCooldown: 0,
};
function resetDemoHorse(startX = 11.5){
  DEMO.S = makeHorseState();
  DEMO.L = makeLegStates();
  DEMO.S.x = startX;
  DEMO.S.vx = 1.8;
  DEMO.acc = 0;
  DEMO.simAcc = 0;
  DEMO.phase = 0;
  DEMO.t = 0;
  DEMO.inp = [0, 0, 0, 0, 0];
  DEMO.jumpCooldown = 0;
}
resetDemoHorse(11.5);

function tickDemoHorse(dt){
  DEMO.jumpCooldown = Math.max(0, DEMO.jumpCooldown - dt);
  // Crisp diagonal gallop cadence
  DEMO.acc += dt;
  while(DEMO.acc >= 1 / 60){
    DEMO.acc -= 1 / 60;
    DEMO.t--;
    if(DEMO.t <= 0){
      DEMO.phase = (DEMO.phase + 1) % 4;
      const holding = DEMO.phase === 0 || DEMO.phase === 2;
      DEMO.t = holding ? 6 : 2;
      DEMO.inp = [0, 0, 0, 0, 0];
      if(holding){
        if(DEMO.phase === 0){ DEMO.inp[2] = 1; DEMO.inp[1] = 1; }
        else { DEMO.inp[3] = 1; DEMO.inp[0] = 1; }
      }
    }
  }
  // Gracefully clear hurdles during the attract gallop
  if(DEMO.jumpCooldown <= 0 && !DEMO.S.fallPose){
    const app = steeplechase.getApproachInfo(DEMO.S.x);
    if(app && app.active && app.dist >= 1.4 && app.dist <= 2.4 && DEMO.S.y < 1.32){
      DEMO.S.vy += 2.8;
      DEMO.jumpCooldown = 1.4;
      world.burstTurf(DEMO.S.x, 0, 2, true);
    }
  }
  // Temporarily ensure arcade stability for the attract demo without altering player tier
  const prevBal2 = CFG.BAL2;
  CFG.BAL2 = 30;
  DEMO.simAcc += dt;
  let guard = 0;
  while(DEMO.simAcc >= CFG.STEP && guard++ < 28){
    DEMO.simAcc -= CFG.STEP;
    const ev = simHorse(DEMO.S, DEMO.L, DEMO.inp, CFG.STEP);
    for(const e of ev){
      if(e.type === 'step'){
        world.burstTurf(e.footX, e.z, 1, false);
        world.addHoofprint(e.footX, e.z);
      }
    }
  }
  CFG.BAL2 = prevBal2;
  // Seamlessly loop across the prime grandstand showcase straightaway
  if(DEMO.S.x > 46.5 || DEMO.S.fallPose){
    resetDemoHorse(9.0);
  }
}

/* ================================================================
   AI opponent — a real horse on the same physics, driven by a
   rhythm engine with per-level cadence and jitter (and the pony
   occasionally over-holds a pair and tumbles).
================================================================ */
const AI_LEVELS={
  pony:  {hold:7, gap:4, jit:2, stumble:28},
  race:  {hold:6, gap:3, jit:2, stumble:0},
  legend:{hold:6, gap:2, jit:1, stumble:0},
};
const AI_LANES={pony:-1.15, race:-1.15, legend:-1.15};
const aiRoot=new THREE.Group();
const aiTilt=new THREE.Group();
aiTilt.position.y=CFG.bodyY;
aiRoot.add(aiTilt);
aiRoot.visible=false;
scene.add(aiRoot);
let aiParts=null;
function buildAIHorse(){
  aiParts=buildSculptedHorse(aiRoot,aiTilt,{
    coat:0xb47447,
    mane:0x2b1910,
    silkPrimary:'#1b4332',
    silkSecondary:'#e8b948',
    silkAccent:'#faf3e5',
    number:'02',
  });
}
const AI_NOINPUT=[0,0,0,0,0];
const AI={S:null,L:null,level:null,acc:0,phase:0,t:0,cycle:0,inp:AI_NOINPUT,finishTime:null,getupAt:0};

function aiStart(level){
  AI.level=level||null;
  if(!AI.level){aiRoot.visible=false;return;}
  AI.S=makeHorseState();
  AI.L=makeLegStates();
  AI.acc=0; AI.phase=0; AI.t=0; AI.cycle=0;
  AI.inp=AI_NOINPUT.slice();
  AI.finishTime=null; AI.getupAt=0;
  aiRoot.visible=true;
}

// Frame-level cadence scheduler; phases: 0 hold O+W, 1 gap, 2 hold P+Q, 3 gap.
function aiDrive(dt){
  const cfg=AI_LEVELS[AI.level];
  if(!cfg)return;
  // while tumbling, stop the rhythm (paddling would drag the body around)
  // and just ask to get up once the pose has settled
  if(!AI.S.fallPose){
    AI.acc+=dt;
    while(AI.acc>=1/60){
      AI.acc-=1/60;
      AI.t--;
      if(AI.t<=0){
        AI.phase=(AI.phase+1)%4;
        AI.cycle++;
        const holding=AI.phase===0||AI.phase===2;
        let dur=Math.max(1,(holding?cfg.hold:cfg.gap)+(cfg.jit?Math.round((Math.random()*2-1)*cfg.jit):0));
        if(holding&&cfg.stumble&&AI.cycle%cfg.stumble===0)dur=26;   // over-hold -> tumble
        AI.t=dur;
        AI.inp=AI_NOINPUT.slice();
        if(holding){
          if(AI.phase===0){AI.inp[2]=1;AI.inp[1]=1;}   // O + W
          else{AI.inp[3]=1;AI.inp[0]=1;}               // P + Q
        }
      }
    }
  }else{
    AI.inp=AI_NOINPUT.slice();
  }
  const p=AI.S.fallPose;
  AI.inp[4]=0;
  if(p&&p.landed&&!p.rise){
    AI.getupAt+=dt;
    if(AI.getupAt>0.7){AI.inp[4]=1;AI.getupAt=0;}
  }else{
    AI.getupAt=0;
  }
}

function aiTick(dt){
  if(!AI.level||!AI.S)return;
  const inp=AI.finishTime!=null?AI_NOINPUT:AI.inp;
  simHorse(AI.S,AI.L,inp,dt);
  if(AI.finishTime==null&&AI.S.x>=CFG.finishX)AI.finishTime=G.elapsed;
}

/* ================================================================
   Finish replay — the recorder's pose stream played back slowly
   with a low side dolly camera and letterbox bars.
================================================================ */
function startReplay(){
  if(G.dnf||G.rec.length<90)return false;
  const reel = G.sunset ? cupReplay(G.rec, steeplechase.hurdles) : { frames:G.rec.slice(-105), cut:0 };
  G.replay={active:true,t:0,...reel};
  // Clear racing controls before letterboxing, including the bottom skip target.
  for (const node of [hudEl, raceProgressEl, controlDock, keysBar]) node.classList.add('hidden');
  cockpit.hide();
  camShake = 0;
  $('toast').classList.add('hidden');
  camera.position.set(reel.frames[0][0] - 2.4, 1.18, 6.5);
  lookCur.set(reel.frames[0][0] + 0.9, 1.05, 0);
  lbTop.querySelector('.lbLabel').textContent = G.sunset ? cup.replayLabel(reel.cut > 0) : 'REPLAY';
  lbTop.classList.remove('hidden');
  lbBot.classList.remove('hidden');
  return true;
}
function endReplay(){
  if(!G.replay)return;
  G.replay=null;
  G.doneT=0.9;   // result follows almost immediately
  lbTop.classList.add('hidden');
  lbBot.classList.add('hidden');
}

/* ================================================================
   Local 2-player duel — alternating timed runs, winner compared.
================================================================ */
const DUEL = createDuel();
DUEL.on = false;
function duelStart(){
  DUEL.on=true; DUEL.turn=1; DUEL.t1=0; DUEL.t2=0; DUEL.dnf1=false; DUEL.dnf2=false;
  TOUR.on=false;
  aiSel='';                       // no AI in duels
  refreshAiChips();
  startRun(false);
}
function duelRecord(t){
  recordDuelTurn(DUEL, t, G.dnf);
}

/* ================================================================
   Championship — three legs against pony → racehorse → legend.
================================================================ */
const TOUR = createTournament();
TOUR.on = false;
function tourStart(){
  TOUR.on=true; TOUR.leg=1; TOUR.pts=0; TOUR.marks=''; TOUR.history=[];
  DUEL.on=false;
  startRun(false);
}
function tourLegResult(){
  return evaluateTourLeg(TOUR, G.finishTime, G.dnf, AI.finishTime);
}

/* ================================================================
   Haptics — best-effort vibration (no-op where unsupported).
================================================================ */
function buzz(p){
  try{navigator.vibrate&&navigator.vibrate(p);}catch(e){}
}

/* ================================================================
   Performance guard — auto-degrades render quality when the
   device can't hold the frame budget; manual override in corner.
================================================================ */
const PERF={mode:null,lvl:null};
const budget = new RenderBudget(touchDisplay ? 1 : 0);
function autoLevel() {
  const last = store.get('cc_perf_lvl', budget.level);
  return [0,1,2].includes(last) ? Math.max(touchDisplay ? 1 : 0, last) : budget.level;
}
function perfInit(){   // lazy: `store` is defined further down the module
  PERF.mode=store.get('cc_perf','auto');
  PERF.lvl=PERF.mode==='hi' ? 0 : PERF.mode==='lo' ? 2 : autoLevel();
  applyPerfLevel(PERF.lvl);
  refreshPerfBtn();
}
function applyPerfLevel(lvl, persist = true){
  PERF.lvl=lvl;
  if (persist && PERF.mode === 'auto') store.set('cc_perf_lvl',lvl);
  budget.level = lvl;
  budget.reset();
  renderer.setPixelRatio(pixelRatio(lvl, touchDisplay));
  if(lvl === 0 || (!touchDisplay && lvl === 1)){
    sun.castShadow=true;
    const size=lvl===0?2048:1024;
    if(sun.shadow.mapSize.x!==size){
      sun.shadow.mapSize.set(size,size);
      if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}
    }
  }else{
    sun.castShadow=false;
  }
  postfx.setQuality(touchDisplay && lvl > 0 ? 2 : lvl);
  postfx.resize(innerWidth, innerHeight, renderer.getPixelRatio());
}
function perfTick(dt){
  if (document.hidden || PERF.mode !== 'auto' || (G.state !== 'run' && G.state !== 'fallen')) {
    budget.reset();
    return;
  }
  if (budget.sample(dt)) {
    const dropped = budget.level > PERF.lvl;
    applyPerfLevel(budget.level);
    if (dropped) toast('⚡ '+tr('perf_auto_drop'));
  }
}

/* ================================================================
   Battle code — a paste-friendly record of a solo run: stats plus a
   10 Hz position trace (deflate + base64url). Importing it loads a
   challenge ghost to race against.
================================================================ */
async function makeBattleCode(){
  return makeBattleCodeFromRec(G.rec, G.finishTime, G.falls, G.steps, G.topSpeed);
}
async function loadRivalCode(code){
  const p=await parseBattleCode(code);
  const pose=rivalPoseFrom(p);
  store.set('cc_rival',{t:p.t,f:p.f,pose});
  G.ghostData={t:p.t/10,pose};
  toast(tr('code_loaded')+' '+(p.t/10).toFixed(1)+'s 🐎');
}

/* ================================================================
   Online leaderboard (Supabase REST, append-only via RLS).
   Configure in leaderboard-config.js; UI hides itself until set up.
================================================================ */
const LB={
  get cfg(){return window.CC_LEADERBOARD||null;},
  ok(){const c=this.cfg;return !!(c&&c.url&&c.key&&c.url.indexOf('YOUR')<0&&c.key.indexOf('YOUR')<0);},
  cache:null,lastFetch:0,
  tab:'all',
  async top(force){
    if(!this.ok())return null;
    const key=this.tab;
    if(!force&&this.cache&&this.cacheKey===key&&Date.now()-this.lastFetch<60000)return this.cache;
    let q='clipclop_scores?select=name,time_ms,falls,code,created_at&order=time_ms.asc&limit=20';
    if(key==='all')q+='&mode=eq.normal';
    else if(key==='today')q+='&mode=eq.daily&day=eq.'+encodeURIComponent(todayStr());
    const r=await fetch(this.cfg.url+'/rest/v1/'+q,{
      headers:{apikey:this.cfg.key,Authorization:'Bearer '+this.cfg.key},
    });
    if(!r.ok)throw new Error('lb fetch '+r.status);
    this.cache=await r.json();
    this.cacheKey=key;
    this.lastFetch=Date.now();
    return this.cache;
  },
  async submit(row){
    const r=await fetch(this.cfg.url+'/rest/v1/clipclop_scores',{
      method:'POST',
      headers:{apikey:this.cfg.key,Authorization:'Bearer '+this.cfg.key,
               'Content-Type':'application/json',Prefer:'return=minimal'},
      body:JSON.stringify(row),
    });
    if(!r.ok&&r.status!==201)throw new Error('lb post '+r.status);
  },
};
function renderWorld(rows){
  const list=$('worldList');
  list.innerHTML='';
  if(!LB.ok()){
    list.innerHTML='<div class="boardEmpty">'+tr('lb_not_configured')+'</div>';
    return;
  }
  if(!rows||!rows.length){
    list.innerHTML='<div class="boardEmpty">'+tr('lb_empty')+'</div>';
    return;
  }
  rows.forEach((r,i)=>{
    const row=document.createElement('div');
    row.className='boardRow';
    const d=new Date(r.created_at);
    const date=(d.getMonth()+1)+'/'+d.getDate();
    const left=document.createElement('span');
    left.textContent=(i+1)+'. '+r.name+'　'+(r.time_ms/1000).toFixed(1)+'s · '+r.falls+'♪ · '+date;
    const btn=document.createElement('button');
    btn.className='rowGhost';
    btn.textContent='🐎';
    btn.title=tr('code_load');
    btn.addEventListener('click',async()=>{
      try{await loadRivalCode(r.code);}catch(e){toast(tr('code_invalid'));}
    });
    row.appendChild(left);
    row.appendChild(btn);
    list.appendChild(row);
  });
}
async function refreshWorld(force){
  if(!LB.ok()){renderWorld(null);return;}
  try{
    renderWorld(await LB.top(force));
  }catch(e){
    renderWorld(null);
    $('worldList').innerHTML='<div class="boardEmpty">'+tr('lb_upload_fail')+'</div>';
  }
}
document.querySelectorAll('#lbTabs [data-lb]').forEach(b=>{
  b.addEventListener('click',()=>{
    b.blur();
    document.querySelectorAll('#lbTabs [data-lb]').forEach(x=>x.classList.toggle('sel',x===b));
    const isLocal=b.dataset.lb==='local';
    $('boardList').classList.toggle('hidden',!isLocal);
    $('worldList').classList.toggle('hidden',isLocal);
    if(!isLocal){LB.tab=b.dataset.lb;refreshWorld(false);}
  });
});
$('lbRefresh').addEventListener('click',()=>{$('lbRefresh').blur();refreshWorld(true);});

uploadBtn.addEventListener('click',async()=>{
  if(G.sunset||!LB.ok())return;
  const name=(nameInput.value.trim()||store.get('cc_name','')).slice(0,10);
  if(!name){nameInput.focus();toast(tr('lb_need_name'));return;}
  const now=Date.now(),last=store.get('cc_last_upload',0);
  if(now-last<60000){toast(tr('lb_rate'));return;}
  // Code is usually filled asynchronously in showResult; if the player taps
  // upload before that settles (or a prior race left a stale value), rebuild.
  let code=(codeInput.value||'').trim();
  if(!code){
    try{
      code=await makeBattleCode();
      codeInput.value=code;
    }catch(e){
      toast(tr('lb_upload_fail'));
      return;
    }
  }
  let p;
  try{p=await parseBattleCode(code);}
  catch(e){toast(tr('code_invalid'));return;}
  // integrity: the code must encode this run's time and reach the line
  if(Math.abs(p.t-Math.round(G.finishTime*10))>2||p.x[p.x.length-1]<480){
    toast(tr('code_invalid'));
    return;
  }
  try{
    const payload = formatLeaderboardPayload({
      name,
      finishTime: G.finishTime,
      falls: G.falls,
      steps: G.steps,
      topSpeed: G.topSpeed,
      code,
      mode: G.daily ? 'daily' : 'normal',
      day: G.daily ? G.dailyData.date : null,
    });
    await LB.submit(payload);
    store.set('cc_name',name);
    store.set('cc_last_upload',now);
    LB.lastFetch=0;
    toast(tr('lb_uploaded'));
  }catch(e){
    toast(tr('lb_upload_fail'));
  }
});

/* ================================================================
   Records, leaderboard, achievements (localStorage)
================================================================ */
const store={
  get(k,d){ try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v;}catch(e){return d;} },
  set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){} },
};
const ACH=[
  {id:'first',   ico:'🥇'},
  {id:'legend',  ico:'🏆'},
  {id:'race',    ico:'🐎'},
  {id:'clean',   ico:'✨'},
  {id:'sprint',  ico:'💨'},
  {id:'tumble',  ico:'🤕'},
  {id:'marathon',ico:'🏃'},
];
function unlock(id){
  const a=store.get('cc_ach',{});
  if(a[id])return false;
  a[id]=1; store.set('cc_ach',a);
  toast('🏆 '+tr('ach')[id]);
  return true;
}
let toastTimer=null;
function toast(msg){
  const el=$('toast');
  el.textContent=msg;
  el.classList.remove('hidden');
  el.style.opacity='0.95';
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{el.style.opacity='0';setTimeout(()=>el.classList.add('hidden'),400);},3200);
}
function renderBoard(){
  const board=store.get('cc_board',[]);
  const list=$('boardList');
  list.innerHTML='';
  if(!board.length){
    list.innerHTML='<div class="boardEmpty">'+tr('board_empty')+'</div>';
  }else{
    board.forEach((r,i)=>{
      const row=document.createElement('div');
      row.className='boardRow';
      row.innerHTML='<span>'+(i+1)+'. '+r.n+'</span><b>'+r.t.toFixed(1)+'s · '+tr('ranks')[r.r]+'</b>';
      list.appendChild(row);
    });
  }
  const got=store.get('cc_ach',{});
  const grid=$('achGrid');
  grid.innerHTML='';
  for(const a of ACH){
    const cell=document.createElement('div');
    cell.className='achCell'+(got[a.id]?'':' locked');
    cell.innerHTML='<span class="ico">'+a.ico+'</span><span>'+tr('ach')[a.id]+'<br><small style="opacity:.6">'+tr('achDesc')[a.id]+'</small></span>';
    grid.appendChild(cell);
  }
}

/* ================================================================
   Game state
================================================================ */
const G = {
  state:'title',       // title | run | fallen | done
  x:0, vx:0, y:CFG.bodyY, vy:0,
  pitch:0, pitchV:0, roll:0, rollV:0, yaw:0, z:0,
  falls:0, steps:0, topSpeed:0, timeLeft:CFG.timeLimit,
  fallPose:null, simAcc:0, jumpPending:false,
  doneT:0, finishTime:0, dnf:false, resultShown:false, nPlant:4,
  lastBeepSec:99, countdown:0, lastCount:0,
  elapsed:0, practice:false, sunset:false, replay:null, daily:false, dailyData:null, weather:'day',
  rhythmGuide:store.get('cc_rhythmGuide', true),
  ghostOn:true, ghostData:null, rec:[], recAcc:0,
};
const held = {
  KeyQ:false, KeyW:false, KeyO:false, KeyP:false,
  ShiftLeft:false, ShiftRight:false,
  ArrowLeft:false, ArrowRight:false, KeyA:false, KeyD:false,
  Space:false, KeyR:false
};
const steeplechase = new SteeplechaseManager();
const cup = createCup({ store, language: () => lang, tier: () => CFG.tier });
let selectedCourse = getCourse(localStorage.getItem('cc_course') || DEFAULT_COURSE_ID).id;
let courseState = buildCourseState(selectedCourse, { enabled: false });
G.course = selectedCourse;

function syncCourseProgressFeatures() {
  if (!progFeaturesEl) return;
  progFeaturesEl.replaceChildren();
  if (!courseState || !courseState.enabled) return;
  for (const m of courseState.mudPatches) {
    const el = document.createElement('span');
    el.className = 'prog-mud';
    el.style.left = (m.x * 100 / CFG.finishX) + '%';
    el.style.width = Math.max(2.5, m.width * 100 / CFG.finishX) + '%';
    progFeaturesEl.appendChild(el);
  }
  for (const w of courseState.waterJumps) {
    const el = document.createElement('span');
    el.className = 'prog-water';
    el.dataset.waterId = String(w.id);
    el.style.left = (w.x * 100 / CFG.finishX) + '%';
    el.style.width = Math.max(3, w.width * 100 / CFG.finishX) + '%';
    progFeaturesEl.appendChild(el);
  }
  for (const a of courseState.speedArches) {
    const el = document.createElement('span');
    el.className = 'prog-arch';
    el.dataset.archId = String(a.id);
    el.style.left = (a.x * 100 / CFG.finishX) + '%';
    progFeaturesEl.appendChild(el);
  }
}

function resetCourse(sunset, courseId = selectedCourse, featuresEnabled = !sunset) {
  const course = getCourse(courseId);
  if (sunset) {
    steeplechase.reset(true);
    courseState = buildCourseState(DEFAULT_COURSE_ID, { enabled: false });
  } else if (!featuresEnabled) {
    steeplechase.reset(false);
    courseState = buildCourseState(course.id, { enabled: false });
  } else {
    steeplechase.reset(false, course.hurdles);
    courseState = buildCourseState(course.id, { enabled: true });
    steeplechase.syncCourseFeatures(courseState);
  }
  cup.begin(sunset);
  syncCourseProgressFeatures();
  if (courseBadgeEl) {
    const showBadge = !sunset && featuresEnabled;
    courseBadgeEl.classList.toggle('hidden', !showBadge);
    if (showBadge) courseBadgeEl.textContent = tr(course.nameKey);
  }
  if (typeof cockpit !== 'undefined' && cockpit && cockpit.syncCourseMarkers) {
    cockpit.syncCourseMarkers(courseState);
  }
  const radar = [...document.querySelectorAll('#radarSvg .radar-hurdle')];
  for (const [i, x] of steeplechase.hurdlePositions.entries()) {
    if (!progHurdleEls[i]) {
      const marker = progHurdleEls[0].cloneNode(false);
      marker.id = 'progH' + (i + 1);
      progHurdleEls[0].before(marker);
      progHurdleEls.push(marker);
      const flag = radar[0].cloneNode(true);
      flag.querySelector('text').textContent = 'H' + (i + 1);
      radar.at(-1).after(flag);
      radar.push(flag);
    }
    const marker = progHurdleEls[i];
    marker.hidden = false;
    marker.className = 'prog-hurdle';
    marker.style.left = (x * 100 / CFG.finishX) + '%';
    marker.title = x + 'm';
    if (radar[i]) {
      radar[i].style.display = '';
      radar[i].setAttribute('transform', 'translate(' + (10 + 140 * x / CFG.finishX) + ',28)');
    }
  }
  for (let i = steeplechase.hurdles.length; i < progHurdleEls.length; i++) {
    progHurdleEls[i].hidden = true;
    if (radar[i]) radar[i].style.display = 'none';
  }
}
const cockpit = new CockpitManager({ tr });
const strideCoach = new StrideCoach();
const drawStrideCoach = mountStrideCoach({ tr, onRace: () => startRun(false) });
const drawFallReview = mountFallReview({
  tr,
  onRecover: tryGetUp,
  onRetry: () => startRun(G.practice, G.daily, G.sunset),
});
const runGuideToggle = $('runGuideToggle');
const guideToggles = [$('titleGuideToggle'), runGuideToggle];

function syncGuideControls() {
  const pressed = String(G.rhythmGuide);
  for (const button of guideToggles) {
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
  }
  const ui = $('ui');
  if (ui.dataset.beatCues !== pressed) ui.dataset.beatCues = pressed;
  runGuideToggle.classList.toggle('hidden', G.state !== 'run' || !!G.fallPose);
}

for (const button of guideToggles) {
  button.addEventListener('click', () => {
    G.rhythmGuide = !G.rhythmGuide;
    store.set('cc_rhythmGuide', G.rhythmGuide);
    strideCoach.resetGuideChallenge();
    hideCadenceBanner();
    syncGuideControls();
    drawStrideCoach(strideCoach, G, held);
    updateKeySuggestions();
  });
}
syncGuideControls();

let hurdleCalloutTimer = null;
function triggerHurdleCallout(grade, streakCount = 0){
  if(!hurdleCallout || !hurdleCalloutMain || !hurdleCalloutSub) return;
  const isPerfect = grade === 'perfect';
  const isWater = grade === 'water';
  const mainKey = isPerfect ? 'callout_perfect_main'
    : grade === 'great' ? 'callout_great_main'
    : isWater ? 'callout_water_main'
    : 'callout_clean_main';
  const subKey = isPerfect ? ((courseState && courseState.enabled) ? 'toast_perfect_surge' : 'perfect_hurdle')
    : grade === 'great' ? 'great_hurdle'
    : isWater ? 'toast_water_clear'
    : 'great_hurdle';

  hurdleCalloutMain.textContent = tr(mainKey);
  hurdleCalloutSub.textContent = tr(subKey);
  if(hurdleCalloutStreak){
    const showStreak = streakCount >= 2;
    hurdleCalloutStreak.classList.toggle('hidden', !showStreak);
    if(showStreak) hurdleCalloutStreak.textContent = tr('callout_streak', { n: streakCount });
  }
  hurdleCallout.classList.remove('hidden', 'pop', 'tier-great');
  if(!isPerfect) hurdleCallout.classList.add('tier-great');
  void hurdleCallout.offsetWidth;
  hurdleCallout.classList.add('pop');
  clearTimeout(hurdleCalloutTimer);
  hurdleCalloutTimer = setTimeout(() => {
    hurdleCallout.classList.add('hidden');
    hurdleCallout.classList.remove('pop');
  }, 1400);
}
function hideHurdleCallout(){
  clearTimeout(hurdleCalloutTimer);
  if(hurdleCallout) hurdleCallout.classList.add('hidden');
}

function recordHurdleCleared(grade, hurdleX){
  G.hurdleStreak = (G.hurdleStreak || 0) + 1;
  G.hurdlesCleared = (G.hurdlesCleared || 0) + 1;
  G.bestHurdleStreak = Math.max(G.bestHurdleStreak || 0, G.hurdleStreak);
  if(world.burstGoldenCelebration){
    world.burstGoldenCelebration(hurdleX, G.z || 0, grade === 'perfect' ? 1.0 : 0.6);
  }
  triggerHurdleCallout(grade, G.hurdleStreak);
}

function triggerHurdleJump(){
  if(G.state!=='run'||G.countdown>0||G.fallPose)return;
  // No stacking jump impulses before physics has moved the hooves off the ground.
  if(G.y < 1.35 && !G.jumpPending && legs.some(leg => leg.on)){
    G.jumpPending = true;
    G.vy += 2.85;
    const res = steeplechase.triggerJump(G);
    if (res.hurdle) res.hurdle.frame = G.rec.length;
    world.burstTurf(G.x, 0, res.grade === 'perfect' ? 4 : 2, res.grade === 'perfect');
    if(res.grade === 'perfect'){
      G.vx = Math.min(4.8, G.vx + (res.boost || 0.9));
      sfx.jumpPerfect();
      world.boostExcitement(0.95);
      camShake = 0.42;
      buzz([70, 40, 100]);
      cockpit.restoreStamina(15);
      triggerCadenceHit((G.cadenceCombo || 0) + 2);
      if (courseState && courseState.enabled) {
        triggerPerfectSurge(courseState);
      }
      recordHurdleCleared('perfect', res.hurdle ? res.hurdle.x : G.x);
    }else if(res.grade === 'great'){
      G.vx = Math.min(4.8, G.vx + (res.boost || 0.45));
      sfx.jumpWhoosh();
      world.boostExcitement(0.6);
      camShake = 0.24;
      buzz(45);
      cockpit.restoreStamina(8);
      recordHurdleCleared('great', res.hurdle ? res.hurdle.x : G.x);
    }else{
      const wApp = getWaterApproachInfo(courseState, G.x);
      if (wApp && (wApp.inPerfectZone || wApp.inGreatZone)) {
        G.vy += wApp.inPerfectZone ? 0.65 : 0.45;
        G.vx = Math.min(4.8, G.vx + (wApp.inPerfectZone ? 0.72 : 0.48));
        sfx.jumpWhoosh();
        world.burstTurf(G.x, 0, 3, wApp.inPerfectZone);
        cockpit.restoreStamina(wApp.inPerfectZone ? 10 : 5);
      } else {
        sfx.jumpWhoosh();
        cockpit.consumeStamina(6);
      }
    }
  }
}
let animT=0, camShake=0;
const lookCur=new THREE.Vector3(12.0,-0.35,-0.8);
const camS={dist:8,x:0};   // chase-camera state (zoom + look-ahead)

function resetLegsNeutral(){
  for(const leg of legs){
    leg.th=0; leg.da=0; leg.lift=0; leg.on=true; leg.load=0.25;
    leg.footX=G.x+leg.cfg.x;
  }
}

const runPause = $('runPause');
const riding = () => G.state === 'run' || G.state === 'fallen';
const inspecting = () => cockpit.drawerOpen || document.querySelector('[data-clubhouse-lore-modal="1"]');
function releaseControls(){
  for (const key in held) setHeld(key, false);
  cockpit.aeroActive = false;
  cockpit.trimRoll = 0;
}
function setRaceControls(active){
  runPause.close();
  $('pauseBtn').classList.toggle('hidden', !active);
  if (active) $('runPreferences').append(ghostBtn, langBtn);
  else muteBtn.before(ghostBtn, langBtn);
}
function pauseRun(){
  releaseControls();
  if (!riding() || runPause.open || inspecting()) return;
  sfx.crowdStop();
  runPause.showModal();
}
function resumeRun(){
  runPause.close();
  $('pauseBtn').blur();
  releaseControls();
  if (riding() && G.countdown <= 0) sfx.crowdStart();
}
$('pauseBtn').addEventListener('click', pauseRun);
$('runResume').addEventListener('click', resumeRun);
$('runRetry').addEventListener('click', () => startRun(G.practice, G.daily, G.sunset));
$('runMenu').addEventListener('click', toTitle);
runPause.addEventListener('cancel', e => {
  e.preventDefault();
  resumeRun();
});

function startRun(practice,daily,sunset=false,courseOverride=null){
  const activeCourseId = courseOverride || selectedCourse;
  G.sunset=sunset;
  setRaceControls(true);
  sfx.crowdStop();
  sfx.ensure();
  releaseControls();
  G.state='run';
  G.practice=!!practice;
  G.daily=!!daily&&!G.practice;
  const featuresEnabled = !G.practice && !G.sunset && !G.daily;
  G.course = G.sunset ? 'sunset-cup' : G.practice ? 'practice' : G.daily ? 'daily' : getCourse(activeCourseId).id;
  G.dailyData=G.daily?dailyInfo():null;
  MOD.drag=G.daily?G.dailyData.drag:1;
  MOD.fric=G.daily?G.dailyData.fric:1;
  MOD.slope=G.daily?G.dailyData.slope:0;
  G.weather=G.practice?'day':getCourseWeather(activeCourseId, G.daily, G.dailyData?.weather, G.sunset);
  applyWeather(G.weather);
  if(G.daily){
    hudDay.textContent=G.dailyData.date.slice(5);
    dayPill.classList.remove('hidden');
    dailyBannerEl.textContent='📅 '+G.dailyData.date+'　'+dailyLabels(G.dailyData);
    dailyBannerEl.classList.remove('hidden');
  }else{
    dayPill.classList.add('hidden');
    dailyBannerEl.classList.add('hidden');
  }
  if(G.sunset){
    dailyBannerEl.textContent = cup.intro;
    dailyBannerEl.classList.remove('hidden');
  }
  G.x=0; G.vx=0; G.vy=0; G.y=CFG.bodyY;
  G.pitch=0; G.pitchV=0; G.roll=0; G.rollV=0; G.yaw=0; G.z=0;
  G.falls=0; G.steps=0; G.topSpeed=0; G.timeLeft=CFG.timeLimit;
  G.yaw=0; G.z=0; G.simAcc=0; G.fallPose=null;
  G.finishTime=0; G.jumpPending=false;
  G.resultShown=false; G.lastBeepSec=99; G.dnf=false; G.doneT=0;
  G.countdown=3.0; G.lastCount=0;
  G.elapsed=0; G.rec=[]; G.recAcc=0;
  G.replay=null;
  G.cadenceCombo=0; G.lastStepPair=null; G.lastStepTime=0; G.suggestedPair='A';
  G.hurdleStreak=0; G.bestHurdleStreak=0; G.hurdlesCleared=0;
  strideCoach.reset();
  hideCadenceBanner();
  hideHurdleCallout();
  if(draftBadgeEl) draftBadgeEl.classList.add('hidden');
  if(surgeBadgeEl) surgeBadgeEl.classList.add('hidden');
  if(hazardBadgeEl) hazardBadgeEl.classList.add('hidden');
  if(courseStatsRow) courseStatsRow.classList.add('hidden');
  lbTop.classList.add('hidden');
  lbBot.classList.add('hidden');
  aiStart(G.sunset ? null : DUEL.on||TOUR.on ? (TOUR.on?TOUR_AI[TOUR.leg-1]:null) : aiSel);
  const rv=store.get('cc_rival',null);
  G.ghostData=G.sunset?null:rv?{t:rv.t/10,pose:rv.pose}:store.get('cc_ghost',null);
  resetLegsNeutral();
  titleScreen.classList.add('hidden');
  resultScreen.classList.add('hidden');
  boardScreen.classList.add('hidden');
  hudEl.classList.remove('hidden');
  if(raceProgressEl) raceProgressEl.classList.remove('hidden');
  if(controlDock) controlDock.classList.remove('hidden');
  keysBar.classList.remove('hidden');
  world.resetStartGate(true);
  world.resetFinishTape();
  resetCourse(G.sunset, activeCourseId, featuresEnabled);
  cockpit.reset();
  cockpit.show();
  drawFallReview(null, G);
  syncGuideControls();
  goBanner.classList.add('hidden');
  countNumEl.textContent='3';
  countNumEl.classList.remove('hidden');
  const btnToTitle = $('btnToTitle');
  if (btnToTitle) btnToTitle.style.display = 'inline-flex';
}

function toTitle(){
  setRaceControls(false);
  G.state='title';
  const btnToTitle = $('btnToTitle');
  if (btnToTitle) btnToTitle.style.display = 'none';
  G.x=0; G.vx=0; G.vy=0; G.y=CFG.bodyY; G.pitch=0; G.roll=0; G.yaw=0; G.z=0;
  G.fallPose=null; G.elapsed=0; G.replay=null;
  G.daily=false; MOD.drag=1; MOD.fric=1; MOD.slope=0;
  G.course=selectedCourse;
  G.cadenceCombo=0;
  G.hurdleStreak=0; G.bestHurdleStreak=0; G.hurdlesCleared=0;
  strideCoach.reset();
  hideCadenceBanner();
  hideHurdleCallout();
  cockpit.hide();
  G.sunset = false;
  resetCourse(false, selectedCourse, false);
  if(balanceMeter)balanceMeter.classList.add('hidden');
  if(draftBadgeEl)draftBadgeEl.classList.add('hidden');
  if(surgeBadgeEl)surgeBadgeEl.classList.add('hidden');
  if(hazardBadgeEl)hazardBadgeEl.classList.add('hidden');
  if(courseStatsRow)courseStatsRow.classList.add('hidden');
  if(keyQ)keyQ.classList.remove('pair-suggest');
  if(keyW)keyW.classList.remove('pair-suggest');
  if(keyO)keyO.classList.remove('pair-suggest');
  if(keyP)keyP.classList.remove('pair-suggest');
  sfx.crowdStop();
  applyWeather(getCourseWeather(selectedCourse));
  dayPill.classList.add('hidden');
  dailyBannerEl.classList.add('hidden');
  DUEL.on=false;
  TOUR.on=false; TOUR.leg=0; TOUR.pts=0; TOUR.marks='';
  codeScreen.classList.add('hidden');
  codeRow.classList.add('hidden');
  aiStart(null);
  lbTop.classList.add('hidden');
  lbBot.classList.add('hidden');
  aiPill.classList.add('hidden');
  resetLegsNeutral();
  applyI18n();   // resets duel-specific button labels
  hudEl.classList.add('hidden');
  if(raceProgressEl) raceProgressEl.classList.add('hidden');
  if(controlDock) controlDock.classList.add('hidden');
  keysBar.classList.add('hidden');
  world.resetStartGate(false);
  world.resetFinishTape();
  resetDemoHorse(11.5);
  drawFallReview(null, G);
  syncGuideControls();
  goBanner.classList.add('hidden');
  countNumEl.classList.add('hidden');
  resultScreen.classList.add('hidden');
  titleScreen.classList.remove('hidden');
}

function tryGetUp(){
  const p=G.fallPose;
  if(!p||p.rise>0)return;
  if(!p.landed){
    p.wantsRise=true;
    return;
  }
  p.rise=1e-6;
  p.from={roll:p.roll,pitch:p.pitch,y:p.y,yaw:p.yaw,z:p.z};
  drawFallReview(null, G);
}

function finishRace(){
  setRaceControls(false);
  G.state='done'; G.doneT=0; G.dnf=false;
  G.finishTime=G.elapsed;
  if (G.sunset) cup.settle(steeplechase.hurdles, true, G.finishTime);
  if(DUEL.on)duelRecord(G.finishTime);
  hideCadenceBanner();
  hideHurdleCallout();
  if(balanceMeter)balanceMeter.classList.add('hidden');
  if(keyQ)keyQ.classList.remove('pair-suggest');
  if(keyW)keyW.classList.remove('pair-suggest');
  if(keyO)keyO.classList.remove('pair-suggest');
  if(keyP)keyP.classList.remove('pair-suggest');
  sfx.crowdBurst();
  sfx.whinny();
  setTimeout(()=>sfx.fanfare(),500);
  buzz([60,50,60,50,180]);
  camShake = 0.65;
  burstConfetti(G.x,0);
  drawFallReview(null, G);
  if(!startReplay())G.doneT=0.9;   // no replay (short/DNF) -> result comes sooner
}
function timeUp(){
  setRaceControls(false);
  G.state='done'; G.doneT=0; G.dnf=true;
  $('toast').classList.add('hidden');
  G.finishTime=CFG.timeLimit;
  if (G.sunset) cup.settle(steeplechase.hurdles, false, G.finishTime);
  if(DUEL.on)duelRecord(G.finishTime);
  hideCadenceBanner();
  hideHurdleCallout();
  if(balanceMeter)balanceMeter.classList.add('hidden');
  if(keyQ)keyQ.classList.remove('pair-suggest');
  if(keyW)keyW.classList.remove('pair-suggest');
  if(keyO)keyO.classList.remove('pair-suggest');
  if(keyP)keyP.classList.remove('pair-suggest');
  sfx.crowdStop();
  sfx.sadNeigh();
  sfx.buzz();
  buzz(300);
  drawFallReview(null, G);
}

const RANK_ICONS=['🏆','🥇','🐴','🍼'];
function rankIndex(){
  if(G.dnf)return 3;
  const t=G.finishTime;                  // rank is pure finish time, like the original
  return t<=22?0 : t<=32?1 : t<=50?2 : 3;
}
function showResult(){
  G.resultShown=true;
  const r=rankIndex();
  rankIcon.textContent=RANK_ICONS[r];
  rankText.textContent=I18N[lang].ranks[r];
  stTime.textContent=G.finishTime.toFixed(1);
  stFalls.textContent=G.falls;
  stSteps.textContent=G.steps;
  stSpeed.textContent=(G.topSpeed*3.6).toFixed(1)+' km/h';
  dnfBadge.classList.toggle('hidden',!G.dnf);
  newRecordEl.classList.add('hidden');
  newRecordEl.textContent=tr('new_record');
  nameRow.classList.add('hidden');
  achToastRow.innerHTML='';
  oppRow.classList.add('hidden');
  duelRow.classList.add('hidden');
  codeRow.classList.add('hidden');
  uploadRow.classList.add('hidden');
  const canRace=!G.dnf&&!G.practice&&!G.sunset&&!DUEL.on&&!TOUR.on;
  const ranked=canRace&&!G.daily;

  if(TOUR.on){
    // championship: leg results, running points, final trophy
    const win=tourLegResult();
    if(TOUR.leg<3){
      rankIcon.textContent=win?'🏅':'💪';
      rankText.textContent=tr('pts')+' '+TOUR.pts+'/9 · '+TOUR.marks;
      duelRow.textContent=tr('leg_'+(win?'win':'lose'))+'　·　'+tr('next_battle')+tr('ai_'+TOUR_AI[TOUR.leg]);
      duelRow.classList.remove('hidden');
      retryBtn.textContent=tr('next_battle')+tr('ai_'+TOUR_AI[TOUR.leg])+' →';
    }else{
      const cup=tournamentCup(TOUR.pts);
      rankIcon.textContent=tournamentCupIcon(TOUR.pts);
      rankText.textContent=tr(cup);
      duelRow.textContent=TOUR.marks+'　·　'+tr('pts')+' '+TOUR.pts+'/9';
      duelRow.classList.remove('hidden');
      retryBtn.textContent=tr('duel_again');
    }
  }else if(DUEL.on){
    // alternating duel: turn 1 hands over, turn 2 shows the winner
    if(DUEL.turn===1){
      rankIcon.textContent='1️⃣';
      rankText.textContent='1P：'+G.finishTime.toFixed(1)+' s';
      retryBtn.textContent=tr('duel_next');
    }else{
      const outcome=evaluateDuel(DUEL);
      rankIcon.textContent=outcome.icon;
      rankText.textContent=tr(outcome.key);
      duelRow.textContent='1P '+DUEL.t1.toFixed(1)+' s　｜　2P '+DUEL.t2.toFixed(1)+' s';
      duelRow.classList.remove('hidden');
      retryBtn.textContent=tr('duel_again');
    }
  }else{
    retryBtn.textContent=tr('retry');
    retryBtn.title=tr('retry_hint');
    if(AI.level){
      const at=AI.finishTime;
      let msg;
      if(G.dnf)msg=at!=null?tr('opp_lose'):tr('opp_dnf');
      else if(at==null)msg=tr('opp_win');
      else msg=G.finishTime<=at?tr('opp_win'):tr('opp_lose');
      oppRow.textContent=tr('opp')+'（'+tr('ai_'+AI.level)+'）：'+(at!=null?at.toFixed(1)+' s':'—')+'　·　'+msg;
      oppRow.classList.remove('hidden');
    }
  }

  if(G.daily&&canRace){
    const db=store.get('cc_daily',null);
    if(!db||db.date!==G.dailyData.date||G.finishTime<db.t){
      store.set('cc_daily',{date:G.dailyData.date,t:G.finishTime});
      newRecordEl.textContent=tr('new_daily_best');
      newRecordEl.classList.remove('hidden');
    }
  }
  if(ranked){
    // personal best separated by physics tier
    const tier=CFG.tier||'arcade';
    const bestKey='cc_best_'+tier;
    const best=store.get(bestKey,null)||(tier==='classic'?store.get('cc_best',null):null);
    if(!best||G.finishTime<best.t){
      store.set(bestKey,{t:G.finishTime});
      if(tier==='classic')store.set('cc_best',{t:G.finishTime});
      newRecordEl.textContent=tr('new_record');
      newRecordEl.classList.remove('hidden');
    }
    // save ghost of the best run
    const gb=store.get('cc_ghost',null);
    if(!gb||G.finishTime<gb.t){
      store.set('cc_ghost',{t:G.finishTime,pose:G.rec});
      G.ghostData={t:G.finishTime,pose:G.rec};
    }
    // achievements
    const won=[];
    if(unlock('first'))won.push('first');
    if(G.finishTime<=22&&unlock('legend'))won.push('legend');
    if(G.finishTime<=32&&unlock('race'))won.push('race');
    if(G.falls===0&&unlock('clean'))won.push('clean');
    for(const id of won){
      const b=document.createElement('div');
      b.className='achBadge';
      b.textContent=ACH.find(a=>a.id===id).ico+' '+tr('ach')[id];
      achToastRow.appendChild(b);
    }
    nameRow.classList.remove('hidden');
    nameInput.value=store.get('cc_name','');
  }
  if(G.daily&&canRace){
    nameRow.classList.remove('hidden');
    nameInput.value=store.get('cc_name','');
  }
  // Online upload (and rival ghosts) need a battle code for every uploadable
  // finish — not only daily. Previously normal races showed the upload button
  // with an empty codeInput, so submit always failed as "invalid code".
  if(canRace){
    codeInput.value='';
    makeBattleCode().then(code=>{
      if(G.state!=='done'||G.dnf)return;
      codeInput.value=code;
      // Keep the copyable code row for daily (share-friendly); normal races
      // still stash the code for upload / integrity without cluttering the card.
      if(G.daily)codeRow.classList.remove('hidden');
    }).catch(()=>{});
  }
  if(canRace&&LB.ok())uploadRow.classList.remove('hidden');

  // cumulative stats + achievements
  const stats=store.get('cc_stats',{runs:0,falls:0,dist:0});
  stats.runs+=1; stats.falls+=G.falls; stats.dist+=Math.round(G.x*10)/10;
  store.set('cc_stats',stats);
  if(stats.falls>=10)unlock('tumble');
  if(stats.dist>=500)unlock('marathon');

  hudEl.classList.add('hidden');
  if(raceProgressEl) raceProgressEl.classList.add('hidden');
  if(controlDock) controlDock.classList.add('hidden');
  keysBar.classList.add('hidden');
  cockpit.hide();
  drawFallReview(null, G);
  aiPill.classList.add('hidden');
  if(draftBadgeEl) draftBadgeEl.classList.add('hidden');
  if(surgeBadgeEl) surgeBadgeEl.classList.add('hidden');
  if(hazardBadgeEl) hazardBadgeEl.classList.add('hidden');
  if(resHurdlesBadge){
    const totalH = (steeplechase && steeplechase.hurdles) ? steeplechase.hurdles.length : 0;
    const clearedH = G.hurdlesCleared || 0;
    const bestS = G.bestHurdleStreak || 0;
    const showH = totalH > 0 && clearedH > 0 && !G.sunset;
    resHurdlesBadge.classList.toggle('hidden', !showH);
    if(showH){
      resHurdlesBadge.textContent = '✦ ' + tr('res_hurdles_summary', { cleared: clearedH, total: totalH, streak: bestS });
    }
  }
  syncSteedSelectionUI();
  renderCourseStats();
  if (G.sunset) cup.show();
  resultScreen.classList.remove('hidden');
}

function renderCourseStats(){
  if(!courseStatsRow) return;
  const showStats = !!(courseState && courseState.enabled && !G.sunset && !G.practice);
  courseStatsRow.classList.toggle('hidden', !showStats);
  if(!showStats) return;
  const st = courseState.stats;
  const parts = [
    `${tr('cs_course')}: ${tr(courseState.course.nameKey)}`,
    `🥕 ${tr('cs_carrots')} ${st.carrotsCollected}/${st.carrotsTotal}`,
  ];
  if(st.waterTotal > 0) parts.push(`💧 ${tr('cs_water')} ${st.waterCleared}/${st.waterTotal}`);
  if(st.mudTotal > 0) parts.push(`🟤 ${tr('cs_mud')} ${st.mudCleared}/${st.mudTotal}`);
  if(st.maxSurgeKmh > 0) parts.push(`⚡ ${tr('cs_surge')} +${st.maxSurgeKmh.toFixed(1)} km/h`);
  courseStatsRow.replaceChildren(...parts.flatMap((text, idx) => {
    const nodes = [];
    if(idx > 0){
      const sep = document.createElement('span');
      sep.className = 'cs-sep';
      sep.textContent = '·';
      nodes.push(sep);
    }
    const span = document.createElement('span');
    span.textContent = text;
    nodes.push(span);
    return nodes;
  }));
}

/* ================================================================
   Simulation adapter — sound, dust, UI and race rules.
================================================================ */
let cadenceBannerTimer = null;
function triggerCadenceHit(combo){
  if(!G.rhythmGuide || combo < 2) return;
  // Soft musical chime only on milestone gait promotions to keep rhythm pure and uncluttered
  if(combo === 4 || combo === 8 || combo === 16 || (combo > 16 && combo % 10 === 0)){
    sfx.cadenceChime(combo);
  }

  let label = tr('combo_trot');
  if(combo >= 8){
    label = tr('combo_fever');
  } else if(combo >= 4){
    label = tr('combo_gallop');
  }

  if(cadenceText && cadenceCombo && cadenceBanner){
    cadenceText.textContent = label;
    cadenceCombo.textContent = 'x' + combo;
    cadenceBanner.classList.remove('hidden', 'pop');
    void cadenceBanner.offsetWidth; // trigger reflow
    cadenceBanner.classList.add('pop');

    clearTimeout(cadenceBannerTimer);
    cadenceBannerTimer = setTimeout(() => {
      cadenceBanner.classList.add('hidden');
    }, 950);
  }
}

function hideCadenceBanner(){
  clearTimeout(cadenceBannerTimer);
  if(cadenceBanner) cadenceBanner.classList.add('hidden');
}

function simStep(dt){
  // Derive boost from current input. The cockpit reflects the result, never the request.
  const isAero = !G.fallPose && (held.ShiftLeft || held.ShiftRight) && cockpit.stamina > 2;
  cockpit.aeroActive = isAero;
  if(isAero){
    G.vx += 0.82 * dt;
    if(Math.random() < 0.25) dustAt(G.x, (Math.random()-0.5)*0.5, 1, true);
  }

  if(held.ArrowLeft || held.KeyA || cockpit.trimRoll < 0){
    G.rollV -= 2.6 * dt;
  }
  if(held.ArrowRight || held.KeyD || cockpit.trimRoll > 0){
    G.rollV += 2.6 * dt;
  }

  const hurdleCol = steeplechase.checkPassing(G);
  if(hurdleCol && hurdleCol.hit){
    G.vx = Math.max(0.2, G.vx * 0.52);
    G.pitchV -= 0.85;
    G.hurdleStreak = 0;
    sfx.hurdleClatter();
    camShake = 0.5;
    buzz([80, 50, 80]);
    cockpit.consumeStamina(15);
    toast(tr('hurdle_clatter'));
  } else if(hurdleCol && hurdleCol.cleared){
    recordHurdleCleared('clean', hurdleCol.hurdle ? hurdleCol.hurdle.x : G.x);
    world.boostExcitement(0.5);
  }

  const prevVy = G.vy;
  const wasHighAir = G.y > 1.25;
  const inp=[held.KeyQ,held.KeyW,held.KeyO,held.KeyP,false];
  const ev=simHorse(G,legs,inp,dt,isAero);
  if(G.jumpPending && (G.fallPose || legs.every(leg => !leg.on))) G.jumpPending=false;
  for(const e of ev){
    if(e.type==='step'){
      sfx.clop(e.leg, e.speed);
      const isHighCombo = (G.cadenceCombo || 0) >= 4;
      dustAt(e.footX, e.z, isHighCombo ? 2 : 1, isHighCombo);
      printAt(e.footX, e.z);

      const beat = strideCoach.recordStep(e.leg, G.elapsed, G.x);
      if(beat){
        if (!G.rhythmGuide) strideCoach.recordUnguidedBeat(beat);
        cockpit.recordStep(G.elapsed); // actual diagonal beats, not individual hoof chatter
        G.cadenceCombo = beat.streak;
        G.suggestedPair = strideCoach.nextPair;
        triggerCadenceHit(beat.streak);
      }
    }else if(e.type==='fall'){
      G.state='fallen'; G.falls++;
      strideCoach.captureFall(G.elapsed);
      G.cadenceCombo = 0;
      G.hurdleStreak = 0;
      G.lastStepPair = null;
      G.suggestedPair = 'A';
      hideCadenceBanner();
      sfx.fall(); sfx.sadNeigh(); camShake=0.5;
      buzz([90,50,140]);
      dustAt(G.x,0,4); dustAt(G.x-0.6,0,2); dustAt(G.x+0.6,0,2);
    }else if(e.type==='thud'){
      sfx.thud();
      buzz(50);
    }else if(e.type==='landed'){
      if(G.fallPose&&G.fallPose.wantsRise){
        tryGetUp();
      }
    }else if(e.type==='up'){
      G.state='run';
      strideCoach.beginRecovery(G.elapsed, hoofMask(held));
      G.suggestedPair = 'A';
      sfx.getup(); dustAt(G.x,0,2);
    }
  }
  if(wasHighAir && G.y <= 1.25 && prevVy < -1.1 && !G.fallPose){
    camShake = Math.max(camShake, 0.24);
    buzz(40);
    dustAt(G.x, 0, 3);
  }
  if(!G.fallPose){
    strideCoach.advance(G.elapsed, G.x);
    G.cadenceCombo = strideCoach.streak;
  }
  const rivalInfo = (AI.level && AI.S)
    ? { active: true, x: AI.S.x, fallen: !!AI.S.fallPose }
    : null;
  const cfRes = stepCourseFeatures(courseState, G, dt, { applyPhysics: true, rival: rivalInfo });
  for(const e of cfRes.events){
    if(e.type === 'water_splash'){
      steeplechase.burstFeatureParticles('water', G.x, G.z || 0, e.first ? 16 : 6);
      if(e.first){
        sfx.splash();
        camShake = Math.max(camShake, 0.22);
        buzz(35);
        toast(tr('toast_water_splash'));
      }
    }else if(e.type === 'water_clear'){
      steeplechase.burstFeatureParticles('gold', G.x, G.z || 0, 14);
      if(world.burstGoldenCelebration) world.burstGoldenCelebration(G.x, G.z || 0, 0.8);
      cockpit.restoreStamina(e.fever || 12);
      sfx.pickupChime(false);
      world.boostExcitement(0.55);
      triggerHurdleCallout('water', G.hurdleStreak || 0);
    }else if(e.type === 'mud_enter'){
      steeplechase.burstFeatureParticles('mud', G.x, G.z || 0, 10);
      sfx.mudSquish();
      toast(tr('toast_mud_enter'));
    }else if(e.type === 'mud_kick'){
      steeplechase.burstFeatureParticles('mud', G.x, G.z || 0, 4);
    }else if(e.type === 'mud_clear'){
      toast(tr('toast_mud_clear'));
    }else if(e.type === 'arch_boost'){
      steeplechase.burstFeatureParticles('gold', e.pickup.x, G.z || 0, 18);
      cockpit.restoreStamina(e.fever || 18);
      sfx.pickupChime(true);
      camShake = Math.max(camShake, 0.18);
      world.boostExcitement(0.75);
      triggerCadenceHit((G.cadenceCombo || 0) + 1);
      toast(tr('toast_arch_boost'));
    }else if(e.type === 'carrot_collect'){
      steeplechase.burstFeatureParticles('gold', e.pickup.x, G.z || 0, 12);
      cockpit.restoreStamina(e.fever || 14);
      sfx.pickupChime(false);
      toast(tr('toast_carrot'));
    }else if(e.type === 'draft_start'){
      sfx.draftCue();
    }
  }
  if(G.state==='run'&&!G.fallPose&&G.x>=CFG.finishX){ G.x=CFG.finishX; finishRace(); }
}

function updateDone(dt){
  if(G.replay&&G.replay.active){
    G.replay.t+=dt*0.5;                    // slow motion
    if (G.replay.cut && G.replay.t * 30 >= G.replay.cut) {
      G.replay.cut = 0;
      lbTop.querySelector('.lbLabel').textContent = cup.replayLabel(false);
      // Cut directly to the finish rather than panning across the intervening course.
      const frame = G.replay.frames[Math.min(Math.floor(G.replay.t * 30), G.replay.frames.length - 1)];
      camera.position.set(frame[0] - 2.4, 1.18, 6.5);
      lookCur.set(frame[0] + 0.9, 1.05, 0);
    }
    if(G.replay.t>=G.replay.frames.length / 30)endReplay();
    return;
  }
  G.doneT+=dt;
  G.vx*=Math.max(0,1-2.5*dt);
  G.x+=G.vx*dt;
  if(!G.resultShown&&G.doneT>(G.dnf?0.9:1.3))showResult();
}

/* ================================================================
   Input
================================================================ */
function setHeld(code,v){
  if(!(code in held)||held[code]===v)return;
  held[code]=v;
  const el=$('key-'+code);
  if(el)el.classList.toggle('down',v);
  if(HOOF_KEYS.includes(code) && G.state==='run' && !G.fallPose && G.countdown<=0){
    strideCoach.recordInput(G.elapsed, hoofMask(held));
  }
}
function primaryAction(){
  if(G.state==='title'){startRun(false);return;}
  if(G.state==='done'&&G.resultShown){
    if(TOUR.on&&TOUR.leg<3){TOUR.leg++;startRun(false);}
    else if(TOUR.on)tourStart();
    else if(DUEL.on&&DUEL.turn===1){DUEL.turn=2;startRun(false);}
    else if(DUEL.on)duelStart();
    else startRun(G.practice, G.daily, G.sunset);
  }
}
// Name / code fields need Space, Enter, arrows, letter keys; skip game binds
// while focus is in a text-entry control (same idea as Wall-Flip's domTyping).
function isTextEntryTarget(el){
  if(!el||el===document.body||el===document.documentElement)return false;
  const tag=(el.tagName||'').toUpperCase();
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return true;
  if(el.isContentEditable)return true;
  return !!(el.closest&&el.closest('[contenteditable=""],[contenteditable="true"]'));
}
addEventListener('keydown',e=>{
  if(document.querySelector('[data-clubhouse-lore-modal="1"]'))return;
  if (riding() && (e.code === 'KeyB' || e.code === 'Pause')) {
    if (!e.repeat) runPause.open ? resumeRun() : pauseRun();
    return;
  }
  if (runPause.open) return;
  if (riding() && cockpit.drawerOpen) {
    if (e.code === 'Escape') cockpit.setDrawerOpen(false);
    return;
  }
  if(isTextEntryTarget(e.target)||isTextEntryTarget(document.activeElement))return;
  if((e.code==='Space'||e.code==='Enter')&&e.target.closest?.('button, summary, a'))return;
  if(e.code==='Space'){
    e.preventDefault();
    if(e.repeat)return;
    setHeld('Space', true);
    if(G.replay&&G.replay.active)endReplay();   // skip the finish replay
    else if(G.state==='done'&&G.resultShown)primaryAction();
    else if(G.state==='fallen'||G.fallPose)tryGetUp();
    else if(G.state==='run')triggerHurdleJump();
    else primaryAction();
    return;
  }
  if(e.code==='Enter'){ if(!e.repeat)primaryAction(); return; }
  if(e.code==='KeyR'){
    if(!e.repeat){
      setHeld('KeyR', true);
      if(G.state==='done'&&G.resultShown)primaryAction();
      else if(G.fallPose||G.state==='fallen')tryGetUp();
      else if(G.state==='run')startRun(G.practice, G.daily, G.sunset);
    }
    return;
  }
  if(e.code==='KeyM'){ if(!e.repeat)toggleMute(); return; }
  if(e.code==='Escape'&&e.repeat===false){
    if(!codeScreen.classList.contains('hidden')){codeScreen.classList.add('hidden');return;}
    if(!shareScreen.classList.contains('hidden')){shareScreen.classList.add('hidden');return;}
    if(!boardScreen.classList.contains('hidden')){boardScreen.classList.add('hidden');return;}
    if(G.state!=='title')toTitle();
    return;
  }
  if(!e.repeat)setHeld(e.code,true);
});
addEventListener('keyup',e=>{
  // Always release: focus can move into a text field while a leg is held.
  setHeld(e.code,false);
});
addEventListener('blur', pauseRun);
document.addEventListener('visibilitychange',()=>{ if(document.hidden)pauseRun(); });

for(const c of LEG_CFG){
  const el=$('key-'+c.key);
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    sfx.ensure();
    setHeld(c.key,true);
  });
  const release = () => setHeld(c.key,false);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(name,release);
  const activate = (event, value) => {
    if(event.code!=='Space'&&event.code!=='Enter')return;
    event.preventDefault();
    setHeld(c.key,value);
  };
  el.addEventListener('keydown',e=>activate(e,true));
  el.addEventListener('keyup',e=>activate(e,false));
  el.addEventListener('blur',()=>setHeld(c.key,false));
  el.addEventListener('contextmenu',e=>e.preventDefault());
}

window.__handleMatrixKeyDown = function(code){
  sfx.ensure();
  setHeld(code, true);
  if(code === 'KeyR'){
    if(G.state === 'done' && G.resultShown){
      primaryAction();
    } else if(G.fallPose || G.state === 'fallen'){
      tryGetUp();
    } else if(G.state === 'run'){
      startRun(G.practice, G.daily, G.sunset);
    }
  } else if(code === 'Space'){
    if(G.replay && G.replay.active) endReplay();
    else if(G.state === 'done' && G.resultShown) primaryAction();
    else if(G.state === 'fallen' || G.fallPose) tryGetUp();
    else if(G.state === 'run') triggerHurdleJump();
    else primaryAction();
  } else if(code === 'ShiftLeft' || code === 'ShiftRight'){
    if(!cockpit.aeroActive && G.state === 'run') sfx.snort(0.5);
  } else if(code === 'ArrowLeft'){
    cockpit.trimRoll = -1;
  } else if(code === 'ArrowRight'){
    cockpit.trimRoll = 1;
  }
};
window.__handleMatrixKeyUp = function(code){
  setHeld(code, false);
  if(code === 'ArrowLeft' || code === 'ArrowRight'){
    cockpit.trimRoll = 0;
  }
};

function setupMobileCockpitTouch(){
  const btnAero = $('touchAero');
  const btnJump = $('touchJump');
  const btnReset = $('touchReset');
  const btnTrimL = $('touchTrimL');
  const btnTrimR = $('touchTrimR');

  if(btnAero){
    const onAeroStart = e => { e.preventDefault(); sfx.ensure(); setHeld('ShiftLeft', true); };
    const onAeroEnd = () => setHeld('ShiftLeft', false);
    btnAero.addEventListener('pointerdown', onAeroStart);
    btnAero.addEventListener('pointerup', onAeroEnd);
    btnAero.addEventListener('pointercancel', onAeroEnd);
    btnAero.addEventListener('pointerleave', onAeroEnd);
    btnAero.addEventListener('contextmenu', e => e.preventDefault());
  }

  if(btnJump){
    btnJump.addEventListener('pointerdown', e => {
      e.preventDefault();
      sfx.ensure();
      if(G.state === 'fallen' || G.fallPose){
        tryGetUp();
      } else {
        triggerHurdleJump();
      }
    });
    btnJump.addEventListener('contextmenu', e => e.preventDefault());
  }

  if(btnReset){
    btnReset.addEventListener('pointerdown', e => {
      e.preventDefault();
      sfx.ensure();
      setHeld('KeyR', true);
      if(G.fallPose || G.state === 'fallen'){
        tryGetUp();
      } else if(G.state === 'run'){
        startRun(G.practice, G.daily, G.sunset);
      }
    });
    btnReset.addEventListener('pointerup', () => setHeld('KeyR', false));
    btnReset.addEventListener('pointercancel', () => setHeld('KeyR', false));
    btnReset.addEventListener('pointerleave', () => setHeld('KeyR', false));
    btnReset.addEventListener('contextmenu', e => e.preventDefault());
  }

  if(btnTrimL){
    const onTrimLStart = e => { e.preventDefault(); sfx.ensure(); cockpit.trimRoll = -1; };
    const onTrimLEnd = () => { cockpit.trimRoll = 0; };
    btnTrimL.addEventListener('pointerdown', onTrimLStart);
    btnTrimL.addEventListener('pointerup', onTrimLEnd);
    btnTrimL.addEventListener('pointercancel', onTrimLEnd);
    btnTrimL.addEventListener('pointerleave', onTrimLEnd);
    btnTrimL.addEventListener('contextmenu', e => e.preventDefault());
  }

  if(btnTrimR){
    const onTrimRStart = e => { e.preventDefault(); sfx.ensure(); cockpit.trimRoll = 1; };
    const onTrimREnd = () => { cockpit.trimRoll = 0; };
    btnTrimR.addEventListener('pointerdown', onTrimRStart);
    btnTrimR.addEventListener('pointerup', onTrimREnd);
    btnTrimR.addEventListener('pointercancel', onTrimREnd);
    btnTrimR.addEventListener('pointerleave', onTrimREnd);
    btnTrimR.addEventListener('contextmenu', e => e.preventDefault());
  }
}

function setupDockActions(){
  if(actAeroBtn){
    const startAero = e => {
      e.preventDefault();
      sfx.ensure();
      if(!cockpit.aeroActive && G.state === 'run') sfx.snort(0.45);
      setHeld('ShiftLeft', true);
    };
    const endAero = () => setHeld('ShiftLeft', false);
    actAeroBtn.addEventListener('pointerdown', startAero);
    actAeroBtn.addEventListener('pointerup', endAero);
    actAeroBtn.addEventListener('pointercancel', endAero);
    actAeroBtn.addEventListener('pointerleave', endAero);
    actAeroBtn.addEventListener('contextmenu', e => e.preventDefault());
  }
  if(actJumpBtn){
    actJumpBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      sfx.ensure();
      if(G.state === 'fallen' || G.fallPose) tryGetUp();
      else triggerHurdleJump();
    });
    actJumpBtn.addEventListener('contextmenu', e => e.preventDefault());
  }
  if(actResetBtn){
    actResetBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      sfx.ensure();
      setHeld('KeyR', true);
      if(G.fallPose || G.state === 'fallen') tryGetUp();
      else if(G.state === 'run') startRun(G.practice, G.daily, G.sunset);
    });
    const endR = () => setHeld('KeyR', false);
    actResetBtn.addEventListener('pointerup', endR);
    actResetBtn.addEventListener('pointercancel', endR);
    actResetBtn.addEventListener('pointerleave', endR);
    actResetBtn.addEventListener('contextmenu', e => e.preventDefault());
  }
  if(actTrimLBtn){
    const onL = e => { e.preventDefault(); sfx.ensure(); cockpit.trimRoll = -1; };
    const offL = () => { cockpit.trimRoll = 0; };
    actTrimLBtn.addEventListener('pointerdown', onL);
    actTrimLBtn.addEventListener('pointerup', offL);
    actTrimLBtn.addEventListener('pointercancel', offL);
    actTrimLBtn.addEventListener('pointerleave', offL);
    actTrimLBtn.addEventListener('contextmenu', e => e.preventDefault());
  }
  if(actTrimRBtn){
    const onR = e => { e.preventDefault(); sfx.ensure(); cockpit.trimRoll = 1; };
    const offR = () => { cockpit.trimRoll = 0; };
    actTrimRBtn.addEventListener('pointerdown', onR);
    actTrimRBtn.addEventListener('pointerup', offR);
    actTrimRBtn.addEventListener('pointercancel', offR);
    actTrimRBtn.addEventListener('pointerleave', offR);
    actTrimRBtn.addEventListener('contextmenu', e => e.preventDefault());
  }
}

$('cupStart').addEventListener('click', () => {
  $('cupStart').blur();
  startRun(false, false, true);
});
$('cupSilks').addEventListener('click', () => {
  cup.toggle();
  horseParts.setGoldSilks(cup.wearingGold);
});
startBtn.addEventListener('click',()=>{startBtn.blur();startRun(false);});
practiceBtn.addEventListener('click',()=>{practiceBtn.blur();startRun(true);});
retryBtn.addEventListener('click',()=>{
  retryBtn.blur();
  primaryAction();
});

$('btnToTitle')?.addEventListener('click', () => { toTitle(); });
$('resultToTitleBtn')?.addEventListener('click', () => { toTitle(); });

// AI opponent level chips + duel entry on the title card
let aiSel='';
function refreshAiChips(){
  document.querySelectorAll('#aiRow .modeChip').forEach(b=>{
    const selected = b.dataset.ai===aiSel;
    b.classList.toggle('sel', selected);
    b.setAttribute('aria-pressed', String(selected));
  });
}
document.querySelectorAll('#aiRow .modeChip').forEach(b=>{
  b.addEventListener('click',()=>{b.blur();sfx.ensure();aiSel=b.dataset.ai;refreshAiChips();});
});
refreshAiChips();

// Physics tier chips: arcade (default, forgiving BAL2=30) vs classic (purist BAL2=6)
let currentTier = localStorage.getItem('cc_physics_tier') || 'arcade';
if (!PHYSICS_TIERS[currentTier]) currentTier = 'arcade';
setPhysicsTier(currentTier);
function refreshTierChips(){
  document.querySelectorAll('#tierRow .modeChip').forEach(b=>{
    const selected = b.dataset.tier === currentTier;
    b.classList.toggle('sel', selected);
    b.setAttribute('aria-pressed', String(selected));
  });
}
document.querySelectorAll('#tierRow .modeChip').forEach(b=>{
  b.addEventListener('click',()=>{
    b.blur();
    sfx.ensure();
    currentTier = b.dataset.tier;
    setPhysicsTier(currentTier);
    localStorage.setItem('cc_physics_tier', currentTier);
    refreshTierChips();
    cup.refresh();
    toast(tr('tier_' + currentTier));
  });
});
refreshTierChips();
dailyInfoEl.textContent='📅 '+todayStr()+'　'+dailyLabels(dailyInfo());
dailyBtn.addEventListener('click',()=>{dailyBtn.blur();startRun(false,true);});
duelBtn.addEventListener('click',()=>{duelBtn.blur();duelStart();});
tourBtn.addEventListener('click',()=>{tourBtn.blur();tourStart();});
lbBot.addEventListener('click',()=>{if(G.replay&&G.replay.active)endReplay();});

// performance mode: auto / high / battery
function refreshPerfBtn(){
  perfBtn.style.opacity=PERF.mode==='lo'?'0.45':(PERF.mode==='hi'?'1':'0.8');
}
perfBtn.addEventListener('click',()=>{
  perfBtn.blur();
  PERF.mode=PERF.mode==='auto'?'hi':PERF.mode==='hi'?'lo':'auto';
  store.set('cc_perf',PERF.mode);
  if(PERF.mode==='hi')applyPerfLevel(0);
  else if(PERF.mode==='lo')applyPerfLevel(2);
  else applyPerfLevel(autoLevel());
  refreshPerfBtn();
  toast(tr(PERF.mode==='auto'?'perf_auto':PERF.mode==='hi'?'perf_hi':'perf_lo'));
});
refreshPerfBtn();

// battle code: import / clear rival ghost
codeImportBtn.addEventListener('click',()=>{
  codeImportBtn.blur();
  const rival=store.get('cc_rival',null);
  codeHint.textContent=rival?tr('code_loaded')+'：'+(rival.t/10).toFixed(1)+'s':'';
  codeArea.value='';
  codeScreen.classList.remove('hidden');
});
codeCloseBtn.addEventListener('click',()=>{codeCloseBtn.blur();codeScreen.classList.add('hidden');});
codeLoadBtn.addEventListener('click',async()=>{
  try{
    await loadRivalCode(codeArea.value);
    codeHint.textContent=tr('code_loaded')+'：'+((JSON.parse(localStorage.getItem('cc_rival')).t)/10).toFixed(1)+'s';
    setTimeout(()=>codeScreen.classList.add('hidden'),900);
  }catch(e){
    toast(tr('code_invalid'));
  }
});
codeClearBtn.addEventListener('click',()=>{
  store.set('cc_rival',null);
  G.ghostData=store.get('cc_ghost',null);
  codeHint.textContent='';
  toast(tr('code_clear')+' ✓');
});
codeCopyBtn.addEventListener('click',async()=>{
  try{
    await navigator.clipboard.writeText(codeInput.value);
    toast(tr('copied'));
  }catch(e){
    codeInput.select();
    if(document.execCommand)document.execCommand('copy');
    toast(tr('copied'));
  }
});
codeInput.addEventListener('click',()=>codeInput.select());

function openClipClopLore(){
  releaseControls();
  openOriginLoreModal({ dossier: CLIP_CLOP_LORE });
}
loreBtn?.addEventListener('click',()=>{loreBtn.blur();openClipClopLore();});
titleLoreBtn?.addEventListener('click',()=>{titleLoreBtn.blur();openClipClopLore();});

boardBtn.addEventListener("click",()=>{boardBtn.blur();renderBoard();boardScreen.classList.remove("hidden");refreshWorld(false);});
boardClose.addEventListener('click',()=>{boardClose.blur();boardScreen.classList.add('hidden');});

ghostBtn.addEventListener('click',()=>{
  ghostBtn.blur();
  G.ghostOn=!G.ghostOn;
  ghostBtn.style.opacity=G.ghostOn?'1':'0.4';
});
ghostBtn.style.opacity=G.ghostOn?'1':'0.4';

saveScoreBtn.addEventListener('click',()=>{
  if(G.sunset)return;
  const name=(nameInput.value.trim()||'馬主').slice(0,10);
  store.set('cc_name',name);
  const board=store.get('cc_board',[]);
  board.push({n:name,t:Math.round(G.finishTime*10)/10,r:rankIndex(),f:G.falls});
  board.sort((a,b)=>a.t-b.t);
  store.set('cc_board',board.slice(0,10));
  nameRow.classList.add('hidden');
  toast(tr('save_score')+' ✓');
});

/* ================================================================
   Share: mode-aware battle card (live scene + stats) and panel
================================================================ */
function shareUrl(){
  return location.origin+location.pathname;
}
function duelWinnerKey(){
  return DUEL.t1<DUEL.t2?'duel_p1win':(DUEL.t2<DUEL.t1?'duel_p2win':'duel_draw');
}
function aiOutcomeKey(){
  if(G.dnf)return AI.finishTime!=null?'opp_lose':'opp_dnf';
  if(AI.finishTime==null)return 'opp_win';
  return G.finishTime<=AI.finishTime?'opp_win':'opp_lose';
}
function shareText(){
  const rank=I18N[lang].ranks[rankIndex()];
  const zh=lang==='zh';
  let mode;
  if(TOUR.on){
    mode=zh?'錦標賽 '+TOUR.marks+' · '+tr('pts')+' '+TOUR.pts+'/9'
          :'Championship '+TOUR.marks+' · '+TOUR.pts+'/9 pts';
  }else if(DUEL.on){
    mode=zh?`1P ${DUEL.t1.toFixed(1)}s vs 2P ${DUEL.t2.toFixed(1)}s（${tr(duelWinnerKey())}）`
          :`1P ${DUEL.t1.toFixed(1)}s vs 2P ${DUEL.t2.toFixed(1)}s (${tr(duelWinnerKey())})`;
  }else if(AI.level){
    const at=AI.finishTime!=null?AI.finishTime.toFixed(1)+'s':'DNF';
    mode=zh?`vs ${tr('ai_'+AI.level)}（${at}）${tr(aiOutcomeKey())}`
          :`vs ${tr('ai_'+AI.level)} (${at}) — ${tr(aiOutcomeKey())}`;
  }else if(G.sunset){
    mode=cup.summary;
  }else if(G.practice){
    mode=zh?'練習模式':'practice';
  }else{
    mode=zh?`獨跑 · ${rank}`:`solo · ${rank}`;
  }
  const courseTag = (courseState && courseState.enabled && !G.sunset && !G.practice)
    ? `｜${tr(courseState.course.nameKey)}`
    : '';
  const main=zh
    ? `達達馬蹄 Clip-Clop｜${G.dnf&&!DUEL.on?'時間到':G.finishTime.toFixed(1)+'s'} · 跌倒 ${G.falls} 次`
    : `Clip-Clop｜${G.dnf&&!DUEL.on?'time up':G.finishTime.toFixed(1)+'s'} · ${G.falls} falls`;
  return `${main}${courseTag}｜${mode} 🐎\n${shareUrl()}`;
}

async function makeShareCard(){
  const W=1200,H=630;
  const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const c=cv.getContext('2d');
  // background: the live scene, cover-cropped
  postfx.render(scene,camera,{dt:0,speedFocus:0,aeroSheen:0});
  const src=renderer.domElement;
  const sc=Math.max(W/src.width,H/src.height);
  c.drawImage(src,(W-src.width*sc)/2,(H-src.height*sc)/2,src.width*sc,src.height*sc);
  let gr=c.createLinearGradient(0,0,0,H);
  gr.addColorStop(0,'rgba(18,12,6,.78)');
  gr.addColorStop(.42,'rgba(18,12,6,.18)');
  gr.addColorStop(1,'rgba(18,12,6,.82)');
  c.fillStyle=gr; c.fillRect(0,0,W,H);
  try{
    await Promise.all([
      document.fonts.load('900 60px "Noto Sans TC"'),
      document.fonts.load('800 60px "Baloo 2"'),
    ]);
  }catch(e){}
  c.strokeStyle='#f5a524'; c.lineWidth=8;
  c.strokeRect(22,22,W-44,H-44);
  c.textBaseline='top';
  // header
  c.fillStyle='#fff6e8';
  c.font='900 44px "Noto Sans TC","Baloo 2"';
  c.fillText(lang==='zh'?'達達馬蹄':'Clip-Clop',64,58);
  c.font='800 26px "Baloo 2","Noto Sans TC"';
  c.fillStyle='#f5a524';
  c.fillText('CLIP-CLOP HORSE · 50 m / 90 s',66,114);
  // rank badge (top-right)
  c.font='96px serif';
  c.textAlign='right';
  c.fillText(RANK_ICONS[rankIndex()],W-70,52);
  c.textAlign='left';
  // big time
  c.fillStyle='#f5d90a';
  c.font='900 170px "Baloo 2","Noto Sans TC"';
  c.fillText(G.dnf&&!DUEL.on?'DNF':G.finishTime.toFixed(1),64,208);
  c.font='800 54px "Baloo 2"';
  c.fillStyle='#fff6e8';
  const tw=c.measureText(G.dnf&&!DUEL.on?'DNF':G.finishTime.toFixed(1)).width+64+30;
  c.fillText('s',tw,322);
  // mode line
  c.font='900 40px "Noto Sans TC","Baloo 2"';
  c.fillStyle='#fff';
  let mode;
  if(TOUR.on){
    mode='Championship '+TOUR.marks+' · '+TOUR.pts+'/9';
  }else if(DUEL.on){
    mode=`1P ${DUEL.t1.toFixed(1)}s vs 2P ${DUEL.t2.toFixed(1)}s — ${tr(duelWinnerKey())}`;
  }else if(AI.level){
    const at=AI.finishTime!=null?AI.finishTime.toFixed(1)+'s':'DNF';
    mode=`vs ${tr('ai_'+AI.level)} ${at}s · ${tr(aiOutcomeKey())}`;
  }else if(G.sunset){
    mode=cup.summary;
  }else if(G.practice){
    mode=tr('practice');
  }else{
    mode=I18N[lang].ranks[rankIndex()];
  }
  c.fillText(mode,64,412);
  // stats + url
  c.font='800 30px "Noto Sans TC","Baloo 2"';
  c.fillStyle='#e8dcc8';
  c.fillText(`${tr('st_falls').replace(/[（）(].*$/,'')} ${G.falls}　·　${tr('st_steps').replace(/[（）(].*$/,'')} ${G.steps}　·　${tr('st_speed')} ${(G.topSpeed*3.6).toFixed(1)} km/h`,64,480);
  c.fillStyle='#f5a524';
  c.font='700 26px "Baloo 2","Noto Sans TC"';
  c.fillText(shareUrl().replace(/^https?:\/\//,''),64,546);
  return cv.toDataURL('image/png');
}

let shareCardUrl='';
shareBtn.addEventListener('click',async()=>{
  shareCardUrl=await makeShareCard();
  shareImg.src=shareCardUrl;
  const txt=shareText();
  shareX.href='https://twitter.com/intent/tweet?text='+encodeURIComponent(txt);
  shareLine.href='https://social-plugins.line.me/lineit/share?url='+encodeURIComponent(shareUrl())+'&text='+encodeURIComponent(txt.split('\n')[0]);
  shareScreen.classList.remove('hidden');
});
shareClose.addEventListener('click',()=>{shareClose.blur();shareScreen.classList.add('hidden');});
shareCopy.addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(shareText());toast(tr('copied'));}catch(e){}
});
shareDl.addEventListener('click',()=>{
  const a=document.createElement('a');
  a.href=shareCardUrl;
  a.download='clip-clop-'+(DUEL.on?'duel':G.dnf?'dnf':G.finishTime.toFixed(1)+'s')+'.png';
  a.click();
});
shareNative.addEventListener('click',async()=>{
  const text=shareText();
  try{
    const blob=await (await fetch(shareCardUrl)).blob();
    const file=new File([blob],'clip-clop.png',{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      await navigator.share({text,files:[file]});
      return;
    }
    if(navigator.share){await navigator.share({text});return;}
  }catch(e){}
  try{await navigator.clipboard.writeText(text);toast(tr('copied'));}catch(_){}
});

function updateMuteBtnUI(){
  if(!muteBtn) return;
  const icons = ['🔇', '🔈', '🔉', '🔊'];
  const icon = icons[sfx.volumeLevel] ?? '🔉';
  muteBtn.textContent = icon;
  const keys = ['vol_mute', 'vol_soft', 'vol_comfort', 'vol_high'];
  const desc = tr(keys[sfx.volumeLevel] || 'vol_comfort');
  muteBtn.title = desc;
  muteBtn.setAttribute('aria-label', desc);
}

function toggleMute(){
  sfx.ensure();
  if(sfx.volumeLevel > 0){
    sfx.prevVolumeLevel = sfx.volumeLevel;
    sfx.setVolume(0);
  }else{
    sfx.setVolume(sfx.prevVolumeLevel || 2);
  }
  updateMuteBtnUI();
  const keys = ['vol_mute', 'vol_soft', 'vol_comfort', 'vol_high'];
  toast(tr(keys[sfx.volumeLevel]));
}

muteBtn.addEventListener('click', () => {
  muteBtn.blur();
  sfx.ensure();
  const lvl = sfx.cycleVolume();
  updateMuteBtnUI();
  const keys = ['vol_mute', 'vol_soft', 'vol_comfort', 'vol_high'];
  toast(tr(keys[lvl]));
});
updateMuteBtnUI();

function selectCourse(courseId) {
  const course = getCourse(courseId);
  selectedCourse = course.id;
  G.course = selectedCourse;
  try { localStorage.setItem('cc_course', selectedCourse); } catch (_) {}
  if (G.state === 'title') {
    applyWeather(getCourseWeather(selectedCourse));
  }
  refreshCourseSelector();
}

refreshCourseSelector = setupCourseSelector({
  tr,
  getCourseId: () => selectedCourse,
  onSelect: id => {
    sfx.ensure();
    selectCourse(id);
  },
});

refreshPaddock = setupPaddock({
  tr,
  isActive: () => G.state === 'title' && !titleScreen.classList.contains('hidden')
    && boardScreen.classList.contains('hidden') && codeScreen.classList.contains('hidden'),
});
const steedRow = $('steedRow');
if (steedRow) {
  steedRow.querySelectorAll('[data-steed]').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.blur();
      sfx.ensure();
      selectSteed(btn.dataset.steed);
    });
  });
}
langBtn.addEventListener('click',()=>{langBtn.blur();lang=lang==='zh'?'en':'zh';localStorage.setItem('cc_lang',lang);applyI18n();
  dailyInfoEl.textContent='📅 '+todayStr()+'　'+dailyLabels(dailyInfo());
});
applyI18n();

/* ================================================================
   Visual sync & camera
================================================================ */
function applyWeather(w){
  world.applyWeather(w);
  postfx.setWeather(w === 'fen' ? 'rain' : w);
}

let activeGhostX = null;

function syncVisuals(dt){
  const celebrate = G.state === 'done' && !G.dnf && !G.replay;
  const isTitleDemo = G.state === 'title';

  // Finish replay: the player's horse is posed from the recorded stream
  let repF = null;
  if(G.replay && G.replay.active){
    const frames = G.replay.frames;
    repF = frames[Math.min(frames.length - 1, Math.floor(G.replay.t * 30))];
  }

  // Hero horse pose: live attract demo on title, replay stream, fall tumble, or active sim
  let focusX = G.x;
  let heroSpeed = G.vx;
  let heroVy = G.vy;
  let heroFallen = !!G.fallPose;

  if(isTitleDemo){
    const ds = DEMO.S;
    focusX = ds.x;
    heroSpeed = ds.vx;
    heroVy = ds.vy;
    heroFallen = !!ds.fallPose;
    horseRoot.position.set(ds.x, ds.y - CFG.bodyY, ds.z || 0);
    tilt.rotation.set(ds.roll, ds.yaw || 0, ds.pitch);
    for(let i = 0; i < 4; i++){
      const dl = DEMO.L[i];
      applyLegVisual(legs[i], dl.th, dl.lift);
      legs[i].band.material.emissive.setHex(0x000000);
      legs[i].band.material.emissiveIntensity = 0;
    }
  } else {
    const p = repF ? null : G.fallPose;
    let by = G.y, bro = G.roll, byaw = G.yaw || 0, bp = G.pitch, bz = G.z || 0;
    if(repF){
      by = repF[1]; bro = repF[2]; bp = repF[3]; byaw = repF[4]; bz = repF[5];
      focusX = repF[0];
      horseRoot.position.set(repF[0], by - CFG.bodyY, bz);
    } else if(p && p.rise > 0){
      const s = p.rise * p.rise * (3 - 2 * p.rise), f = p.from, L = (a, b) => a + (b - a) * s;
      by = L(f.y, CFG.bodyY); bro = L(f.roll, 0); byaw = L(f.yaw, 0); bp = L(f.pitch, 0); bz = L(f.z, 0);
      horseRoot.position.set(G.x, by - CFG.bodyY, bz);
    } else if(p){
      by = p.y; bro = p.roll; byaw = p.yaw; bp = p.pitch; bz = p.z;
      horseRoot.position.set(G.x, by - CFG.bodyY, bz);
    } else {
      horseRoot.position.set(G.x, by - CFG.bodyY, bz);
    }
    tilt.rotation.set(bro, byaw, bp);
    if(celebrate) horseRoot.position.y += Math.abs(Math.sin(animT * 7)) * 0.12;

    for(let i = 0; i < 4; i++){
      const leg = legs[i];
      const src = repF ? { th: repF[6 + i], lift: repF[10 + i] } : (p ? p.legs[i] : leg);
      applyLegVisual(leg, src.th, src.lift);
      const pressed = !!held[leg.cfg.key] && G.state !== 'done';
      leg.band.material.emissive.setHex(pressed ? leg.cfg.color : 0x000000);
      leg.band.material.emissiveIntensity = pressed ? 0.55 : 0;
    }
  }

  // Sculpted jockey posture, flowing mane & twitching ears
  if(horseParts && horseParts.animate){
    horseParts.animate(dt, {
      time: animT,
      speed: heroSpeed,
      vy: heroVy,
      aero: !isTitleDemo && !!cockpit.aeroActive,
      celebrating: celebrate,
      fallen: heroFallen,
    });
  }

  // AI opponent horse (far lane), same pose & rider rules
  if(aiRoot.visible && AI.S && aiParts){
    const ap = AI.S.fallPose;
    let aby = AI.S.y, abro = AI.S.roll, abyaw = AI.S.yaw, abp = AI.S.pitch, abz = AI.S.z;
    if(ap && ap.rise > 0){
      const s = ap.rise * ap.rise * (3 - 2 * ap.rise), f = ap.from, L = (a, b) => a + (b - a) * s;
      aby = L(f.y, CFG.bodyY); abro = L(f.roll, 0); abyaw = L(f.yaw, 0); abp = L(f.pitch, 0); abz = L(f.z, 0);
    } else if(ap){
      aby = ap.y; abro = ap.roll; abyaw = ap.yaw; abp = ap.pitch; abz = ap.z;
    }
    aiRoot.position.set(AI.S.x, aby - CFG.bodyY, abz + AI_LANES[AI.level]);
    aiTilt.rotation.set(abro, abyaw, abp);
    for(let i = 0; i < 4; i++){
      const src = ap ? ap.legs[i] : AI.L[i];
      applyLegVisual(aiParts.legs[i], src.th, src.lift);
    }
    if(aiParts.animate){
      aiParts.animate(dt, {
        time: animT + 1.1,
        speed: AI.S.vx,
        vy: AI.S.vy,
        aero: false,
        celebrating: AI.finishTime != null,
        fallen: !!ap,
      });
    }
  }

  // Neck bob
  const speedT = THREE.MathUtils.clamp(heroSpeed * 0.12, 0, 0.4);
  if(neckRef) neckRef.rotation.z = -0.68 + Math.sin(animT * (2.2 + heroSpeed * 1.1)) * 0.045 - speedT;

  // Segmented tail reacts to speed and vertical motion
  {
    const lift = -THREE.MathUtils.clamp(heroSpeed / 5, 0, 1) * 0.5;
    const sway = Math.sin(animT * (2.4 + heroSpeed * 1.25));
    for(let i = 0; i < tailSegs.length; i++){
      const rest = i === 0 ? -0.52 : 0;
      const amp = (i / tailSegs.length) * 0.35 + 0.05;
      tailSegs[i].rotation.x = sway * amp * (1 + heroSpeed * 0.3) + heroVy * -0.06 * (i + 1) * 0.25;
      tailSegs[i].rotation.z = rest + lift * (0.4 + i * 0.2);
    }
  }

  // Ghost replay (hidden while an AI races)
  const gOn = G.ghostOn && !AI.level && G.ghostData && G.state !== 'title' && ghostParts;
  ghostRoot.visible = !!gOn;
  activeGhostX = null;
  if(gOn){
    const frames = G.ghostData.pose;
    const fi = Math.min(frames.length - 1, Math.floor(G.elapsed * 30));
    const f = frames[fi];
    if(f){
      activeGhostX = f[0];
      ghostRoot.position.set(f[0], f[1] - CFG.bodyY, f[5]);
      ghostTilt.rotation.set(f[2], f[4], f[3]);
      for(let i = 0; i < 4; i++) applyLegVisual(ghostParts.legs[i], f[6 + i], f[10 + i]);
    }
  }

  // World diorama animation (sky, sun follow, starting gate, finish tape, crowd, pennants, rain, particles)
  world.update(dt, { time: animT, focusX });
  updateSpeedLines(dt);

  const surgeFov = (G.state === 'run' && !G.fallPose && courseState) ? Math.min(7.0, courseState.fovPunch || 0) : 0;
  const targetFov = isTitleDemo
    ? 50
    : 53 + THREE.MathUtils.clamp(((G.state === 'run' && !G.fallPose ? G.vx : 0) - 1.0) * 4.2, 0, 8.5) + surgeFov;
  camera.fov += (targetFov - camera.fov) * Math.min(1, 4 * dt);
  camera.updateProjectionMatrix();

  const hFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  const fitW = camera.aspect < 0.8 ? 1.85 : 2.25;
  const dT = THREE.MathUtils.clamp(fitW / Math.tan(hFov / 2), 7.2, 13.5);
  camS.dist += (dT - camS.dist) * (1 - Math.exp(-6 * dt));

  const targetLead = focusX + 0.5 + Math.min(1.4, Math.max(0, heroSpeed * 0.18));
  camS.x += (targetLead - camS.x) * (1 - Math.exp(-9 * dt));

  let px, py, pz, lx, ly, lz;
  if(G.state === 'run' && G.countdown > 0){
    const t = 1 - G.countdown / 3.0;
    const e = t * t * (3 - 2 * t);
    const a = (1 - e) * 2.4;
    px = G.x + Math.sin(a) * 5.6; py = 1.2 + 1.3 * e; pz = Math.cos(a) * 5.6;
    lx = G.x + 0.5; ly = 1.15; lz = 0;
  } else if(G.replay && G.replay.active && repF){
    px = repF[0] - 2.4; py = 1.18; pz = 6.5;
    lx = repF[0] + 0.9; ly = 1.05; lz = 0;
  } else if(isTitleDemo){
    // Scenic sunlit 3/4 panorama: aim slightly low so the galloping horse, jockey,
    // white rails & terracotta-striped grandstands ride right across the open upper vista!
    const drift = Math.sin(animT * 0.22) * 0.9;
    px = focusX + 2.2 + drift; py = 2.15; pz = 8.4;
    lx = focusX + 0.5; ly = -0.35; lz = -0.8;
  } else if(celebrate){
    const a = animT * 0.3;
    px = G.x + Math.sin(a) * 6.5; py = 2.4; pz = Math.cos(a) * 6.5;
    lx = G.x; ly = 1.25; lz = 0;
  } else {
    // Open scenic chase framing: horse framed cleanly with grandstands & hills in background
    px = camS.x + camS.dist * 0.12; py = 1.65 + camS.dist * 0.095; pz = camS.dist;
    lx = camS.x + 0.2; ly = 1.12; lz = -0.35;
  }
  if(camShake > 0){
    camShake = Math.max(0, camShake - dt * 1.4);
    px += (Math.random() - 0.5) * camShake * 0.45;
    py += (Math.random() - 0.5) * camShake * 0.45;
  }
  const kl = 1 - Math.exp(-9 * dt);
  camera.position.lerp(new THREE.Vector3(px, py, pz), kl);
  lookCur.lerp(new THREE.Vector3(lx, ly, lz), kl);
  camera.lookAt(lookCur);
}

/* ================================================================
   HUD & main loop
================================================================ */
function updateHud(){
  drawStrideCoach(strideCoach, G, held);
  drawFallReview(strideCoach.fallReview, G);
  syncGuideControls();
  hudTime.textContent = G.elapsed.toFixed(1);
  hudDist.textContent = Math.max(0, CFG.finishX - G.x).toFixed(1) + ' m';
  hudFalls.textContent = G.falls;
  hudEl.classList.toggle('warn', !G.practice && G.timeLeft < 10 && G.state !== 'title');

  // Speedometer in km/h (1 m/s = 3.6 km/h)
  const speedKmh = Math.max(0, (G.fallPose ? 0 : G.vx) * 3.6);
  if(hudSpeed) hudSpeed.textContent = speedKmh.toFixed(1);

  // Dynamic gait badge
  if(gaitBadge){
    gaitBadge.className = 'gait-badge';
    if(speedKmh >= 9.2){
      gaitBadge.textContent = tr('gait_fever');
      gaitBadge.classList.add('fever');
    } else if(speedKmh >= 6.0){
      gaitBadge.textContent = tr('gait_gallop');
      gaitBadge.classList.add('gallop');
    } else if(speedKmh >= 2.5){
      gaitBadge.textContent = tr('gait_trot');
      gaitBadge.classList.add('trot');
    } else {
      gaitBadge.textContent = tr('gait_walk');
      gaitBadge.classList.add('walk');
    }
  }

  // Broadcast Stride Rhythm Meter & Hurdle Streak Counter
  if(rhythmPill && rhythmMeterFill && rhythmStreakVal){
    const streak = G.fallPose ? 0 : (strideCoach.streak || 0);
    const rpmFrac = THREE.MathUtils.clamp((cockpit.cadenceRpm || 0) / 180, 0, 1);
    const streakFrac = THREE.MathUtils.clamp(streak / 8, 0, 1);
    const fillPct = Math.round(Math.max(streakFrac, rpmFrac * 0.75) * 100);
    rhythmMeterFill.style.width = `${fillPct}%`;
    const streakTxt = `x${streak}`;
    if(rhythmStreakVal.textContent !== streakTxt) rhythmStreakVal.textContent = streakTxt;
    rhythmPill.classList.toggle('in-groove', streak >= 3);
  }
  if(hurdleStreakPill && hudHurdleStreak){
    const hStreak = G.hurdleStreak || 0;
    const hTxt = hStreak >= 2 ? `x${hStreak} ★` : hStreak === 1 ? 'x1' : '0';
    if(hudHurdleStreak.textContent !== hTxt) hudHurdleStreak.textContent = hTxt;
    hurdleStreakPill.classList.toggle('hot', hStreak >= 1);
  }

  // Sleek 50m Race Progress Strip
  if(raceProgressEl && G.state !== 'title'){
    const pPct = THREE.MathUtils.clamp((G.x / CFG.finishX) * 100, 0, 100);
    if(progFillEl) progFillEl.style.width = `${pPct.toFixed(1)}%`;
    if(progPlayerEl) progPlayerEl.style.left = `${pPct.toFixed(1)}%`;

    if(progRivalEl){
      const showAi = !!(AI.level && AI.S);
      progRivalEl.classList.toggle('hidden', !showAi);
      if(showAi){
        const rPct = THREE.MathUtils.clamp((AI.S.x / CFG.finishX) * 100, 0, 100);
        progRivalEl.style.left = `${rPct.toFixed(1)}%`;
      }
    }
    if(progGhostEl){
      const showG = activeGhostX != null && !AI.level;
      progGhostEl.classList.toggle('hidden', !showG);
      if(showG){
        const gPct = THREE.MathUtils.clamp((activeGhostX / CFG.finishX) * 100, 0, 100);
        progGhostEl.style.left = `${gPct.toFixed(1)}%`;
      }
    }
    if(steeplechase && steeplechase.hurdles){
      for(let i = 0; i < progHurdleEls.length; i++){
        const el = progHurdleEls[i];
        const h = steeplechase.hurdles[i];
        if(!el || !h) continue;
        el.classList.toggle('cleared', !!h.cleared);
        el.classList.toggle('hit', !!h.hit);
      }
    }
    if(progFeaturesEl && courseState && courseState.enabled){
      for(const w of courseState.waterJumps){
        const el = progFeaturesEl.querySelector(`[data-water-id="${w.id}"]`);
        if(el){
          el.classList.toggle('cleared', !!w.cleared);
          el.classList.toggle('splashed', !!w.splashed);
        }
      }
      for(const a of courseState.speedArches){
        const el = progFeaturesEl.querySelector(`[data-arch-id="${a.id}"]`);
        if(el) el.classList.toggle('hit', !!a.triggered);
      }
    }
  }

  if (G.sunset && riding()) cup.cue(steeplechase.getNextHurdle(G.x), G.x);
  // Unified Bottom Dock Action States (Aero stamina, Hurdle/Water jump window, Pulsing Fall Get-Up)
  if(actAeroBtn){
    actAeroBtn.classList.toggle('is-active', !!cockpit.aeroActive);
    if(actAeroFill) actAeroFill.style.width = `${Math.round(cockpit.stamina)}%`;
  }
  if(actJumpBtn && steeplechase){
    const app = steeplechase.getApproachInfo(G.x);
    const wApp = getWaterApproachInfo(courseState, G.x);
    const readyJump = G.state === 'run' && !G.fallPose && G.countdown <= 0 && !!(
      (app && (app.inPerfectZone || app.inGreatZone)) ||
      (wApp && (wApp.inPerfectZone || wApp.inGreatZone))
    );
    actJumpBtn.classList.toggle('is-ready', readyJump);
  }
  if(actResetBtn){
    const isFallen = !!(G.fallPose || G.state === 'fallen');
    actResetBtn.classList.toggle('fall-alert', isFallen);
    if(actResetLabel){
      const lbl = tr(isFallen ? 'mob_btn_getup' : 'mob_btn_reset');
      if(actResetLabel.textContent !== lbl) actResetLabel.textContent = lbl;
    }
  }

  // Balance meter & live status badges (only shown cleanly when running)
  const inGame = G.state === 'run' && G.countdown <= 0 && !G.fallPose;
  if(balanceMeter && gyroBubble){
    balanceMeter.classList.toggle('hidden', !inGame);
    if(inGame){
      const rollFrac = THREE.MathUtils.clamp(G.roll / 0.6, -1, 1);
      const pitchFrac = THREE.MathUtils.clamp(G.pitch / 0.62, -1, 1);
      gyroBubble.style.transform = `translateX(${rollFrac * 32}px) translateY(${pitchFrac * 3}px)`;

      const absRoll = Math.abs(G.roll);
      const absPitch = Math.abs(G.pitch);
      gyroBubble.classList.remove('warn', 'danger');
      if(absRoll >= 0.35 || absPitch >= 0.38){
        gyroBubble.classList.add('danger');
      } else if(absRoll >= 0.22 || absPitch >= 0.25){
        gyroBubble.classList.add('warn');
      }
    }
  }
  if(draftBadgeEl){
    draftBadgeEl.classList.toggle('hidden', !(inGame && courseState && courseState.drafting));
  }
  if(surgeBadgeEl){
    const showSurge = !!(inGame && courseState && courseState.surgeTimer > 0);
    surgeBadgeEl.classList.toggle('hidden', !showSurge);
    if(showSurge){
      const sk = courseState.surgeKind;
      const lblKey = sk === 'arch' ? 'surge_arch' : sk === 'carrot' ? 'surge_carrot' : sk === 'water' ? 'surge_water' : 'surge_badge';
      const txt = tr(lblKey);
      if(surgeBadgeEl.textContent !== txt) surgeBadgeEl.textContent = txt;
    }
  }
  if(hazardBadgeEl){
    const inW = !!(inGame && courseState && courseState.inWater);
    const inM = !!(inGame && courseState && courseState.inMud);
    hazardBadgeEl.classList.toggle('hidden', !(inW || inM));
    if(inW){
      hazardBadgeEl.className = 'status-chip water';
      const txt = tr('water_status');
      if(hazardBadgeEl.textContent !== txt) hazardBadgeEl.textContent = txt;
    } else if(inM){
      hazardBadgeEl.className = 'status-chip mud';
      const txt = tr('mud_status');
      if(hazardBadgeEl.textContent !== txt) hazardBadgeEl.textContent = txt;
    }
  }

  updateKeySuggestions();

  const aiOn = !!AI.level && G.state !== 'title';
  aiPill.classList.toggle('hidden', !aiOn);
  if(aiOn && AI.S){
    hudAi.textContent = AI.finishTime != null
      ? AI.finishTime.toFixed(1) + 's ✓'
      : Math.max(0, CFG.finishX - AI.S.x).toFixed(1) + ' m';
  }
}

function updateKeySuggestions() {
  const show = G.rhythmGuide && G.state === 'run' && !G.fallPose && G.countdown <= 0;
  const targetA = G.suggestedPair !== 'B';
  keyQ.classList.toggle('pair-suggest', show && targetA);
  keyP.classList.toggle('pair-suggest', show && targetA);
  keyW.classList.toggle('pair-suggest', show && !targetA);
  keyO.classList.toggle('pair-suggest', show && !targetA);
}

const clock = new THREE.Clock();
function tick(dt, noRender, frameTime = dt){
  if (runPause.open || (riding() && inspecting())) {
    sfx.crowdStop();
    releaseControls();
    return;
  }
  if (riding() && G.countdown <= 0 && !sfx.crowd) sfx.crowdStart();
  animT += dt;
  G.frame = (G.frame || 0) + 1;

  if(G.state === 'title'){
    tickDemoHorse(dt);
  } else if(G.state === 'run' && G.countdown > 0){
    // 3-2-1 countdown: physics and clock are frozen
    G.countdown -= dt;
    const n = Math.max(0, Math.ceil(G.countdown));
    if(n > 0 && n !== G.lastCount){
      G.lastCount = n;
      countNumEl.textContent = String(n);
      sfx.beep();
    }
    if(G.countdown <= 0){
      world.openStartGate();
      strideCoach.beginRecovery(G.elapsed, hoofMask(held));
      countNumEl.classList.add('hidden');
      dailyBannerEl.classList.add('hidden');
      goBanner.classList.remove('hidden');
      goBanner.style.animation = 'none'; void goBanner.offsetWidth; goBanner.style.animation = '';
      sfx.go();
      sfx.crowdStart();
      buzz(40);
    }
  } else {
    // Fixed-step simulation at 240 Hz
    if((G.state === 'run' || G.state === 'fallen') && G.countdown <= 0 && AI.level) aiDrive(dt);
    G.simAcc = (G.simAcc || 0) + dt;
    let guard = 0;
    while(G.simAcc >= CFG.STEP && guard++ < 40){
      G.simAcc -= CFG.STEP;
      if(G.state === 'run' || G.state === 'fallen'){
        G.elapsed += CFG.STEP;
        if(!G.practice){
          G.timeLeft -= CFG.STEP;
          const sec = Math.ceil(G.timeLeft);
          if(sec !== G.lastBeepSec && sec <= 5 && sec > 0){ G.lastBeepSec = sec; sfx.beep(); }
          if(G.timeLeft <= 0){ G.timeLeft = 0; timeUp(); break; }
        }
        simStep(CFG.STEP);
        aiTick(CFG.STEP);
      } else break;
    }
    if(G.state === 'done') updateDone(dt);

    // Ghost recorder: sample the pose stream at 30 Hz
    if((G.state === 'run' || G.state === 'fallen') && G.countdown <= 0){
      G.recAcc += dt;
      while(G.recAcc >= 1 / 30){
        G.recAcc -= 1 / 30;
        const fp = G.fallPose;
        const frame = [
          G.x, fp ? fp.y : G.y, fp ? fp.roll : G.roll, fp ? fp.pitch : G.pitch,
          fp ? fp.yaw : G.yaw, fp ? fp.z : G.z,
        ];
        for(let i = 0; i < 4; i++){ const L = fp ? fp.legs[i] : legs[i]; frame.push(L.th, L.lift); }
        G.rec.push(frame.map(v => Math.round(v * 1000) / 1000));
      }
    }
    const warnOn = G.state === 'run' && G.countdown <= 0 && (Math.abs(G.roll) > 0.32 || Math.abs(G.pitch) > 0.4);
    tipWarnEl.classList.toggle('hidden', !warnOn);
    if(!G.practice && !G.sunset && G.state === 'run' && G.topSpeed >= 2.5) unlock('sprint');
    // Crowd murmur swells smoothly over the final 15m sprint (35m -> 50m)
    sfx.crowdSet(THREE.MathUtils.clamp((G.x - 35) / 15, 0, 1));
  }
  updateHud();
  steeplechase.update(dt, courseState);
  if(G.state === 'run' || G.state === 'fallen'){
    cockpit.update({
      game: G,
      dt,
      heldKeys: held,
      steeplechase,
      aiState: AI,
      ghostState: activeGhostX != null ? { x: activeGhostX } : null,
      weatherMod: MOD,
      courseState,
    });
  }
  if (!noRender && !(touchDisplay && G.state === 'title')) perfTick(frameTime);
  syncVisuals(dt);
  if(!noRender){
    const speedKmh = (G.state === 'run' && !G.fallPose) ? Math.max(0, G.vx * 3.6) : 0;
    const speedFocus = THREE.MathUtils.clamp((speedKmh - 5.5) / 5.0, 0, 1);
    const aeroSheen = (G.state === 'run' && !G.fallPose && cockpit.aeroActive) ? 1.0 : 0.0;
    postfx.render(scene, camera, { dt, speedFocus, aeroSheen, focusY: 0.48 });
  }
}
let lastBackdrop = -Infinity;
function loop(now){
  requestAnimationFrame(loop);
  if(window.__manual || document.hidden) return;
  // The paddock is HTML. Limit the 3D backdrop behind it without slowing race input.
  if (touchDisplay && G.state === 'title' && Number.isFinite(now)) {
    if (now - lastBackdrop < 100) return;
    lastBackdrop = now;
  }
  // Measure actual frame time separately from the capped physics step.
  const elapsed = Math.min(clock.getDelta(), 0.5);
  tick(Math.min(elapsed, 0.05), false, elapsed);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  postfx.resize(innerWidth, innerHeight, renderer.getPixelRatio());
});

/* ================================================================
   Boot
================================================================ */
buildSpeedLines();
buildHorse();
horseParts.setGoldSilks(cup.wearingGold);
buildGhost();
buildAIHorse();
applyWeather(getCourseWeather(selectedCourse));
steeplechase.init(scene);
resetCourse(false, selectedCourse, false);
cockpit.mount(document.getElementById('ui'));
setupMobileCockpitTouch();
setupDockActions();
perfInit();
{
  const rv = store.get('cc_rival', null);
  G.ghostData = rv ? { t: rv.t / 10, pose: rv.pose } : store.get('cc_ghost', null);
}
if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
window.__ready = true;
window.__game = G;       // debug/testing hook
window.__legs = legs;
window.__CFG = CFG;
window.__AI = AI;
window.__DUEL = DUEL;
window.__TOUR = TOUR;
window.__applyWeather = applyWeather;
window.__tryGetUp = tryGetUp;
window.__cockpit = cockpit;
window.__postfx = postfx;
window.__world = world;
window.__selectCourse = selectCourse;
Object.defineProperty(window, '__courseState', { get: () => courseState, configurable: true });
window.__tick = tick;    // manual frame pump for automated tests
window.__errs = [];
/** Playwright / harness: open the result card with a finish that can upload. */
window.__openResultForUpload = async function(opts){
  const o = opts || {};
  const finishTime = o.finishTime != null ? o.finishTime : 28.5;
  const falls = o.falls != null ? o.falls : 0;
  const daily = !!o.daily;
  G.rec = [];
  const n = 150;
  for(let i = 0; i < n; i++){
    const x = Math.min(CFG.finishX, (i / (n - 1)) * CFG.finishX);
    G.rec.push([x, CFG.bodyY, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  }
  G.state = 'done';
  G.dnf = false;
  G.practice = false;
  G.sunset = false;
  G.daily = daily;
  G.dailyData = daily ? dailyInfo() : null;
  G.finishTime = finishTime;
  G.falls = falls;
  G.steps = o.steps != null ? o.steps : 120;
  G.topSpeed = o.topSpeed != null ? o.topSpeed : 2.2;
  G.x = CFG.finishX;
  G.resultShown = true;
  G.doneT = 2;
  G.replay = null;
  AI.level = null;
  DUEL.on = false;
  TOUR.on = false;
  titleScreen.classList.add('hidden');
  hudEl.classList.add('hidden');
  if(raceProgressEl) raceProgressEl.classList.add('hidden');
  if(controlDock) controlDock.classList.add('hidden');
  keysBar.classList.add('hidden');
  showResult();
  const deadline = Date.now() + 3000;
  while(Date.now() < deadline){
    if((codeInput.value || '').startsWith('CC')) return codeInput.value;
    await new Promise(r => setTimeout(r, 20));
  }
  throw new Error('battle code not ready');
};
addEventListener('error', e => window.__errs.push(e.message + ' @' + (e.filename || '') + ':' + e.lineno));
addEventListener('unhandledrejection', e => window.__errs.push('rejection: ' + e.reason));
loadingEl.remove();
loop();
