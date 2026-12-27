import { Card, Player, BattleScene } from './index'
import threeKingdomsCardsJson from '~/assets/cards.json'
import { atkLine } from '../utils/drawing'
import { roleMap, suits, ranks } from '~/src/utils/domain'
import weaponFeaturesJson from '~/assets/weaponFeatures.json'
import type {
    DelayScroll,
    ThreeKingdomsCardIds,
    ThreeKingdomsGeneralIds,
    ThreeKingdomsCard,
    WeaponFeature,
} from '~/src/types'
import type { HealthStatus } from '~/src/utils/seatHealth'
import Game from './Game'
import { handleAskSkillEffectEvent } from '../events/askSkillEffectEvent'
import { killLog } from '../utils/killDebug'
import { isKillOrDuelImmune, kongChengBlockedReason } from '~/src/utils/kongCheng'
import { isSnatchOrContentmentImmune, qianXunBlockedReason } from '~/src/utils/qianXun'
import { isAxiosError } from 'axios'
import { bindCardTooltip } from '~/src/utils/cardTooltip'
import { bindSkillTooltip } from '~/src/utils/skillTooltip'

const threeKingdomsCards: { [key in ThreeKingdomsCardIds]: ThreeKingdomsCard } =
    threeKingdomsCardsJson as { [key in ThreeKingdomsCardIds]: ThreeKingdomsCard }
const weaponFeatures: { [key: string]: WeaponFeature } = weaponFeaturesJson
export type SuitName = 'SPADE' | 'HEART' | 'DIAMOND' | 'CLUB'
const SUIT_OPTIONS: { suit: SuitName; symbol: string; color: string }[] = [
    { suit: 'SPADE', symbol: suits.spade.symbol, color: suits.spade.color },
    { suit: 'HEART', symbol: suits.heart.symbol, color: suits.heart.color },
    { suit: 'DIAMOND', symbol: suits.diamond.symbol, color: suits.diamond.color },
    { suit: 'CLUB', symbol: suits.club.symbol, color: suits.club.color },
]
export default class MainPlayer extends Player {
    handCards: Card[] = []
    selectedCard: Card | null = null
    selectedWeapon: ThreeKingdomsCardIds | null = null
    seats: Player[] = []
    gamePlayCardHandler: any = () => {}
    discardMode: boolean = false
    reactionMode: boolean = false
    reactionType: string = ''
    discardCount: number = 0
    discardCards: Card[] = []
    discardCardsAction: ([]) => void = ([]) => {}
    viperSpearMode: boolean = false
    viperSpearTarget: Player | null = null
    heavenlyDoubleHalberdMode: boolean = false
    guoSeMode: boolean = false
    guoSeButton?: Phaser.GameObjects.Container
    kuRouButton?: Phaser.GameObjects.Container
    fanJianButton?: Phaser.GameObjects.Container
    jieYinButton?: Phaser.GameObjects.Container
    zhiHengButton?: Phaser.GameObjects.Container
    zhiHengSubmitting: boolean = false
    jieYinSubmitting: boolean = false
    renDeButton?: Phaser.GameObjects.Container
    jiJiangButton?: Phaser.GameObjects.Container
    longDanMode: boolean = false
    longDanButton?: Phaser.GameObjects.Container
    wuShengMode: boolean = false
    wuShengButton?: Phaser.GameObjects.Container
    wuShengSubmission: object | null = null
    qiXiMode: boolean = false
    qiXiButton?: Phaser.GameObjects.Container
    qiXiSubmission: object | null = null
    playerPick: {
        candidates: Player[]
        selected: Player | null
        // 多選（maxSelections > 1，如突襲最多兩名）時使用；單選維持 selected
        selectedList: Player[]
        maxSelections: number
        onConfirm: (player: Player) => void
        onConfirmMany?: (players: Player[]) => void
        onCancel: () => void
        // 選的是殺的目標（激將、流離）：空城的諸葛亮點了要提示原因
        targetsKill?: boolean
        getCandidates?: () => Player[]
    } | null = null
    weaponActionBorder?: Phaser.GameObjects.Graphics
    weaponHitArea?: Phaser.GameObjects.Rectangle
    // 轉化技（國色…）可選裝備區的牌當來源：選中的裝備 id 與裝備欄上的點擊區
    selectedConversionEquipmentId: ThreeKingdomsCardIds | null = null
    conversionEquipmentOverlays: Phaser.GameObjects.GameObject[] = []
    mainInstanceMap: { [key: string]: Phaser.GameObjects.Container } = {}
    modalCardAlphas: Map<Card, number> = new Map()
    event: string = ''
    eventData: any = null
    pendingEventResponse: object | null = null
    responseFailureNotice?: Phaser.GameObjects.Text
    blockedReasonCount: number = 0
    confirmModalBaseFontSize: number = 32
    confirmModalMinFontSize: number = 20
    confirmModalMaxLines: number = 4
    constructor({
        id,
        generral,
        generalId,
        roleId,
        hp,
        hand,
        equipments,
        delayScrolls,
        handleClickPlayer,
        gamePlayCardHandler,
        discardCardsAction,
        x,
        y,
        scene,
        seats,
        game,
    }: {
        id: string
        generral: string
        generalId: ThreeKingdomsGeneralIds
        roleId: keyof typeof roleMap
        hp: number
        hand: {
            size: number
            cardIds: string[]
        }
        equipments: ThreeKingdomsCardIds[]
        delayScrolls: DelayScroll[]
        handleClickPlayer: any
        gamePlayCardHandler: any
        discardCardsAction: ([]) => void
        x: number
        y: number
        scene: BattleScene
        seats: any
        game: Game
    }) {
        super({
            id,
            generral,
            generalId,
            roleId,
            hp,
            hand,
            equipments,
            delayScrolls,
            handleClickPlayer,
            x,
            y,
            scene,
            game,
        })
        this.seats = seats
        this.gamePlayCardHandler = gamePlayCardHandler
        this.discardCardsAction = discardCardsAction
        this.mainInstanceMap = {}
        // this.createMainPlayerInstance({ baseX: x, baseY: y, scene })
    }
    createInstance() {
        super.createInstance()
        const baseX = this.x
        const baseY = this.y
        const scene = this.scene
        // const idText = scene.add.text(0, -80, this.id, {
        //     fontSize: '24px',
        //     color: '#000000',
        // })
        // const generralText = scene.add.text(0, -40, this.general.name, {
        //     fontSize: '20px',
        //     color: '#000',
        // })
        // const roleText = scene.add.text(0, 0, roleMap[this.roleId] || '?', {
        //     fontSize: '20px',
        //     color: '#000',
        // })
        // // const hpText = scene.add.text(0, 40, `血量: ${this.hp}`, {
        // //     fontSize: '20px',
        // //     color: '#000',
        // // })
        // const equipmentNames = this.equipments
        //     .filter((equipmentId) => equipmentId)
        //     .map((equipmentId) => {
        //         const equipment = threeKingdomsCards[equipmentId]
        //         return equipment.name
        //     })
        //     .join(', ')
        // const equipmentText = scene.add.text(0, 70, `裝備: ${equipmentNames}`, {
        //     fontSize: '20px',
        //     color: '#000',
        // })
        // // 設置文字位置在矩形中心
        // const texts = [idText, generralText, roleText, equipmentText]
        // texts.forEach((text) => {
        //     text.setOrigin(0.5)
        // })
        // // 將矩形和文字添加到容器中，以便一起操作
        // const container = scene.add.container(0, 0, [
        //     rectangle,
        //     idText,
        //     roleText,
        //     generralText,
        //     // hpText,
        //     equipmentText,
        // ])

        // // 設置容器位置在遊戲場景中心
        // container.setPosition(baseX, baseY)
        // this.instance = container
        // this.scene = scene
        // // return container
        // rectangle.setInteractive()
        // rectangle.on('pointerdown', () => {
        //     this.handleClickPlayer(this)
        // })
        // 棄牌按鈕
        const checkbtn = scene.add.rectangle(0, 80, 100, 40, 0x00ff00)
        checkbtn.setInteractive()
        const checkText = scene.add.text(0, 80, '棄牌', {
            fontSize: '20px',
            color: '#000',
        })
        checkText.setOrigin(0.5)
        const checkContainer = scene.add.container(0, 0, [checkbtn, checkText])
        checkContainer.setPosition(baseX, baseY - 220)
        checkContainer.setAlpha(0)
        this.checkBtnInstance = checkContainer
        checkbtn.on('pointerdown', () => {
            if (this.ignoreDeadInteraction('棄牌')) return
            if (this.discardMode) {
                if (this.discardCards.length < this.discardCount) return
                if (this.viperSpearMode) {
                    this.submitViperSpearKill()
                    return
                }
                this.discardMode = false
                this.discardCardsAction(this.discardCards.map((card) => card.id))
                this.handCards.forEach((card) => {
                    if (card.selected) {
                        card.discardCard()
                    }
                })
                this.arrangeCards()
                this.discardCards = []
                this.discardCount = 0
                if (this.checkBtnInstance) this.checkBtnInstance.setAlpha(0)
                if (this.hintInstance) this.hintInstance.setAlpha(0)
            }
        })
        // 不出牌按鈕
        const skipbtn = scene.add.rectangle(0, 80, 100, 40, 0xffbf00)
        skipbtn.setInteractive()
        const skipText = scene.add.text(0, 80, '取消', {
            fontSize: '20px',
            color: '#000',
        })
        skipText.setOrigin(0.5)
        const skipContainer = scene.add.container(0, 0, [skipbtn, skipText])
        skipContainer.setPosition(baseX, baseY - 220)
        skipContainer.setAlpha(0)
        this.skipInstance = skipContainer
        skipbtn.on('pointerdown', () => {
            if (this.ignoreDeadInteraction('跳過出牌')) return
            if (this.qiXiMode) {
                if (!this.qiXiSubmission) this.cancelQiXiMode()
                return
            }
            if (this.wuShengSubmission) return
            this.cancelWuShengMode()
            this.clearLongDanMode()
            if (this.event === 'AskDodgeEvent' || this.event === 'AskPeachEvent') {
                this.gamePlayCardHandler({}, this.event)
                this.event = ''
            } else {
                this.gamePlayCardHandler({}, this.reactionType)
            }
            this.reactionType = ''
            if (this.skipInstance) this.skipInstance.setAlpha(0)
            if (this.hintInstance) this.hintInstance.setAlpha(0)
            if (this.event === 'AskKillEvent') {
                this.handCards.forEach((card) => {
                    card.instance.setAlpha(1)
                })
                this.event = ''
            }
            this.handCards.forEach((card) => {
                card.instance.setAlpha(1)
            })
        })
        // 提示文字
        const hintText = scene.add.text(0, 0, '請選擇要棄的牌', {
            fontSize: '20px',
            color: '#FFF',
        })
        hintText.setOrigin(0.5)
        const hintContainer = scene.add.container(0, 0, [hintText])
        hintContainer.setPosition(baseX - 300, baseY - 220)
        hintContainer.setAlpha(0)
        this.hintInstance = hintContainer

        this.createConfirmModal(scene)
        this.createSuitModal(scene)
        this.createCheckModal(scene)
        this.createSelectCardModal(scene)
        this.bindWeaponInteraction()
        this.createGuoSeButton(scene)
        this.createKuRouButton(scene)
        this.createFanJianButton(scene)
        this.createJieYinButton(scene)
        this.createZhiHengButton(scene)
        this.createRenDeButton(scene)
        this.createJiJiangButton(scene)
        this.createLongDanButton(scene)
        this.createWuShengButton(scene)
        this.createQiXiButton(scene)
        if (this.isDead()) this.clearDeathInteractionState()
    }
    setHealthStatus(status: HealthStatus) {
        const wasDead = this.isDead()
        super.setHealthStatus(status)
        if (!wasDead && this.isDead()) this.clearDeathInteractionState()
    }
    private ignoreDeadInteraction(action: string): boolean {
        if (!this.isDead()) return false
        killLog('warn', `死亡角色不可操作：${action}`, { playerId: this.id })
        return true
    }
    private disableContainerInput(container: Phaser.GameObjects.Container) {
        container.disableInteractive()
        for (const object of container.list) {
            object.disableInteractive()
            if (object instanceof Phaser.GameObjects.Container) {
                this.disableContainerInput(object)
            }
        }
    }
    private clearDeathInteractionState() {
        this.pendingEventResponse = null
        this.clearPendingEvent()
        this.reactionType = ''
        this.reactionMode = false
        this.discardMode = false
        this.discardCount = 0
        this.discardCards = []
        this.clearGuoSeMode()
        this.clearLongDanMode()
        this.cancelWuShengMode()
        this.wuShengSubmission = null
        this.cancelQiXiMode()
        this.qiXiSubmission = null
        this.clearViperSpearState()
        this.clearHeavenlyDoubleHalberdMode()
        this.clearPlayerPick()
        this.clearConversionEquipmentOptions()
        this.selectedConversionEquipmentId = null
        this.selectedCard = null
        this.closeSelectCardModal()
        for (const container of [
            ...Object.values(this.mainInstanceMap),
            this.checkBtnInstance,
            this.skipInstance,
            this.hintInstance,
        ]) {
            if (!container) continue
            container.setAlpha(0)
            this.disableContainerInput(container)
        }
        for (const card of this.handCards) {
            this.scene.tweens.killTweensOf(card.instance)
            card.selected = false
            card.instance.setVisible(false)
            this.disableContainerInput(card.instance)
        }
        this.bindWeaponInteraction()
        if (this.instance) this.disableContainerInput(this.instance)
    }
    test() {
        console.log('test')
    }
    addHandCard = (cardId: ThreeKingdomsCardIds) => {
        const card = new Card({
            cardId,
            x: 1000,
            y: 515,
            scene: this.scene,
            playCardHandler: this.playCardHandler,
        })
        this.handCards.push(card)
        this.syncHandCardModalState()
        // card.createInstance({ baseX: 1000, baseY: 515, scene: this.scene })
        card.arrangeCards = this.arrangeCards
        console.log('addHandCard', cardId, this.handCards.length)
    }
    arrangeCards = () => {
        if (this.selectedCard || this.discardMode) return
        this.handCards = this.handCards.filter((card) => card.played === false)
        if (this.handCards.length < 6) {
            this.handCards.forEach((card, index) => {
                const x = 60 + index * 101
                card.updateLocation({ x, y: 515 })
            })
        } else {
            const totalWidth = 800 - 330
            const cardCount = this.handCards.length
            const cardWidth = totalWidth / (cardCount - 1)
            this.handCards.forEach((card, index) => {
                const x = 60 + index * cardWidth
                card.updateLocation({ x, y: 515 })
                card.instance.setDepth(index)
            })
        }
    }
    hasOpenModal = () => {
        return ['confirmModal', 'selectCardModal', 'suitModal'].some(
            (modalName) => (this.mainInstanceMap[modalName]?.alpha ?? 0) > 0,
        )
    }
    syncHandCardModalState = () => {
        if (this.hasOpenModal()) {
            this.handCards.forEach((card) => {
                if (!this.modalCardAlphas.has(card)) {
                    this.modalCardAlphas.set(card, card.instance.alpha)
                }
                card.instance.setAlpha(0.3)
            })
            return
        }
        this.modalCardAlphas.forEach((alpha, card) => {
            card.instance.setAlpha(alpha)
        })
        this.modalCardAlphas.clear()
    }
    bindModalHandCardBlocker = (modal: Phaser.GameObjects.Container) => {
        const setAlpha = modal.setAlpha
        modal.setAlpha = (...values: Parameters<typeof setAlpha>) => {
            setAlpha.apply(modal, values)
            this.syncHandCardModalState()
            return modal
        }
    }
    playCardHandler = (card: Card) => {
        if (this.ignoreDeadInteraction('選取手牌')) return
        if (this.wuShengSubmission) return
        // console.log(
        //     'playCardHandler',
        //     card,
        //     'event: ',
        //     this.event,
        //     'discardMode: ',
        //     this.discardMode,
        //     'reactionType: ',
        //     this.reactionType,
        // )
        if (this.hasOpenModal()) {
            if (card.name === '殺') {
                killLog('warn', '點擊殺被忽略：有彈窗開啟', this.getDebugSnapshot())
            }
            return
        }
        if (this.discardMode) {
            if (card.selected) {
                card.selected = false
                // card.instance.y = 515
                this.scene.tweens.add({
                    targets: card.instance,
                    x: card.instance.x,
                    y: card.instance.y + 20,
                    duration: 500, // 持續時間（毫秒）
                    ease: 'Power2',
                })
                this.discardCards = this.discardCards.filter((discardCard) => discardCard !== card)
            } else {
                if (this.discardCards.length >= this.discardCount) return
                card.selected = true
                this.scene.tweens.add({
                    targets: card.instance,
                    x: card.instance.x,
                    y: card.instance.y - 20,
                    duration: 500, // 持續時間（毫秒）
                    ease: 'Power2',
                })
                this.discardCards.push(card)
            }
            return
        }
        // 非自己回合僅允許反應事件出牌（殺/閃/桃/無懈）
        const isReactiveEvent =
            this.event === 'AskKillEvent' ||
            this.event === 'BorrowedSwordEvent' ||
            this.event === 'AskDodgeEvent' ||
            this.event === 'AskPeachEvent' ||
            this.event === 'AskPlayWardEvent'
        if (this.game!.getActivePlayer() !== this.id && !isReactiveEvent) {
            if (card.name === '殺') {
                killLog('warn', '點擊殺被忽略：不是自己的回合且無反應事件', this.getDebugSnapshot())
            }
            return
        }
        if (this.qiXiMode) {
            this.handleQiXiCardClick(card)
            return
        }
        if (this.guoSeMode && !this.event) {
            this.handleGuoSeCardClick(card)
            return
        }
        if (this.wuShengMode) {
            this.handleWuShengCardClick(card)
            return
        }
        if (this.isKillLikeCard(card) && !this.canUseCardAsKill(card)) {
            killLog('warn', '點擊殺被擋：canUseCardAsKill=false', this.getDebugSnapshot())
            this.showKillBlockedReason(
                '不能出殺：本回合已經出過一張殺，除非使用諸葛連弩或特殊連續出殺效果。',
            )
            return
        }
        // 自己的主動狀態不能出無懈可擊
        if (this.event !== 'AskPlayWardEvent' && card.name === '無懈可擊' && !this.discardMode) {
            return
        }
        if (card.name === '殺') {
            killLog('info', '點擊殺', this.getDebugSnapshot())
        }
        /// event check
        if (this.event === 'AskKillEvent' || this.event === 'BorrowedSwordEvent') {
            if (!this.isKillLikeCard(card)) {
                return
            }
            this.handleSelectCard(card)
            this.mainInstanceMap.checkModal?.setAlpha(1)
            return
        }
        if (this.event === 'AskDodgeEvent') {
            if (!this.canUseCardAsDodge(card)) {
                return
            }
            this.handleSelectCard(card)
            return
        }
        if (this.event === 'AskPeachEvent') {
            if (card.name !== '桃') {
                return
            }
            this.handleSelectCard(card)
            return
        }
        if (this.event === 'AskPlayWardEvent') {
            console.log('AskPlayWardEvent', card.name)
            if (card.name !== '無懈可擊') {
                return
            }
            this.handleSelectCard(card)
            return
        }
        if (this.viperSpearMode) {
            return
        }
        if (
            card.name === '殺' ||
            card.name === '過河拆橋' ||
            card.name === '順手牽羊' ||
            card.name === '決鬥' ||
            card.name === '樂不思蜀' ||
            card.name === '桃' ||
            card.name === '閃' ||
            card.name === '南蠻入侵' ||
            card.name === '萬箭齊發'
        ) {
            if (this.selectedCard == card) {
                // 卡片下移
                this.scene.tweens.add({
                    targets: card.instance,
                    x: card.instance.x,
                    y: card.instance.y + 20,
                    duration: 500, // 持續時間（毫秒）
                    ease: 'Power2',
                    onComplete: () => {
                        this.clearSelectedCardAfterTween(card)
                    },
                })
                this.clearHeavenlyDoubleHalberdMode()
                this.resetOutofDistance()
                return
            }
            if (this.selectedCard !== null && this.selectedCard !== card) {
                // 換牌
                this.scene.tweens.add({
                    targets: this.selectedCard.instance,
                    x: this.selectedCard.instance.x,
                    y: this.selectedCard.instance.y + 20,
                    duration: 500, // 持續時間（毫秒）
                    ease: 'Power2',
                })
                this.clearHeavenlyDoubleHalberdMode()
                this.resetOutofDistance()
            }
            // 卡片上移
            this.selectedCard = card
            let x = card.instance.x
            let y = card.instance.y
            this.scene.tweens.add({
                targets: card.instance,
                x: x,
                y: y - 20,
                // yoyo: true,
                duration: 500, // 持續時間（毫秒）
                ease: 'Power2',
            })
            // 計算每個人的距離
            // 錦囊卡不用看距離
            const cardInfo = threeKingdomsCards[card.id]
            if (
                card.name === '南蠻入侵' ||
                card.name === '萬箭齊發' ||
                card.name === '決鬥' ||
                card.name === '樂不思蜀'
            ) {
                this.mainInstanceMap.checkModal?.setAlpha(1)
            }
            if (card.name === '決鬥') {
                // 空城：沒有手牌的諸葛亮不能成為決鬥的目標
                this.seats.forEach((player) => player.setOutOfDistance(isKillOrDuelImmune(player)))
                return
            }
            if (card.name === '樂不思蜀') {
                this.game?.refreshSnatchOrContentmentTargetSelection()
                return
            }
            if (card.name === '順手牽羊') {
                this.seats.forEach((player) => {
                    // 奇才：順手牽羊無距離限制，只排除自己與陣亡者
                    const isSelectable =
                        player.id !== this.id &&
                        (this.hasQiCaiSkill()
                            ? player.hp > 0
                            : this.game?.canSnatch(this, player) ?? false)
                    player.setOutOfDistance(!isSelectable)
                })
                return
            }
            if (cardInfo.type === 'scroll') {
                return
            }
            if (card.name === '閃' && !this.isKillLikeCard(card)) return
            if (card.name === '桃') {
                // 顯示確認
                this.mainInstanceMap.checkModal?.setAlpha(1)
                return
            }
            const alivePlayers = this.seats.filter((player) => player.hp > 0)
            this.seats.forEach((player) => {
                // 空城：沒有手牌的諸葛亮不能成為殺的目標
                if (player.hp <= 0 || isKillOrDuelImmune(player)) {
                    player.setOutOfDistance(true)
                    return
                }
                const index = alivePlayers.findIndex((alivePlayer) => alivePlayer.id === player.id)
                if (index === -1) {
                    player.setOutOfDistance(true)
                    return
                }
                // index 就是距離，死亡玩家不會佔用距離
                let distance = Math.min(index + 1, alivePlayers.length - index)
                if (player.equipments[2]) {
                    distance += 1
                }
                if (this.equipments[3]) {
                    distance -= 1
                }
                if (this.hasHorseSkill()) distance -= 1
                if (this.equipments[0]) {
                    // 考慮武器攻擊距離
                    const weaponCard = threeKingdomsCards[this.equipments[0]]
                    const weaponFeature = weaponFeatures[weaponCard.name]
                    if (weaponFeature?.attackDistance) {
                        distance -= weaponFeature.attackDistance - 1
                    }
                }
                player.setOutOfDistance(distance > 1)
            })
            if (this.canTriggerHeavenlyDoubleHalberd(card)) {
                this.enableHeavenlyDoubleHalberdMode()
            } else {
                this.heavenlyDoubleHalberdMode = false
            }
            return
        }
        if (card.name === '南蠻入侵' || card.name === '萬箭齊發') {
            this.seats.forEach((player) => {
                atkLine({
                    endPoint: new Phaser.Math.Vector2(player.instance.x, player.instance.y),
                    scene: this.scene,
                })
            })
            // atkLine({ endPoint: new Phaser.Math.Vector2(400, 120) })
            // this.seats[0].hpChange(-1)
            // card.destroy()
            // this.selectedCard = null
        }
        if (card.name === '借刀殺人') {
            if (this.selectedCard == card) {
                // 卡片下移
                this.scene.tweens.add({
                    targets: card.instance,
                    x: card.instance.x,
                    y: card.instance.y + 20,
                    duration: 500, // 持續時間（毫秒）
                    ease: 'Power2',
                    onComplete: () => {
                        this.clearSelectedCardAfterTween(card)
                    },
                })
                this.game?.clearBorrowedSwordSelection()
                this.resetOutofDistance()
                return
            }
            // 判斷是否有可以施放的對象：該玩家身上有武器（選了 B 之後才檢查他能不能攻擊到人）
            this.game?.clearBorrowedSwordSelection()
            if (!this.game?.markBorrowedSwordCandidates()) {
                this.resetOutofDistance()
                this.showKillBlockedReason(
                    '借刀殺人沒有可以指定的目標：其他角色的裝備區裡都沒有武器。',
                )
                return
            }
            // 卡片上移
            this.selectedCard = card
            let x = card.instance.x
            let y = card.instance.y
            this.scene.tweens.add({
                targets: card.instance,
                x: x,
                y: y - 20,
                // yoyo: true,
                duration: 500, // 持續時間（毫秒）
                ease: 'Power2',
            })
            this.mainInstanceMap.checkModal?.setAlpha(1)
            return
        }
        card.playCard()
        this.gamePlayCardHandler(card)
        this.selectedCard = null
        if (this.reactionMode) {
            this.reactionMode = false
            this.skipInstance?.setAlpha(0)
            this.hintInstance?.setAlpha(0)
        }
        // if (card.list[1].text === '殺') {
        //     this.seats[0].hpChange(-1)
        //     card.destroy()
        // }
    }
    askDiscardCards = (discardCount: number) => {
        if (this.ignoreDeadInteraction('要求棄牌')) return
        this.cancelWuShengMode()
        this.cancelQiXiMode()
        this.discardMode = true
        this.discardCount = discardCount
        if (this.checkBtnInstance) {
            this.checkBtnInstance.setAlpha(1)
        }
        if (this.hintInstance) {
            const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
            hintText?.setText(`請選擇要棄的牌(${discardCount}張)`)
            this.hintInstance.setAlpha(1)
        }
        // this.handCards = this.handCards.filter((handCard) => handCard !== card)
        // card.destroy()
        // this.arrangeCards()
    }
    bindWeaponInteraction = () => {
        if (this.weaponHitArea) {
            this.weaponHitArea.destroy()
            this.weaponHitArea = undefined
        }
        if (this.weaponActionBorder) {
            this.weaponActionBorder.destroy()
            this.weaponActionBorder = undefined
        }
        if (this.isDead()) return
        const weaponInstance = this.instanceMap.weapon
        const weaponCardId = this.equipments[0]
        if (!weaponInstance || !weaponCardId) return
        const weaponCard = threeKingdomsCards[weaponCardId]
        if (weaponCard.name !== '丈八蛇矛') return

        const actionBorder = this.scene.add.graphics()
        actionBorder.lineStyle(2, 0xf0c419, 1)
        actionBorder.strokeRoundedRect(16, -4, 168, 32, 8)
        actionBorder.setAlpha(this.viperSpearMode ? 1 : 0.45)

        const hitArea = this.scene.add.rectangle(100, 12, 160, 24, 0xffffff, 0.001)
        hitArea.setInteractive({ useHandCursor: true })
        bindCardTooltip(this.scene, hitArea, weaponCard.name)
        hitArea.on('pointerover', () => {
            if (this.canTriggerViperSpear() || this.viperSpearMode) {
                actionBorder.setAlpha(1)
            }
        })
        hitArea.on('pointerout', () => {
            if (!this.viperSpearMode) {
                actionBorder.setAlpha(0.45)
            }
        })
        hitArea.on('pointerdown', () => {
            this.handleWeaponClick()
        })

        weaponInstance.add([actionBorder, hitArea])
        this.weaponActionBorder = actionBorder
        this.weaponHitArea = hitArea
    }
    isQingGuoDodgeAvailable = () => {
        return this.general?.name === '甄姬' || this.generalId === 'WEI007'
    }
    isBlackCard = (card: Card) => {
        const cardInfo = threeKingdomsCards[card.id]
        return cardInfo?.suit === 'spade' || cardInfo?.suit === 'club'
    }
    isLongDanAvailable = () => {
        return this.general?.name === '趙雲' || this.generalId === 'SHU005'
    }
    // 龍膽啟動時：被問閃把殺當閃；需要出殺（含主動出殺）把閃當殺
    isLongDanDodgeCard = (card: Card) => {
        return (
            this.longDanMode &&
            this.isLongDanAvailable() &&
            this.event === 'AskDodgeEvent' &&
            card.name === '殺'
        )
    }
    isLongDanKillCard = (card: Card) => {
        return (
            this.longDanMode &&
            this.isLongDanAvailable() &&
            this.event !== 'AskDodgeEvent' &&
            card.name === '閃'
        )
    }

    // 奇才：鎖定技，使用錦囊牌無距離限制（標準版只有順手牽羊有距離限制）
    hasQiCaiSkill() {
        return this.generalId === 'SHU007' || this.general?.name === '黃月英'
    }
    isKillLikeCard = (card: Card) =>
        card.name === '殺' ||
        this.isLongDanKillCard(card) ||
        (this.wuShengMode && this.isWuShengAvailable() && this.isRedCardId(card.id))

    canUseCardAsDodge = (card: Card) => {
        if (this.isDead()) return false
        if (card.name === '閃') return true
        if (this.isLongDanDodgeCard(card)) return true
        if (!this.isQingGuoDodgeAvailable()) return false
        return this.isBlackCard(card)
    }
    canUseCardAsKill = (card: Card) => {
        if (this.isDead()) return false
        if (!this.isKillLikeCard(card)) return true
        if (this.event === 'AskKillEvent' || this.event === 'BorrowedSwordEvent') return true
        if (this.event === 'AskDodgeEvent' && this.canUseCardAsDodge(card)) return true
        if (this.game?.getActivePlayer() !== this.id) return true
        return this.canUseAnotherActiveKill()
    }

    canUseAnotherActiveKill = (excludedEquipmentId?: ThreeKingdomsCardIds | null) => {
        if (this.isDead()) return false
        if (this.game?.gameData?.round?.showKill !== true) return true
        if (this.hasPaoXiaoSkill()) return true
        const weaponCardId = this.equipments[0]
        if (!weaponCardId || weaponCardId === excludedEquipmentId) return false
        const weaponCard = threeKingdomsCards[weaponCardId]
        return weaponCard?.name === '諸葛連弩'
    }
    // 咆哮（張飛）：鎖定技，出牌階段使用殺無次數限制
    hasPaoXiaoSkill() {
        return this.general?.name === '張飛' || this.generalId === 'SHU003'
    }
    isKillResponseEvent = () => {
        return this.event === 'AskKillEvent' || this.event === 'BorrowedSwordEvent'
    }
    canTriggerViperSpear = () => {
        if (this.isDead()) return false
        const weaponCardId = this.equipments[0]
        if (!weaponCardId) return false
        const weaponCard = threeKingdomsCards[weaponCardId]
        if (weaponCard.name !== '丈八蛇矛') return false
        const canUseDuringTurn = this.game?.getActivePlayer() === this.id && !this.event
        const canUseForAskKill = this.isKillResponseEvent()
        if (!canUseDuringTurn && !canUseForAskKill) return false
        if (
            this.discardMode ||
            this.reactionMode ||
            this.selectedCard ||
            this.qiXiMode ||
            this.wuShengMode ||
            this.wuShengSubmission
        )
            return false
        return this.handCards.filter((card) => !card.played).length >= 2
    }
    handleWeaponClick = () => {
        if (!this.canTriggerViperSpear()) return
        this.selectedWeapon = this.equipments[0]
        this.viperSpearMode = true
        this.weaponActionBorder?.setAlpha(1)
        if (this.isKillResponseEvent()) {
            this.handCards.forEach((card) => card.instance.setAlpha(1))
            if (this.hintInstance) {
                const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                hintText?.setText('丈八蛇矛：按確定後棄兩張牌，當作出殺')
                this.hintInstance.setAlpha(1)
            }
            this.mainInstanceMap.checkModal?.setAlpha(1)
            return
        }
        if (this.hintInstance) {
            const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
            hintText?.setText('丈八蛇矛：請選擇攻擊目標')
            this.hintInstance.setAlpha(1)
        }
        this.mainInstanceMap.checkModal?.setAlpha(1)
        this.seats.forEach((player) => {
            player.setOutOfDistance(!this.game?.canAttack(this, player))
        })
    }
    handleViperSpearTarget = (player: Player) => {
        if (!this.viperSpearMode || player.isOutofDistance) return
        if (this.viperSpearTarget?.id === player.id) {
            player.setPlayerSelected(false)
            this.viperSpearTarget = null
            return
        }
        if (this.viperSpearTarget) {
            this.viperSpearTarget.setPlayerSelected(false)
        }
        player.setPlayerSelected(true, 'to')
        this.viperSpearTarget = player
    }
    startViperSpearDiscard = () => {
        if (!this.isKillResponseEvent() && !this.viperSpearTarget) return
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.askDiscardCards(2)
        if (this.hintInstance) {
            const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
            if (this.isKillResponseEvent()) {
                hintText?.setText('丈八蛇矛：請棄兩張牌，當作出殺')
            } else {
                hintText?.setText(
                    `丈八蛇矛：請棄兩張牌，對${this.viperSpearTarget!.general.name}出殺`,
                )
            }
            this.hintInstance.setAlpha(1)
        }
    }
    resolveViperSpearTargetId = () => {
        if (this.viperSpearTarget) return this.viperSpearTarget.id
        // 借刀殺人的事件只帶 attackTargetPlayerId（C），不能落回 activePlayer（後端只接受 C）
        if (this.event === 'BorrowedSwordEvent') {
            return this.getBorrowedSwordKillContext().targetPlayerId
        }
        return this.eventData?.targetPlayerId || this.game?.getActivePlayer() || ''
    }
    submitViperSpearKill = () => {
        if (this.discardCards.length !== 2) return
        const targetPlayerId = this.resolveViperSpearTargetId()
        if (!targetPlayerId) return
        this.game?.useViperSpearKill(
            targetPlayerId,
            this.discardCards.map((card) => card.id),
        )
        this.handCards.forEach((card) => {
            if (card.selected) {
                card.discardCard()
            }
        })
        if (this.viperSpearTarget) {
            atkLine({
                endPoint: new Phaser.Math.Vector2(
                    this.viperSpearTarget.instance.x,
                    this.viperSpearTarget.instance.y,
                ),
                scene: this.scene,
            })
        }
        this.arrangeCards()
        this.clearViperSpearState()
        this.handCards.forEach((card) => {
            card.instance.setAlpha(1)
        })
        if (this.isKillResponseEvent()) {
            this.event = ''
            this.eventData = null
            this.reactionType = ''
            this.reactionMode = false
            this.weaponActionBorder?.setAlpha(this.canTriggerViperSpear() ? 0.45 : 0)
        }
    }
    clearViperSpearState = (restoreAskKillPrompt: boolean = false) => {
        this.viperSpearTarget?.setPlayerSelected(false)
        this.viperSpearTarget = null
        this.viperSpearMode = false
        this.selectedWeapon = null
        this.discardMode = false
        this.handCards.forEach((card) => {
            if (!card.selected) return
            card.selected = false
            this.scene.tweens.add({
                targets: card.instance,
                x: card.instance.x,
                y: card.instance.y + 20,
                duration: 300,
                ease: 'Power2',
            })
        })
        this.discardCards = []
        this.discardCount = 0
        this.resetOutofDistance()
        this.weaponActionBorder?.setAlpha(this.canTriggerViperSpear() ? 0.45 : 0)
        if (this.checkBtnInstance) this.checkBtnInstance.setAlpha(0)
        if (restoreAskKillPrompt && this.isKillResponseEvent()) {
            const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
            hintText?.setText('請出一張殺')
            this.hintInstance?.setAlpha(1)
            this.mainInstanceMap.checkModal?.setAlpha(1)
            return
        }
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
    }
    canTriggerHeavenlyDoubleHalberd = (card: Card) => {
        if (this.isDead()) return false
        const weaponCardId = this.equipments[0]
        if (!weaponCardId) return false
        const weaponCard = threeKingdomsCards[weaponCardId]
        if (weaponCard.name !== '方天畫戟') return false
        if (card.name !== '殺') return false
        if (this.game?.getActivePlayer() !== this.id) return false
        if (this.event || this.discardMode || this.reactionMode || this.viperSpearMode) return false
        return this.handCards.filter((handCard) => !handCard.played).length === 1
    }
    enableHeavenlyDoubleHalberdMode = () => {
        this.heavenlyDoubleHalberdMode = true
        if (this.game) {
            this.game.selectTargetPlayers.forEach((player) => player.setPlayerSelected(false))
            this.game.selectTargetPlayers = []
        }
        this.updateKillTargetSelectionHint(0, 3, true)
        this.mainInstanceMap.checkModal?.setAlpha(1)
    }
    updateKillTargetSelectionHint = (
        selectedCount: number,
        maxCount: 1 | 3,
        isHeavenlyDoubleHalberd: boolean,
    ) => {
        if (!this.hintInstance) return
        const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
        if (isHeavenlyDoubleHalberd) {
            hintText?.setText(
                `已觸發方天畫戟效果，可選擇三個玩家為目標（已選 ${selectedCount}/${maxCount}）`,
            )
        } else {
            hintText?.setText(`請選擇要出殺的目標（已選 ${selectedCount}/${maxCount}）`)
        }
        this.hintInstance.setAlpha(1)
    }
    clearHeavenlyDoubleHalberdMode = (hidePrompt: boolean = true) => {
        this.heavenlyDoubleHalberdMode = false
        if (this.game) {
            this.game.selectTargetPlayers.forEach((player) => player.setPlayerSelected(false))
            this.game.selectTargetPlayers = []
        }
        if (!hidePrompt) return
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
    }
    askReaction = (reactionType: string, event: any = {}) => {
        if (this.ignoreDeadInteraction('回應詢問')) return
        console.log('askReaction', reactionType, event)
        this.reactionType = reactionType
        this.reactionMode = true

        const finalizeReaction = () => {
            this.reactionType = ''
            this.reactionMode = false
            this.closeSelectCardModal()
        }

        // 順手牽羊／過河拆橋生效後（後端 AskChooseSnatchCardEvent / AskChooseDismantleCardEvent）選目標的一張牌。
        // 錦囊已經生效，不能取消；送出失敗（例如牌已不在）就重開面板讓玩家重選。
        const handleTargetCardSelection = (
            player: Player,
            askData: {
                handCardCount?: number
                equipmentCardIds?: ThreeKingdomsCardIds[]
                delayScrollCardIds?: ThreeKingdomsCardIds[]
            },
            effectName: 'useDismantleEffect' | 'useSnatchEffect',
            action: (
                targetPlayerId: string,
                cardId?: ThreeKingdomsCardIds,
                targetCardIndex?: number,
            ) => unknown,
        ) => {
            const actionLabel = effectName === 'useDismantleEffect' ? '拆' : '牽'
            const delayScrollCardIds = askData.delayScrollCardIds ?? []
            const openSelection = () =>
                this.useSelectCardModal({
                    type: 'small',
                    message: `請選擇要${actionLabel}的卡`,
                    handCardCount: askData.handCardCount ?? player.hand.size,
                    cardIds:
                        askData.equipmentCardIds ?? player.equipments.filter((cardId) => cardId),
                    delayScrolls: player.delayScrolls.filter((scroll) =>
                        delayScrollCardIds.includes(scroll.cardId),
                    ),
                    confirmText: '選擇',
                    cancelText: '',
                    handleConfirm: (cardId) => {
                        if (cardId == null || cardId === '') {
                            console.warn(`${effectName} 沒有選擇目標牌，已中止`)
                            return
                        }

                        const selectedCardId = String(cardId)
                        let request: unknown
                        if (selectedCardId.startsWith('handCard-')) {
                            const targetCardIndex = Number(selectedCardId.split('-')[1])
                            if (Number.isNaN(targetCardIndex)) {
                                console.warn(`${effectName} 選擇的手牌 index 無效`, selectedCardId)
                                return
                            }
                            request = action(player.id, undefined, targetCardIndex)
                        } else {
                            request = action(player.id, selectedCardId as ThreeKingdomsCardIds)
                        }
                        finalizeReaction()
                        Promise.resolve(request).catch((error) => {
                            console.warn(`${effectName} 失敗，重新選牌`, error)
                            this.reactionType = effectName
                            this.reactionMode = true
                            openSelection()
                        })
                    },
                    handleCancel: () => {
                        this.showKillBlockedReason(`${actionLabel}的效果已生效，請選擇一張牌`)
                    },
                })
            openSelection()
        }

        if (reactionType === 'useDismantleEffect' || reactionType === 'useSnatchEffect') {
            const player: Player = event.targetPlayer
            console.log(reactionType, player)
            handleTargetCardSelection(
                player,
                event,
                reactionType,
                (targetPlayerId, cardId, targetCardIndex) =>
                    reactionType === 'useDismantleEffect'
                        ? this.game?.useDismantleEffect(targetPlayerId, cardId, targetCardIndex)
                        : this.game?.useSnatchEffect(targetPlayerId, cardId, targetCardIndex),
            )
        }
    }
    processEvent = (event: any) => {
        if (this.ignoreDeadInteraction(`處理 ${event.event}`)) return
        console.log('processEvent', event)
        if (this.pendingEventResponse) {
            this.mainInstanceMap.confirmModal?.setAlpha(0)
            this.pendingEventResponse = null
        }
        if (this.event && this.event !== event.event) {
            killLog('warn', `processEvent 覆蓋尚未清除的 event：${this.event} -> ${event.event}`)
        }
        this.clearGuoSeMode()
        this.clearLongDanMode()
        this.cancelWuShengMode()
        this.cancelQiXiMode()
        this.event = event.event
        this.eventData = event.data
        switch (this.event) {
            case 'BorrowedSwordEvent': {
                this.handleBorrowedSwordEvent()
                break
            }
            case 'AskKillEvent': {
                const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                hintText?.setText('請出一張殺')
                this.hintInstance?.setAlpha(1)
                // this.skipInstance?.setAlpha(1)
                // 只能出殺 其他不能出
                this.handCards.forEach((card) => {
                    if (card.name !== '殺') {
                        card.instance.setAlpha(0.3)
                    }
                })
                this.weaponActionBorder?.setAlpha(this.canTriggerViperSpear() ? 0.45 : 0)
                this.mainInstanceMap.checkModal?.setAlpha(1)
                break
            }
            case 'AskDodgeEvent': {
                const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                const dodgePrompt = this.isQingGuoDodgeAvailable()
                    ? '請出一張閃或黑色牌（傾國）'
                    : '請出一張閃'
                hintText?.setText(dodgePrompt)
                this.hintInstance?.setAlpha(1)
                this.handCards.forEach((card) => {
                    if (!this.canUseCardAsDodge(card)) {
                        card.instance.setAlpha(0.3)
                    }
                })
                this.mainInstanceMap.checkModal?.setAlpha(1)
                break
            }
            case 'AskPeachEvent': {
                const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                hintText?.setText('請出一張桃')
                this.hintInstance?.setAlpha(1)
                this.mainInstanceMap.checkModal?.setAlpha(1)
                break
            }
            case 'AskPlayWardEvent': {
                const allPlayers = [...this.seats, this]
                const triggerPlayer = allPlayers.find(
                    (p) => p.id === event.data.wardTriggerPlayerId,
                )
                const targetIds: string[] = event.data.targetPlayerIds || []
                let targetName = '全體'
                if (targetIds.length === 1) {
                    const targetPlayer = allPlayers.find((p) => p.id === targetIds[0])
                    targetName = targetPlayer?.general?.name || targetIds[0]
                }
                const cardName =
                    threeKingdomsCards[event.data.wardTriggerCardId as ThreeKingdomsCardIds]
                        ?.name || ''
                // 延時錦囊（樂不思蜀／閃電）的判定沒有「使用者」：後端 wardTriggerPlayerId 為 null
                let context: string
                if (event.data.wardTriggerPlayerId) {
                    const triggerName =
                        triggerPlayer?.general?.name || event.data.wardTriggerPlayerId
                    context = `${triggerName} 對 ${targetName}${
                        cardName ? ` 使用 ${cardName}` : ''
                    }`
                } else {
                    context = cardName ? `${targetName} 的 ${cardName} 判定` : targetName
                }
                const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
                hintText?.setText(`是否要出無懈可擊？（${context}）`)
                this.hintInstance?.setAlpha(1)
                this.mainInstanceMap.checkModal?.setAlpha(1)
                break
            }
            case 'BountifulHarvestEvent':
                this.useSelectCardModal({
                    type: 'small',
                    message: '請選擇一張卡',
                    cardIds: event.data.assignmentCardIds,
                    confirmText: '選擇',
                    // 五穀豐登輪到自己時必須選一張牌（後端沒有跳過的選項），不能取消，否則遊戲會卡住。
                    cancelText: '',
                    handleConfirm: (cardId) => {
                        console.log('選擇', cardId)
                        this.game?.chooseCardFromBountifulHarvest(cardId)
                        this.reactionType = ''
                        this.event = ''
                        this.eventData = null
                    },
                    handleCancel: () => {
                        this.showKillBlockedReason('五穀豐登必須選擇一張牌')
                    },
                })
                break
            case 'AskPlayEquipmentEffectEvent':
                this.useConfirmModal({
                    message: event.message,
                    handleConfirm: () => {
                        void this.submitPendingEventResponse(event, (game) =>
                            game.useEquipmentEffect(
                                event.data.equipmentCardId,
                                event.data.targetPlayerIds[0],
                                'equipmentActive',
                            ),
                        )
                    },
                    handleCancel: () => {
                        void this.submitPendingEventResponse(event, (game) =>
                            game.useEquipmentEffect(
                                event.data.equipmentCardId,
                                event.data.targetPlayerIds[0],
                                'equipmentSkip',
                            ),
                        )
                    },
                })
                break
            case 'AskChooseSnatchCardEvent':
            case 'AskChooseDismantleCardEvent': {
                const targetPlayer = this.game?.seats.find(
                    (player) => player.id === event.data.targetPlayerId,
                )
                if (!targetPlayer) {
                    console.warn(`${event.event} 找不到目標玩家`, event.data)
                    break
                }
                this.event = ''
                this.eventData = null
                this.askReaction(
                    event.event === 'AskChooseSnatchCardEvent'
                        ? 'useSnatchEffect'
                        : 'useDismantleEffect',
                    {
                        targetPlayer,
                        handCardCount: event.data.handCardCount,
                        equipmentCardIds: event.data.equipmentCardIds,
                        delayScrollCardIds: event.data.delayScrollCardIds,
                    },
                )
                break
            }
            case 'AskChooseMountCardEvent':
                console.log('AskChooseMountCardEvent')
                this.useSelectCardModal({
                    message: event.message,
                    cardIds: event.data.mountCardIds,
                    confirmText: '選擇',
                    // 麒麟弓已發動、目標有兩匹馬：攻擊方必須選一匹棄置（後端沒有跳過的選項），不能取消。
                    cancelText: '',
                    handleConfirm: (cardId) => {
                        console.log('選擇', cardId)
                        this.game?.chooseHorseCard(cardId)
                        this.event = ''
                        this.eventData = null
                    },
                    handleCancel: () => {
                        this.showKillBlockedReason('麒麟弓已發動，請選擇一匹要棄置的馬')
                    },
                })
                break
            case 'AskActivateYinYangSwordsEvent':
                console.log('AskActivateYinYangSwordsEvent')
                this.useConfirmModal({
                    message: '是否發動雌雄雙股劍效果？',
                    confirmText: '發動',
                    cancelText: '跳過',
                    handleConfirm: () => {
                        console.log('發動雌雄雙股劍效果')
                        void this.submitPendingEventResponse(event, (game) =>
                            game.activateYinYangSwords('ACTIVATE'),
                        )
                    },
                    handleCancel: () => {
                        console.log('跳過雌雄雙股劍效果')
                        void this.submitPendingEventResponse(event, (game) =>
                            game.activateYinYangSwords('SKIP'),
                        )
                    },
                })
                break
            case 'AskYinYangSwordsEffectEvent': {
                const allPlayers = [...this.seats, this]
                const attacker = allPlayers.find((p) => p.id === event.data.attackerPlayerId)
                const attackerName = attacker?.general?.name || event.data.attackerPlayerId
                this.useConfirmModal({
                    message: `雌雄雙股劍效果：請選擇`,
                    confirmText: '棄一張手牌',
                    cancelText: '讓攻擊者摸牌',
                    handleConfirm: () => {
                        // TARGET_DISCARDS：選擇要棄哪張手牌
                        this.mainInstanceMap.confirmModal?.setAlpha(0)
                        this.useSelectCardModal({
                            type: 'small',
                            message: '選擇要棄的手牌',
                            cardIds: this.hand.cardIds as ThreeKingdomsCardIds[],
                            confirmText: '確認',
                            cancelText: '取消',
                            handleConfirm: (cardId) => {
                                console.log('棄牌', cardId)
                                void this.submitPendingEventResponse(event, (game) =>
                                    game.useYinYangSwordsEffect('TARGET_DISCARDS', cardId),
                                )
                            },
                            handleCancel: () => {
                                console.log('取消棄牌')
                                this.closeSelectCardModal()
                                // 尚未回應後端，回到上一層詢問，避免詢問卡住或 event 殘留
                                this.processEvent(event)
                            },
                        })
                    },
                    handleCancel: () => {
                        // ATTACKER_DRAWS：讓攻擊者摸牌
                        console.log('讓攻擊者摸牌')
                        void this.submitPendingEventResponse(event, (game) =>
                            game.useYinYangSwordsEffect('ATTACKER_DRAWS', ''),
                        )
                    },
                })
                break
            }
            case 'AskGreenDragonCrescentBladeEffectEvent': {
                console.log('AskGreenDragonCrescentBladeEffectEvent')
                this.useConfirmModal({
                    message: '是否再出一張殺？',
                    confirmText: '出殺',
                    cancelText: '跳過',
                    handleConfirm: () => {
                        // KILL：選擇要出哪張殺
                        this.mainInstanceMap.confirmModal?.setAlpha(0)
                        const killCards = this.handCards.filter((card) => card.name === '殺')
                        const killCardIds = killCards.map(
                            (card) => card.id,
                        ) as ThreeKingdomsCardIds[]
                        this.useSelectCardModal({
                            type: 'small',
                            message: '選擇要出的殺',
                            cardIds: killCardIds,
                            confirmText: '確認',
                            cancelText: '取消',
                            handleConfirm: (cardId) => {
                                console.log('出殺', cardId)
                                void this.submitPendingEventResponse(event, (game) =>
                                    game.useGreenDragonCrescentBladeEffect('KILL', cardId),
                                )
                            },
                            handleCancel: () => {
                                console.log('取消出殺')
                                this.closeSelectCardModal()
                                // 尚未回應後端，回到上一層詢問，避免詢問卡住或 event 殘留
                                this.processEvent(event)
                            },
                        })
                    },
                    handleCancel: () => {
                        // SKIP：跳過
                        console.log('跳過青龍偃月刀效果')
                        void this.submitPendingEventResponse(event, (game) =>
                            game.useGreenDragonCrescentBladeEffect('SKIP', ''),
                        )
                    },
                })
                break
            }
            case 'AskStonePiercingAxeEffectEvent': {
                // 貫石斧發動時不可把武器欄本身當作棄牌目標，因此排除 equipments[0]。
                const discardableCardIds = [
                    ...(this.hand.cardIds as ThreeKingdomsCardIds[]),
                    ...(this.equipments.filter(
                        (cardId, index) => index !== 0 && cardId,
                    ) as ThreeKingdomsCardIds[]),
                ]
                this.useConfirmModal({
                    message: '是否棄兩張牌強制命中？',
                    confirmText: '棄兩張',
                    cancelText: '跳過',
                    handleConfirm: () => {
                        this.mainInstanceMap.confirmModal?.setAlpha(0)
                        this.useSelectCardModal({
                            type: 'small',
                            message: '選擇兩張要棄的牌',
                            cardIds: discardableCardIds,
                            confirmText: '確認',
                            cancelText: '取消',
                            maxSelectionCount: 2,
                            handleConfirm: (selectedCardIds) => {
                                if (!Array.isArray(selectedCardIds)) return
                                void this.submitPendingEventResponse(event, (game) =>
                                    game.useStonePiercingAxeEffect('DISCARD_TWO', selectedCardIds),
                                )
                            },
                            handleCancel: () => {
                                this.closeSelectCardModal()
                                // 尚未回應後端，回到上一層詢問，避免詢問卡住或 event 殘留
                                this.processEvent(event)
                            },
                        })
                    },
                    handleCancel: () => {
                        void this.submitPendingEventResponse(event, (game) =>
                            game.useStonePiercingAxeEffect('SKIP', []),
                        )
                    },
                })
                break
            }
            case 'AskJianXiongEffectEvent': {
                const sourceCardCount = (event.data?.sourceCardIds || []).length
                const message =
                    sourceCardCount > 0
                        ? `是否發動奸雄，獲得造成傷害的${sourceCardCount}張牌？`
                        : '是否發動奸雄，獲得造成傷害的牌？'
                this.useConfirmModal({
                    message,
                    confirmText: '發動',
                    cancelText: '跳過',
                    handleConfirm: () => {
                        void this.submitPendingEventResponse(event, (game) =>
                            game.useJianXiongEffect('ACCEPT'),
                        )
                    },
                    handleCancel: () => {
                        void this.submitPendingEventResponse(event, (game) =>
                            game.useJianXiongEffect('SKIP'),
                        )
                    },
                })
                break
            }
            case 'AskSkillEffectEvent': {
                handleAskSkillEffectEvent(this, event)
                break
            }
            case 'AskHuJiaEffectEvent': {
                const finishHuJiaResponse = () => {
                    this.event = ''
                    this.eventData = null
                    this.reactionType = ''
                    this.reactionMode = false
                    this.mainInstanceMap.checkModal?.setAlpha(0)
                    this.mainInstanceMap.confirmModal?.setAlpha(0)
                    this.hintInstance?.setAlpha(0)
                    this.handCards.forEach((card) => {
                        card.instance.setAlpha(1)
                    })
                }
                const dodgeCardIdsInHand = ((event.data?.dodgeCardIdsInHand || []) as string[])
                    .filter(Boolean)
                    .map((cardId) => cardId as ThreeKingdomsCardIds)
                const usableDodgeCardIds = this.handCards
                    .filter((card) => this.canUseCardAsDodge(card))
                    .map((card) => card.id)
                const selectableDodgeCardIds = [
                    ...new Set([...dodgeCardIdsInHand, ...usableDodgeCardIds]),
                ]

                if (selectableDodgeCardIds.length === 0) {
                    this.useConfirmModal({
                        message: '護駕：你手上沒有閃，僅能拒絕。',
                        confirmText: '確定',
                        cancelText: '拒絕',
                        handleConfirm: () => {
                            this.game?.useHuJiaEffect('DECLINE', null)
                            finishHuJiaResponse()
                        },
                        handleCancel: () => {
                            this.game?.useHuJiaEffect('DECLINE', null)
                            finishHuJiaResponse()
                        },
                    })
                    break
                }

                this.useConfirmModal({
                    message: '是否發動護駕，代替主公打出一張閃？',
                    confirmText: '出閃',
                    cancelText: '拒絕',
                    handleConfirm: () => {
                        this.mainInstanceMap.confirmModal?.setAlpha(0)
                        this.useSelectCardModal({
                            type: 'small',
                            message: '選擇要代打的閃',
                            cardIds: selectableDodgeCardIds,
                            confirmText: '確認出閃',
                            cancelText: '拒絕護駕',
                            handleConfirm: (cardId) => {
                                if (!cardId || Array.isArray(cardId)) return
                                this.game?.useHuJiaEffect('ACCEPT', cardId)
                                this.closeSelectCardModal()
                                finishHuJiaResponse()
                            },
                            handleCancel: () => {
                                this.game?.useHuJiaEffect('DECLINE', null)
                                this.closeSelectCardModal()
                                finishHuJiaResponse()
                            },
                        })
                    },
                    handleCancel: () => {
                        this.game?.useHuJiaEffect('DECLINE', null)
                        finishHuJiaResponse()
                    },
                })
                break
            }
        }
    }
    updatePlayerData(data: any): void {
        super.updatePlayerData(data)
        if (this.isDead()) return
        this.bindWeaponInteraction()
        if (this.guoSeMode || this.wuShengMode || this.qiXiMode) {
            if (
                this.selectedConversionEquipmentId &&
                !this.equipments.includes(this.selectedConversionEquipmentId)
            ) {
                // 選中的裝備已不在：連同目標與確認鈕一起重置，避免確認鈕亮著卻按了沒反應
                this.selectedConversionEquipmentId = null
                if (!this.selectedCard) {
                    if (this.game) {
                        this.game.selectTargetPlayers.forEach((player) =>
                            player.setPlayerSelected(false),
                        )
                        this.game.selectTargetPlayers = []
                    }
                    this.mainInstanceMap.checkModal?.setAlpha(0)
                }
            }
            this.refreshConversionEquipmentOptions()
            if (this.wuShengMode) this.updateWuShengTargets()
            if (this.qiXiMode) this.updateQiXiTargets()
        }
        if (data.hand.cardIds.join() !== this.hand.cardIds.join()) {
            // 保留相同的卡片 只處理不同的卡片
            console.log(
                'updatePlayerData',
                data.hand.cardIds.join(),
                this.hand.cardIds.join(),
                this.handCards.length,
            )
            this.hand.size = data.hand.size
            this.hand.cardIds = data.hand.cardIds
            // 從第一張開始檢查手牌與當前手牌是否相同，找到不同處之後 刪除後面的卡片 並新增新的卡片
            const diffIndex = this.handCards.findIndex(
                (card, i) => card.id !== data.hand.cardIds[i],
            )
            console.log('diffIndex', diffIndex)
            if (diffIndex === -1) {
                // 沒有要刪除的卡片
                console.log(this.handCards.length, data.hand.cardIds.length)
                for (let i = this.handCards.length; i < data.hand.cardIds.length; i++) {
                    this.addHandCard(data.hand.cardIds[i])
                    console.log('addHandCard', data.hand.cardIds[i])
                }
            } else {
                for (let i = diffIndex; i < this.handCards.length; i++) {
                    this.handCards[i].instance.destroy()
                }
                this.handCards = this.handCards.slice(0, diffIndex)
                for (let i = diffIndex; i < data.hand.cardIds.length; i++) {
                    this.addHandCard(data.hand.cardIds[i])
                }
            }
            // 選中的牌已不在手牌（例：奇襲／武聖等 HTTP 回覆前就先收到手牌更新）：
            // 不清掉的話 arrangeCards 會直接 return，新建的手牌停在畫面外（x=1000）看不到
            if (this.selectedCard && !this.handCards.includes(this.selectedCard)) {
                this.selectedCard = null
                this.clearConversionTargets()
            }
            this.arrangeCards()
            // this.handCards.forEach((card) => {
            //     card.instance.destroy()
            // })
            // this.handCards = []
            // data.hand.cardIds.forEach((cardId: ThreeKingdomsCardIds) => {
            //     this.addHandCard(cardId)
            // })
            // this.arrangeCards()
        }
        if (this.wuShengMode) {
            if (this.selectedCard && !this.handCards.includes(this.selectedCard)) {
                this.selectedCard = null
                this.clearConversionTargets()
            }
            this.applyWuShengMode()
        }
        if (this.qiXiMode) {
            if (!this.canActivateQiXi()) {
                this.cancelQiXiMode()
            } else {
                if (this.selectedCard && !this.handCards.includes(this.selectedCard)) {
                    this.selectedCard = null
                    this.clearConversionTargets()
                }
                this.applyQiXiMode()
            }
        }
    }
    // updatePlayerData(data: any) {
    //     // 手牌數確認
    //     // if (data.hand.size !== this.hand.size) {
    //     //     this.hand.size = data.hand.size
    //     //     const handText: Phaser.GameObjects.Text = this.instance.getAt(5)
    //     //     handText.setText(`手牌: ${this.hand.size}`)
    //     //     this.scene.tweens.add({
    //     //         targets: handText,
    //     //         scale: 1.5,
    //     //         duration: 150, // 持續時間（毫秒）
    //     //         ease: 'Power2',
    //     //         yoyo: true,
    //     //         repeat: 1,
    //     //     })
    //     // }
    //     // 裝備數確認
    //     if (data.equipments.join() !== this.equipments.join()) {
    //         this.equipments = data.equipments
    //         const equipmentNames = this.equipments
    //             .filter((equipmentId) => equipmentId)
    //             .map((equipmentId) => {
    //                 const equipment = threeKingdomsCards[equipmentId]
    //                 return equipment.name
    //             })
    //             .join(', ')
    //         const equipmentText: Phaser.GameObjects.Text = this.instance.getAt(5)
    //         equipmentText.setText(`裝備: ${equipmentNames}`)
    //         this.scene.tweens.add({
    //             targets: equipmentText,
    //             scale: 1.5,
    //             duration: 150, // 持續時間（毫秒）
    //             ease: 'Power2',
    //             yoyo: true,
    //             repeat: 1,
    //         })
    //     }
    // }
    resetOutofDistance = () => {
        this.seats.forEach((player) => {
            player.setOutOfDistance(false)
        })
    }
    formatCardLabel = (cardId: ThreeKingdomsCardIds) => {
        const card = threeKingdomsCards[cardId]
        return `${card.name}(${suits[card.suit]?.symbol || card.suit}${
            ranks[card.rank] || card.rank
        })`
    }
    /** 判定區的牌：效果與原牌不同時（國色）兩者都顯示，例「樂不思蜀(順手牽羊(♦3))」 */
    formatDelayScrollLabel = (delayScroll: DelayScroll) => {
        const label = this.formatCardLabel(delayScroll.cardId)
        const card = threeKingdomsCards[delayScroll.cardId]
        return card.name === delayScroll.effectName ? label : `${delayScroll.effectName}(${label})`
    }
    getCardLabelFontSize = (label: string) => {
        const visualUnits = Array.from(label).reduce(
            (total, char) => total + this.getTextVisualUnit(char),
            0,
        )
        return Math.max(10, Math.min(16, Math.floor(92 / visualUnits)))
    }
    getTextVisualUnit = (char: string) => {
        if (!char) return 0
        if (char === ' ') return 0.4
        // 英數與半形符號較窄，使用較小權重避免過度換行。
        if (/^[\x00-\x7F]$/.test(char)) return 0.55
        return 1
    }
    wrapTextByVisualUnit = (text: string, maxUnitsPerLine: number) => {
        const sourceLines = text.split('\n')
        const wrappedLines: string[] = []

        sourceLines.forEach((sourceLine) => {
            if (sourceLine.length === 0) {
                wrappedLines.push('')
                return
            }

            let currentLine = ''
            let currentUnits = 0
            for (const char of sourceLine) {
                const charUnits = this.getTextVisualUnit(char)
                if (currentLine && currentUnits + charUnits > maxUnitsPerLine) {
                    wrappedLines.push(currentLine)
                    currentLine = char
                    currentUnits = charUnits
                    continue
                }
                currentLine += char
                currentUnits += charUnits
            }
            if (currentLine) {
                wrappedLines.push(currentLine)
            }
        })

        return wrappedLines.join('\n')
    }
    applyModalMessageLayout = (
        messageText: Phaser.GameObjects.Text,
        message: string,
        centerY: number,
        maxHeight: number,
        maxLines: number = Infinity,
    ) => {
        const normalizedMessage = (message || '').trim()
        const modalTextWidth = 520
        messageText.setScale(1)
        messageText.setStyle({ color: '#fff', align: 'center' })

        for (
            let fontSize = this.confirmModalBaseFontSize;
            fontSize >= this.confirmModalMinFontSize;
            fontSize -= 2
        ) {
            messageText.setFontSize(fontSize)
            let maxUnitsPerLine = Math.max(1, Math.floor(modalTextWidth / fontSize))
            let wrappedMessage = this.wrapTextByVisualUnit(normalizedMessage, maxUnitsPerLine)
            messageText.setText(wrappedMessage)
            // 實際字型寬度可能超出估算，縮短每行直到量測寬度符合邊界。
            while (messageText.width > modalTextWidth && maxUnitsPerLine > 1) {
                maxUnitsPerLine -= 1
                wrappedMessage = this.wrapTextByVisualUnit(normalizedMessage, maxUnitsPerLine)
                messageText.setText(wrappedMessage)
            }
            if (
                messageText.width <= modalTextWidth &&
                messageText.height <= maxHeight &&
                wrappedMessage.split('\n').length <= maxLines
            ) {
                break
            }
        }

        messageText.setScale(
            Math.min(
                1,
                modalTextWidth / Math.max(1, messageText.width),
                maxHeight / Math.max(1, messageText.height),
            ),
        )
        messageText.setOrigin(0.5)
        messageText.setPosition(300, centerY)
    }

    applyConfirmModalMessageLayout = (messageText: Phaser.GameObjects.Text, message: string) => {
        this.applyModalMessageLayout(messageText, message, 100, 160, this.confirmModalMaxLines)
    }
    useConfirmModal = ({
        message = '提示訊息',
        confirmText = '是',
        cancelText = '否',
        handleConfirm = () => {},
        handleCancel = () => {},
    }: {
        message?: string
        confirmText?: string
        cancelText?: string
        handleConfirm?: () => void
        handleCancel?: () => void
    }) => {
        if (this.ignoreDeadInteraction('開啟確認框')) return
        const modelText: Phaser.GameObjects.Text = this.mainInstanceMap.confirmModal?.getAt(1)
        this.applyConfirmModalMessageLayout(modelText, message)
        const yesButton: Phaser.GameObjects.Text = this.mainInstanceMap.confirmModal?.getAt(2)
        yesButton.setText(confirmText)
        const noButton: Phaser.GameObjects.Text = this.mainInstanceMap.confirmModal?.getAt(3)
        noButton.setText(cancelText)
        yesButton.setInteractive().off('pointerdown').on('pointerdown', handleConfirm)
        noButton.setInteractive().off('pointerdown').on('pointerdown', handleCancel)
        this.mainInstanceMap.confirmModal?.setAlpha(1)
        // 創建一個容器來包含彈窗的所有組件
        // const popupContainer = this.scene.add.container(100, 100, [background, yesButton, noButton])
        // popupContainer.setSize(600, 400)
        // popupContainer.setDepth(1000)
    }
    showKillBlockedReason = (reason: string) => {
        this.blockedReasonCount++
        killLog('warn', `顯示阻擋訊息：${reason}`, this.getDebugSnapshot())
        this.useConfirmModal({
            message: reason,
            confirmText: '知道了',
            cancelText: '關閉',
            handleConfirm: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
            },
            handleCancel: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
            },
        })
    }
    submitPendingEventResponse = async (
        event: { event: string; data?: unknown },
        submit: (game: Game) => Promise<unknown>,
    ) => {
        if (this.ignoreDeadInteraction('送出詢問回應')) return
        if (
            this.pendingEventResponse ||
            this.event !== event.event ||
            this.eventData !== event.data
        ) {
            return
        }
        const response = {}
        this.pendingEventResponse = response
        const isCurrentResponse = () =>
            this.pendingEventResponse === response &&
            this.event === event.event &&
            this.eventData === event.data

        this.closeSelectCardModal()
        this.useConfirmModal({
            message: '正在送出回應，請稍候。',
            confirmText: '送出中',
            cancelText: '送出中',
        })
        let accepted = false
        let completedCurrentResponse = false
        try {
            if (!this.game) throw new Error('遊戲尚未初始化，無法送出回應。')
            await submit(this.game)
            accepted = true
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error)
            killLog('error', '詢問回應送出失敗', { event: event.event, message })
            if (isCurrentResponse()) {
                const reopenQuestion = () => this.processEvent(event)
                this.useConfirmModal({
                    message: `回應送出失敗：${message}\n請返回詢問後重試。`,
                    confirmText: '返回詢問',
                    cancelText: '返回詢問',
                    handleConfirm: reopenQuestion,
                    handleCancel: reopenQuestion,
                })
            } else {
                this.showResponseFailureNotice(`先前的詢問回應送出失敗：${message}`)
            }
        } finally {
            completedCurrentResponse = isCurrentResponse()
            if (this.pendingEventResponse === response) {
                this.pendingEventResponse = null
            }
        }
        // WebSocket 可能比 HTTP 更早送來下一個詢問，舊請求不可清掉新狀態。
        if (accepted && completedCurrentResponse) {
            this.clearPendingEvent()
            this.mainInstanceMap.confirmModal?.setAlpha(0)
            this.game?.clearStaleStateAfterResponse(event)
        }
    }
    showResponseFailureNotice = (message: string) => {
        this.responseFailureNotice?.destroy()
        const notice = this.scene.add
            .text(this.scene.scale.width / 2, 20, message, {
                fontSize: '20px',
                color: '#fff',
                backgroundColor: '#991b1b',
                padding: { x: 12, y: 8 },
                wordWrap: { width: 700 },
            })
            .setOrigin(0.5, 0)
            .setDepth(2000)
        this.responseFailureNotice = notice
        this.scene.time.delayedCall(10_000, () => {
            notice.destroy()
            if (this.responseFailureNotice === notice) this.responseFailureNotice = undefined
        })
    }
    // 後端接受回應後才清掉 event。
    clearPendingEvent = () => {
        this.event = ''
        this.eventData = null
    }
    // 安全網：自己出牌階段且這批事件沒有詢問自己時，清掉先前詢問殘留的狀態。
    // 回應中的詢問（殺／閃／桃／無懈／借刀／五穀）、畫面上仍開著的視窗，
    // 以及玩家自己正在進行的選牌／技能操作一律不動。
    clearStaleInteractionState = () => {
        if (this.pendingEventResponse) return
        const pendingReactiveEvents = [
            'AskKillEvent',
            'BorrowedSwordEvent',
            'AskDodgeEvent',
            'AskPeachEvent',
            'AskPlayWardEvent',
            'BountifulHarvestEvent',
        ]
        if (pendingReactiveEvents.includes(this.event)) return
        if (
            this.selectedCard ||
            this.guoSeMode ||
            this.qiXiMode ||
            this.longDanMode ||
            this.wuShengMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.playerPick
        ) {
            return
        }
        const { confirmModal, selectCardModal, suitModal } = this.mainInstanceMap
        if ([confirmModal, selectCardModal, suitModal].some((modal) => (modal?.alpha ?? 0) > 0)) {
            return
        }
        // 呼叫端已排除這批含 NotifyDiscardEvent（要求自己棄牌）的情況
        const clearDiscardMode = this.discardMode
        const hasLeftover = !!(
            this.event ||
            this.eventData ||
            this.reactionType ||
            this.reactionMode
        )
        if (!hasLeftover && !clearDiscardMode) return
        killLog('warn', '自己出牌階段清除殘留的互動狀態', this.getDebugSnapshot())
        this.event = ''
        this.eventData = null
        this.reactionType = ''
        this.reactionMode = false
        if (!clearDiscardMode) return
        this.discardMode = false
        this.discardCount = 0
        this.discardCards = []
        this.handCards.forEach((card) => {
            if (!card.selected) return
            card.selected = false
            this.scene.tweens.add({
                targets: card.instance,
                x: card.instance.x,
                y: card.instance.y + 20,
                duration: 300,
                ease: 'Power2',
            })
        })
        this.checkBtnInstance?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
    }
    getBorrowedSwordKillContext = () => {
        const data = this.eventData || {}
        const targetPlayerId = data.targetPlayerId || data.attackTargetPlayerId || ''
        return { targetPlayerId }
    }
    resetBorrowedSwordResponse = () => {
        this.cancelWuShengMode()
        this.event = ''
        this.eventData = null
        this.reactionType = ''
        this.reactionMode = false
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.mainInstanceMap.confirmModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
        this.handCards.forEach((card) => {
            card.instance.setAlpha(1)
        })
    }
    beginBorrowedSwordKill = (targetName: string) => {
        const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
        hintText?.setText(`請對${targetName}出一張殺`)
        this.hintInstance?.setAlpha(1)
        this.handCards.forEach((card) => {
            if (!this.isKillLikeCard(card)) {
                card.instance.setAlpha(0.3)
            }
        })
        this.mainInstanceMap.checkModal?.setAlpha(1)
    }
    handleBorrowedSwordEvent = () => {
        const { targetPlayerId } = this.getBorrowedSwordKillContext()
        const allPlayers = [...this.seats, this]
        const targetPlayer = allPlayers.find((player) => player.id === targetPlayerId)
        const targetName = targetPlayer?.general?.name || targetPlayerId || '指定目標'
        const jiJiangHint =
            this.isJiJiangAvailable() && this.hasAliveShuHelper()
                ? '\n（也可點「激將」請蜀勢力角色代你出殺）'
                : ''

        this.useConfirmModal({
            message: `是否對${targetName}出殺？${jiJiangHint}`,
            confirmText: '出殺',
            cancelText: '不出殺',
            handleConfirm: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
                this.beginBorrowedSwordKill(targetName)
            },
            handleCancel: () => {
                this.game?.declineBorrowedSword()
                this.resetBorrowedSwordResponse()
            },
        })
    }
    createSuitModal(scene: Phaser.Scene) {
        const background = scene.add.graphics()
        background.fillStyle(0x000000, 0.5)
        background.fillRect(0, 0, 600, 400)
        const messageText = scene.add.text(300, 100, '請選擇花色', {
            fontSize: '28px',
            color: '#fff',
            align: 'center',
            wordWrap: { width: 540 },
        })
        messageText.setOrigin(0.5)
        const suitButtons = SUIT_OPTIONS.map(({ symbol, color }, index) =>
            scene.add
                .text(90 + index * 140, 250, symbol, {
                    fontSize: '72px',
                    color,
                    backgroundColor: '#fff',
                    padding: { x: 16, y: 4 },
                })
                .setOrigin(0.5),
        )
        const popupContainer = scene.add.container(100, 100, [
            background,
            messageText,
            ...suitButtons,
        ])
        popupContainer.setSize(600, 400)
        popupContainer.setDepth(1000)
        popupContainer.setAlpha(0)
        this.mainInstanceMap.suitModal = popupContainer
        this.bindModalHandCardBlocker(popupContainer)
    }
    useSuitModal = ({
        message = '請選擇花色',
        handleConfirm = (_suit: SuitName) => {},
    }: {
        message?: string
        handleConfirm?: (suit: SuitName) => void
    }) => {
        if (this.ignoreDeadInteraction('選擇花色')) return
        const modal = this.mainInstanceMap.suitModal
        if (!modal) return
        const messageText = modal.getAt(1) as Phaser.GameObjects.Text
        messageText.setText(message)
        SUIT_OPTIONS.forEach(({ suit }, index) => {
            const button = modal.getAt(2 + index) as Phaser.GameObjects.Text
            button
                .setInteractive()
                .off('pointerdown')
                .on('pointerdown', () => handleConfirm(suit))
        })
        modal.setAlpha(1)
    }
    createConfirmModal(scene: Phaser.Scene) {
        // 確認視窗
        const background = scene.add.graphics()
        background.fillStyle(0x000000, 0.5) // 黑色，50% 透明度
        background.fillRect(0, 0, 600, 400) // 矩形位置和大小

        // 添加 "訊息提示"
        const messageText = scene.add.text(300, 100, '你要使用八卦陣嗎？', {
            fontSize: '32px',
            color: '#fff',
        })
        messageText.setOrigin(0.5)
        this.applyConfirmModalMessageLayout(messageText, '你要使用八卦陣嗎？')
        // 添加 "是" 按鈕
        const yesButton = scene.add
            .text(200, 250, '是', { fontSize: '32px', color: '#0f0' })
            .setInteractive()
            .on('pointerdown', () => {
                console.log('是 按鈕被按下')
                // 添加更多處理邏輯
            })
        yesButton.setOrigin(0.5)
        // 添加 "否" 按鈕
        const noButton = scene.add
            .text(400, 250, '否', { fontSize: '32px', color: '#f00' })
            .setInteractive()
            .on('pointerdown', () => {
                console.log('否 按鈕被按下')
                // 添加更多處理邏輯
            })
        noButton.setOrigin(0.5)
        // 創建一個容器來包含彈窗的所有組件
        const popupContainer = scene.add.container(100, 100, [
            background,
            messageText,
            yesButton,
            noButton,
        ])
        popupContainer.setSize(600, 400)
        popupContainer.setDepth(1000)
        popupContainer.setAlpha(0)
        this.mainInstanceMap.confirmModal = popupContainer
        this.bindModalHandCardBlocker(popupContainer)
        return
    }
    // 取消選牌的動畫結束後才清掉 selectedCard；若期間已改選別張牌，這裡會把新選的牌清掉
    clearSelectedCardAfterTween = (expectedCard: Card) => {
        if (this.selectedCard !== expectedCard) {
            killLog(
                'warn',
                '取消選牌動畫結束時 selectedCard 已被改選，仍將其清除',
                this.getDebugSnapshot(),
            )
        }
        this.selectedCard = null
    }
    getDebugSnapshot = () => {
        const selectedCard = this.selectedCard
        const isReactiveEvent = [
            'AskKillEvent',
            'BorrowedSwordEvent',
            'AskDodgeEvent',
            'AskPeachEvent',
            'AskPlayWardEvent',
        ].includes(this.event)
        const activePlayer = this.game?.getActivePlayer()
        const suspects: string[] = []
        // 自己回合要出牌時 event 仍殘留，會導致 handleCheckClick 的 !this.event 分支不成立
        if (this.event && activePlayer === this.id && !isReactiveEvent) {
            suspects.push(`STALE_EVENT:${this.event}`)
        }
        if (this.viperSpearMode) suspects.push('viperSpearMode=true')
        if (this.heavenlyDoubleHalberdMode) suspects.push('heavenlyDoubleHalberdMode=true')
        if (this.discardMode) suspects.push('discardMode=true')
        if (selectedCard && !selectedCard.instance?.active) suspects.push('selectedCard 已被銷毀')
        return {
            suspects,
            meId: this.id,
            activePlayer,
            event: this.event,
            eventData: this.eventData,
            reactionType: this.reactionType,
            reactionMode: this.reactionMode,
            discardMode: this.discardMode,
            viperSpearMode: this.viperSpearMode,
            heavenlyDoubleHalberdMode: this.heavenlyDoubleHalberdMode,
            selectedCard: selectedCard ? { id: selectedCard.id, name: selectedCard.name } : null,
            selectedCardPlayed: selectedCard?.played,
            targets: (this.game?.selectTargetPlayers || []).map((p) => p.id),
            checkModalAlpha: this.mainInstanceMap.checkModal?.alpha,
            confirmModalAlpha: this.mainInstanceMap.confirmModal?.alpha,
            selectCardModalAlpha: this.mainInstanceMap.selectCardModal?.alpha,
            showKill: this.game?.gameData?.round?.showKill,
            weapon: this.equipments[0],
            handCount: this.handCards.length,
            outOfDistance: this.seats.map((p) => ({ id: p.id, out: p.isOutofDistance, hp: p.hp })),
        }
    }
    handleCheckClick = () => {
        if (this.ignoreDeadInteraction('確認出牌')) return
        const cardBefore = this.selectedCard
        const blockedBefore = this.blockedReasonCount
        const eventBefore = this.event
        const snapshot = this.getDebugSnapshot()
        killLog('info', '確定 被點擊', snapshot)
        try {
            this.handleCheckClickInternal()
            if (eventBefore && !this.event) this.clearLongDanMode()
        } catch (error) {
            killLog('error', 'handleCheckClick 發生例外', { error: String(error), snapshot })
            throw error
        }
        // 沒有送出(selectedCard 沒被消耗)、也沒有任何阻擋訊息 = 靜默失敗
        if (
            cardBefore &&
            this.selectedCard === cardBefore &&
            this.blockedReasonCount === blockedBefore
        ) {
            killLog('error', '確定 被點擊但沒有任何動作(靜默失敗)', snapshot)
        }
    }
    // 目前已選、將成為殺或決鬥目標的角色（借刀殺人只算殺的目標 C，不算 B）
    getSelectedKillOrDuelTargets = (): Player[] => {
        if (!this.game?.isSelectingKillOrDuelTarget?.()) return []
        if (this.playerPick) {
            return this.playerPick.selected
                ? [this.playerPick.selected]
                : [...this.playerPick.selectedList]
        }
        if (this.viperSpearMode) return this.viperSpearTarget ? [this.viperSpearTarget] : []
        const targets = this.game.selectTargetPlayers || []
        return this.selectedCard?.name === '借刀殺人' ? targets.slice(1) : [...targets]
    }
    removeSelectedKillOrDuelTarget = (player: Player): boolean => {
        const game = this.game
        if (
            !game ||
            !this.getSelectedKillOrDuelTargets().some((target) => target.id === player.id)
        )
            return false
        player.setPlayerSelected(false)
        if (this.playerPick) {
            if (this.playerPick.selected?.id === player.id) this.playerPick.selected = null
            this.playerPick.selectedList = this.playerPick.selectedList.filter(
                (target) => target.id !== player.id,
            )
        } else if (this.viperSpearMode) {
            this.viperSpearTarget = null
        } else {
            game.selectTargetPlayers = game.selectTargetPlayers.filter(
                (target) => target.id !== player.id,
            )
            if (
                this.heavenlyDoubleHalberdMode ||
                (this.selectedCard && this.isKillLikeCard(this.selectedCard))
            ) {
                this.updateKillTargetSelectionHint(
                    game.selectTargetPlayers.length,
                    this.heavenlyDoubleHalberdMode ? 3 : 1,
                    this.heavenlyDoubleHalberdMode,
                )
            }
        }
        return true
    }
    handleCheckClickInternal = () => {
        if (this.ignoreDeadInteraction('送出出牌')) return
        console.log('確認 按鈕被按下', this.selectedCard, this.event)
        if (this.wuShengSubmission) return
        // 選目標後諸葛亮才打光手牌（空城生效）：不送出，提示改選其他目標
        const kongChengTarget = this.getSelectedKillOrDuelTargets().find(isKillOrDuelImmune)
        if (kongChengTarget) {
            this.showKillBlockedReason(kongChengBlockedReason(kongChengTarget))
            return
        }
        if (this.qiXiMode) {
            void this.submitQiXi()
            return
        }
        if (this.wuShengMode) {
            this.submitWuSheng()
            return
        }
        if (this.playerPick) {
            if (this.playerPick.maxSelections > 1) {
                const targets = this.playerPick.selectedList
                if (targets.length === 0) {
                    this.showKillBlockedReason('請至少選擇一位目標。')
                    return
                }
                this.playerPick.onConfirmMany?.(targets)
                return
            }
            const target = this.playerPick.selected
            if (!target) {
                this.showKillBlockedReason('請先選擇一位目標。')
                return
            }
            this.playerPick.onConfirm(target)
            return
        }
        if (this.guoSeMode && (this.selectedCard || this.selectedConversionEquipmentId)) {
            this.submitGuoSe()
            return
        }
        if (this.selectedCard && this.isLongDanConvertedCard(this.selectedCard)) {
            this.submitLongDan()
            return
        }
        if (this.selectedCard?.name === '殺' && !this.canUseCardAsKill(this.selectedCard)) {
            this.showKillBlockedReason(
                '不能出殺：本回合已經出過一張殺，除非使用諸葛連弩或特殊連續出殺效果。',
            )
            return
        }
        if (this.viperSpearMode && !this.discardMode) {
            this.startViperSpearDiscard()
            return
        }
        if (this.heavenlyDoubleHalberdMode && this.selectedCard?.name === '殺') {
            const targets = this.game?.selectTargetPlayers || []
            if (targets.length === 0) {
                console.log('方天畫戟至少需要選擇一名目標')
                this.showKillBlockedReason('不能出殺：方天畫戟至少需要選擇一位目標。')
                return
            }
            const card = this.selectedCard
            this.game?.useHeavenlyDoubleHalberdKill(
                card.id,
                targets.map((target) => target.id),
            )
            targets.forEach((target) => {
                atkLine({
                    endPoint: new Phaser.Math.Vector2(target.instance.x, target.instance.y),
                    scene: this.scene,
                })
            })
            this.selectedCard = null
            card.playCard()
            this.clearHeavenlyDoubleHalberdMode(false)
            this.resetOutofDistance()
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.hintInstance?.setAlpha(0)
            return
        }
        if (!this.event && this.selectedCard?.name === '借刀殺人') {
            const [borrowedPlayer, attackTargetPlayer] = this.game?.selectTargetPlayers || []
            if (!borrowedPlayer || !attackTargetPlayer) {
                this.showKillBlockedReason('借刀殺人必須依序選擇持有武器者與受攻擊者。')
                return
            }
            const card = this.selectedCard
            this.gamePlayCardHandler(card)
            card.playCard()
            this.selectedCard = null
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.resetOutofDistance()
            return
        }
        if (this.event === 'AskDodgeEvent' || this.event === 'AskPeachEvent') {
            if (this.selectedCard === null) {
                return
            }
            if (this.event === 'AskDodgeEvent' && !this.canUseCardAsDodge(this.selectedCard)) {
                return
            }
            if (this.event === 'AskPeachEvent' && this.selectedCard.name !== '桃') {
                return
            }
            this.gamePlayCardHandler(this.selectedCard, this.event)
            const card = this.selectedCard
            this.selectedCard = null
            card.playCard({ effectName: this.event === 'AskDodgeEvent' ? '閃' : '桃' })
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.reactionType = ''
            this.reactionMode = false
            this.hintInstance?.setAlpha(0)
            this.handCards.forEach((card) => {
                card.instance.setAlpha(1)
            })
            this.event = ''
        }
        if (!this.event && this.selectedCard?.name === '殺') {
            const targetPlayer = this.game?.selectTargetPlayers[0]
            if (!targetPlayer) {
                this.showKillBlockedReason('不能出殺：請先選擇攻擊目標。')
                return
            }
            const card = this.selectedCard
            this.game?.playActiveKill(card.id, targetPlayer.id)
            atkLine({
                endPoint: new Phaser.Math.Vector2(targetPlayer.instance.x, targetPlayer.instance.y),
                scene: this.scene,
            })
            this.selectedCard = null
            card.playCard()
            targetPlayer.setPlayerSelected(false)
            this.game!.selectTargetPlayers = []
            this.resetOutofDistance()
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.hintInstance?.setAlpha(0)
            return
        }
        if (this.selectedCard?.name === '桃') {
            // 主動出桃
            const card = this.selectedCard
            this.selectedCard = null
            card.playCard()
            this.gamePlayCardHandler(card)
            this.mainInstanceMap.checkModal?.setAlpha(0)
            return
        }
        if (this.selectedCard?.name === '南蠻入侵' || this.selectedCard?.name === '萬箭齊發') {
            this.seats.forEach((player) => {
                atkLine({
                    endPoint: new Phaser.Math.Vector2(player.instance.x, player.instance.y),
                    scene: this.scene,
                })
            })
            const card = this.selectedCard
            this.selectedCard = null
            card.playCard()
            this.gamePlayCardHandler(card)
            this.mainInstanceMap.checkModal?.setAlpha(0)
        }
        if (this.selectedCard?.name === '決鬥' || this.selectedCard?.name === '樂不思蜀') {
            if (!this.game?.selectTargetPlayers.length) {
                // 第一次確認：隱藏 checkModal，讓玩家選擇目標
                this.showKillBlockedReason('不能出殺：請先選擇對戰目標。')
                this.mainInstanceMap.checkModal?.setAlpha(0)
                return
            }
            // 第二次確認：出牌
            const targetPlayer = this.game?.selectTargetPlayers[0]
            if (
                this.selectedCard.name === '樂不思蜀' &&
                targetPlayer &&
                isSnatchOrContentmentImmune(targetPlayer)
            ) {
                this.showKillBlockedReason(qianXunBlockedReason(targetPlayer))
                return
            }
            if (targetPlayer) {
                atkLine({
                    endPoint: new Phaser.Math.Vector2(
                        targetPlayer.instance.x,
                        targetPlayer.instance.y,
                    ),
                    scene: this.scene,
                })
            }
            const card = this.selectedCard
            this.selectedCard = null
            card.playCard()
            this.gamePlayCardHandler(card)
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.resetOutofDistance()
            return
        }
        if (this.event === 'BorrowedSwordEvent') {
            if (this.selectedCard?.name !== '殺') {
                this.showKillBlockedReason(
                    '不能出殺：目前選中的並不是「殺」，請選擇一張殺牌再確認。',
                )
                return
            }
            const { targetPlayerId } = this.getBorrowedSwordKillContext()
            if (!targetPlayerId) {
                this.showKillBlockedReason('不能出殺：借刀殺人缺少指定攻擊目標。')
                return
            }
            const card = this.selectedCard
            this.game?.respondToBorrowedSword(card.id, targetPlayerId)
            const targetPlayer = this.seats.find((player) => player.id === targetPlayerId)
            if (targetPlayer) {
                atkLine({
                    endPoint: new Phaser.Math.Vector2(
                        targetPlayer.instance.x,
                        targetPlayer.instance.y,
                    ),
                    scene: this.scene,
                })
            }
            this.selectedCard = null
            card.playCard()
            this.resetBorrowedSwordResponse()
            return
        }
        if (this.event === 'AskKillEvent') {
            if (this.selectedCard?.name !== '殺') {
                this.showKillBlockedReason(
                    '不能出殺：目前選中的並不是「殺」，請選擇一張殺牌再確認。',
                )
                return
            }
            this.gamePlayCardHandler(this.selectedCard, this.event)
            const card = this.selectedCard
            this.selectedCard = null
            card.playCard()
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.hintInstance?.setAlpha(0)
            this.handCards.forEach((card) => {
                card.instance.setAlpha(1)
            })
            this.event = ''
            this.reactionType = ''
            this.reactionMode = false
        }
        if (this.event === 'AskPlayWardEvent') {
            if (this.selectedCard?.name !== '無懈可擊') {
                return
            }
            this.gamePlayCardHandler(this.selectedCard, this.event)
            const card = this.selectedCard
            this.selectedCard = null
            card.playCard()
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.hintInstance?.setAlpha(0)
            this.handCards.forEach((card) => {
                card.instance.setAlpha(1)
            })
            this.event = ''
        }
    }
    handleCancelClick = () => {
        if (this.ignoreDeadInteraction('取消出牌')) return
        console.log('否 按鈕被按下')
        if (this.wuShengSubmission) return
        if (this.qiXiMode) {
            if (!this.qiXiSubmission) this.cancelQiXiMode()
            return
        }
        this.cancelWuShengMode()
        if (this.playerPick) {
            this.playerPick.onCancel()
            return
        }
        if (this.viperSpearMode) {
            this.clearViperSpearState(this.isKillResponseEvent())
            return
        }
        if (this.heavenlyDoubleHalberdMode) {
            this.clearHeavenlyDoubleHalberdMode(false)
        }
        this.clearLongDanMode()
        if (
            this.event === 'AskDodgeEvent' ||
            this.event === 'AskPeachEvent' ||
            this.event === 'AskKillEvent' ||
            this.event === 'AskPlayWardEvent'
        ) {
            this.gamePlayCardHandler({}, this.event)
            this.event = ''
        }
        if (this.event === 'BorrowedSwordEvent') {
            this.game?.declineBorrowedSword()
            this.resetBorrowedSwordResponse()
            return
        }
        this.reactionType = ''
        if (this.hintInstance) this.hintInstance.setAlpha(0)
        // if (this.event === 'AskKillEvent') {
        //     this.handCards.forEach((card) => {
        //         card.instance.setAlpha(1)
        //     })
        //     this.event = ''
        // }
        this.handCards.forEach((card) => {
            card.instance.setAlpha(1)
        })
        this.mainInstanceMap.checkModal?.setAlpha(0)
        if (this.game) {
            this.game.selectTargetPlayers.forEach((p) => p.setPlayerSelected(false))
            this.game.selectTargetPlayers = []
        }
        if (this.selectedCard) {
            const deselectedCard = this.selectedCard
            this.selectedCard.instance.setAlpha(1)
            this.scene.tweens.add({
                targets: this.selectedCard.instance,
                x: this.selectedCard.instance.x,
                y: this.selectedCard.instance.y + 20,
                duration: 500, // 持續時間（毫秒）
                ease: 'Power2',
                onComplete: () => {
                    this.clearSelectedCardAfterTween(deselectedCard)
                },
            })
        }
        if (this.guoSeMode) {
            this.selectedConversionEquipmentId = null
            this.applyGuoSeMode()
        }
        if (this.longDanMode) {
            this.applyLongDanMode()
        }
    }
    beginPlayerPick = ({
        message,
        candidates,
        onConfirm = () => {},
        onConfirmMany,
        onCancel,
        maxSelections = 1,
        targetsKill = false,
        getCandidates,
    }: {
        message: string
        candidates: Player[]
        onConfirm?: (player: Player) => void
        onConfirmMany?: (players: Player[]) => void
        onCancel: () => void
        maxSelections?: number
        targetsKill?: boolean
        getCandidates?: () => Player[]
    }) => {
        if (this.ignoreDeadInteraction('選擇玩家')) return
        this.playerPick = {
            candidates: (getCandidates ? getCandidates() : candidates).filter(
                (player) => !player.isDead?.(),
            ),
            selected: null,
            selectedList: [],
            maxSelections,
            onConfirm,
            onConfirmMany,
            onCancel,
            targetsKill,
            getCandidates,
        }
        this.seats.forEach((player) => {
            player.setPlayerSelected(false)
            player.setOutOfDistance(
                !this.playerPick?.candidates.some((candidate) => candidate.id === player.id),
            )
        })
        const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
        hintText?.setText(message)
        this.hintInstance?.setAlpha(1)
        this.mainInstanceMap.checkModal?.setAlpha(1)
    }
    handlePlayerPickClick = (player: Player) => {
        const pick = this.playerPick
        if (!pick || this.isDead() || player.isDead?.() || player.isOutofDistance) return
        if (pick.maxSelections > 1) {
            const index = pick.selectedList.findIndex((p) => p.id === player.id)
            if (index >= 0) {
                player.setPlayerSelected(false)
                pick.selectedList.splice(index, 1)
                return
            }
            if (pick.selectedList.length >= pick.maxSelections) return
            player.setPlayerSelected(true, 'to')
            pick.selectedList.push(player)
            return
        }
        if (pick.selected?.id === player.id) {
            player.setPlayerSelected(false)
            pick.selected = null
            return
        }
        pick.selected?.setPlayerSelected(false)
        player.setPlayerSelected(true, 'to')
        pick.selected = player
    }
    clearPlayerPick = () => {
        if (!this.playerPick) return
        this.playerPick.selected?.setPlayerSelected(false)
        this.playerPick.selectedList.forEach((player) => player.setPlayerSelected(false))
        this.playerPick = null
        this.resetOutofDistance()
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
    }
    isGuoSeAvailable = () => {
        return this.general?.name === '大喬' || this.generalId === 'WU006'
    }
    isDiamondCard = (card: Card) => {
        return this.isDiamondCardId(card.id)
    }
    isDiamondCardId = (cardId?: ThreeKingdomsCardIds | null) => {
        if (!cardId) return false
        return threeKingdomsCards[cardId]?.suit === 'diamond'
    }
    // 在裝備欄上標出可當轉化來源的裝備（符合 isEligible），點擊時呼叫 onSelect。
    // 已選中的裝備（selectedConversionEquipmentId）以實心底色標示。
    showConversionEquipmentOptions = (
        isEligible: (cardId: ThreeKingdomsCardIds) => boolean,
        onSelect: (cardId: ThreeKingdomsCardIds) => void,
    ) => {
        this.clearConversionEquipmentOptions()
        for (let i = 0; i < this.equipmentKeys.length; i++) {
            const cardId = this.equipments[i]
            const equipmentInstance = this.instanceMap[this.equipmentKeys[i]]
            if (!cardId || !equipmentInstance || !isEligible(cardId)) continue
            const isSelected = this.selectedConversionEquipmentId === cardId
            const highlight = this.scene.add.rectangle(100, 12, 160, 24, 0x3b82f6, 0.25)
            highlight.setAlpha(isSelected ? 1 : 0)
            const border = this.scene.add.graphics()
            border.lineStyle(2, 0x3b82f6, 1)
            border.strokeRoundedRect(16, -4, 168, 32, 8)
            const hitArea = this.scene.add.rectangle(100, 12, 160, 24, 0xffffff, 0.001)
            hitArea.setInteractive({ useHandCursor: true })
            bindCardTooltip(this.scene, hitArea, threeKingdomsCards[cardId].name)
            hitArea.on('pointerdown', () => onSelect(cardId))
            equipmentInstance.add([highlight, border, hitArea])
            this.conversionEquipmentOverlays.push(highlight, border, hitArea)
        }
    }
    clearConversionEquipmentOptions = () => {
        this.conversionEquipmentOverlays.forEach((overlay) => overlay.destroy())
        this.conversionEquipmentOverlays = []
    }
    // 技能鈕固定在武將卡的資訊列右側（手牌數的右邊），避免遮擋其他資訊。
    // 同一武將有兩顆技能鈕時（劉備：仁德＋激將）以 layout 'left' / 'right' 並排縮窄顯示
    createSkillButton = (
        scene: Phaser.Scene,
        text: string,
        color: number,
        onClick: () => void,
        layout: 'single' | 'left' | 'right' = 'single',
    ) => {
        const { x, width } =
            layout === 'left'
                ? { x: 28, width: 44 }
                : layout === 'right'
                  ? { x: 76, width: 44 }
                  : { x: 54, width: 72 }
        const background = scene.add.rectangle(0, 0, width, 28, color)
        const label = scene.add.text(0, 0, text, { fontSize: '18px', color: '#fff' })
        label.setOrigin(0.5)
        const container = scene.add.container(x, -14, [background, label])
        bindSkillTooltip(scene, background, text)
        background.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
            if (this.ignoreDeadInteraction(`發動${text}`)) return
            onClick()
        })
        this.instance.add(container)
        return container
    }
    createGuoSeButton = (scene: Phaser.Scene) => {
        if (!this.isGuoSeAvailable()) return
        this.guoSeButton = this.createSkillButton(scene, '國色', 0x3b82f6, () =>
            this.handleGuoSeButtonClick(),
        )
    }
    handleGuoSeButtonClick = () => {
        if (this.guoSeMode) {
            this.cancelGuoSeMode()
            return
        }
        const isMyTurn = this.game?.getActivePlayer() === this.id
        if (!isMyTurn || this.event || this.discardMode || this.reactionMode) {
            this.showKillBlockedReason('國色只能在自己的出牌階段發動。')
            return
        }
        if (this.viperSpearMode || this.heavenlyDoubleHalberdMode) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        if (
            !this.handCards.some((card) => !card.played && this.isDiamondCard(card)) &&
            !this.equipments.some((cardId) => this.isDiamondCardId(cardId))
        ) {
            this.showKillBlockedReason('你沒有方塊牌（手牌或裝備區），無法發動國色。')
            return
        }
        if (this.selectedCard) {
            this.handleCancelClick()
        }
        this.guoSeMode = true
        this.applyGuoSeMode()
    }
    applyGuoSeMode = () => {
        this.handCards.forEach((card) => {
            card.instance.setAlpha(this.isDiamondCard(card) ? 1 : 0.3)
        })
        this.guoSeButton?.setScale(1.1)
        this.applyGuoSeEquipmentOptions()
        const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
        hintText?.setText('國色：請選擇一張方塊牌（手牌或裝備區），當作樂不思蜀')
        this.hintInstance?.setAlpha(1)
    }
    applyGuoSeEquipmentOptions = () => {
        this.showConversionEquipmentOptions(
            (cardId) => this.isDiamondCardId(cardId),
            (cardId) => this.handleGuoSeEquipmentClick(cardId),
        )
    }
    handleGuoSeEquipmentClick = (cardId: ThreeKingdomsCardIds) => {
        if (!this.guoSeMode || this.event) return
        this.handleConversionEquipmentClick(cardId)
    }

    handleConversionEquipmentClick = (cardId: ThreeKingdomsCardIds) => {
        // 改選裝備：把已選的手牌放回去
        this.deselectConversionHandCard()
        if (this.game) {
            this.game.selectTargetPlayers.forEach((player) => player.setPlayerSelected(false))
            this.game.selectTargetPlayers = []
        }
        if (this.selectedConversionEquipmentId === cardId) {
            this.selectedConversionEquipmentId = null
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.resetOutofDistance()
        } else {
            this.selectedConversionEquipmentId = cardId
            this.resetOutofDistance()
            this.mainInstanceMap.checkModal?.setAlpha(1)
        }
        this.refreshConversionEquipmentOptions()
        if (this.wuShengMode) this.updateWuShengTargets()
        if (this.qiXiMode) this.updateQiXiTargets()
        if (this.guoSeMode) this.game?.refreshSnatchOrContentmentTargetSelection()
    }

    deselectConversionHandCard = () => {
        const card = this.selectedCard
        if (!card) return
        this.selectedCard = null
        this.scene.tweens.add({
            targets: card.instance,
            x: card.instance.x,
            y: card.instance.y + 20,
            duration: 500,
            ease: 'Power2',
        })
    }
    handleGuoSeCardClick = (card: Card) => {
        if (!this.isDiamondCard(card)) return
        this.handleConversionCardClick(card)
    }

    refreshConversionEquipmentOptions = () => {
        if (this.qiXiMode) {
            this.showConversionEquipmentOptions(
                (cardId) => this.isBlackCardId(cardId),
                (cardId) => this.handleQiXiEquipmentClick(cardId),
            )
        } else if (this.wuShengMode) {
            this.showConversionEquipmentOptions(
                (cardId) => this.isRedCardId(cardId),
                (cardId) => this.handleWuShengEquipmentClick(cardId),
            )
        } else if (this.guoSeMode) {
            this.applyGuoSeEquipmentOptions()
        }
    }

    handleConversionCardClick = (card: Card) => {
        // 改選手牌：取消已選的裝備
        if (this.selectedConversionEquipmentId) {
            this.selectedConversionEquipmentId = null
            this.refreshConversionEquipmentOptions()
        }
        const previousCard = this.selectedCard
        if (previousCard) {
            this.scene.tweens.add({
                targets: previousCard.instance,
                x: previousCard.instance.x,
                y: previousCard.instance.y + 20,
                duration: 500,
                ease: 'Power2',
            })
        }
        if (this.game) {
            this.game.selectTargetPlayers.forEach((player) => player.setPlayerSelected(false))
            this.game.selectTargetPlayers = []
        }
        if (previousCard === card) {
            this.selectedCard = null
            this.mainInstanceMap.checkModal?.setAlpha(0)
            this.resetOutofDistance()
            return
        }
        this.selectedCard = card
        this.scene.tweens.add({
            targets: card.instance,
            x: card.instance.x,
            y: card.instance.y - 20,
            duration: 500,
            ease: 'Power2',
        })
        this.resetOutofDistance()
        if (this.wuShengMode) this.updateWuShengTargets()
        if (this.qiXiMode) this.updateQiXiTargets()
        if (this.guoSeMode) this.game?.refreshSnatchOrContentmentTargetSelection()
        this.mainInstanceMap.checkModal?.setAlpha(1)
    }
    submitGuoSe = async () => {
        const card = this.selectedCard
        const equipmentId = card ? null : this.selectedConversionEquipmentId
        const sourceCardId = card?.id ?? equipmentId
        const targetPlayer = this.game?.selectTargetPlayers[0]
        if (!sourceCardId) return
        if (!targetPlayer) {
            this.showKillBlockedReason('國色：請先選擇樂不思蜀的目標。')
            this.mainInstanceMap.checkModal?.setAlpha(0)
            return
        }
        if (isSnatchOrContentmentImmune(targetPlayer)) {
            this.showKillBlockedReason(qianXunBlockedReason(targetPlayer))
            return
        }
        try {
            await this.game?.useSkillEffect('國色', 'CONTENTMENT', [sourceCardId], targetPlayer.id)
        } catch (error: any) {
            const data = error?.response?.data
            console.error('國色 API 失敗', error?.response?.status, data)
            this.showKillBlockedReason(
                `國色發動失敗：${data?.message ?? error?.message ?? '未知錯誤'}`,
            )
            return
        }
        atkLine({
            endPoint: new Phaser.Math.Vector2(targetPlayer.instance.x, targetPlayer.instance.y),
            scene: this.scene,
        })
        targetPlayer.setPlayerSelected(false)
        if (this.game) this.game.selectTargetPlayers = []
        this.selectedCard = null
        // 裝備區的牌由後端狀態更新移出裝備欄；手牌才需要播出牌動畫
        if (card) card.playCard({ effectName: '樂不思蜀' })
        else this.scene.playCardEffect('樂不思蜀')
        this.clearGuoSeMode()
    }
    cancelGuoSeMode = () => {
        const card = this.selectedCard
        if (card) {
            this.selectedCard = null
            this.scene.tweens.add({
                targets: card.instance,
                x: card.instance.x,
                y: card.instance.y + 20,
                duration: 500,
                ease: 'Power2',
            })
        }
        if (this.game) {
            this.game.selectTargetPlayers.forEach((player) => player.setPlayerSelected(false))
            this.game.selectTargetPlayers = []
        }
        this.clearGuoSeMode()
    }
    clearGuoSeMode = () => {
        if (!this.guoSeMode) return
        this.guoSeMode = false
        this.selectedConversionEquipmentId = null
        this.guoSeButton?.setScale(1)
        this.clearConversionEquipmentOptions()
        this.handCards.forEach((card) => card.instance.setAlpha(1))
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
    }
    isKuRouAvailable = () => {
        return this.general?.name === '黃蓋' || this.generalId === 'WU004'
    }
    createKuRouButton = (scene: Phaser.Scene) => {
        if (!this.isKuRouAvailable()) return
        this.kuRouButton = this.createSkillButton(scene, '苦肉', 0xdc2626, () =>
            this.handleKuRouButtonClick(),
        )
    }
    handleKuRouButtonClick = () => {
        const isMyTurn = this.game?.getActivePlayer() === this.id
        if (!isMyTurn || this.event || this.discardMode || this.reactionMode) {
            this.showKillBlockedReason('苦肉只能在自己的出牌階段發動。')
            return
        }
        if (
            this.guoSeMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.selectedCard ||
            this.playerPick
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        this.useConfirmModal({
            message:
                this.hp <= 1
                    ? '是否發動苦肉？你將進入瀕死狀態，摸兩張牌'
                    : '是否發動苦肉？失去 1 點體力，摸兩張牌',
            confirmText: '發動',
            cancelText: '取消',
            handleConfirm: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
                this.game?.useSkillEffect('苦肉', 'ACCEPT')
            },
            handleCancel: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
            },
        })
    }
    isFanJianAvailable = () => {
        return this.general?.name === '周瑜' || this.generalId === 'WU005'
    }
    createFanJianButton = (scene: Phaser.Scene) => {
        if (!this.isFanJianAvailable()) return
        this.fanJianButton = this.createSkillButton(scene, '反間', 0x7c3aed, () =>
            this.handleFanJianButtonClick(),
        )
    }
    handleFanJianButtonClick = () => {
        const isMyTurn = this.game?.getActivePlayer() === this.id
        if (!isMyTurn || this.event || this.discardMode || this.reactionMode) {
            this.showKillBlockedReason('反間只能在自己的出牌階段發動。')
            return
        }
        if (
            this.guoSeMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.selectedCard ||
            this.playerPick
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        const handCardIds = (this.hand.cardIds as ThreeKingdomsCardIds[]).filter(Boolean)
        const candidates = this.seats.filter((player) => player.hp > 0)
        if (handCardIds.length === 0 || candidates.length === 0) {
            this.showKillBlockedReason('你沒有手牌可交給目標，無法發動反間。')
            return
        }
        const finish = () => {
            this.closeSelectCardModal()
            this.clearPlayerPick()
        }
        this.useConfirmModal({
            message: '是否發動反間？每回合限一次。選一張手牌交給目標，目標猜錯花色時受 1 點傷害。',
            confirmText: '發動',
            cancelText: '取消',
            handleConfirm: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
                this.useSelectCardModal({
                    type: 'small',
                    message: '反間：選擇一張手牌交給目標',
                    cardIds: handCardIds,
                    confirmText: '選擇',
                    cancelText: '取消',
                    handleConfirm: (cardId) => {
                        this.beginPlayerPick({
                            message: '反間：請選擇目標角色',
                            candidates,
                            onConfirm: (target) =>
                                this.submitFanJian(String(cardId), target, finish),
                            onCancel: finish,
                        })
                    },
                    handleCancel: finish,
                })
            },
            handleCancel: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
            },
        })
    }
    submitFanJian = async (cardId: string, target: Player, finish: () => void) => {
        try {
            await this.game?.useSkillEffect('反間', 'ACCEPT', [cardId], target.id)
        } catch (error: any) {
            const data = error?.response?.data
            console.error('反間 API 失敗', error?.response?.status, data)
            finish()
            this.showKillBlockedReason(
                `反間發動失敗：${data?.message ?? error?.message ?? '未知錯誤'}`,
            )
            return
        }
        atkLine({
            endPoint: new Phaser.Math.Vector2(target.instance.x, target.instance.y),
            scene: this.scene,
        })
        finish()
    }
    isJieYinAvailable = () => {
        return this.general?.name === '孫尚香' || this.generalId === 'WU008'
    }
    createJieYinButton = (scene: Phaser.Scene) => {
        if (!this.isJieYinAvailable()) return
        this.jieYinButton = this.createSkillButton(scene, '結姻', 0xec4899, () =>
            this.handleJieYinButtonClick(),
        )
    }
    // 結姻可選的目標：存活、不是自己、男性、已受傷。
    // 性別與體力上限取自 assets/generalCards.json（Player.general），主公體力上限 +1（同 initHpInstance）。
    getJieYinCandidates = (): Player[] => {
        return this.seats.filter((player) => {
            if (player.id === this.id || player.hp <= 0) return false
            if (player.general?.gender !== 'male') return false
            const maxHp = (player.general?.hp ?? 0) + (player.roleId === 'Monarch' ? 1 : 0)
            return player.hp < maxHp
        })
    }
    handleJieYinButtonClick = () => {
        const isMyTurn = this.game?.getActivePlayer() === this.id
        if (!isMyTurn || this.event || this.discardMode || this.reactionMode) {
            this.showKillBlockedReason('結姻只能在自己的出牌階段發動。')
            return
        }
        if (
            this.guoSeMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.selectedCard ||
            this.playerPick ||
            this.jieYinSubmitting
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        const handCardIds = (this.hand.cardIds as ThreeKingdomsCardIds[]).filter(Boolean)
        if (handCardIds.length < 2) {
            this.showKillBlockedReason('你的手牌不足 2 張，無法發動結姻。')
            return
        }
        const candidates = this.getJieYinCandidates()
        if (candidates.length === 0) {
            this.showKillBlockedReason('場上沒有已受傷的男性角色，無法發動結姻。')
            return
        }
        const finish = () => {
            this.closeSelectCardModal()
            this.clearPlayerPick()
        }
        this.useConfirmModal({
            message:
                '是否發動結姻？每回合限一次。棄置兩張手牌，並選擇一名已受傷的男性角色，你與其各回復 1 點體力。',
            confirmText: '發動',
            cancelText: '取消',
            handleConfirm: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
                this.useSelectCardModal({
                    type: 'small',
                    message: '結姻：選擇兩張手牌棄置',
                    cardIds: handCardIds,
                    maxSelectionCount: 2,
                    minSelectionCount: 2,
                    confirmText: '確定',
                    cancelText: '取消',
                    handleConfirm: (cardIds: ThreeKingdomsCardIds[]) => {
                        const selectedIds = cardIds.map(String)
                        this.beginPlayerPick({
                            message: '結姻：請選擇一名已受傷的男性角色',
                            candidates,
                            onConfirm: (target) => this.submitJieYin(selectedIds, target, finish),
                            onCancel: finish,
                        })
                    },
                    handleCancel: finish,
                })
            },
            handleCancel: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
            },
        })
    }
    submitJieYin = async (cardIds: string[], target: Player, finish: () => void) => {
        if (this.jieYinSubmitting) return
        this.jieYinSubmitting = true
        try {
            await this.game?.useSkillEffect('結姻', 'ACCEPT', cardIds, target.id)
        } catch (error: any) {
            const data = error?.response?.data
            console.error('結姻 API 失敗', error?.response?.status, data)
            finish()
            this.showKillBlockedReason(
                `結姻發動失敗：${data?.message ?? error?.message ?? '未知錯誤'}`,
            )
            return
        } finally {
            this.jieYinSubmitting = false
        }
        finish()
    }
    isZhiHengAvailable = () => {
        return this.general?.name === '孫權' || this.generalId === 'WU001'
    }
    createZhiHengButton = (scene: Phaser.Scene) => {
        if (!this.isZhiHengAvailable()) return
        this.zhiHengButton = this.createSkillButton(scene, '制衡', 0x0891b2, () =>
            this.handleZhiHengButtonClick(),
        )
    }
    handleZhiHengButtonClick = () => {
        if (!this.isZhiHengAvailable()) return
        if (
            this.game?.getActivePlayer() !== this.id ||
            this.game?.gameData.round?.roundPhase !== 'Action' ||
            this.game?.gameData.round?.currentRoundPlayer !== this.id ||
            this.event ||
            this.discardMode ||
            this.reactionMode ||
            this.hp <= 0
        ) {
            this.showKillBlockedReason('制衡只能在自己的出牌階段發動。')
            return
        }
        if (
            this.hasOpenModal() ||
            this.zhiHengSubmitting ||
            this.guoSeMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.selectedCard ||
            this.playerPick
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        const cardIds = [
            ...new Set(
                [...(this.hand.cardIds as ThreeKingdomsCardIds[]), ...this.equipments].filter(
                    Boolean,
                ),
            ),
        ]
        if (cardIds.length === 0) {
            this.showKillBlockedReason('你沒有手牌或裝備可棄置，無法發動制衡。')
            return
        }
        this.useConfirmModal({
            message: '是否發動制衡？選擇至少一張手牌或裝備棄置，然後摸等量的牌。',
            confirmText: '發動',
            cancelText: '取消',
            handleConfirm: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
                this.useSelectCardModal({
                    type: 'small',
                    message: '制衡：選擇至少一張手牌或裝備棄置，摸等量的牌（可跨頁選擇）',
                    cardIds,
                    paginateCards: true,
                    cardLabel: (cardId) =>
                        `${
                            this.equipments.includes(cardId) ? '裝備' : '手牌'
                        }：${this.formatCardLabel(cardId)}`,
                    maxSelectionCount: cardIds.length,
                    minSelectionCount: 1,
                    confirmText: '棄牌並摸牌',
                    cancelText: '取消',
                    handleConfirm: (selection: ThreeKingdomsCardIds | ThreeKingdomsCardIds[]) =>
                        this.submitZhiHeng(Array.isArray(selection) ? selection : [selection]),
                    handleCancel: () => this.closeSelectCardModal(),
                })
            },
            handleCancel: () => this.mainInstanceMap.confirmModal?.setAlpha(0),
        })
    }
    submitZhiHeng = async (cardIds: ThreeKingdomsCardIds[]) => {
        if (this.zhiHengSubmitting) return
        if (
            cardIds.length === 0 ||
            new Set(cardIds).size !== cardIds.length ||
            cardIds.some(
                (cardId) =>
                    !this.hand.cardIds.includes(cardId) && !this.equipments.includes(cardId),
            )
        ) {
            this.showKillBlockedReason('制衡：請選擇至少一張目前持有的手牌或裝備。')
            return
        }
        if (!this.game) {
            this.showKillBlockedReason('制衡發動失敗：遊戲尚未連線。')
            return
        }
        this.zhiHengSubmitting = true
        this.closeSelectCardModal()
        try {
            await this.game.useSkillEffect('制衡', 'ACCEPT', cardIds)
        } catch (error) {
            const data = isAxiosError<{ message?: string }>(error)
                ? error.response?.data
                : undefined
            const message =
                data?.message ?? (error instanceof Error ? error.message : String(error))
            console.error('制衡 API 失敗', error)
            this.showKillBlockedReason(`制衡發動失敗：${message}`)
        } finally {
            this.zhiHengSubmitting = false
        }
    }
    isRenDeAvailable = () => {
        return this.general?.name === '劉備' || this.generalId === 'SHU001'
    }
    createRenDeButton = (scene: Phaser.Scene) => {
        if (!this.isRenDeAvailable()) return
        this.renDeButton = this.createSkillButton(
            scene,
            '仁德',
            0xf59e0b,
            () => this.handleRenDeButtonClick(),
            this.isJiJiangAvailable() ? 'left' : 'single',
        )
    }
    // 激將（劉備主公技）：只有主公劉備有此按鈕
    isJiJiangAvailable = () => {
        return this.isRenDeAvailable() && this.roleId === 'Monarch'
    }
    hasAliveShuHelper = () => {
        return this.seats.some((player) => player.hp > 0 && player.general?.camp === '蜀')
    }
    createJiJiangButton = (scene: Phaser.Scene) => {
        if (!this.isJiJiangAvailable()) return
        this.jiJiangButton = this.createSkillButton(
            scene,
            '激將',
            0xb91c1c,
            () => this.handleJiJiangButtonClick(),
            this.isRenDeAvailable() ? 'right' : 'single',
        )
    }
    // 出牌階段：選擇殺的目標（劉備的攻擊範圍）後請蜀將代出殺
    // 借刀殺人要求劉備出殺時：目標固定為借刀殺人指定的對象，直接請蜀將代出
    handleJiJiangButtonClick = () => {
        if (!this.hasAliveShuHelper()) {
            this.showKillBlockedReason('場上沒有其他存活的蜀勢力角色，無法發動激將。')
            return
        }
        if (this.event === 'BorrowedSwordEvent') {
            if (this.selectedCard || this.longDanMode || this.viperSpearMode) {
                this.showKillBlockedReason('請先取消目前選擇的牌，再發動激將。')
                return
            }
            this.submitJiJiangForBorrowedSword()
            return
        }
        const isMyTurn = this.game?.getActivePlayer() === this.id
        if (!isMyTurn || this.event || this.discardMode || this.reactionMode) {
            this.showKillBlockedReason(
                '激將只能在自己的出牌階段使用殺，或被借刀殺人要求出殺時發動。',
            )
            return
        }
        if (
            this.guoSeMode ||
            this.longDanMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.selectedCard ||
            this.playerPick
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        const getCandidates = () =>
            this.seats.filter(
                (player) => player.hp > 0 && (this.game?.canAttack(this, player) ?? false),
            )
        const candidates = getCandidates()
        if (candidates.length === 0) {
            this.showKillBlockedReason('攻擊範圍內沒有可以出殺的目標，無法發動激將。')
            return
        }
        this.useConfirmModal({
            message: '是否發動激將？請蜀勢力角色代你使用一張殺（計入本回合出殺次數）。',
            confirmText: '發動',
            cancelText: '取消',
            handleConfirm: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
                this.beginPlayerPick({
                    message: '激將：請選擇殺的目標',
                    candidates,
                    targetsKill: true,
                    getCandidates,
                    onConfirm: (target) => this.submitJiJiangActiveKill(target),
                    onCancel: () => this.clearPlayerPick(),
                })
            },
            handleCancel: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
            },
        })
    }
    submitJiJiangActiveKill = async (target: Player) => {
        this.clearPlayerPick()
        try {
            await this.game?.useSkillEffect('激將', 'ACCEPT', [], target.id)
        } catch (error: any) {
            const data = error?.response?.data
            console.error('激將 API 失敗', error?.response?.status, data)
            this.showKillBlockedReason(
                `激將發動失敗：${data?.message ?? error?.message ?? '未知錯誤'}`,
            )
        }
    }
    submitJiJiangForBorrowedSword = async () => {
        const borrowedSwordData = this.eventData
        this.resetBorrowedSwordResponse()
        try {
            await this.game?.useSkillEffect('激將', 'ACCEPT')
        } catch (error: any) {
            const data = error?.response?.data
            console.error('激將 API 失敗', error?.response?.status, data)
            // 還原借刀殺人的詢問，讓劉備改為自己出殺或不出殺
            this.event = 'BorrowedSwordEvent'
            this.eventData = borrowedSwordData
            this.useConfirmModal({
                message: `激將發動失敗：${data?.message ?? error?.message ?? '未知錯誤'}`,
                confirmText: '知道了',
                cancelText: '關閉',
                handleConfirm: () => this.handleBorrowedSwordEvent(),
                handleCancel: () => this.handleBorrowedSwordEvent(),
            })
        }
    }
    handleRenDeButtonClick = () => {
        const isMyTurn = this.game?.getActivePlayer() === this.id
        if (!isMyTurn || this.event || this.discardMode || this.reactionMode) {
            this.showKillBlockedReason('仁德只能在自己的出牌階段發動。')
            return
        }
        if (
            this.guoSeMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.selectedCard ||
            this.playerPick
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        const handCardIds = (this.hand.cardIds as ThreeKingdomsCardIds[]).filter(Boolean)
        const candidates = this.seats.filter((player) => player.hp > 0 && player.id !== this.id)
        if (handCardIds.length === 0 || candidates.length === 0) {
            this.showKillBlockedReason('你沒有手牌可交給其他角色，無法發動仁德。')
            return
        }
        const finish = () => {
            this.closeSelectCardModal()
            this.clearPlayerPick()
        }
        this.useConfirmModal({
            message:
                '是否發動仁德？選擇任意張手牌交給一名其他角色（可多次發動交給不同人）；本回合累積給出兩張以上回復 1 點體力（每回合限一次）。',
            confirmText: '發動',
            cancelText: '取消',
            handleConfirm: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
                this.useSelectCardModal({
                    type: 'small',
                    message: '仁德：選擇要交給其他角色的手牌',
                    cardIds: handCardIds,
                    maxSelectionCount: handCardIds.length,
                    minSelectionCount: 1,
                    confirmText: '選擇',
                    cancelText: '取消',
                    handleConfirm: (cardIds: ThreeKingdomsCardIds[]) => {
                        const selectedIds = cardIds.map(String)
                        this.closeSelectCardModal()
                        this.beginPlayerPick({
                            message: `仁德：選擇接收這 ${selectedIds.length} 張牌的角色`,
                            candidates,
                            onConfirm: (target) => {
                                this.clearPlayerPick()
                                this.submitRenDe(selectedIds, target, finish)
                            },
                            onCancel: finish,
                        })
                    },
                    handleCancel: finish,
                })
            },
            handleCancel: () => {
                this.mainInstanceMap.confirmModal?.setAlpha(0)
            },
        })
    }
    submitRenDe = async (cardIds: string[], target: Player, finish: () => void) => {
        try {
            await this.game?.useSkillEffect('仁德', 'ACCEPT', cardIds, target.id)
        } catch (error: any) {
            const data = error?.response?.data
            console.error('仁德 API 失敗', error?.response?.status, data)
            finish()
            this.showKillBlockedReason(
                `仁德發動失敗：${data?.message ?? error?.message ?? '未知錯誤'}`,
            )
            return
        }
        atkLine({
            endPoint: new Phaser.Math.Vector2(target.instance.x, target.instance.y),
            scene: this.scene,
        })
        finish()
    }

    isQiXiAvailable = () => {
        return this.general?.name === '甘寧' || this.generalId === 'WU002'
    }

    isBlackCardId = (cardId?: ThreeKingdomsCardIds | null) => {
        if (!cardId) return false
        const suit = threeKingdomsCards[cardId]?.suit
        return suit === 'spade' || suit === 'club'
    }

    canActivateQiXi = () => {
        const round = this.game?.gameData.round
        return (
            this.isQiXiAvailable() &&
            !this.isDead() &&
            this.hp > 0 &&
            !this.event &&
            !this.reactionMode &&
            !this.discardMode &&
            round?.roundPhase === 'Action' &&
            round.currentRoundPlayer === this.id &&
            this.game?.getActivePlayer() === this.id
        )
    }

    createQiXiButton = (scene: Phaser.Scene) => {
        if (!this.isQiXiAvailable()) return
        this.qiXiButton = this.createSkillButton(scene, '奇襲', 0x475569, () =>
            this.handleQiXiButtonClick(),
        )
    }

    handleQiXiButtonClick = () => {
        if (this.qiXiSubmission) return
        if (this.qiXiMode) {
            this.cancelQiXiMode()
            return
        }
        if (!this.canActivateQiXi()) {
            this.showKillBlockedReason('奇襲只能在自己的出牌階段發動。')
            return
        }
        if (
            this.hasOpenModal() ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.guoSeMode ||
            this.longDanMode ||
            this.wuShengMode ||
            this.playerPick
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        if (
            !this.handCards.some((card) => !card.played && this.isBlackCardId(card.id)) &&
            !this.equipments.some((cardId) => this.isBlackCardId(cardId))
        ) {
            this.showKillBlockedReason('你沒有黑色牌（手牌或裝備區），無法發動奇襲。')
            return
        }
        if (!this.seats.some((player) => this.canTargetWithQiXi(player))) {
            this.showKillBlockedReason('奇襲：沒有其他存活且有手牌、裝備或判定牌的目標。')
            return
        }
        this.deselectConversionHandCard()
        this.clearConversionTargets()
        this.qiXiMode = true
        this.applyQiXiMode()
    }

    applyQiXiMode = () => {
        this.qiXiButton?.setScale(1.1)
        this.handCards.forEach((card) =>
            card.instance.setAlpha(!card.played && this.isBlackCardId(card.id) ? 1 : 0.3),
        )
        this.refreshConversionEquipmentOptions()
        this.updateQiXiTargets()
        const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
        hintText?.setText('奇襲：請選擇一張黑色牌（手牌或裝備區）當過河拆橋，再選擇目標')
        this.hintInstance?.setAlpha(1)
        this.mainInstanceMap.checkModal?.setAlpha(1)
    }

    handleQiXiCardClick = (card: Card) => {
        if (this.qiXiSubmission || !this.qiXiMode || !this.canActivateQiXi()) return
        if (card.played || !this.handCards.includes(card) || !this.isBlackCardId(card.id)) return
        this.handleConversionCardClick(card)
    }

    handleQiXiEquipmentClick = (cardId: ThreeKingdomsCardIds) => {
        if (this.qiXiSubmission || !this.qiXiMode || !this.canActivateQiXi()) return
        if (this.hasOpenModal()) return
        if (!this.equipments.includes(cardId) || !this.isBlackCardId(cardId)) return
        this.handleConversionEquipmentClick(cardId)
    }

    canTargetWithQiXi = (player: Player) => {
        return (
            player.id !== this.id &&
            !player.isDead() &&
            player.hp > 0 &&
            (player.hand.size > 0 ||
                player.equipments.some((cardId) => !!cardId) ||
                player.delayScrolls.length > 0)
        )
    }

    updateQiXiTargets = () => {
        if (this.game) {
            this.game.selectTargetPlayers = this.game.selectTargetPlayers.filter((player) => {
                if (this.canTargetWithQiXi(player)) return true
                player.setPlayerSelected(false)
                return false
            })
        }
        this.seats.forEach((player) => player.setOutOfDistance(!this.canTargetWithQiXi(player)))
    }

    handleQiXiTargetClick = (player: Player) => {
        if (
            this.qiXiSubmission ||
            this.hasOpenModal() ||
            !this.canActivateQiXi() ||
            (!this.selectedCard && !this.selectedConversionEquipmentId) ||
            !this.canTargetWithQiXi(player)
        ) {
            return
        }
        const wasSelected = this.game?.selectTargetPlayers.some((target) => target.id === player.id)
        this.clearConversionTargets()
        if (!wasSelected && this.game) {
            player.setPlayerSelected(true, 'from')
            this.game.selectTargetPlayers = [player]
        }
        this.updateQiXiTargets()
        this.mainInstanceMap.checkModal?.setAlpha(1)
    }

    cancelQiXiMode = () => {
        if (!this.qiXiMode) return
        this.deselectConversionHandCard()
        this.clearConversionTargets()
        this.qiXiMode = false
        this.selectedConversionEquipmentId = null
        this.qiXiButton?.setScale(1)
        this.clearConversionEquipmentOptions()
        this.handCards.forEach((card) => card.instance.setAlpha(1))
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
    }

    submitQiXi = async () => {
        if (this.qiXiSubmission) return
        const game = this.game
        const card = this.selectedCard
        const sourceCardId = card?.id ?? this.selectedConversionEquipmentId
        if (
            !game ||
            !this.qiXiMode ||
            !this.canActivateQiXi() ||
            !sourceCardId ||
            !this.isBlackCardId(sourceCardId) ||
            (card
                ? card.played || !this.handCards.includes(card)
                : !this.equipments.includes(sourceCardId))
        ) {
            this.showKillBlockedReason('奇襲：請在自己的出牌階段選擇一張有效的黑色牌。')
            return
        }
        const target = game.selectTargetPlayers[0]
        if (!target || !this.canTargetWithQiXi(target)) {
            this.showKillBlockedReason('奇襲：請選擇其他存活且有手牌、裝備或判定牌的目標。')
            return
        }
        const event = this.event
        const eventData = this.eventData
        const submission = {}
        this.qiXiSubmission = submission
        try {
            await game.useSkillEffect('奇襲', 'DISMANTLE', [sourceCardId], target.id)
        } catch (error: unknown) {
            const data = isAxiosError<{ message?: string }>(error)
                ? error.response?.data
                : undefined
            const message =
                data?.message ?? (error instanceof Error ? error.message : String(error))
            killLog('error', '奇襲 API 失敗', { message, sourceCardId, targetPlayerId: target.id })
            if (this.event === event && this.eventData === eventData && this.qiXiMode) {
                this.showKillBlockedReason(`奇襲發動失敗：${message}`)
            } else {
                this.showResponseFailureNotice(`奇襲發動失敗：${message}`)
            }
            return
        } finally {
            if (this.qiXiSubmission === submission) this.qiXiSubmission = null
        }
        // 無懈／拆牌詢問可能先於 HTTP 回覆抵達，保留新詢問的 UI。
        if (this.event !== event || this.eventData !== eventData || !this.qiXiMode) return
        atkLine({
            endPoint: new Phaser.Math.Vector2(target.instance.x, target.instance.y),
            scene: this.scene,
        })
        this.selectedCard = null
        if (card && this.handCards.includes(card)) card.playCard({ effectName: '過河拆橋' })
        else this.scene.playCardEffect('過河拆橋')
        this.cancelQiXiMode()
    }

    isWuShengAvailable = () => {
        return this.general?.name === '關羽' || this.generalId === 'SHU002'
    }

    isRedCardId = (cardId?: ThreeKingdomsCardIds | null) => {
        if (!cardId) return false
        const suit = threeKingdomsCards[cardId]?.suit
        return suit === 'heart' || suit === 'diamond'
    }

    canActivateWuSheng = () => {
        if (!this.isWuShengAvailable() || this.hp <= 0) return false
        if (this.isKillResponseEvent()) return true
        const round = this.game?.gameData.round
        return (
            !this.event &&
            !this.reactionMode &&
            round?.roundPhase === 'Action' &&
            round.currentRoundPlayer === this.id &&
            this.game?.getActivePlayer() === this.id
        )
    }

    createWuShengButton = (scene: Phaser.Scene) => {
        if (!this.isWuShengAvailable()) return
        this.wuShengButton = this.createSkillButton(scene, '武聖', 0xdc2626, () =>
            this.handleWuShengButtonClick(),
        )
    }

    handleWuShengButtonClick = () => {
        if (this.wuShengSubmission) return
        if (this.wuShengMode) {
            this.cancelWuShengMode()
            return
        }
        if (!this.canActivateWuSheng()) {
            this.showKillBlockedReason('武聖只能在自己的出牌階段，或需要出殺時發動。')
            return
        }
        if (
            this.hasOpenModal() ||
            this.discardMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.guoSeMode ||
            this.longDanMode ||
            this.playerPick
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        if (
            !this.handCards.some((card) => !card.played && this.isRedCardId(card.id)) &&
            !this.equipments.some((cardId) => this.isRedCardId(cardId))
        ) {
            this.showKillBlockedReason('你沒有紅色牌（手牌或裝備區），無法發動武聖。')
            return
        }
        this.deselectConversionHandCard()
        this.clearConversionTargets()
        this.wuShengMode = true
        this.applyWuShengMode()
    }

    applyWuShengMode = () => {
        this.wuShengButton?.setScale(1.1)
        this.handCards.forEach((card) =>
            card.instance.setAlpha(!card.played && this.isRedCardId(card.id) ? 1 : 0.3),
        )
        this.refreshConversionEquipmentOptions()
        const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
        hintText?.setText(
            this.isKillResponseEvent()
                ? '武聖：請選擇一張紅色牌（手牌或裝備區）當殺回應'
                : '武聖：請選擇一張紅色牌（手牌或裝備區）當殺，再選擇攻擊目標',
        )
        this.hintInstance?.setAlpha(1)
        this.mainInstanceMap.checkModal?.setAlpha(1)
    }

    handleWuShengCardClick = (card: Card) => {
        if (this.wuShengSubmission || !this.wuShengMode || !this.canActivateWuSheng()) return
        if (card.played || !this.handCards.includes(card) || !this.isRedCardId(card.id)) return
        if (!this.isKillResponseEvent() && !this.canUseAnotherActiveKill()) {
            this.showKillBlockedReason('不能出殺：本回合已經出過殺，且沒有諸葛連弩。')
            return
        }
        this.handleConversionCardClick(card)
    }

    handleWuShengEquipmentClick = (cardId: ThreeKingdomsCardIds) => {
        if (this.wuShengSubmission || !this.wuShengMode || !this.canActivateWuSheng()) return
        if (!this.equipments.includes(cardId) || !this.isRedCardId(cardId)) return
        if (!this.isKillResponseEvent() && !this.canUseAnotherActiveKill(cardId)) {
            this.showKillBlockedReason('不能出殺：移除來源裝備後，本回合已達出殺次數限制。')
            return
        }
        this.handleConversionEquipmentClick(cardId)
    }

    canAttackWithWuSheng = (player: Player) => {
        return (
            player.id !== this.id &&
            player.hp > 0 &&
            (this.game?.canAttack(this, player, this.selectedConversionEquipmentId) ?? false)
        )
    }

    updateWuShengTargets = () => {
        if (this.event) {
            this.resetOutofDistance()
            return
        }
        this.seats.forEach((player) => player.setOutOfDistance(!this.canAttackWithWuSheng(player)))
    }

    handleWuShengTargetClick = (player: Player) => {
        if (
            this.wuShengSubmission ||
            this.event ||
            (!this.selectedCard && !this.selectedConversionEquipmentId) ||
            !this.canAttackWithWuSheng(player)
        ) {
            return
        }
        const wasSelected = this.game?.selectTargetPlayers.some((target) => target.id === player.id)
        this.clearConversionTargets()
        if (!wasSelected && this.game) {
            player.setPlayerSelected(true, 'from')
            this.game.selectTargetPlayers = [player]
        }
        this.mainInstanceMap.checkModal?.setAlpha(1)
    }

    clearConversionTargets = () => {
        if (this.game) {
            this.game.selectTargetPlayers.forEach((player) => player.setPlayerSelected(false))
            this.game.selectTargetPlayers = []
        }
        this.resetOutofDistance()
    }

    cancelWuShengMode = () => {
        if (!this.wuShengMode) return
        this.deselectConversionHandCard()
        this.clearConversionTargets()
        this.wuShengMode = false
        this.selectedConversionEquipmentId = null
        this.wuShengButton?.setScale(1)
        this.clearConversionEquipmentOptions()
        this.handCards.forEach((card) =>
            card.instance.setAlpha(this.isKillResponseEvent() && card.name !== '殺' ? 0.3 : 1),
        )
        const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
        if (this.event === 'BorrowedSwordEvent') {
            const { targetPlayerId } = this.getBorrowedSwordKillContext()
            const targetName = this.seats.find((player) => player.id === targetPlayerId)?.general
                ?.name
            hintText?.setText(`請對${targetName || targetPlayerId || '指定目標'}出一張殺`)
        } else {
            hintText?.setText('請出一張殺')
        }
        this.hintInstance?.setAlpha(this.isKillResponseEvent() ? 1 : 0)
        this.mainInstanceMap.checkModal?.setAlpha(this.isKillResponseEvent() ? 1 : 0)
    }

    submitWuSheng = async () => {
        if (this.wuShengSubmission) return
        const game = this.game
        const card = this.selectedCard
        const equipmentId = this.selectedConversionEquipmentId
        const sourceCardId = card?.id ?? equipmentId
        if (
            !game ||
            !this.wuShengMode ||
            !this.canActivateWuSheng() ||
            !sourceCardId ||
            !this.isRedCardId(sourceCardId) ||
            (card
                ? card.played || !this.handCards.includes(card)
                : !this.equipments.includes(sourceCardId))
        ) {
            this.showKillBlockedReason('武聖：請在需要出殺時選擇一張有效的紅色牌。')
            return
        }
        const event = this.event
        const eventData = this.eventData
        const target = !event ? game.selectTargetPlayers[0] : undefined
        const targetPlayerId =
            event === 'BorrowedSwordEvent'
                ? this.getBorrowedSwordKillContext().targetPlayerId
                : target?.id
        if (!event) {
            if (!this.canUseAnotherActiveKill(equipmentId)) {
                this.showKillBlockedReason('不能出殺：移除來源裝備後，本回合已達出殺次數限制。')
                return
            }
            if (!target || !this.canAttackWithWuSheng(target)) {
                this.showKillBlockedReason('武聖：請選擇移除來源裝備後攻擊範圍內的目標。')
                return
            }
        } else if (event === 'BorrowedSwordEvent' && !targetPlayerId) {
            this.showKillBlockedReason('不能出殺：借刀殺人缺少指定攻擊目標。')
            return
        }
        const submission = {}
        this.wuShengSubmission = submission
        try {
            await game.useSkillEffect('武聖', 'KILL', [sourceCardId], targetPlayerId)
        } catch (error: unknown) {
            const data = isAxiosError<{ message?: string }>(error)
                ? error.response?.data
                : undefined
            const message =
                data?.message ?? (error instanceof Error ? error.message : String(error))
            killLog('error', '武聖 API 失敗', { message, sourceCardId })
            if (this.event === event && this.eventData === eventData) {
                this.showKillBlockedReason(`武聖發動失敗：${message}`)
            } else {
                this.showResponseFailureNotice(`武聖發動失敗：${message}`)
            }
            return
        } finally {
            if (this.wuShengSubmission === submission) this.wuShengSubmission = null
        }
        // WebSocket 可能先送來下一個詢問；舊請求不得清掉新詢問。
        if (this.event !== event || this.eventData !== eventData || !this.wuShengMode) return
        const attackedPlayer = target ?? this.seats.find((player) => player.id === targetPlayerId)
        if (attackedPlayer) {
            atkLine({
                endPoint: new Phaser.Math.Vector2(
                    attackedPlayer.instance.x,
                    attackedPlayer.instance.y,
                ),
                scene: this.scene,
            })
        }
        this.selectedCard = null
        if (card && this.handCards.includes(card)) card.playCard({ effectName: '殺' })
        else this.scene.playCardEffect('殺')
        this.cancelWuShengMode()
        this.event = ''
        this.eventData = null
        this.reactionType = ''
        this.reactionMode = false
        this.handCards.forEach((handCard) => handCard.instance.setAlpha(1))
        this.mainInstanceMap.confirmModal?.setAlpha(0)
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
    }
    isLongDanConvertedCard = (card: Card) => {
        return this.isLongDanDodgeCard(card) || this.isLongDanKillCard(card)
    }
    createLongDanButton = (scene: Phaser.Scene) => {
        if (!this.isLongDanAvailable()) return
        this.longDanButton = this.createSkillButton(scene, '龍膽', 0x10b981, () =>
            this.handleLongDanButtonClick(),
        )
    }
    getLongDanReactiveHint = () => {
        if (this.event === 'AskDodgeEvent') {
            return this.isQingGuoDodgeAvailable() ? '請出一張閃或黑色牌（傾國）' : '請出一張閃'
        }
        if (this.event === 'AskKillEvent') return '請出一張殺'
        return null
    }
    handleLongDanButtonClick = () => {
        if (this.longDanMode) {
            this.cancelLongDanMode()
            return
        }
        const isReactive =
            this.event === 'AskDodgeEvent' ||
            this.event === 'AskKillEvent' ||
            this.event === 'BorrowedSwordEvent'
        const isMyTurn = this.game?.getActivePlayer() === this.id
        if (!isReactive && (!isMyTurn || this.event || this.reactionMode)) {
            this.showKillBlockedReason('龍膽只能在出牌階段，或需要出殺／出閃時發動。')
            return
        }
        if (
            this.discardMode ||
            this.viperSpearMode ||
            this.heavenlyDoubleHalberdMode ||
            this.guoSeMode ||
            this.playerPick
        ) {
            this.showKillBlockedReason('請先完成目前的出牌動作。')
            return
        }
        const needCardName = this.event === 'AskDodgeEvent' ? '殺' : '閃'
        if (!this.handCards.some((card) => !card.played && card.name === needCardName)) {
            this.showKillBlockedReason(`你沒有${needCardName}，無法發動龍膽。`)
            return
        }
        this.longDanMode = true
        this.applyLongDanMode()
    }
    applyLongDanMode = () => {
        this.longDanButton?.setScale(1.1)
        const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
        if (this.event === 'AskDodgeEvent') {
            this.handCards.forEach((card) => {
                card.instance.setAlpha(this.canUseCardAsDodge(card) ? 1 : 0.3)
            })
            hintText?.setText('龍膽：請出一張閃，或將一張殺當閃')
        } else if (this.event) {
            this.handCards.forEach((card) => {
                card.instance.setAlpha(this.isKillLikeCard(card) ? 1 : 0.3)
            })
            if (this.event === 'AskKillEvent') {
                hintText?.setText('龍膽：請出一張殺，或將一張閃當殺')
            }
        } else {
            hintText?.setText('龍膽：請選擇一張閃當殺使用，再選擇攻擊目標')
        }
        this.hintInstance?.setAlpha(1)
    }
    // 關閉龍膽並還原畫面；若已選的是轉化牌則一併取消選取
    cancelLongDanMode = () => {
        const convertedCard =
            this.selectedCard && this.isLongDanConvertedCard(this.selectedCard)
                ? this.selectedCard
                : null
        this.clearLongDanMode()
        if (convertedCard) {
            this.selectedCard = null
            this.scene.tweens.add({
                targets: convertedCard.instance,
                x: convertedCard.instance.x,
                y: convertedCard.instance.y + 20,
                duration: 500,
                ease: 'Power2',
            })
            if (this.game) {
                this.game.selectTargetPlayers.forEach((player) => player.setPlayerSelected(false))
                this.game.selectTargetPlayers = []
            }
            this.resetOutofDistance()
        }
        if (this.event) {
            const hintText: Phaser.GameObjects.Text = this.hintInstance.getAt(0)
            const reactiveHint = this.getLongDanReactiveHint()
            if (reactiveHint) hintText?.setText(reactiveHint)
            this.handCards.forEach((card) => {
                const usable =
                    this.event === 'AskDodgeEvent'
                        ? this.canUseCardAsDodge(card)
                        : this.event === 'AskKillEvent' || this.event === 'BorrowedSwordEvent'
                          ? this.isKillLikeCard(card)
                          : true
                card.instance.setAlpha(usable ? 1 : 0.3)
            })
            if (!convertedCard) return
            this.mainInstanceMap.checkModal?.setAlpha(1)
            return
        }
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
    }
    clearLongDanMode = () => {
        if (!this.longDanMode) return
        this.longDanMode = false
        this.longDanButton?.setScale(1)
    }
    submitLongDan = async () => {
        const card = this.selectedCard
        if (!card) return
        const isDodge = this.event === 'AskDodgeEvent'
        const isActive = !this.event
        const targetPlayer = isActive ? this.game?.selectTargetPlayers[0] : undefined
        let targetPlayerId: string | undefined
        if (isActive) {
            if (!targetPlayer) {
                this.showKillBlockedReason('龍膽：請先選擇攻擊目標。')
                return
            }
            targetPlayerId = targetPlayer.id
        } else if (this.event === 'BorrowedSwordEvent') {
            targetPlayerId = this.getBorrowedSwordKillContext().targetPlayerId
            if (!targetPlayerId) {
                this.showKillBlockedReason('不能出殺：借刀殺人缺少指定攻擊目標。')
                return
            }
        }
        try {
            await this.game?.useSkillEffect(
                '龍膽',
                isDodge ? 'DODGE' : 'KILL',
                [card.id],
                targetPlayerId,
            )
        } catch (error: any) {
            const data = error?.response?.data
            console.error('龍膽 API 失敗', error?.response?.status, data)
            this.showKillBlockedReason(
                `龍膽發動失敗：${data?.message ?? error?.message ?? '未知錯誤'}`,
            )
            return
        }
        const attackedPlayer = targetPlayer ?? this.seats.find((p) => p.id === targetPlayerId)
        if (attackedPlayer) {
            atkLine({
                endPoint: new Phaser.Math.Vector2(
                    attackedPlayer.instance.x,
                    attackedPlayer.instance.y,
                ),
                scene: this.scene,
            })
        }
        targetPlayer?.setPlayerSelected(false)
        if (this.game) this.game.selectTargetPlayers = []
        this.selectedCard = null
        card.playCard({ effectName: isDodge ? '閃' : '殺' })
        this.clearLongDanMode()
        this.resetOutofDistance()
        this.event = ''
        this.eventData = null
        this.reactionType = ''
        this.reactionMode = false
        this.mainInstanceMap.checkModal?.setAlpha(0)
        this.mainInstanceMap.confirmModal?.setAlpha(0)
        this.hintInstance?.setAlpha(0)
        this.handCards.forEach((handCard) => handCard.instance.setAlpha(1))
    }
    createCheckModal(scene: Phaser.Scene) {
        // 出牌確認視窗
        const background = scene.add.graphics()
        background.fillStyle(0x000000, 0.5) // 黑色，50% 透明度
        background.fillRect(0, 0, 200, 60) // 矩形位置和大小
        // 添加 "是" 按鈕
        const yesButton = scene.add
            .text(50, 30, '確定', { fontSize: '32px', color: '#0f0' })
            .setInteractive()
            .on('pointerdown', () => {
                if ((this.mainInstanceMap.checkModal?.alpha ?? 0) <= 0) {
                    killLog(
                        'warn',
                        '確定 被點擊但 checkModal 為隱藏，已忽略',
                        this.getDebugSnapshot(),
                    )
                    return
                }
                this.handleCheckClick()
            })
        yesButton.setOrigin(0.5)
        // 添加 "否" 按鈕
        const noButton = scene.add
            .text(150, 30, '取消', { fontSize: '32px', color: '#f00' })
            .setInteractive()
            .on('pointerdown', () => {
                if ((this.mainInstanceMap.checkModal?.alpha ?? 0) <= 0) return
                console.log('否 按鈕被按下')
                this.handleCancelClick()
            })
        noButton.setOrigin(0.5)
        // 創建一個容器來包含彈窗的所有組件
        const popupContainer = scene.add.container(600, 320, [background, yesButton, noButton])
        popupContainer.setSize(200, 80)
        popupContainer.setDepth(1000)
        popupContainer.setAlpha(0)
        this.mainInstanceMap.checkModal = popupContainer
        this.bindModalHandCardBlocker(popupContainer)
        return
    }
    createSelectCardModal(scene: Phaser.Scene) {
        // 確認視窗
        const background = scene.add.graphics()
        background.fillStyle(0x000000, 0.5) // 黑色，50% 透明度
        background.fillRect(0, 0, 600, 400) // 矩形位置和大小

        // 添加 "訊息提示"
        const messageText = scene.add.text(300, 75, '請選擇卡牌？', {
            fontSize: '32px',
            color: '#fff',
        })
        messageText.setOrigin(0.5)
        this.applyModalMessageLayout(messageText, '請選擇卡牌？', 75, 110)
        // 添加 "是" 按鈕
        const yesButton = scene.add
            .text(200, 350, '是', { fontSize: '32px', color: '#0f0' })
            .setInteractive()
            .on('pointerdown', () => {
                console.log('是 按鈕被按下')
                // 添加更多處理邏輯
            })
        yesButton.setOrigin(0.5)
        // 添加 "否" 按鈕
        const noButton = scene.add
            .text(400, 350, '否', { fontSize: '32px', color: '#f00' })
            .setInteractive()
            .on('pointerdown', () => {
                console.log('否 按鈕被按下')
                // 添加更多處理邏輯
            })
        noButton.setOrigin(0.5)
        // 創建一個容器來包含彈窗的所有組件
        const popupContainer = scene.add.container(100, 100, [
            background,
            messageText,
            yesButton,
            noButton,
        ])
        popupContainer.setSize(600, 400)
        popupContainer.setDepth(1000)
        popupContainer.setAlpha(0)
        popupContainer.setData('selectedCard', null)
        popupContainer.setData('cards', [])
        popupContainer.setData('selectedCards', [])
        popupContainer.setData('selectedCardIds', [])
        this.mainInstanceMap.selectCardModal = popupContainer
        this.bindModalHandCardBlocker(popupContainer)
        this.mainInstanceMap.selectCardModal?.setData('cardInstance', [])
        return
    }
    useSelectCardModal = ({
        type = 'big',
        message = '提示訊息',
        handCardCount = 0,
        cardIds = [],
        delayScrolls = [],
        confirmText = '是',
        cancelText = '否',
        maxSelectionCount = 1,
        minSelectionCount = maxSelectionCount,
        paginateCards = false,
        cardLabel = (cardId: ThreeKingdomsCardIds) => this.formatCardLabel(cardId),
        handleConfirm = (cardId: any) => {},
        handleCancel = () => {},
    }: {
        type?: 'big' | 'small'
        message?: string
        handCardCount?: number
        cardIds?: ThreeKingdomsCardIds[]
        delayScrolls?: DelayScroll[]
        confirmText?: string
        cancelText?: string
        maxSelectionCount?: number
        minSelectionCount?: number
        paginateCards?: boolean
        cardLabel?: (cardId: ThreeKingdomsCardIds) => string
        handleConfirm?: (cardId: any) => void
        handleCancel?: () => void
    }) => {
        if (this.ignoreDeadInteraction('開啟選牌框')) return
        // 如果有handCardCount 產生同樣數量的手牌卡片 卡片小小的可以點就行
        for (let i = 0; i < handCardCount; i++) {
            const leftBase = 300 - (handCardCount - 1) * 60
            const r = this.scene.add.rectangle(leftBase + i * 120, 120, 100, 40, 0xffffff)
            const t = this.scene.add.text(leftBase + i * 120, 120, `手牌${i + 1}`, {
                fontSize: '20px',
                color: '#000',
            })
            t.setOrigin(0.5)
            const container = this.scene.add.container(0, 0, [r, t])
            container.setSize(100, 40)
            r.setInteractive().on('pointerdown', () => {
                console.log('選擇手牌', i)
                const preCard = this.mainInstanceMap.selectCardModal?.getData('selectedCard')
                const preCardId = this.mainInstanceMap.selectCardModal?.getData('selectedCardId')
                if (preCardId === `handCard-${i}`) {
                    this.scene.tweens.add({
                        targets: preCard,
                        x: preCard.x,
                        y: preCard.y + 20,
                        duration: 500, // 持續時間（毫秒）
                        ease: 'Power2',
                    })
                    this.mainInstanceMap.selectCardModal?.setData('selectedCard', null)
                    this.mainInstanceMap.selectCardModal?.setData('selectedCardId', null)
                    return
                }
                //點擊後向上移動10px
                this.scene.tweens.add({
                    targets: container,
                    x: container.x,
                    y: container.y - 20,
                    duration: 500, // 持續時間（毫秒）
                    ease: 'Power2',
                })
                // 判斷是裝備卡還是手牌卡
                if (preCard) {
                    if (preCardId?.includes('handCard')) {
                        this.scene.tweens.add({
                            targets: preCard,
                            x: preCard.x,
                            y: preCard.y + 20,
                            duration: 500, // 持續時間（毫秒）
                            ease: 'Power2',
                        })
                    } else {
                        this.scene.tweens.add({
                            targets: preCard.instance,
                            x: preCard.instance.x,
                            y: preCard.instance.y + 20,
                            duration: 500, // 持續時間（毫秒）
                            ease: 'Power2',
                        })
                        preCard.selected = false
                    }
                }
                this.mainInstanceMap.selectCardModal?.setData('selectedCard', container)
                this.mainInstanceMap.selectCardModal?.setData('selectedCardId', `handCard-${i}`)
            })
            this.mainInstanceMap.selectCardModal?.add(container)
            this.mainInstanceMap.selectCardModal?.getData('cardInstance').push(container)
        }
        let updateCardPage: (() => void) | undefined
        if (type === 'small') {
            const pageCards: Phaser.GameObjects.Container[] = []
            for (let i = 0; i < cardIds.length; i++) {
                const leftBase = 300 - (cardIds.length - 1) * 60
                const x = paginateCards ? 60 + (i % 5) * 120 : leftBase + i * 120
                const y = paginateCards ? 190 + Math.floor((i % 10) / 5) * 60 : 200
                const r = this.scene.add.rectangle(x, y, 100, 40, 0xffffff)
                const label = cardLabel(cardIds[i])
                const t = this.scene.add.text(x, y, label, {
                    fontSize: `${this.getCardLabelFontSize(label)}px`,
                    color: '#000',
                })
                t.setOrigin(0.5)
                const container = this.scene.add.container(0, 0, [r, t])
                container.setSize(100, 40)
                bindCardTooltip(this.scene, r, threeKingdomsCards[cardIds[i]].name)
                r.setInteractive().on('pointerdown', () => {
                    const selectedCards = [
                        ...(this.mainInstanceMap.selectCardModal?.getData('selectedCards') || []),
                    ]
                    const selectedCardIds = [
                        ...(this.mainInstanceMap.selectCardModal?.getData('selectedCardIds') || []),
                    ] as ThreeKingdomsCardIds[]
                    const selectedIndex = selectedCardIds.indexOf(cardIds[i])
                    if (maxSelectionCount > 1) {
                        if (selectedIndex >= 0) {
                            this.scene.tweens.add({
                                targets: selectedCards[selectedIndex],
                                x: selectedCards[selectedIndex].x,
                                y: selectedCards[selectedIndex].y + 20,
                                duration: 500,
                                ease: 'Power2',
                            })
                            selectedCards.splice(selectedIndex, 1)
                            selectedCardIds.splice(selectedIndex, 1)
                        } else {
                            if (selectedCardIds.length >= maxSelectionCount) return
                            this.scene.tweens.add({
                                targets: container,
                                x: container.x,
                                y: container.y - 20,
                                duration: 500,
                                ease: 'Power2',
                            })
                            selectedCards.push(container)
                            selectedCardIds.push(cardIds[i])
                        }
                        this.mainInstanceMap.selectCardModal?.setData(
                            'selectedCards',
                            selectedCards,
                        )
                        this.mainInstanceMap.selectCardModal?.setData(
                            'selectedCardIds',
                            selectedCardIds,
                        )
                        this.mainInstanceMap.selectCardModal?.setData(
                            'selectedCard',
                            selectedCards[0] || null,
                        )
                        this.mainInstanceMap.selectCardModal?.setData(
                            'selectedCardId',
                            selectedCardIds[0] || null,
                        )
                        updateCardPage?.()
                        return
                    }
                    const preCard = this.mainInstanceMap.selectCardModal?.getData('selectedCard')
                    const preCardId =
                        this.mainInstanceMap.selectCardModal?.getData('selectedCardId')
                    if (preCardId === cardIds[i]) {
                        this.scene.tweens.add({
                            targets: preCard,
                            x: preCard.x,
                            y: preCard.y + 20,
                            duration: 500, // 持續時間（毫秒）
                            ease: 'Power2',
                        })
                        this.mainInstanceMap.selectCardModal?.setData('selectedCard', null)
                        this.mainInstanceMap.selectCardModal?.setData('selectedCardId', null)
                        this.mainInstanceMap.selectCardModal?.setData('selectedCardIds', [])
                        updateCardPage?.()
                        return
                    }
                    //點擊後向上移動10px
                    this.scene.tweens.add({
                        targets: container,
                        x: container.x,
                        y: container.y - 20,
                        duration: 500, // 持續時間（毫秒）
                        ease: 'Power2',
                    })
                    // 判斷是裝備卡還是手牌卡
                    if (preCard) {
                        if (preCardId?.includes('handCard')) {
                            this.scene.tweens.add({
                                targets: preCard,
                                x: preCard.x,
                                y: preCard.y + 20,
                                duration: 500, // 持續時間（毫秒）
                                ease: 'Power2',
                            })
                        } else {
                            this.scene.tweens.add({
                                targets: preCard.instance,
                                x: preCard.instance.x,
                                y: preCard.instance.y + 20,
                                duration: 500, // 持續時間（毫秒）
                                ease: 'Power2',
                            })
                            preCard.selected = false
                        }
                    }
                    this.mainInstanceMap.selectCardModal?.setData('selectedCard', container)
                    this.mainInstanceMap.selectCardModal?.setData('selectedCardId', cardIds[i])
                    this.mainInstanceMap.selectCardModal?.setData('selectedCards', [container])
                    this.mainInstanceMap.selectCardModal?.setData('selectedCardIds', [cardIds[i]])
                    updateCardPage?.()
                })
                pageCards.push(container)
                this.mainInstanceMap.selectCardModal?.add(container)
                this.mainInstanceMap.selectCardModal?.getData('cardInstance').push(container)
            }
            if (paginateCards) {
                let page = 0
                const pageCount = Math.ceil(cardIds.length / 10)
                const pageText = this.scene.add
                    .text(300, 300, '', {
                        fontSize: '18px',
                        color: '#fff',
                    })
                    .setOrigin(0.5)
                updateCardPage = () => {
                    pageCards.forEach((card, index) =>
                        card.setVisible(Math.floor(index / 10) === page),
                    )
                    const count =
                        this.mainInstanceMap.selectCardModal?.getData('selectedCardIds').length || 0
                    pageText.setText(
                        `${page + 1}/${pageCount} 頁 · 已選 ${count} 張（摸 ${count} 張）`,
                    )
                }
                const controls = [pageText]
                if (pageCount > 1) {
                    for (const [label, x, direction] of [
                        ['上一頁', 80, -1],
                        ['下一頁', 520, 1],
                    ] as const) {
                        controls.push(
                            this.scene.add
                                .text(x, 300, label, {
                                    fontSize: '20px',
                                    color: '#fff',
                                })
                                .setOrigin(0.5)
                                .setInteractive({ useHandCursor: true })
                                .on('pointerdown', () => {
                                    page = (page + direction + pageCount) % pageCount
                                    updateCardPage?.()
                                }),
                        )
                    }
                }
                this.mainInstanceMap.selectCardModal?.add(controls)
                this.mainInstanceMap.selectCardModal?.getData('cardInstance').push(...controls)
                updateCardPage()
            }
        } else {
            cardIds.forEach((cardId, index) => {
                const card = new Card({
                    cardId,
                    x: 240 + index * 120,
                    y: 200,
                    scene: this.scene,
                    playCardHandler: (card: Card) => {
                        // 卡片向上移動 10 px
                        if (card.selected) {
                            this.scene.tweens.add({
                                targets: card.instance,
                                x: card.instance.x,
                                y: card.instance.y + 20,
                                duration: 500, // 持續時間（毫秒）
                                ease: 'Power2',
                            })
                            card.selected = false
                            this.mainInstanceMap.selectCardModal?.setData('selectedCard', null)
                            this.mainInstanceMap.selectCardModal?.setData('selectedCardId', null)
                        } else {
                            this.scene.tweens.add({
                                targets: card.instance,
                                x: card.instance.x,
                                y: card.instance.y - 20,
                                duration: 500, // 持續時間（毫秒）
                                ease: 'Power2',
                            })
                            card.selected = true
                            const preCard =
                                this.mainInstanceMap.selectCardModal?.getData('selectedCard')
                            if (preCard) {
                                this.scene.tweens.add({
                                    targets: preCard.instance,
                                    x: preCard.instance.x,
                                    y: preCard.instance.y + 20,
                                    duration: 500, // 持續時間（毫秒）
                                    ease: 'Power2',
                                })
                                preCard.selected = false
                            }
                            this.mainInstanceMap.selectCardModal?.setData('selectedCard', card)
                            this.mainInstanceMap.selectCardModal?.setData('selectedCardId', card.id)
                        }
                    },
                })
                this.mainInstanceMap.selectCardModal?.add(card.instance)
                this.mainInstanceMap.selectCardModal?.getData('cards').push(card)
            })
        }
        for (let i = 0; i < delayScrolls.length; i++) {
            const leftBase = 300 - (delayScrolls.length - 1) * 60
            const r = this.scene.add.rectangle(leftBase + i * 120, 280, 100, 40, 0xffffff)
            const label = this.formatDelayScrollLabel(delayScrolls[i])
            const t = this.scene.add.text(leftBase + i * 120, 280, label, {
                fontSize: `${this.getCardLabelFontSize(label)}px`,
                color: '#000',
            })
            t.setOrigin(0.5)
            const container = this.scene.add.container(0, 0, [r, t])
            container.setSize(100, 40)
            bindCardTooltip(this.scene, r, delayScrolls[i].effectName)
            r.setInteractive().on('pointerdown', () => {
                const preCard = this.mainInstanceMap.selectCardModal?.getData('selectedCard')
                const preCardId = this.mainInstanceMap.selectCardModal?.getData('selectedCardId')
                if (preCardId === delayScrolls[i].cardId) {
                    this.scene.tweens.add({
                        targets: preCard,
                        x: preCard.x,
                        y: preCard.y + 20,
                        duration: 500, // 持續時間（毫秒）
                        ease: 'Power2',
                    })
                    this.mainInstanceMap.selectCardModal?.setData('selectedCard', null)
                    this.mainInstanceMap.selectCardModal?.setData('selectedCardId', null)
                    return
                }
                //點擊後向上移動10px
                this.scene.tweens.add({
                    targets: container,
                    x: container.x,
                    y: container.y - 20,
                    duration: 500, // 持續時間（毫秒）
                    ease: 'Power2',
                })
                // 判斷是裝備卡還是手牌卡
                if (preCard) {
                    if (preCardId?.includes('handCard')) {
                        this.scene.tweens.add({
                            targets: preCard,
                            x: preCard.x,
                            y: preCard.y + 20,
                            duration: 500, // 持續時間（毫秒）
                            ease: 'Power2',
                        })
                    } else {
                        this.scene.tweens.add({
                            targets: preCard.instance,
                            x: preCard.instance.x,
                            y: preCard.instance.y + 20,
                            duration: 500, // 持續時間（毫秒）
                            ease: 'Power2',
                        })
                        preCard.selected = false
                    }
                }
                this.mainInstanceMap.selectCardModal?.setData('selectedCard', container)
                // 送給後端的是實際的牌 id（過河拆橋 / 順手牽羊以 cardId 指定判定區的牌）
                this.mainInstanceMap.selectCardModal?.setData(
                    'selectedCardId',
                    delayScrolls[i].cardId,
                )
            })
            this.mainInstanceMap.selectCardModal?.add(container)
            this.mainInstanceMap.selectCardModal?.getData('cardInstance').push(container)
        }
        const modelText: Phaser.GameObjects.Text = this.mainInstanceMap.selectCardModal?.getAt(1)
        // 預留卡牌選取時上移 20px 的空間，手牌與完整卡牌的頂端不同。
        const messageBottom = handCardCount > 0 ? 50 : type === 'small' ? 130 : 85
        this.applyModalMessageLayout(
            modelText,
            message,
            (20 + messageBottom) / 2,
            messageBottom - 20,
        )
        const yesButton: Phaser.GameObjects.Text = this.mainInstanceMap.selectCardModal?.getAt(2)
        yesButton.setText(confirmText)
        const noButton: Phaser.GameObjects.Text = this.mainInstanceMap.selectCardModal?.getAt(3)
        noButton.setText(cancelText)
        yesButton
            .setInteractive()
            .off('pointerdown')
            .on('pointerdown', () => {
                const card = this.mainInstanceMap.selectCardModal?.getData('selectedCard')
                const selectedCardId =
                    this.mainInstanceMap.selectCardModal?.getData('selectedCardId')
                const selectedCardIds =
                    this.mainInstanceMap.selectCardModal?.getData('selectedCardIds') || []
                if (maxSelectionCount > 1) {
                    if (selectedCardIds.length < minSelectionCount) {
                        this.showKillBlockedReason(`請至少選擇 ${minSelectionCount} 張卡牌`)
                        return
                    }
                } else if (!card) {
                    this.showKillBlockedReason('請選擇一張卡牌')
                    return
                }
                // 先關閉並清空選牌框、再呼叫 handleConfirm：handleConfirm 可能立刻開下一個選牌框
                // （例：選完牌後接著開下一個選牌框），若之後才清空會把新開的框一起關掉。
                this.closeSelectCardModal()
                handleConfirm(maxSelectionCount > 1 ? selectedCardIds : selectedCardId)
            })
        noButton.setInteractive().off('pointerdown').on('pointerdown', handleCancel)
        this.mainInstanceMap.selectCardModal?.setAlpha(1)
    }
    closeSelectCardModal = () => {
        this.mainInstanceMap.selectCardModal?.setAlpha(0)
        this.mainInstanceMap.selectCardModal?.getData('cards').forEach((c: Card) => {
            this.mainInstanceMap.selectCardModal?.remove(c.instance)
            c.instance?.destroy()
        })
        this.mainInstanceMap.selectCardModal?.setData('cards', [])
        this.mainInstanceMap.selectCardModal
            ?.getData('cardInstance')
            .forEach((c: Phaser.GameObjects.Container) => {
                this.mainInstanceMap.selectCardModal?.remove(c)
                c.destroy()
            })
        this.mainInstanceMap.selectCardModal?.setData('cardInstance', [])
        this.mainInstanceMap.selectCardModal?.setData('selectedCard', null)
        this.mainInstanceMap.selectCardModal?.setData('selectedCardId', null)
        this.mainInstanceMap.selectCardModal?.setData('selectedCards', [])
        this.mainInstanceMap.selectCardModal?.setData('selectedCardIds', [])
    }
    handleSelectCard = (card: Card) => {
        if (this.ignoreDeadInteraction('選牌')) return
        if (this.selectedCard == card) {
            this.selectedCard = null
            // 卡片下移
            this.scene.tweens.add({
                targets: card.instance,
                x: card.instance.x,
                y: card.instance.y + 20,
                duration: 500, // 持續時間（毫秒）
                ease: 'Power2',
            })
            return
        }
        this.selectedCard = card
        let x = card.instance.x
        let y = card.instance.y
        this.scene.tweens.add({
            targets: card.instance,
            x: x,
            y: y - 20,
            // yoyo: true,
            duration: 500, // 持續時間（毫秒）
            ease: 'Power2',
        })
        return
    }
}
