# 花牌（Koi-Koi）

## 類別

紙牌類型（花札）

## 概述

使用日本傳統花札（48 張、12 月份）的 **Koi-Koi** 玩法：兩人輪流出手牌與翻山牌，依月份配對取牌，組成「役」得分。成役後可選擇結算或喊「Koi-Koi」繼續博取更高分；若被對手先成役結算，分數可能歸對手並加倍。

本館實作為 **單人對電腦**，含三角難度、勝分目標、玩家／對手角色選擇（對手帶個性 AI）、役種圖鑑、提示、悔棋、首局引導、戰績連勝、背景音樂、`ResultOverlay` 與規則說明。

來源專案：[poirotw66/Koi-Koi](https://github.com/poirotw66/Koi-Koi)

## 四季花旅

在花牌主選單按「四季花旅」，選擇春、夏、秋、冬任一景，立下誓願後按「入座對局」。每季只打一局，開局手牌保證能配對一張當季代表牌，也能先收其他月份的牌。四季依序由三毛、錦鯉、楓鹿與鶴丸坐鎮，各有偏好的役種與不同的續戰傾向。

- 「收集四張當季牌」計算你取走的當季牌，季節月份與張數會顯示在牌桌上。
- 「喊來來後再成役得分」需要先放棄一次結算，再成役取分。流局莊家得分不算成役。
- 勝出、達願各得一印。達願且成役收分可再得一印。每季保留本機最高印數，合計最多十二印，可重試同季或回到旅圖換季。一般對局的角色、目標與勝負紀錄獨立保留。

## 人數與建議年齡

- 人數：1 人（對電腦）。
- 建議年齡：約 10 歲以上。

## 所需器材與操作

- 花札牌面、場牌區、手牌與取牌區；觸控或滑鼠點選出牌／配對。
- **和風雙翼戰術座艙（Dual-wing Tatami Cockpit）**：
  - **左翼：役種進聽即時雷達（Yaku Radar）與殘牌透視（Card X-Ray）**：即時追蹤全部 12 種役種進聽狀態（聽牌／一向聽／進行中／已成役／已阻斷）。每張關鍵牌標註分佈狀態（我方已得、手牌中、場上現存、對手截獲、未現山札／對手手牌）。遭對手阻斷之役種即時警示，防止盲目追牌。
  - **右翼：對手威脅推論與「來來（Koi-Koi）」博弈天秤（Risk Scale & Opponent Threat）**：精算對手成役威脅率（低／警戒／高危／絕凶 四級與 0–100% 威脅指數），即時預警對手粕牌速攻（如 9/10）、短冊、酒牌威脅；博弈天秤即時評估加碼來來之得失期望值，提供策士建議（穩健勝負／大膽來來／加碼博弈）。
  - **行動端戰術速報條**：小螢幕提供輕量化浮動速報條與自適應抽屜彈窗，支援完整雙翼情報切換。
- **實體鍵盤快速選牌出牌系統（Physical Keyboard Controls & HUD）**：
  - <kbd>A</kbd> / <kbd>D</kbd> 或 <kbd>←</kbd> / <kbd>→</kbd> 切換手牌選取游標。
  - <kbd>1</kbd> ~ <kbd>8</kbd> 數字鍵直選手牌（牌面左上角配備和風金色鍵盤標籤）。
  - <kbd>Space</kbd> / <kbd>Enter</kbd> 出牌或確認場牌配對。
  - <kbd>K</kbd> 喊 Koi-Koi 繼續；<kbd>S</kbd> 勝負結算。
  - <kbd>H</kbd> 提示；<kbd>U</kbd> 悔棋；<kbd>R</kbd> 快速切換雙翼收合。
- **提示（Hint）**：高亮建議的手牌與可配場牌（金環樣式，與一般可配高亮區分）。
- **悔棋（Undo）**：在對手回合、整場合計／結束以外，可回到「你出手前」快照（含對手剛回的那手）；動畫中悔棋會取消未完成的排程。成役後的 Koi-Koi／勝負選擇亦可悔回出手前。
- **首局引導**：首次開啟顯示三步上手疊層（`clubhouse-koi-koi-howto-seen`）；之後可從規則按鈕複習細節。
- **BGM**：可靜音；靜音偏好寫入本機。

## 遊戲目標

組成役並累積分數，先達到約定勝分者獲勝。

## 模式與設定

### AI 難度（`Difficulty`）

| id | 標籤 | 體感（UI 短述） | 行為概要 |
|----|------|-----------------|----------|
| easy | 簡單 | 常亂出手，愛喊 Koi-Koi | 高亂手率、低取牌偏好、較晚結算 |
| normal | 普通 | 會湊役，適度結算 | 平衡役分權重與亂手 |
| hard | 困難 | 少失誤，懂得及時收分 | 零亂手、重視役分與終局／達標收分 |

### 勝分目標（`WinScore`）

開局可選 **先達 7／12／20**（預設 12）。達標即整場勝利。

### 對手個性（`OpponentPersonality`）

每位可選動物角色對應一組資料驅動的打牌風格，**疊加在難度之上**（難度管亂手／紀律，個性管追役與風險）：

| 面向 | 說明 |
|------|------|
| 追役 | `chaseYaku`／`subtypeBias` 偏好光牌、短冊、豬鹿蝶、月見／花見酒等 |
| 風險 | `riskAppetite`／`koiKoiCapDelta`：貪心連喊 vs 穩健收分 |
| 台詞 | 喊 Koi-Koi、整場勝／負時顯示短句（繁中） |

對手選擇寫入 `clubhouse-koi-koi-opponent`；對局中頭像與名稱跟隨所選角色。

### 役種圖鑑（Yaku Codex）

- 鍵：`clubhouse-koi-koi-yaku-codex`（parse 時驗證／合併非法資料）。
- 紀錄每個已完成役的**首成日期**、**達成次數**、**最佳手牌總分**；未解鎖顯示剪影與提示。
- 選單書本按鈕、結果畫面次要按鈕可開啟。

### 其他

- **角色選擇**：玩家頭像寫入本機，跨局保留；對手另選（見上）。
- 上次難度與勝分目標一併記在戰績物件中。
- **成役回饋**：組成役時短動畫＋音效（尊重 `prefers-reduced-motion`）；圖鑑首解鎖另有加強音效。

## 規則說明（概要）

1. 雙方各持手牌，場上有若干牌；剩餘為山牌。
2. **出手牌**：若場上有同月牌可取走（多張時由玩家選）；否則該牌留在場上。
3. **翻山牌**：再翻一張，同樣可與場牌配對取走。
4. **成役**：取牌後若組成役，可選「結算」或喊「Koi-Koi」繼續；對方若先成役結算，可能奪走分數並加倍。
5. 詳細役種與點數見遊戲內規則說明（`RulesModal`）與 `calculateYaku`。

## 勝負與回饋

- 整場：任一方分數 ≥ 勝分目標 → `ResultOverlay`（勝／負）；徽章顯示難度與勝分設定。
- **戰績**：`localStorage` 鍵 `clubhouse-koi-koi-stats`（wins／losses／winStreak／lastDifficulty／lastWinScore）。
- **音效**：`synthAudio`（出牌／取牌／勝負）；另有可靜音 BGM。

## 櫻井政博遊戲手感原則實踐（Game Feel & Feedback）

本遊戲落實櫻井政博（Masahiro Sakurai）感官反饋與博弈張力原則：
1. **花牌敲擊實體觸感音效與微震（communicate-through-feedback & fx-004）**：
   - 出牌落於榻榻米桌面時，觸發合成木質硬卡瞬態敲擊聲 `playSfx('snap')`（1800Hz 銳利木塊碰撞與 480Hz 共鳴）以及桌面物理微震（`shake(table, 0.45)`），完美重現傳統花札拍桌快感。
2. **Koi-Koi 豪賭懸念音律與彩帶（gameplay-core-001 & gameplay-core-002）**：
   - 玩家成役宣告「Koi-Koi（來來）」時，啟動 330Hz～495Hz 緊張懸念音階與金色桌面光暈，凸顯雙倍風險回報；組成大役時噴發慶祝彩帶（`particles('confetti')`）。
3. **極速重試（gameplay-ux-009）**：
   - 在回合結束與對局結算疊層（`ResultOverlay`）中，全域支援 <kbd>Space</kbd>、<kbd>Enter</kbd> 與 <kbd>R</kbd> 鍵秒速下一局，無需移動游標。
4. **浮世繪役成大橫幅切入與榻榻米座席（skill-gfx-007 & skill-gfx-001）**：
   - 繪製 9 款 900×260 正統浮世繪風格役成切入橫幅（五光、四光、雨四光、三光、豬鹿蝶、花見酒、月見酒、赤短、青短），具備金泥洲濱霞紋、朱印與和風書法題字，於成役及圖鑑中華麗展現。
   - 全面升級 1350×900 天然藺草榻榻米席面（`tatami.jpg`）與日暮和室障子窗景（`room-bg.jpg`），營造道地日式座敷對弈氣氛。

## 品質門檻對齊

對照 [`docs/GAME-QUALITY-BAR.md`](../docs/GAME-QUALITY-BAR.md)：

| 項目 | 本實作 |
|------|--------|
| 模式／變體 | 三難度 AI × 三檔勝分；玩家／對手角色；對手個性；和風雙翼戰術座艙 |
| Replay hook | 勝敗與連勝（`winStreak`）；役種圖鑑；進聽聽牌雷達；博弈期望值天秤 |
| 對手 AI | 三級可分辨 + 角色個性；**Hint** + **Undo**；對手成役威脅即時推論 |
| Feedback | `ResultOverlay` + `synthAudio` + BGM；成役動畫；首局引導；鍵盤操作 HUD |
| Touch & Keyboard | 出牌／配對／悔棋／圖鑑觸控與實體鍵盤快捷（A/D/1-8/Space/K/S/H/U/R） |
| Check | `npm run check` → `vitest run`（`gameLogic`／`botAi`／`yakuCodex`／`tacticalRadar` 等） |

## 實作

- 專案路徑：[Games/Koi-Koi/](../Games/Koi-Koi/)
- 核心：`src/utils/gameLogic.ts`、`src/utils/botAi.ts`、`src/utils/personalities.ts`、`src/utils/yakuCodex.ts`、`src/utils/stats.ts`、`src/utils/tacticalRadar.ts`；UI：`src/App.tsx`、`src/components/TacticalRadarLeftWing.tsx`、`src/components/TacticalRadarRightWing.tsx`、`src/components/TacticalMobileBrief.tsx`、`src/components/KeyboardHud.tsx`、`src/components/YakuCodexModal.tsx`、`src/components/RulesModal.tsx`、`src/components/FirstRunGuide.tsx`

## 文化源流典故與規則圖解面板（Origin & Lore Dossier）

本專案升級規則面板為雙分頁「花札十二月令與役種圖鑑」（`OriginLoreModal`）：
- **分頁一「文化源流 (Cultural Origin & Lore)」**：安土桃山至江戶時代花札躲避幕府賭禁與和歌風雅之紙牌演變史、「來來 (Koi-Koi)」豪賭狂歡哲學，以及傳奇名役（豬鹿蝶、花見酒、月見酒）風物物語。
- **分頁二「玩法圖解與決策心法 (Rules & Strategy Guide)」**：完整收錄花札十二月令花卉法典（松、梅、櫻、藤、菖蒲、牡丹、萩、芒、菊、紅葉、柳、桐 48 張完整對照）、光/種/短/粕四大位階點數表、主要役種分值，以及櫻井政博博弈天秤「見好就收 vs 來來搏倍率」之風險與期望值決策心法。
- **手感與賽制設定集成**：保留局況勝分目標與 Juice 特效震動偏好設定分頁。

