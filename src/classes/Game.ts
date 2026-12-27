import { Player, MainPlayer, Card, BattleScene } from './index'
import { atkLine } from '../utils/drawing'
import { killLog } from '../utils/killDebug'
import { resolveHealthStatus, resolveRoleId } from '~/src/utils/seatHealth'
import { isKillOrDuelImmune, kongChengBlockedReason } from '~/src/utils/kongCheng'
import { isSnatchOrContentmentImmune, qianXunBlockedReason } from '~/src/utils/qianXun'
import { playedCardEffectName } from '~/src/utils/conversionCard'
import type {
    ThreeKingdomsCardIds,
    GameData,
    ThreeKingdomsCard,
    PlayType,
    EquipmentPlayType,
    WeaponFeature,
} from '~/src/types'
import threeKingdomsCardsJson from '~/assets/cards.json'
import weaponFeaturesJson from '~/assets/weaponFeatures.json'
// import api from '~/src/utils/api'
const locations = [
    { x: 640, y: 160 },
    { x: 400, y: 120 },
    { x: 160, y: 160 },
]
const threeKingdomsCards: { [key in ThreeKingdomsCardIds]: ThreeKingdomsCard } =
    threeKingdomsCardsJson as { [key in ThreeKingdomsCardIds]: ThreeKingdomsCard }
const weaponFeatures: { [key: string]: WeaponFeature } = weaponFeaturesJson
type InteractionEvent = { event?: string; data?: Record<string, unknown> }
const interactionReceivers: Readonly<Record<string, string>> = {
    AskPlayEquipmentEffectEvent: 'playerId',
    AskChooseMountCardEvent: 'chooseMountCardPlayerId',
    AskActivateYinYangSwordsEvent: 'attackerPlayerId',
    AskGreenDragonCrescentBladeEffectEvent: 'attackerPlayerId',
    AskStonePiercingAxeEffectEvent: 'attackerPlayerId',
    AskYinYangSwordsEffectEvent: 'targetPlayerId',
    AskJianXiongEffectEvent: 'playerId',
    AskSkillEffectEvent: 'playerId',
    AskHuJiaEffectEvent: 'playerId',
    AskPeachEvent: 'playerId',
    AskKillEvent: 'playerId',
    AskDodgeEvent: 'playerId',
    BorrowedSwordEvent: 'borrowedPlayerId',
    BountifulHarvestEvent: 'nextChoosingPlayerId',
    AskChooseSnatchCardEvent: 'playerId',
    AskChooseDismantleCardEvent: 'playerId',
}
// const playCard = async (
//     gameId: string,
//     params: {
//         cardId: ThreeKingdomsCardIds
//         playerId: string
//         targetPlayerId: string
//         playType: PlayType
//     },
// ) => {
//     const res = await api.post(`/api/games/${gameId}/player:playCard`, params)
//     console.log(res)
// }
// const finishAction = async (gameId: string, params: any) => {
//     const res = await api.post(`/api/games/${gameId}/player:finishAction`, params)
//     console.log(res)
// }
// const discardCards = async (gameId: string, params: any) => {
//     const res = await api.post(`/api/games/${gameId}/player:discardCards`, params)
//     console.log(res)
// }
// 這些請求由 MainPlayer.submitPendingEventResponse 送出，失敗時會自己提示並重開詢問
const selfReportedRequests = new Set([
    'useEquipmentEffect',
    'activateYinYangSwords',
    'useYinYangSwordsEffect',
    'useGreenDragonCrescentBladeEffect',
    'useStonePiercingAxeEffect',
    'useJianXiongEffect',
])
// 每回合限發動一次的主動技
const ONCE_PER_TURN_SKILLS = ['制衡', '反間', '結姻']
export default class Game {
    seats: Player[] = []
    hand: { tableCenter: any; handCards: Card[] } = {
        tableCenter: {
            x: 400,
            y: 300,
        },
        handCards: [],
    }
    me!: MainPlayer
    scene!: BattleScene
    gameId: string = 'my-id'
    gameData: GameData = {
        gamePhase: 'Initial',
        seats: [],
        round: {
            roundPhase: 'Judgement',
            currentRoundPlayer: '',
            activePlayer: '',
            dyingPlayer: '',
            showKill: false,
        },
    }
    hintInstance!: Phaser.GameObjects.Container
    api: any
    selectTargetPlayers: Player[] = []
    latestEventBatch: InteractionEvent[] = []
    // 正在等其他玩家決定要不要出無懈可擊；這時 activePlayer 仍可能是自己，但後端不接受出牌或結束回合
    waitingForWard: boolean = false
    // 自己這回合已經用過的「每回合限一次」技能
    skillsUsedThisTurn = new Set<string>()
    // 已送出操作，還沒收到牌局更新。這時畫面還是舊的，再出牌或結束回合會被後端拒絕
    pendingRequest: object | null = null
    // 後端接受後，牌局更新最多等這麼久；很慢的網路上，更新可能比回應晚好幾秒才到
    pendingRequestTimeoutMs: number = 5000
    // SettlementEvent 公開的陣亡身分（playerId → roleId）；舊版後端座位資料沒有 healthStatus 時靠這份標陣亡
    settledRoles: Record<string, string> = {}
    private assertCanAct(targetPlayerIds: string[] = []) {
        const deadTarget = [...this.seats, this.me].find(
            (player) => player.isDead?.() && targetPlayerIds.includes(player.id),
        )
        if (!this.me.isDead?.() && !deadTarget) return
        const message = this.me.isDead?.() ? '角色已死亡，不能再操作。' : '目標已死亡，請重新選擇。'
        killLog('warn', message, { playerId: this.me.id, targetPlayerIds })
        throw new Error(message)
    }
    private removeDeadSelections() {
        this.selectTargetPlayers = this.selectTargetPlayers.filter((player) => !player.isDead?.())
        const pick = this.me.playerPick
        if (!pick) return
        pick.candidates = pick.candidates.filter((player) => !player.isDead?.())
        if (pick.selected?.isDead?.()) pick.selected = null
        pick.selectedList = pick.selectedList.filter((player) => !player.isDead?.())
    }
    constructor(gameData: any, scene: BattleScene, api: any) {
        this.scene = scene
        this.api = this.watchRejectedRequests(api)
        this.seats = gameData.seats.map((player: any, index: number) => {
            const playerInstance = new Player({
                ...player,
                x: locations[index].x,
                y: locations[index].y,
                scene,
                handleClickPlayer: this.handleClickPlayer,
                game: this,
            })
            playerInstance.createInstance()
            return playerInstance
        })
        this.createMe({
            me: gameData.me,
            myCards: gameData.me.hand.cardIds,
        })
        // 提示文字
        const hintText = scene.add.text(0, 0, '誰贏了', {
            fontSize: '30px',
            color: '#FFF',
        })
        hintText.setOrigin(0.5)
        const hintContainer = scene.add.container(0, 0, [hintText])
        hintContainer.setPosition(400, 300)
        hintContainer.setAlpha(0)
        this.hintInstance = hintContainer
        this.gameData = gameData
        this.refreshSeatHealth([...(gameData.seats || []), gameData.me], gameData)
    }
    // 出牌時牌先從手上飛走才收到後端回覆。後端拒絕的話：說明原因、把牌還回手上、重新開啟還沒回應的詢問；
    // 否則牌會從畫面上消失，詢問視窗也關了，玩家沒有按鈕可以繼續
    private watchRejectedRequests(api: any) {
        return new Proxy(api, {
            get: (target, name) => {
                const request = target[name]
                if (typeof request !== 'function') return request
                return (...args: unknown[]) => {
                    const response = request.apply(target, args)
                    if (typeof response?.then !== 'function') return response
                    const token = (this.pendingRequest = {})
                    const settle = () => {
                        if (this.pendingRequest === token) this.pendingRequest = null
                    }
                    response.then(
                        // 牌局更新通常和回應差不多時間到；一直沒來也不能永遠鎖住
                        () => setTimeout(settle, this.pendingRequestTimeoutMs),
                        (error: any) => {
                            settle()
                            this.handleRejectedRequest(String(name), error)
                        },
                    )
                    return response
                }
            },
        })
    }
    handleRejectedRequest = (name: string, error: any) => {
        if (!this.me || this.me.isDead?.()) return
        this.me.restoreHandCards()
        if (selfReportedRequests.has(name)) return
        const pendingAsk = this.latestEventBatch.find((event) => this.isEventAskingMe(event))
        // 主動發動的技能（制衡、反間…）與詢問還開著的（武聖、龍膽回應）各自會顯示失敗原因
        if (name === 'useSkillEffect' && (!pendingAsk || this.me.event)) return
        const reason = error?.response?.data?.message || error?.message || String(error)
        this.me.showResponseFailureNotice(`這個操作沒有成功：${reason}`)
        if (pendingAsk && !this.me.event && !this.me.discardMode) {
            void this.eventHandler(pendingAsk, this.latestEventBatch)
        }
    }
    findSeatPlayer = (playerId: string): Player | undefined =>
        this.me?.id === playerId ? this.me : this.seats.find((player) => player.id === playerId)
    // 依座位資料（healthStatus，舊版後端則 fallback 到 hp / dyingPlayer / SettlementEvent）更新陣亡、瀕死顯示與公開身分
    refreshSeatHealth = (seats: any[], gameData: any) => {
        const context = {
            dyingPlayer: gameData?.round?.dyingPlayer,
            gamePhase: gameData?.gamePhase,
            settledPlayerIds: Object.keys(this.settledRoles),
        }
        seats.forEach((seat) => {
            if (!seat?.id) return
            const player = this.findSeatPlayer(seat.id)
            if (!player) return
            player.setRoleId(resolveRoleId(seat.roleId, this.settledRoles[seat.id]))
            player.setHealthStatus(resolveHealthStatus(seat, context))
        })
        this.removeDeadSelections()
    }
    gamePlayCardHandler = (card: Card, reactionType: string) => {
        this.assertCanAct(this.selectTargetPlayers.map((player) => player.id))
        console.log('gamePlayCardHandler', card, reactionType)
        if (reactionType === 'AskDodgeEvent') {
            const playType = card.id ? 'inactive' : 'skip'
            const params = {
                cardId: card.id || '',
                playerId: this.me.id,
                targetPlayerId: '',
                playType: playType,
            }
            this.api.playCard(this.gameId, params)
            return
        }
        if (reactionType === 'AskPeachEvent') {
            const playType = card.id ? 'inactive' : 'skip'
            const params = {
                cardId: card.id,
                playerId: this.me.id,
                targetPlayerId: this.gameData.round?.dyingPlayer,
                playType: playType,
            }
            this.api.playCard(this.gameId, params)
            return
        }
        if (reactionType === 'AskKillEvent') {
            const playType = card.id ? 'inactive' : 'skip'
            const params = {
                cardId: card.id || '',
                playerId: this.me.id,
                targetPlayerId: this.gameData.round?.dyingPlayer || '',
                playType: playType,
            }
            this.api.playCard(this.gameId, params)
            return
        }
        if (reactionType === 'AskPlayWardEvent') {
            const playType = card.id ? 'active' : 'skip'
            const params = {
                cardId: card.id || '',
                playerId: this.me.id,
                playType: playType,
            }
            this.api.playWardCard(this.gameId, params)
            return
        }
        if (card.name === '借刀殺人') {
            const params = {
                playerId: this.me.id,
                targetPlayerId: this.selectTargetPlayers[0].id,
                cardId: card.id,
                playType: 'active',
            }
            this.api.playCard(this.gameId, params)
            this.seats.forEach((player) => player.setOutOfDistance(true))
            return
        }
        if (card.name === '決鬥' || card.name === '樂不思蜀') {
            const targetPlayer = this.selectTargetPlayers[0]
            if (card.name === '樂不思蜀' && isSnatchOrContentmentImmune(targetPlayer)) {
                this.me.showKillBlockedReason(qianXunBlockedReason(targetPlayer))
                return
            }
            const params = {
                playerId: this.me.id,
                targetPlayerId: this.selectTargetPlayers[0].id,
                cardId: card.id,
                playType: 'active',
            }
            this.api.playCard(this.gameId, params)
            this.selectTargetPlayers[0].setPlayerSelected(false)
            this.seats.forEach((player) => player.setOutOfDistance(false))
            this.selectTargetPlayers = []
            return
        }
        const params = {
            playerId: this.me.id,
            targetPlayerId: this.me.id,
            cardId: card.id,
            playType: 'active', //skip
        }
        this.api.playCard(this.gameId, params)
    }
    handleClickPlayer = (player: Player) => {
        // 陣亡角色不能被選為目標
        if (this.me.isDead?.() || player.isDead?.()) {
            killLog('warn', '死亡角色不可選取或操作', {
                playerId: this.me.id,
                targetPlayerId: player.id,
            })
            return
        }
        const handleHeavenlyDoubleHalberdTargetSelection = () => {
            const selectedIndex = this.selectTargetPlayers.findIndex((p) => p.id === player.id)
            if (selectedIndex >= 0) {
                player.setPlayerSelected(false)
                this.selectTargetPlayers.splice(selectedIndex, 1)
                this.me.updateKillTargetSelectionHint(this.selectTargetPlayers.length, 3, true)
                return true
            }
            if (this.selectTargetPlayers.length >= 3) {
                return true
            }
            player.setPlayerSelected(true, 'from')
            this.selectTargetPlayers.push(player)
            this.me.updateKillTargetSelectionHint(this.selectTargetPlayers.length, 3, true)
            return true
        }
        if (this.isSelectingKillOrDuelTarget()) {
            if (this.me.wuShengSubmission) return
            this.refreshKillOrDuelTargetSelection()
            if (isKillOrDuelImmune(player)) {
                if (this.me.removeSelectedKillOrDuelTarget(player)) return
                this.me.showKillBlockedReason(kongChengBlockedReason(player))
                return
            }
        }
        if (this.isSelectingSnatchOrContentmentTarget()) {
            this.refreshSnatchOrContentmentTargetSelection()
            if (isSnatchOrContentmentImmune(player)) {
                this.me.showKillBlockedReason(qianXunBlockedReason(player))
                return
            }
        }
        if (this.me.playerPick) {
            this.me.handlePlayerPickClick(player)
            return
        }
        if (this.me.qiXiMode) {
            this.me.handleQiXiTargetClick(player)
            return
        }
        if (this.me.guoSeMode) {
            if (
                (!this.me.selectedCard && !this.me.selectedConversionEquipmentId) ||
                player.isOutofDistance
            )
                return
            this.selectTargetPlayers.forEach((targetPlayer) => targetPlayer.setPlayerSelected(false))
            player.setPlayerSelected(true, 'from')
            this.selectTargetPlayers = [player]
            this.me.mainInstanceMap.checkModal?.setAlpha(1)
            return
        }
        if (this.me.wuShengMode) {
            this.me.handleWuShengTargetClick(player)
            return
        }
        if (this.me.viperSpearMode) {
            if (!player.isOutofDistance) {
                this.me.handleViperSpearTarget(player)
            }
            return
        }
        if (this.me.heavenlyDoubleHalberdMode) {
            if (
                !this.me.selectedCard ||
                this.me.selectedCard.name !== '殺' ||
                player.isOutofDistance
            ) {
                return
            }
            handleHeavenlyDoubleHalberdTargetSelection()
            return
        }
        if (!this.me.selectedCard || player.isOutofDistance) {
            killLog('warn', '點擊玩家被忽略：沒有選牌或目標超出距離', {
                clickedPlayerId: player.id,
                isOutofDistance: player.isOutofDistance,
                ...this.me.getDebugSnapshot(),
            })
            return
        }
        if (
            this.me.selectedCard.name === '殺' &&
            this.me.canTriggerHeavenlyDoubleHalberd(this.me.selectedCard)
        ) {
            // 保險：只要符合方天畫戟條件，永遠先進入多目標選擇模式，不能直接走一般殺流程。
            this.me.enableHeavenlyDoubleHalberdMode()
            handleHeavenlyDoubleHalberdTargetSelection()
            return
        }
        if (this.me.isKillLikeCard(this.me.selectedCard)) {
            const selectedIndex = this.selectTargetPlayers.findIndex((p) => p.id === player.id)
            if (selectedIndex >= 0) {
                player.setPlayerSelected(false)
                this.selectTargetPlayers.splice(selectedIndex, 1)
            } else {
                this.selectTargetPlayers.forEach((targetPlayer) =>
                    targetPlayer.setPlayerSelected(false),
                )
                player.setPlayerSelected(true, 'from')
                this.selectTargetPlayers = [player]
            }
            this.me.updateKillTargetSelectionHint(this.selectTargetPlayers.length, 1, false)
            this.me.mainInstanceMap.checkModal?.setAlpha(1)
            killLog('info', '殺 選擇目標', {
                clickedPlayerId: player.id,
                ...this.me.getDebugSnapshot(),
            })
            return
        }
        if (this.me.selectedCard.name === '過河拆橋' || this.me.selectedCard.name === '順手牽羊') {
            // 標準版：先出牌、問無懈；錦囊生效後後端才送 AskChooseDismantleCardEvent /
            // AskChooseSnatchCardEvent，那時才開選牌面板（見 MainPlayer.processEvent）
            this.seats.forEach((player) => player.setOutOfDistance(false))
            void this.playTargetAreaScroll(player.id)
            return
        }
        if (this.me.selectedCard?.name === '決鬥' || this.me.selectedCard?.name === '樂不思蜀') {
            // 清除前一個選擇的玩家邊匡
            if (this.selectTargetPlayers.length > 0) {
                this.selectTargetPlayers[0].setPlayerSelected(false)
            }
            player.setPlayerSelected(true, 'from')
            this.selectTargetPlayers = [player]
            this.me.mainInstanceMap.checkModal?.setAlpha(1)
            return
        }
        if (this.me.selectedCard?.name === '借刀殺人') {
            // 借刀殺人要依序選擇目標：先選持有武器者 B，再選 B 攻擊範圍內的殺目標 C
            if (this.selectTargetPlayers.length === 0) {
                this.selectBorrowedSwordBorrowedPlayer(player)
            } else {
                this.selectBorrowedSwordAttackTarget(player)
            }
        }
    }
    skipPlayCard = () => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            targetPlayerId: '',
            cardId: '',
            playType: 'skip', //skip
        }
        this.api.playCard(this.gameId, params)
    }
    finishAction = () => {
        this.assertCanAct()
        if (this.pendingRequest) return
        this.me.cancelActiveOperation?.()
        const params = {
            playerId: this.me.id,
        }
        this.api.finishAction(this.gameId, params)
    }
    discardCards = (cardIds: string[]) => {
        this.assertCanAct()
        // 後端會檢查呼叫者是不是目前回合的玩家（舊格式只送陣列，後端無法驗證是誰）
        const params = {
            playerId: this.me.id,
            cardIds,
        }
        this.api.discardCards(this.gameId, params)
    }
    useEquipmentEffect = (
        cardId: string,
        targetPlayerId: string,
        playType: EquipmentPlayType,
    ): Promise<unknown> => {
        this.assertCanAct([targetPlayerId])
        const params = {
            playerId: this.me.id,
            targetPlayerId,
            cardId,
            playType: playType,
        }
        return this.api.useEquipmentEffect(this.gameId, params)
    }
    chooseHorseCard = (cardId: string) => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            cardId,
        }
        this.api.chooseHorseCard(this.gameId, params)
    }
    activateYinYangSwords = (choice: 'ACTIVATE' | 'SKIP'): Promise<unknown> => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            choice,
        }
        return this.api.activateYinYangSwords(this.gameId, params)
    }
    useYinYangSwordsEffect = (
        choice: 'TARGET_DISCARDS' | 'ATTACKER_DRAWS',
        cardId: string,
    ): Promise<unknown> => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            choice,
            cardId,
        }
        return this.api.useYinYangSwordsEffect(this.gameId, params)
    }
    useGreenDragonCrescentBladeEffect = (
        choice: 'KILL' | 'SKIP',
        killCardId: string,
    ): Promise<unknown> => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            choice,
            killCardId,
        }
        return this.api.useGreenDragonCrescentBladeEffect(this.gameId, params)
    }
    useStonePiercingAxeEffect = (
        choice: 'DISCARD_TWO' | 'SKIP',
        discardCardIds: string[],
    ): Promise<unknown> => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            choice,
            discardCardIds,
        }
        return this.api.useStonePiercingAxeEffect(this.gameId, params)
    }
    useViperSpearKill = (targetPlayerId: string, discardCardIds: string[]) => {
        this.assertCanAct([targetPlayerId])
        const params = {
            playerId: this.me.id,
            targetPlayerId,
            discardCardIds,
        }
        return this.api.useViperSpearKill(this.gameId, params)
    }
    playActiveKill = (cardId: ThreeKingdomsCardIds, targetPlayerId: string) => {
        this.assertCanAct([targetPlayerId])
        const params = {
            playerId: this.me.id,
            targetPlayerId,
            cardId,
            playType: 'active' as PlayType,
        }
        killLog('info', '送出 playActiveKill API', params)
        return this.api
            .playCard(this.gameId, params)
            .then((res: any) => {
                killLog('info', 'playActiveKill API 成功', { status: res?.status, data: res?.data })
                return res
            })
            .catch((error: any) => {
                killLog('error', 'playActiveKill API 失敗', {
                    params,
                    message: error?.message,
                    status: error?.response?.status,
                    data: error?.response?.data,
                })
                throw error
            })
    }
    respondToBorrowedSword = (cardId: ThreeKingdomsCardIds, targetPlayerId: string) => {
        this.assertCanAct([targetPlayerId])
        const params = {
            playerId: this.me.id,
            targetPlayerId,
            cardId,
            playType: 'inactive' as PlayType,
        }
        return this.api.playCard(this.gameId, params)
    }
    declineBorrowedSword = () => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            targetPlayerId: '',
            cardId: '',
            playType: 'skip' as PlayType,
        }
        return this.api.playCard(this.gameId, params)
    }
    useHeavenlyDoubleHalberdKill = (cardId: ThreeKingdomsCardIds, targetPlayerIds: string[]) => {
        this.assertCanAct(targetPlayerIds)
        const params = {
            playerId: this.me.id,
            cardId,
            targetPlayerIds,
        }
        return this.api.useHeavenlyDoubleHalberdKill(this.gameId, params)
    }
    useJianXiongEffect = (choice: 'ACCEPT' | 'SKIP'): Promise<unknown> => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            choice,
        }
        return this.api.useJianXiongEffect(this.gameId, params)
    }
    useHuJiaEffect = (choice: 'ACCEPT' | 'DECLINE', cardId?: string | null) => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            choice,
            cardId,
        }
        return this.api.useHuJiaEffect(this.gameId, params)
    }
    useSkillEffect = (
        skillName: string,
        choice: string,
        cardIds?: string[],
        targetPlayerId?: string,
        targetPlayerIds?: string[],
    ) => {
        this.assertCanAct([...(targetPlayerIds || []), ...(targetPlayerId ? [targetPlayerId] : [])])
        const params = {
            playerId: this.me.id,
            skillName,
            choice,
            cardIds,
            targetPlayerId,
            ...(targetPlayerIds ? { targetPlayerIds } : {}),
        }
        const request = this.api.useSkillEffect(this.gameId, params)
        if (choice === 'ACCEPT' && ONCE_PER_TURN_SKILLS.includes(skillName)) {
            // 後端接受才算用過；失敗由呼叫端處理
            Promise.resolve(request).then(
                () => this.skillsUsedThisTurn.add(skillName),
                () => {},
            )
        }
        return request
    }
    // 出過河拆橋／順手牽羊（只出牌；要拆／拿哪張牌等後端生效詢問再選）
    playTargetAreaScroll = async (targetPlayerId: string) => {
        this.assertCanAct([targetPlayerId])
        const card = this.me.selectedCard
        if (!card) return
        const targetPlayer = this.findSeatPlayer(targetPlayerId)
        if (
            card.name === '順手牽羊' &&
            targetPlayer &&
            isSnatchOrContentmentImmune(targetPlayer)
        ) {
            this.me.showKillBlockedReason(qianXunBlockedReason(targetPlayer))
            return
        }
        const params = {
            playerId: this.me.id,
            targetPlayerId,
            cardId: card.id,
            playType: 'active', //skip
        }
        await this.api.playCard(this.gameId, params)
        this.assertCanAct([targetPlayerId])
        const player = this.seats.find((player) => player.id === targetPlayerId)
        if (player === undefined) return
        atkLine({
            endPoint: new Phaser.Math.Vector2(player.instance.x, player.instance.y),
            scene: this.scene,
        })
        this.me.selectedCard = null // 避免影響牌重整先設為null
        card.playCard()
    }
    // 過河拆橋生效後，指定要拆哪張牌（手牌給 index；裝備區／判定區給 cardId）
    useDismantleEffect = (
        targetPlayerId: string,
        cardId: ThreeKingdomsCardIds | undefined,
        targetCardIndex?: number,
    ) => {
        this.assertCanAct([targetPlayerId])
        const params = {
            currentPlayerId: this.me.id,
            targetPlayerId,
            cardId,
            targetCardIndex,
        }
        return this.api.useDismantleEffect(this.gameId, params)
    }
    // 順手牽羊生效後，指定要拿哪張牌（手牌給 index；裝備區給 cardId）
    useSnatchEffect = (
        targetPlayerId: string,
        cardId: ThreeKingdomsCardIds | undefined,
        targetCardIndex?: number,
    ) => {
        this.assertCanAct([targetPlayerId])
        const params = {
            currentPlayerId: this.me.id,
            targetPlayerId,
            cardId,
            targetCardIndex,
        }
        return this.api.useSnatchEffect(this.gameId, params)
    }
    chooseCardFromBountifulHarvest = (cardId: ThreeKingdomsCardIds) => {
        this.assertCanAct()
        const params = {
            playerId: this.me.id,
            cardId,
        }
        this.api.chooseCardFromBountifulHarvest(this.gameId, params)
    }
    async eventHandler(event: any, events: InteractionEvent[] = []) {
        console.log(event)
        const data = event.data
        switch (event.event) {
            case 'PlayCardEvent':
                if (data.playType === 'skip') {
                    return
                }
                // 借刀殺人特殊處理
                // 如果是自己出借刀殺人，收到event要再呼叫借刀殺人api
                const cardInfo = threeKingdomsCards[data.cardId as ThreeKingdomsCardIds]
                console.log(cardInfo, data.playerId, this.me.id)
                if (cardInfo.name === '借刀殺人' && data.playerId === this.me.id) {
                    if (
                        this.me.isDead?.() ||
                        this.selectTargetPlayers.length !== 2 ||
                        this.selectTargetPlayers.some((player) => player.isDead?.())
                    ) {
                        killLog('warn', '借刀殺人出牌回應已失效，停止送出效果', {
                            playerId: this.me.id,
                            targetPlayerIds: this.selectTargetPlayers.map((player) => player.id),
                        })
                        return
                    }
                    const params = {
                        currentPlayerId: this.me.id,
                        borrowedPlayerId: this.selectTargetPlayers[0].id,
                        attackTargetPlayerId: this.selectTargetPlayers[1].id,
                    }
                    this.api.useBorrowedSwordEffect(this.gameId, params)
                    const player1 = this.findSeatPlayer(this.selectTargetPlayers[0].id)
                    // 殺的目標可能是自己（不在 seats 裡）
                    const player2 = this.findSeatPlayer(this.selectTargetPlayers[1].id)
                    if (player1) player1.setPlayerSelected?.(false)
                    if (player2) player2.setPlayerSelected?.(false)
                    this.seats.forEach((p) => {
                        p.setOutOfDistance(false)
                    })
                    this.selectTargetPlayers = []
                    return
                }
                if (data.playerId === this.me.id) {
                    return
                }
                const player = this.seats.find((player) => player.id === data.playerId)
                if (player === undefined) return
                const playCard = new Card({
                    cardId: data.cardId,
                    x: player.instance.x,
                    y: player.instance.y,
                    scene: this.scene,
                })
                playCard.playCard({
                    effectName: playedCardEffectName(
                        events,
                        data.playerId,
                        data.cardId,
                        cardInfo.name,
                    ),
                })
                if (data.targetPlayerId === '') {
                    return
                }
                const startPoint = new Phaser.Math.Vector2(player.instance.x, player.instance.y)
                if (data.targetPlayerId == this.me.id) {
                    atkLine({
                        startPoint,
                        endPoint: new Phaser.Math.Vector2(400, 515),
                        scene: this.scene,
                    })
                    return
                }
                const targetPlayer = this.seats.find((player) => player.id === data.targetPlayerId)
                if (targetPlayer === undefined) return
                atkLine({
                    startPoint,
                    endPoint: new Phaser.Math.Vector2(
                        targetPlayer.instance.x,
                        targetPlayer.instance.y,
                    ),
                    scene: this.scene,
                })
                break
            case 'AskPlayEquipmentEffectEvent':
                // const data = {
                //     event: 'AskPlayEquipmentEffectEvent',
                //     data: {
                //         playerId: 'Tux',
                //         equipmentCardId: 'ES2015',
                //         equipmentCardName: '八卦陣',
                //     },
                //     message: '請問要否要發動裝備卡八卦陣的效果',
                // }
                // 詢問是否使用裝備牌的效果
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskChooseSnatchCardEvent':
            case 'AskChooseDismantleCardEvent':
                // 順手牽羊／過河拆橋（含奇襲）無懈結算後生效，請使用者選目標「當下」的一張牌
                // data: { playerId, targetPlayerId, cardId, handCardCount, equipmentCardIds, delayScrollCardIds }
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskChooseMountCardEvent':
                // const data = {
                //     chooseMountCardPlayerId: 'Scolley',
                //     targetPlayerId: 'YangJun',
                //     mountCardIds: ['ES5018', 'EH5044'],
                // }
                // 詢問是否使用裝備牌的效果
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskActivateYinYangSwordsEvent':
                // const data = {
                //     event: 'AskActivateYinYangSwordsEvent',
                //     data: {
                //         attackerPlayerId: 'attackerPlayerId',
                //         targetPlayerId: 'targetPlayerId',
                //     },
                //     message: '是否發動雌雄雙股劍效果？',
                // }
                // 詢問攻擊者是否發動雌雄雙股劍效果
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskYinYangSwordsEffectEvent':
                // const data = {
                //     event: 'AskYinYangSwordsEffectEvent',
                //     data: {
                //         targetPlayerId: 'targetPlayerId',
                //         attackerPlayerId: 'attackerPlayerId',
                //     },
                //     message: '請選擇是否棄一張手牌或讓攻擊者摸牌',
                // }
                // 詢問雌雄雙股劍效果
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskGreenDragonCrescentBladeEffectEvent':
                // const data = {
                //     event: 'AskGreenDragonCrescentBladeEffectEvent',
                //     data: {
                //         attackerPlayerId: 'Scolley',
                //         targetPlayerId: 'Tux',
                //     },
                //     message: '青龍偃月刀效果：是否要再出一張殺',
                // }
                // 詢問攻擊者是否發動青龍偃月刀效果
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskStonePiercingAxeEffectEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskJianXiongEffectEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskSkillEffectEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskHuJiaEffectEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskPlayWardEvent':
                // {
                //     "event": "AskPlayWardEvent",
                //     "data": {
                //         "wardTriggerPlayerId": "Dino",
                //         "wardTriggerCardId": "SS7007",
                //         "targetPlayerIds": [
                //             "YangJun"
                //         ]
                //     },
                //     "message": "請選擇是否要出無懈可擊"
                // }
                this.me.processEvent(event)
                break
            case 'UseEquipmentEffectViewModel':
                // {
                //     "event": "UseEquipmentEffectViewModel",
                //     "data": {
                //         "drawCardId": "EH5044",
                //         "success": true
                //     },
                //     "message": "發動效果"
                // }
                // 不用自己要求出閃
                // if (!data.success && this.me.reactionType === 'askPlayEquipmentEffect') {
                //     // 效果發動失敗時重新要求出閃
                //     this.me.askReaction('askDodge')
                // }
                if (data.success && this.me.reactionType === 'askPlayEquipmentEffect') {
                    // 效果成功時清除反應狀態
                    this.me.reactionType = ''
                    this.me.reactionMode = false
                }
                break
            case 'DrawCardEvent':
                // 由遊戲狀態中的手牌來判斷抽牌
                // if (data.drawCardPlayerId === this.me.id) {
                //     data.cards.forEach((cardId: ThreeKingdomsCardIds) => {
                //         this.me.addHandCard(cardId)
                //     })
                //     // this.me.addHandCard('EH5044')
                //     this.me.arrangeCards()
                //     return
                // }
                // this.addHandCardsToPlayer(data.drawCardPlayerId, data.size)
                break
            case 'NotifyDiscardEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.cancelActiveOperation?.()
                    this.me.askDiscardCards(data.discardCount)
                }
                break
            case 'StonePiercingAxeTriggerEvent': {
                const allPlayers = [...this.seats, this.me]
                const attacker = allPlayers.find((player) => player.id === data.attackerPlayerId)
                const target = allPlayers.find((player) => player.id === data.targetPlayerId)
                if (this.hintInstance) {
                    const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                    hintText?.setText(
                        `${attacker?.general?.name || data.attackerPlayerId} 發動貫石斧，對 ${
                            target?.general?.name || data.targetPlayerId
                        } 強制命中`,
                    )
                    this.hintInstance.setAlpha(1)
                    this.scene.tweens.killTweensOf(this.hintInstance)
                    this.scene.tweens.add({
                        targets: this.hintInstance,
                        alpha: 0,
                        duration: 1200,
                        delay: 1000,
                        ease: 'Power2',
                    })
                }
                break
            }
            case 'BlackPommelEffectEvent': {
                const allPlayers = [...this.seats, this.me]
                const attacker = allPlayers.find((player) => player.id === data.attackerPlayerId)
                const target = allPlayers.find((player) => player.id === data.targetPlayerId)
                if (this.hintInstance) {
                    const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                    hintText?.setText(
                        `${attacker?.general?.name || data.attackerPlayerId} 發動青虹劍，對 ${
                            target?.general?.name || data.targetPlayerId
                        } 的此殺無視防具`,
                    )
                    this.hintInstance.setAlpha(1)
                    this.scene.tweens.killTweensOf(this.hintInstance)
                    this.scene.tweens.add({
                        targets: this.hintInstance,
                        alpha: 0,
                        duration: 1200,
                        delay: 1000,
                        ease: 'Power2',
                    })
                }
                break
            }
            case 'ViperSpearKillTriggerEvent': {
                const allPlayers = [...this.seats, this.me]
                const attacker = allPlayers.find((player) => player.id === data.attackerPlayerId)
                const target = allPlayers.find((player) => player.id === data.targetPlayerId)
                if (this.hintInstance) {
                    const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                    hintText?.setText(
                        `${attacker?.general?.name || data.attackerPlayerId} 發動丈八蛇矛，視為對 ${
                            target?.general?.name || data.targetPlayerId
                        } 出殺`,
                    )
                    this.hintInstance.setAlpha(1)
                    this.scene.tweens.killTweensOf(this.hintInstance)
                    this.scene.tweens.add({
                        targets: this.hintInstance,
                        alpha: 0,
                        duration: 1200,
                        delay: 1000,
                        ease: 'Power2',
                    })
                }
                break
            }
            case 'HeavenlyDoubleHalberdKillTriggerEvent': {
                const allPlayers = [...this.seats, this.me]
                const attacker = allPlayers.find((player) => player.id === data.attackerPlayerId)
                const targetPlayerIds: string[] = data.targetPlayerIds || []
                const targetNames = targetPlayerIds
                    .map((id) => allPlayers.find((player) => player.id === id)?.general?.name || id)
                    .join('、')
                if (this.hintInstance) {
                    const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                    hintText?.setText(
                        `${
                            attacker?.general?.name || data.attackerPlayerId
                        } 發動方天畫戟，對 ${targetNames} 出殺`,
                    )
                    this.hintInstance.setAlpha(1)
                    this.scene.tweens.killTweensOf(this.hintInstance)
                    this.scene.tweens.add({
                        targets: this.hintInstance,
                        alpha: 0,
                        duration: 1200,
                        delay: 1000,
                        ease: 'Power2',
                    })
                }
                if (!attacker) break
                const startPoint = new Phaser.Math.Vector2(attacker.instance.x, attacker.instance.y)
                targetPlayerIds.forEach((targetPlayerId) => {
                    const target = allPlayers.find((player) => player.id === targetPlayerId)
                    if (!target) return
                    atkLine({
                        startPoint,
                        endPoint: new Phaser.Math.Vector2(target.instance.x, target.instance.y),
                        scene: this.scene,
                    })
                })
                break
            }
            case 'PlayerDamagedEvent':
                // 血量直接從data更新
                // const damage = data.from - data.to
                // if (damage <= 0) return
                // const damagedPlayer =
                //     this.seats.find((player) => player.id === data.playerId) || this.me
                // damagedPlayer.hpChange(-damage)
                break
            case 'PeachEvent':
                // 血量直接從data更新
                // const healHp = data.to - data.from
                // const healedPlayer =
                //     this.seats.find((player) => player.id === data.playerId) || this.me
                // healedPlayer.hpChange(healHp)
                break
            case 'AskPeachEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskKillEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'BorrowedSwordEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'AskDodgeEvent':
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'BountifulHarvestEvent':
                // 五穀豐登選牌
                // {
                //     "event": "BountifulHarvestEvent",
                //     "data": {
                //         "nextChoosingPlayerId": "YangJun",
                //         "assignmentCardIds": [
                //             "SDA079",
                //             "EH5044",
                //             "SS6006",
                //             "SCA053"
                //         ]
                //     },
                //     "message": "輪到 諸葛亮 選牌"
                // }
                if (this.isEventAskingMe(event)) {
                    this.me.processEvent(event)
                }
                break
            case 'SettlementEvent': {
                // 陣亡結算：標陣亡並亮出身分（舊版後端座位資料不會公開死者身分）
                if (!data?.playerId) break
                this.settledRoles[data.playerId] = data.role || ''
                const player = this.findSeatPlayer(data.playerId)
                if (player) {
                    player.setRoleId(resolveRoleId('', data.role))
                    player.setHealthStatus('DEATH')
                    this.removeDeadSelections()
                }
                break
            }
            case 'GameOverEvent':
                if (this.hintInstance) {
                    const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                    hintText?.setText(`遊戲結束！${data.winners.join(',')}獲得勝利！`)
                    this.hintInstance.setAlpha(1)
                }
                break
            default:
                break
        }
    }
    addHandCardsToPlayer = (playerId: string, number = 2) => {
        const player = this.seats.find((player) => player.id == playerId)
        if (player === null || player === undefined) return
        const rectangles = []
        for (let i = number - 1; i > 0; i--) {
            const rectangle = this.scene.add.rectangle(-20 * i - 40, 0, 20, 150, 0xdddddd)
            rectangle.setStrokeStyle(2, 0x000000)
            rectangles.push(rectangle)
        }
        const rectangle = this.scene.add.rectangle(0, 0, 100, 150, 0xdddddd)
        rectangle.setStrokeStyle(2, 0x000000)
        const text = this.scene.add.text(0, 0, '三國殺', {
            fontSize: '24px',
            color: '#000000',
        })
        text.setOrigin(0.5)
        const container = this.scene.add.container(0, 0, [...rectangles, rectangle, text])
        container.setPosition(400, 300)
        this.scene.tweens.add({
            targets: container,
            x: player.instance.x,
            y: player.instance.y,
            duration: 500, // 持續時間（毫秒）
            ease: 'Power2',
            onComplete: () => {
                this.scene.tweens.add({
                    targets: container,
                    alpha: 0,
                    duration: 200, // 持續時間（毫秒）
                    ease: 'sine',
                    onComplete: () => {
                        container.destroy()
                    },
                })
            },
        })
    }
    makeTurn = (playerId: string) => {
        // this.me.endTurn()
        // this.me.startTurn()
        // const player = this.seats.find((player) => player.id == playerId) || this.me
        // player.startTurn()
        // this.seats.forEach((player) => {
        //     if (player.id !== playerId) player.endTurn()
        // })
        // if (this.me?.id == playerId) {
        //     this.me.startTurn()
        // }
        // const player = this.seats.find((player) => player.id == playerId)
        // if (player === null || player === undefined) return
        // player.startTurn()
        // this.seats.forEach((player) => {
        //     if (player.id !== playerId) {
        //         player.endTurn()
        //     }
        // })
    }
    createMe({ me, myCards }: { me: any; myCards: ThreeKingdomsCardIds[] }) {
        this.me = new MainPlayer({
            ...me,
            handleClickPlayer: this.handleClickPlayer,
            gamePlayCardHandler: this.gamePlayCardHandler,
            discardCardsAction: this.discardCards,
            x: 690,
            y: 490,
            scene: this.scene,
            seats: this.seats,
            game: this,
        })
        this.me.createInstance()
        myCards.forEach((cardId) => this.me.addHandCard(cardId))
        this.me.arrangeCards()
    }
    updatePlayerData = (players: any[]) => {
        players.forEach((player) => {
            const targetPlayer = this.seats.find((p) => p.id === player.id)
            if (targetPlayer === undefined) {
                if (player.id === this.me.id) {
                    this.me.updatePlayerData(player)
                }
                return
            }
            targetPlayer.updatePlayerData(player)
        })
        this.refreshKillOrDuelTargetSelection()
        this.refreshSnatchOrContentmentTargetSelection()
    }
    updateGameData = (gameData: any) => {
        if (gameData.seats) {
            this.updatePlayerData(gameData.seats)
            this.refreshSeatHealth(gameData.seats, gameData)
        }
        // if (gameData.round) {
        //     if (this.gameData.round?.currentRoundPlayer !== gameData.round?.currentRoundPlayer) {
        //         // 顯示誰的回合
        //         const player = [...this.seats, this.me].find(
        //             (player) => player.id == gameData.round.currentRoundPlayer,
        //         )
        //         if (player) player.startTurn()
        //         // 關閉其他玩家的回合
        //         // debugger
        //         const endTurnPlayer = [...this.seats, this.me].find(
        //             (player) => player.id == this.gameData.round?.currentRoundPlayer,
        //         )
        //         if (endTurnPlayer) endTurnPlayer.endTurn()
        //     }
        // }
        const wasMyTurn = this.gameData?.round?.currentRoundPlayer === this.me.id
        this.gameData = gameData
        this.pendingRequest = null
        if (gameData.round?.currentRoundPlayer !== this.me.id) {
            // 輪到別人的回合 → 每回合限一次的技能重新計算
            this.skillsUsedThisTurn.clear()
            // 按了「結束回合」、回應還沒回來時又選的牌也收掉，不然別人回合裡點到玩家就會送出
            if (wasMyTurn) this.me.cancelActiveOperation?.()
        }
    }
    // 分派詢問與清理安全網共用同一份接收者判斷。
    isEventAskingMe = (event: InteractionEvent | null | undefined): boolean => {
        if (this.me.isDead?.()) return false
        const data = event?.data || {}
        const meId = this.me.id
        switch (event?.event) {
            case 'AskPlayWardEvent':
                return true
            case 'NotifyDiscardEvent':
                return (
                    data.discardPlayerId === meId &&
                    typeof data.discardCount === 'number' &&
                    data.discardCount > 0
                )
            default: {
                const name = event?.event || ''
                if (!Object.prototype.hasOwnProperty.call(interactionReceivers, name)) return false
                return data[interactionReceivers[name]] === meId
            }
        }
    }
    // 每收到一批事件就更新：有人被問無懈可擊 → 等待中；只有「放棄無懈」→ 還有其他人沒回應，維持原狀
    trackWardWaiting = (events: InteractionEvent[]): boolean => {
        const isAsking = events.some(
            ({ event }) => event === 'WaitForWardEvent' || event === 'AskPlayWardEvent',
        )
        const onlySkipped =
            events.length > 0 && events.every(({ event }) => event === 'SkipWardEvent')
        if (!onlySkipped) this.waitingForWard = isAsking
        return this.waitingForWard
    }
    // 現在能不能主動出牌、發動技能或結束回合
    canActOnMyTurn = (): boolean => {
        const round = this.gameData?.round
        if (this.waitingForWard || this.pendingRequest) return false
        if (!round?.roundPhase) return true
        return (
            round.roundPhase === 'Action' &&
            round.currentRoundPlayer === this.me.id &&
            round.activePlayer === this.me.id
        )
    }
    // 安全網：整批事件處理完後，若是自己的出牌階段且這批沒有任何詢問自己的事件，
    // 清掉 MainPlayer 上先前詢問殘留的 event / reaction / discard 狀態（避免國色等技能被誤擋）
    clearStaleStateOnMyActionPhase = (events: InteractionEvent[]) => {
        this.latestEventBatch = events
        const round = this.gameData?.round
        const meId = this.me.id
        if (!round || round.roundPhase !== 'Action') return
        if (round.currentRoundPlayer !== meId || round.activePlayer !== meId) return
        if (events.some((event) => this.isEventAskingMe(event))) return
        const unknownAsks = events.filter(
            ({ event }) =>
                event?.startsWith('Ask') &&
                event !== 'AskPlayWardEvent' &&
                !Object.prototype.hasOwnProperty.call(interactionReceivers, event),
        )
        if (unknownAsks.length > 0) {
            killLog('warn', '未知詢問事件，暫停清理互動狀態', unknownAsks)
            return
        }
        this.me.clearStaleInteractionState()
    }
    clearStaleStateAfterResponse = (event: { event: string; data?: unknown }) => {
        // 只排除已成功回應的詢問，仍保護最新批次的其他詢問與強制棄牌。
        this.clearStaleStateOnMyActionPhase(
            this.latestEventBatch.filter(
                (item) => item.event !== event.event || item.data !== event.data,
            ),
        )
    }
    getActivePlayer = () => {
        return this.gameData.round?.activePlayer || this.gameData.round?.currentRoundPlayer
    }
    getAliveSeats = () => {
        return [...this.seats, this.me].filter((player) => player && !player.isDead?.() && player.hp > 0)
    }
    getSeatDistance = (player: Player, targetPlayer: Player) => {
        if (player.isDead?.() || targetPlayer.isDead?.() || player.hp <= 0 || targetPlayer.hp <= 0)
            return Number.POSITIVE_INFINITY
        const seats = this.getAliveSeats()
        const playerIndex = seats.findIndex((seat) => seat.id === player.id)
        const targetIndex = seats.findIndex((seat) => seat.id === targetPlayer.id)
        if (playerIndex === -1 || targetIndex === -1) return Number.POSITIVE_INFINITY
        const seatDistance = Math.abs(playerIndex - targetIndex)
        return Math.min(seatDistance, seats.length - seatDistance)
    }
    // 能否對 targetPlayer 出殺：在攻擊範圍內，且不受空城保護（所有出殺選目標都走這裡）
    canAttack = (
        player: Player,
        targetPlayer: Player,
        excludedEquipmentId?: ThreeKingdomsCardIds | null,
    ) =>
        !isKillOrDuelImmune(targetPlayer) &&
        this.isInAttackRange(player, targetPlayer, excludedEquipmentId)
    isInAttackRange = (
        player: Player,
        targetPlayer: Player,
        excludedEquipmentId?: ThreeKingdomsCardIds | null,
    ) => {
        // 計算兩者的距離，死亡玩家不佔用距離
        let distance = this.getSeatDistance(player, targetPlayer)
        if (!Number.isFinite(distance)) return false
        if (targetPlayer.equipments[2]) distance += 1
        if (player.equipments[3] && player.equipments[3] !== excludedEquipmentId) {
            distance -= 1
        }
        if (player.hasHorseSkill()) distance -= 1
        if (player.equipments[0] && player.equipments[0] !== excludedEquipmentId) {
            // 考慮武器攻擊距離
            const weaponCard = threeKingdomsCards[player.equipments[0]]
            const weaponFeature = weaponFeatures[weaponCard.name]
            if (weaponFeature?.attackDistance) {
                distance -= weaponFeature.attackDistance - 1
            }
        }
        return distance <= 1
    }
    isSelectingSnatchOrContentmentTarget = () => {
        const me = this.me
        if (!me || me.event || me.playerPick || me.qiXiMode || me.wuShengMode) return false
        if (me.guoSeMode) return !!(me.selectedCard || me.selectedConversionEquipmentId)
        return me.selectedCard?.name === '順手牽羊' || me.selectedCard?.name === '樂不思蜀'
    }
    refreshSnatchOrContentmentTargetSelection = () => {
        if (!this.isSelectingSnatchOrContentmentTarget()) return
        const isSnatch = !this.me.guoSeMode && this.me.selectedCard?.name === '順手牽羊'
        this.seats.forEach((player) =>
            player.setOutOfDistance(
                isSnatch
                    ? player.id === this.me.id ||
                          isSnatchOrContentmentImmune(player) ||
                          // 奇才（黃月英）：順手牽羊無距離限制，只排除陣亡者
                          (this.me.hasQiCaiSkill?.() ? player.hp <= 0 : !this.canSnatch(this.me, player))
                    : isSnatchOrContentmentImmune(player),
            ),
        )
    }
    // 目前是否正在選「殺」或「決鬥」的目標（空城的諸葛亮在這些情境不能被選）
    isSelectingKillOrDuelTarget = () => {
        const me = this.me
        if (!me) return false
        if (me.playerPick) return !!me.playerPick.targetsKill
        if (me.qiXiMode || me.guoSeMode) return false
        if (me.event) return false
        if (me.wuShengMode || me.viperSpearMode || me.heavenlyDoubleHalberdMode) return true
        const card = me.selectedCard
        if (!card) return false
        if (card.name === '決鬥' || me.isKillLikeCard(card)) return true
        // 借刀殺人：選完 B 之後在選殺的目標 C
        return card.name === '借刀殺人' && this.selectTargetPlayers.length >= 1
    }
    refreshKillOrDuelTargetSelection = () => {
        if (!this.isSelectingKillOrDuelTarget()) return
        const me = this.me
        const pick = me.playerPick
        if (pick) {
            if (pick.getCandidates) pick.candidates = pick.getCandidates()
            this.seats.forEach((player) =>
                player.setOutOfDistance(
                    isKillOrDuelImmune(player) ||
                        !pick.candidates.some((candidate) => candidate.id === player.id),
                ),
            )
            return
        }
        const borrowedPlayer =
            me.selectedCard?.name === '借刀殺人' ? this.selectTargetPlayers[0] : undefined
        this.seats.forEach((player) => {
            const selectable = borrowedPlayer
                ? player.id !== borrowedPlayer.id && this.canAttack(borrowedPlayer, player)
                : me.wuShengMode
                  ? me.canAttackWithWuSheng(player)
                  : me.selectedCard?.name === '決鬥'
                    ? !player.isDead() && !isKillOrDuelImmune(player)
                    : this.canAttack(me, player)
            player.setOutOfDistance(!selectable)
        })
    }
    // 借刀殺人的殺目標 C：存活、不是 B 本人、在 B 的攻擊範圍內。
    // 出借刀者自己也可以（標準版 FAQ：借刀殺人的使用者可以指定自己為殺的目標）
    getBorrowedSwordAttackTargets = (borrowedPlayer: Player): Player[] =>
        this.getAliveSeats().filter(
            (player) => player.id !== borrowedPlayer.id && this.canAttack(borrowedPlayer, player),
        )
    // 可點選為 B 的角色：存活的其他角色、裝備區有武器
    canSelectAsBorrowedPlayer = (player: Player) =>
        player.id !== this.me?.id && !player.isDead?.() && !!player.equipments?.[0]
    // 真正能被借刀的 B：還要攻擊範圍內至少有一名合法的 C（否則後端也會拒絕）
    canBeBorrowedSwordTarget = (player: Player) =>
        this.canSelectAsBorrowedPlayer(player) &&
        this.getBorrowedSwordAttackTargets(player).length > 0
    // 選牌時：有武器的其他角色可點（點了才判斷有沒有可攻擊的角色）
    markBorrowedSwordCandidates = () => {
        this.seats.forEach((player) =>
            player.setOutOfDistance(!this.canSelectAsBorrowedPlayer(player)),
        )
        return this.seats.some((player) => this.canSelectAsBorrowedPlayer(player))
    }
    clearBorrowedSwordSelection = () => {
        this.selectTargetPlayers.forEach((player) => player.setPlayerSelected?.(false))
        this.selectTargetPlayers = []
        this.me.mainInstanceMap.confirmModal?.setAlpha(0)
    }
    selectBorrowedSwordBorrowedPlayer = (player: Player) => {
        if (!this.canSelectAsBorrowedPlayer(player)) return
        // 選了 B 就先算出 C 的候選；沒有任何人可攻擊 → 提示「無法攻擊」，不送任何請求、牌留在手上
        if (!this.canBeBorrowedSwordTarget(player)) {
            // 範圍內只有空城的諸葛亮時一併說明原因
            const kongChengInRange = this.getAliveSeats().find(
                (p) =>
                    p.id !== player.id && isKillOrDuelImmune(p) && this.isInAttackRange(player, p),
            )
            this.me.showKillBlockedReason(
                `${player.general?.name || player.id} 攻擊範圍內沒有可以攻擊的角色，無法攻擊。` +
                    (kongChengInRange ? kongChengBlockedReason(kongChengInRange) : ''),
            )
            return
        }
        const attackTargets = this.getBorrowedSwordAttackTargets(player)
        player.setPlayerSelected(true, 'from')
        this.selectTargetPlayers = [player]
        // 只有 B 攻擊範圍內的角色可以被選為殺的目標
        this.seats.forEach((p) => {
            if (p.id === player.id) return
            p.setOutOfDistance(!attackTargets.some((target) => target.id === p.id))
        })
        // 自己的頭像不在座位上不能點：B 能殺到自己時另外詢問是否指定自己
        if (attackTargets.some((target) => target.id === this.me.id)) {
            const hasOtherTargets = attackTargets.some((target) => target.id !== this.me.id)
            const borrowedName = player.general?.name || player.id
            this.me.useConfirmModal({
                message: hasOtherTargets
                    ? `要指定自己為 ${borrowedName} 殺的目標嗎？也可以改點選其他角色。`
                    : `${borrowedName} 攻擊範圍內只有你，要指定自己為殺的目標嗎？`,
                confirmText: '指定自己',
                cancelText: hasOtherTargets ? '選其他角色' : '取消',
                handleConfirm: () => {
                    this.me.mainInstanceMap.confirmModal?.setAlpha(0)
                    this.selectBorrowedSwordAttackTarget(this.me)
                },
                handleCancel: () => {
                    this.me.mainInstanceMap.confirmModal?.setAlpha(0)
                    if (!hasOtherTargets) {
                        this.clearBorrowedSwordSelection()
                        this.markBorrowedSwordCandidates()
                    }
                },
            })
        }
    }
    selectBorrowedSwordAttackTarget = (player: Player) => {
        const borrowedPlayer = this.selectTargetPlayers[0]
        if (!borrowedPlayer || player.id === borrowedPlayer.id) return
        if (!this.getBorrowedSwordAttackTargets(borrowedPlayer).some((p) => p.id === player.id))
            return
        // 直接點了其他角色：收起「指定自己」的詢問；重選殺的目標時換掉前一個
        this.me.mainInstanceMap.confirmModal?.setAlpha(0)
        this.selectTargetPlayers.slice(1).forEach((p) => p.setPlayerSelected?.(false))
        player.setPlayerSelected?.(true, 'to')
        this.selectTargetPlayers = [borrowedPlayer, player]
        this.me.mainInstanceMap.checkModal?.setAlpha(1)
    }
    canSnatch = (player: Player, targetPlayer: Player) => {
        if (isSnatchOrContentmentImmune(targetPlayer)) return false
        let distance = this.getSeatDistance(player, targetPlayer)
        if (!Number.isFinite(distance)) return false
        if (targetPlayer.equipments[2]) distance += 1
        if (player.equipments[3]) distance -= 1
        if (player.hasHorseSkill()) distance -= 1
        return distance <= 1
    }
}
