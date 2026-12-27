import generalCards from '~/assets/generalCards.json'

export const skillEffects = {
    仁德: {
        category: '武將技能',
        effect: '出牌階段，可將手牌交給其他角色。本階段累計交出至少兩張牌時，回復1點體力，每階段僅回復一次。',
    },
    激將: {
        category: '主公技',
        effect: '需要使用或打出「殺」時，可請其他蜀勢力角色依行動順序提供一張「殺」，視為由你使用或打出。',
    },
    奸雄: {
        category: '武將技能',
        effect: '受到傷害後，可取得造成此次傷害的牌；牌須仍在處理區，無對應牌的傷害不能取得牌。',
    },
    護駕: {
        category: '主公技',
        effect: '需要使用或打出「閃」時，可請其他魏勢力角色依行動順序提供一張「閃」，視為由你使用或打出。',
    },
    制衡: {
        category: '武將技能',
        effect: '出牌階段限一次，可棄置任意數量的手牌或裝備牌，再摸等量的牌。至少須棄置一張牌。',
    },
    救援: {
        category: '主公技／鎖定技',
        effect: '其他吳勢力角色對瀕死的你使用「桃」時，額外回復1點體力。',
    },
    武聖: {
        category: '武將技能',
        effect: '可將一張紅色手牌或裝備牌當作「殺」使用或打出，仍須遵守「殺」的目標、距離與使用次數限制。',
    },
    咆哮: {
        category: '鎖定技',
        effect: '出牌階段使用「殺」沒有次數限制，仍須遵守攻擊範圍與目標限制。',
    },
    觀星: {
        category: '武將技能',
        effect: '準備階段，可觀看牌堆頂X張牌（X為存活角色數，最多5），任意排序後分別放回牌堆頂或牌堆底。',
    },
    空城: {
        category: '鎖定技',
        effect: '沒有手牌時，不能成為「殺」或「決鬥」的目標；不免疫其他錦囊或傷害。',
    },
    龍膽: {
        category: '武將技能',
        effect: '可將手牌中的「殺」當作「閃」，或將「閃」當作「殺」使用或打出，遵守轉化後卡牌的使用規則。',
    },
    馬術: {
        category: '鎖定技',
        effect: '你計算與其他角色的距離時減1，最小為1，不改變其他角色到你的距離。',
    },
    鐵騎: {
        category: '武將技能',
        effect: '使用「殺」指定目標後，可進行判定；若判定為紅色，該目標不能用「閃」回應此「殺」。',
    },
    集智: {
        category: '武將技能',
        effect: '使用非延時錦囊牌時，可摸一張牌。使用「樂不思蜀」或「閃電」不觸發。',
    },
    奇才: {
        category: '鎖定技',
        effect: '使用錦囊牌不受距離限制，但仍須遵守該錦囊的其他目標限制。',
    },
    烈弓: {
        category: '風包武將技能',
        effect: '出牌階段使用「殺」指定目標後，若目標手牌數不小於你的體力值，或不大於你的攻擊範圍，可令其不能用「閃」回應此「殺」。',
    },
    狂骨: {
        category: '風包鎖定技',
        effect: '對距離1以內的角色每造成1點傷害，回復1點體力，不能超過體力上限。',
    },
    反饋: {
        category: '武將技能',
        effect: '受到一次傷害後，可取得傷害來源的一張手牌或裝備牌；一次傷害不論點數僅發動一次。',
    },
    鬼才: {
        category: '武將技能',
        effect: '任意角色的判定牌生效前，可打出一張手牌替換判定牌，新牌成為該次判定結果。',
    },
    剛烈: {
        category: '武將技能',
        effect: '受到一次傷害後，可判定；若不是紅桃，傷害來源須棄置兩張手牌，否則受到你造成的1點傷害。',
    },
    突襲: {
        category: '武將技能',
        effect: '摸牌階段，可放棄通常摸牌，改為取得一至兩名有手牌的其他角色各一張手牌。',
    },
    裸衣: {
        category: '武將技能',
        effect: '摸牌階段可少摸一張牌；如此做，本回合內你以「殺」或「決鬥」作為傷害來源時，傷害加1。',
    },
    天妒: { category: '武將技能', effect: '自己的判定牌生效後，可取得該判定牌。' },
    遺計: {
        category: '武將技能',
        effect: '每受到1點傷害後，可摸兩張牌，再將這些牌任意分配給角色，也可保留給自己。',
    },
    傾國: {
        category: '武將技能',
        effect: '可將一張黑色手牌當作「閃」使用或打出，不能使用裝備區的牌轉化。',
    },
    洛神: {
        category: '武將技能',
        effect: '準備階段可判定；若為黑色，取得該牌並可繼續判定，直到選擇停止或判定為紅色。紅色判定牌不取得。',
    },
    奇襲: {
        category: '武將技能',
        effect: '出牌階段，可將一張黑色手牌或裝備牌當作「過河拆橋」使用，遵守其目標限制。',
    },
    克己: {
        category: '武將技能',
        effect: '若本回合出牌階段未使用或打出「殺」，可跳過棄牌階段，不必依體力值棄置超額手牌。',
    },
    苦肉: {
        category: '武將技能',
        effect: '出牌階段，可失去1點體力後摸兩張牌，沒有每階段一次的限制。若因此瀕死，先完成瀕死結算，存活才繼續摸牌。',
    },
    英姿: { category: '武將技能', effect: '摸牌階段可額外摸一張牌。' },
    反間: {
        category: '武將技能',
        effect: '出牌階段限一次，令一名其他角色猜花色並取得你的一張手牌，展示該牌；猜錯時受到你造成的1點傷害。',
    },
    國色: {
        category: '武將技能',
        effect: '出牌階段，可將一張方塊手牌或裝備牌當作「樂不思蜀」使用，仍須遵守目標與判定區不能重複放置的限制。',
    },
    流離: {
        category: '武將技能',
        effect: '成為「殺」的目標時，可棄置一張手牌或裝備牌，將此「殺」轉移給你攻擊範圍內的另一名角色，不能轉給使用者。',
    },
    謙遜: {
        category: '鎖定技',
        effect: '不能成為「順手牽羊」或「樂不思蜀」的目標；仍可成為「過河拆橋」等其他牌的目標。',
    },
    連營: { category: '武將技能', effect: '失去最後一張手牌後，可摸一張牌。' },
    結姻: {
        category: '武將技能',
        effect: '出牌階段限一次，可棄置兩張手牌，選擇一名已受傷的男性角色，你與該角色各回復1點體力；你不必已受傷。',
    },
    梟姬: {
        category: '武將技能',
        effect: '每失去裝備區的一張牌後，可摸兩張牌，包括替換裝備或裝備被棄置、取得。',
    },
    急救: {
        category: '武將技能',
        effect: '自己的回合外，可將一張紅色手牌或裝備牌當作「桃」使用，以救援瀕死角色。',
    },
    青囊: {
        category: '武將技能',
        effect: '出牌階段限一次，可棄置一張手牌，令一名已受傷的角色回復1點體力，也可選自己。',
    },
    無雙: {
        category: '鎖定技',
        effect: '你的「殺」須兩張「閃」才能抵消；你參與「決鬥」時，對方每輪須連續打出兩張「殺」。',
    },
    離間: {
        category: '武將技能',
        effect: '出牌階段限一次，可棄置一張手牌或裝備牌，令一名男性角色視為對另一名男性角色使用「決鬥」。此「決鬥」不能被「無懈可擊」抵消。',
    },
    閉月: { category: '武將技能', effect: '結束階段開始時，可選擇摸一張牌。' },
}

export type SkillName = keyof typeof skillEffects

export const generalSkillNames = {
    SHU001: ['仁德', '激將'],
    WEI001: ['奸雄', '護駕'],
    WU001: ['制衡', '救援'],
    SHU002: ['武聖'],
    SHU003: ['咆哮'],
    SHU004: ['觀星', '空城'],
    SHU005: ['龍膽'],
    SHU006: ['馬術', '鐵騎'],
    SHU007: ['集智', '奇才'],
    SHU008: ['烈弓'],
    SHU009: ['狂骨'],
    WEI002: ['反饋', '鬼才'],
    WEI003: ['剛烈'],
    WEI004: ['突襲'],
    WEI005: ['裸衣'],
    WEI006: ['天妒', '遺計'],
    WEI007: ['傾國', '洛神'],
    WU002: ['奇襲'],
    WU003: ['克己'],
    WU004: ['苦肉'],
    WU005: ['英姿', '反間'],
    WU006: ['國色', '流離'],
    WU007: ['謙遜', '連營'],
    WU008: ['結姻', '梟姬'],
    QUN001: ['急救', '青囊'],
    QUN002: ['無雙'],
    QUN003: ['離間', '閉月'],
} satisfies Record<keyof typeof generalCards, SkillName[]>

export function getSkillEffect(name: string) {
    if (!Object.prototype.hasOwnProperty.call(skillEffects, name)) return undefined
    return skillEffects[name as SkillName]
}

export function getGeneralSkillEffect(generalId: string) {
    if (!Object.prototype.hasOwnProperty.call(generalSkillNames, generalId)) return undefined
    const names = generalSkillNames[generalId as keyof typeof generalSkillNames]
    return {
        category: '武將技能',
        effect: names
            .map((name) => {
                const { category, effect } = skillEffects[name]
                return `${name}（${category}）：${effect}`
            })
            .join('\n'),
    }
}
