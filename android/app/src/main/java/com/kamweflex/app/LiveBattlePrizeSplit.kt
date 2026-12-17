package com.kamweflex.app

/**
 * A contestant's final raised-hand total when a timed Live battle is settled.
 */
internal data class LiveBattleContestantVotes(
    val uid: String,
    val name: String,
    val raisedHands: Int
)

/**
 * The KM Coin amount awarded to one of the two highest-ranked contestants.
 */
internal data class LiveBattlePrizeShare(
    val contestantUid: String,
    val contestantName: String,
    val amountCoins: Double
)

/**
 * Splits a battle prize between at most the two contestants with the highest
 * raised-hand totals. Shares are proportional to those two totals only.
 *
 * Ties are stable: the earlier contestant in the original battle list ranks first.
 * This guarantees that a tie involving three or more contestants still pays no
 * more than two contestants, as required by the KamweFlex battle rule.
 */
internal fun calculateLiveBattlePrizeShares(
    contestants: List<LiveBattleContestantVotes>,
    prizeCoins: Double
): List<LiveBattlePrizeShare> {
    if (!prizeCoins.isFinite() || prizeCoins <= 0.0) return emptyList()

    val topTwo = contestants
        .mapIndexed { index, contestant -> index to contestant }
        .sortedWith(
            compareByDescending<Pair<Int, LiveBattleContestantVotes>> { it.second.raisedHands.coerceAtLeast(0) }
                .thenBy { it.first }
        )
        .take(2)
        .map { it.second }

    val totalHands = topTwo.sumOf { it.raisedHands.coerceAtLeast(0).toLong() }
    if (totalHands <= 0L) return emptyList()

    var allocated = 0.0
    return topTwo.mapIndexedNotNull { index, contestant ->
        val hands = contestant.raisedHands.coerceAtLeast(0)
        if (hands <= 0) return@mapIndexedNotNull null
        val amount = if (index == topTwo.lastIndex) {
            (prizeCoins - allocated).coerceAtLeast(0.0)
        } else {
            prizeCoins * hands.toDouble() / totalHands.toDouble()
        }
        allocated += amount
        LiveBattlePrizeShare(
            contestantUid = contestant.uid,
            contestantName = contestant.name.ifBlank { "Contestant" },
            amountCoins = amount
        )
    }
}
