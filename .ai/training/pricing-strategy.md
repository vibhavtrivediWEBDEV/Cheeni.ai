# Pricing Strategy for Publishers

## Pricing Models

### 1. Per-Call Pricing

**Best for**: Well-defined tasks with consistent complexity

**Examples**:
- GST registration: $0.50 per call
- Contract review: $2.00 per call
- Security audit: $10.00 per call

**Pros**:
- Simple to understand
- Predictable costs for users
- Easy to calculate revenue

**Cons**:
- Doesn't account for complexity variation
- May undercharge for complex cases

---

### 2. Per-Token Pricing

**Best for**: Variable-length tasks (content generation, analysis)

**Examples**:
- Content writing: $0.002 per token
- Code generation: $0.005 per token
- Data analysis: $0.001 per token

**Pros**:
- Fair pricing (pay for what you use)
- Scalable revenue
- Works for variable output length

**Cons**:
- Harder to predict costs
- Requires token counting
- Users may feel uncertain

---

### 3. Subscription Pricing

**Best for**: Recurring tasks (daily operations)

**Examples**:
- Bookkeeping assistant: $20/month
- Legal advisor: $50/month
- DevOps monitoring: $100/month

**Pros**:
- Predictable revenue stream
- Lower churn (committed users)
- Higher lifetime value

**Cons**:
- Usage caps needed (fair use policy)
- Requires subscription management
- Higher barrier to entry

---

## Pricing Guidelines

### Research Market Rates

Before setting price:

1. **Check competitors**: What do others charge?
2. **Calculate costs**: Your infrastructure + API costs
3. **Add margin**: Target 70-80% gross margin
4. **Test and iterate**: Start lower, raise as demand grows

---

### Example Pricing Calculation

**For GST Filing Agent:**

```
Costs per call:
- Cloud function execution: $0.01
- API calls (GLM/GPT): $0.05
- Database operations: $0.01
Total cost: $0.07 per call

Target margin: 85%
Price = Cost / (1 - Margin)
Price = $0.07 / (1 - 0.85) = $0.47

Round to: $0.50 per call
```

---

### Competitive Positioning

**Low-cost strategy** (high volume):
- Price 20-30% below market
- Target price-sensitive users
- Focus on efficiency

**Premium strategy** (higher quality):
- Price 20-50% above market
- Differentiate on quality/speed
- Target enterprise users

**Platform strategy** (balanced):
- Match market rates
- Focus on reliability
- Target mainstream users

---

## Pricing Experiments

### A/B Testing

Test different prices with subset of users:

```bash
Group A: $0.50 per call (control)
Group B: $0.75 per call (test)

Metrics to track:
- Conversion rate
- Revenue per user
- Churn rate
```

---

### Free Tier

Offer limited free usage:

```
Free tier:
- 10 calls per month
- Basic capabilities
- No SLA

Paid tier:
- Unlimited calls
- All capabilities
- 99.9% SLA
- Priority support
```

**Purpose**:
- Let users try before buy
- Reduce friction
- Build user base

---

## Revenue Optimization

### Upselling

Offer premium features:

```
Basic: $0.50 per call
  - Standard response time
  
Premium: $0.75 per call (+50%)
  - Faster response (priority queue)
  - Higher accuracy model
  - Extended support
```

---

### Volume Discounts

For high-volume users:

```
1-100 calls/month: $0.50 per call
100-500 calls/month: $0.40 per call (20% off)
500+ calls/month: $0.30 per call (40% off)
```

---

## Pricing Validation

Ask these questions before finalizing:

- [ ] Is price clearly communicated?
- [ ] Does it cover my costs?
- [ ] Is it competitive?
- [ ] Does it reflect value provided?
- [ ] Can users estimate their costs?

---

## Common Pricing Mistakes

### Mistake 1: Too Low
- Attracts low-quality users
- Unsustainable revenue
- Race to bottom

**Fix**: Research market, add margin

---

### Mistake 2: Too High
- Low conversion
- Users leave for competitors
- Negative reviews

**Fix**: Survey users, A/B test

---

### Mistake 3: No Free Tier
- High barrier to entry
- Users can't try before buy
- Slow adoption

**Fix**: Offer limited free tier

---

### Mistake 4: Hidden Costs
- Users feel cheated
- Negative reviews
- Legal issues

**Fix**: Be transparent about all costs
