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
//! system program]`. Missions can be sent individually or as three
//! instructions in one transaction (Run all 3).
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
//!
//! Implementation note: the entrypoint, account parsing and CPI are
//! hand-rolled against the raw SBF ABI (no solana-program, no allocator)
//! because mainnet deploy rent scales with .so size. The external
//! interface above is byte-identical to the original solana-program
//! version; only the plumbing changed.

#![cfg_attr(target_os = "solana", no_std)]

use solana_program_error::ProgramError;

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

// ---------------------------------------------------------------------------
// Raw SBF ABI plumbing (entrypoint parsing, syscalls, CPI)
// ---------------------------------------------------------------------------

/// System program ID is 32 zero bytes.
const SYSTEM_PROGRAM_ID: [u8; 32] = [0; 32];
/// Runtime input buffer: realloc headroom after each account's data.
const MAX_PERMITTED_DATA_INCREASE: usize = 10_240;
/// Marker byte for a non-duplicate account in the input buffer.
const NON_DUP_MARKER: u8 = 0xFF;
/// Rent: account storage overhead added to data length.
const ACCOUNT_STORAGE_OVERHEAD: u64 = 128;
/// Rent exemption threshold 1.0f64 LE (SIMD-0194).
const THRESHOLD_ONE: [u8; 8] = [0, 0, 0, 0, 0, 0, 240, 63];

#[cfg(target_os = "solana")]
use solana_define_syscall::definitions::{
    sol_get_clock_sysvar, sol_get_rent_sysvar, sol_invoke_signed_c, sol_panic_,
    sol_try_find_program_address,
};

// Host stubs so unit tests link; never called off-chain.
#[cfg(not(target_os = "solana"))]
unsafe fn sol_try_find_program_address(
    _seeds: *const u8,
    _len: u64,
    _pid: *const u8,
    _addr: *const u8,
    _bump: *const u8,
) -> u64 {
    1
}
#[cfg(not(target_os = "solana"))]
unsafe fn sol_invoke_signed_c(
    _ix: *const u8,
    _infos: *const u8,
    _infos_len: u64,
    _seeds: *const u8,
    _seeds_len: u64,
) -> u64 {
    1
}
#[cfg(not(target_os = "solana"))]
unsafe fn sol_get_clock_sysvar(_addr: *mut u8) -> u64 {
    1
}
#[cfg(not(target_os = "solana"))]
unsafe fn sol_get_rent_sysvar(_addr: *mut u8) -> u64 {
    1
}

#[cfg(target_os = "solana")]
#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! {
    // No formatting/logging machinery; abort the instruction via the
    // sol_panic_ syscall. NOTE: unreachable_unchecked() here compiles to
    // a `call -1` self-call trap, which the SBF verifier rejects
    // ("Invalid function") — the trap must be a real syscall.
    unsafe { sol_panic_(b"panic".as_ptr(), 5, 0, 0) }
}

/// panic="abort" lowers to a call to `abort`; provide it.
#[cfg(target_os = "solana")]
#[no_mangle]
pub extern "C" fn abort() -> ! {
    unsafe { sol_panic_(b"abort".as_ptr(), 5, 0, 0) }
}

// Byte-loop memory intrinsics the compiler may emit calls to. Volatile
// accesses stop LLVM from optimizing the loop back into a memcpy call.
#[cfg(target_os = "solana")]
#[no_mangle]
pub unsafe extern "C" fn memcpy(dst: *mut u8, src: *const u8, n: usize) -> *mut u8 {
    let mut i = 0;
    while i < n {
        core::ptr::write_volatile(dst.add(i), core::ptr::read_volatile(src.add(i)));
        i += 1;
    }
    dst
}
#[cfg(target_os = "solana")]
#[no_mangle]
pub unsafe extern "C" fn memmove(dst: *mut u8, src: *const u8, n: usize) -> *mut u8 {
    if (dst as usize) < (src as usize) {
        memcpy(dst, src, n)
    } else {
        let mut i = n;
        while i > 0 {
            i -= 1;
            core::ptr::write_volatile(dst.add(i), core::ptr::read_volatile(src.add(i)));
        }
        dst
    }
}
#[cfg(target_os = "solana")]
#[no_mangle]
pub unsafe extern "C" fn memset(dst: *mut u8, c: i32, n: usize) -> *mut u8 {
    let mut i = 0;
    while i < n {
        core::ptr::write_volatile(dst.add(i), c as u8);
        i += 1;
    }
    dst
}
#[cfg(target_os = "solana")]
#[no_mangle]
pub unsafe extern "C" fn memcmp(a: *const u8, b: *const u8, n: usize) -> i32 {
    let mut i = 0;
    while i < n {
        let x = core::ptr::read_volatile(a.add(i));
        let y = core::ptr::read_volatile(b.add(i));
        if x != y {
            return x as i32 - y as i32;
        }
        i += 1;
    }
    0
}

/// One account parsed out of the runtime input buffer. All pointers
/// reference the input buffer directly (no copying, no allocation).
#[derive(Clone, Copy)]
struct RawAccount {
    is_signer: bool,
    is_writable: bool,
    executable: bool,
    key: *const u8,   // 32 bytes
    owner: *const u8, // 32 bytes
    lamports: *mut u64,
    data: *mut u8,
    data_len: usize,
    rent_epoch: u64,
}

impl RawAccount {
    const EMPTY: Self = Self {
        is_signer: false,
        is_writable: false,
        executable: false,
        key: core::ptr::null(),
        owner: core::ptr::null(),
        lamports: core::ptr::null_mut(),
        data: core::ptr::null_mut(),
        data_len: 0,
        rent_epoch: 0,
    };

    unsafe fn lamports(&self) -> u64 {
        *self.lamports
    }
    unsafe fn key_bytes(&self) -> &[u8; 32] {
        &*(self.key as *const [u8; 32])
    }
    unsafe fn owner_bytes(&self) -> &[u8; 32] {
        &*(self.owner as *const [u8; 32])
    }
}

struct ParsedInput {
    accounts: [RawAccount; 3],
    num_accounts: usize,
    instruction_data: *const u8,
    instruction_data_len: usize,
    program_id: *const u8, // 32 bytes
}

/// Parse the runtime input buffer exactly as the runtime serializes it
/// (mirrors solana-program-entrypoint's deserialize). Stores the first
/// three accounts; any extras are skipped over. Duplicate accounts
/// (dup marker != 0xFF) clone the referenced earlier account.
unsafe fn parse_input(input: *mut u8) -> ParsedInput {
    let mut offset: usize = 0;
    let num_accounts = *(input.add(offset) as *const u64) as usize;
    offset += 8;

    let mut accounts = [RawAccount::EMPTY; 3];
    for i in 0..num_accounts {
        let dup_info = *input.add(offset);
        offset += 1;
        if dup_info != NON_DUP_MARKER {
            offset += 7; // padding
            if i < 3 && (dup_info as usize) < 3 {
                accounts[i] = accounts[dup_info as usize];
            }
            continue;
        }
        let is_signer = *input.add(offset) != 0;
        offset += 1;
        let is_writable = *input.add(offset) != 0;
        offset += 1;
        let executable = *input.add(offset) != 0;
        offset += 1;
        offset += 4; // original-data-len slot / padding
        let key = input.add(offset) as *const u8;
        offset += 32;
        let owner = input.add(offset) as *const u8;
        offset += 32;
        let lamports = input.add(offset) as *mut u64;
        offset += 8;
        let data_len = *(input.add(offset) as *const u64) as usize;
        offset += 8;
        let data = input.add(offset);
        let rent_epoch = *(input.add(offset + data_len + MAX_PERMITTED_DATA_INCREASE) as *const u64);
        offset += data_len + MAX_PERMITTED_DATA_INCREASE + 8;
        offset += (offset as *const u8).align_offset(8);
        if i < 3 {
            accounts[i] = RawAccount {
                is_signer,
                is_writable,
                executable,
                key,
                owner,
                lamports,
                data,
                data_len,
                rent_epoch,
            };
        }
    }

    let instruction_data_len = *(input.add(offset) as *const u64) as usize;
    offset += 8;
    let instruction_data = input.add(offset) as *const u8;
    offset += instruction_data_len;
    let program_id = input.add(offset) as *const u8;

    ParsedInput {
        accounts,
        num_accounts,
        instruction_data,
        instruction_data_len,
        program_id,
    }
}

// C ABI structs for sol_invoke_signed_c (solana_sdk.h layout).
#[repr(C)]
struct SolAccountMeta {
    pubkey: *const u8,
    is_writable: bool,
    is_signer: bool,
}
#[repr(C)]
struct SolAccountInfo {
    key: *const u8,
    lamports: *mut u64,
    data_len: u64,
    data: *mut u8,
    owner: *const u8,
    rent_epoch: u64,
    is_signer: bool,
    is_writable: bool,
    executable: bool,
}
#[repr(C)]
struct SolInstruction {
    program_id: *const u8,
    accounts: *const SolAccountMeta,
    account_len: u64,
    data: *const u8,
    data_len: u64,
}
#[repr(C)]
struct SolSignerSeed {
    addr: *const u8,
    len: u64,
}
#[repr(C)]
struct SolSignerSeeds {
    addr: *const SolSignerSeed,
    len: u64,
}

impl From<&RawAccount> for SolAccountInfo {
    fn from(a: &RawAccount) -> Self {
        Self {
            key: a.key,
            lamports: a.lamports,
            data_len: a.data_len as u64,
            data: a.data,
            owner: a.owner,
            rent_epoch: a.rent_epoch,
            is_signer: a.is_signer,
            is_writable: a.is_writable,
            executable: a.executable,
        }
    }
}

/// CPI into the system program. `metas`/`infos` are parallel arrays built
/// by the caller on the stack; `signer_seeds` is empty for a plain invoke.
unsafe fn invoke_system(
    data: &[u8],
    metas: &[SolAccountMeta],
    infos: &[SolAccountInfo],
    signer_seeds: &[SolSignerSeed],
) -> Result<(), ProgramError> {
    let instruction = SolInstruction {
        program_id: SYSTEM_PROGRAM_ID.as_ptr(),
        accounts: metas.as_ptr(),
        account_len: metas.len() as u64,
        data: data.as_ptr(),
        data_len: data.len() as u64,
    };
    let seeds = SolSignerSeeds {
        addr: signer_seeds.as_ptr(),
        len: signer_seeds.len() as u64,
    };
    let (seeds_addr, seeds_len) = if signer_seeds.is_empty() {
        (core::ptr::null(), 0)
    } else {
        (&seeds as *const SolSignerSeeds as *const u8, 1)
    };
    let result = sol_invoke_signed_c(
        &instruction as *const SolInstruction as *const u8,
        infos.as_ptr() as *const u8,
        infos.len() as u64,
        seeds_addr,
        seeds_len,
    );
    if result == 0 {
        Ok(())
    } else {
        Err(result.into())
    }
}

/// Rent-exempt minimum for `data_len`, from the rent sysvar. Mirrors
/// solana-rent's minimum_balance: (128 + len) * lamports_per_byte, times
/// the exemption threshold (1.0 under SIMD-0194, 2.0 before it). An
/// unknown threshold falls back to 2x — overfunding slightly is safe,
/// underfunding would leave the account rent-paying.
unsafe fn rent_minimum_balance(data_len: usize) -> Result<u64, ProgramError> {
    // Rent sysvar: lamports_per_byte u64 | exemption_threshold [u8;8] | burn_percent u8
    let mut buf = [0u8; 24];
    if sol_get_rent_sysvar(buf.as_mut_ptr()) != 0 {
        return Err(ProgramError::UnsupportedSysvar);
    }
    let lamports_per_byte = u64::from_le_bytes(buf[0..8].try_into().unwrap());
    let base = (ACCOUNT_STORAGE_OVERHEAD + data_len as u64) * lamports_per_byte;
    if buf[8..16] == THRESHOLD_ONE {
        Ok(base)
    } else {
        Ok(base * 2)
    }
}

/// Current unix timestamp from the clock sysvar
/// (slot u64 | epoch_start i64 | epoch u64 | leader_schedule_epoch u64 | unix_timestamp i64).
unsafe fn clock_unix_timestamp() -> Result<i64, ProgramError> {
    let mut buf = [0u8; 40];
    if sol_get_clock_sysvar(buf.as_mut_ptr()) != 0 {
        return Err(ProgramError::UnsupportedSysvar);
    }
    Ok(i64::from_le_bytes(buf[32..40].try_into().unwrap()))
}

fn process(input: *mut u8) -> Result<(), ProgramError> {
    let parsed = unsafe { parse_input(input) };
    let program_id: &[u8; 32] = unsafe { &*(parsed.program_id as *const [u8; 32]) };

    // --- instruction data: exactly one discriminator byte, 0..=2 ---
    if parsed.instruction_data_len != 1 {
        return Err(ProgramError::Custom(error::INVALID_DISCRIMINATOR));
    }
    let mission = unsafe { *parsed.instruction_data };
    if mission > 2 {
        return Err(ProgramError::Custom(error::INVALID_DISCRIMINATOR));
    }

    // --- accounts: [user, streak PDA, system program] ---
    if parsed.num_accounts < 3 {
        return Err(ProgramError::NotEnoughAccountKeys);
    }
    let user = &parsed.accounts[0];
    let streak_account = &parsed.accounts[1];
    let system = &parsed.accounts[2];

    if !user.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    if unsafe { system.key_bytes() } != &SYSTEM_PROGRAM_ID {
        return Err(ProgramError::IncorrectProgramId);
    }

    // The streak account must be exactly this user's PDA.
    let user_key: &[u8; 32] = unsafe { user.key_bytes() };
    let seeds = [
        SolSignerSeed {
            addr: STREAK_SEED.as_ptr(),
            len: STREAK_SEED.len() as u64,
        },
        SolSignerSeed {
            addr: user_key.as_ptr(),
            len: 32,
        },
    ];
    let expected_pda = [0u8; 32];
    let mut bump: u8 = 0;
    let result = unsafe {
        sol_try_find_program_address(
            seeds.as_ptr() as *const u8,
            seeds.len() as u64,
            program_id.as_ptr(),
            expected_pda.as_ptr(),
            &mut bump as *mut u8,
        )
    };
    if result != 0 || unsafe { streak_account.key_bytes() } != &expected_pda {
        return Err(ProgramError::InvalidSeeds);
    }

    // --- initialize the PDA on first use ---
    if unsafe { streak_account.owner_bytes() } == &SYSTEM_PROGRAM_ID {
        let rent_lamports = unsafe { rent_minimum_balance(STATE_LEN) }?;
        let bump_seed = [bump];
        let signer_seeds = [
            SolSignerSeed {
                addr: STREAK_SEED.as_ptr(),
                len: STREAK_SEED.len() as u64,
            },
            SolSignerSeed {
                addr: user_key.as_ptr(),
                len: 32,
            },
            SolSignerSeed {
                addr: bump_seed.as_ptr(),
                len: 1,
            },
        ];

        if unsafe { streak_account.lamports() } == 0 {
            // Fresh account: create it, funded by the user.
            // SystemInstruction::CreateAccount = u32 0 | lamports | space | owner
            let mut data = [0u8; 4 + 8 + 8 + 32];
            data[4..12].copy_from_slice(&rent_lamports.to_le_bytes());
            data[12..20].copy_from_slice(&(STATE_LEN as u64).to_le_bytes());
            data[20..52].copy_from_slice(program_id);
            let metas = [
                SolAccountMeta {
                    pubkey: user.key,
                    is_writable: true,
                    is_signer: true,
                },
                SolAccountMeta {
                    pubkey: streak_account.key,
                    is_writable: true,
                    is_signer: true,
                },
            ];
            let infos = [SolAccountInfo::from(user), SolAccountInfo::from(streak_account)];
            unsafe { invoke_system(&data, &metas, &infos, &signer_seeds) }?;
        } else {
            // Someone pre-funded the PDA address: top up to rent-exempt if
            // needed, then allocate + assign instead of create_account
            // (which would fail on a non-empty account).
            let shortfall = rent_lamports.saturating_sub(unsafe { streak_account.lamports() });
            if shortfall > 0 {
                // SystemInstruction::Transfer = u32 2 | lamports
                let mut data = [0u8; 4 + 8];
                data[0..4].copy_from_slice(&2u32.to_le_bytes());
                data[4..12].copy_from_slice(&shortfall.to_le_bytes());
                let metas = [
                    SolAccountMeta {
                        pubkey: user.key,
                        is_writable: true,
                        is_signer: true,
                    },
                    SolAccountMeta {
                        pubkey: streak_account.key,
                        is_writable: true,
                        is_signer: false,
                    },
                ];
                let infos = [SolAccountInfo::from(user), SolAccountInfo::from(streak_account)];
                unsafe { invoke_system(&data, &metas, &infos, &[]) }?;
            }
            // SystemInstruction::Allocate = u32 8 | space
            let mut data = [0u8; 4 + 8];
            data[0..4].copy_from_slice(&8u32.to_le_bytes());
            data[4..12].copy_from_slice(&(STATE_LEN as u64).to_le_bytes());
            let metas = [SolAccountMeta {
                pubkey: streak_account.key,
                is_writable: true,
                is_signer: true,
            }];
            let infos = [SolAccountInfo::from(streak_account)];
            unsafe { invoke_system(&data, &metas, &infos, &signer_seeds) }?;

            // SystemInstruction::Assign = u32 1 | owner
            let mut data = [0u8; 4 + 32];
            data[0..4].copy_from_slice(&1u32.to_le_bytes());
            data[4..36].copy_from_slice(program_id);
            unsafe { invoke_system(&data, &metas, &infos, &signer_seeds) }?;
        }

        // Stamp owner + bump; the rest of the account is zeroed.
        // NOTE: after create/allocate the runtime has updated the account
        // in the input buffer (owner, data_len, zeroed data), so writing
        // through the parsed pointers is correct.
        unsafe {
            core::ptr::copy_nonoverlapping(user_key.as_ptr(), streak_account.data, 32);
            *streak_account.data.add(53) = bump;
        }
    } else if unsafe { streak_account.owner_bytes() } != program_id {
        return Err(ProgramError::IllegalOwner);
    }

    // --- validate + update state ---
    let unix_timestamp = unsafe { clock_unix_timestamp() }?;
    if unix_timestamp < 0 {
        return Err(ProgramError::Custom(error::CLOCK_BACKWARDS));
    }
    let today = (unix_timestamp / SECONDS_PER_DAY) as u64;

    // Re-read data_len from the buffer slot preceding the data region:
    // after an init CPI the runtime syncs the account's new length (and
    // owner/lamports/data) back into the caller's buffer, so this is
    // STATE_LEN for a just-created account and the real length otherwise.
    let data_len = unsafe { *(streak_account.data.sub(8) as *const u64) } as usize;
    if data_len != STATE_LEN {
        return Err(ProgramError::InvalidAccountData);
    }
    let data = unsafe { core::slice::from_raw_parts_mut(streak_account.data, STATE_LEN) };
    if data[0..32] != *user_key {
        return Err(ProgramError::IncorrectAuthority);
    }

    let mut state = read_state(data);
    let _points = apply_mission(&mut state, today, mission)?;
    write_state(data, &state);

    Ok(())
}

/// Program entrypoint (SBF ABI: input buffer in, u64 result out —
/// 0 = success, otherwise the ProgramError encoding).
#[no_mangle]
pub unsafe extern "C" fn entrypoint(input: *mut u8) -> u64 {
    match process(input) {
        Ok(()) => 0,
        Err(e) => e.into(),
    }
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

    /// Serialize a fake runtime input buffer (3 accounts, 1-byte
    /// instruction data) exactly as the runtime does, and check the
    /// hand-rolled parser recovers every field.
    #[test]
    fn parse_input_recovers_accounts_and_data() {
        fn push_account(
            buf: &mut Vec<u8>,
            is_signer: bool,
            is_writable: bool,
            key: [u8; 32],
            owner: [u8; 32],
            lamports: u64,
            data: &[u8],
        ) {
            buf.push(0xFF); // non-dup marker
            buf.push(is_signer as u8);
            buf.push(is_writable as u8);
            buf.push(0); // executable
            buf.extend_from_slice(&[0u8; 4]); // original-data-len slot
            buf.extend_from_slice(&key);
            buf.extend_from_slice(&owner);
            buf.extend_from_slice(&lamports.to_le_bytes());
            buf.extend_from_slice(&(data.len() as u64).to_le_bytes());
            buf.extend_from_slice(data);
            buf.resize(buf.len() + MAX_PERMITTED_DATA_INCREASE, 0);
            buf.extend_from_slice(&7u64.to_le_bytes()); // rent_epoch
            while buf.len() % 8 != 0 {
                buf.push(0);
            }
        }

        let user_key = [1u8; 32];
        let pda_key = [2u8; 32];
        let program_id = [9u8; 32];
        let state = [5u8; STATE_LEN];

        let mut buf: Vec<u8> = Vec::new();
        buf.extend_from_slice(&3u64.to_le_bytes());
        push_account(&mut buf, true, true, user_key, [0u8; 32], 1_000_000, &[]);
        push_account(&mut buf, false, true, pda_key, program_id, 890_880, &state);
        push_account(&mut buf, false, false, [0u8; 32], [0u8; 32], 1, &[]);
        buf.extend_from_slice(&1u64.to_le_bytes());
        buf.push(1); // GM discriminator
        buf.extend_from_slice(&program_id);

        let parsed = unsafe { parse_input(buf.as_mut_ptr()) };
        assert_eq!(parsed.num_accounts, 3);
        assert!(parsed.accounts[0].is_signer);
        assert!(parsed.accounts[0].is_writable);
        assert_eq!(unsafe { parsed.accounts[0].key_bytes() }, &user_key);
        assert_eq!(unsafe { parsed.accounts[0].lamports() }, 1_000_000);
        assert_eq!(unsafe { parsed.accounts[1].key_bytes() }, &pda_key);
        assert_eq!(unsafe { parsed.accounts[1].owner_bytes() }, &program_id);
        assert_eq!(parsed.accounts[1].data_len, STATE_LEN);
        assert_eq!(parsed.accounts[1].rent_epoch, 7);
        let data =
            unsafe { core::slice::from_raw_parts(parsed.accounts[1].data, STATE_LEN) };
        assert_eq!(data, &state);
        assert_eq!(unsafe { parsed.accounts[2].key_bytes() }, &[0u8; 32]);
        assert_eq!(parsed.instruction_data_len, 1);
        assert_eq!(unsafe { *parsed.instruction_data }, 1);
        assert_eq!(
            unsafe { &*(parsed.program_id as *const [u8; 32]) },
            &program_id
        );
    }
}
