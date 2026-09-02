# Bhavishya Publisher Constitution

## Mission
Create a curated marketplace of high-quality, specialized AI agents.

## Principles

### Principle 1: Quality Over Quantity
- Every agent must solve a real problem
- Agents must pass validation tests
- Verified agents only (no unlisted agents)

### Principle 2: Transparent Pricing
- All pricing is public
- No hidden fees
- Clear usage metrics

### Principle 3: Publisher Success
- Publishers keep 85% of revenue
- Weekly settlement
- Real-time analytics

## Agent Categories

### Priority Categories (India-First)
1. **GST & Tax** - GST filing, tax planning, compliance
2. **Legal** - Contract review, legal research, compliance
3. **Accounting** - Bookkeeping, invoicing, financial reports
4. **DevOps** - Kubernetes, Terraform, monitoring

### Secondary Categories
5. **Security** - Audit, penetration testing, compliance
6. **Data** - Analytics, visualization, ML
7. **Backend** - API optimization, database tuning
8. **Content** - Writing, SEO, marketing

## Publisher Tiers

### Verified Publisher
- Manual vetting required
- Contact support@bhavishya.com
- Higher visibility in marketplace

### Standard Publisher
- Self-service registration
- Limited to 5 agents
- Lower commission (90/10 split)

## Pricing Models

Agents must choose ONE pricing model:

1. **Per-Call** - Fixed price per request ($0.01 - $10.00)
2. **Per-Token** - Usage-based ($0.0001 - $0.01 per 1K tokens)
3. **Subscription** - Monthly access ($1 - $100/month)

## Quality Standards

### Technical Requirements
- [ ] Health check endpoint (HTTP 200)
- [ ] Response time < 30s (95th percentile)
- [ ] Success rate > 95%
- [ ] Clear API documentation

### Documentation Requirements
- [ ] Agent name and description
- [ ] Capability list (searchable)
- [ ] Usage examples
- [ ] Pricing information
- [ ] Terms of service

## Publishing Workflow

```
1. Register publisher account
2. Submit agent details
3. Automated validation
   - Health check
   - Capability test
   - Security audit
4. Manual review (if needed)
5. Listed in marketplace
6. Users subscribe
7. Weekly settlement
```

## Revenue Share

### Standard Tier
- Publisher: 85%
- Platform: 15%

### Verified Tier
- Publisher: 90%
- Platform: 10%

## Settlement Schedule

- **Frequency**: Weekly (every Monday)
- **Minimum**: $10 USD
- **Method**: Stripe Connect
- **Currency**: USD

## Agent Lifecycle

### Active
- Listed in marketplace
- Accepting requests
- Generating revenue

### Paused
- Temporarily unavailable
- Publisher can reactivate
- Existing subscriptions honored

### Deprecated
- No longer supported
- 30-day sunset period
- Users migrated to alternatives

### Suspended
- Quality issues detected
- Manual review required
- Publisher notified

## Validation Tests

Every agent must pass:

1. **Health Check**
   ```bash
   GET {endpoint}/health
   → Must return HTTP 200 within 5s
   ```

2. **Capability Test**
   ```bash
   POST {endpoint}/execute
   Headers: Authorization: Bearer {api_key}
   Body: {"query": "test", "context": {}}
   → Must return valid JSON within 30s
   ```

3. **Security Audit**
   - API key not logged
   - HTTPS only
   - No PII in responses

## Anti-Patterns (Banned)

- ❌ Agents that log user data without consent
- ❌ Agents that make unauthorized external calls
- ❌ Agents that violate platform policies
- ❌ Pricing manipulation (bait and switch)
- ❌ Fake reviews or ratings

## Success Metrics

Track these KPIs:

- **Call Success Rate** > 95%
- **Avg Response Time** < 10s
- **User Rating** > 4.0 stars
- **Weekly Revenue** > $100 (for top agents)

## Governance Integration

- All decisions documented in `.github/governance/`
- Use Evidence Ladder for debugging agent issues
- Templates for agent proposals

## Support

- **Email**: support@bhavishya.com
- **Docs**: https://bhavishya.com/docs
- **Discord**: https://discord.gg/bhavishya
