# Torto membership operating cost

Planning estimate in USD per active subscriber per month. Actual token usage, traffic mix and store revenue will determine the invoice.

| Tier and usage | Voice minutes | Text model calls | Estimated direct cost |
| --- | ---: | ---: | ---: |
| Plus, typical scenario | 30 | 100 | $1.42 |
| Pro, typical scenario | 75 | 300 | $3.62 |
| Plus, 30 days at the full text and live allowances | 65 | 3,000 | $13.63 |
| Pro, full voice allowance and heavy text usage | 150 | 1,500 | $10.61 |

The typical scenarios are assumptions. The calculation uses $0.032 per connected voice minute, $0.003825 per generated text reply, and $0.075 of shared infrastructure per subscriber. Voice includes a $0.030 Gemini budget and a $0.002 relay budget per minute. Budget about $0.02–$0.05 per minute for the model before relay hosting. Prompt size, turns, context replay and output length affect the actual rate. The live service currently uses Gemini 3.8 Live. At the published global Gemini 3.5 Flash-Lite rates, 5,000 input and 250 output tokens cost $0.003825 per generated text reply. Voice and text forecasts should be replaced with measured consumption after staged testing. [Google Cloud pricing](https://cloud.google.com/model-garden/pricing)

Shared infrastructure assumes 1,000 active accounts across one Supabase Pro project. The $25/month Supabase bill contributes $0.025 per account within the included quotas. The other $0.05 is a planning allowance for training-plan calls, hosting, storage, maps, and telemetry. Scale that allowance with real usage and vendor invoices. [Supabase pricing](https://supabase.com/pricing)

Store commissions, taxes, and support are outside the direct-cost estimate. RevenueCat adds 1% of tracked revenue at its $2,500 threshold under its current Pro pricing. Pro has no fixed text-cost ceiling. Full Plus text use can exceed its $4.99 list price even before fees. [RevenueCat pricing](https://www.revenuecat.com/pricing)
