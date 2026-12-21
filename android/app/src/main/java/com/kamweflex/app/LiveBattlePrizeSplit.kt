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
 * The KM Coin amount awarded to one of the three highest-ranked prize positions.
 */
internal data class LiveBattlePrizeShare(
    val contestantUid: String,
    val contestantName: String,
    val amountCoins: Double
)

/**
 * Only the first three distinct prize positions qualify. Contestants tied at a
 * qualifying position split that position's allocation equally. The position
 * allocations are proportional to the raised-hand totals for those positions.
 *
 * Example: 15, 10, 10, 5 hands gives 60% to the first-place contestant and
 * 20% to each of the two tied second-place contestants.
 */
internal fun calculateLiveBattlePrizeShares(
    contestants: List<LiveBattleContestantVotes>,
    prizeCoins: Double
): List<LiveBattlePrizeShare> {
    if (!prizeCoins.isFinite() || prizeCoins <= 0.0) return emptyList()

    val positive = contestants.filter {
        it.uid.isNotBlank() && it.raisedHands > 0
    }
    if (positive.isEmpty()) return emptyList()

    val qualifyingPositions = positive
        .groupBy { it.raisedHands }
        .entries
        .sortedByDescending { it.key }
        .take(3)

    val positionWeightTotal = qualifyingPositions.sumOf { it.key.toLong() }
    if (positionWeightTotal <= 0L) return emptyList()

    var allocated = 0.0
    val shares = mutableListOf<LiveBattlePrizeShare>()
    qualifyingPositions.forEachIndexed { positionIndex, position ->
        val positionAllocation = if (positionIndex == qualifyingPositions.lastIndex) {
            (prizeCoins - allocated).coerceAtLeast(0.0)
        } else {
            prizeCoins * position.key.toDouble() / positionWeightTotal.toDouble()
        }
        allocated += positionAllocation
        val tiedContestants = position.value
        val eachShare = positionAllocation / tiedContestants.size.toDouble()
        tiedContestants.forEach { contestant ->
            shares += LiveBattlePrizeShare(
                contestantUid = contestant.uid,
                contestantName = contestant.name.ifBlank { "Contestant" },
                amountCoins = eachShare
            )
        }
    }
    return shares
}
