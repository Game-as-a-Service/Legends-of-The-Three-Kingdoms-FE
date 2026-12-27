import type MainPlayer from '../classes/MainPlayer'
import type { ThreeKingdomsCardIds } from '../types'
import { isKillOrDuelImmune } from '~/src/utils/kongCheng'

export interface AskSkillEffectEvent {
    event: 'AskSkillEffectEvent'
    data?: {
        skillName?: string
        dataPlayerId?: string
        dataCardIds?: string[]
        options?: string[]
    }
}

type SkillEffectHandler = (mainPlayer: MainPlayer, event: AskSkillEffectEvent) => void

const handleFanKui: SkillEffectHandler = (mainPlayer, event) => {
    const allPlayers = [...mainPlayer.seats, mainPlayer]
    const sourcePlayer = allPlayers.find((player) => player.id === event.data?.dataPlayerId)
    const sourcePlayerName = sourcePlayer?.general?.name || event.data?.dataPlayerId || '傷害來源'
    const sourceHandCardCount = sourcePlayer?.hand.size || 0
    const sourceEquipmentCardIds = ((event.data?.dataCardIds || []) as string[])
        .filter(Boolean)
        .map((cardId) => cardId as ThreeKingdomsCardIds)
    let responseSubmitted = false
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
        mainPlayer.closeSelectCardModal()
    }
    const submitResponse = (choice: 'ACCEPT' | 'SKIP', cardIds: string[] = []) => {
        if (responseSubmitted) return
        responseSubmitted = true
        mainPlayer.game?.useSkillEffect('反饋', choice, cardIds)
        finishResponse()
    }
    const skip = () => submitResponse('SKIP')

    if (sourceHandCardCount === 0 && sourceEquipmentCardIds.length === 0) {
        mainPlayer.useConfirmModal({
            message: `${sourcePlayerName}沒有可獲得的牌，無法發動反饋。`,
            confirmText: '略過',
            cancelText: '略過',
            handleConfirm: skip,
            handleCancel: skip,
        })
        return
    }

    mainPlayer.useConfirmModal({
        message: `是否發動反饋，獲得${sourcePlayerName}的一張牌？`,
        confirmText: '發動反饋',
        cancelText: '跳過',
        handleConfirm: () => {
            mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
            mainPlayer.useSelectCardModal({
                type: 'small',
                message: `選擇${sourcePlayerName}的一張牌`,
                handCardCount: sourceHandCardCount,
                cardIds: sourceEquipmentCardIds,
                confirmText: '獲得',
                cancelText: '跳過',
                handleConfirm: (cardId) => {
                    const selectedCardId = String(cardId)
                    const responseCardId = selectedCardId.startsWith('handCard-')
                        ? selectedCardId.slice('handCard-'.length)
                        : selectedCardId
                    submitResponse('ACCEPT', [responseCardId])
                },
                handleCancel: skip,
            })
        },
        handleCancel: skip,
    })
}

const handleGuiCai: SkillEffectHandler = (mainPlayer, event) => {
    const originalCardId = event.data?.dataCardIds?.[0] as ThreeKingdomsCardIds | undefined
    const originalCardName = originalCardId
        ? mainPlayer.formatCardLabel(originalCardId)
        : originalCardId || '目前的判定牌'
    const allPlayers = [...mainPlayer.seats, mainPlayer]
    const judgedPlayer = allPlayers.find((player) => player.id === event.data?.dataPlayerId)
    const judgedPlayerName = judgedPlayer?.general?.name || event.data?.dataPlayerId || '該角色'
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
        mainPlayer.closeSelectCardModal()
    }
    const skip = () => {
        mainPlayer.game?.useSkillEffect('鬼才', 'SKIP', [])
        finishResponse()
    }
    const handCardIds = mainPlayer.hand.cardIds as ThreeKingdomsCardIds[]

    if (handCardIds.length === 0) {
        mainPlayer.useConfirmModal({
            message: `${judgedPlayerName}的判定牌為${originalCardName}，你沒有手牌可發動鬼才。`,
            confirmText: '略過',
            cancelText: '略過',
            handleConfirm: skip,
            handleCancel: skip,
        })
        return
    }

    mainPlayer.useConfirmModal({
        message: `${judgedPlayerName}的判定牌為${originalCardName}，是否發動鬼才？`,
        confirmText: '發動鬼才',
        cancelText: '跳過',
        handleConfirm: () => {
            mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
            mainPlayer.useSelectCardModal({
                type: 'small',
                message: '選擇一張手牌替換判定牌',
                cardIds: handCardIds,
                confirmText: '替換',
                cancelText: '跳過',
                handleConfirm: (cardId) => {
                    mainPlayer.game?.useSkillEffect('鬼才', 'ACCEPT', [cardId])
                    finishResponse()
                },
                handleCancel: skip,
            })
        },
        handleCancel: skip,
    })
}

const handleHuJia: SkillEffectHandler = (mainPlayer) => {
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
    }
    mainPlayer.useConfirmModal({
        message: '是否發動護駕，請其他魏勢力武將代為出閃？',
        confirmText: '發動護駕',
        cancelText: '自己出閃',
        handleConfirm: () => {
            mainPlayer.game?.useSkillEffect('護駕', 'ACCEPT')
            finishResponse()
        },
        handleCancel: () => {
            mainPlayer.game?.useSkillEffect('護駕', 'SKIP')
            finishResponse()
        },
    })
}

const handleLuoShen: SkillEffectHandler = (mainPlayer) => {
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
    }
    mainPlayer.useConfirmModal({
        message: '是否發動洛神？（黑色牌將被收入手牌，紅色牌則停止判定）',
        confirmText: '發動洛神',
        cancelText: '不發動',
        handleConfirm: () => {
            mainPlayer.game?.useSkillEffect('洛神', 'ACCEPT')
            finishResponse()
        },
        handleCancel: () => {
            mainPlayer.game?.useSkillEffect('洛神', 'SKIP')
            finishResponse()
        },
    })
}

const handleLuoYi: SkillEffectHandler = (mainPlayer) => {
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
    }
    mainPlayer.useConfirmModal({
        message: '是否發動裸衣？少摸一張，本回合殺/決鬥傷害 +1。',
        confirmText: '發動裸衣',
        cancelText: '不發動',
        handleConfirm: () => {
            mainPlayer.game?.useSkillEffect('裸衣', 'ACCEPT')
            finishResponse()
        },
        handleCancel: () => {
            mainPlayer.game?.useSkillEffect('裸衣', 'SKIP')
            finishResponse()
        },
    })
}

const handleGangLie: SkillEffectHandler = (mainPlayer, event) => {
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
        mainPlayer.closeSelectCardModal()
    }
    let responseSubmitted = false
    const submitResponse = (
        choice: 'ACCEPT' | 'SKIP' | 'DISCARD' | 'DAMAGE',
        cardIds: string[] = [],
    ) => {
        if (responseSubmitted) return
        responseSubmitted = true
        mainPlayer.game?.useSkillEffect('剛烈', choice, cardIds)
        finishResponse()
    }

    // 第二段（問傷害來源）：dataCardIds 為空、options = ['DISCARD', 'DAMAGE']，dataPlayerId = 夏侯惇。
    // 不能用 dataCardIds 判斷段數，否則來源只看到「是否發動剛烈」，按什麼都會被後端當成受傷。
    const options = event.data?.options || []
    const isSecondStage = options.includes('DISCARD') || options.includes('DAMAGE')
    if (isSecondStage) {
        const xiaHouId = event.data?.dataPlayerId
        const xiaHouName =
            mainPlayer.seats.find((player) => player.id === xiaHouId)?.general?.name || '夏侯惇'
        const handCardIds = (mainPlayer.hand.cardIds as string[]).filter(Boolean)
        const canDiscard = options.includes('DISCARD') && handCardIds.length >= 2

        if (!canDiscard) {
            mainPlayer.useConfirmModal({
                message: `${xiaHouName} 發動剛烈：你的手牌不足兩張，只能受到 1 點傷害。`,
                confirmText: '受 1 點傷害',
                // 只有一個合法選項，不顯示第二個按鈕
                cancelText: '',
                handleConfirm: () => submitResponse('DAMAGE', []),
                handleCancel: () => submitResponse('DAMAGE', []),
            })
            return
        }

        const askChoice = () =>
            mainPlayer.useConfirmModal({
                message: `${xiaHouName} 發動剛烈：棄兩張手牌，或受到 1 點傷害。`,
                confirmText: '棄兩張手牌',
                cancelText: '受 1 點傷害',
                handleConfirm: () => {
                    mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
                    mainPlayer.useSelectCardModal({
                        type: 'small',
                        message: '剛烈：選擇兩張手牌棄置',
                        cardIds: handCardIds as any,
                        confirmText: '棄置',
                        cancelText: '返回',
                        maxSelectionCount: 2,
                        minSelectionCount: 2,
                        handleConfirm: (selectedCardIds) => {
                            const cardIdList = Array.isArray(selectedCardIds)
                                ? selectedCardIds.filter(Boolean)
                                : []
                            if (cardIdList.length !== 2) return
                            submitResponse('DISCARD', cardIdList)
                        },
                        handleCancel: () => {
                            mainPlayer.closeSelectCardModal()
                            askChoice()
                        },
                    })
                },
                handleCancel: () => submitResponse('DAMAGE', []),
            })
        askChoice()
        return
    }

    mainPlayer.useConfirmModal({
        message: '是否發動剛烈？抽牌判定，若非紅心則由攻擊方選擇棄兩張手牌或受 1 點傷害。',
        confirmText: '發動剛烈',
        cancelText: '不發動',
        handleConfirm: () => submitResponse('ACCEPT'),
        handleCancel: () => submitResponse('SKIP'),
    })
}

// 流離（大喬）：棄一張牌（手牌或裝備），把殺轉移給攻擊範圍內的其他角色（出殺者除外）。
// 攻擊範圍以棄牌之後計算：棄掉武器或 -1 馬時，那張牌不再計入（和後端 LiuLiSkill 相同）。
const handleLiuLi: SkillEffectHandler = (mainPlayer, event) => {
    const attackerId = event.data?.dataPlayerId
    const attackerName =
        mainPlayer.seats.find((player) => player.id === attackerId)?.general?.name || '攻擊者'
    const getCandidates = (discardCardId: ThreeKingdomsCardIds) =>
        mainPlayer.seats.filter(
            (player) =>
                player.hp > 0 &&
                player.id !== attackerId &&
                !mainPlayer.game?.halberdTargetIds?.includes(player.id) &&
                !isKillOrDuelImmune(player) &&
                (mainPlayer.game?.canAttack(mainPlayer, player, discardCardId) ?? false),
        )
    // 只列出棄掉之後仍有人可以轉移的牌
    const discardableCardIds = (
        [...mainPlayer.hand.cardIds, ...(mainPlayer.equipments || [])] as ThreeKingdomsCardIds[]
    ).filter((cardId) => cardId && getCandidates(cardId).length > 0)
    let responseSubmitted = false
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
        mainPlayer.closeSelectCardModal()
        mainPlayer.clearPlayerPick()
    }
    const submitResponse = (
        choice: 'ACCEPT' | 'SKIP',
        cardIds: string[] = [],
        targetPlayerId?: string,
    ) => {
        if (responseSubmitted) return
        responseSubmitted = true
        mainPlayer.game?.useSkillEffect('流離', choice, cardIds, targetPlayerId)
        finishResponse()
    }
    const skip = () => submitResponse('SKIP')

    if (discardableCardIds.length === 0) {
        mainPlayer.useConfirmModal({
            message: `${attackerName}對你使用殺，但你無法發動流離。`,
            confirmText: '略過',
            cancelText: '略過',
            handleConfirm: skip,
            handleCancel: skip,
        })
        return
    }

    mainPlayer.useConfirmModal({
        message: `${attackerName}對你使用殺，是否發動流離，棄一張牌（手牌或裝備），將殺轉移給攻擊範圍內的其他角色？`,
        confirmText: '發動流離',
        cancelText: '跳過',
        handleConfirm: () => {
            mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
            mainPlayer.useSelectCardModal({
                type: 'small',
                message: '選擇一張手牌或裝備棄置',
                cardIds: discardableCardIds,
                confirmText: '棄置',
                cancelText: '跳過',
                handleConfirm: (selectedCardId) => {
                    if (!selectedCardId || Array.isArray(selectedCardId)) return
                    const discardCardId = selectedCardId as ThreeKingdomsCardIds
                    const getTargets = () => getCandidates(discardCardId)
                    mainPlayer.beginPlayerPick({
                        message: '流離：請選擇殺的轉移目標',
                        candidates: getTargets(),
                        targetsKill: true,
                        getCandidates: getTargets,
                        onConfirm: (target) =>
                            submitResponse('ACCEPT', [String(discardCardId)], target.id),
                        onCancel: skip,
                    })
                },
                handleCancel: skip,
            })
        },
        handleCancel: skip,
    })
}

// 遺計（郭嘉，標準版）：每受到 1 點傷害詢問一次（受 N 點 → 依序 N 次，每次獨立）。
// 第一段 options = ['ACCEPT', 'SKIP']：是否觀看牌堆頂兩張。
// 第二段 options = ['DISTRIBUTE']、dataCardIds = 觀看的牌（只有郭嘉本人收到）：逐張指定接收者（可交給自己），
// 一次送出 useSkillEffect('遺計', 'DISTRIBUTE', cardIds, undefined, targetPlayerIds)。
const handleYiJi: SkillEffectHandler = (mainPlayer, event) => {
    const options = event.data?.options || ['ACCEPT', 'SKIP']
    if (options.includes('DISTRIBUTE')) {
        handleYiJiDistribute(mainPlayer, event)
        return
    }
    let responseSubmitted = false
    const submitResponse = (choice: 'ACCEPT' | 'SKIP') => {
        if (responseSubmitted) return
        responseSubmitted = true
        mainPlayer.game?.useSkillEffect('遺計', choice, [])
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
    }
    mainPlayer.useConfirmModal({
        message: '是否發動遺計？觀看牌堆頂兩張牌，然後交給任意角色。',
        confirmText: options.includes('ACCEPT') ? '發動遺計' : '確定',
        cancelText: options.includes('SKIP') ? '跳過' : '確定',
        handleConfirm: () => submitResponse(options.includes('ACCEPT') ? 'ACCEPT' : 'SKIP'),
        handleCancel: () => submitResponse(options.includes('SKIP') ? 'SKIP' : 'ACCEPT'),
    })
}

// 遺計第二段：看過的牌一定要交出去（不能取消）。剩多張 → 先選「要交給同一名角色的牌」（全選 = 全部給同一人，
// 「全部交給自己」= 剩下的都給自己）；再選接收者（自己 / 其他存活角色）。全部分配完才一次送出。
const handleYiJiDistribute: SkillEffectHandler = (mainPlayer, event) => {
    const viewedCardIds = (event.data?.dataCardIds || []).filter(Boolean).map(String)
    const candidates = mainPlayer.seats.filter((player) => player.hp > 0)
    const assignments: { cardId: string; targetId: string }[] = []
    let remaining = [...viewedCardIds]
    let responseSubmitted = false
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
        mainPlayer.closeSelectCardModal()
        mainPlayer.clearPlayerPick()
    }
    const submit = () => {
        if (responseSubmitted) return
        responseSubmitted = true
        if (assignments.length === 0) {
            // 沒收到牌 id（理論上不會發生）：交給後端以舊版語意處理（全部給自己），避免卡局
            mainPlayer.game?.useSkillEffect('遺計', 'ACCEPT', [])
        } else {
            mainPlayer.game?.useSkillEffect(
                '遺計',
                'DISTRIBUTE',
                assignments.map((a) => a.cardId),
                undefined,
                assignments.map((a) => a.targetId),
            )
        }
        finishResponse()
    }
    const cardLabel = (ids: string[]) =>
        ids.map((id) => mainPlayer.formatCardLabel(id as ThreeKingdomsCardIds)).join('、')
    const assign = (ids: string[], targetId: string) => {
        ids.forEach((cardId) => assignments.push({ cardId, targetId }))
        remaining = remaining.filter((id) => !ids.includes(id))
        askNext()
    }
    const chooseRecipient = (ids: string[]) => {
        const label = cardLabel(ids)
        if (candidates.length === 0) {
            assign(ids, mainPlayer.id)
            return
        }
        mainPlayer.useConfirmModal({
            message: `遺計：將 ${label} 交給誰？`,
            confirmText: '交給自己',
            cancelText: '交給其他角色',
            handleConfirm: () => assign(ids, mainPlayer.id),
            handleCancel: () => {
                mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
                mainPlayer.beginPlayerPick({
                    message: `遺計：請選擇獲得 ${label} 的角色`,
                    candidates,
                    onConfirm: (target) => {
                        mainPlayer.clearPlayerPick()
                        assign(ids, target.id)
                    },
                    onCancel: () => {
                        mainPlayer.clearPlayerPick()
                        chooseRecipient(ids)
                    },
                })
            },
        })
    }
    const askNext = () => {
        if (remaining.length === 0) {
            submit()
            return
        }
        if (remaining.length === 1) {
            chooseRecipient(remaining)
            return
        }
        mainPlayer.useSelectCardModal({
            type: 'small',
            message:
                assignments.length === 0
                    ? '遺計：牌堆頂的牌如下。選擇要交給同一名角色的牌（全選 = 全部給同一人）'
                    : `遺計：還有 ${remaining.length} 張未分配，選擇要交給下一名角色的牌`,
            cardIds: remaining as ThreeKingdomsCardIds[],
            maxSelectionCount: remaining.length,
            minSelectionCount: 1,
            confirmText: '選擇',
            cancelText: '全部交給自己',
            handleConfirm: (selected: ThreeKingdomsCardIds | ThreeKingdomsCardIds[]) => {
                mainPlayer.closeSelectCardModal()
                const ids = (Array.isArray(selected) ? selected : [selected])
                    .filter(Boolean)
                    .map(String)
                if (ids.length === 0) {
                    askNext()
                    return
                }
                chooseRecipient(ids)
            },
            handleCancel: () => {
                mainPlayer.closeSelectCardModal()
                assign([...remaining], mainPlayer.id)
            },
        })
    }
    if (remaining.length === 0) {
        submit()
        return
    }
    askNext()
}

// 突襲（張遼，摸牌階段）：可放棄摸牌，改為獲得至多兩名其他角色的各一張手牌
const handleTuXi: SkillEffectHandler = (mainPlayer) => {
    const candidates = mainPlayer.seats.filter((player) => player.hp > 0 && player.hand.size > 0)
    let responseSubmitted = false
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
        mainPlayer.clearPlayerPick()
    }
    const submitResponse = (choice: 'ACCEPT' | 'SKIP', targetPlayerIds: string[] = []) => {
        if (responseSubmitted) return
        responseSubmitted = true
        mainPlayer.game?.useSkillEffect('突襲', choice, targetPlayerIds)
        finishResponse()
    }
    const skip = () => submitResponse('SKIP')

    mainPlayer.useConfirmModal({
        message: '是否發動突襲？放棄摸牌，改為獲得至多兩名其他角色的各一張手牌。',
        confirmText: '發動突襲',
        cancelText: '照常摸牌',
        handleConfirm: () => {
            if (candidates.length === 0) {
                skip()
                return
            }
            mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
            mainPlayer.beginPlayerPick({
                message: '突襲：請選擇 1～2 名有手牌的角色，再按確定',
                candidates,
                maxSelections: 2,
                onConfirmMany: (targets) => submitResponse('ACCEPT', targets.map((target) => target.id)),
                onCancel: skip,
            })
        },
        handleCancel: skip,
    })
}

const handleFanJian: SkillEffectHandler = (mainPlayer, event) => {
    const zhouYu = [...mainPlayer.seats, mainPlayer].find(
        (player) => player.id === event.data?.dataPlayerId,
    )
    const zhouYuName = zhouYu?.general?.name || event.data?.dataPlayerId || '周瑜'
    let responseSubmitted = false
    mainPlayer.useSuitModal({
        message: `${zhouYuName}發動反間，請選擇一個花色。\n猜錯將受到 1 點傷害。`,
        handleConfirm: (suit) => {
            if (responseSubmitted) return
            responseSubmitted = true
            mainPlayer.game?.useSkillEffect('反間', suit)
            mainPlayer.event = ''
            mainPlayer.eventData = null
            mainPlayer.mainInstanceMap.suitModal?.setAlpha(0)
        },
    })
}

// 觀星：諸葛亮回合開始（準備階段、判定之前）由後端詢問，dataCardIds = 所觀看的牌（第一張 = 牌堆頂），
// options = ['ARRANGE', 'SKIP']。ARRANGE 帶回堆頂順序（先點者在最上，未選者置牌堆底；不選任何牌 = 全置底），
// SKIP = 不發動（牌堆不變）。回應後後端接續判定 → 摸牌。
const handleGuanXing: SkillEffectHandler = (mainPlayer, event) => {
    const viewedCardIds = (event.data?.dataCardIds || [])
        .filter(Boolean)
        .map((cardId) => cardId as ThreeKingdomsCardIds)
    const canSkip = (event.data?.options || ['ARRANGE', 'SKIP']).includes('SKIP')
    let responseSubmitted = false
    const submit = (choice: 'ARRANGE' | 'SKIP', cardIds: string[] = []) => {
        if (responseSubmitted) return
        responseSubmitted = true
        mainPlayer.game?.useSkillEffect('觀星', choice, cardIds)
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
        mainPlayer.closeSelectCardModal()
    }

    if (viewedCardIds.length === 0) {
        submit(canSkip ? 'SKIP' : 'ARRANGE')
        return
    }

    mainPlayer.useSelectCardModal({
        type: 'small',
        message:
            '觀星（回合開始）：依序點選放回牌堆頂的牌（先點者在最上方），未選的牌將置於牌堆底；不選任何牌即全置牌堆底',
        cardIds: viewedCardIds,
        confirmText: '確認排列',
        cancelText: canSkip ? '不發動' : '全置牌堆底',
        maxSelectionCount: viewedCardIds.length,
        minSelectionCount: 0,
        handleConfirm: (selectedCardIds) => {
            const cardIds = Array.isArray(selectedCardIds)
                ? selectedCardIds.filter(Boolean).map(String)
                : [String(selectedCardIds)]
            submit('ARRANGE', cardIds)
        },
        handleCancel: () => (canSkip ? submit('SKIP') : submit('ARRANGE', [])),
    })
}

// 激將：主公劉備需要出殺（南蠻／決鬥、出牌階段主動出殺、借刀殺人），依座位順序詢問蜀勢力角色
// dataPlayerId = 劉備；ACCEPT 須帶手中一張殺，DECLINE 則輪到下一位蜀將
const handleJiJiang: SkillEffectHandler = (mainPlayer, event) => {
    const liuBei = mainPlayer.seats.find((player) => player.id === event.data?.dataPlayerId)
    const liuBeiName = liuBei?.general?.name || event.data?.dataPlayerId || '主公'
    const killCardIds = mainPlayer.handCards
        .filter((card) => card.name === '殺')
        .map((card) => card.id)
    let responseSubmitted = false
    const finishResponse = () => {
        mainPlayer.event = ''
        mainPlayer.eventData = null
        mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
        mainPlayer.closeSelectCardModal()
    }
    const submitResponse = (choice: 'ACCEPT' | 'DECLINE', cardIds: string[] = []) => {
        if (responseSubmitted) return
        responseSubmitted = true
        mainPlayer.game?.useSkillEffect('激將', choice, cardIds)
        finishResponse()
    }
    const decline = () => submitResponse('DECLINE')

    if (killCardIds.length === 0) {
        mainPlayer.useConfirmModal({
            message: `${liuBeiName}發動激將，但你手上沒有殺，僅能拒絕。`,
            confirmText: '確定',
            cancelText: '拒絕',
            handleConfirm: decline,
            handleCancel: decline,
        })
        return
    }

    mainPlayer.useConfirmModal({
        message: `${liuBeiName}發動激將，是否替其打出一張殺？`,
        confirmText: '出殺',
        cancelText: '拒絕',
        handleConfirm: () => {
            mainPlayer.mainInstanceMap.confirmModal?.setAlpha(0)
            mainPlayer.useSelectCardModal({
                type: 'small',
                message: '選擇要代出的殺',
                cardIds: killCardIds,
                confirmText: '確認出殺',
                cancelText: '拒絕激將',
                handleConfirm: (cardId) => {
                    if (!cardId || Array.isArray(cardId)) return
                    submitResponse('ACCEPT', [String(cardId)])
                },
                handleCancel: decline,
            })
        },
        handleCancel: decline,
    })
}

const skillEffectHandlers: Record<string, SkillEffectHandler> = {
    反饋: handleFanKui,
    鬼才: handleGuiCai,
    護駕: handleHuJia,
    洛神: handleLuoShen,
    裸衣: handleLuoYi,
    剛烈: handleGangLie,
    遺計: handleYiJi,
    流離: handleLiuLi,
    反間: handleFanJian,
    突襲: handleTuXi,
    觀星: handleGuanXing,
    激將: handleJiJiang,
}

export const handleAskSkillEffectEvent = (mainPlayer: MainPlayer, event: AskSkillEffectEvent) => {
    const skillName = event.data?.skillName
    const handler = skillName ? skillEffectHandlers[skillName] : undefined
    if (!handler) {
        console.warn('Unsupported skill effect:', skillName)
        // 前端無對應 UI：不要讓 event 殘留，否則會擋住自己回合的出牌與技能
        mainPlayer.event = ''
        mainPlayer.eventData = null
        return
    }
    handler(mainPlayer, event)
}
