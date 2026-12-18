/// DGDreams daily streak (Sui Move).
///
/// One soulbound `Streak` object per user (key only, no `store`, so it
/// cannot be transferred by users). Three daily missions:
///
/// | mission  | points | today_mask bit |
/// |----------|--------|----------------|
/// | check-in | 15     | bit 0 (0b001)  |
/// | GM       | 25     | bit 1 (0b010)  |
/// | GN       | 25     | bit 2 (0b100)  |
///
/// The day is the UTC day number (`clock.timestamp_ms() / 86_400_000`)
/// and resets at 00:00 UTC. A duplicate mission on the same day aborts.
/// Missions can be sent individually or as three calls in one PTB
/// (Run all 3). Semantics match the Solana program in
/// `programs/dgdreams-streak/`.
module dgdreams::streak;

use sui::clock::Clock;
use sui::event;

// === Errors ===

/// Mission already completed today.
const EDuplicateMission: u64 = 0;
/// Sender is not the streak owner.
const ENotOwner: u64 = 1;
/// Clock reports a day before the stored `last_day`.
const EClockBackwards: u64 = 2;

// === Constants ===

const MS_PER_DAY: u64 = 86_400_000;

const MISSION_CHECK_IN: u8 = 0;
const MISSION_GM: u8 = 1;
const MISSION_GN: u8 = 2;

const POINTS_CHECK_IN: u64 = 15;
const POINTS_GM: u64 = 25;
const POINTS_GN: u64 = 25;

// === Types ===

/// Per-user streak state. `key` only (no `store`): soulbound.
public struct Streak has key {
    id: UID,
    owner: address,
    /// UTC day number of the most recent mission. 0 = never played
    /// (only before the first mission; `create` leaves it 0).
    last_day: u64,
    /// Consecutive-day streak length. 0 means "never played".
    streak_days: u64,
    /// Lifetime points across all missions.
    total_points: u64,
    /// Missions completed on `last_day` (bit0 check-in, bit1 GM, bit2 GN).
    today_mask: u8,
}

/// Emitted once per completed mission (indexer / leaderboard friendly).
public struct MissionDone has copy, drop {
    owner: address,
    /// 0 = check-in, 1 = GM, 2 = GN.
    mission: u8,
    /// UTC day number the mission was completed on.
    day: u64,
    streak_days: u64,
    total_points: u64,
}

// === Entry functions ===

/// Create a fresh `Streak` for the sender and transfer it to them.
/// The frontend checks owned objects first; if a user somehow creates
/// two, missions on either still follow the rules (points just split).
public entry fun create(clock: &Clock, ctx: &mut TxContext) {
    let _ = clock; // accepted for a uniform frontend call shape
    let streak = Streak {
        id: object::new(ctx),
        owner: ctx.sender(),
        last_day: 0,
        streak_days: 0,
        total_points: 0,
        today_mask: 0,
    };
    transfer::transfer(streak, ctx.sender());
}

/// Daily check-in (15 points).
public entry fun check_in(streak: &mut Streak, clock: &Clock, ctx: &TxContext) {
    apply_mission(streak, MISSION_CHECK_IN, POINTS_CHECK_IN, clock, ctx);
}

/// Daily GM (25 points).
public entry fun gm(streak: &mut Streak, clock: &Clock, ctx: &TxContext) {
    apply_mission(streak, MISSION_GM, POINTS_GM, clock, ctx);
}

/// Daily GN (25 points).
public entry fun gn(streak: &mut Streak, clock: &Clock, ctx: &TxContext) {
    apply_mission(streak, MISSION_GN, POINTS_GN, clock, ctx);
}

// === Internal ===

fun apply_mission(
    streak: &mut Streak,
    mission: u8,
    points: u64,
    clock: &Clock,
    ctx: &TxContext,
) {
    assert!(ctx.sender() == streak.owner, ENotOwner);

    let today = clock.timestamp_ms() / MS_PER_DAY;
    let bit = 1u8 << mission;

    if (streak.streak_days == 0) {
        // First mission ever.
        streak.streak_days = 1;
        streak.today_mask = bit;
        streak.last_day = today;
    } else if (today == streak.last_day) {
        assert!(streak.today_mask & bit == 0, EDuplicateMission);
        streak.today_mask = streak.today_mask | bit;
    } else if (today == streak.last_day + 1) {
        // Consecutive day: streak grows.
        streak.streak_days = streak.streak_days + 1;
        streak.today_mask = bit;
        streak.last_day = today;
    } else if (today > streak.last_day + 1) {
        // Gap of at least one full day: streak restarts.
        streak.streak_days = 1;
        streak.today_mask = bit;
        streak.last_day = today;
    } else {
        // today < last_day: clock moved backwards; refuse to touch state.
        abort EClockBackwards
    };

    streak.total_points = streak.total_points + points;

    event::emit(MissionDone {
        owner: streak.owner,
        mission,
        day: today,
        streak_days: streak.streak_days,
        total_points: streak.total_points,
    });
}

// === Read-only accessors (tests / PTB composition) ===

public fun owner(streak: &Streak): address { streak.owner }
public fun last_day(streak: &Streak): u64 { streak.last_day }
public fun streak_days(streak: &Streak): u64 { streak.streak_days }
public fun total_points(streak: &Streak): u64 { streak.total_points }
public fun today_mask(streak: &Streak): u8 { streak.today_mask }
