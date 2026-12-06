# Hosting and full-allowance economics

These estimates are in USD and assume one subscriber uses every credit at each mode’s maximum duration. Prices and quotas are unchanged. Resource usage comes from early real exports on an isolated test machine, with a buffer for longer or busier jobs. The test machine is independent of the proposed production host.

The estimates cover rendering and media delivery. A separately hosted AI scene planner adds inference compute, model storage and bandwidth. Drafting uses no video credits, so measure actual draft traffic and peak model demand before publishing commercial margins.

The five confirmed Blender runs took about 1.12–1.17 render seconds per output second and used about 1.3–2.1 MB per output minute. The budget uses **1.30 render seconds per output second**, two vCPUs and 1.5 GB of RAM while rendering, **2.5 MB per exported minute**, and ten complete plays or downloads of every export. Storage below represents one month of new outputs. The app retains existing exports until deletion, so retained storage grows across billing periods.

| Plan | Monthly price | Maximum video min | Estimated worker min | Added GB | Playback GB | Illustrative payment fee | Metered render estimate | Illustrative total with shared baseline |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Explore | $2.00 | 5.33 | 6.93 | 0.013 | 0.13 | $0.37 | $0.009 | $0.63 |
| Plus | $7.50 | 15.67 | 20.37 | 0.039 | 0.39 | $0.57 | $0.026 | $0.86 |
| Pro | $8.00 | 26.67 | 34.67 | 0.067 | 0.67 | $0.59 | $0.044 | $0.91 |
| Premium | $20.00 | 77.33 | 100.53 | 0.193 | 1.93 | $1.02 | $0.128 | $1.49 |
| Complete | $50.00 | 223.33 | 290.33 | 0.558 | 5.58 | $2.10 | $0.370 | $3.00 |

The last column is a metered sensitivity model, with $0.24 per subscriber as an illustrative fixed overhead allocation ($24/month at 100 subscribers), compute at Railway’s published on-demand service rates ($0.00000772/vCPU-sec and $0.00000386/GB-sec), storage at $0.015/GB-month, and proxy-served playback bandwidth at $0.05/GB. It is not a quoted Railway deployment bill. Stripe's standard US domestic card example of 2.9% + $0.30 plus 0.7% Billing is illustrative, pending an eligible operator country and fee schedule. It excludes taxes, disputes, international cards, conversion, backups, monitoring, support and any additional minimum provider spend.

The deployment files instead target a single cloud VM. A published AWS Lightsail Linux reference with 2 vCPUs, 4 GB RAM, 80 GB storage and a 4 TB transfer allowance is $24/month in the cited bundle. Within bundled capacity, compute and playback use that allocation rather than an extra meter charge. At a single subscriber, **Explore, Plus, Pro, and Premium all lose money** on that VM before any additional overhead. Complete can cover the base bill with one subscriber under the assumed fees, but support, retention, peak load and paid infrastructure can still erase the margin. One Complete subscriber can use roughly 4.84 worker-hours monthly at full allowance. Retention, backups, peak concurrency and sustained CPU must be benchmarked on the selected tier before accepting customers.

Pro provides **70% more maximum video time** than Plus for **$0.50 more revenue**. At the model’s usage, Pro adds about $0.05 in variable cost and about $0.45 in fixed-allocation contribution. Based on the proxy bandwidth rate, if every export were played roughly 335 times, the extra playback volume alone could consume the remaining price difference after incremental payment and rendering fees. Actual play counts, class size and how many periods of exports remain available have an outsized effect. Validate margins before enabling paid access.

References for estimates. [Lightsail bundle](https://docs.aws.amazon.com/pdfs/lightsail/latest/userguide/lightsail-ug.pdf#page=118) · [Railway resource rates](https://railway.com/pricing) · [Stripe card processing](https://support.stripe.com/questions/stripe-invoicing-pricing) · [Stripe Billing fees](https://stripe.com/billing/pricing)
