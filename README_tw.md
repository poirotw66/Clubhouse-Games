# Clubhouse Games 遊戲規格總覽

![Clubhouse Games](title-image.jpg)

本專案收錄各款遊戲的規格與玩法說明文件，供後續開發使用；遊戲實作置於 `Games/` 下，可透過 **遊戲總覽選單** 進入各遊戲並部署於 GitHub Pages。GPT-6／Astra one-shot 靜態實驗位於 `gpt6-astra/`，已接入總覽選單的「07 Astra」分類。

- **遊戲總覽選單**：[index.html](index.html)（站台首頁，可選取遊戲進入）
- **架構與部署**：[docs/PROJECT-STRUCTURE.md](docs/PROJECT-STRUCTURE.md)（文件架構、Games 放置約定）
- **GitHub Pages 建置與部署**：[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)（建置流程、CI、本地 build:pages）
- **Astra 實驗館**：[gpt6-astra/](gpt6-astra/)（靜態 one-shot；規格摘要見 [07-astra/](07-astra/)）
- **已實作範例**：二十一點 → [Games/Blackjack-main/](Games/Blackjack-main/)；連環新接龍（FreeCell） → [Games/FreeCell/](Games/FreeCell/)；接龍（Klondike） → [Games/Klondike/](Games/Klondike/)；羽毛球接殺訓練（Block the Smash） → [Games/Block-the-smash/](Games/Block-the-smash/)；武士反應訓練（Instant Flash） → [Games/Instant-Flash/](Games/Instant-Flash/)；神秘液體排序 → [Games/Mystery-Liquid-Sort/](Games/Mystery-Liquid-Sort/)

### 本地啟動（單一服務）

只會啟動 **一個** 開發伺服器，選單與所有已建置的遊戲都由同一個 port 提供。

1. 在專案根目錄安裝依賴（npm workspaces，一次裝完全部遊戲）：
   ```bash
   npm run setup
   ```
2. 建置要玩的遊戲，或一次建置全部：
   ```bash
   npm run build:game Blackjack-main
   # 或
   npm run build:all
   ```
3. 啟動：
   ```bash
   npm run dev
   ```
4. 開啟 **http://localhost:3000**：總覽選單；點「進入遊戲」可進入已建置的遊戲（如二十一點）。

之後新增的遊戲也是先 `npm run build:game <資料夾名>` 再從選單進入，不會變成 51 個服務。

### 本機檢查（check / lint）

`npm run check:all` 與 `npm run lint:all` 會對每個有對應 script 的遊戲並行執行（預設工作數為 CPU 數；可用 `--jobs N` 或環境變數 `CHECK_JOBS` 調整）。輸出依遊戲緩衝後再印出，預設跑完全部再彙總失敗，品質門檻與 CI 相同。

```bash
npm run check:all
# 等價於：
node scripts/run-in-games.mjs check
# 常用選項：
node scripts/run-in-games.mjs check --jobs 4
node scripts/run-in-games.mjs check --fail-fast
node scripts/run-in-games.mjs check Coin Big-Two   # 只跑名稱符合的遊戲
```

## 目錄結構

<!-- GENERATED_TABLE -->
| 類別 | 資料夾 | 遊戲數 |
|------|--------|--------|
| 紙牌類型 | [01-cards/](01-cards/) | 6 |
| 棋盤類型 | [02-board/](02-board/) | 4 |
| 牌張類型 | [03-tiles-dice/](03-tiles-dice/) | 1 |
| 運動機檯類型 | [04-sports-arcade/](04-sports-arcade/) | 13 |
| 串聯拼砌類型 | [05-puzzle/](05-puzzle/) | 9 |
| 迷你遊戲類型 | [06-minigames/](06-minigames/) | 3 |
| Astra 實驗 | [07-astra/](07-astra/) | 15 |
<!-- /GENERATED_TABLE -->

# 俱樂部遊戲

<!-- GENERATED_GAMES_CHECKLIST -->
## 01-紙牌遊戲
- [x] [二十一點](01-cards/blackjack.md) → [Games/Blackjack-main/](Games/Blackjack-main/)
- [x] [連環新接龍（FreeCell）](01-cards/freecell.md) → [Games/FreeCell/](Games/FreeCell/)
- [x] [克朗代克接龍](01-cards/klondike.md) → [Games/Klondike/](Games/Klondike/)
- [x] [花牌 Koi-Koi](01-cards/koi-koi.md) → [Games/Koi-Koi/](Games/Koi-Koi/)
- [x] [撿紅點](01-cards/pick-red.md) → [Games/Pick-Red/](Games/Pick-Red/)
- [x] [大老二](01-cards/big-two.md) → [Games/Big-Two/](Games/Big-Two/)

## 02-棋盤遊戲
- [x] [黑白棋](02-board/reversi.md) → [Games/Reversi/](Games/Reversi/)
- [x] [西洋跳棋](02-board/checkers.md) → [Games/Checkers/](Games/Checkers/)
- [x] [四子棋](02-board/connect-four.md) → [Games/Connect-Four/](Games/Connect-Four/)
- [x] [狂戰](02-board/kuang-zhan.md) → [Games/Kuang-Zhan/](Games/Kuang-Zhan/)

## 03-牌塊與骰子
- [x] [西洋骨牌](03-tiles-dice/dominoes.md) → [Games/Dominoes/](Games/Dominoes/)

## 04-運動與街機
- [x] [玩具拳擊](04-sports-arcade/toy-boxing.md) → [Games/Toy-Boxing/](Games/Toy-Boxing/)
- [x] [玩具棒球](04-sports-arcade/toy-baseball.md) → [Games/Toy-Baseball/](Games/Toy-Baseball/)
- [x] [羽毛球接殺訓練](04-sports-arcade/badminton-smash.md) → [Games/Block-the-smash/](Games/Block-the-smash/)
- [x] [積木賽車](04-sports-arcade/brick-kart-racing.md) → [Games/Brick-Kart-Racing/](Games/Brick-Kart-Racing/)
- [x] [海灣帆航](04-sports-arcade/sailing.md) → [Games/Sailing/](Games/Sailing/)
- [x] [霓虹疾馳](04-sports-arcade/cyber-neon-rush.md) → [Games/Cyber-Neon-Rush/](Games/Cyber-Neon-Rush/)
- [x] [棒球人生](04-sports-arcade/baseball-life.md) → [Games/Baseball-Life/](Games/Baseball-Life/)
- [x] [球團王朝](04-sports-arcade/dynasty.md) → [Games/Dynasty/](Games/Dynasty/)
- [x] [彈幕深淵](04-sports-arcade/danmaku-abyss.md) → [Games/Danmaku-Abyss/](Games/Danmaku-Abyss/)
- [x] [岔道疾走](04-sports-arcade/switchpoint-run.md) → [Games/Switchpoint-Run/](Games/Switchpoint-Run/)
- [x] [牆上翻滾](04-sports-arcade/wall-flip.md) → [Games/Wall-Flip/](Games/Wall-Flip/)
- [x] [達達馬蹄](04-sports-arcade/clip-clop.md) → [Games/Clip-Clop/](Games/Clip-Clop/)
- [x] [金庫大逃脫](04-sports-arcade/vault-slide.md) → [Games/Vault-Slide/](Games/Vault-Slide/)

## 05-益智遊戲
- [x] [神秘液體排序](05-puzzle/mystery-liquid-sort.md) → [Games/Mystery-Liquid-Sort/](Games/Mystery-Liquid-Sort/)
- [x] [俄羅斯方塊](05-puzzle/tetris.md) → [Games/Tetris/](Games/Tetris/)
- [x] [蛇窟迴廊](05-puzzle/roguelike-snake.md) → [Games/Roguelike-Snake/](Games/Roguelike-Snake/)
- [x] [魔法氣泡](05-puzzle/puyo-puyo.md) → [Games/Puyo-Puyo/](Games/Puyo-Puyo/)
- [x] [發條守城](05-puzzle/clockwork-keep.md) → [Games/Clockwork-Keep/](Games/Clockwork-Keep/)
- [x] [燼火要塞](05-puzzle/cinder-keep.md) → [Games/Cinder-Keep/](Games/Cinder-Keep/)
- [x] [數字推盤](05-puzzle/fifteen-puzzle.md) → [Games/Fifteen-Puzzle/](Games/Fifteen-Puzzle/)
- [x] [記憶配對](05-puzzle/memory-match.md) → [Games/Memory-Match/](Games/Memory-Match/)
- [x] [走透透](05-puzzle/every-corner.md) → [Games/Every-Corner/](Games/Every-Corner/)

## 06-迷你遊戲
- [x] [武士反應訓練](06-minigames/instant-flash.md) → [Games/Instant-Flash/](Games/Instant-Flash/)
- [x] [色感記憶](06-minigames/dialed-color.md) → [Games/Dialed-Color/](Games/Dialed-Color/)
- [x] [幣潮](06-minigames/coin-cascade.md) → [Games/Coin-Cascade/](Games/Coin-Cascade/)

## 07-Astra（GPT-6）
- [x] [AI 智慧家庭](07-astra/webmcp-ai-smart-home.md) → [gpt6-astra/webmcp-ai-smart-home/](gpt6-astra/webmcp-ai-smart-home/)
- [x] [迷你電商](07-astra/webmcp-mini-amazon.md) → [gpt6-astra/webmcp-mini-amazon/](gpt6-astra/webmcp-mini-amazon/)
- [x] [迷你戰術地牢](07-astra/webmcp-mini-tactical-dungeon.md) → [gpt6-astra/webmcp-mini-tactical-dungeon/](gpt6-astra/webmcp-mini-tactical-dungeon/)
- [x] [迷你工廠](07-astra/webmcp-mini-factory.md) → [gpt6-astra/webmcp-mini-factory/](gpt6-astra/webmcp-mini-factory/)
- [x] [密室逃脫](07-astra/webmcp-escape-room.md) → [gpt6-astra/webmcp-escape-room/](gpt6-astra/webmcp-escape-room/)
- [x] [Agent 看板](07-astra/webmcp-agent-trello.md) → [gpt6-astra/webmcp-agent-trello/](gpt6-astra/webmcp-agent-trello/)
- [x] [披薩／漢堡組裝](07-astra/webmcp-pizza.md) → [gpt6-astra/webmcp-pizza/](gpt6-astra/webmcp-pizza/)
- [x] [魔術方塊學院](07-astra/webmcp-rubiks-cube.md) → [gpt6-astra/webmcp-rubiks-cube/](gpt6-astra/webmcp-rubiks-cube/)
- [x] [循環之路](07-astra/loop-hero.md) → [gpt6-astra/loop-hero/](gpt6-astra/loop-hero/)
- [x] [弓箭手](07-astra/archer.md) → [gpt6-astra/archer/](gpt6-astra/archer/)
- [x] [動力雕塑展](07-astra/exhibition-web.md) → [gpt6-astra/exhibition-web/](gpt6-astra/exhibition-web/)
- [x] [3D 航行](07-astra/3d-sailing.md) → [gpt6-astra/3d-sailing/](gpt6-astra/3d-sailing/)
- [x] [無盡火車](07-astra/train.md) → [gpt6-astra/train/](gpt6-astra/train/)
- [x] [3D 填空](07-astra/3d-fill-the-void.md) → [gpt6-astra/3d-fill-the-void/](gpt6-astra/3d-fill-the-void/)
- [x] [邊疆](07-astra/borderland.md) → [gpt6-astra/borderland/](gpt6-astra/borderland/)
<!-- /GENERATED_GAMES_CHECKLIST -->
