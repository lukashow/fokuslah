package com.stuckqueuevalley.fokuslah.domain.enforcement

/** Built-in local preset categories for one-tap app blocking. */
enum class AppPresetCategory(val id: String) {
    GAMES("games"),
    SOCIAL_MEDIA("social_media"),
    VIDEO_ENTERTAINMENT("video_entertainment"),
    MESSAGING("messaging"),
    SHOPPING("shopping"),
    ;

    companion object {
        fun fromId(id: String?): AppPresetCategory? = entries.firstOrNull { it.id == id }
    }
}

/**
 * Pure Kotlin projection of Android's [android.content.pm.ApplicationInfo.category] and
 * [android.content.pm.ApplicationInfo.FLAG_IS_GAME] so classification logic stays JVM-testable.
 */
enum class SystemAppCategory {
    GAME,
    SOCIAL,
    VIDEO,
    AUDIO,
    OTHER,
}

/**
 * Hybrid on-device app category classifier:
 * 1. Checks curated exact package names and well-known prefixes (global + SEA/MY + Chinese apps),
 *    so messaging/shopping/regional apps are categorized accurately even when they omit manifest categories.
 * 2. Falls back to Android's native [SystemAppCategory] (covering any installed game or media app).
 *
 * Runs 100% locally on-device; never sends installed package inventories to any server.
 */
object AppCategoryClassifier {

    private val exactPackages: Map<String, AppPresetCategory> = buildMap {
        // Messaging (checked before Android CATEGORY_SOCIAL so chat apps stay separate from feeds)
        listOf(
            "com.whatsapp",
            "com.whatsapp.w4b",
            "org.telegram.messenger",
            "org.telegram.messenger.web",
            "org.thunderdog.challegram",
            "com.facebook.orca",
            "com.facebook.mlite",
            "com.tencent.mm",
            "com.tencent.mobileqq",
            "com.tencent.tim",
            "jp.naver.line.android",
            "com.discord",
            "com.kakao.talk",
            "com.viber.voip",
            "org.thoughtcrime.securesms",
            "com.skype.raider",
            "com.zing.zalo",
        ).forEach { put(it, AppPresetCategory.MESSAGING) }

        // Social Media
        listOf(
            "com.instagram.android",
            "com.instagram.lite",
            "com.instagram.barcelona",
            "com.zhiliaoapp.musically",
            "com.ss.android.ugc.trill",
            "com.ss.android.ugc.trill.go",
            "com.ss.android.ugc.aweme",
            "com.ss.android.ugc.aweme.lite",
            "com.facebook.katana",
            "com.facebook.lite",
            "com.twitter.android",
            "com.twitter.android.lite",
            "com.reddit.frontpage",
            "com.snapchat.android",
            "com.xingin.xhs",
            "com.sina.weibo",
            "com.sina.weibolite",
            "com.pinterest",
            "com.tumblr",
            "com.zhihu.android",
            "com.baidu.tieba",
            "com.linkedin.android",
            "xyz.blueskyweb.app",
            "com.bd.nproject",
            "com.kwai.video",
            "com.smile.gifmaker",
        ).forEach { put(it, AppPresetCategory.SOCIAL_MEDIA) }

        // Video & Entertainment
        listOf(
            "com.google.android.youtube",
            "com.google.android.apps.youtube.kids",
            "com.google.android.apps.youtube.music",
            "com.netflix.mediaclient",
            "tv.danmaku.bili",
            "com.bilibili.app.in",
            "tv.twitch.android.app",
            "com.disney.disneyplus",
            "in.startv.hotstar",
            "in.startv.hotstar.dplus",
            "com.amazon.avod.thirdpartyclient",
            "com.iqiyi.i18n",
            "com.qiyi.video",
            "com.tencent.qqlivei18n",
            "com.tencent.qqlive",
            "com.youku.phone",
            "com.hunantv.imgo.activity",
            "com.vuclip.viu",
            "com.spotify.music",
            "com.spotify.lite",
            "com.apple.android.music",
            "com.netease.cloudmusic",
            "com.tencent.qqmusic",
            "com.hbo.hbonow",
            "com.wbd.stream",
            "com.crunchyroll.crunchyroid",
            "com.astro.sooka",
            "com.astro.astrogo",
        ).forEach { put(it, AppPresetCategory.VIDEO_ENTERTAINMENT) }

        // Shopping
        listOf(
            "com.lazada.android",
            "com.taobao.taobao",
            "com.taobao.litetao",
            "com.tmall.wireless",
            "com.jingdong.app.mall",
            "com.xunmeng.pinduoduo",
            "com.einnovation.temu",
            "com.zzkko",
            "com.amazon.mShop.android.shopping",
            "com.alibaba.aliexpresshd",
            "com.ebay.mobile",
            "com.thecarousell.Carousell",
            "com.zalora.android",
            "com.mercadolibre",
            "com.flipkart.android",
            "com.tokopedia.tkpd",
        ).forEach { put(it, AppPresetCategory.SHOPPING) }

        // Games (supplementing Android's native CATEGORY_GAME / FLAG_IS_GAME detection)
        listOf(
            "com.mobile.legends",
            "com.tencent.ig",
            "com.pubg.imobile",
            "com.pubg.krmobile",
            "com.rekoo.pubgm",
            "com.dts.freefireth",
            "com.dts.freefiremax",
            "com.miHoYo.GenshinImpact",
            "com.HoYoverse.hkrpgoversea",
            "com.HoYoverse.Nap",
            "com.miHoYo.bh3global",
            "com.kurogame.wutheringwaves.global",
            "com.levelinfinite.sgameGlobal",
            "com.tencent.tmgp.sgame",
            "com.riotgames.league.wildrift",
            "com.riotgames.league.teamfighttactics",
            "com.supercell.clashofclans",
            "com.supercell.clashroyale",
            "com.supercell.brawlstars",
            "com.roblox.client",
            "com.mojang.minecraftpe",
            "com.activision.callofduty.shooter",
            "com.garena.game.codm",
            "com.ea.gp.fifamobile",
            "com.nianticlabs.pokemongo",
            "com.innersloth.spacemafia",
            "com.king.candycrushsaga",
            "com.kiloo.subwaysurf",
        ).forEach { put(it, AppPresetCategory.GAMES) }
    }

    private val prefixRules: List<Pair<String, AppPresetCategory>> = listOf(
        "com.shopee." to AppPresetCategory.SHOPPING,
        "com.supercell." to AppPresetCategory.GAMES,
        "com.miHoYo." to AppPresetCategory.GAMES,
        "com.HoYoverse." to AppPresetCategory.GAMES,
    )

    fun classify(
        packageName: String,
        systemCategory: SystemAppCategory = SystemAppCategory.OTHER,
    ): AppPresetCategory? {
        if (packageName.isBlank()) return null
        exactPackages[packageName]?.let { return it }
        prefixRules.firstOrNull { (prefix, _) -> packageName.startsWith(prefix) }?.let { return it.second }
        return when (systemCategory) {
            SystemAppCategory.GAME -> AppPresetCategory.GAMES
            SystemAppCategory.SOCIAL -> AppPresetCategory.SOCIAL_MEDIA
            SystemAppCategory.VIDEO, SystemAppCategory.AUDIO -> AppPresetCategory.VIDEO_ENTERTAINMENT
            SystemAppCategory.OTHER -> null
        }
    }
}
