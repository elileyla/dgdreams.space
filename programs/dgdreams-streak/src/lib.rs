//! DGDreams daily streak program (Solana, native Rust — no Anchor).
//!
//! One PDA per user, seeds `[b"streak", user_pubkey]`, holding a 64-byte
//! state account. Three daily missions, one instruction each:
//!
//! | discriminator | mission  | points | today_mask bit |
//! |---------------|----------|--------|----------------|
//! | 0             | check-in | 15     | bit 0          |
//! | 1             | GM       | 25     | bit 1          |
//! | 2             | GN       | 25     | bit 2          |
//!
//! Instruction data is exactly 1 byte (the discriminator). Accounts for
//! every instruction: `[user (signer, writable), streak PDA (writable),
//! system program]`.
//!
//! State account layout (64 bytes):
//! ```text
//!  0..32  owner pubkey
//! 32..40  last_day     u64 LE (UTC day number = unix_timestamp / 86400)
//! 40..44  streak_days  u32 LE
//! 44..52  total_points u64 LE
//! 52      today_mask   u8 (bit0 check-in, bit1 GM, bit2 GN)
//! 53      bump         u8
//! 54..64  zero padding
//! ```
//!
//! Custom error codes (`ProgramError::Custom`):
//! - `0` duplicate mission (already done today)
//! - `1` invalid discriminator
//! - `2` clock before last_day (should be impossible on-chain)

use solana_program::{
    account_info::{next_account_info, AccountInfo},
    clock::Clock,
    entrypoint,
    entrypoint::ProgramResult,
    msg,
    program::{invoke, invoke_signed},
    program_error::ProgramError,
    pubkey::Pubkey,
    rent::Rent,
    sysvar::Sysvar,
};
use solana_system_interface::{instruction as system_instruction, program as system_program};

entrypoint!(process_instruction);

/// Size of the per-user state account.
pub const STATE_LEN: usize = 64;
/// PDA seed prefix.
pub const STREAK_SEED: &[u8] = b"streak";
/// Points per mission, indexed by discriminator: check-in, GM, GN.
pub const MISSION_POINTS: [u64; 3] = [15, 25, 25];
/// Seconds per UTC day.
pub const SECONDS_PER_DAY: i64 = 86_400;

/// Custom error codes, surfaced as `ProgramError::Custom(code)`.
pub mod error {
    /// Mission already completed today.
    pub const DUPLICATE_MISSION: u32 = 0;
    /// Discriminator byte not in 0..=2 (or instruction data not 1 byte).
    pub const INVALID_DISCRIMINATOR: u32 = 1;
    /// Clock reports a day before the stored `last_day`.
    pub const CLOCK_BACKWARDS: u32 = 2;
}

/// The mutable part of the state account (owner/bump are written once at
/// initialization and never change).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct StreakState {
    /// UTC day number of the most recent mission.
    pub last_day: u64,
    /// Consecutive-day streak length. `0` means "never played".
    pub streak_days: u32,
    /// Lifetime points across all missions.
    pub total_points: u64,
    /// Missions completed on `last_day` (bit0 check-in, bit1 GM, bit2 GN).
    pub today_mask: u8,
}

/// Apply one mission to the state. Pure function — all day/streak/points
/// logic lives here so it can be unit-tested without a runtime.
///
/// `mission` must be 0, 1 or 2 (validated by the caller); `today` is the
/// current UTC day number. Returns the points awarded.
pub fn apply_mission(
    state: &mut StreakState,
    today: u64,
    mission: u8,
) -> Result<u64, ProgramError> {
    let bit = 1u8 << mission;
    let points = MISSION_POINTS[mission as usize];

    if state.streak_days == 0 {
        // First mission ever.
        state.streak_days = 1;
        state.today_mask = bit;
        state.last_day = today;
    } else if today == state.last_day {
        if state.today_mask & bit != 0 {
            return Err(ProgramError::Custom(error::DUPLICATE_MISSION));
        }
        state.today_mask |= bit;
    } else if today == state.last_day + 1 {
        // Consecutive day: streak grows.
        state.streak_days = state
            .streak_days
            .checked_add(1)
            .ok_or(ProgramError::ArithmeticOverflow)?;
        state.today_mask = bit;
        state.last_day = today;
    } else if today > state.last_day + 1 {
        // Gap of at least one full day: streak restarts.
        state.streak_days = 1;
        state.today_mask = bit;
        state.last_day = today;
    } else {
        // today < last_day: clock moved backwards; refuse to touch state.
        return Err(ProgramError::Custom(error::CLOCK_BACKWARDS));
    }

    state.total_points = state
        .total_points
        .checked_add(points)
        .ok_or(ProgramError::ArithmeticOverflow)?;
    Ok(points)
}

fn read_state(data: &[u8]) -> StreakState {
    StreakState {
        last_day: u64::from_le_bytes(data[32..40].try_into().unwrap()),
        streak_days: u32::from_le_bytes(data[40..44].try_into().unwrap()),
        total_points: u64::from_le_bytes(data[44..52].try_into().unwrap()),
        today_mask: data[52],
    }
}

fn write_state(data: &mut [u8], state: &StreakState) {
    data[32..40].copy_from_slice(&state.last_day.to_le_bytes());
    data[40..44].copy_from_slice(&state.streak_days.to_le_bytes());
    data[44..52].copy_from_slice(&state.total_points.to_le_bytes());
    data[52] = state.today_mask;
}

pub fn process_instruction(
    program_id: &Pubkey,
    accounts: &[AccountInfo],
    instruction_data: &[u8],
) -> ProgramResult {
    // --- instruction data: exactly one discriminator byte, 0..=2 ---
    if instruction_data.len() != 1 || instruction_data[0] > 2 {
        return Err(ProgramError::Custom(error::INVALID_DISCRIMINATOR));
    }
    let mission = instruction_data[0];

    // --- accounts: [user, streak PDA, system program] ---
    let accounts_iter = &mut accounts.iter();
    let user = next_account_info(accounts_iter)?;
    let streak_account = next_account_info(accounts_iter)?;
    let system = next_account_info(accounts_iter)?;

    if !user.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    if !system_program::check_id(system.key) {
        return Err(ProgramError::IncorrectProgramId);
    }

    // The streak account must be exactly this user's PDA.
    let (expected_pda, bump) =
        Pubkey::find_program_address(&[STREAK_SEED, user.key.as_ref()], program_id);
    if *streak_account.key != expected_pda {
        return Err(ProgramError::InvalidSeeds);
    }

    // --- initialize the PDA on first use ---
    if system_program::check_id(streak_account.owner) {
        let rent = Rent::get()?;
        let rent_lamports = rent.minimum_balance(STATE_LEN);
        let signer_seeds: &[&[u8]] = &[STREAK_SEED, user.key.as_ref(), &[bump]];

        if streak_account.lamports() == 0 {
            // Fresh account: create it, funded by the user.
            invoke_signed(
                &system_instruction::create_account(
                    user.key,
                    streak_account.key,
                    rent_lamports,
                    STATE_LEN as u64,
                    program_id,
                ),
                &[user.clone(), streak_account.clone(), system.clone()],
                &[signer_seeds],
            )?;
        } else {
            // Someone pre-funded the PDA address: top up to rent-exempt if
            // needed, then allocate + assign instead of create_account
            // (which would fail on a non-empty account).
            let shortfall = rent_lamports.saturating_sub(streak_account.lamports());
            if shortfall > 0 {
                invoke(
                    &system_instruction::transfer(user.key, streak_account.key, shortfall),
                    &[user.clone(), streak_account.clone(), system.clone()],
                )?;
            }
            invoke_signed(
                &system_instruction::allocate(streak_account.key, STATE_LEN as u64),
                &[streak_account.clone(), system.clone()],
                &[signer_seeds],
            )?;
            invoke_signed(
                &system_instruction::assign(streak_account.key, program_id),
                &[streak_account.clone(), system.clone()],
                &[signer_seeds],
            )?;
        }

        // Stamp owner + bump; the rest of the account is zeroed.
        let mut data = streak_account.try_borrow_mut_data()?;
        data[0..32].copy_from_slice(user.key.as_ref());
        data[53] = bump;
    } else if *streak_account.owner != *program_id {
        return Err(ProgramError::IllegalOwner);
    }

    // --- validate + update state ---
    let clock = Clock::get()?;
    if clock.unix_timestamp < 0 {
        return Err(ProgramError::Custom(error::CLOCK_BACKWARDS));
    }
    let today = (clock.unix_timestamp / SECONDS_PER_DAY) as u64;

    let mut data = streak_account.try_borrow_mut_data()?;
    if data.len() != STATE_LEN {
        return Err(ProgramError::InvalidAccountData);
    }
    if data[0..32] != *user.key.as_ref() {
        return Err(ProgramError::IncorrectAuthority);
    }

    let mut state = read_state(&data);
    let points = apply_mission(&mut state, today, mission)?;
    write_state(&mut data, &state);

    msg!(
        "dgdreams mission {} +{} pts (streak {}d, mask {:#05b}, total {})",
        mission,
        points,
        state.streak_days,
        state.today_mask,
        state.total_points
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: u64 = 20_000; // arbitrary UTC day number

    fn fresh() -> StreakState {
        StreakState::default()
    }

    #[test]
    fn first_ever_mission_starts_streak() {
        let mut s = fresh();
        let pts = apply_mission(&mut s, DAY, 0).unwrap();
        assert_eq!(pts, 15);
        assert_eq!(s.streak_days, 1);
        assert_eq!(s.today_mask, 0b001);
        assert_eq!(s.last_day, DAY);
        assert_eq!(s.total_points, 15);
    }

    #[test]
    fn points_per_mission() {
        let mut s = fresh();
        assert_eq!(apply_mission(&mut s, DAY, 0).unwrap(), 15); // check-in
        assert_eq!(apply_mission(&mut s, DAY, 1).unwrap(), 25); // GM
        assert_eq!(apply_mission(&mut s, DAY, 2).unwrap(), 25); // GN
        assert_eq!(s.total_points, 65);
        assert_eq!(s.today_mask, 0b111);
        assert_eq!(s.streak_days, 1);
    }

    #[test]
    fn same_day_duplicate_rejected() {
        let mut s = fresh();
        apply_mission(&mut s, DAY, 1).unwrap();
        let err = apply_mission(&mut s, DAY, 1).unwrap_err();
        assert_eq!(err, ProgramError::Custom(error::DUPLICATE_MISSION));
        // State untouched by the rejected mission.
        assert_eq!(s.total_points, 25);
        assert_eq!(s.today_mask, 0b010);
        assert_eq!(s.streak_days, 1);
    }

    #[test]
    fn same_day_other_missions_still_allowed() {
        let mut s = fresh();
        apply_mission(&mut s, DAY, 0).unwrap();
        apply_mission(&mut s, DAY, 2).unwrap();
        assert_eq!(s.today_mask, 0b101);
        assert_eq!(s.streak_days, 1);
    }

    #[test]
    fn next_day_increments_streak_and_resets_mask() {
        let mut s = fresh();
        apply_mission(&mut s, DAY, 0).unwrap();
        apply_mission(&mut s, DAY, 1).unwrap();
        apply_mission(&mut s, DAY + 1, 0).unwrap();
        assert_eq!(s.streak_days, 2);
        assert_eq!(s.today_mask, 0b001);
        assert_eq!(s.last_day, DAY + 1);
        assert_eq!(s.total_points, 15 + 25 + 15);
        // Same mission again next day is fine (mask was reset).
        apply_mission(&mut s, DAY + 2, 0).unwrap();
        assert_eq!(s.streak_days, 3);
    }

    #[test]
    fn gap_resets_streak_but_keeps_points() {
        let mut s = fresh();
        apply_mission(&mut s, DAY, 0).unwrap();
        apply_mission(&mut s, DAY + 1, 0).unwrap();
        assert_eq!(s.streak_days, 2);
        // Skip a day.
        apply_mission(&mut s, DAY + 3, 1).unwrap();
        assert_eq!(s.streak_days, 1);
        assert_eq!(s.today_mask, 0b010);
        assert_eq!(s.last_day, DAY + 3);
        assert_eq!(s.total_points, 15 + 15 + 25);
    }

    #[test]
    fn clock_backwards_rejected() {
        let mut s = fresh();
        apply_mission(&mut s, DAY, 0).unwrap();
        let err = apply_mission(&mut s, DAY - 1, 1).unwrap_err();
        assert_eq!(err, ProgramError::Custom(error::CLOCK_BACKWARDS));
        assert_eq!(s.total_points, 15);
    }
}
