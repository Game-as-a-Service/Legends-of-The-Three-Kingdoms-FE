# 武將技前端實作檢點表

> 對照 [API_DOC.md](./API_DOC.md) §20–23 與前端程式碼整理，記錄後端已實作但前端尚未對應的武將技。
> 前端互動統一放在 [src/events/askSkillEffectEvent.ts](./src/events/askSkillEffectEvent.ts)（新增 handler 並註冊到 `skillEffectHandlers`）。
> API 包裝已存在：`Game.useSkillEffect(skillName, choice, cardIds?, targetPlayerId?)`。

## 已實作

- [x] 反饋（司馬懿）— `skillEffectHandlers`
- [x] 鬼才（司馬懿）— `skillEffectHandlers`
- [x] 護駕（曹操）詢問 — `skillEffectHandlers`
- [x] 護駕（魏將輪詢）— `MainPlayer` 的 `AskHuJiaEffectEvent`
- [x] 洛神（甄姬）— `skillEffectHandlers`
- [x] 裸衣（許褚）— `skillEffectHandlers`
- [x] 剛烈（夏侯惇）兩段 — `skillEffectHandlers`
- [x] 奸雄（曹操）— `MainPlayer` 的 `AskJianXiongEffectEvent`
- [x] 傾國（甄姬）— `canUseCardAsDodge`，問閃時黑牌直接 `playCard`
- [x] 流離（大喬）— `skillEffectHandlers`，選手牌後以 `MainPlayer.beginPlayerPick` 點座位選轉移目標
- [x] 國色（大喬）— `MainPlayer` 的國色按鈕（`guoSeMode`），選方塊手牌或裝備區的方塊牌（裝備欄藍框可點，需後端 PR #302）+ 目標後 `useSkillEffect('國色', 'CONTENTMENT', ...)`

- [x] 苦肉（黃蓋）— `MainPlayer` 的苦肉按鈕（`kuRouButton`），自己出牌階段（可扣到 0 滴，交由瀕死求桃流程），確認後 `useSkillEffect('苦肉', 'ACCEPT')`
- [x] 反間 第二段（周瑜的目標）— `skillEffectHandlers`，以 `MainPlayer.useSuitModal` 四花色按鈕選擇後 `useSkillEffect('反間', 'SPADE'|'HEART'|'DIAMOND'|'CLUB')`
- [x] 反間 第一段（周瑜）— `MainPlayer` 的反間按鈕（`fanJianButton`），自己出牌階段：確認 → 選 1 張手牌 → `beginPlayerPick` 點座位選目標 → `useSkillEffect('反間', 'ACCEPT', [cardId], targetId)`；每回合限一次由後端驗證，失敗時顯示錯誤訊息

- [x] 觀星（諸葛亮）— 回合開始（準備階段、判定之前）由後端 `AskSkillEffectEvent`（`options` = `ARRANGE`/`SKIP`，`dataCardIds` = 觀看的牌）詢問，`skillEffectHandlers` 以 `useSelectCardModal` 依點選順序（先點在最上）選出回牌堆頂的牌 → `useSkillEffect('觀星', 'ARRANGE', cardIds)`，未選者置牌堆底（不選 = 全置底）；「不發動」→ `useSkillEffect('觀星', 'SKIP')`。出牌階段的觀星按鈕已移除（後端不再接受主動發動）
- [x] 結姻（孫尚香）— `MainPlayer` 的結姻按鈕（`jieYinButton`），自己出牌階段：確認 → 選 2 張手牌 → 選一名已受傷的男性角色（`getJieYinCandidates`：存活、非自己、`generalCards.json` gender = male、hp < 體力上限）→ `useSkillEffect('結姻', 'ACCEPT', cardIds, targetId)`；沒有可選目標時直接提示不能發動；每回合限一次由後端判定，失敗時顯示錯誤訊息。孫尚香 id 暫以 `WU008` 判斷（亦比對武將名稱）
- [x] 制衡（孫權）— `MainPlayer` 的制衡按鈕（`zhiHengButton`），自己出牌階段：確認 → 選 ≥1 張手牌／裝備 → `useSkillEffect('制衡', 'ACCEPT', cardIds)`，摸等量由後端處理。選牌框標示來源、每頁 10 張，保留跨頁選擇並顯示已選／摸牌數；取消不送出，送出中防止重複發動，失敗時顯示錯誤訊息。孫權以 `WU001` 或武將名稱判斷，發動限制由後端驗證。

- [x] 仁德（劉備）— `MainPlayer` 的仁德按鈕（`renDeButton`），自己出牌階段：確認 → 選 ≥1 張手牌 → 逐批分配接收者（剩多張時先選「要交給同一人的牌」，全選即全部給同一人；再 `beginPlayerPick` 點座位）→ 全部分完一次送出。全部給同一人走 `useSkillEffect('仁德', 'ACCEPT', cardIds, targetId)`；分給多人帶 `targetPlayerIds`（需後端 #310）。累積 2 張回血與每回合限一次由後端判定，失敗時顯示錯誤訊息。劉備 id 以 `SHU001` 判斷（亦比對武將名稱）


- [x] 遺計（郭嘉，標準版）— `skillEffectHandlers`，每受 1 點傷害問一次：第一段 `ACCEPT`（觀看牌堆頂兩張）/ `SKIP`；第二段 `options` = `['DISTRIBUTE']`、`dataCardIds` = 觀看的牌，逐張選接收者（交給自己 / `beginPlayerPick` 點其他存活角色）後送 `DISTRIBUTE` + `targetPlayerIds`
- [x] 激將（劉備主公技）— 三種情境：① 南蠻／決鬥的 `AskKillEvent` 由後端自動攔截，輪詢蜀將；② 出牌階段 `MainPlayer` 的激將按鈕（`jiJiangButton`，與仁德並排，僅主公劉備）：確認 → `beginPlayerPick` 點攻擊範圍內目標 → `useSkillEffect('激將', 'ACCEPT', [], targetId)`；③ 收到 `BorrowedSwordEvent` 時按激將 → `useSkillEffect('激將', 'ACCEPT')`（目標固定為借刀殺人指定對象）。蜀將收到 `AskSkillEffectEvent`（`dataPlayerId` = 劉備）時由 `skillEffectHandlers` 的 `激將` 選 1 張殺 `ACCEPT` 或 `DECLINE`

## 不需實作（被動／鎖定技，後端自動套用）

- 馬術、咆哮、英姿、謙遜、連營、空城、集智、奇才、克己
- 天妒、鐵騎、梟姬、救援（僅廣播 `SkillEffectEvent`）

## 尚未實作

### A. 後端發 `AskSkillEffectEvent`，前端無 handler（會卡住，優先處理）

收到後只會 `console.warn('Unsupported skill effect')`。目前已全數實作。


### B. 出牌階段主動技（前端無發動入口）

除 API 包裝外沒有任何按鈕／UI。topBehavior 為空時直接呼叫 `useSkillEffect` 發動。

- [x] 突襲（張遼）— 摸牌階段詢問（AskSkillEffectEvent），`ACCEPT` + cardIds 放目標玩家 id（1~2 名）或 `SKIP` 照常摸牌

### C. 轉化牌技（卡牌合法性判斷擋住）

目前 `canUseCardAsKill` / `canUseCardAsDodge` 只認殺、閃（傾國除外）。

- [x] 武聖（關羽）— `MainPlayer` 的武聖按鈕（`wuShengMode`，`SHU002` 或武將名稱）：紅桃／方塊手牌或裝備欄藍框選牌 → `useSkillEffect('武聖', 'KILL', [cardId], targetId)`。支援主動出殺、南蠻／決鬥的 `AskKillEvent` 及借刀殺人（固定指定目標）；主動出殺以移除來源裝備後的攻擊距離／諸葛連弩限制判斷。再次點技能鈕只取消轉化；回應時按「否」放棄出殺。送出中防重複，API 失敗保留選擇供重試，新詢問不被舊請求清除（裝備轉化需後端 PR #302）。
- [x] 龍膽（趙雲）— `MainPlayer` 的龍膽按鈕（`longDanButton`，趙雲 id 暫以 `SHU005` 判斷），可切換：被問閃（`AskDodgeEvent`）時殺亮起可當閃 → `useSkillEffect('龍膽', 'DODGE', [殺 id])`；需要出殺（自己出牌階段主動出殺、`AskKillEvent`、`BorrowedSwordEvent`）時閃亮起可當殺 → `useSkillEffect('龍膽', 'KILL', [閃 id], targetId)`（主動與借刀殺人帶攻擊目標）
- [x] 奇襲（甘寧）— `MainPlayer` 的奇襲按鈕（`qiXiMode`，`WU002` 或武將名稱），僅自己的出牌階段可發動、次數與距離不限：黑桃／梅花手牌或裝備欄藍框選一張黑色牌 → 選目標（其他存活、且手牌／裝備區／判定區有牌的角色）→ 確定送出 `useSkillEffect('奇襲', 'DISMANTLE', [cardId], targetId)`。之後走一般過河拆橋流程：先問無懈，生效後收到 `AskChooseDismantleCardEvent` 選要拆的牌（`useDismantleEffect`）。再按技能鈕或「否」取消不送請求；送出中防重複，API 失敗保留選擇供重試；新詢問、強制棄牌、死亡會清掉奇襲模式，出牌階段的殘留狀態清理視其為進行中的選牌。

### D. 前端有武將資料，但 API_DOC 未列技能（待向後端確認）

- [ ] 黃忠
- [ ] 魏延
- [ ] 華佗
- [ ] 呂布
- [ ] 貂蟬

## 建議順序

1. A 類（會卡住，且已有 handler 範式可循）
2. C 類中的龍膽、武聖（最常見）
3. B 類（需新增出牌階段的技能按鈕）
