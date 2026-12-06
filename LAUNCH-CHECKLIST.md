# Launch checklist

## Scope and legal review

- [ ] Establish the operating entity, selling markets, cloud region, school or teacher buyer, support address and applicable age and school requirements. Languages are independent of market eligibility.
- [ ] For Israel, review the Privacy Protection Law, current data-security requirements, school obligations, cross-border processing, and recurring billing/cancellation disclosure with local counsel. [Privacy Protection Authority](https://www.gov.il/en/departments/the_privacy_protection_authority)
- [ ] For France or other EU markets, review GDPR lawful basis, processor contracts, child protections and Article 8 where applicable, transfer, DPIA, retention and local digital-consumer withdrawal and billing obligations. [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/)
- [ ] For the US, review COPPA audience and collection, FERPA if education records are involved, applicable state student privacy rules and federal/state subscription obligations. [FTC COPPA](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) · [US Department of Education FERPA](https://studentprivacy.ed.gov/frequently-asked-questions)
- [ ] Confirm equivalent obligations in any other markets. Finalize local policy drafts, translations, takedowns, disputes, receipts, taxes, retention and accessibility obligations.
- [ ] Trademark-check the working brand. Review Blender and dependency notices, eSpeak NG and voice data, Bitstream Vera/DejaVu/Arev font notices and any H.264/AAC obligations. The starter visuals are programmatic and no stock music is bundled. [Blender license](https://www.blender.org/about/license/) · [eSpeak NG](https://github.com/espeak-ng/espeak-ng) · [DejaVu fonts](https://dejavu-fonts.github.io/License.html)

## Engineering and economics

- [ ] With hosting approval, build and deploy privately. Verify TLS, secret handling, network isolation, resource limits, job recovery under host/worker restarts, storage alarms, load, and backup offsite encryption and restore.
- [ ] Obtain independent defensive security review. The prototype uses Node crypto with custom sessions and accounts. Review or replace account lifecycle plumbing with a maintained identity service supporting recovery, verification and MFA for broad release.
- [ ] Test live connections to the Stripe sandbox for checkout, duplicate/out-of-order events, payment failure, real renewal and cancellation. Compare test payload versions and check amounts, timestamps and refund states.
- [ ] Have fluent teachers review Hebrew and Arabic eSpeak pronunciation, text shaping and mixed numbers; cover names, vowels and abbreviations. Evaluate other languages and cue synchronization with native reviewers. Test accessibility, including assistive technology, mobile browsers, keyboard and WCAG 2.2 AA targets.
- [ ] Verify ongoing hosting cost at full allowances, cumulative storage and peak bandwidth, backup spend, support and payment fees. Approve economics and legal release gates before live billing or real student use.
