use anchor_lang::{prelude::*, system_program};

declare_id!("Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD");

const MARKET_SEED: &[u8] = b"market";
const LOAN_SEED: &[u8] = b"loan";
const BASIS_POINTS: u16 = 10_000;

#[program]
pub mod ravf_lending {
    use super::*;

    pub fn initialize_market(ctx: Context<InitializeMarket>, limits: RiskLimits) -> Result<()> {
        limits.validate()?;
        ctx.accounts.market.set_inner(Market {
            authority: ctx.accounts.authority.key(),
            limits,
            bump: ctx.bumps.market,
            paused: true,
        });
        Ok(())
    }

    pub fn configure_market(
        ctx: Context<ConfigureMarket>,
        limits: RiskLimits,
        paused: bool,
    ) -> Result<()> {
        limits.validate()?;
        ctx.accounts.market.limits = limits;
        ctx.accounts.market.paused = paused;
        Ok(())
    }

    pub fn fund_loan(ctx: Context<FundLoan>, loan_id: u64, terms: LoanTerms) -> Result<()> {
        require!(!ctx.accounts.market.paused, MarketError::MarketPaused);
        require_keys_neq!(
            ctx.accounts.lender.key(),
            ctx.accounts.borrower.key(),
            MarketError::SelfLoan
        );
        let funded_at = Clock::get()?.unix_timestamp;
        terms.validate(funded_at)?;

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.key(),
                system_program::Transfer {
                    from: ctx.accounts.lender.to_account_info(),
                    to: ctx.accounts.borrower.to_account_info(),
                },
            ),
            terms.principal,
        )?;

        ctx.accounts.loan.set_inner(Loan {
            market: ctx.accounts.market.key(),
            lender: ctx.accounts.lender.key(),
            borrower: ctx.accounts.borrower.key(),
            loan_id,
            terms,
            remaining: terms.total_due,
            funded_at,
            bump: ctx.bumps.loan,
        });
        Ok(())
    }

    pub fn repay_loan(ctx: Context<RepayLoan>, amount: u64, expected_remaining: u64) -> Result<()> {
        let remaining = ctx
            .accounts
            .loan
            .balance_after_payment(amount, expected_remaining)?;
        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.key(),
                system_program::Transfer {
                    from: ctx.accounts.borrower.to_account_info(),
                    to: ctx.accounts.lender.to_account_info(),
                },
            ),
            amount,
        )?;
        ctx.accounts.loan.remaining = remaining;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializeMarket<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = Market::DISCRIMINATOR.len() + Market::INIT_SPACE,
        seeds = [MARKET_SEED, authority.key().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ConfigureMarket<'info> {
    pub authority: Signer<'info>,
    #[account(
        mut,
        seeds = [MARKET_SEED, authority.key().as_ref()],
        bump = market.bump,
        has_one = authority
    )]
    pub market: Account<'info, Market>,
}

#[derive(Accounts)]
#[instruction(loan_id: u64)]
pub struct FundLoan<'info> {
    #[account(mut, owner = system_program::ID)]
    pub lender: Signer<'info>,
    #[account(mut, owner = system_program::ID)]
    pub borrower: Signer<'info>,
    #[account(
        seeds = [MARKET_SEED, lender.key().as_ref()],
        bump = market.bump,
        constraint = market.authority == lender.key() @ MarketError::UnauthorizedLender
    )]
    pub market: Account<'info, Market>,
    #[account(
        init,
        payer = lender,
        space = Loan::DISCRIMINATOR.len() + Loan::INIT_SPACE,
        seeds = [LOAN_SEED, market.key().as_ref(), borrower.key().as_ref(), &loan_id.to_le_bytes()],
        bump
    )]
    pub loan: Account<'info, Loan>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RepayLoan<'info> {
    #[account(mut, owner = system_program::ID)]
    pub borrower: Signer<'info>,
    #[account(mut)]
    pub lender: SystemAccount<'info>,
    #[account(
        mut,
        has_one = borrower,
        has_one = lender,
        seeds = [LOAN_SEED, loan.market.as_ref(), borrower.key().as_ref(), &loan.loan_id.to_le_bytes()],
        bump = loan.bump
    )]
    pub loan: Account<'info, Loan>,
    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace)]
pub struct Loan {
    pub market: Pubkey,
    pub lender: Pubkey,
    pub borrower: Pubkey,
    pub loan_id: u64,
    pub terms: LoanTerms,
    pub remaining: u64,
    pub funded_at: i64,
    pub bump: u8,
}

impl Loan {
    fn balance_after_payment(&self, amount: u64, expected_remaining: u64) -> Result<u64> {
        require_eq!(
            self.remaining,
            expected_remaining,
            MarketError::StaleLoanBalance
        );
        require!(amount > 0, MarketError::InvalidPayment);
        self.remaining
            .checked_sub(amount)
            .ok_or_else(|| error!(MarketError::InvalidPayment))
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace)]
pub struct LoanTerms {
    pub principal: u64,
    pub total_due: u64,
    pub due_at: i64,
}

impl LoanTerms {
    fn validate(self, now: i64) -> Result<()> {
        require!(
            self.principal > 0 && self.total_due >= self.principal && self.due_at > now,
            MarketError::InvalidLoanTerms
        );
        Ok(())
    }
}

#[account]
#[derive(InitSpace)]
pub struct Market {
    pub authority: Pubkey,
    pub limits: RiskLimits,
    pub bump: u8,
    pub paused: bool,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace)]
pub struct RiskLimits {
    pub max_loan_to_value_bps: u16,
    pub liquidation_threshold_bps: u16,
}

impl RiskLimits {
    fn validate(self) -> Result<()> {
        require!(
            self.max_loan_to_value_bps > 0
                && self.max_loan_to_value_bps < self.liquidation_threshold_bps
                && self.liquidation_threshold_bps < BASIS_POINTS,
            MarketError::InvalidRiskLimits
        );
        Ok(())
    }
}

#[error_code]
pub enum MarketError {
    #[msg(
        "Risk limits must satisfy 0 < maximum LTV < liquidation threshold < 10,000 basis points."
    )]
    InvalidRiskLimits,
    #[msg("This market is paused for new loans.")]
    MarketPaused,
    #[msg("Only the market authority can fund loans in this market.")]
    UnauthorizedLender,
    #[msg("Lender and borrower must be different accounts.")]
    SelfLoan,
    #[msg(
        "Loan terms require a positive principal, a total due at least equal to principal, and a future due date."
    )]
    InvalidLoanTerms,
    #[msg("The loan balance changed. Fetch the current balance before submitting a payment.")]
    StaleLoanBalance,
    #[msg("Payment must be positive and no greater than the remaining loan balance.")]
    InvalidPayment,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loan_terms_require_positive_principal_and_future_maturity() {
        let terms = LoanTerms {
            principal: 100,
            total_due: 105,
            due_at: 200,
        };
        assert!(terms.validate(100).is_ok());
        assert!(terms.validate(200).is_err());
        assert!(
            LoanTerms {
                principal: 0,
                ..terms
            }
            .validate(100)
            .is_err()
        );
        assert!(
            LoanTerms {
                total_due: 99,
                ..terms
            }
            .validate(100)
            .is_err()
        );
    }

    #[test]
    fn repayment_checks_balance_and_rejects_stale_amounts() {
        let loan = Loan {
            market: Pubkey::default(),
            lender: Pubkey::default(),
            borrower: Pubkey::default(),
            loan_id: 1,
            terms: LoanTerms {
                principal: 100,
                total_due: 105,
                due_at: 200,
            },
            remaining: 105,
            funded_at: 100,
            bump: 0,
        };
        assert_eq!(loan.balance_after_payment(15, 105).unwrap(), 90);
        assert_eq!(loan.balance_after_payment(105, 105).unwrap(), 0);
        assert!(loan.balance_after_payment(0, 105).is_err());
        assert!(loan.balance_after_payment(106, 105).is_err());
        assert!(loan.balance_after_payment(15, 104).is_err());
    }

    #[test]
    fn checks_risk_limit_boundaries() {
        for (max, threshold, valid) in [
            (7_000, 8_500, true),
            (1, 9_999, true),
            (0, 8_500, false),
            (8_500, 8_500, false),
            (8_501, 8_500, false),
            (7_000, 10_000, false),
            (7_000, u16::MAX, false),
        ] {
            assert_eq!(
                RiskLimits {
                    max_loan_to_value_bps: max,
                    liquidation_threshold_bps: threshold,
                }
                .validate()
                .is_ok(),
                valid,
                "{max}, {threshold}"
            );
        }
    }
}
