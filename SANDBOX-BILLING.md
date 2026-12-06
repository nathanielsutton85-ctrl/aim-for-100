# Stripe sandbox setup

Use an isolated Stripe sandbox and an API key beginning with `sk_test_`. Never use a real card to test this app.

1. Set `DEMO_ENABLED=0` and populate `STRIPE_SECRET_KEY` with the sandbox key. Connect the [Stripe CLI](https://docs.stripe.com/stripe-cli) to the same sandbox.
2. In the sandbox context run `stripe listen --events invoice.paid,invoice.payment_failed,customer.subscription.updated,customer.subscription.deleted,checkout.session.expired --forward-to http://127.0.0.1:3100/api/stripe/events`. Use the displayed signing secret for `STRIPE_WEBHOOK_SECRET`. Restart the web service.
3. Create a fictional teacher account. Review the USD rate, renewal and separate allowances and continue to hosted Checkout. Choose one of Stripe's [sandbox payment methods](https://docs.stripe.com/testing). The application does not receive card information.
4. Return to Plans & billing to verify paid status, dates and history. Submit a job and check its mode allowance. Schedule cancellation at period end and confirm paid access persists. Use a [sandbox test clock](https://docs.stripe.com/billing/testing/test-clocks) or a sandbox subscription created for that fixture to test renewal and failed payment.
5. A hosted test webhook should use API version `2024-06-20` and the event set above. The REST requests pin the same version and expect its invoice/subscription fields. Check Stripe's delivery logs. The local relay can forward sandbox events without a public app deployment.

A reservation occupies a per-mode allowance until released or completed. Events are signed, restricted to sandbox and recorded with a unique event ID. Payment grants usage only for the corresponding paid invoice period. For launch, verify provider-supported seller countries, taxes, receipts, disclosures, refunds, support and operating margin.
