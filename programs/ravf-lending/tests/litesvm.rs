//! LiteSVM tests against the compiled `ravf_lending` program (devnet program ID).
//!
//! These run the real on-chain instructions (fund / repay) against the SBF
//! binary, not mocks: build the program first with `cargo build-sbf`, then
//! run `cargo test --test litesvm` from `programs/ravf-lending`.
//!
//! Devnet only. Test wallets are LiteSVM-funded; no real SOL moves.
//! Covers audit finding F3 (issue #13): fund, partial repay, full repay,
//! overpay fails, zero-principal fails, non-lender fails, paused-market
//! fails, repay-after-full fails.

use anchor_lang::InstructionData;
use litesvm::LiteSVM;
use ravf_lending::instruction as anchor_ix;
use ravf_lending::{LoanTerms, RiskLimits};
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
use solana_pubkey::Pubkey;
use solana_signer::Signer;
use solana_system_interface::program as system_program;
use solana_transaction::Transaction;
use std::str::FromStr;

const PROGRAM_ID_STR: &str = "Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD";
const LAMPORT: u64 = 1_000_000_000;
const SO_PATH: &str = "../../target/sbpf-solana-solana/release/ravf_lending.so";
const DUE_AT: i64 = 2_000_000_000;

fn program_id() -> Pubkey {
    Pubkey::from_str(PROGRAM_ID_STR).unwrap()
}

fn market_pda(authority: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[b"market", authority.as_ref()], &program_id()).0
}

fn loan_pda(market: &Pubkey, borrower: &Pubkey, loan_id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[
            b"loan",
            market.as_ref(),
            borrower.as_ref(),
            &loan_id.to_le_bytes(),
        ],
        &program_id(),
    )
    .0
}

fn limits() -> RiskLimits {
    RiskLimits {
        max_loan_to_value_bps: 7_000,
        liquidation_threshold_bps: 8_500,
    }
}

/// Loan account layout: discriminator(8) + market(32) + lender(32) +
/// borrower(32) + loan_id(8) + terms principal(8) + total_due(8) +
/// due_at(8) + remaining(8) + funded_at(8) + bump(1).
fn loan_remaining(svm: &LiteSVM, loan: &Pubkey) -> u64 {
    let data = svm.get_account(loan).expect("loan account missing").data;
    assert!(data.len() >= 144, "loan account too short: {}", data.len());
    u64::from_le_bytes(data[136..144].try_into().unwrap())
}

fn loan_field_pubkey(svm: &LiteSVM, loan: &Pubkey, offset: usize) -> Pubkey {
    let data = svm.get_account(loan).expect("loan account missing").data;
    Pubkey::from(<[u8; 32]>::try_from(&data[offset..offset + 32]).unwrap())
}

/// Boxed-error result: `FailedTransactionMetadata` is large, so returning
/// `litesvm::types::TransactionResult` by value trips clippy's
/// `result_large_err` on every helper.
type TxResult =
    Result<litesvm::types::TransactionMetadata, Box<litesvm::types::FailedTransactionMetadata>>;

fn terms(principal: u64, total_due: u64) -> LoanTerms {
    LoanTerms {
        principal,
        total_due,
        due_at: DUE_AT,
    }
}

fn send(svm: &mut LiteSVM, ix: Instruction, payer: &Pubkey, signers: &[&Keypair]) -> TxResult {
    let tx =
        Transaction::new_signed_with_payer(&[ix], Some(payer), signers, svm.latest_blockhash());
    svm.send_transaction(tx).map_err(Box::new)
}

fn setup() -> (LiteSVM, Keypair, Keypair, Pubkey) {
    let mut svm = LiteSVM::new();
    svm.add_program_from_file(program_id(), SO_PATH)
        .expect("load compiled ravf_lending.so (run cargo build-sbf first)");
    let authority = Keypair::new();
    let borrower = Keypair::new();
    svm.airdrop(&authority.pubkey(), 10 * LAMPORT).unwrap();
    svm.airdrop(&borrower.pubkey(), 10 * LAMPORT).unwrap();
    let market = market_pda(&authority.pubkey());
    (svm, authority, borrower, market)
}

fn init_market(svm: &mut LiteSVM, authority: &Keypair, market: &Pubkey) -> TxResult {
    let ix = Instruction {
        program_id: program_id(),
        accounts: vec![
            AccountMeta::new(authority.pubkey(), true),
            AccountMeta::new(*market, false),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: anchor_ix::InitializeMarket { limits: limits() }.data(),
    };
    let payer = authority.pubkey();
    send(svm, ix, &payer, &[authority])
}

fn configure_market(
    svm: &mut LiteSVM,
    authority: &Keypair,
    market: &Pubkey,
    paused: bool,
) -> TxResult {
    let ix = Instruction {
        program_id: program_id(),
        accounts: vec![
            AccountMeta::new_readonly(authority.pubkey(), true),
            AccountMeta::new(*market, false),
        ],
        data: anchor_ix::ConfigureMarket {
            limits: limits(),
            paused,
        }
        .data(),
    };
    let payer = authority.pubkey();
    send(svm, ix, &payer, &[authority])
}

fn fund_loan(
    svm: &mut LiteSVM,
    lender: &Keypair,
    borrower: &Keypair,
    market: &Pubkey,
    loan: &Pubkey,
    loan_id: u64,
    loan_terms: LoanTerms,
) -> TxResult {
    let ix = Instruction {
        program_id: program_id(),
        accounts: vec![
            AccountMeta::new(lender.pubkey(), true),
            AccountMeta::new(borrower.pubkey(), true),
            AccountMeta::new_readonly(*market, false),
            AccountMeta::new(*loan, false),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: anchor_ix::FundLoan {
            loan_id,
            terms: loan_terms,
        }
        .data(),
    };
    let payer = lender.pubkey();
    send(svm, ix, &payer, &[lender, borrower])
}

fn repay_loan(
    svm: &mut LiteSVM,
    borrower: &Keypair,
    lender: &Pubkey,
    loan: &Pubkey,
    amount: u64,
    expected_remaining: u64,
) -> TxResult {
    let ix = Instruction {
        program_id: program_id(),
        accounts: vec![
            AccountMeta::new(borrower.pubkey(), true),
            AccountMeta::new(*lender, false),
            AccountMeta::new(*loan, false),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: anchor_ix::RepayLoan {
            amount,
            expected_remaining,
        }
        .data(),
    };
    let payer = borrower.pubkey();
    send(svm, ix, &payer, &[borrower])
}

/// Open market ready to fund: initialize (starts paused) then unpause.
fn open_market(svm: &mut LiteSVM, authority: &Keypair, market: &Pubkey) {
    init_market(svm, authority, market)
        .unwrap_or_else(|e| panic!("initialize_market failed: {e:?}"));
    configure_market(svm, authority, market, false)
        .unwrap_or_else(|e| panic!("configure_market unpause failed: {e:?}"));
}

#[test]
fn fund_partial_repay_full_repay() {
    let (mut svm, authority, borrower, market) = setup();
    open_market(&mut svm, &authority, &market);

    let loan = loan_pda(&market, &borrower.pubkey(), 1);
    let principal = LAMPORT;
    let total_due = 1_050_000_000;

    let lender_before = svm.get_balance(&authority.pubkey()).unwrap();
    let borrower_before = svm.get_balance(&borrower.pubkey()).unwrap();
    fund_loan(
        &mut svm,
        &authority,
        &borrower,
        &market,
        &loan,
        1,
        terms(principal, total_due),
    )
    .unwrap_or_else(|e| panic!("fund_loan failed: {e:?}"));

    // Borrower receives exactly the principal; lender paid principal + rent + fees.
    assert_eq!(
        svm.get_balance(&borrower.pubkey()).unwrap(),
        borrower_before + principal
    );
    assert!(svm.get_balance(&authority.pubkey()).unwrap() < lender_before - principal);
    assert_eq!(loan_remaining(&svm, &loan), total_due);
    // Layout: market at 8..40, lender at 40..72, borrower at 72..104.
    assert_eq!(loan_field_pubkey(&svm, &loan, 72), borrower.pubkey());
    assert_eq!(loan_field_pubkey(&svm, &loan, 8), market);

    // Partial repayment: remaining drops by the exact amount paid.
    let lender_before = svm.get_balance(&authority.pubkey()).unwrap();
    repay_loan(
        &mut svm,
        &borrower,
        &authority.pubkey(),
        &loan,
        250_000_000,
        total_due,
    )
    .unwrap_or_else(|e| panic!("partial repay failed: {e:?}"));
    assert_eq!(loan_remaining(&svm, &loan), 800_000_000);
    assert_eq!(
        svm.get_balance(&authority.pubkey()).unwrap(),
        lender_before + 250_000_000
    );

    // Full repayment: remaining reaches 0.
    repay_loan(
        &mut svm,
        &borrower,
        &authority.pubkey(),
        &loan,
        800_000_000,
        800_000_000,
    )
    .unwrap_or_else(|e| panic!("full repay failed: {e:?}"));
    assert_eq!(loan_remaining(&svm, &loan), 0);
}

#[test]
fn overpay_and_stale_balance_fail_without_moving_sol() {
    let (mut svm, authority, borrower, market) = setup();
    open_market(&mut svm, &authority, &market);
    let loan = loan_pda(&market, &borrower.pubkey(), 1);
    fund_loan(
        &mut svm,
        &authority,
        &borrower,
        &market,
        &loan,
        1,
        terms(LAMPORT, LAMPORT),
    )
    .unwrap();

    let borrower_before = svm.get_balance(&borrower.pubkey()).unwrap();
    // Repay more than the remaining balance.
    assert!(
        repay_loan(
            &mut svm,
            &borrower,
            &authority.pubkey(),
            &loan,
            LAMPORT + 1,
            LAMPORT
        )
        .is_err()
    );
    // Stale expected remaining.
    assert!(
        repay_loan(
            &mut svm,
            &borrower,
            &authority.pubkey(),
            &loan,
            1,
            LAMPORT - 1
        )
        .is_err()
    );
    // Zero-amount payment.
    assert!(repay_loan(&mut svm, &borrower, &authority.pubkey(), &loan, 0, LAMPORT).is_err());
    assert_eq!(loan_remaining(&svm, &loan), LAMPORT);
    // No SOL moved to the lender, but the borrower paid the 5,000-lamport
    // fee on each of the 3 failed transactions as tx payer.
    assert_eq!(
        svm.get_balance(&borrower.pubkey()).unwrap(),
        borrower_before - 3 * 5_000
    );
}

#[test]
fn zero_principal_fund_fails() {
    let (mut svm, authority, borrower, market) = setup();
    open_market(&mut svm, &authority, &market);
    let loan = loan_pda(&market, &borrower.pubkey(), 1);
    assert!(
        fund_loan(
            &mut svm,
            &authority,
            &borrower,
            &market,
            &loan,
            1,
            terms(0, 0)
        )
        .is_err()
    );
    assert!(svm.get_account(&loan).is_none());
}

#[test]
fn non_lender_cannot_fund() {
    let (mut svm, authority, borrower, market) = setup();
    open_market(&mut svm, &authority, &market);

    // A different keypair tries to fund against the authority's market.
    let stranger = Keypair::new();
    svm.airdrop(&stranger.pubkey(), 10 * LAMPORT).unwrap();
    let loan = loan_pda(&market, &borrower.pubkey(), 1);
    assert!(
        fund_loan(
            &mut svm,
            &stranger,
            &borrower,
            &market,
            &loan,
            1,
            terms(LAMPORT, LAMPORT)
        )
        .is_err()
    );
    assert!(svm.get_account(&loan).is_none());
}

#[test]
fn repay_fully_repaid_loan_fails() {
    let (mut svm, authority, borrower, market) = setup();
    open_market(&mut svm, &authority, &market);
    let loan = loan_pda(&market, &borrower.pubkey(), 1);
    fund_loan(
        &mut svm,
        &authority,
        &borrower,
        &market,
        &loan,
        1,
        terms(LAMPORT, LAMPORT),
    )
    .unwrap();
    repay_loan(
        &mut svm,
        &borrower,
        &authority.pubkey(),
        &loan,
        LAMPORT,
        LAMPORT,
    )
    .unwrap();
    assert_eq!(loan_remaining(&svm, &loan), 0);
    assert!(repay_loan(&mut svm, &borrower, &authority.pubkey(), &loan, 1, 0).is_err());
    assert_eq!(loan_remaining(&svm, &loan), 0);
}

#[test]
fn paused_market_rejects_funding() {
    let (mut svm, authority, borrower, market) = setup();
    // initialize_market starts paused; do NOT unpause.
    init_market(&mut svm, &authority, &market).unwrap();
    let loan = loan_pda(&market, &borrower.pubkey(), 1);
    assert!(
        fund_loan(
            &mut svm,
            &authority,
            &borrower,
            &market,
            &loan,
            1,
            terms(LAMPORT, LAMPORT)
        )
        .is_err()
    );
    assert!(svm.get_account(&loan).is_none());
}
