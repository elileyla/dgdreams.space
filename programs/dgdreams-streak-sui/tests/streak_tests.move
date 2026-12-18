#[test_only]
module dgdreams::streak_tests;

use dgdreams::streak::{Self, Streak};
use sui::clock::{Self, Clock};
use sui::test_scenario::{Self as ts, Scenario};

const ALICE: address = @0xA11CE;
const BOB: address = @0xB0B;

/// Arbitrary UTC day number used as "today" in tests.
const DAY: u64 = 20_000;
const MS_PER_DAY: u64 = 86_400_000;

fun clock_at_day(scenario: &mut Scenario, day: u64): Clock {
    let mut clock = clock::create_for_testing(scenario.ctx());
    clock.set_for_testing(day * MS_PER_DAY);
    clock
}

fun set_day(clock: &mut Clock, day: u64) {
    clock.set_for_testing(day * MS_PER_DAY);
}

/// Start a scenario as ALICE, create her streak + a clock at DAY.
/// Returns (scenario, clock) with the streak in ALICE's inventory.
fun setup(): (Scenario, Clock) {
    let mut scenario = ts::begin(ALICE);
    let clock = clock_at_day(&mut scenario, DAY);
    streak::create(&clock, scenario.ctx());
    scenario.next_tx(ALICE);
    (scenario, clock)
}

#[test]
fun create_and_check_in() {
    let (mut scenario, clock) = setup();

    let mut streak = scenario.take_from_sender<Streak>();
    assert!(streak.owner() == ALICE);
    assert!(streak.streak_days() == 0);
    assert!(streak.total_points() == 0);

    streak::check_in(&mut streak, &clock, scenario.ctx());
    assert!(streak.streak_days() == 1);
    assert!(streak.today_mask() == 1);
    assert!(streak.last_day() == DAY);
    assert!(streak.total_points() == 15);

    scenario.return_to_sender(streak);
    clock.destroy_for_testing();
    scenario.end();
}

#[test]
fun gm_and_gn_same_day() {
    let (mut scenario, clock) = setup();

    let mut streak = scenario.take_from_sender<Streak>();
    streak::check_in(&mut streak, &clock, scenario.ctx());
    streak::gm(&mut streak, &clock, scenario.ctx());
    streak::gn(&mut streak, &clock, scenario.ctx());
    assert!(streak.today_mask() == 7);
    assert!(streak.total_points() == 65);
    assert!(streak.streak_days() == 1);

    scenario.return_to_sender(streak);
    clock.destroy_for_testing();
    scenario.end();
}

#[test]
#[expected_failure(abort_code = streak::EDuplicateMission)]
fun duplicate_mission_aborts() {
    let (mut scenario, clock) = setup();

    let mut streak = scenario.take_from_sender<Streak>();
    streak::gm(&mut streak, &clock, scenario.ctx());
    // Same mission, same day: must abort with EDuplicateMission.
    streak::gm(&mut streak, &clock, scenario.ctx());

    scenario.return_to_sender(streak);
    clock.destroy_for_testing();
    scenario.end();
}

#[test]
fun next_day_increments_streak_and_resets_mask() {
    let (mut scenario, mut clock) = setup();

    let mut streak = scenario.take_from_sender<Streak>();
    streak::check_in(&mut streak, &clock, scenario.ctx());
    streak::gm(&mut streak, &clock, scenario.ctx());

    set_day(&mut clock, DAY + 1);
    // Same mission again next day is fine (mask was reset).
    streak::check_in(&mut streak, &clock, scenario.ctx());
    assert!(streak.streak_days() == 2);
    assert!(streak.today_mask() == 1);
    assert!(streak.last_day() == DAY + 1);
    assert!(streak.total_points() == 15 + 25 + 15);

    set_day(&mut clock, DAY + 2);
    streak::check_in(&mut streak, &clock, scenario.ctx());
    assert!(streak.streak_days() == 3);

    scenario.return_to_sender(streak);
    clock.destroy_for_testing();
    scenario.end();
}

#[test]
fun gap_resets_streak_but_keeps_points() {
    let (mut scenario, mut clock) = setup();

    let mut streak = scenario.take_from_sender<Streak>();
    streak::check_in(&mut streak, &clock, scenario.ctx());
    set_day(&mut clock, DAY + 1);
    streak::check_in(&mut streak, &clock, scenario.ctx());
    assert!(streak.streak_days() == 2);

    // Skip a day.
    set_day(&mut clock, DAY + 3);
    streak::gm(&mut streak, &clock, scenario.ctx());
    assert!(streak.streak_days() == 1);
    assert!(streak.today_mask() == 2);
    assert!(streak.last_day() == DAY + 3);
    assert!(streak.total_points() == 15 + 15 + 25);

    scenario.return_to_sender(streak);
    clock.destroy_for_testing();
    scenario.end();
}

#[test]
#[expected_failure(abort_code = streak::ENotOwner)]
fun non_owner_aborts() {
    let (mut scenario, clock) = setup();

    // BOB tries to run a mission on ALICE's streak object.
    scenario.next_tx(BOB);
    let mut streak = scenario.take_from_address<Streak>(ALICE);
    streak::check_in(&mut streak, &clock, scenario.ctx());

    ts::return_to_address(ALICE, streak);
    clock.destroy_for_testing();
    scenario.end();
}
