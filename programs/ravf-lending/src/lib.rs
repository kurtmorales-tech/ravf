use anchor_lang::prelude::*;

declare_id!("Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD");

const MARKET_SEED: &[u8] = b"market";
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
}

#[cfg(test)]
mod tests {
    use super::*;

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
