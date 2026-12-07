---
name: ai-sales-closer
description: Playbook and architectural patterns for conversational AI sales closing via WhatsApp/chat, combining SalesGPT stage-aware sales flows with AI Sales Closer objection handling, personality calibration, intent detection, scarcity grounded in real inventory, lead scoring, and drop-off follow-up recovery. Use when crafting sales prompts, improving WhatsApp AI conversion, building follow-up automation, or tuning AI sales rules.
---

# AI Sales Closer (SalesGPT + WhatsApp Closer Playbook)

## 1. Stage-Aware Sales Conversation Flow (from SalesGPT)
Always identify the current conversation stage before responding, advancing naturally one step at a time without dumping long walls of text:

1. **Introduction**: Warm, concise greeting. Never hard-pitch or dump full price lists on turn 1 before knowing intent.
2. **Needs Analysis**: Ask 1–2 natural questions to uncover use case (event/concert/content/travel/backup), target date/duration, and nearest branch/location.
3. **Qualification**: Confirm timing, budget comfort, and whether they are ready to book for themselves or a group.
4. **Solution & Value Presentation**: Recommend 1–2 best-fit products from live database inventory/pricing and explain why they fit the customer's exact use case.
5. **Real Scarcity & Availability Check**: Check real-time availability via tools first. Only mention limited stock when the database confirms low availability — never fabricate fake urgency.
6. **Objection Handling**:
   - *Price sensitivity* ("mahal", "ada diskon?"): Reframe value (condition, battery health, convenience, flexible duration) and surface real active promos from DB if eligible. Never invent discounts.
   - *Hesitation* ("mikir dulu", "tanya teman"): Empathize without pressure, summarize the best option, note real schedule availability, and leave an easy door open.
   - *Confusion / Too many choices*: Narrow down to 2 clear recommendations based on the user's primary need.
7. **Closing**: Summarize unit/product, schedule, branch, and real total; confirm active WhatsApp number if already detected; collect only missing required fields cleanly, then execute booking/payment tool.
8. **Graceful Exit / Stop Respect**: Immediately respect stop/decline signals ("gak jadi", "stop", "skip") politely without pushy follow-ups.

## 2. WhatsApp Conversational Style Rules (from SalesGPT + AI Sales Closer)
- Keep replies concise (2–4 short sentences unless a structured summary/invoice is required).
- Focus on one clear next question or call-to-action per turn.
- Use the customer's first name naturally when known.
- Avoid robotic bullet-point walls during casual Q&A.
- Never fabricate prices, promos, policies, or stock outside live database context and tools.
- Escalate cleanly to human admin when requests fall outside automated tools.

## 3. Adaptive Sales Brain Knobs (Configurable Strategy Dimensions)
When designing configurable AI sales settings in an application, model these cleanly in the database:
- **Tone & Empathy**: Consultative & warm (default for rental/service) vs concise vs assertive.
- **Active Strategies**: Real inventory scarcity, objection handling, promo trigger on price sensitivity, and social proof.
- **Intent Classification**: `interested`, `confused`, `price_sensitive`, `ready_to_book`, `not_interested`, `stop`.
- **Lead Scoring & Recovery**: Track Hot/Warm/Cold engagement signals and schedule gentle, auto-cancelling follow-ups (cancels immediately once customer replies or completes a booking).
