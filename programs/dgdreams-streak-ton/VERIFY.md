# Verifying the DGDreams TON streak contract

Code hash (identical for every user's deployed streak contract):
`a4565ae476d3b49dc851bf3fe0eee7da92387f56b5bfa66c043f8443f83ac5ea`

Compiler: Tolk 1.5.0 (both `@ton/tolk-js` 1.5.0 and Acton 1.2.1 produce this exact hash).

## 1. Install Acton (Linux / macOS / WSL — native Windows is unsupported)
```bash
curl -LsSf https://github.com/ton-blockchain/acton/releases/latest/download/acton-installer.sh | sh
acton --version   # 1.2.1
```

## 2. Enter this directory and build (optional sanity check — must print the same hash)
```bash
cd programs/dgdreams-streak-ton
acton build
cat build/DGDreamsStreak.json   # "hash": "A4565AE4..."
```

## 3. Create a testnet wallet and fund it with free testnet GRAM
```bash
acton wallet new --name verifier --version v5r1 --local --airdrop
acton wallet list --balance
```
The verifier ticket costs **5 testnet GRAM** (free). The faucet allows 2 requests/hour;
if the balance is still 0, run `acton wallet airdrop verifier --net testnet` later, or use
the Telegram bot `@testgiver_ton_bot` (2 GRAM/hour).

## 4. Verify on verifier.ton.org (TON Core official registry)
```bash
acton verify DGDreamsStreak --wallet verifier --compiler-version 1.5.0
```
On success Acton prints a link like `https://verifier.ton.org/a4565ae4...`.

## 5. Check the verification status
```bash
curl 'https://verifier.ton.org/api/v1/verification/status?code_hash=a4565ae476d3b49dc851bf3fe0eee7da92387f56b5bfa66c043f8443f83ac5ea'
```
`{"verified":true}` means the source is published for this code hash — covering **all**
user contracts deployed by the site, since they all share this code.

Note: `wallets.toml` and `build/` are local artifacts; keep the mnemonic private.
